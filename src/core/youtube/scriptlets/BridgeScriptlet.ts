import type {IScriptlet} from './IScriptlet';

/**
 * 앱 <-> YouTube Music 웹앱 브릿지.
 *
 * 설계 원칙
 *  - DOM 스크래핑을 신뢰하지 않는다. 화면 밖 WebView 의 YTM 은 리스트를 가상화하므로
 *    보관함을 DOM 에서 긁으면 항상 일부만 잡힌다. 대신 웹앱이 스스로 호출하는
 *    InnerTube(/youtubei/v1/*) 응답을 가로채 원본 JSON 에서 읽는다.
 *  - 폴링으로 상태를 "밀어내지" 않는다. 1초 감시 틱은 값이 바뀐 경우에만 메시지를 보낸다.
 *  - 재생 제어는 DOM 버튼이 아니라 movie_player 공식 API 를 우선 사용한다.
 */
export interface BridgeOptions {
  /**
   * 화면 전환에 유튜브 라우터(yt-navigate)를 직접 부를지. 기본 false.
   *
   * true 로 두면 SPA 전환이 실제로 동작한다(문서 로드가 세션당 1회로 떨어지는
   * 것으로 확인). 페이지의 JS 상태도 살아남는다. 그런데 **더 느리다.**
   *
   * 한 세션 안에서 /watch 내 곡 전환 5회씩, 앱 시작 변수를 뺀 측정:
   *
   *   라우터 ON   17.5 / 5.9 / 18.5 / 0.7 / 10.9 초  (평균 10.7, 문서 로드 1회)
   *   라우터 OFF   7.7 / 6.6 /  7.4 / 2.6 /  2.3 초  (평균  5.3, 문서 로드 6회)
   *
   * 이유는 /watch 문서에 서버가 ytInitialPlayerResponse 를 인라인으로 실어 주기
   * 때문으로 보인다. 문서를 새로 받으면 플레이어가 그걸 바로 쓰지만, SPA 전환은
   * player/next 를 네트워크로 따로 받아야 한다. 느린 회선에서 그 왕복이 비싸다.
   *
   * 문서를 다시 받으면 페이지의 JS 상태가 날아가지만, 그 피해는 따로 막아 두었다
   * —— 곡 목록은 페이지의 ytInitialData 에서 다시 읽고, 로딩 표시는 앱이 들고 있다.
   * 그래서 기본값은 속도를 택한다.
   *
   * 회선이 빠른 환경에서는 뒤집힐 수 있다. 그때는 이 값만 true 로 바꾸면 된다.
   */
  routerNavigation?: boolean;
}

export class BridgeScriptlet implements IScriptlet {
  private readonly routerNavigation: boolean;

  constructor(options: BridgeOptions = {}) {
    this.routerNavigation = options.routerNavigation ?? false;
  }

