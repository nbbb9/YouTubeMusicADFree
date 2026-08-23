import type {IScriptlet} from './IScriptlet';

/**
 * Brave / uBlock Origin 이 music.youtube.com 에 실제로 적용하는 광고 차단 기법의 이식본.
 *
 * 근거가 된 원본 규칙 (uBlockOrigin/uAssets - filters/filters.txt):
 *   m.youtube.com,music.youtube.com,youtubekids.com,youtube-nocookie.com##+js(
 *     json-prune, playerResponse.adPlacements playerResponse.playerAds
 *                 playerResponse.adSlots adPlacements playerAds adSlots important)
 *   ...##+js(json-prune, entries.[-].command.reelWatchEndpoint.adClientParams.isAd)
 *
 * 그리고 brave/adblock-lists 의 brave-specific.txt:
 *   music.youtube.com##+js(brave-video-bg-play)
 *   music.youtube.com##+js(brave-disable-pageview-api)
 *
 * 핵심 아이디어: 네트워크를 막는 게 아니라 InnerTube 응답 JSON 에서 광고 슬롯 필드를
 * 통째로 지운다. 플레이어는 "광고가 편성되지 않은 영상"으로 인식하므로 광고 영상 자체를
 * 요청하지 않고, 광고 차단기 탐지에도 걸리지 않는다.
 *
 * document-start 시점(injectedJavaScriptBeforeContentLoaded)에 주입되어야 한다.
 */
/**
 * InnerTube 응답의 광고 편성 필드를 어떻게 다룰지.
 *
 *  off     건드리지 않는다(기본). 광고는 정상 편성되고, 뜨는 즉시 DOM 단계에서
 *          소리를 끊고 건너뛴다.
 *  empty   빈 값으로 해소한다. 타입은 지키되 내용을 비운다.
 *  delete  필드를 통째로 지운다(uBO json-prune 원본 방식).
 *
 * 기본값이 off 인 이유는 실기기 측정이다. 편성에 손을 대면 플레이어가 재생을
 * 시작하기 전 버퍼 구간에서 멈춰 서고, 멈추는 시간이 곡마다 크게 다르다.
 * 곡마다 광고 편성이 다르니 곡마다 다른 지연이 생기는 것이다 ——
 * "어떤 곡은 빠른데 어떤 곡은 매번 느리다"의 정체가 이것이었다.
 *
 * 같은 5곡을 같은 세션에서 잰 버퍼 구간(미디어가 붙은 뒤 소리가 날 때까지):
 *
 *   empty  4400 / 21175 / 0 / 4349 / 177 ms   (곡마다 제각각)
 *   off     125 /   189 / 224 / 274 / 195 ms  (균일)
 *
 * delete 는 더 나빴다(콜드 스타트 평균 10.0초 vs off 2.9초).
 *
 * 대신 off 에서는 광고가 실제로 편성되므로, DOM 쪽 차단이 빨라야 한다.
 * 그래서 MutationObserver 로 광고가 뜨는 즉시 반응하고 음소거를 먼저 건다.
 */
export type AdManifestStrategy = 'empty' | 'delete' | 'off';

export interface AdBlockOptions {
  /** 광고 편성 필드 처리 방식. 기본 'empty'. */
  manifestStrategy?: AdManifestStrategy;
}

export class AdBlockScriptlet implements IScriptlet {
  private readonly manifestStrategy: AdManifestStrategy;

  constructor(options: AdBlockOptions = {}) {
    this.manifestStrategy = options.manifestStrategy ?? 'empty';
  }

