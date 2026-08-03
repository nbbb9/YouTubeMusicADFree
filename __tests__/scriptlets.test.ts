/**
 * 주입 스크립트는 문자열이라 컴파일러가 지켜주지 않는다.
 * 그래서 실제로 vm 안에서 돌려보고 동작을 검증한다.
 */
// @types/node 를 넣으면 React Native 의 전역 타입(setTimeout 등)과 충돌하므로
// 필요한 최소 시그니처만 여기서 선언한다.
declare const require: (id: string) => any;
const vm: {
  createContext(sandbox: object): void;
  runInContext(code: string, context: object): unknown;
} = require('vm');

import {AdBlockScriptlet} from '@/core/youtube/scriptlets/AdBlockScriptlet';
import {BridgeScriptlet} from '@/core/youtube/scriptlets/BridgeScriptlet';

interface Sandbox {
  [key: string]: any;
}

/** JSON 은 스크립트가 후킹하므로 반드시 사본을 넘긴다(호스트 오염 방지). */
const isolatedJson = () => ({
  parse: JSON.parse.bind(JSON),
  stringify: JSON.stringify.bind(JSON),
});

const createSandbox = (overrides: Sandbox = {}) => {
  const posted: Array<{type: string; payload: any}> = [];
  const tickers: Array<() => void> = [];

  const sandbox: Sandbox = {
    JSON: isolatedJson(),
    Object,
    Array,
    Date,
    Math,
    Promise,
    String,
    isFinite,
    encodeURIComponent,
    console,
    MouseEvent: function MouseEventStub() {},
    Response: function ResponseStub() {} as any,
    ...overrides,
  };

  sandbox.Response.prototype.json = function () {
    return Promise.resolve((this as any)._data);
  };

  sandbox.window = sandbox;
  sandbox.ReactNativeWebView = {
    postMessage: (raw: string) => posted.push(JSON.parse(raw)),
  };
  sandbox.setTimeout = () => 0;
  sandbox.setInterval = (fn: () => void) => {
    tickers.push(fn);
    return tickers.length;
  };
  sandbox.addEventListener = () => {};

  vm.createContext(sandbox);
  return {sandbox, posted, tickers};
};

const messagesOfType = (posted: Array<{type: string; payload: any}>, type: string) =>
  posted.filter(message => message.type === type);

/* Node 의 WebCrypto/TextEncoder 를 그대로 샌드박스에 넘긴다(브라우저와 동일 API). */
const webCrypto = (globalThis as any).crypto;
const globalTextEncoder = (globalThis as any).TextEncoder;