  getSource(): string {
    return `
(function () {
  if (window.__YTM_BRIDGE__) { return; }
  window.__YTM_BRIDGE__ = true;

  var TICK_MS = 1000;

  /* 화면 전환에 유튜브 라우터를 쓸지. 자세한 근거는 BridgeScriptlet 의 옵션 주석 참고. */
  var ROUTER_NAVIGATION = ${this.routerNavigation};

  function post(type, payload) {
    try {
      if (!window.ReactNativeWebView) { return; }
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload }));
    } catch (e) {}
  }

  function log(message) { post('LOG', String(message)); }

  /* ================================================================== *
   * 엘리먼트 접근
   * ================================================================== */

  function moviePlayer() { return document.getElementById('movie_player'); }
  function mediaEl() { return document.querySelector('video'); }

  /**
   * 이 스크립트는 로그인 중 accounts.google.com 에도 주입된다.
   * 거기서 상태를 방송하면 구글 계정 선택 화면을 유튜브로 오인하게 되므로,
   * 상태 방송은 유튜브 도메인에서만 한다.
   */
  function onYouTube() {
    return window.location.hostname.indexOf('youtube.com') !== -1;
  }

  function clickFirst(selector) {
    var el = document.querySelector(selector);
    if (!el) { return false; }
    try { el.click(); } catch (e) {}
    return true;
  }

  /* ================================================================== *
   * InnerTube 응답에서 뽑아 둔 메타데이터 캐시
   * ================================================================== */

  var metaById = {};    /* videoId -> { videoId, title, artist, coverUrl } */
  var latestMeta = null; /* 가장 최근 /player 응답. 플레이어 엘리먼트보다 먼저 도착한다. */

  function upscale(url) {
    if (!url) { return ''; }
    return String(url).replace(/=w\\d+-h\\d+/, '=w544-h544');
  }

  /**
   * 이미지 후보 중 하나를 고른다.
   *
   * minWidth 를 주면 그 폭 이상인 것 중 "가장 작은" 것을 고른다. 목록의 작은
   * 썸네일까지 1280px 원본을 받으면 스크롤이 버벅이고 메모리만 먹기 때문이다.
   * 조건에 맞는 게 없으면(또는 minWidth 가 0 이면) 제일 큰 것을 쓴다.
   */
  function bestThumbnail(thumbnails, minWidth) {
    if (!thumbnails || !thumbnails.length) { return ''; }

    var largest = thumbnails[0];
    var fit = null;

    for (var i = 0; i < thumbnails.length; i++) {
      var candidate = thumbnails[i];
      var width = candidate.width || 0;

      if (width > (largest.width || 0)) { largest = candidate; }

      if (minWidth && width >= minWidth && (!fit || width < (fit.width || 0))) {
        fit = candidate;
      }
    }

    return upscale((fit || largest).url || '');
  }

  /* 목록 행의 썸네일은 화면에서 64pt 남짓이다. 원본(1280px)까지 받을 이유가 없다. */
  var ROW_THUMBNAIL_WIDTH = 320;

  /**
   * 이미지 배열이 들어 있는 노드인지 본다.
   *
   * 유튜브는 두 가지 형식을 섞어 쓴다. 옛 renderer 는 thumbnails, 새 ViewModel
   * 계열(lockupViewModel 등)은 sources 다. 후자를 몰라서 보관함 썸네일이
   * 통째로 비어 있었다.
   *
   * url 이 실제로 들어 있는 배열만 받아들인다 —— 아이콘의 sources 는
   * url 없이 clientResource 만 들고 있고, thumbnails 는 한 겹 더 감싸인
   * 경우가 있어서 이름만 보고 집으면 빈 값이 나온다.
   */
  function imageList(node) {
    if (node.thumbnails && node.thumbnails.length && typeof node.thumbnails[0].url === 'string') {
      return node.thumbnails;
    }
    if (node.sources && node.sources.length && typeof node.sources[0].url === 'string') {
      return node.sources;
    }
    return null;
  }

  function cleanArtist(name) {
    return String(name || '').replace(/ - Topic$/, '').trim();
  }

  function runsToText(node) {
    if (!node) { return ''; }
    if (typeof node.simpleText === 'string') { return node.simpleText; }
    if (node.runs && node.runs.length) {
      var out = '';
      for (var i = 0; i < node.runs.length; i++) { out += node.runs[i].text || ''; }
      return out;
    }
    return '';
  }

  /*
   * 유튜브 영상 ID 는 11자 고정([A-Za-z0-9_-]).
   *
   * 플레이어는 초기화 중에 이 형식이 아닌 값을 잠깐 내놓는다(실측: 'ux' 라는 ID 와
   * 함께 'jb' 라는 제목이 딸려 왔다). 그걸 그대로 믿으면 화면에 정체불명의
   * 문자열이 곡 제목처럼 뜬다. 그래서 값이 들어오는 지점마다 형식을 확인한다.
   */
  var VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

  function isValidVideoId(id) {
    return typeof id === 'string' && VIDEO_ID_PATTERN.test(id);
  }

  function rememberPlayerResponse(json) {
    var details = json && json.videoDetails;
    if (!details || !isValidVideoId(details.videoId)) { return; }
    var meta = {
      videoId: details.videoId,
      title: details.title || '',
      artist: cleanArtist(details.author),
      coverUrl: bestThumbnail(details.thumbnail && details.thumbnail.thumbnails)
    };
    metaById[details.videoId] = meta;
    latestMeta = meta;
  }

  /**
   * /player 응답은 movie_player 가 새 곡으로 교체되기 전에 도착한다.
   * 그래서 아직 videoId 를 못 읽는 순간에는 최신 응답을 그대로 쓴다.
   */
  function resolveMeta(videoId) {
    if (videoId && metaById[videoId]) { return metaById[videoId]; }
    if (!videoId && latestMeta) { return latestMeta; }
    return {};
  }

  /* ================================================================== *
   * 보관함(재생목록) 추출 - InnerTube browse 응답 기준
   * ================================================================== */

  function deepFindThumbnail(node, depth, minWidth) {
    if (!node || typeof node !== 'object' || depth > 10) { return ''; }

    var images = imageList(node);
    if (images) { return bestThumbnail(images, minWidth); }

    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindThumbnail(node[keys[i]], depth + 1, minWidth);
      if (found) { return found; }
    }
    return '';
  }

  function deepFindPlaylistId(node, depth) {
    if (!node || typeof node !== 'object' || depth > 10) { return ''; }
    if (typeof node.playlistId === 'string' && node.playlistId) { return node.playlistId; }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindPlaylistId(node[keys[i]], depth + 1);
      if (found) { return found; }
    }
    return '';
  }

  /* 보관함 항목의 재생목록 ID 는 browseEndpoint.browseId 가 "VL" 로 시작한다. */
  function deepFindVlBrowseId(node, depth) {
    if (!node || typeof node !== 'object' || depth > 8) { return ''; }
    if (typeof node.browseId === 'string' && node.browseId.indexOf('VL') === 0) {
      return node.browseId.substring(2);
    }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindVlBrowseId(node[keys[i]], depth + 1);
      if (found) { return found; }
    }
    return '';
  }

  function extractPlaylistId(renderer) {
    /* 유튜브 재생목록 항목은 playlistId 를 그대로 들고 있다. */
    if (typeof renderer.playlistId === 'string' && renderer.playlistId) {
      return renderer.playlistId;
    }
    /* 새 UI(lockupViewModel)는 contentId 에 담는다. */
    if (typeof renderer.contentId === 'string' && renderer.contentId) {
      return renderer.contentId;
    }
    var endpoint = renderer.navigationEndpoint && renderer.navigationEndpoint.browseEndpoint;
    if (endpoint && typeof endpoint.browseId === 'string' && endpoint.browseId.indexOf('VL') === 0) {
      return endpoint.browseId.substring(2);
    }
    return deepFindVlBrowseId(renderer, 0) || deepFindPlaylistId(renderer.overlay, 0);
  }

  /** lockupViewModel 의 제목은 metadata 안쪽에 있다. */
  function lockupTitle(renderer) {
    var metadata = renderer.metadata && renderer.metadata.lockupMetadataViewModel;
    if (!metadata) { return ''; }
    var title = metadata.title;
    return (title && (title.content || runsToText(title))) || '';
  }

  function rendererToPlaylist(renderer) {
    var id = extractPlaylistId(renderer);
    if (!id) { return null; }

    var title =
      runsToText(renderer.title) ||
      lockupTitle(renderer) ||
      (renderer.title && renderer.title.simpleText) ||
      '';
    if (!title) { return null; }

    /* 영상 수 표시는 자리마다 이름이 다르다. 있는 대로 쓴다. */
    var subtitle =
      runsToText(renderer.videoCountText) ||
      runsToText(renderer.videoCountShortText) ||
      runsToText(renderer.shortBylineText) ||
      runsToText(renderer.subtitle) ||
      '';

    return {
      id: id,
      title: title,
      subtitle: subtitle,
      thumbnailUrl: deepFindThumbnail(
        renderer.thumbnailRenderer || renderer.thumbnail || renderer.contentImage || renderer,
        0,
        ROW_THUMBNAIL_WIDTH,
      )
    };
  }

  /**
   * 재생목록 항목을 담는 renderer 이름은 화면마다 다르다.
   * 유튜브가 UI 를 바꿀 때마다 새 이름이 생기므로 아는 것을 전부 받아들인다.
   */
  var PLAYLIST_RENDERERS = [
    'playlistRenderer',
    'gridPlaylistRenderer',
    'lockupViewModel',
    'compactPlaylistRenderer'
  ];

  function collectPlaylists(root) {
    var out = [];
    var seen = {};

    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 30) { return; }

      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) { walk(node[i], depth + 1); }
        return;
      }

      for (var r = 0; r < PLAYLIST_RENDERERS.length; r++) {
        var renderer = node[PLAYLIST_RENDERERS[r]];
        if (!renderer) { continue; }
        var playlist = rendererToPlaylist(renderer);
        if (playlist && !seen[playlist.id]) {
          seen[playlist.id] = true;
          out.push(playlist);
        }
      }

      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) { walk(node[keys[k]], depth + 1); }
    })(root, 0);

    return out;
  }

  function isLibraryPath() { return window.location.pathname.indexOf('/feed/playlists') === 0; }

  /*
   * 보관함 경로로 "전체 로드"되어 들어온 경우, 스크립트 상태는 초기화된 뒤라
   * openLibrary() 가 호출된 적이 없다. 그래도 이 페이지 데이터는 받아야 하므로
   * 경로만 보고 대기 상태로 시작한다.
   */
  var awaitingLibrary = isLibraryPath();
  var cachedLibrary = null;

  /* 진단용 카운터 - 보관함이 비었을 때 원인을 앱에서 바로 볼 수 있게 한다. */
  var diag = {
    browseSeen: 0,
    initialDataSeen: false,
    lastFound: 0,
    navFallback: false,
    authCaptured: false,
    directStatus: '',
    premiumEscapes: 0
  };

  function onLibraryData(root) {
    var playlists = collectPlaylists(root);
    diag.lastFound = playlists.length;
    if (!playlists.length) { return false; }

    awaitingLibrary = false;
    cachedLibrary = playlists;
    post('LIBRARY', playlists);
    return true;
  }

  /**
   * 계정에 항상 있지만 재생목록 피드에는 안 나오는 특수 목록을 앞에 끼워 넣는다.
   *
   *   LL = 좋아요 표시한 동영상, WL = 나중에 볼 동영상
   *
   * 실제로 영상이 들어 있을 때만 추가한다. 비어 있으면 목록을 어지럽힐 뿐이다.
   * 곡 목록을 캐시해 두므로 열었을 때 곧바로 뜬다.
   */
  var SPECIAL_PLAYLISTS = [
    {id: 'LL', title: '좋아요 표시한 동영상'},
    {id: 'WL', title: '나중에 볼 동영상'}
  ];

  function appendSpecialPlaylists(basePlaylists) {
    var extras = [];

    var chain = Promise.resolve();
    SPECIAL_PLAYLISTS.forEach(function (special) {
      chain = chain.then(function () {
        return fetchTracks(special.id)
          .then(function (tracks) {
            log('특수 목록 ' + special.id + ': ' + tracks.length + '개');
            if (!tracks.length) { return; }

            tracksByPlaylist[special.id] = tracks;
            extras.push({
              id: special.id,
              title: special.title,
              subtitle: '동영상 ' + tracks.length + '개',
              thumbnailUrl: tracks[0].thumbnailUrl
            });
          })
          .catch(function (error) {
            log('특수 목록 ' + special.id + ' 실패: ' + String((error && error.message) || error));
          });
      });
    });

    chain.then(function () {
      if (!extras.length) { return; }

      /*
       * 재생목록 피드에도 LL/WL 이 들어 있는 경우가 있다. 그대로 이어 붙이면
       * 같은 목록이 두 번 나오고 목록 key 가 겹친다. 우리가 만든 쪽(개수·썸네일이
       * 채워진 항목)을 남기고 피드 쪽 중복은 걷어낸다.
       */
      var taken = {};
      for (var i = 0; i < extras.length; i++) { taken[extras[i].id] = true; }

      var rest = [];
      for (var j = 0; j < basePlaylists.length; j++) {
        if (!taken[basePlaylists[j].id]) { rest.push(basePlaylists[j]); }
      }

      cachedLibrary = extras.concat(rest);
      post('LIBRARY', cachedLibrary);
    });
  }

  var lastDiagJson = '';

  function postDiag() {
    var snapshot = JSON.stringify(diag) + window.location.pathname + sessionLoggedIn;
    if (snapshot === lastDiagJson) { return; }
    lastDiagJson = snapshot;
    post('DIAG', {
      /* 호스트까지 찍는다. music.youtube.com 이 아니면 대부분의 로직이 꺼진다. */
      path: window.location.host + window.location.pathname,
      loggedIn: sessionLoggedIn,
      browseSeen: diag.browseSeen,
      initialDataSeen: diag.initialDataSeen,
      lastFound: diag.lastFound,
      navFallback: diag.navFallback,
      authCaptured: diag.authCaptured,
      directStatus: diag.directStatus,
      premiumEscapes: diag.premiumEscapes
    });
  }

  /* ================================================================== *
   * InnerTube 직접 호출
   *
   * SPA 를 보관함 페이지로 "이동시킨 뒤 응답을 엿듣는" 방식은 유튜브 라우터의
   * 내부 구현에 의존해서 깨지기 쉽다. 대신 YTM 자신이 보내는 요청에서
   * 인증 헤더(Authorization: SAPISIDHASH)와 context 를 한 번 확보해 두고,
   * 필요할 때 우리가 직접 browse 를 호출한다.
   *
   * 화면 이동이 전혀 없으므로 재생 중에도 안전하고, 레이아웃과도 무관하다.
   * ================================================================== */

  var innertube = null;   /* 캡처 폴백용. ytcfg 를 못 읽는 상황에서만 쓴다. */

  /** document.cookie 에서 한 건을 꺼낸다. 없으면 빈 문자열. */
  function readCookie(name) {
    var parts = String(document.cookie || '').split('; ');
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      if (eq > 0 && parts[i].substring(0, eq) === name) {
        return parts[i].substring(eq + 1);
      }
    }
    return '';
  }

  function toHex(buffer) {
    var bytes = new Uint8Array(buffer);
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      var part = bytes[i].toString(16);
      out += part.length === 1 ? '0' + part : part;
    }
    return out;
  }

  /**
   * 유튜브 웹 클라이언트가 매 요청에 붙이는 인증 헤더를 똑같이 만든다.
   *
   *   SAPISIDHASH <ts>_<SHA1(ts + " " + SAPISID + " " + origin)>
   *
   * 유튜브 자신도 브라우저에서 이 값을 계산하므로 SAPISID 쿠키는 JS 에서 읽을 수 있다.
   * 남의 요청을 훔쳐보는 것보다 훨씬 안정적이다 —— 실기기에서 캡처 방식은
   * authCaptured=false 로 자주 실패했다.
   */
  function buildAuthHeader() {
    var sapisid = readCookie('__Secure-3PAPISID') || readCookie('SAPISID');
    if (!sapisid || !window.crypto || !window.crypto.subtle) {
      return Promise.resolve('');
    }

    var timestamp = Math.floor(Date.now() / 1000);
    var payload = timestamp + ' ' + sapisid + ' ' + window.location.origin;

    return window.crypto.subtle
      .digest('SHA-1', new TextEncoder().encode(payload))
      .then(function (digest) { return 'SAPISIDHASH ' + timestamp + '_' + toHex(digest); })
      .catch(function () { return ''; });
  }

  function ytcfgGet(key) {
    try {
      if (window.ytcfg && typeof window.ytcfg.get === 'function') { return window.ytcfg.get(key); }
    } catch (e) {}
    return undefined;
  }

  /** 요청 본문에 넣을 client context. ytcfg 가 1순위, 캡처본이 2순위. */
  function innertubeContext() {
    return ytcfgGet('INNERTUBE_CONTEXT') || (innertube && innertube.context) || null;
  }

  /**
   * InnerTube 엔드포인트 직접 호출.
   *
   * 이것이 이 앱의 데이터 조달 경로 전부다. 화면을 이동시키지 않으므로
   * 재생 중에 보관함을 열어도 음악이 끊기지 않는다.
   */
  function innertubeRequest(endpoint, payload) {
    var context = innertubeContext();
    if (!context) { return Promise.reject(new Error('no-context')); }

    var origin = window.location.origin;

    return buildAuthHeader()
      .then(function (auth) {
        var headers = {'Content-Type': 'application/json', 'X-Origin': origin};
        if (auth) { headers.Authorization = auth; }

        headers['X-Goog-AuthUser'] = String(ytcfgGet('SESSION_INDEX') || '0');
        var visitorData = ytcfgGet('VISITOR_DATA');
        if (visitorData) { headers['X-Goog-Visitor-Id'] = visitorData; }

        var body = {context: context};
        var keys = Object.keys(payload || {});
        for (var i = 0; i < keys.length; i++) { body[keys[i]] = payload[keys[i]]; }

        return nativeFetch.call(window, origin + '/youtubei/v1/' + endpoint + '?prettyPrint=false', {
          method: 'POST',
          credentials: 'include',
          headers: headers,
          body: JSON.stringify(body)
        });
      })
      .then(function (response) {
        if (!response.ok) { throw new Error('HTTP ' + response.status); }
        return response.json();
      });
  }

  function headersToObject(source) {
    var out = {};
    if (!source) { return out; }
    try {
      if (typeof source.forEach === 'function' && typeof source.get === 'function') {
        source.forEach(function (value, key) { out[key] = value; });
        return out;
      }
      var keys = Object.keys(source);
      for (var i = 0; i < keys.length; i++) { out[keys[i]] = source[keys[i]]; }
    } catch (e) {}
    return out;
  }

  function captureInnertube(url, init, body) {
    if (!body) { return; }
    try {
      var parsed = JSON.parse(body);
      if (!parsed || !parsed.context) { return; }

      var headers = headersToObject(init && init.headers);
      var hasAuth = false;
      var keys = Object.keys(headers);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === 'authorization') { hasAuth = true; break; }
      }

      /*
       * Authorization(SAPISIDHASH) 가 붙은 요청이 가장 좋지만, 클라이언트에 따라
       * 쿠키만으로 인증되는 경우도 있다. 그래서 인증 헤더가 없어도 일단 확보해 두고,
       * 나중에 인증된 요청이 보이면 그걸로 덮어쓴다.
       *
       * SAPISIDHASH 는 타임스탬프를 포함해 오래되면 거부당하므로,
       * 한 번만 잡아 두지 않고 요청이 보일 때마다 최신값으로 갱신한다.
       */
      if (!hasAuth && innertube && innertube.hasAuth) { return; }

      var isFirst = !innertube;
      innertube = {
        origin: url.split('/youtubei/v1/')[0],
        headers: headers,
        context: parsed.context,
        hasAuth: hasAuth
      };
      diag.authCaptured = true;

      if (isFirst) {
        log('InnerTube 인증 확보');
        /* 앱이 이미 보관함을 기다리고 있었다면 이 순간 바로 가져온다. */
        if (awaitingLibrary) { requestLibraryDirect(); }
        postDiag();
      }
    } catch (e) {}
  }

  /** 보관함(내 재생목록) 조회. 화면 이동 없음. */
  function requestLibraryDirect() {
    diag.directStatus = 'pending';
    diag.authCaptured = true;

    /*
     * 좋아요/나중에 볼 목록은 내가 만든 재생목록이 하나도 없어도 있어야 한다.
     * 그래서 피드 조회 성공 여부와 무관하게 항상 따로 가져온다.
     */
    innertubeRequest('browse', {browseId: 'FEplaylist_aggregation'})
      .then(function (data) {
        readLoggedOutFlag(data);
        var ok = onLibraryData(data);
        diag.directStatus = ok ? 'ok' : 'empty';
        if (!ok) { log('재생목록 피드 0개 / ' + censusRenderers(data)); }
        postDiag();
        appendSpecialPlaylists(cachedLibrary || []);
      })
      .catch(function (error) {
        diag.directStatus = 'fail:' + String((error && error.message) || error);
        log('보관함 직접 호출 실패: ' + diag.directStatus);
        postDiag();
        /*
         * 최후 수단인 "페이지 이동 후 도청"은 재생을 끊는다.
         * 그래서 아무것도 재생 중이 아닐 때만 시도한다.
         */
        var media = mediaEl();
        if (awaitingLibrary && (!media || media.paused)) { openLibraryByNavigation(); }
      });

    return true;
  }

  /* ================================================================== *
   * 재생목록 상세 (곡 목록)
   * ================================================================== */

  function fixedColumnText(renderer, index) {
    var column = renderer.fixedColumns && renderer.fixedColumns[index];
    var inner = column && column.musicResponsiveListItemFixedColumnRenderer;
    return inner ? runsToText(inner.text) : '';
  }

  /** watchEndpoint.videoId 를 renderer 어디에 있든 찾아낸다. */
  function deepFindVideoId(node, depth) {
    if (!node || typeof node !== 'object' || depth > 10) { return ''; }
    if (node.watchEndpoint && typeof node.watchEndpoint.videoId === 'string') {
      return node.watchEndpoint.videoId;
    }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindVideoId(node[keys[i]], depth + 1);
      if (found) { return found; }
    }
    return '';
  }

  /** 유튜브 재생목록 안의 영상 항목(playlistVideoRenderer). */
  function videoRendererToTrack(renderer) {
    var videoId = renderer.videoId || deepFindVideoId(renderer.navigationEndpoint, 0);
    if (!videoId) { return null; }

    var title = runsToText(renderer.title);
    if (!title) { return null; }

    return {
      videoId: videoId,
      title: title,
      artist:
        runsToText(renderer.shortBylineText) ||
        runsToText(renderer.longBylineText) ||
        runsToText(renderer.videoOwnerText),
      duration:
        runsToText(renderer.lengthText) ||
        (renderer.lengthSeconds ? '' : ''),
      thumbnailUrl: deepFindThumbnail(renderer.thumbnail, 0, ROW_THUMBNAIL_WIDTH)
    };
  }

  function rendererToTrack(renderer) {
    /*
     * videoId 가 어디 있는지는 레이아웃마다 다르다.
     * 예전 목록은 playlistItemData 에, 새 레이아웃은 재생 버튼의 watchEndpoint 에 있다.
     * 하나만 보면 특정 재생목록에서 통째로 0곡이 된다.
     */
    var videoId =
      (renderer.playlistItemData && renderer.playlistItemData.videoId) ||
      deepFindVideoId(renderer.overlay, 0) ||
      deepFindVideoId(renderer, 0);
    if (!videoId) { return null; }

    var title = flexColumnText(renderer, 0);
    if (!title) { return null; }

    return {
      videoId: videoId,
      title: title,
      /* 두 번째 열은 "아티스트 · 앨범 · 재생시간" 이 섞여 오기도 한다. 그대로 보여 준다. */
      artist: flexColumnText(renderer, 1),
      duration: fixedColumnText(renderer, 0),
      thumbnailUrl: deepFindThumbnail(renderer.thumbnail, 0, ROW_THUMBNAIL_WIDTH)
    };
  }

  /**
   * next 응답(재생 큐)의 곡 항목.
   *
   * browse 와 달리 여기는 videoId·제목·아티스트·길이가 한 곳에 평평하게 들어 있다.
   */
  function panelToTrack(renderer) {
    var videoId = renderer.videoId || deepFindVideoId(renderer.navigationEndpoint, 0);
    if (!videoId) { return null; }

    var title = runsToText(renderer.title);
    if (!title) { return null; }

    return {
      videoId: videoId,
      title: title,
      artist: runsToText(renderer.longBylineText) || runsToText(renderer.shortBylineText),
      duration: runsToText(renderer.lengthText),
      thumbnailUrl: deepFindThumbnail(renderer.thumbnail, 0, ROW_THUMBNAIL_WIDTH)
    };
  }

  /**
   * 세 가지 응답 형태를 모두 받아들인다.
   *   - playlistVideoRenderer          : 유튜브 재생목록 browse 응답 (기본)
   *   - playlistPanelVideoRenderer     : next(재생 큐) 응답
   *   - musicResponsiveListItemRenderer: YouTube Music 쪽 응답
   */
  function collectTracks(root) {
    var out = [];
    var seen = {};

    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 30) { return; }

      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) { walk(node[i], depth + 1); }
        return;
      }

      var track = null;
      if (node.playlistVideoRenderer) {
        track = videoRendererToTrack(node.playlistVideoRenderer);
      } else if (node.playlistPanelVideoRenderer) {
        track = panelToTrack(node.playlistPanelVideoRenderer);
      } else if (node.musicResponsiveListItemRenderer) {
        track = rendererToTrack(node.musicResponsiveListItemRenderer);
      }

      if (track && !seen[track.videoId]) {
        seen[track.videoId] = true;
        out.push(track);
      }

      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) { walk(node[keys[k]], depth + 1); }
    })(root, 0);

    return out;
  }

  /**
   * 응답 안에 등장하는 *Renderer 이름을 전부 세어 본다.
   *
   * 유튜브가 레이아웃을 바꾸면 우리가 찾던 renderer 가 통째로 사라진다.
   * 그때 "무엇으로 바뀌었는지"를 추측하지 않고 바로 알기 위한 도구다.
   */
  function censusRenderers(root) {
    var counts = {};

    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 30) { return; }
      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) { walk(node[i], depth + 1); }
        return;
      }
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key.length > 8 && key.indexOf('Renderer') === key.length - 8) {
          counts[key] = (counts[key] || 0) + 1;
        }
        walk(node[key], depth + 1);
      }
    })(root, 0);

    var names = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    var parts = [];
    for (var n = 0; n < names.length && n < 12; n++) {
      parts.push(names[n] + '=' + counts[names[n]]);
    }
    return parts.join(' ');
  }

  /**
   * 재생목록 ID 앞에 VL 을 붙이면 그 목록의 상세를 조회하는 browseId 가 된다.
   * 결과를 캐시해 두면 "첫 곡부터 재생" 이 곧바로 videoId 를 쓸 수 있다.
   */
  var tracksByPlaylist = {};

  /** 재생목록 ID 앞에 VL 을 붙이면 그 목록의 상세를 조회하는 browseId 가 된다. */
  function playlistBrowseId(playlistId) {
    return 'VL' + playlistId;
  }

  /**
   * HTML 안에 박혀 오는 ytInitialData 를 통째로 꺼낸다.
   *
   * 정규식으로 자르면 중첩 괄호에서 깨지므로 중괄호 짝을 세어 정확히 잘라낸다.
   * 문자열 리터럴 안의 괄호에 속지 않도록 따옴표 상태도 함께 추적한다.
   */
  function extractInitialData(html) {
    var marker = html.indexOf('ytInitialData');
    if (marker === -1) { return null; }

    var start = html.indexOf('{', marker);
    if (start === -1) { return null; }

    var depth = 0;
    var inString = false;
    var escaped = false;

    for (var i = start; i < html.length; i++) {
      var ch = html.charAt(i);

      if (inString) {
        if (escaped) { escaped = false; }
        else if (ch === '\\\\') { escaped = true; }
        else if (ch === '"') { inString = false; }
        continue;
      }

      if (ch === '"') { inString = true; }
      else if (ch === '{') { depth++; }
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(html.substring(start, i + 1)); } catch (e) { return null; }
        }
      }
    }
    return null;
  }

  /**
   * 재생목록의 영상 목록을 가져온다.
   *
   * 시청 페이지(/watch?list=)의 HTML 을 받아 ytInitialData 안의 재생 큐를 읽는다.
   *
   * 왜 하필 시청 페이지인가 (전부 실기기에서 확인한 결과다):
   *   - InnerTube browse(VL+id) : 헤더만 오고 영상 목록이 통째로 없음
   *   - InnerTube next(playlistId) : HTTP 404
   *   - /playlist?list= 페이지 : 헤더만 있고 영상은 지연 로드
   *   - /watch?list= 페이지 : 재생 큐가 통째로 들어 있음  ← 이것
   *
   * 화면 이동이 아니라 fetch 라서 재생 중에도 안전하다.
   */
  function fetchTracks(playlistId) {
    var url = window.location.origin + '/watch?list=' + encodeURIComponent(playlistId);

    return nativeFetch
      .call(window, url, {credentials: 'include'})
      .then(function (response) {
        if (!response.ok) { throw new Error('HTTP ' + response.status); }
        return response.text();
      })
      .then(function (html) {
        var data = extractInitialData(html);
        if (!data) { throw new Error('ytInitialData 없음'); }

        var tracks = collectTracks(data);
        if (!tracks.length) {
          log('재생목록 페이지 0곡: ' + playlistId + ' / ' + censusRenderers(data));
        }
        return tracks;
      });
  }

  function requestPlaylistTracks(playlistId) {
    return fetchTracks(playlistId)
      .then(function (tracks) {
        tracksByPlaylist[playlistId] = tracks;
        post('PLAYLIST_TRACKS', {playlistId: playlistId, tracks: tracks, error: ''});
        return tracks;
      })
      .catch(function (error) {
        var message = String((error && error.message) || error);
        log('재생목록 조회 실패: ' + playlistId + ' / ' + message);
        post('PLAYLIST_TRACKS', {playlistId: playlistId, tracks: [], error: message});
        return [];
      });
  }

  /* ================================================================== *
   * 계정 이름
   * ================================================================== */

  var accountNameRequested = false;

  function deepFindAccountName(node, depth) {
    if (!node || typeof node !== 'object' || depth > 12) { return ''; }
    if (node.accountName) {
      var text = runsToText(node.accountName);
      if (text) { return text; }
    }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindAccountName(node[keys[i]], depth + 1);
      if (found) { return found; }
    }
    return '';
  }

  function deepFindAccountPhoto(node, depth) {
    if (!node || typeof node !== 'object' || depth > 12) { return ''; }
    if (node.accountPhoto) {
      var url = deepFindThumbnail(node.accountPhoto, 0);
      if (url) { return url; }
    }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindAccountPhoto(node[keys[i]], depth + 1);
      if (found) { return found; }
    }
    return '';
  }

  /**
   * 계정 표시 이름은 DOM 어디에도 안정적으로 노출되지 않는다.
   * 계정 메뉴 엔드포인트가 유일하게 확실한 출처다. 사진도 같은 응답에 들어 있다.
   */
  function requestAccountName() {
    if (accountNameRequested) { return; }
    accountNameRequested = true;

    innertubeRequest('account/account_menu', {})
      .then(function (data) {
        var name = deepFindAccountName(data, 0);
        var photo = deepFindAccountPhoto(data, 0);
        if (!name && !photo) { return; }

        if (name) { cachedName = name; }
        if (photo) { cachedAvatar = photo; }

        lastProfileJson = '';   /* 새 값으로 즉시 다시 방송 */
        emitProfile();
      })
      .catch(function () {
        accountNameRequested = false;   /* 다음 기회에 재시도 */
      });
  }

  /* ================================================================== *
   * 계정 목록 / 계정 전환
   * ================================================================== */

  /**
   * accounts_list 응답에서 계정만 뽑는다.
   *
   * 실기기 응답에서 확인한 모양(경로는 바뀔 수 있어 깊이 탐색으로 찾는다):
   *   multiPageMenuRenderer.sections[].accountSectionListRenderer
   *     .contents[].accountItemSectionRenderer.contents[].accountItem
   *       { accountName, accountPhoto, isSelected, hasChannel, serviceEndpoint }
   *
   * serviceEndpoint 안의 accountSigninToken.signinUrl 이 전환의 열쇠다.
   * 유튜브 자신의 계정 전환기(feature=masthead_switcher)가 쓰는 바로 그 주소라,
   * 그리로 이동하면 서버가 활성 계정을 바꿔 주고 next 로 되돌려 준다.
   */
  function signinUrlOf(item) {
    var endpoint = item.serviceEndpoint &&
      item.serviceEndpoint.selectActiveIdentityEndpoint;
    var tokens = (endpoint && endpoint.supportedTokens) || [];
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i] && tokens[i].accountSigninToken;
      if (token && token.signinUrl) { return String(token.signinUrl); }
    }
    return '';
  }

  function collectAccounts(node, depth, out, seen) {
    if (!node || typeof node !== 'object' || depth > 14) { return out; }

    if (node.accountName && node.serviceEndpoint) {
      var name = deepFindAccountName(node.accountName, 0) ||
        (node.accountName.simpleText || '');
      var signinUrl = signinUrlOf(node);
      /* 전환할 방법이 없는 항목은 목록에 올리지 않는다. 눌러도 아무 일이 없다. */
      if (name && signinUrl && !seen[signinUrl]) {
        seen[signinUrl] = true;
        out.push({
          name: name,
          photoUrl: upscale(deepFindThumbnail(node.accountPhoto, 0) || ''),
          isSelected: !!node.isSelected,
          signinUrl: signinUrl
        });
      }
      return out;
    }

    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      collectAccounts(node[keys[i]], depth + 1, out, seen);
    }
    return out;
  }

  function requestAccounts() {
    innertubeRequest('account/accounts_list', {})
      .then(function (data) {
        post('ACCOUNTS', collectAccounts(data, 0, [], {}));
      })
      .catch(function () {
        /* 실패하면 조용히 빈 목록. 계정 전환은 구글 화면으로도 갈 수 있다. */
        post('ACCOUNTS', []);
      });
  }

  /**
   * 계정 전환.
   *
   * 쿠키를 건드리지 않는다. 멀티로그인의 활성 계정 선택은 서버가 중재하므로
   * 손으로 쿠키를 바꿔 끼우는 방식은 되다 말다 한다. 유튜브가 스스로 쓰는
   * 경로로 이동시키면 서버가 세션을 갈아 주고 돌아온다.
   *
   * 이동 뒤에는 문서가 새로 뜨고 브릿지도 다시 살아나므로, 앱은 READY 를 받아
   * 평소대로 상태를 다시 맞추면 된다.
   */
  function switchAccount(signinUrl) {
    if (!signinUrl) { return; }
    window.location.href = signinUrl.indexOf('http') === 0
      ? signinUrl
      : window.location.origin + signinUrl;
  }

  /* 직접 호출이 불가능할 때의 폴백: 보관함 페이지로 이동해 응답/인라인 데이터를 읽는다. */
  function openLibraryByNavigation() {
    if (isLibraryPath()) {
      scanInitialData(6);
      window.setTimeout(function () { scanRenderedLibrary(); postDiag(); }, 1500);
      return;
    }
    navigate('/library/playlists');
    window.setTimeout(function () { scanRenderedLibrary(); postDiag(); }, 4000);
  }

  /* ytInitialData 는 body 의 인라인 스크립트가 늦게 채우기도 한다. 잠깐 재시도. */
  function scanInitialData(retriesLeft) {
    if (!isLibraryPath()) { return; }
    if (!window.ytInitialData) {
      if (retriesLeft > 0) {
        window.setTimeout(function () { scanInitialData(retriesLeft - 1); }, 500);
      }
      return;
    }
    diag.initialDataSeen = true;
    try {
      if (!onLibraryData(window.ytInitialData) && retriesLeft > 0) {
        window.setTimeout(function () { scanInitialData(retriesLeft - 1); }, 500);
      }
    } catch (e) {}
  }

  /* InnerTube 가 끝내 안 잡히는 경우를 위한 DOM 폴백(가상화 때문에 일부만 잡힐 수 있음) */
  function scanRenderedLibrary() {
    if (!awaitingLibrary) { return; }
    var anchors = document.querySelectorAll('a[href*="browse/VL"]');
    var out = [];
    var seen = {};

    for (var i = 0; i < anchors.length; i++) {
      var href = anchors[i].getAttribute('href') || '';
      var match = href.match(/browse\\/VL([^&?\\/]+)/);
      if (!match) { continue; }
      var id = match[1];
      if (seen[id]) { continue; }

      var card = anchors[i].closest('ytmusic-two-row-item-renderer, ytmusic-responsive-list-item-renderer') || anchors[i];
      var titleNode = card.querySelector('.title, [title]');
      var title = titleNode
        ? (titleNode.getAttribute('title') || titleNode.textContent || '').trim()
        : (anchors[i].textContent || '').trim();
      if (!title) { continue; }

      var img = card.querySelector('img');
      seen[id] = true;
      out.push({
        id: id,
        title: title,
        subtitle: '',
        thumbnailUrl: img ? upscale(img.src || '') : ''
      });
    }

    if (out.length) {
      awaitingLibrary = false;
      post('LIBRARY', out);
    }
  }

  /* ================================================================== *
   * 네트워크 도청 - 광고 차단(prune)은 AdBlockScriptlet 이 이미 끝낸 상태
   * ================================================================== */

  function isPlayerRequest(url) { return url.indexOf('/youtubei/v1/player') !== -1; }
  function isBrowseRequest(url) { return url.indexOf('/youtubei/v1/browse') !== -1; }

  /*
   * 로그인 판정은 DOM 이나 ytcfg 에 기대면 안 된다.
   * 모바일/데스크톱 레이아웃마다 셀렉터가 다르고 렌더 타이밍도 제각각이라
   * "로그인했는데 로그인 필요라고 뜨는" 상황이 생긴다.
   *
   * 대신 InnerTube 응답에 항상 들어 있는 responseContext.mainAppWebResponseContext.loggedOut
   * 과, 로그인 상태에서만 붙는 Authorization(SAPISIDHASH) 헤더를 본다. 둘 다 레이아웃과 무관하다.
   */
  var sessionLoggedIn = false;

  /**
   * 세션 판정. '' 은 "아직 모른다"이며 밖으로 내보내지 않는다.
   *
   * PROFILE 과 나누어 두는 이유: PROFILE 은 "지금 아는 한 이렇다"를 계속 갱신하는
   * 값이라 판정 전에도 isLoggedIn:false 가 나간다. 그걸 로그아웃으로 읽으면 앱이
   * 로그인 화면을 한 번 번쩍이고 곧 되돌린다. 판정은 확정됐을 때 딱 한 번만 말한다.
   */
  var sessionVerdict = '';

  function decideSession(verdict) {
    if (!onYouTube() || sessionVerdict === verdict) { return; }
    sessionVerdict = verdict;
    post('SESSION', {status: verdict});
  }

  function markLoggedIn() {
    decideSession('signedIn');
    if (sessionLoggedIn) { return; }
    sessionLoggedIn = true;
    lastProfileJson = '';   /* 즉시 다시 방송되도록 */
    emitProfile();
    /* 로그인이 확인된 다음에야 계정 이름을 물어볼 수 있다. */
    requestAccountName();
  }

  function readLoggedOutFlag(data) {
    var context = data && data.responseContext && data.responseContext.mainAppWebResponseContext;
    if (!context || typeof context.loggedOut !== 'boolean') { return; }
    if (context.loggedOut === false) { markLoggedIn(); return; }
    /* 유튜브가 직접 "로그아웃 상태"라고 답했다. 이보다 확실한 근거는 없다. */
    decideSession('signedOut');
  }

  /**
   * ytcfg 의 LOGGED_IN 을 판정 근거로 쓴다.
   *
   * 아직 채워지지 않았으면 undefined 라 아무 말도 하지 않는다 —— 그 상태를
   * 로그아웃으로 읽는 것이 바로 깜빡임의 원인이다. boolean 일 때만 결론을 낸다.
   */
  function checkConfigVerdict() {
    if (sessionVerdict || !onYouTube()) { return; }
    var flag;
    try {
      flag = window.ytcfg && typeof window.ytcfg.get === 'function'
        ? window.ytcfg.get('LOGGED_IN')
        : undefined;
    } catch (e) { return; }
    if (typeof flag !== 'boolean') { return; }
    decideSession(flag ? 'signedIn' : 'signedOut');
  }

  function hasAuthHeader(init) {
    if (!init || !init.headers) { return false; }
    var headers = init.headers;
    try {
      if (typeof headers.get === 'function') { return !!headers.get('Authorization'); }
      var keys = Object.keys(headers);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === 'authorization' && headers[keys[i]]) { return true; }
      }
    } catch (e) {}
    return false;
  }

  function inspectResponse(url, data, isLibraryBrowse) {
    if (!data) { return; }
    readLoggedOutFlag(data);
    if (isBrowseRequest(url)) { diag.browseSeen++; }
    if (isPlayerRequest(url)) {
      if (!firstPlayerSeen) {
        firstPlayerSeen = true;
        log('첫 player 응답 관측 (차단 준비=' + (!!window.__YTM_AD_ACTIVE__) + ')');
      }
      rememberPlayerResponse(data);
      emitTrack(true);
      return;
    }
    /*
     * 홈 화면에도 재생목록 카드가 있으므로 아무 browse 응답이나 받으면 안 된다.
     * 요청 본문의 browseId 로 "내 재생목록" 요청만 정확히 골라낸다.
     */
    if (isBrowseRequest(url) && (isLibraryBrowse || (awaitingLibrary && isLibraryPath()))) {
      try { onLibraryData(data); } catch (e) {}
    }
  }

  var nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function (input, init) {
      var url = '';
      var body = '';
      /* fetch(Request) 형태로도 호출된다. 그때는 헤더/본문이 input 에 들어 있다. */
      var source = init;
      try {
        url = typeof input === 'string' ? input : ((input && input.url) || '');
        if (init && typeof init.body === 'string') {
          body = init.body;
        } else if (input && typeof input !== 'string' && input.headers) {
          source = input;
        }
      } catch (e) {}

      var promise = nativeFetch.apply(this, arguments);

      if (url.indexOf('/youtubei/v1/') !== -1) {
        if (hasAuthHeader(source)) { markLoggedIn(); }
        if (body) {
          captureInnertube(url, source, body);
        } else if (source && source !== init && typeof source.clone === 'function') {
          /* Request 본문은 비동기로만 읽을 수 있다. */
          try {
            source.clone().text().then(function (text) {
              captureInnertube(url, source, text);
            }, function () {});
          } catch (e) {}
        }
      }

      if (url && (isPlayerRequest(url) || isBrowseRequest(url))) {
        var isLibraryBrowse = body.indexOf('FEplaylist_aggregation') !== -1;
        promise.then(function (response) {
          try {
            response.clone().json().then(
              function (data) { try { inspectResponse(url, data, isLibraryBrowse); } catch (e) {} },
              function () {}
            );
          } catch (e) {}
        }, function () {});
      }

      return promise;
    };
  }

  /* ================================================================== *
   * 재생 상태 방송
   * ================================================================== */

  var lastTrackJson = '';

  function currentVideoId() {
    var player = moviePlayer();
    try {
      if (player && typeof player.getVideoData === 'function') {
        var data = player.getVideoData();
        if (data && isValidVideoId(data.video_id)) { return data.video_id; }
      }
    } catch (e) {}

    var match = window.location.href.match(/[?&]v=([^&]+)/);
    var fromUrl = match ? match[1] : '';
    return isValidVideoId(fromUrl) ? fromUrl : '';
  }

  function domText(selector) {
    var node = document.querySelector(selector);
    return node ? String(node.textContent || '').replace(/\\s+/g, ' ').trim() : '';
  }

  function buildTrack() {
    var media = mediaEl();
    var videoId = currentVideoId();
    var meta = resolveMeta(videoId);
    if (!videoId && meta.videoId) { videoId = meta.videoId; }

    var playerData = null;
    try {
      var player = moviePlayer();
      if (player && typeof player.getVideoData === 'function') { playerData = player.getVideoData(); }
    } catch (e) {}

    /*
     * 곡 정보를 내보내도 되는 상태인가.
     *
     *  - 어느 곡인지 확정되지 않았거나(videoId 없음)
     *  - 지금 재생 중인 것이 광고이면
     *
     * 아무 이름도 내보내지 않는다. 빈 값이면 화면이 자기 안내문을 쓴다 ——
     * 광고의 토큰 문자열을 곡 제목인 양 보여 주는 것보다 낫다.
     */
    var showingAd = false;
    try {
      showingAd = !!(window.__YTM_AD_ACTIVE__ && window.__YTM_AD_ACTIVE__());
    } catch (e) {}

    /*
     * 이름을 붙여도 되는 조건.
     *
     *  - /watch 화면일 것. 이 앱이 곡을 트는 곳은 거기뿐이다. 보관함 화면에서도
     *    플레이어가 광고 소재를 미리 물고 있어서 그럴듯한 ID 와 토큰 제목이
     *    딸려 온다(실측: ID "ZHLe92VmAnM", 제목 "kyaNd5UA").
     *  - 소리를 낼 미디어가 있을 것.
     *  - 지금 나오는 게 광고가 아닐 것.
     *
     * 하나라도 아니면 빈 값을 내보내고, 화면이 자기 안내문을 쓴다.
     */
    var canName =
      window.location.pathname === '/watch' && !!videoId && !!media && !showingAd;
    var title = canName ? (meta.title || (playerData && playerData.title) || '') : '';
    var artist = canName
      ? (meta.artist || cleanArtist(playerData && playerData.author) || '')
      : '';


    /* 커버도 같은 기준이다. 광고 썸네일을 앨범아트 자리에 올릴 이유가 없다. */
    var cover = canName
      ? (meta.coverUrl || 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg')
      : '';

    var duration = 0;
    if (media && isFinite(media.duration) && media.duration > 0) {
      duration = Math.floor(media.duration);
    }

    return {
      videoId: videoId,
      title: title,
      artist: artist,
      coverUrl: cover,
      isPlaying: !!(media && !media.paused && !media.ended && media.readyState > 2),
      position: media ? Math.floor(media.currentTime || 0) : 0,
      duration: duration,
      /*
       * 시작 대기 중이거나, 버퍼링으로 끊겼거나, 광고가 지나가는 중이거나.
       * 셋 다 "아직 듣고 싶은 소리가 나오지 않는다".
       */
      isLoading: isPreparing(videoId) || (userWantsPlayback && audio.stalled) ||
        (userWantsPlayback && showingAd)
    };
  }

  var lastLoggedTrack = '';
  var firstPlayerSeen = false;

  function emitTrack(force) {
    if (!onYouTube()) { return; }
    var track = buildTrack();
    var json = JSON.stringify(track);
    if (!force && json === lastTrackJson) { return; }
    lastTrackJson = json;

    /* 곡이나 재생/정지 상태가 바뀔 때만 한 줄 남긴다(위치 변화로는 남기지 않는다). */
    var signature = track.videoId + '|' + track.isPlaying;
    if (signature !== lastLoggedTrack) {
      lastLoggedTrack = signature;
      log((track.isPlaying ? '재생중 ' : '정지 ') + track.title);
    }

    post('TRACK', track);
  }

  /* ================================================================== *
   * 로그인 상태 / 프로필
   * ================================================================== */

  var lastProfileJson = '';
  var cachedAvatar = '';
  var cachedName = '';

  /*
   * 프로필은 DOM 에서 긁지 않는다.
   *
   * 예전에는 문서 전체의 <img> 를 훑어 아바타를 찾고 alt 속성을 이름으로 썼는데,
   *   - 문서 전체 스캔이 비싸고,
   *   - 레이아웃이 바뀌면 조용히 실패하며,
   *   - alt 가 비어 있으면 진짜 이름을 빈 문자열로 덮어썼다.
   * 이름과 사진 모두 account_menu 응답 한 번으로 정확하게 받는다(requestAccountName).
   */
  function emitProfile() {
    if (!onYouTube()) { return; }

    /* 네트워크 신호가 1순위. ytcfg 는 보조 신호일 뿐이다. */
    var loggedIn = sessionLoggedIn;
    if (!loggedIn) {
      try {
        loggedIn = !!(window.ytcfg && typeof window.ytcfg.get === 'function' && window.ytcfg.get('LOGGED_IN'));
      } catch (e) {}
    }

    /*
     * 이름을 아직 못 받았으면 빈 문자열로 둔다.
     * '내 계정' 같은 가짜 이름을 넣으면 화면이 그걸 진짜 이름처럼 보여 주게 된다.
     * 무엇을 표시할지는 화면이 정한다.
     */
    var profile = {
      isLoggedIn: loggedIn,
      name: loggedIn ? cachedName : '',
      avatarUrl: loggedIn ? cachedAvatar : ''
    };

    var json = JSON.stringify(profile);
    if (json === lastProfileJson) { return; }
    lastProfileJson = json;
    post('PROFILE', profile);
  }

  /* ================================================================== *
   * 재생 제어
   * ================================================================== */

  function play() {
    var player = moviePlayer();
    try {
      if (player && typeof player.playVideo === 'function') { player.playVideo(); return; }
    } catch (e) {}
    var media = mediaEl();
    if (media) {
      var result = media.play();
      if (result && typeof result.catch === 'function') { result.catch(function () {}); }
      return;
    }
    clickFirst('#play-pause-button');
  }

  function pause() {
    /* 사용자가 직접 멈춘 것이므로 되살리기도, 준비 중 표시도 걷는다. */
    stopWantingPlayback();
    endPreparing();
    var player = moviePlayer();
    try {
      if (player && typeof player.pauseVideo === 'function') { player.pauseVideo(); return; }
    } catch (e) {}
    var media = mediaEl();
    if (media) { media.pause(); return; }
    clickFirst('#play-pause-button');
  }

  function toggle() {
    var media = mediaEl();
    if (!media) { requestPlayback(); play(); return; }
    if (media.paused) { requestPlayback(); play(); } else { pause(); }
    emitTrack(true);
  }

  /*
   * 이전/다음.
   *
   * 목표 videoId 를 빈 문자열로 열어 둔다. 유튜브의 큐가 무엇을 다음으로 볼지는
   * (자동재생·셔플 때문에) 우리가 단정할 수 없으므로, 특정 곡을 지목하는 대신
   * "지금과 다른 곡에서 소리가 나기 시작하면 끝" 으로 판정하게 한다.
   *
   * 준비 상태를 여는 것이 핵심이다. 이게 없으면 버튼을 눌러도 화면이 몇 초 동안
   * 아무 반응이 없어 멈춘 것처럼 보인다.
   */
  function next() {
    beginPreparing('');
    requestPlayback();

    var player = moviePlayer();
    try {
      if (player && typeof player.nextVideo === 'function') { player.nextVideo(); return; }
    } catch (e) {}
    clickFirst('.next-button, tp-yt-paper-icon-button.next-button');
  }

  function prev() {
    beginPreparing('');
    requestPlayback();

    var player = moviePlayer();
    try {
      if (player && typeof player.previousVideo === 'function') { player.previousVideo(); return; }
    } catch (e) {}
    clickFirst('.previous-button, tp-yt-paper-icon-button.previous-button');
  }

  /**
   * 재생 음량. 0~1.
   *
   * 광고 차단이 쓰는 음소거(media.muted)와는 다른 축이다. 서로 덮어쓰지 않는다.
   */
  function setVolume(level) {
    var clamped = Math.max(0, Math.min(1, Number(level) || 0));

    var player = moviePlayer();
    try {
      if (player && typeof player.setVolume === 'function') {
        player.setVolume(Math.round(clamped * 100));
        return;
      }
    } catch (e) {}

    var media = mediaEl();
    if (media) {
      try { media.volume = clamped; } catch (e) {}
    }
  }

  function seek(seconds) {
    /*
     * 사용자가 직접 옮긴 위치를 되돌리면 안 된다.
     * (enforceStartFromBeginning 도 여기를 거치지만, 그쪽은 이미 해제한 뒤에 부른다)
     */
    disarmStartGuard();

    var player = moviePlayer();
    try {
      if (player && typeof player.seekTo === 'function') { player.seekTo(seconds, true); emitTrack(true); return; }
    } catch (e) {}
    var media = mediaEl();
    if (media) { try { media.currentTime = seconds; emitTrack(true); } catch (e) {} }
  }

  /* ================================================================== *
   * SPA 라우팅 (전체 리로드 없이 화면 전환)
   * ================================================================== */

  /*
   * 유튜브 웹앱의 루트 엘리먼트 후보.
   *
   *   ytd-app     www.youtube.com (지금 이 앱이 쓰는 곳)
   *   ytmusic-app music.youtube.com
   *
   * 이름이 앞에 있는 것부터 찾는다. 유튜브가 루트 이름을 바꾸면 여기만 고치면 된다.
   */
  var APP_ROOTS = ['ytd-app', 'ytmusic-app'];

  function appRoot() {
    for (var i = 0; i < APP_ROOTS.length; i++) {
      var el = document.querySelector(APP_ROOTS[i]);
      if (el) { return el; }
    }
    return null;
  }

  var missingRootWarned = false;

  /**
   * 유튜브의 라우터를 직접 부른다.
   *
   * 웹앱이 스스로 화면을 바꿀 때 쓰는 이벤트를 그대로 쏜다. 앵커를 만들어
   * 클릭을 흉내내는 방식이 데스크톱에서 통하지 않기 때문이다 —— 그쪽 핸들러는
   * href 가 아니라 엘리먼트에 붙은 endpoint 객체(data)를 읽는데, 우리가 만든
   * 평범한 <a> 에는 그게 없어서 핸들러가 빠지고 브라우저가 링크를 그냥 따라간다.
   * 그러면 문서를 통째로 다시 받는다.
   *
   * @return 이벤트를 쏘았으면 true(먹혔는지는 호출부가 URL 로 확인한다).
   */
  function routerNavigate(path, videoId, playlistId) {
    var root = appRoot();
    if (!root || typeof CustomEvent !== 'function') { return false; }

    try {
      var endpoint = {
        commandMetadata: {
          webCommandMetadata: {url: path, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832}
        }
      };

      if (videoId) {
        endpoint.watchEndpoint = {videoId: videoId, startTimeSeconds: START_AT_SECONDS};
        if (playlistId) { endpoint.watchEndpoint.playlistId = playlistId; }
      }

      root.dispatchEvent(new CustomEvent('yt-navigate', {
        bubbles: true,
        cancelable: true,
        composed: true,
        detail: {endpoint: endpoint}
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function spaNavigate(path) {
    try {
      var link = document.createElement('a');
      link.className = 'yt-simple-endpoint';
      link.href = path;
      link.style.display = 'none';

      /*
       * 반드시 앱 루트 "안"에 넣어야 한다. 유튜브의 라우터는 앱 루트 엘리먼트에
       * 위임 리스너를 걸어 두는데, body 직속으로 붙이면 클릭 이벤트가 앱 루트를
       * 통과하지 않아 라우터가 반응하지 않는다. 그러면 브라우저가 링크를 그대로
       * 따라가 문서를 통째로 다시 받는다 —— 실기기에서 2~3초짜리 전환이 15초가
       * 되고, 페이지의 JS 상태(재생 준비 상태·곡 목록 캐시·광고 차단 수)가
       * 전부 초기화된다.
       */
      var root = appRoot();
      if (!root && !missingRootWarned) {
        missingRootWarned = true;
        log('앱 루트를 못 찾음 -> SPA 라우팅 불가(전체 로드로 떨어짐). APP_ROOTS 확인 필요');
      }

      var host = root || document.body || document.documentElement;
      host.appendChild(link);

      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      window.setTimeout(function () {
        if (link.parentNode) { link.parentNode.removeChild(link); }
      }, 200);
      return true;
    } catch (e) {
      return false;
    }
  }

  /*
   * 전체 로드(location.href) 폴백은 일부러 두지 않는다.
   * Premium 미가입 계정은 문서 요청이 /musicpremium 으로 되돌려지기 때문에,
   * 폴백이 오히려 앱을 업셀 페이지에 가둬 버린다. 대신 SPA 이동을 여러 번 시도한다.
   */
  function navigate(path, videoId, playlistId) {
    var before = window.location.pathname + window.location.search;
    if (before === path) { return; }

    function moved() { return window.location.pathname + window.location.search !== before; }

    /*
     * 1순위는 라우터 직접 호출이다. 이게 먹으면 문서를 다시 받지 않으므로
     * 전환이 빠르고, 페이지의 JS 상태(재생 준비 상태·곡 목록 캐시·광고 차단 수)도
     * 살아남는다.
     */
    if (ROUTER_NAVIGATION && routerNavigate(path, videoId, playlistId)) {
      window.setTimeout(function () {
        if (moved()) { log('SPA 라우팅: 라우터 호출로 이동'); return; }
        anchorNavigate();
      }, 400);
      return;
    }

    anchorNavigate();

    /* 2순위. 데스크톱에서는 대개 전체 로드로 떨어지지만 아무것도 안 하는 것보단 낫다. */
    function anchorNavigate() {
      var attempts = 0;

      (function attempt() {
        if (moved()) { return; }

        if (attempts >= 4) {
          diag.navFallback = true;
          log('SPA 라우팅 실패: ' + path);
          postDiag();
          return;
        }

        attempts++;
        spaNavigate(path);
        window.setTimeout(attempt, 800);
      })();
    }
  }

  /* ================================================================== *
   * /watch 진입 — 이동만 하고 끝내지 않는다
   *
   * SPA 라우팅이 먹지 않거나, 이동은 됐는데 플레이어가 곡을 잡지 못하는 경우가 있다
   * (재생바 길이가 0:00 인 채로 멈춰 있는 증상). 그래서 이동 후 실제로 영상이
   * 로드됐는지 확인하고, 안 됐으면 플레이어 API 로 직접 물린다.
   * ================================================================== */

  /* ================================================================== *
   * 재생 진행 관측 — "소리가 실제로 나고 있는가"
   *
   * paused 가 false 인 것만으로는 부족하다. 플레이어가 재생 상태로 들어간 뒤에도
   * 버퍼링 중이면 소리는 나지 않고, 그때 로딩 표시를 걷으면 "재생 중이라는데
   * 왜 조용하지"가 된다.
   *
   * 그래서 상태 플래그가 아니라 재생 위치의 "전진"으로 판정한다. timeupdate 는
   * 초당 네 번쯤 오므로 실제로 소리가 나기 시작한 순간을 250ms 안에 잡는다.
   * 이 구획은 판정만 하고 아무것도 지시하지 않는다.
   * ================================================================== */

  var audio = {videoId: '', lastTime: -1, audible: false, stalled: false};

  function resetAudioObservation(videoId) {
    audio = {videoId: videoId || '', lastTime: -1, audible: false, stalled: false};
  }

  function observePlayback() {
    var media = mediaEl();
    if (!media) { return; }

    /* 곡이 바뀌면 이전 곡의 관측은 아무 의미가 없다. */
    var videoId = currentVideoId();
    if (videoId !== audio.videoId) { resetAudioObservation(videoId); }

    var now = media.currentTime || 0;

    if (media.paused || media.ended) {
      /* 멈춰 있는 동안은 끊긴 것이 아니다. */
      audio.stalled = false;
      audio.lastTime = now;
      return;
    }

    if (isFinite(media.duration) && media.duration > 0) { markPhase('길이확보'); }
    if (!media.paused) { markPhase('재생상태'); }

    if (audio.lastTime >= 0 && now > audio.lastTime) {
      if (!audio.audible) { markPhase('소리남'); reportPhases(); }
      audio.audible = true;
      audio.stalled = false;
    }
    audio.lastTime = now;
  }

  /** 버퍼링으로 소리가 끊겼다(waiting/stalled 이벤트). */
  function markStalled() {
    if (audio.audible) { audio.stalled = true; }
  }

  function isAudible(videoId) {
    return audio.videoId === videoId && audio.audible;
  }

  /* ================================================================== *
   * 시작 구간 계측
   *
   * "느리다"는 말만으로는 고칠 수 없다. 곡을 고른 순간부터 소리가 날 때까지를
   * 몇 개의 관문으로 쪼개 각각 몇 ms 가 걸렸는지 남긴다. 어느 구간이 범인인지
   * 로그 한 줄로 드러난다.
   * ================================================================== */

  var phase = null;   /* { at: number, marks: [] } */

  function beginPhases() { phase = {at: Date.now(), marks: []}; }

  function markPhase(name) {
    if (!phase) { return; }
    for (var i = 0; i < phase.marks.length; i++) {
      if (phase.marks[i].name === name) { return; }   /* 첫 도달만 기록 */
    }
    phase.marks.push({name: name, ms: Date.now() - phase.at});
  }

  /*
   * 준비 중에 플레이어가 어떤 상태를 거치는지 남긴다.
   *
   * "느리다"의 정체가 광고인지(ad-showing), 버퍼링인지(state=3), 아예 시작을
   * 안 한 것인지(state=-1) 구분하려면 이 전이를 봐야 한다.
   *   -1 미시작 · 0 종료 · 1 재생 · 2 정지 · 3 버퍼링 · 5 대기
   */
  var lastPlayerState = '';

  function tracePlayerState() {
    /*
     * 재생을 원하는데 아직 소리가 안 나는 구간만 본다.
     * pendingPlay 로 묶지 않는 이유: 문서가 다시 로드되면 그 상태가 사라져
     * 정작 궁금한 구간이 추적에서 빠진다.
     */
    if (!userWantsPlayback || audio.audible) { lastPlayerState = ''; return; }

    var player = moviePlayer();
    if (!player) { return; }

    var state = '';
    try { state = String(player.getPlayerState ? player.getPlayerState() : '?'); } catch (e) { state = '!'; }

    var cls = String(player.className || '');
    var ad = cls.indexOf('ad-showing') !== -1 || cls.indexOf('ad-interrupting') !== -1;
    var signature = state + '|' + ad;

    if (signature === lastPlayerState) { return; }
    lastPlayerState = signature;

    log('플레이어 상태 state=' + state + (ad ? ' 광고표시' : '') + ' cls=' + cls.substring(0, 70));
  }

  function reportPhases() {
    if (!phase || !phase.marks.length) { return; }

    var parts = [];
    for (var i = 0; i < phase.marks.length; i++) {
      parts.push(phase.marks[i].name + '=' + phase.marks[i].ms);
    }
    log('시작 구간(ms) ' + parts.join(' '));
    phase = null;
  }

  /* ================================================================== *
   * 재생 준비 상태
   *
   * 곡을 고른 순간부터 실제로 소리가 나기까지 몇 초가 뜬다(SPA 이동 + 플레이어
   * 로드 + 자동재생 해제). 그 사이 화면이 아무 말도 안 하면 "왜 안 나오지?"가 된다.
   * 그래서 준비 중이라는 사실을 트랙 상태에 실어 보낸다.
   * ================================================================== */

  var pendingPlay = null;   /* { videoId: string, from: string, at: number } */

  /**
   * 곡을 고른 순간 호출한다. 목표 videoId 를 아직 모르면 빈 문자열로 준다.
   *
   * 시작 시점에 무엇이 재생 중이었는지 함께 남긴다. 듣던 곡이 계속 흘러나오는
   * 상태에서 다른 재생목록을 고른 경우, 그 소리를 "재생이 시작됐다"로
   * 오인하지 않기 위해서다.
   */
  function beginPreparing(videoId) {
    pendingPlay = { videoId: videoId || '', from: currentVideoId(), at: Date.now() };
    beginPhases();
  }

  function endPreparing() { pendingPlay = null; }

  var PREPARE_TIMEOUT_MS = 25000;

  /**
   * 아직 준비 중인가.
   *
   * 노린 곡을 알면 그 곡이 물렸는지 본다. 모르면 "시작할 때와 다른 곡"이
   * 실제로 소리를 내고 있는지로 판단한다.
   *
   * 어떤 이유로든 끝내 재생되지 않을 때 표시가 영원히 남지 않도록 시한을 둔다.
   */
  function isPreparing(videoId) {
    if (!pendingPlay) { return false; }

    if (Date.now() - pendingPlay.at > PREPARE_TIMEOUT_MS) {
      endPreparing();
      return false;
    }

    var arrived = pendingPlay.videoId
      ? videoId === pendingPlay.videoId
      : !!videoId && videoId !== pendingPlay.from;
    if (!arrived) { return true; }

    /*
     * 노린 곡이 물린 것만으로는 끝이 아니다. 실제로 소리가 나기 시작해야
     * 준비가 끝난 것이다 —— 그 판정은 재생 진행 관측이 맡는다.
     */
    if (!isAudible(videoId)) { return true; }

    endPreparing();
    return false;
  }

  /* ================================================================== *
   * 재생 시작 지점 — 언제나 처음부터
   *
   * 유튜브는 로그인 계정의 시청 위치를 기억했다가 그 지점부터 이어 튼다.
   * 이 앱에서는 두 가지로 손해다.
   *   - 한 시간짜리 영상의 중간으로 들어가면 그 구간의 세그먼트를 따로 받아야
   *     해서 시작이 눈에 띄게 늦다.
   *   - 재생목록에서 곡을 고르는 행위는 "처음부터 듣겠다"는 뜻이다.
   *
   * 막는 방법을 세 겹으로 둔다. 앞의 둘은 요청 단계에서 끝내고, 마지막은
   * 그 둘이 무시됐을 때만 도는 보정이다. 유튜브가 t 파라미터를 언제 존중하는지
   * 보장이 없어서 관측된 결과로 되돌리는 쪽을 남겨 둔다.
   * ================================================================== */

  var START_AT_SECONDS = 0;

  /** 이어보기로 튄 것으로 볼 최소 위치(초). 버퍼링 오차와 구분한다. */
  var RESUME_TOLERANCE_SEC = 3;

  /** 보정을 지켜보는 시간. 이 안에 안 걸리면 정상 시작으로 본다. */
  var START_GUARD_MS = 15000;

  /* { videoId: string, until: number } | null */
  var startGuard = null;

  function armStartGuard(videoId) {
    startGuard = { videoId: videoId || '', until: Date.now() + START_GUARD_MS };
  }

  function disarmStartGuard() { startGuard = null; }

  /**
   * 세 번째 겹: 저장된 위치에서 시작됐으면 처음으로 되돌린다.
   *
   * 곡을 고른 직후의 짧은 창 안에서만, 노린 곡에 대해서만, 한 번만 동작한다.
   * 정상적으로 0 부터 시작한 것을 확인하면 그 자리에서 감시를 끝내므로
   * 듣는 도중에 되감기는 일이 없다. 사용자가 직접 재생바를 옮기면(seek)
   * 그 즉시 감시를 해제한다 —— 사용자의 의도가 언제나 우선이다.
   */
  function enforceStartFromBeginning() {
    if (!startGuard) { return; }

    if (Date.now() > startGuard.until) { disarmStartGuard(); return; }
    if (startGuard.videoId && currentVideoId() !== startGuard.videoId) { return; }

    var media = mediaEl();
    if (!media || !isFinite(media.duration) || media.duration <= 0) { return; }

    if (media.currentTime > RESUME_TOLERANCE_SEC) {
      log('이어보기 위치에서 시작됨 -> 처음으로: ' + Math.floor(media.currentTime) + 's');
      disarmStartGuard();
      seek(START_AT_SECONDS);
      return;
    }

    /* 처음부터 실제로 흐르기 시작했다면 더 볼 것이 없다. */
    if (!media.paused) { disarmStartGuard(); }
  }

  /**
   * 첫 번째 겹: 주소에 시작 지점을 못박는다.
   * t 는 유튜브가 문서 단계에서 읽으므로 플레이어가 뜨기 전에 이미 반영된다.
   */
  function watchPath(videoId, playlistId) {
    var path = videoId
      ? '/watch?v=' + encodeURIComponent(videoId)
      : (playlistId ? '/watch?list=' + encodeURIComponent(playlistId) : '/watch');

    if (!videoId && !playlistId) { return path; }
    if (videoId && playlistId) { path += '&list=' + encodeURIComponent(playlistId); }

    return path + '&t=' + START_AT_SECONDS;
  }

  /** 영상이 실제로 물렸는지. 길이를 알게 됐다면 소스가 붙은 것이다. */
  function hasLoadedMedia() {
    var media = mediaEl();
    return !!(media && isFinite(media.duration) && media.duration > 0);
  }

  /**
   * "노린 곡"이 물렸는지.
   *
   * hasLoadedMedia 만으로는 부족하다. 듣던 곡이 계속 재생 중이면 그것만으로
   * 조건이 참이 되어, 새로 고른 곡이 안 물렸는데도 폴백이 걸리지 않는다.
   * (보관함에서 일부 항목만 재생되던 증상의 한 갈래)
   */
  function watchArrived(videoId, before) {
    var now = currentVideoId();
    if (videoId ? now !== videoId : now === before) { return false; }
    return hasLoadedMedia();
  }

  /**
   * 조건이 만족될 때까지 짧은 간격으로 확인하고, 시한 안에 안 되면 포기한다.
   *
   * 예전에는 그냥 setTimeout 으로 한 번만 봤는데, 그러면 SPA 이동이 실패한 경우
   * 대기 시간을 통째로 다 쓰고 나서야 다음 수단으로 넘어간다. 성공한 경우에도
   * 실패한 경우에도 손해라, 성공/실패를 알아채는 즉시 움직이도록 바꿨다.
   */
  function waitFor(check, timeoutMs, onTimeout) {
    var deadline = Date.now() + timeoutMs;

    (function poll() {
      if (check()) { return; }
      if (Date.now() >= deadline) { onTimeout(); return; }
      window.setTimeout(poll, 200);
    })();
  }


  function startWatch(videoId, playlistId) {
    beginPreparing(videoId);
    armStartGuard(videoId);
    requestPlayback();

    var before = currentVideoId();
    function arrived() { return watchArrived(videoId, before); }

    var path = watchPath(videoId, playlistId);

    /** 이동 경로. 느리지만 어디서든 통한다. */
    function goByNavigation() {
      log('재생 시작(이동): ' + path);
      markPhase('이동요청');
      navigate(path, videoId, playlistId);

      /* 이동으로 안 물렸으면 플레이어에 직접 넣어 본다. */
      waitFor(arrived, 2500, function () {
        var player = moviePlayer();
        if (videoId && player && typeof player.loadVideoById === 'function') {
          log('이동으로 안 물림 -> 플레이어에 직접 투입: ' + videoId);
          markPhase('플레이어투입');
          try {
            player.loadVideoById({videoId: videoId, startSeconds: START_AT_SECONDS});
            return;
          } catch (e) {}
        }

        /* 마지막 수단. 문서를 통째로 받는 만큼 느리므로 정말 안 될 때만 온다. */
        waitFor(arrived, 3000, function () {
          log('플레이어 API 도 실패 -> 전체 로드: ' + path);
          window.location.href = path;
        });
      });
    }

    /*
     * 플레이어 API 로 곡만 갈아 끼우는 "빠른 길"을 시도했다가 걷어냈다.
     *
     * loadPlaylist / loadVideoById 를 이미 떠 있는 watch 플레이어에 걸어 봤지만
     * 실기기에서 한 번도 곡이 바뀌지 않았다(특히 LL 같은 특수 목록). 대신 결과를
     * 기다리는 시간만 매번 더 붙었다. 되살릴 생각이면 먼저 저 API 가 이 환경에서
     * 실제로 먹는지부터 확인할 것 —— 로그의 '재생 시작' 줄로 바로 보인다.
     */
    goByNavigation();
  }

  /* ================================================================== *
   * 다음 곡 미리 받기
   *
   * 할 수 있는 것과 없는 것을 분명히 해 둔다.
   *
   * 소리를 내는 주체는 유튜브 웹 플레이어이고, 우리는 그 위에서 지시만 한다.
   * 그 플레이어는 곡마다 미디어 파이프라인을 새로 세우며, 다음 곡을 미리
   * 물려 두는 API 를 밖으로 열어 주지 않는다. 그래서 이 자리에서 "틈 없는
   * 전환"을 만들 수는 없다. 대신 다음 곡이 시작될 때 치러야 할 비용을 미리
   * 치러 둔다.
   *
   *   - /player 응답: 곡 정보와 스트리밍 주소. 미리 받아 두면 제목·아티스트·
   *     커버가 전환 즉시 뜬다(응답을 기다리며 비어 있던 구간이 사라진다).
   *   - 미디어 서버 연결: 2 바이트짜리 Range 요청으로 DNS·TLS·CDN 엣지까지만
   *     깨워 둔다. 데이터는 사실상 쓰지 않으면서 연결 수립을 임계 경로에서 뺀다.
   *
   * 지금 곡이 실제로 흐르기 시작한 뒤에만 움직인다. 시작도 하기 전에 다른
   * 요청을 끼워 넣으면 정작 듣고 싶은 곡이 늦어진다.
   * ================================================================== */

  var preloadedFor = '';   /* 어느 곡을 듣는 중에 준비를 끝냈는지 */
  var preloadedIds = {};   /* videoId -> true. 같은 곡을 두 번 받지 않는다 */

  function currentPlaylistId() {
    var match = window.location.search.match(/[?&]list=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  /**
   * 지금 재생목록의 곡 목록. 출처가 둘이다.
   *
   *   1) 재생목록을 열거나 걸 때 받아 둔 캐시
   *   2) 지금 보고 있는 /watch 페이지에 박힌 ytInitialData 의 재생 대기열
   *
   * 2 가 필요한 이유: 캐시는 페이지의 JS 상태라, 문서가 다시 로드되면
   * (재생 폴백, 안드로이드의 렌더러 회수 등) 통째로 사라진다. 그런 순간에도
   * 다음 곡이 무엇인지는 지금 페이지 안에 그대로 들어 있다.
   * 2 로 알아낸 것은 캐시에 넣어 두어 다음부터는 다시 훑지 않는다.
   */
  function playlistTracks(playlistId) {
    var cached = tracksByPlaylist[playlistId];
    if (cached && cached.length) { return cached; }

    try {
      if (!window.ytInitialData) { return []; }
      /* collectTracks 는 재생 대기열 renderer 만 받아들이므로 추천 영상이 섞이지 않는다. */
      var found = collectTracks(window.ytInitialData);
      if (found.length && playlistId) { tracksByPlaylist[playlistId] = found; }
      return found;
    } catch (e) {
      return [];
    }
  }

  /** 목록에서 지금 곡의 다음. 마지막 곡이거나 목록을 모르면 빈 문자열. */
  function nextInPlaylist(playlistId, videoId) {
    var tracks = playlistTracks(playlistId);
    if (!tracks.length || !videoId) { return ''; }

    for (var i = 0; i < tracks.length - 1; i++) {
      if (tracks[i].videoId === videoId) { return tracks[i + 1].videoId; }
    }
    return '';
  }

  /**
   * 미디어 서버로 가는 길만 열어 둔다.
   *
   * 실제 음원을 받아 두지는 않는다 —— 유튜브가 어떤 구간을 어떤 방식으로
   * 요청할지 보장이 없어서 받아 둬도 재사용된다는 보장이 없고, 그건 그냥
   * 사용자 데이터를 태우는 것이다. 연결 수립만 미리 끝낸다.
   */
  function warmMediaConnection(playerResponse) {
    try {
      var streaming = playerResponse && playerResponse.streamingData;
      var formats = (streaming && streaming.adaptiveFormats) || [];

      for (var i = 0; i < formats.length; i++) {
        var format = formats[i];
        /* url 이 없는 형식(signatureCipher)은 우리가 풀 수 없으니 건너뛴다. */
        if (!format.url || String(format.mimeType || '').indexOf('audio/') !== 0) { continue; }

        nativeFetch
          .call(window, format.url, {headers: {Range: 'bytes=0-1'}, credentials: 'omit'})
          .catch(function () {});
        return;
      }
    } catch (e) {}
  }

  function preloadNextTrack() {
    var videoId = currentVideoId();
    if (!videoId || videoId === preloadedFor) { return; }
    if (!isAudible(videoId)) { return; }

    var playlistId = currentPlaylistId();
    var tracks = playlistTracks(playlistId);

    /*
     * 목록을 아직 모르면 이 곡에 대한 시도를 끝내지 않는다.
     * ytInitialData 가 늦게 채워지는 경우가 있어 다음 틱에 다시 본다.
     */
    if (!tracks.length) { return; }

    /* 여기서부터는 답이 나온 것이다. 같은 곡을 듣는 동안 다시 계산하지 않는다. */
    preloadedFor = videoId;

    var nextId = nextInPlaylist(playlistId, videoId);
    if (!nextId) {
      log('다음 곡 없음(마지막): list=' + (playlistId || '-') + ' ' + tracks.length + '곡');
      return;
    }
    if (preloadedIds[nextId]) { return; }
    preloadedIds[nextId] = true;

    innertubeRequest('player', {videoId: nextId})
      .then(function (data) {
        rememberPlayerResponse(data);
        warmMediaConnection(data);
        log('다음 곡 준비 완료: ' + nextId);
      })
      .catch(function (error) {
        preloadedIds[nextId] = false;
        log('다음 곡 준비 실패: ' + nextId + ' / ' + String((error && error.message) || error));
      });
  }

  /* ================================================================== *
   * 자동 재생 보장 (모바일 WebView 의 자동재생 차단 대응)
   * ================================================================== */

  /*
   * "사용자가 재생을 원하는 상태인가" 를 앱이 직접 들고 있는다.
   *
   * 시간 제한(예: 25초) 방식으로는 부족했다. YouTube 는 비프리미엄 계정의 웹 재생을
   * 몇 초마다 임의로 일시정지시키는데(실기기 로그: t=6 -> 정지 -> t=9 -> 정지,
   * ended=false, 광고 아님), 다시 play() 하면 이어서 잘 재생된다.
   * 그래서 "사용자가 멈추지 않았다면 계속 이어 재생한다"는 의도를 유지한다.
   */
  var userWantsPlayback = false;
  var resumeAttempts = 0;

  function requestPlayback() {
    userWantsPlayback = true;
    resumeAttempts = 0;
  }

  function stopWantingPlayback() {
    userWantsPlayback = false;
    resumeAttempts = 0;
  }

  function enforcePlayback() {
    if (!userWantsPlayback) { return; }

    var media = mediaEl();
    if (!media) { return; }

    if (!media.paused) { resumeAttempts = 0; return; }

    /* 곡이 끝난 것은 정상이다. 다음 곡은 YTM 이 알아서 넘긴다. */
    if (media.ended) { return; }

    /*
     * 되살리기를 무한정 시도하지는 않는다. 60번(약 1분) 연속 실패하면
     * 우리가 어찌할 수 없는 상태이므로 포기하고 UI 에 정지로 보여 준다.
     */
    resumeAttempts++;
    if (resumeAttempts > 60) {
      log('재생 복구 실패 - 포기');
      stopWantingPlayback();
      return;
    }
    play();
  }

  /* ================================================================== *
   * 감시 틱 + 이벤트 바인딩
   * ================================================================== */

  var boundMedia = null;
  var MEDIA_EVENTS = [
    'play', 'pause', 'ended', 'loadedmetadata', 'canplay', 'durationchange', 'seeked',
    /* 소리가 실제로 나는지 / 끊겼는지를 보기 위한 것들 */
    'timeupdate', 'waiting', 'stalled'
  ];

  function onMediaEvent(event) {
    var type = event && event.type;

    observePlayback();
    if (type === 'waiting' || type === 'stalled') { markStalled(); }

    /*
     * 소스가 붙는 순간 바로 재생을 건다.
     * 감시 틱에 맡기면 최대 1초를 그냥 흘려보내는데, 재생 버튼을 누른 직후의
     * 1초는 사용자가 가장 예민하게 느끼는 구간이다.
     */
    if (type === 'loadedmetadata' || type === 'canplay') {
      enforceStartFromBeginning();
      if (userWantsPlayback) { play(); }
    }

    /* 재생이 왜 끊겼는지 추적할 수 있도록 정지 순간의 상태를 남긴다. */
    if (type === 'pause' && boundMedia) {
      var player = moviePlayer();
      log(
        '일시정지 t=' + Math.floor(boundMedia.currentTime || 0) +
        '/' + Math.floor(boundMedia.duration || 0) +
        ' ended=' + boundMedia.ended +
        ' cls=' + ((player && player.className) ? String(player.className).substring(0, 60) : '-')
      );
    }

    /*
     * timeupdate 는 초당 네 번쯤 온다. 그때마다 강제로 방송하면 같은 내용을
     * 네 번 보내게 되므로 변화가 있을 때만 내보낸다(위치는 초 단위라 1초에 한 번).
     */
    emitTrack(type !== 'timeupdate');
  }

  function bindMedia() {
    var media = mediaEl();
    if (media === boundMedia) { return; }

    if (boundMedia) {
      for (var i = 0; i < MEDIA_EVENTS.length; i++) {
        boundMedia.removeEventListener(MEDIA_EVENTS[i], onMediaEvent);
      }
    }

    boundMedia = media;
    if (!media) { return; }

    /* 엘리먼트가 통째로 갈렸다. 이전 관측은 버린다. */
    resetAudioObservation(currentVideoId());
    markPhase('미디어연결');

    for (var j = 0; j < MEDIA_EVENTS.length; j++) {
      media.addEventListener(MEDIA_EVENTS[j], onMediaEvent);
    }
    emitTrack(true);
  }

  /* XHR 이 한 번도 안 나가는 페이지도 있으므로 인라인 데이터에서도 로그인 신호를 본다. */
  function checkInlineLoginSignals() {
    if (sessionLoggedIn || !onYouTube()) { return; }
    try {
      if (window.ytInitialData) { readLoggedOutFlag(window.ytInitialData); }
    } catch (e) {}
  }

  /* 문서가 뜨자마자 한 번. ytcfg 는 보통 이 시점에 이미 채워져 있다. */
  checkConfigVerdict();

  window.setInterval(function () {
    try {
      checkInlineLoginSignals();
      checkConfigVerdict();
      postDiag();
      bindMedia();
      observePlayback();
      tracePlayerState();
      if (window.__YTM_SKIP_AD__) { window.__YTM_SKIP_AD__(); }
      enforceStartFromBeginning();
      enforcePlayback();
      emitTrack(false);
      emitProfile();
      postDiag();

      /*
       * 미리 받기는 맨 뒤에, 그리고 자기 try 안에서 돈다.
       * 재생 유지(enforcePlayback)보다 앞에 두면, 여기서 예외가 나는 순간
       * 바깥 catch 가 삼켜 그 틱의 재생 복구가 통째로 건너뛰어진다.
       * 편의 기능이 핵심 기능을 볼모로 잡으면 안 된다.
       */
      try { preloadNextTrack(); } catch (e) {}
    } catch (e) {}
  }, TICK_MS);

  window.addEventListener('yt-navigate-finish', function () {
    window.setTimeout(function () {
      scanInitialData(4);
      scanRenderedLibrary();
      emitTrack(true);
    }, 800);
  }, true);

  /* ================================================================== *
   * 네이티브가 호출하는 공개 API
   * ================================================================== */

  window.__YTM = {
    play: play,
    requestAccounts: requestAccounts,
    switchAccount: switchAccount,
    pause: pause,
    toggle: toggle,
    next: next,
    prev: prev,
    seek: seek,
    setVolume: setVolume,

    /**
     * 재생목록을 첫 곡부터 재생한다.
     *
     * "/watch?list=..." 만으로는 일부 재생목록에서 플레이어가 곡을 못 잡는다
     * (좋아요 표시한 음악처럼 자동 생성된 목록에서 특히 그렇다).
     * 그래서 먼저 첫 곡의 videoId 를 알아낸 뒤 "/watch?v=...&list=..." 로 간다.
     */
    playPlaylist: function (playlistId) {
      requestPlayback();

      var cached = tracksByPlaylist[playlistId];
      if (cached && cached.length) {
        startWatch(cached[0].videoId, playlistId);
        return;
      }

      /*
       * 목록 조회와 페이지 이동을 겹쳐 돌리면 안 된다. 실기기에서 확인:
       * SPA 이동이 진행 중인 fetch 를 0.5초 만에 취소해 버려서("Failed to fetch")
       * 첫 곡 ID 를 못 얻고, videoId 없이 들어간 /watch?list= 는 유튜브가
       * "YouTube is not currently available on this device." 라는 60초짜리
       * 안내 영상을 물린다. 순서를 지켜야 한다.
       *
       * 대신 기다리는 동안 화면이 조용하지 않도록 준비 중 표시를 먼저 켠다.
       */
      beginPreparing('');

      requestPlaylistTracks(playlistId).then(function (tracks) {
        startWatch(tracks.length ? tracks[0].videoId : '', playlistId);
      });
    },

    /**
     * 보관함 조회.
     *
     * 절대 화면을 이동시키지 않는다. 예전에는 보관함 페이지로 SPA 이동한 뒤
     * 응답을 엿들었는데, 그러면 /watch 를 떠나면서 듣던 음악이 끊겼다.
     * (탭만 눌러도 노래가 멈추던 원인)
     */
    openLibrary: function () {
      awaitingLibrary = true;

      /* 캐시가 있으면 먼저 보여주고, 그 뒤에 갱신한다. */
      if (cachedLibrary) { post('LIBRARY', cachedLibrary); }

      requestLibraryDirect();
      postDiag();
    },

    /** 재생목록 안의 곡 목록만 가져온다. 재생에는 손대지 않는다. */
    openPlaylist: function (playlistId) {
      requestPlaylistTracks(playlistId);
    },

    /** 재생목록 안의 특정 곡부터 재생한다. */
    playTrack: function (videoId, playlistId) {
      requestPlayback();
      startWatch(videoId, playlistId);
    },

    /**
     * 바깥(React Native)에서 주기적으로 찔러 주는 입구.
     *
     * 앱이 백그라운드로 가면 크로미움이 이 페이지의 setInterval 을 얼려 버려서
     * 감시 틱이 멈춘다. 그러면 유튜브가 건 일시정지를 스스로 풀지 못한다.
     * RN 의 타이머는 얼지 않으므로, 거기서 이 함수를 불러 재생을 이어 붙인다.
     */
    nudge: function () {
      requestPlayback();
      enforcePlayback();
      if (window.__YTM_SKIP_AD__) { window.__YTM_SKIP_AD__(); }
      emitTrack(true);
    },

    resync: function () {
      /*
       * 앱이 다시 물어보면 이미 내린 판정을 그대로 다시 말해 준다.
       * 단 유튜브 밖(구글 로그인 화면)에서는 침묵한다 —— 그 페이지의 상태를
       * 유튜브 세션으로 오인시키면 안 된다.
       */
      if (sessionVerdict && onYouTube()) { post('SESSION', {status: sessionVerdict}); }
      lastProfileJson = '';
      accountNameRequested = false;
      emitTrack(true);
      emitProfile();
      if (sessionLoggedIn) { requestAccountName(); }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { scanInitialData(8); });
  } else {
    scanInitialData(8);
  }

  post('READY', null);
})();
true;
`;
  }
}
