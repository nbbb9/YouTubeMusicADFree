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

  const boot = () => {
    const context = createSandbox({
      document: {
        readyState: 'loading',
        documentElement: {appendChild: () => {}},
        head: null,
        getElementById: (id: string) => (id === '__ytm_adblock_css__' ? null : player),
        querySelector: (selector: string) => (selector.includes('skip') ? null : media),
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
    const {sandbox, posted} = boot();
    media.currentTime = 0;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.currentTime).toBe(30);
    expect(messagesOfType(posted, 'ADBLOCK').length).toBeGreaterThan(0);
  });

  it('document.hidden 을 고정해 백그라운드에서도 재생이 멈추지 않게 한다', () => {
    const {sandbox} = boot();
    expect(sandbox.document.hidden).toBe(false);
    expect(sandbox.document.visibilityState).toBe('visible');
  });
});

// ────────────────────────────────────────────────────────────────
describe('BridgeScriptlet', () => {
  const boot = (pathname = '/library/playlists') => {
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
    });

    let responseBody: any = null;
    context.sandbox.fetch = () =>
      Promise.resolve({
        clone: () => ({json: () => Promise.resolve(JSON.parse(JSON.stringify(responseBody)))}),
        json: () => Promise.resolve(responseBody),
      });

    vm.runInContext(new BridgeScriptlet().getSource(), context.sandbox);

    const respondWith = async (url: string, body: any, requestBody?: string) => {
      responseBody = body;
      context.sandbox.window.fetch(url, requestBody ? {body: requestBody} : undefined);
      await new Promise<void>(resolve => setTimeout(() => resolve(), 10));
    };

    return {...context, respondWith};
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
      LIBRARY_REQUEST,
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
      '{"browseId":"FEmusic_home"}',
    );

    expect(messagesOfType(posted, 'LIBRARY')).toHaveLength(0);
  });

  it('보관함에 이미 머물러 있으면 캐시된 목록을 즉시 되돌려준다', async () => {
    const {sandbox, posted, respondWith} = boot();
    await respondWith(
      'https://music.youtube.com/youtubei/v1/browse',
      LIBRARY_RESPONSE,
      LIBRARY_REQUEST,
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

  it('네이티브가 호출할 제어 API 를 모두 노출한다', () => {
    const {sandbox} = boot();

    const api = sandbox.window.__YTM;
    ['play', 'pause', 'toggle', 'next', 'prev', 'seek', 'playPlaylist', 'openLibrary', 'goHome', 'resync'].forEach(
      method => expect(typeof api[method]).toBe('function'),
    );
  });
});
