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

import {AdBlockScriptlet} from '../src/core/webview/scriptlets/AdBlockScriptlet';
import {BridgeScriptlet} from '../src/core/webview/scriptlets/BridgeScriptlet';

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
  const boot = (pathname = '/library/playlists', initialData?: unknown) => {
    const pushedUrls: string[] = [];
    const context = createSandbox({
      document: {
        readyState: 'complete',
        documentElement: {appendChild: () => {}},
        body: {appendChild: () => {}},
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({style: {}, dispatchEvent: () => {}, parentNode: null}),
        addEventListener: () => {},
      },
      location: {
        hostname: 'music.youtube.com',
        pathname,
        search: '',
        href: `https://music.youtube.com${pathname}`,
      },
      history: {
        pushState: (_state: unknown, _title: string, url: string) => pushedUrls.push(url),
        replaceState: () => {},
      },
    });

    let responseBody: any = null;
    const requests: Array<{url: string; init: any}> = [];
    context.sandbox.fetch = (url: string, init: any) => {
      requests.push({url, init});
      return Promise.resolve({
        ok: true,
        status: 200,
        clone: () => ({json: () => Promise.resolve(JSON.parse(JSON.stringify(responseBody)))}),
        json: () => Promise.resolve(responseBody),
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

    return {...context, respondWith, requests, setResponse, pushedUrls};
  };

  const LIBRARY_RESPONSE = {
    contents: {
      gridRenderer: {
        items: [
          {
            musicTwoRowItemRenderer: {
              title: {runs: [{text: '좋아요 표시한 음악'}]},
              subtitle: {runs: [{text: '자동 재생목록'}]},
              thumbnail: {
                musicThumbnailRenderer: {
                  thumbnail: {
                    thumbnails: [
                      {url: 'https://lh3.googleusercontent.com/a=w60-h60-l90-rj', width: 60},
                      {url: 'https://lh3.googleusercontent.com/a=w226-h226-l90-rj', width: 226},
                    ],
                  },
                },
              },
              navigationEndpoint: {browseEndpoint: {browseId: 'VLLM'}},
            },
          },
          {
            musicTwoRowItemRenderer: {
              title: {runs: [{text: '내 플레이리스트'}]},
              subtitle: {runs: [{text: '재생목록 · 42곡'}]},
              navigationEndpoint: {browseEndpoint: {browseId: 'VLPLabcdef123456'}},
            },
          },
          {
            // 아티스트 채널: 재생목록이 아니므로 걸러져야 한다
            musicTwoRowItemRenderer: {
              title: {runs: [{text: '어떤 아티스트'}]},
              navigationEndpoint: {browseEndpoint: {browseId: 'UCxxxxxxxx'}},
            },
          },
        ],
      },
    },
  };

  const LIBRARY_REQUEST = '{"browseId":"FEmusic_liked_playlists"}';

  it('보관함 browse 응답에서 재생목록만 추출한다', async () => {
    const {posted, respondWith} = boot();

    await respondWith(
      'https://music.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: LIBRARY_REQUEST},
    );

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(2);
    expect(library!.payload[0]).toEqual({
      id: 'LM',
      title: '좋아요 표시한 음악',
      subtitle: '자동 재생목록',
      // 가장 큰 썸네일을 고른 뒤 고화질로 치환
      thumbnailUrl: 'https://lh3.googleusercontent.com/a=w544-h544-l90-rj',
    });
    expect(library!.payload[1].id).toBe('PLabcdef123456');
  });

  it('홈 화면 browse 응답은 보관함으로 오인하지 않는다', async () => {
    const {posted, respondWith} = boot('/');

    // 홈에도 재생목록 카드가 있지만 browseId 가 보관함이 아니므로 무시해야 한다.
    await respondWith(
      'https://music.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: '{"browseId":"FEmusic_home"}'},
    );

    expect(messagesOfType(posted, 'LIBRARY')).toHaveLength(0);
  });

  it('보관함에 이미 머물러 있으면 캐시된 목록을 즉시 되돌려준다', async () => {
    const {sandbox, posted, respondWith} = boot();
    await respondWith(
      'https://music.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      {body: LIBRARY_REQUEST},
    );
    posted.length = 0;

    sandbox.window.__YTM.openLibrary();

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(2);
  });

  it('player 응답에서 곡 정보를 뽑고 "- Topic" 접미사를 정리한다', async () => {
    const {posted, respondWith} = boot();

    await respondWith('https://music.youtube.com/youtubei/v1/player', {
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
    await respondWith('https://music.youtube.com/youtubei/v1/player', {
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

    await respondWith('https://music.youtube.com/youtubei/v1/browse', {
      responseContext: {mainAppWebResponseContext: {loggedOut: false}},
    });

    const profile = messagesOfType(posted, 'PROFILE').pop();
    expect(profile).toBeDefined();
    expect(profile!.payload.isLoggedIn).toBe(true);
  });

  it('Authorization(SAPISIDHASH) 헤더만으로도 로그인을 판정한다', async () => {
    const {posted, respondWith} = boot('/');

    await respondWith(
      'https://music.youtube.com/youtubei/v1/browse',
      {},
      {headers: {Authorization: 'SAPISIDHASH 1700000000_abcdef'}},
    );

    expect(messagesOfType(posted, 'PROFILE').pop()!.payload.isLoggedIn).toBe(true);
  });

  it('로그아웃 상태면 로그인으로 판정하지 않는다', async () => {
    const {posted, respondWith} = boot('/');

    await respondWith('https://music.youtube.com/youtubei/v1/browse', {
      responseContext: {mainAppWebResponseContext: {loggedOut: true}},
    });

    const profiles = messagesOfType(posted, 'PROFILE');
    expect(profiles.every(message => message.payload.isLoggedIn === false)).toBe(true);
  });

  // 보관함으로 "전체 로드"되어 들어온 경우 (SPA 라우팅 폴백 경로)
  it('페이지에 박힌 ytInitialData 만으로도 보관함을 읽는다', () => {
    const {posted} = boot('/library/playlists', LIBRARY_RESPONSE);

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(2);
  });

  // 핵심 경로: 화면 이동 없이 InnerTube 를 직접 호출해 보관함을 가져온다.
  describe('InnerTube 직접 호출', () => {
    const AUTHED_REQUEST = {
      headers: {
        Authorization: 'SAPISIDHASH 1700000000_abcdef',
        'X-Goog-Visitor-Id': 'CgtBQkNERUZH',
        'X-YouTube-Client-Name': '67',
      },
      body: JSON.stringify({context: {client: {clientName: 'WEB_REMIX'}}, browseId: 'FEmusic_home'}),
    };

    it('확보한 인증으로 보관함 요청을 직접 만들어 보내고 응답을 파싱한다', async () => {
      const {sandbox, posted, respondWith, requests, setResponse} = boot('/');

      // 1) YTM 이 인증된 요청을 한 번 보낸다 -> 헤더/context 확보
      await respondWith('https://music.youtube.com/youtubei/v1/browse', {}, AUTHED_REQUEST);

      // 2) 앱이 보관함을 요청한다 -> 우리가 직접 browse 를 호출해야 한다
      requests.length = 0;
      posted.length = 0;
      setResponse(LIBRARY_RESPONSE);
      sandbox.window.__YTM.openLibrary();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 20));

      expect(requests).toHaveLength(1);
      const sent = requests[0];
      expect(sent.url).toContain('/youtubei/v1/browse');
      expect(sent.init.method).toBe('POST');
      // 확보한 인증 헤더를 그대로 재사용해야 한다
      expect(sent.init.headers.Authorization).toBe('SAPISIDHASH 1700000000_abcdef');
      expect(sent.init.headers['X-Goog-Visitor-Id']).toBe('CgtBQkNERUZH');
      // 보관함 browseId 로 요청해야 한다
      const body = JSON.parse(sent.init.body);
      expect(body.browseId).toBe('FEmusic_liked_playlists');
      expect(body.context.client.clientName).toBe('WEB_REMIX');

      // 3) 응답이 재생목록으로 파싱되어야 한다
      const library = messagesOfType(posted, 'LIBRARY').pop();
      expect(library).toBeDefined();
      expect(library!.payload).toHaveLength(2);
    });

    it('인증 헤더가 없어도 일단 확보하고, 인증된 요청이 오면 그것으로 덮어쓴다', async () => {
      const {sandbox, respondWith, requests, setResponse} = boot('/');

      // 쿠키만으로 인증되는 클라이언트도 있으므로 Authorization 없이도 확보한다
      await respondWith('https://music.youtube.com/youtubei/v1/browse', {}, {
        body: JSON.stringify({context: {client: {}}, browseId: 'FEmusic_home'}),
      });

      requests.length = 0;
      setResponse(LIBRARY_RESPONSE);
      sandbox.window.__YTM.openLibrary();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 20));

      expect(requests).toHaveLength(1);
      expect(requests[0].init.headers.Authorization).toBeUndefined();

      // 이후 인증된 요청이 보이면 그 헤더로 갱신되어야 한다
      await respondWith('https://music.youtube.com/youtubei/v1/browse', {}, AUTHED_REQUEST);
      requests.length = 0;
      sandbox.window.__YTM.openLibrary();
      await new Promise<void>(resolve => setTimeout(() => resolve(), 20));

      expect(requests[0].init.headers.Authorization).toBe('SAPISIDHASH 1700000000_abcdef');
    });
  });

  it('업셀 페이지로의 SPA 라우팅만 막고 나머지는 통과시킨다', () => {
    const {sandbox, pushedUrls} = boot('/watch');

    sandbox.window.history.pushState({}, '', '/musicpremium');
    sandbox.window.history.pushState({}, '', '/watch?v=abc');

    expect(pushedUrls).toEqual(['/watch?v=abc']);
  });

  it('네이티브가 호출할 제어 API 를 모두 노출한다', () => {
    const {sandbox} = boot();

    const api = sandbox.window.__YTM;
    ['play', 'pause', 'toggle', 'next', 'prev', 'seek', 'playPlaylist', 'openLibrary', 'resync'].forEach(
      method => expect(typeof api[method]).toBe('function'),
    );
  });
});