// ────────────────────────────────────────────────────────────────
describe('AdBlockScriptlet (Brave / uBO json-prune)', () => {
  const media = {duration: 30, currentTime: 0, paused: false};
  const player = {classList: {contains: (name: string) => name === 'ad-showing'}};
  /** 광고 UI 가 DOM 에 실제로 있는지 (클래스만 남은 상황과 구분하기 위함) */
  let adUiPresent = true;

  const boot = () => {
    const context = createSandbox({
      document: {
        readyState: 'loading',
        documentElement: {appendChild: () => {}},
        head: null,
        getElementById: (id: string) => (id === '__ytm_adblock_css__' ? null : player),
        querySelector: (selector: string) => {
          if (selector.startsWith('.ytp-ad-skip-button')) {
            return adUiPresent ? null : null; // 스킵 버튼은 없는 상황을 가정
          }
          if (selector.startsWith('.ytp-ad-player-overlay')) {
            return adUiPresent ? {} : null; // 실제 광고 UI 존재 여부
          }
          return media;
        },
        createElement: () => ({}),
        addEventListener: () => {},
      },
    });
    vm.runInContext(new AdBlockScriptlet().getSource(), context.sandbox);
    return context;
  };

  it('/youtubei/v1/player 응답에서 광고 필드만 제거하고 재생 정보는 보존한다', () => {
    const {sandbox} = boot();

    const parsed = sandbox.JSON.parse(
      JSON.stringify({
        videoDetails: {videoId: 'abc12345678', title: 'Song'},
        adPlacements: [{adPlacementRenderer: {}}],
        playerAds: [{playerLegacyDesktopWatchAdsRenderer: {}}],
        adSlots: [{adSlotRenderer: {}}],
        streamingData: {formats: [{itag: 251}]},
      }),
    );

    expect(parsed.adPlacements).toBeUndefined();
    expect(parsed.playerAds).toBeUndefined();
    expect(parsed.adSlots).toBeUndefined();
    expect(parsed.streamingData.formats[0].itag).toBe(251);
    expect(parsed.videoDetails.title).toBe('Song');
  });

  it('중첩된 playerResponse.* 경로도 가지치기한다', () => {
    const {sandbox} = boot();

    const parsed = sandbox.JSON.parse(
      JSON.stringify({playerResponse: {adPlacements: [1], videoDetails: {ok: true}}}),
    );

    expect(parsed.playerResponse.adPlacements).toBeUndefined();
    expect(parsed.playerResponse.videoDetails.ok).toBe(true);
  });

  it('[-] 와일드카드로 배열 원소를 순회한다', () => {
    const {sandbox} = boot();

    const parsed = sandbox.JSON.parse(
      JSON.stringify({
        entries: [
          {command: {reelWatchEndpoint: {adClientParams: {isAd: true}, videoId: 'x'}}},
          {command: {reelWatchEndpoint: {adClientParams: {isAd: true}, videoId: 'y'}}},
        ],
      }),
    );

    expect(parsed.entries[0].command.reelWatchEndpoint.adClientParams.isAd).toBeUndefined();
    expect(parsed.entries[1].command.reelWatchEndpoint.adClientParams.isAd).toBeUndefined();
    expect(parsed.entries[0].command.reelWatchEndpoint.videoId).toBe('x');
  });

  it('광고와 무관한 JSON 은 건드리지 않는다', () => {
    const {sandbox} = boot();
    const parsed = sandbox.JSON.parse('{"a":{"b":[1,2,3]}}');
    expect(parsed).toEqual({a: {b: [1, 2, 3]}});
  });

  it('HTML 에 인라인으로 박힌 ytInitialPlayerResponse 도 가지치기한다', () => {
    const {sandbox} = boot();

    sandbox.window.ytInitialPlayerResponse = {adPlacements: [1], videoDetails: {videoId: 'z'}};

    expect(sandbox.window.ytInitialPlayerResponse.adPlacements).toBeUndefined();
    expect(sandbox.window.ytInitialPlayerResponse.videoDetails.videoId).toBe('z');
  });

  it('가지치기가 새더라도 재생 중인 광고는 끝으로 밀어 건너뛴다', () => {
    adUiPresent = true;
    const {sandbox, posted} = boot();
    media.currentTime = 0;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.currentTime).toBe(30);
    expect(messagesOfType(posted, 'ADBLOCK').length).toBeGreaterThan(0);
  });

  // ad-showing 클래스는 광고가 끝난 뒤에도 남아 있곤 한다.
  // 그것만 보고 스킵하면 멀쩡한 곡을 끝으로 밀어버린다(실기기에서 의심된 증상).
  it('광고 UI 없이 클래스만 남았으면 곡을 건드리지 않는다', () => {
    adUiPresent = false;
    const {sandbox} = boot();
    media.currentTime = 3;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.currentTime).toBe(3);
    adUiPresent = true;
  });

  it('document.hidden 을 고정해 백그라운드에서도 재생이 멈추지 않게 한다', () => {
    const {sandbox} = boot();
    expect(sandbox.document.hidden).toBe(false);
    expect(sandbox.document.visibilityState).toBe('visible');
  });
});

