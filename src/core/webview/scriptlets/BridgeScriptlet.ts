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
  function extractPlaylistId(renderer) {
    var endpoint = renderer.navigationEndpoint && renderer.navigationEndpoint.browseEndpoint;
    if (endpoint && typeof endpoint.browseId === 'string' && endpoint.browseId.indexOf('VL') === 0) {
      return endpoint.browseId.substring(2);
    }
    return deepFindPlaylistId(renderer.overlay, 0);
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
      thumbnailUrl: deepFindThumbnail(renderer.thumbnail, 0)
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

  var awaitingLibrary = false;
  var cachedLibrary = null;

  function onLibraryData(root) {
    var playlists = collectPlaylists(root);
    if (!playlists.length) { return false; }
    awaitingLibrary = false;
    cachedLibrary = playlists;
    post('LIBRARY', playlists);
    return true;
  }

  function isLibraryPath() { return window.location.pathname.indexOf('/library') === 0; }

  function scanInitialData() {
    if (!isLibraryPath() || !window.ytInitialData) { return; }
    try { onLibraryData(window.ytInitialData); } catch (e) {}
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

  function inspectResponse(url, data, isLibraryBrowse) {
    if (!data) { return; }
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
      try {
        url = typeof input === 'string' ? input : ((input && input.url) || '');
        if (init && typeof init.body === 'string') { body = init.body; }
      } catch (e) {}

      var promise = nativeFetch.apply(this, arguments);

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

  function emitTrack(force) {
    if (!onYouTubeMusic()) { return; }
    var track = buildTrack();
    var json = JSON.stringify(track);
    if (!force && json === lastTrackJson) { return; }
    lastTrackJson = json;
    post('TRACK', track);
  }

  /* ================================================================== *
   * 로그인 상태 / 프로필
   * ================================================================== */

  var lastProfileJson = '';
  var cachedAvatar = '';
  var cachedName = '';
  var avatarScanTick = 0;

  function findAvatar() {
    if (cachedAvatar) { return; }

    var img = document.querySelector('ytmusic-settings-button img, #avatar-btn img, ytmusic-nav-bar img[alt]');

    /* 문서 전체 img 스캔은 비싸다. 셀렉터가 실패한 경우에만 5초에 한 번 시도. */
    if (!img && (avatarScanTick++ % 5) === 0) {
      var all = document.querySelectorAll('img');
      for (var i = 0; i < all.length; i++) {
        var src = all[i].src || '';
        if (src.indexOf('ggpht.com') !== -1 || src.indexOf('googleusercontent.com') !== -1) {
          img = all[i];
          break;
        }
      }
    }
    if (!img) { return; }

    cachedAvatar = img.src || '';
    cachedName = img.getAttribute('alt') || '';
  }

  function emitProfile() {
    if (!onYouTubeMusic()) { return; }
    var loggedIn = false;
    try {
      loggedIn = !!(window.ytcfg && typeof window.ytcfg.get === 'function' && window.ytcfg.get('LOGGED_IN'));
    } catch (e) {}

    findAvatar();
    if (cachedAvatar) { loggedIn = true; }

    var profile = {
      isLoggedIn: loggedIn,
      name: loggedIn ? (cachedName || '내 계정') : '',
      avatarUrl: cachedAvatar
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
    /* 사용자가 직접 멈춘 것이므로 자동재생 감시를 즉시 해제한다(재생 강제 방지). */
    playbackDeadline = 0;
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
    if (!media) { play(); return; }
    if (media.paused) { play(); } else { pause(); }
    emitTrack(true);
  }

  function next() {
    var player = moviePlayer();
    try {
      if (player && typeof player.nextVideo === 'function') { player.nextVideo(); requestPlayback(10000); return; }
    } catch (e) {}
    clickFirst('.next-button, tp-yt-paper-icon-button.next-button');
    requestPlayback(10000);
  }

  function prev() {
    var player = moviePlayer();
    try {
      if (player && typeof player.previousVideo === 'function') { player.previousVideo(); requestPlayback(10000); return; }
    } catch (e) {}
    clickFirst('.previous-button, tp-yt-paper-icon-button.previous-button');
    requestPlayback(10000);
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
      (document.body || document.documentElement).appendChild(link);
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      window.setTimeout(function () {
        if (link.parentNode) { link.parentNode.removeChild(link); }
      }, 200);
      return true;
    } catch (e) {
      return false;
    }
  }

  function navigate(path) {
    var before = window.location.pathname + window.location.search;
    if (before === path) { return; }

    spaNavigate(path);

    /* SPA 라우터가 반응하지 않으면 통째로 로드한다. 쿠키는 유지되므로 안전하다. */
    window.setTimeout(function () {
      if (window.location.pathname + window.location.search === before) {
        log('SPA 라우팅 실패 -> 전체 로드: ' + path);
        window.location.href = path;
      }
    }, 2000);
  }

  /* ================================================================== *
   * 자동 재생 보장 (모바일 WebView 의 자동재생 차단 대응)
   * ================================================================== */

  var playbackDeadline = 0;

  function requestPlayback(durationMs) {
    playbackDeadline = Date.now() + (durationMs || 15000);
  }

  function enforcePlayback() {
    if (Date.now() > playbackDeadline) { return; }
    var media = mediaEl();
    if (media && !media.paused && media.readyState > 2) {
      playbackDeadline = 0;
      return;
    }
    play();
  }

  /* ================================================================== *
   * 감시 틱 + 이벤트 바인딩
   * ================================================================== */

  var boundMedia = null;
  var MEDIA_EVENTS = ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange', 'seeked'];

  function onMediaEvent() { emitTrack(true); }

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

  window.setInterval(function () {
    try {
      bindMedia();
      if (window.__YTM_SKIP_AD__) { window.__YTM_SKIP_AD__(); }
      enforcePlayback();
      emitTrack(false);
      emitProfile();
    } catch (e) {}
  }, TICK_MS);

  window.addEventListener('yt-navigate-finish', function () {
    window.setTimeout(function () {
      scanInitialData();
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
      requestPlayback(25000);
    },

    openLibrary: function () {
      awaitingLibrary = true;

      /* 이미 보관함에 있으면 SPA 가 다시 요청하지 않는다. 마지막 결과를 즉시 돌려준다. */
      if (isLibraryPath()) {
        if (cachedLibrary) { post('LIBRARY', cachedLibrary); }
        scanInitialData();
        window.setTimeout(scanRenderedLibrary, 1500);
        return;
      }

      navigate('/library/playlists');
      window.setTimeout(scanRenderedLibrary, 4000);
    },

    goHome: function () { navigate('/'); },

    resync: function () {
      lastProfileJson = '';
      cachedAvatar = '';
      cachedName = '';
      emitTrack(true);
      emitProfile();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanInitialData);
  } else {
    scanInitialData();
  }

  post('READY', null);
})();
true;
`;
  }
}
