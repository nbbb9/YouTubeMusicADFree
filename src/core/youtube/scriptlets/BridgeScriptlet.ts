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
export class BridgeScriptlet implements IScriptlet {
  getSource(): string {
    return `
(function () {
  if (window.__YTM_BRIDGE__) { return; }
  window.__YTM_BRIDGE__ = true;

  var TICK_MS = 1000;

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
   * 거기서 상태를 방송하면 구글 계정 선택 화면의 프로필 사진을 "로그인 완료"로
   * 오인하게 되므로, 상태 방송은 YTM 도메인에서만 한다.
   */
  function onYouTubeMusic() { return window.location.hostname === 'music.youtube.com'; }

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

  function bestThumbnail(thumbnails) {
    if (!thumbnails || !thumbnails.length) { return ''; }
    var best = thumbnails[0];
    for (var i = 1; i < thumbnails.length; i++) {
      if ((thumbnails[i].width || 0) > (best.width || 0)) { best = thumbnails[i]; }
    }
    return upscale(best.url || '');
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

  function rememberPlayerResponse(json) {
    var details = json && json.videoDetails;
    if (!details || !details.videoId) { return; }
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

  function deepFindThumbnail(node, depth) {
    if (!node || typeof node !== 'object' || depth > 10) { return ''; }
    if (node.thumbnails && node.thumbnails.length) { return bestThumbnail(node.thumbnails); }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var found = deepFindThumbnail(node[keys[i]], depth + 1);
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
    var endpoint = renderer.navigationEndpoint && renderer.navigationEndpoint.browseEndpoint;
    if (endpoint && typeof endpoint.browseId === 'string' && endpoint.browseId.indexOf('VL') === 0) {
      return endpoint.browseId.substring(2);
    }
    /* 리스트형 항목은 navigationEndpoint 가 flexColumn 안쪽에 있다. */
    return deepFindVlBrowseId(renderer, 0) || deepFindPlaylistId(renderer.overlay, 0);
  }

  function flexColumnText(renderer, index) {
    var column = renderer.flexColumns && renderer.flexColumns[index];
    var inner = column && column.musicResponsiveListItemFlexColumnRenderer;
    return inner ? runsToText(inner.text) : '';
  }

  function rendererToPlaylist(renderer) {
    var id = extractPlaylistId(renderer);
    if (!id) { return null; }

    var title = runsToText(renderer.title) || flexColumnText(renderer, 0);
    if (!title) { return null; }

    var subtitle = runsToText(renderer.subtitle) || flexColumnText(renderer, 1);

    return {
      id: id,
      title: title,
      subtitle: subtitle,
      /* 실제 필드명은 thumbnailRenderer 다. thumbnail 만 보면 항상 빈 값이 나온다. */
      thumbnailUrl: deepFindThumbnail(renderer.thumbnailRenderer || renderer.thumbnail, 0)
    };
  }

  function collectPlaylists(root) {
    var out = [];
    var seen = {};

    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 30) { return; }

      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) { walk(node[i], depth + 1); }
        return;
      }

      var renderer = node.musicTwoRowItemRenderer || node.musicResponsiveListItemRenderer;
      if (renderer) {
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

  function isLibraryPath() { return window.location.pathname.indexOf('/library') === 0; }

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

    innertubeRequest('browse', {browseId: 'FEmusic_liked_playlists'})
      .then(function (data) {
        readLoggedOutFlag(data);
        var ok = onLibraryData(data);
        diag.directStatus = ok ? 'ok' : 'empty';
        postDiag();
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

  function rendererToTrack(renderer) {
    var videoId = (renderer.playlistItemData && renderer.playlistItemData.videoId) || '';
    if (!videoId) { return null; }

    var title = flexColumnText(renderer, 0);
    if (!title) { return null; }

    return {
      videoId: videoId,
      title: title,
      /* 두 번째 열은 "아티스트 · 앨범 · 재생시간" 이 섞여 오기도 한다. 그대로 보여 준다. */
      artist: flexColumnText(renderer, 1),
      duration: fixedColumnText(renderer, 0),
      thumbnailUrl: deepFindThumbnail(renderer.thumbnail, 0)
    };
  }

  function collectTracks(root) {
    var out = [];
    var seen = {};

    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 30) { return; }

      if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) { walk(node[i], depth + 1); }
        return;
      }

      var renderer = node.musicResponsiveListItemRenderer;
      if (renderer) {
        var track = rendererToTrack(renderer);
        if (track && !seen[track.videoId]) {
          seen[track.videoId] = true;
          out.push(track);
        }
      }

      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) { walk(node[keys[k]], depth + 1); }
    })(root, 0);

    return out;
  }

  /** 재생목록 ID 앞에 VL 을 붙이면 그 목록의 상세를 조회하는 browseId 가 된다. */
  function requestPlaylistTracks(playlistId) {
    innertubeRequest('browse', {browseId: 'VL' + playlistId})
      .then(function (data) {
        post('PLAYLIST_TRACKS', {playlistId: playlistId, tracks: collectTracks(data), error: ''});
      })
      .catch(function (error) {
        post('PLAYLIST_TRACKS', {
          playlistId: playlistId,
          tracks: [],
          error: String((error && error.message) || error)
        });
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

  function markLoggedIn() {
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
    if (context.loggedOut === false) { markLoggedIn(); }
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
      rememberPlayerResponse(data);
      emitTrack(true);
      return;
    }
    /*
     * 홈 화면에도 재생목록 카드가 있으므로 아무 browse 응답이나 받으면 안 된다.
     * 요청 본문의 browseId 로 "내 보관함" 요청만 정확히 골라낸다.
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
        var isLibraryBrowse = body.indexOf('FEmusic_liked_playlists') !== -1;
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
        if (data && data.video_id) { return data.video_id; }
      }
    } catch (e) {}
    var match = window.location.href.match(/[?&]v=([^&]+)/);
    return match ? match[1] : '';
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

    var title = meta.title || (playerData && playerData.title) || domText('ytmusic-player-bar .title') || '';
    var artist = meta.artist
      || cleanArtist(playerData && playerData.author)
      || domText('ytmusic-player-bar .byline')
      || '';

    var cover = meta.coverUrl
      || (videoId ? 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg' : '');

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
      duration: duration
    };
  }

  var lastLoggedTrack = '';

  function emitTrack(force) {
    if (!onYouTubeMusic()) { return; }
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
    if (!onYouTubeMusic()) { return; }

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
    /* 사용자가 직접 멈춘 것이므로 되살리기를 중단한다. */
    stopWantingPlayback();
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

  function next() {
    var player = moviePlayer();
    try {
      if (player && typeof player.nextVideo === 'function') { player.nextVideo(); requestPlayback(); return; }
    } catch (e) {}
    clickFirst('.next-button, tp-yt-paper-icon-button.next-button');
    requestPlayback();
  }

  function prev() {
    var player = moviePlayer();
    try {
      if (player && typeof player.previousVideo === 'function') { player.previousVideo(); requestPlayback(); return; }
    } catch (e) {}
    clickFirst('.previous-button, tp-yt-paper-icon-button.previous-button');
    requestPlayback();
  }

  function seek(seconds) {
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

  function spaNavigate(path) {
    try {
      var link = document.createElement('a');
      link.className = 'yt-simple-endpoint';
      link.href = path;
      link.style.display = 'none';

      /*
       * 반드시 ytmusic-app "안"에 넣어야 한다. 유튜브의 라우터는 앱 루트 엘리먼트에
       * 위임 리스너를 걸어 두는데, body 직속으로 붙이면 클릭 이벤트가 앱 루트를
       * 통과하지 않아 라우터가 반응하지 않는다.
       */
      var host = document.querySelector('ytmusic-app') || document.body || document.documentElement;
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
  function navigate(path) {
    var before = window.location.pathname + window.location.search;
    if (before === path) { return; }

    var attempts = 0;

    (function attempt() {
      if (window.location.pathname + window.location.search !== before) { return; }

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
  var MEDIA_EVENTS = ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange', 'seeked'];

  function onMediaEvent(event) {
    /* 재생이 왜 끊겼는지 추적할 수 있도록 정지 순간의 상태를 남긴다. */
    if (event && event.type === 'pause' && boundMedia) {
      var player = moviePlayer();
      log(
        '일시정지 t=' + Math.floor(boundMedia.currentTime || 0) +
        '/' + Math.floor(boundMedia.duration || 0) +
        ' ended=' + boundMedia.ended +
        ' cls=' + ((player && player.className) ? String(player.className).substring(0, 60) : '-')
      );
    }
    emitTrack(true);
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

    for (var j = 0; j < MEDIA_EVENTS.length; j++) {
      media.addEventListener(MEDIA_EVENTS[j], onMediaEvent);
    }
    emitTrack(true);
  }

  /* ================================================================== *
   * Premium 업셀 페이지 탈출
   *
   * YTM 은 종종 /musicpremium 랜딩 페이지로 리다이렉트시킨다. 이 페이지에는
   * 플레이어도 없고 보관함도 없어서, 여기 갇히면 앱 전체가 아무것도 못 한다.
   * ================================================================== */

  var premiumEscapes = 0;

  function onPremiumUpsell() {
    return window.location.pathname.indexOf('musicpremium') !== -1;
  }

  /*
   * YTM 은 두 가지 방법으로 업셀을 들이민다.
   *   1) 문서 이동  -> 네이티브의 onShouldStartLoadWithRequest 가 막는다.
   *   2) SPA 라우팅 -> history.pushState/replaceState. 여기서 막는다.
   *
   * 2번을 막지 않으면 재생 중에도 /musicpremium 으로 밀려나면서 플레이어가 사라진다.
   */
  (function blockUpsellRouting() {
    try {
      if (!window.history) { return; }
      ['pushState', 'replaceState'].forEach(function (name) {
        var original = window.history[name];
        if (typeof original !== 'function') { return; }
        window.history[name] = function (state, title, url) {
          if (typeof url === 'string' && url.indexOf('musicpremium') !== -1) {
            log('업셀 SPA 라우팅 차단: ' + url);
            return;
          }
          return original.apply(this, arguments);
        };
      });
    } catch (e) {}
  })();

  /*
   * 그래도 업셀 화면에 남아 있다면(위 두 방어를 우회한 경우) 홈으로 되돌린다.
   * 단 아주 보수적으로: 연속 3틱 이상 갇혀 있고, 재생 중이 아닐 때만.
   * 성급하게 움직이면 방금 시작한 재생 페이지를 스스로 떠나 버린다.
   */
  function escapePremiumUpsell() {
    if (!onPremiumUpsell()) { premiumEscapes = 0; return false; }

    premiumEscapes++;
    diag.premiumEscapes = premiumEscapes;

    if (premiumEscapes < 3 || !onYouTubeMusic()) { return true; }

    var media = mediaEl();
    if (media && !media.paused) { return true; }

    var logo = document.querySelector(
      'ytmusic-nav-bar a[href="/"], a.ytmusic-logo, ytmusic-logo a, a[title*="YouTube Music"]'
    );
    if (logo) { try { logo.click(); } catch (e) {} }
    return true;
  }

  /* XHR 이 한 번도 안 나가는 페이지도 있으므로 인라인 데이터에서도 로그인 신호를 본다. */
  function checkInlineLoginSignals() {
    if (sessionLoggedIn || !onYouTubeMusic()) { return; }
    try {
      if (window.ytInitialData) { readLoggedOutFlag(window.ytInitialData); }
    } catch (e) {}
  }

  window.setInterval(function () {
    try {
      checkInlineLoginSignals();
      postDiag();
      /* 업셀 페이지에 갇혀 있으면 탈출이 최우선. 나머지 작업은 의미가 없다. */
      if (escapePremiumUpsell()) { return; }
      bindMedia();
      if (window.__YTM_SKIP_AD__) { window.__YTM_SKIP_AD__(); }
      enforcePlayback();
      emitTrack(false);
      emitProfile();
      postDiag();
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
    pause: pause,
    toggle: toggle,
    next: next,
    prev: prev,
    seek: seek,

    playPlaylist: function (playlistId) {
      var path = '/watch?list=' + encodeURIComponent(playlistId);
      /* RD... 는 믹스/라디오라 seed videoId 를 함께 넘겨야 큐가 만들어진다. */
      if (playlistId.indexOf('RD') === 0 && playlistId.length >= 13) {
        path = '/watch?v=' + encodeURIComponent(playlistId.substring(2, 13)) +
               '&list=' + encodeURIComponent(playlistId);
      }
      navigate(path);
      requestPlayback();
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
      var path = '/watch?v=' + encodeURIComponent(videoId);
      if (playlistId) { path += '&list=' + encodeURIComponent(playlistId); }
      navigate(path);
      requestPlayback();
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