// ────────────────────────────────────────────────────────────────
describe('BridgeScriptlet', () => {
  const boot = (pathname = '/feed/playlists', initialData?: unknown) => {
    const pushedUrls: string[] = [];
    /** spaNavigate 가 만든 <a>. 어디로 가려 했는지 확인하는 유일한 창구다. */
    const navLinks: Array<{href?: string}> = [];
    const context = createSandbox({
      document: {
        readyState: 'complete',
        documentElement: {appendChild: () => {}},
        body: {appendChild: () => {}},
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => {
          const el: any = {style: {}, dispatchEvent: () => {}, parentNode: null};
          navLinks.push(el);
          return el;
        },
        addEventListener: () => {},
      },
      location: {
        hostname: 'www.youtube.com',
        pathname,
        search: '',
        href: `https://www.youtube.com${pathname}`,
      },
      history: {
        pushState: (_state: unknown, _title: string, url: string) => pushedUrls.push(url),
        replaceState: () => {},
      },
      // SAPISIDHASH 계산에 필요한 것들 (실제 브라우저와 같은 조건)
      crypto: webCrypto,
      TextEncoder: globalTextEncoder,
      Uint8Array,
      parseInt,
      ytcfg: {
        get: (key: string) =>
          ({
            INNERTUBE_CONTEXT: {client: {clientName: 'WEB_REMIX'}},
            SESSION_INDEX: '0',
            VISITOR_DATA: 'CgtBQkNERUZH',
            LOGGED_IN: true,
          })[key],
      },
    });
    context.sandbox.location.origin = 'https://www.youtube.com';
    context.sandbox.document.cookie = 'SAPISID=test-sapisid; OTHER=1';

    let responseBody: any = null;
    let responseText = '';
    const requests: Array<{url: string; init: any}> = [];
    context.sandbox.fetch = (url: string, init: any) => {
      requests.push({url, init});
      return Promise.resolve({
        ok: true,
        status: 200,
        clone: () => ({json: () => Promise.resolve(JSON.parse(JSON.stringify(responseBody)))}),
        json: () => Promise.resolve(responseBody),
        text: () => Promise.resolve(responseText),
      });
    };

    if (initialData !== undefined) {
      context.sandbox.ytInitialData = initialData;
    }

    vm.runInContext(new BridgeScriptlet().getSource(), context.sandbox);

    const respondWith = async (url: string, body: any, init?: Record<string, unknown>) => {
      responseBody = body;
      context.sandbox.window.fetch(url, init);
      await new Promise<void>(resolve => setTimeout(() => resolve(), 10));
    };

    const setResponse = (body: any) => {
      responseBody = body;
    };

    /** 재생목록 페이지 HTML 을 흉내낸다. */
    const setPlaylistPage = (data: unknown) => {
      responseText =
        '<!DOCTYPE html><script>var ytInitialData = ' +
        JSON.stringify(data) +
        ';</script><body></body>';
    };

    return {...context, respondWith, requests, setResponse, setPlaylistPage, pushedUrls, navLinks};
  };

  /**
   * 플레이어와 미디어 엘리먼트가 살아 있는 /watch 상태.
   * 재생 위치 보정처럼 "실제로 소리가 나는 중"이어야 검증되는 것들에 쓴다.
   */
  const bootWithPlayer = (videoId = 'abc123') => {
    const seekCalls: number[] = [];
    const media: any = {
      duration: 3600,
      currentTime: 0,
      paused: true,
      ended: false,
      readyState: 4,
      play: () => undefined,
      pause: () => undefined,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const player = {
      className: '',
      getVideoData: () => ({video_id: videoId, title: '', author: ''}),
      seekTo: (seconds: number) => seekCalls.push(seconds),
      playVideo: () => {
        media.paused = false;
      },
      pauseVideo: () => {
        media.paused = true;
      },
      loadVideoById: () => {},
    };

    const navLinks: Array<{href?: string}> = [];
    const context = createSandbox({
      document: {
        readyState: 'complete',
        documentElement: {appendChild: () => {}},
        body: {appendChild: () => {}},
        getElementById: (id: string) => (id === 'movie_player' ? player : null),
        querySelector: (selector: string) => (selector === 'video' ? media : null),
        querySelectorAll: () => [],
        createElement: () => {
          const el: any = {style: {}, dispatchEvent: () => {}, parentNode: null};
          navLinks.push(el);
          return el;
        },
        addEventListener: () => {},
      },
      location: {
        hostname: 'www.youtube.com',
        pathname: '/watch',
        search: '',
        href: 'https://www.youtube.com/watch',
      },
      crypto: webCrypto,
      TextEncoder: globalTextEncoder,
      Uint8Array,
      parseInt,
    });
    context.sandbox.location.origin = 'https://www.youtube.com';
    context.sandbox.document.cookie = '';
    context.sandbox.fetch = () => Promise.resolve({ok: true, status: 200, text: () => Promise.resolve('')});

    vm.runInContext(new BridgeScriptlet().getSource(), context.sandbox);

    /** 감시 틱 한 번. 실제 앱에서는 1초마다 도는 것이다. */
    const tick = () => context.tickers.forEach(fn => fn());

    return {...context, seekCalls, media, player, navLinks, tick};
  };

  const LIBRARY_RESPONSE = {
    contents: {
      items: [
        {
          playlistRenderer: {
            playlistId: 'PLabcdef123456',
            title: {simpleText: '내 플레이리스트'},
            videoCountText: {runs: [{text: '동영상 42개'}]},
            thumbnails: [
              {thumbnails: [{url: 'https://i.ytimg.com/vi/a/hq.jpg', width: 480}]},
            ],
          },
        },
        {
          // playlistId 가 없으면 열 수 없으므로 걸러져야 한다
          playlistRenderer: {title: {simpleText: '깨진 항목'}},
        },
      ],
    },
  };

  const LIBRARY_REQUEST = '{"browseId":"FEplaylist_aggregation"}';

  it('보관함 browse 응답에서 재생목록만 추출한다', async () => {
    const {posted, respondWith} = boot();

    await respondWith(
      'https://www.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: LIBRARY_REQUEST},
    );

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toEqual([
      {
        id: 'PLabcdef123456',
        title: '내 플레이리스트',
        subtitle: '동영상 42개',
        thumbnailUrl: 'https://i.ytimg.com/vi/a/hq.jpg',
      },
    ]);
  });

  it('홈 화면 browse 응답은 보관함으로 오인하지 않는다', async () => {
    const {posted, respondWith} = boot('/');

    // 홈에도 재생목록 카드가 있지만 browseId 가 보관함이 아니므로 무시해야 한다.
    await respondWith(
      'https://www.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: '{"browseId":"FEwhat_to_watch"}'},
    );

    expect(messagesOfType(posted, 'LIBRARY')).toHaveLength(0);
  });

  it('보관함에 이미 머물러 있으면 캐시된 목록을 즉시 되돌려준다', async () => {
    const {sandbox, posted, respondWith} = boot();
    await respondWith(
      'https://www.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: LIBRARY_REQUEST},
    );
    posted.length = 0;

    sandbox.window.__YTM.openLibrary();

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(1);
  });

  it('player 응답에서 곡 정보를 뽑고 "- Topic" 접미사를 정리한다', async () => {
    const {posted, respondWith} = boot();

    await respondWith('https://www.youtube.com/youtubei/v1/player', {
      videoDetails: {
        videoId: 'dQw4w9WgXcQ',
        title: '노래 제목',
        author: '가수 이름 - Topic',
        thumbnail: {thumbnails: [{url: 'https://lh3.googleusercontent.com/t=w60-h60', width: 60}]},
      },
    });

    const track = messagesOfType(posted, 'TRACK').pop();
    expect(track).toBeDefined();
    expect(track!.payload.title).toBe('노래 제목');
    expect(track!.payload.artist).toBe('가수 이름');
    expect(track!.payload.coverUrl).toBe('https://lh3.googleusercontent.com/t=w544-h544');
  });

  it('상태가 그대로면 메시지를 재전송하지 않는다', async () => {
    const {posted, tickers, respondWith} = boot();
    await respondWith('https://www.youtube.com/youtubei/v1/player', {
      videoDetails: {videoId: 'a', title: 'T', author: 'A'},
    });

    posted.length = 0;
    tickers.forEach(tick => tick());
    const firstTick = messagesOfType(posted, 'TRACK').length;

    posted.length = 0;
    tickers.forEach(tick => tick());
    const secondTick = messagesOfType(posted, 'TRACK').length;

    expect(firstTick).toBeLessThanOrEqual(1);
    expect(secondTick).toBe(0);
  });

  it('YTM 도메인이 아니면 상태를 방송하지 않는다 (구글 로그인 화면 오인 방지)', () => {
    const {sandbox, posted} = boot();
    sandbox.location.hostname = 'accounts.google.com';
    posted.length = 0;

    sandbox.window.__YTM.resync();

    expect(posted).toHaveLength(0);
  });

  // 로그인했는데 "로그인이 필요합니다"로 뜨던 문제. DOM/ytcfg 대신 네트워크 신호를 본다.
  it('InnerTube 응답의 loggedOut=false 로 로그인을 판정한다', async () => {
    const {posted, respondWith} = boot('/');

    await respondWith('https://www.youtube.com/youtubei/v1/browse', {
      responseContext: {mainAppWebResponseContext: {loggedOut: false}},
    });

    const profile = messagesOfType(posted, 'PROFILE').pop();
    expect(profile).toBeDefined();
    expect(profile!.payload.isLoggedIn).toBe(true);
  });

  it('Authorization(SAPISIDHASH) 헤더만으로도 로그인을 판정한다', async () => {
    const {posted, respondWith} = boot('/');

    await respondWith(
      'https://www.youtube.com/youtubei/v1/browse',
      {},
      {headers: {Authorization: 'SAPISIDHASH 1700000000_abcdef'}},
    );

    expect(messagesOfType(posted, 'PROFILE').pop()!.payload.isLoggedIn).toBe(true);
  });

  it('로그아웃 상태면 로그인으로 판정하지 않는다', async () => {
    const {posted, respondWith} = boot('/');

    await respondWith('https://www.youtube.com/youtubei/v1/browse', {
      responseContext: {mainAppWebResponseContext: {loggedOut: true}},
    });

    const profiles = messagesOfType(posted, 'PROFILE');
    expect(profiles.every(message => message.payload.isLoggedIn === false)).toBe(true);
  });

  // 보관함으로 "전체 로드"되어 들어온 경우 (SPA 라우팅 폴백 경로)
  it('페이지에 박힌 ytInitialData 만으로도 보관함을 읽는다', () => {
    const {posted} = boot('/feed/playlists', LIBRARY_RESPONSE);

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(1);
  });

  // 핵심 경로: 화면 이동 없이 InnerTube 를 직접 호출해 보관함을 가져온다.
  describe('재생 시작 지점', () => {
    /** 재생을 걸었을 때 SPA 가 가려고 한 주소. */
    const requestedPath = (navLinks: Array<{href?: string}>) =>
      navLinks.map(link => link.href).filter(Boolean).pop() ?? '';

    it('곡을 고르면 t=0 을 붙여 언제나 처음부터 튼다', () => {
      const {sandbox, navLinks} = boot('/watch');

      sandbox.window.__YTM.playTrack('abc123', 'PLxyz');

      const path = requestedPath(navLinks);
      expect(path).toContain('v=abc123');
      expect(path).toContain('list=PLxyz');
      expect(path).toContain('t=0');
    });

    it('재생목록만 걸 때도 t=0 이 붙는다', async () => {
      const {sandbox, navLinks, setPlaylistPage} = boot('/watch');
      setPlaylistPage({});

      sandbox.window.__YTM.playPlaylist('PLxyz');
      await new Promise<void>(resolve => setTimeout(resolve, 20));

      expect(requestedPath(navLinks)).toContain('t=0');
    });

    it('이어보기 위치에서 시작하면 처음으로 되돌린다', () => {
      const {sandbox, seekCalls, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123', '');
      /* 유튜브가 t=0 을 무시하고 저장된 위치에서 열었다. */
      media.currentTime = 1800;
      tick();

      expect(seekCalls).toEqual([0]);
    });

    it('처음부터 흐르고 있으면 건드리지 않는다', () => {
      const {sandbox, seekCalls, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123', '');
      media.currentTime = 1;
      media.paused = false;
      tick();
      /* 정상 재생이 이어져 한참 지난 뒤에도 되감지 않아야 한다. */
      media.currentTime = 600;
      tick();

      expect(seekCalls).toEqual([]);
    });

    it('사용자가 직접 옮긴 위치는 되돌리지 않는다', () => {
      const {sandbox, seekCalls, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123', '');
      /* 곡이 물리기도 전에 사용자가 재생바를 끌어 옮겼다. */
      sandbox.window.__YTM.seek(1200);
      media.currentTime = 1200;
      tick();

      expect(seekCalls).toEqual([1200]);
    });
  });

  describe('InnerTube 직접 호출', () => {
    it('SAPISIDHASH 를 직접 계산해 보관함을 요청한다 (화면 이동 없이)', async () => {
      const {sandbox, posted, requests, setResponse, pushedUrls} = boot('/watch');

      requests.length = 0;
      posted.length = 0;
      setResponse(LIBRARY_RESPONSE);

      sandbox.window.__YTM.openLibrary();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 30));

      // 뒤이어 LL/WL 특수 목록도 조회하므로 첫 요청만 본다
      const sent = requests[0];
      expect(sent.url).toContain('/youtubei/v1/browse');
      expect(sent.init.method).toBe('POST');

      // 유튜브 웹 클라이언트와 같은 형식이어야 한다: SAPISIDHASH <ts>_<sha1 40자>
      expect(sent.init.headers.Authorization).toMatch(/^SAPISIDHASH \d+_[0-9a-f]{40}$/);
      expect(sent.init.headers['X-Goog-Visitor-Id']).toBe('CgtBQkNERUZH');

      const body = JSON.parse(sent.init.body);
      expect(body.browseId).toBe('FEplaylist_aggregation');
      expect(body.context.client.clientName).toBe('WEB_REMIX');

      // 핵심: 재생 중인 곡이 끊기지 않도록 어떤 화면 이동도 일어나면 안 된다
      expect(pushedUrls).toHaveLength(0);
      expect(sandbox.location.pathname).toBe('/watch');

      const library = messagesOfType(posted, 'LIBRARY')[0];
      expect(library!.payload).toHaveLength(1);
    });

    it('재생목록 페이지 HTML 의 ytInitialData 에서 영상을 파싱한다', async () => {
      const {sandbox, posted, requests, setPlaylistPage} = boot('/watch');

      requests.length = 0;
      posted.length = 0;
      setPlaylistPage({
        contents: {
          twoColumnWatchNextResults: {
            playlist: {playlist: {contents: [
              {
                playlistPanelVideoRenderer: {
                  videoId: 'vid1',
                  title: {runs: [{text: '첫 영상'}]},
                  longBylineText: {runs: [{text: '채널명'}]},
                  lengthText: {simpleText: '3:45'},
                },
              },
              {
                // videoId 가 없으면 재생할 수 없으므로 걸러져야 한다
                playlistPanelVideoRenderer: {title: {runs: [{text: '깨진 항목'}]}},
              },
            ]}},
          },
        },
      });

      sandbox.window.__YTM.openPlaylist('PLabc');
      await new Promise<void>(resolve => setTimeout(() => resolve(), 40));

      // InnerTube 가 아니라 재생목록 페이지를 그대로 받아온다
      expect(requests[0].url).toBe('https://www.youtube.com/watch?list=PLabc');

      const message = messagesOfType(posted, 'PLAYLIST_TRACKS').pop();
      expect(message!.payload.tracks).toEqual([
        {
          videoId: 'vid1',
          title: '첫 영상',
          artist: '채널명',
          duration: '3:45',
          thumbnailUrl: '',
        },
      ]);
    });

    // ytInitialData 는 중첩 괄호와 따옴표 안의 괄호를 포함한다. 정규식으로는 못 자른다.
    it('중첩 괄호와 문자열 안의 괄호가 있어도 정확히 잘라낸다', async () => {
      const {sandbox, posted, setPlaylistPage} = boot('/watch');

      setPlaylistPage({
        note: 'a } tricky { string',
        contents: {
          deep: {deeper: {}},
          playlistPanelRenderer: {
            contents: [
              {
                playlistPanelVideoRenderer: {
                  videoId: 'vid9',
                  title: {runs: [{text: '괄호 } 포함 제목'}]},
                },
              },
            ],
          },
        },
      });

      sandbox.window.__YTM.openPlaylist('PLtricky');
      await new Promise<void>(resolve => setTimeout(() => resolve(), 40));

      const message = messagesOfType(posted, 'PLAYLIST_TRACKS').pop();
      expect(message!.payload.tracks).toHaveLength(1);
      expect(message!.payload.tracks[0].title).toBe('괄호 } 포함 제목');
    });

    // 좋아요/나중에 볼 목록은 재생목록 피드에 안 나오므로 따로 가져와야 한다.
    it('좋아요·나중에 볼 목록을 따로 조회해 앞에 붙인다', async () => {
      const {sandbox, requests, setResponse} = boot('/watch');

      requests.length = 0;
      setResponse(LIBRARY_RESPONSE);

      sandbox.window.__YTM.openLibrary();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 60));

      expect(JSON.parse(requests[0].init.body).browseId).toBe('FEplaylist_aggregation');

      const urls = requests.map(request => request.url);
      expect(urls).toContain('https://www.youtube.com/watch?list=LL');
      expect(urls).toContain('https://www.youtube.com/watch?list=WL');
    });
  });

  it('네이티브가 호출할 제어 API 를 모두 노출한다', () => {
    const {sandbox} = boot();

    const api = sandbox.window.__YTM;
    [
      'play', 'pause', 'toggle', 'next', 'prev', 'seek',
      'playPlaylist', 'openPlaylist', 'playTrack', 'openLibrary', 'resync',
    ].forEach(
      method => expect(typeof api[method]).toBe('function'),
    );
  });
});
