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
export interface AdBlockOptions {
  /**
   * InnerTube 응답에서 광고 편성 필드를 지울지 여부.
   *
   * 끄면 광고가 정상적으로 편성되지만, 재생된 광고는 여전히 스킵된다.
   * YouTube 가 차단을 탐지해 Premium 업셀로 재생을 막는 경우에 대비한 안전판이다.
   */
  pruneManifest?: boolean;
}

export class AdBlockScriptlet implements IScriptlet {
  private readonly pruneManifest: boolean;

  constructor(options: AdBlockOptions = {}) {
    this.pruneManifest = options.pruneManifest !== false;
  }

  getSource(): string {
    return `
(function () {
  if (window.__YTM_ADBLOCK__) { return; }
  window.__YTM_ADBLOCK__ = true;

  var PRUNE_MANIFEST = ${this.pruneManifest};
  var blockedCount = 0;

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

  function prunePath(node, tokens, index) {
    if (node === null || typeof node !== 'object') { return; }
    var token = tokens[index];

    if (index === tokens.length - 1) {
      if (token === '[-]' || token === '*') { return; }
      if (Object.prototype.hasOwnProperty.call(node, token)) {
        delete node[token];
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

  window.__YTM_SKIP_AD__ = function () {
    var player = document.getElementById('movie_player');
    if (!player || !player.classList) { return; }
    if (!player.classList.contains('ad-showing') && !player.classList.contains('ad-interrupting')) {
      return;
    }

    var skipButton = document.querySelector(SKIP_SELECTOR);
    if (skipButton) {
      try { skipButton.click(); } catch (e) {}
      blockedCount++;
      report();
      return;
    }

    /*
     * 여기서부터는 영상을 끝으로 밀어버리는 파괴적인 동작이다.
     * ad-showing 클래스는 광고가 끝난 뒤에도 남아 있는 경우가 있어서,
     * 클래스만 보고 실행하면 멀쩡한 곡을 스킵해 버린다.
     * 그래서 "실제 광고 UI 가 DOM 에 있을 때"만 실행한다.
     */
    if (!document.querySelector(AD_UI_SELECTOR)) { return; }

    var media = document.querySelector('video');
    if (media && isFinite(media.duration) && media.duration > 0) {
      try {
        media.currentTime = media.duration;   /* 광고 구간을 끝으로 밀어 즉시 종료 */
        blockedCount++;
        report();
      } catch (e) {}
    }
  };

  /* ------------------------------------------------------------------ *
   * 4. 코스메틱 필터 : 프로모션/업셀 배너 숨김 (DOM 을 매 틱 뒤지지 않는다)
   * ------------------------------------------------------------------ */

  var HIDDEN = [
    'ytmusic-mealbar-promo-renderer',
    'ytmusic-statement-banner-renderer',
    'ytmusic-popup-container tp-yt-paper-dialog',
    '.ytp-ad-module',
    '.ytp-ad-overlay-container',
    '.ytp-ad-player-overlay',
    '.ytp-ad-player-overlay-layout',
    '#player-ads',
    '#masthead-ad'
  ].join(',') + '{display:none !important;}';

  (function injectStyle() {
    var root = document.head || document.documentElement;
    if (!root) { window.setTimeout(injectStyle, 50); return; }
    if (document.getElementById('__ytm_adblock_css__')) { return; }
    var style = document.createElement('style');
    style.id = '__ytm_adblock_css__';
    style.textContent = HIDDEN;
    root.appendChild(style);
  })();
})();
`;
  }
}