  getSource(): string {
    return `
(function () {
  if (window.__YTM_ADBLOCK__) { return; }
  window.__YTM_ADBLOCK__ = true;

  var BOOT_AT = Date.now();
  var MANIFEST_STRATEGY = ${JSON.stringify(this.manifestStrategy)};
  var PRUNE_MANIFEST = MANIFEST_STRATEGY !== 'off';
  var blockedCount = 0;

  /** 스크립트가 살아난 뒤 흐른 시간. 주입이 늦었는지 보는 기준. */
  function sinceBoot() { return (Date.now() - BOOT_AT) + 'ms'; }

  function log(message) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ type: 'LOG', payload: '[AD] ' + String(message) })
        );
      }
    } catch (e) {}
  }

  function report() {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ type: 'ADBLOCK', payload: { blocked: blockedCount } })
        );
      }
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ *
   * 1. json-prune : InnerTube 응답에서 광고 편성 필드를 제거
   * ------------------------------------------------------------------ */

  var PRUNE_PATHS = [
    'playerResponse.adPlacements',
    'playerResponse.playerAds',
    'playerResponse.adSlots',
    'adPlacements',
    'playerAds',
    'adSlots',
    'entries.[-].command.reelWatchEndpoint.adClientParams.isAd'
  ].map(function (path) { return path.split('.'); });

  /* JSON.parse 는 초당 수백 번 호출된다. 원문에 광고 키가 없으면 순회 자체를 생략. */
  var NEEDLES = ['adPlacements', 'playerAds', 'adSlots', 'adClientParams'];

  function mayContainAds(text) {
    if (typeof text !== 'string') { return true; }
    for (var i = 0; i < NEEDLES.length; i++) {
      if (text.indexOf(NEEDLES[i]) !== -1) { return true; }
    }
    return false;
  }

  /**
   * "처리됐고 남은 것이 없다"를 뜻하는 값으로 바꾼다.
   *
   * 원래 타입을 유지하는 게 핵심이다. 배열이던 자리에 배열이 있어야 플레이어가
   * 길이 0 으로 읽고 넘어간다. 타입이 바뀌거나 사라지면 그쪽 코드가 기대하던
   * 모양이 깨져 상태 기계가 멈춘다.
   */
  function resolvedEmpty(value) {
    if (Array.isArray(value)) { return []; }
    if (typeof value === 'boolean') { return false; }
    if (value !== null && typeof value === 'object') { return {}; }
    return null;
  }

  function prunePath(node, tokens, index) {
    if (node === null || typeof node !== 'object') { return; }
    var token = tokens[index];

    if (index === tokens.length - 1) {
      if (token === '[-]' || token === '*') { return; }
      if (Object.prototype.hasOwnProperty.call(node, token)) {
        if (MANIFEST_STRATEGY === 'delete') {
          delete node[token];
        } else {
          node[token] = resolvedEmpty(node[token]);
        }
        blockedCount++;
      }
      return;
    }

    if (token === '[-]' || token === '*') {
      var keys = Object.keys(node);
      for (var i = 0; i < keys.length; i++) {
        prunePath(node[keys[i]], tokens, index + 1);
      }
      return;
    }

    prunePath(node[token], tokens, index + 1);
  }

  function prune(root) {
    if (root === null || typeof root !== 'object') { return root; }
    var before = blockedCount;
    for (var i = 0; i < PRUNE_PATHS.length; i++) {
      prunePath(root, PRUNE_PATHS[i], 0);
    }
    if (blockedCount !== before) { report(); }
    return root;
  }

  if (PRUNE_MANIFEST) {

  var nativeParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    var result = nativeParse.call(this, text, reviver);
    if (mayContainAds(text)) {
      try { prune(result); } catch (e) {}
    }
    return result;
  };

  /* fetch(...).json() 은 JSON.parse 를 거치지 않으므로 별도로 가로챈다. */
  if (window.Response && window.Response.prototype && window.Response.prototype.json) {
    var nativeJson = window.Response.prototype.json;
    window.Response.prototype.json = function () {
      return nativeJson.apply(this, arguments).then(function (data) {
        try { prune(data); } catch (e) {}
        return data;
      });
    };
  }

  /* /watch 로 직접 진입했을 때 HTML 에 인라인으로 박혀 오는 최초 응답. */
  try {
    var initialPlayerResponse;
    Object.defineProperty(window, 'ytInitialPlayerResponse', {
      configurable: true,
      get: function () { return initialPlayerResponse; },
      set: function (value) { initialPlayerResponse = prune(value); }
    });
  } catch (e) {}

  }  /* end if (PRUNE_MANIFEST) */

  /* ------------------------------------------------------------------ *
   * 2. brave-video-bg-play (MIT, mozilla/video-bg-play 기반)
   *    화면 밖 WebView 는 document.hidden 이 될 수 있고, 그러면 YouTube 가
   *    스스로 재생을 멈춘다. 가시성 API 를 항상 "보이는 중"으로 고정한다.
   * ------------------------------------------------------------------ */

  try {
    Object.defineProperties(document, {
      hidden: { value: false },
      visibilityState: { value: 'visible' }
    });
  } catch (e) {}

  window.addEventListener('visibilitychange', function (event) {
    event.stopImmediatePropagation();
  }, true);

  /* YouTube 의 유휴 감지(_lact)를 5분마다 갱신해 "아직 시청 중이신가요?" 를 막는다. */
  (function waitForLact(delay) {
    if (Object.prototype.hasOwnProperty.call(window, '_lact')) {
      window.setInterval(function () { window._lact = Date.now(); }, 5 * 60 * 1000);
      return;
    }
    window.setTimeout(function () { waitForLact(Math.min(delay * 2, 30000)); }, delay);
  })(1000);

  /* ------------------------------------------------------------------ *
   * 3. 최후 방어선 : json-prune 이 새더라도 재생된 광고는 즉시 건너뛴다.
   * ------------------------------------------------------------------ */

  var SKIP_SELECTOR = [
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-skip-ad-button',
    '.ytp-ad-overlay-close-button'
  ].join(',');

  /* 광고가 재생 중일 때만 존재하는 엘리먼트들. 클래스만 믿으면 안 된다. */
  var AD_UI_SELECTOR = [
    '.ytp-ad-player-overlay',
    '.ytp-ad-player-overlay-layout',
    '.ytp-ad-preview-container',
    '.ytp-ad-skip-button-container',
    '.ytp-ad-duration-remaining'
  ].join(',');

  /**
   * 광고가 지금 화면에 떠 있는가.
   *
   * 클래스만으로는 부족하다. ad-showing 은 광고가 끝난 뒤에도 남아 있는 경우가
   * 있어서, 그것만 보고 판단하면 멀쩡한 곡을 광고로 오인한다.
   * 실제 광고 UI 가 DOM 에 있을 때만 참으로 본다.
   */
  /**
   * 플레이어가 "지금 광고 구간"이라고 표시하고 있는가. 클래스만 본다.
   *
   * 광고가 시작되는 즉시 켜진다. 광고 UI 가 DOM 에 그려지기까지는 시간이 걸려서,
   * UI 까지 기다리면 그 사이가 측정과 화면 표시에서 통째로 빠진다
   * (실측: "3047ms 만에 재생됨"을 보고한 86ms 뒤에 60초 광고가 시작됐다).
   *
   * 되돌릴 수 없는 동작에는 쓰지 않는다 —— 이 클래스는 광고가 끝난 뒤에도
   * 잠시 남아 있어서, 이것만 보고 곡을 건너뛰면 멀쩡한 곡을 날린다.
   */
  function adFlagged() {
    var player = document.getElementById('movie_player');
    if (!player || !player.classList) { return false; }
    return player.classList.contains('ad-showing') ||
      player.classList.contains('ad-interrupting');
  }

  /** 광고가 실제로 화면에 떠 있는가. 파괴적인 동작은 반드시 이쪽을 본다. */
  function adOnScreen() {
    return adFlagged() && !!document.querySelector(AD_UI_SELECTOR);
  }

  /*
   * 광고가 뜬 순간 소리부터 끊는다.
   *
   * 스킵에는 아무리 빨라도 한 박자가 걸린다(스킵 버튼이 활성화되기를 기다려야
   * 하는 경우도 있다). 그 사이 광고 소리가 그대로 나가면 이 앱의 존재 이유가
   * 무색해지므로, 건너뛰기 전에 음소거부터 하고 광고가 사라지면 되돌린다.
   *
   * 사용자가 직접 음소거해 둔 상태를 덮어쓰지 않도록, 우리가 껐을 때만 되돌린다.
   */
  var mutedByUs = false;

  function silenceAd(media) {
    if (!media || media.muted) { return; }
    try {
      media.muted = true;
      mutedByUs = true;
    } catch (e) {}
  }

  function restoreSound(media) {
    if (!media || !mutedByUs) { return; }
    try {
      media.muted = false;
    } catch (e) {}
    mutedByUs = false;
  }

  /* 같은 광고에 대해 진단을 한 번만 남긴다. 감시가 100ms 마다 돌기 때문이다. */
  var diagnosedAd = '';

  function diagnose(stage, media, extra) {
    var player = document.getElementById('movie_player');
    var key = stage + '|' + (media ? Math.floor(media.duration || 0) : '-');
    if (key === diagnosedAd) { return; }
    diagnosedAd = key;

    log(
      stage + ' t=' + sinceBoot() +
      ' cls=' + (player && player.className ? String(player.className).substring(0, 60) : '-') +
      ' 길이=' + (media ? media.duration : '-') +
      ' 위치=' + (media ? media.currentTime : '-') +
      (extra ? ' ' + extra : '')
    );
  }

  /*
   * "지금 광고가 떠 있다"는 사실만 밖에 공개한다.
   *
   * 브릿지가 이 사실을 알아야 하는 이유: 광고가 뜨면 플레이어의 현재 영상은
   * 광고 자체이고, 그 제목·아티스트는 사람이 읽을 값이 아니다(실측: 제목
   * "YXKfHhqZ", ID "LtYl8CtL3PC"). 그걸 곡 정보인 양 화면에 올리면 안 된다.
   *
   * 함수 하나만 내놓고 서로의 내부는 모른 채로 둔다.
   */
  log('차단 준비됨 readyState=' + document.readyState + ' 전략=' + MANIFEST_STRATEGY);

  window.__YTM_AD_ACTIVE__ = function () {
    /*
     * 표시·계측용이므로 지연 없는 쪽(클래스)을 쓴다.
     * 잘못 켜져도 "로딩 중"으로 보일 뿐 아무것도 망가지지 않는다.
     */
    try { return adFlagged(); } catch (e) { return false; }
  };

  window.__YTM_SKIP_AD__ = function () {
    var media = document.querySelector('video');

    if (!adOnScreen()) {
      restoreSound(media);
      return;
    }

    silenceAd(media);

    /*
     * 스킵 버튼을 먼저 눌러 본다. 다만 눌렀다고 끝난 것으로 치면 안 된다 ——
     * 버튼은 광고 시작과 동시에 DOM 에 들어오지만 몇 초 뒤에야 실제로 눌린다.
     * 그때까지 클릭은 아무 일도 하지 않고, 여기서 돌아가 버리면 확실한 수단인
     * "끝으로 밀기"를 영영 시도하지 않는다. 실측에서 15초·30초 광고가 그대로
     * 흘러간 원인이 이것이었다.
     */
    var skipButton = document.querySelector(SKIP_SELECTOR);
    if (skipButton) {
      try { skipButton.click(); } catch (e) {}
      diagnose('스킵버튼클릭', media);
    }

    /* 눌리든 안 눌리든, 광고 구간을 끝으로 밀어 확실히 끝낸다. */
    if (media && isFinite(media.duration) && media.duration > 0) {
      var before = media.currentTime;
      try {
        media.currentTime = media.duration;   /* 광고 구간을 끝으로 밀어 즉시 종료 */
      } catch (e) {}

      /*
       * 유튜브는 광고 중 탐색을 막는 경우가 있다. 그러면 위 대입이 조용히 무시되고
       * 광고가 제 길이만큼 그대로 흘러간다. 먹혔는지 되읽어 확인한다.
       */
      diagnose(
        media.currentTime > before + 1 ? '끝으로밀기-성공' : '끝으로밀기-무시됨',
        media,
        '이전=' + before
      );


      blockedCount++;
      report();
    } else {
      diagnose('광고인데-길이없음', media);
    }
  };

  /*
   * 광고가 뜨는 순간을 지켜본다.
   *
   * 감시 틱(1초)에만 기대면 광고 소리가 최대 1초 새어 나간다. 플레이어 안의
   * DOM 변화를 직접 보고 그 즉시 반응한다.
   *
   * 재생 중 플레이어 내부는 쉴 새 없이 바뀌므로(진행바 등) 콜백을 그대로 두면
   * 낭비가 크다. 짧게 묶어 100ms 에 한 번만 실제 검사를 돌린다.
   */
  var WATCH_THROTTLE_MS = 100;
  var watchScheduled = false;
  var adWatcher = null;
  var watchedPlayer = null;

  function scheduleAdCheck() {
    if (watchScheduled) { return; }
    watchScheduled = true;
    window.setTimeout(function () {
      watchScheduled = false;
      try { window.__YTM_SKIP_AD__(); } catch (e) {}
    }, WATCH_THROTTLE_MS);
  }

  function watchForAds() {
    if (typeof MutationObserver !== 'function') { return; }

    var player = document.getElementById('movie_player');
    if (!player || player === watchedPlayer) { return; }

    /* 플레이어가 통째로 갈렸다. 이전 관찰자는 죽은 노드를 보고 있으므로 버린다. */
    if (adWatcher) { adWatcher.disconnect(); }

    watchedPlayer = player;
    adWatcher = new MutationObserver(scheduleAdCheck);
    adWatcher.observe(player, {
      attributes: true,
      attributeFilter: ['class'],
      childList: true,
      subtree: true
    });
  }

  /* 플레이어는 늦게 생기고 화면 전환마다 새로 만들어진다. 주기적으로 다시 건다. */
  window.setInterval(watchForAds, 2000);
  watchForAds();

  /* ------------------------------------------------------------------ *
   * 4. 코스메틱 필터 : 프로모션/업셀 배너 숨김 (DOM 을 매 틱 뒤지지 않는다)
   * ------------------------------------------------------------------ */

  /*
   * 셀렉터는 실기기 DOM 에서 뜬 광고의 조상 사슬을 그대로 떠서 정했다.
   * 계정 전환 중 유튜브 홈에 뜬 피드 광고를 추적한 결과:
   *
   *   ytd-rich-item-renderer > ytd-ad-slot-renderer > ytd-in-feed-ad-layout-renderer
   *     > … feed-ad-metadata-view-model … ad-badge-view-model > badge-shape
   *
   * 예전 목록에 있던 ytmusic-* 셋은 지웠다. music.youtube.com 의 엘리먼트인데
   * 이 앱은 순수 youtube.com 만 쓴다(config/urls.ts) —— 영영 매치되지 않는
   * 죽은 규칙이었다. YTM 을 쓰던 시절의 잔재다.
   */
  var HIDDEN = [
    /* 플레이어 내부. 재생 중 광고 층. */
    '.ytp-ad-module',
    '.ytp-ad-overlay-container',
    '.ytp-ad-player-overlay',
    '.ytp-ad-player-overlay-layout',
    '#player-ads',
    '#masthead-ad',

    /* 피드 광고. 위 사슬에서 확인한 이름들. */
    'ytd-ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',

    /*
     * 아직 화면에서 직접 보지는 못한 같은 계열(프리미엄 업셀 배너 등).
     * 매치되지 않아도 비용이 없고, 도메인은 맞다. 실제로 관측하면 위로 옮긴다.
     */
    'ytd-banner-promo-renderer',
    'ytd-statement-banner-renderer',
    'ytd-mealbar-promo-renderer'
  ].join(',') + '{display:none !important;}';

  /*
   * :has() 는 반드시 별도 규칙이어야 한다.
   *
   * CSS 는 콤마로 이어진 셀렉터 중 **하나만 문법 오류여도 규칙 전체를 버린다**.
   * :has() 를 모르는 엔진에 걸리면 위 목록까지 통째로 날아간다.
   *
   * 하는 일: 광고를 감싼 격자 칸을 함께 지운다. 안쪽만 숨기면 빈 칸이 남는다.
   * ytd-rich-item-renderer 자체는 평범한 영상도 쓰는 그릇이라 통째로 숨기면 안 된다.
   */
  var HIDDEN_CONTAINER =
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer){display:none !important;}';

  (function injectStyle() {
    var root = document.head || document.documentElement;
    if (!root) { window.setTimeout(injectStyle, 50); return; }
    if (document.getElementById('__ytm_adblock_css__')) { return; }
    var style = document.createElement('style');
    style.id = '__ytm_adblock_css__';
    style.textContent = HIDDEN + ' ' + HIDDEN_CONTAINER;
    root.appendChild(style);
  })();
})();
`;
  }
}
