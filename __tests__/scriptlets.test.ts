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
  const media = {duration: 30, currentTime: 0, paused: false, muted: false};
  const player = {classList: {contains: (name: string) => name === 'ad-showing'}};
  /** 광고 UI 가 DOM 에 실제로 있는지 (클래스만 남은 상황과 구분하기 위함) */
  let adUiPresent = true;
  /**
   * 스킵 버튼이 DOM 에 있는지.
   *
   * 버튼은 광고 시작과 동시에 들어오지만 몇 초 뒤에야 실제로 눌린다. 그 사이의
   * 클릭은 아무 일도 하지 않는다 —— 그래서 click() 은 일부러 아무것도 안 한다.
   */
  let skipButtonPresent = false;

  const boot = (options: {manifestStrategy?: 'empty' | 'delete' | 'off'} = {}) => {
    const context = createSandbox({
      document: {
        readyState: 'loading',
        documentElement: {appendChild: () => {}},
        head: null,
        getElementById: (id: string) => (id === '__ytm_adblock_css__' ? null : player),
        querySelector: (selector: string) => {
          if (selector.startsWith('.ytp-ad-skip-button')) {
            return skipButtonPresent ? {click: () => {}} : null;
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
    vm.runInContext(new AdBlockScriptlet(options).getSource(), context.sandbox);
    return context;
  };

  it('광고 슬롯을 "빈 값"으로 해소하고 재생 정보는 보존한다', () => {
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

    /*
     * 지우지 않고 빈 배열로 둔다. 실기기에서 필드가 아예 없으면 플레이어가
     * 버퍼링 상태로 오래 멈춰 있었다(A/B: 평균 10.0초 vs 2.9초).
     */
    expect(parsed.adPlacements).toEqual([]);
    expect(parsed.playerAds).toEqual([]);
    expect(parsed.adSlots).toEqual([]);
    expect(parsed.streamingData.formats[0].itag).toBe(251);
    expect(parsed.videoDetails.title).toBe('Song');
  });

  it('중첩된 playerResponse.* 경로도 가지치기한다', () => {
    const {sandbox} = boot();

    const parsed = sandbox.JSON.parse(
      JSON.stringify({playerResponse: {adPlacements: [1], videoDetails: {ok: true}}}),
    );

    expect(parsed.playerResponse.adPlacements).toEqual([]);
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

    /* 불리언 자리는 타입을 지켜 false 로 둔다. */
    expect(parsed.entries[0].command.reelWatchEndpoint.adClientParams.isAd).toBe(false);
    expect(parsed.entries[1].command.reelWatchEndpoint.adClientParams.isAd).toBe(false);
    expect(parsed.entries[0].command.reelWatchEndpoint.videoId).toBe('x');
  });

  it("strategy 'delete' 는 예전처럼 필드를 통째로 지운다", () => {
    const {sandbox} = boot({manifestStrategy: 'delete'});

    const parsed = sandbox.JSON.parse(
      JSON.stringify({adPlacements: [1], videoDetails: {videoId: 'z'}}),
    );

    expect(parsed.adPlacements).toBeUndefined();
    expect(parsed.videoDetails.videoId).toBe('z');
  });

  it("strategy 'off' 는 편성을 그대로 둔다 (DOM 스킵에만 맡긴다)", () => {
    const {sandbox} = boot({manifestStrategy: 'off'});

    const parsed = sandbox.JSON.parse(JSON.stringify({adPlacements: [{adPlacementRenderer: {}}]}));

    expect(parsed.adPlacements).toHaveLength(1);
  });

  it('빈 값으로 바꿔도 원래 타입은 유지한다', () => {
    const {sandbox} = boot();

    const parsed = sandbox.JSON.parse(
      JSON.stringify({
        adPlacements: [1, 2],
        entries: [{command: {reelWatchEndpoint: {adClientParams: {isAd: true}}}}],
      }),
    );

    expect(Array.isArray(parsed.adPlacements)).toBe(true);
    expect(typeof parsed.entries[0].command.reelWatchEndpoint.adClientParams.isAd).toBe('boolean');
  });

  it('광고와 무관한 JSON 은 건드리지 않는다', () => {
    const {sandbox} = boot();
    const parsed = sandbox.JSON.parse('{"a":{"b":[1,2,3]}}');
    expect(parsed).toEqual({a: {b: [1, 2, 3]}});
  });

  it('HTML 에 인라인으로 박힌 ytInitialPlayerResponse 도 가지치기한다', () => {
    const {sandbox} = boot();

    sandbox.window.ytInitialPlayerResponse = {adPlacements: [1], videoDetails: {videoId: 'z'}};

    expect(sandbox.window.ytInitialPlayerResponse.adPlacements).toEqual([]);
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
  it('광고가 뜨면 스킵보다 먼저 소리부터 끊는다', () => {
    /*
     * 스킵에는 한 박자가 걸린다. 그 사이 광고 소리가 그대로 나가면 안 되므로
     * 음소거가 먼저다.
     */
    adUiPresent = true;
    const {sandbox} = boot();
    media.muted = false;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.muted).toBe(true);
  });

  it('광고가 사라지면 소리를 되돌린다', () => {
    adUiPresent = true;
    const {sandbox} = boot();
    media.muted = false;

    sandbox.window.__YTM_SKIP_AD__();
    expect(media.muted).toBe(true);

    adUiPresent = false; // 광고 UI 가 사라졌다
    sandbox.window.__YTM_SKIP_AD__();

    expect(media.muted).toBe(false);
    adUiPresent = true;
  });

  it('사용자가 직접 꺼 둔 소리는 되돌리지 않는다', () => {
    adUiPresent = false;
    const {sandbox} = boot();
    media.muted = true; // 사용자가 음소거해 둔 상태

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.muted).toBe(true);
    adUiPresent = true;
  });

  it('스킵 버튼이 있어도 끝으로 밀기를 건너뛰지 않는다', () => {
    /*
     * 버튼은 광고 시작과 동시에 DOM 에 들어오지만 몇 초 뒤에야 눌린다.
     * 눌렀다고 끝난 것으로 치고 돌아가면 광고가 제 길이만큼 그대로 흘러간다.
     */
    adUiPresent = true;
    skipButtonPresent = true;
    const {sandbox} = boot();
    media.currentTime = 0;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.currentTime).toBe(30);
    skipButtonPresent = false;
  });

  it('광고 UI 없이 클래스만 남았으면 곡을 건드리지 않는다', () => {
    adUiPresent = false;
    const {sandbox} = boot();
    media.currentTime = 3;

    sandbox.window.__YTM_SKIP_AD__();

    expect(media.currentTime).toBe(3);
    adUiPresent = true;
  });

  describe('코스메틱 필터', () => {
    /** 주입된 <style> 을 붙잡아 실제로 들어간 CSS 를 읽는다. */
    const injectedCss = (): string => {
      let css = '';
      const head = {
        appendChild: (node: any) => {
          css = node.textContent || '';
        },
      };
      const context = createSandbox({
        document: {
          readyState: 'complete',
          documentElement: head,
          head,
          getElementById: () => null,
          querySelector: () => null,
          createElement: () => ({} as any),
          addEventListener: () => {},
        },
      });
      vm.runInContext(new AdBlockScriptlet().getSource(), context.sandbox);
      return css;
    };

    /** 규칙 하나가 겨냥하는 셀렉터들. 중괄호 앞부분을 콤마로 자른다. */
    const selectorsOf = (css: string): string[][] =>
      css
        .split('}')
        .filter(rule => rule.includes('{'))
        .map(rule =>
          rule
            .split('{')[0]
            .split(',')
            .map(selector => selector.trim())
            .filter(Boolean),
        );

    const allSelectors = (css: string) => selectorsOf(css).flat();

    it('스타일시트를 심는다', () => {
      expect(injectedCss()).toContain('display:none !important');
    });

    /* 실기기에서 뜬 피드 광고의 조상 사슬에서 확인한 이름들. */
    it('실제로 관측된 광고 컨테이너를 가린다', () => {
      const selectors = allSelectors(injectedCss());
      expect(selectors).toContain('ytd-ad-slot-renderer');
      expect(selectors).toContain('ytd-in-feed-ad-layout-renderer');
    });

    /*
     * 가장 중요한 안전장치. 같은 사슬에 있던 yt-lockup-view-model 이나
     * ytd-rich-item-renderer 를 통째로 숨기면 평범한 영상까지 사라진다.
     */
    it('평범한 화면 요소는 가리지 않는다', () => {
      const selectors = allSelectors(injectedCss());
      for (const safe of [
        'yt-lockup-view-model',
        'ytd-rich-item-renderer',
        'ytd-rich-grid-renderer',
        'ytd-browse',
        'ytd-app',
        'tp-yt-paper-dialog',
      ]) {
        expect(selectors).not.toContain(safe);
      }
    });

    /* music.youtube.com 전용 이름은 이 앱에서 영영 매치되지 않는다. */
    it('다른 도메인용 죽은 셀렉터가 없다', () => {
      const dead = allSelectors(injectedCss()).filter(selector => selector.includes('ytmusic-'));
      expect(dead).toEqual([]);
    });

    /*
     * CSS 는 콤마 목록 중 하나만 문법 오류여도 규칙 전체를 버린다.
     * :has() 를 모르는 엔진에서 나머지 차단까지 날아가지 않도록 격리되어야 한다.
     */
    it(':has() 는 다른 셀렉터와 같은 규칙에 섞이지 않는다', () => {
      for (const rule of selectorsOf(injectedCss())) {
        if (rule.some(selector => selector.includes(':has('))) {
          expect(rule).toHaveLength(1);
        }
      }
    });
  });

  it('document.hidden 을 고정해 백그라운드에서도 재생이 멈추지 않게 한다', () => {
    const {sandbox} = boot();
    expect(sandbox.document.hidden).toBe(false);
    expect(sandbox.document.visibilityState).toBe('visible');
  });
});

// ────────────────────────────────────────────────────────────────
describe('BridgeScriptlet', () => {
  const boot = (
    pathname = '/feed/playlists',
    initialData?: unknown,
    /** ytcfg 값을 덮어쓴다. LOGGED_IN 을 undefined 로 두면 '아직 모른다' 상황이 된다. */
    configOverrides: Record<string, unknown> = {},
  ) => {
    const pushedUrls: string[] = [];
    /*
     * 매번 새 객체를 돌려주면 스크립트가 "미디어가 갈렸다"고 보고 매 틱 다시
     * 바인딩한다. 실제 DOM 처럼 같은 엘리먼트를 유지한다.
     */
    const mediaStub = {
      duration: 0,
      currentTime: 0,
      paused: true,
      ended: false,
      readyState: 0,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    /** spaNavigate 가 만든 <a>. 어디로 가려 했는지 확인하는 유일한 창구다. */
    const navLinks: Array<{href?: string}> = [];
    const context = createSandbox({
      document: {
        readyState: 'complete',
        documentElement: {appendChild: () => {}},
        body: {appendChild: () => {}},
        getElementById: () => null,
        /*
         * 미디어 엘리먼트는 있는 것으로 둔다. 곡 이름을 내보내려면 "소리를 낼
         * 물건이 있다"는 조건이 필요한데, 실제로 /player 응답이 올 무렵이면
         * 플레이어가 이미 만들어져 있다.
         */
        querySelector: (selector: string) => (selector === 'video' ? mediaStub : null),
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
            ...configOverrides,
          }[key]),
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
  const bootWithPlayer = (videoId = 'abc123XYZ01', playerTitle = '플레이어가 준 제목') => {
    const seekCalls: number[] = [];
    /* 스크립트가 실제로 등록한 리스너. 테스트는 이걸 통해서만 이벤트를 흘린다. */
    const listeners: Record<string, Array<(event: any) => void>> = {};
    const media: any = {
      duration: 3600,
      currentTime: 0,
      paused: true,
      ended: false,
      readyState: 4,
      play: () => undefined,
      pause: () => undefined,
      addEventListener: (type: string, fn: (event: any) => void) => {
        (listeners[type] ||= []).push(fn);
      },
      removeEventListener: (type: string, fn: (event: any) => void) => {
        listeners[type] = (listeners[type] ?? []).filter(item => item !== fn);
      },
    };
    /** 브라우저가 미디어 이벤트를 쏜 것처럼 흘린다. */
    const fireMedia = (type: string) => (listeners[type] ?? []).forEach(fn => fn({type}));
    const player = {
      className: '',
      getVideoData: () => ({video_id: videoId, title: playerTitle, author: '채널'}),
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
    context.sandbox.document.cookie = 'SAPISID=test-sapisid';
    context.sandbox.ytcfg = {
      get: (key: string) =>
        ({
          INNERTUBE_CONTEXT: {client: {clientName: 'WEB'}},
          SESSION_INDEX: '0',
          LOGGED_IN: true,
        }[key]),
    };

    let playlistPageHtml = '';
    let jsonBody: any = {};
    const requests: Array<{url: string; init: any}> = [];
    context.sandbox.fetch = (url: string, init: any) => {
      requests.push({url, init});
      return Promise.resolve({
        ok: true,
        status: 200,
        clone: () => ({json: () => Promise.resolve(JSON.parse(JSON.stringify(jsonBody)))}),
        json: () => Promise.resolve(jsonBody),
        text: () => Promise.resolve(playlistPageHtml),
      });
    };

    vm.runInContext(new BridgeScriptlet().getSource(), context.sandbox);

    /** 감시 틱 한 번. 실제 앱에서는 1초마다 도는 것이다. */
    const tick = () => context.tickers.forEach(fn => fn());

    /** 재생목록 곡 목록을 실제 경로(openPlaylist -> 페이지 파싱)로 채운다. */
    const loadPlaylist = async (playlistId: string, videoIds: string[]) => {
      playlistPageHtml =
        '<!DOCTYPE html><script>var ytInitialData = ' +
        JSON.stringify({
          contents: {
            twoColumnWatchNextResults: {
              playlist: {
                playlist: {
                  contents: videoIds.map(id => ({
                    playlistPanelVideoRenderer: {
                      videoId: id,
                      title: {runs: [{text: id}]},
                    },
                  })),
                },
              },
            },
          },
        }) +
        ';</script><body></body>';

      context.sandbox.window.__YTM.openPlaylist(playlistId);
      await new Promise<void>(resolve => setTimeout(resolve, 40));
    };

    /** 페이지가 스스로 부른 것처럼 응답을 흘려 넣는다(브릿지의 fetch 도청 경로). */
    const respondWith = async (url: string, body: any) => {
      jsonBody = body;
      context.sandbox.window.fetch(url);
      await new Promise<void>(resolve => setTimeout(resolve, 10));
    };

    /** InnerTube 로 나간 호출만 추린다. */
    const innertubeCalls = () =>
      requests
        .filter(request => request.url.includes('/youtubei/v1/'))
        .map(request => ({
          endpoint: request.url.split('/youtubei/v1/')[1].split('?')[0],
          target: JSON.parse(request.init.body).videoId,
        }));

    return {
      ...context,
      seekCalls,
      media,
      player,
      navLinks,
      tick,
      fireMedia,
      requests,
      respondWith,
      /** 브릿지가 스스로 부르는 요청에 미리 답을 물려 둔다. */
      setResponse: (body: any) => {
        jsonBody = body;
      },
      loadPlaylist,
      innertubeCalls,
    };
  };

  /**
   * 실기기 accounts_list 응답에서 그대로 떠 온 모양.
   *
   * 계정 하나뿐인 기기라 두 번째 항목은 같은 구조로 손으로 덧붙였다.
   * 경로가 아니라 구조(accountName + serviceEndpoint)를 보고 찾으므로,
   * 유튜브가 감싸는 껍데기를 바꿔도 견딘다.
   */
  const accountItem = (name: string, authuser: number, isSelected: boolean) => ({
    accountItem: {
      accountName: {simpleText: name},
      accountPhoto: {thumbnails: [{url: `https://yt3.example/${authuser}=s88`, width: 88}]},
      isSelected,
      isDisabled: false,
      hasChannel: false,
      accountByline: {simpleText: '개인 계정'},
      serviceEndpoint: {
        selectActiveIdentityEndpoint: {
          supportedTokens: [
            {accountStateToken: {hasChannel: false, isMerged: true, obfuscatedGaiaId: '1157379'}},
            {offlineCacheKeyToken: {clientCacheKey: 'O97RG0Rxv41jCfEsg3ufsg'}},
            {
              accountSigninToken: {
                signinUrl:
                  `/signin?action_handle_signin=true&authuser=${authuser}` +
                  '&next=%2F&feature=masthead_switcher&skip_identity_prompt=true',
              },
            },
            {datasyncIdToken: {datasyncIdToken: '1157379||'}},
          ],
        },
      },
    },
  });

  const ACCOUNTS_RESPONSE = {
    actions: [
      {
        getMultiPageMenuAction: {
          menu: {
            multiPageMenuRenderer: {
              sections: [
                {
                  accountSectionListRenderer: {
                    contents: [
                      {
                        accountItemSectionRenderer: {
                          contents: [
                            accountItem('yt brave', 0, true),
                            accountItem('두 번째 계정', 1, false),
                            /* 전환 주소가 없는 항목은 눌러도 할 수 있는 일이 없다. */
                            {
                              accountItem: {
                                accountName: {simpleText: '전환 불가'},
                                serviceEndpoint: {},
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    ],
  };

  const LIBRARY_RESPONSE = {
    contents: {
      items: [
        {
          playlistRenderer: {
            playlistId: 'PLabcdef123456',
            title: {simpleText: '내 플레이리스트'},
            videoCountText: {runs: [{text: '동영상 42개'}]},
            thumbnails: [{thumbnails: [{url: 'https://i.ytimg.com/vi/a/hq.jpg', width: 480}]}],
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

  describe('계정 목록 / 전환', () => {
    /** requestAccounts 는 스스로 InnerTube 를 부른다. 그 응답을 흘려 넣는다. */
    const askAccounts = async (context: any, response: unknown) => {
      context.setResponse(response);
      context.sandbox.window.__YTM.requestAccounts();
      /* buildAuthHeader 가 WebCrypto 를 거치므로 한 박자 기다린다. */
      await new Promise<void>(resolve => setTimeout(resolve, 30));
      const call = context.requests.filter((request: any) =>
        request.url.includes('account/accounts_list'),
      );
      expect(call).toHaveLength(1);
      return response;
    };

    it('실기기 응답 모양에서 계정과 전환 주소를 뽑는다', async () => {
      const context = boot();
      await askAccounts(context, ACCOUNTS_RESPONSE);
      await new Promise<void>(resolve => setTimeout(resolve, 20));

      const accounts = messagesOfType(context.posted, 'ACCOUNTS').pop();
      expect(accounts).toBeDefined();
      expect(accounts!.payload).toEqual([
        {
          name: 'yt brave',
          photoUrl: 'https://yt3.example/0=s88',
          isSelected: true,
          signinUrl:
            '/signin?action_handle_signin=true&authuser=0&next=%2F' +
            '&feature=masthead_switcher&skip_identity_prompt=true',
        },
        {
          name: '두 번째 계정',
          photoUrl: 'https://yt3.example/1=s88',
          isSelected: false,
          signinUrl:
            '/signin?action_handle_signin=true&authuser=1&next=%2F' +
            '&feature=masthead_switcher&skip_identity_prompt=true',
        },
      ]);
    });

    /* 유튜브가 내려준 주소를 그대로 써야 한다. 손으로 조립하면 서버가 거부한다. */
    it('전환은 응답에서 받은 주소로 이동한다', () => {
      const context = boot();

      context.sandbox.window.__YTM.switchAccount('/signin?authuser=1&next=%2F');

      expect(context.sandbox.location.href).toBe(
        'https://www.youtube.com/signin?authuser=1&next=%2F',
      );
    });

    it('빈 주소로는 이동하지 않는다', () => {
      const context = boot();
      const before = context.sandbox.location.href;

      context.sandbox.window.__YTM.switchAccount('');

      expect(context.sandbox.location.href).toBe(before);
    });
  });

  it('보관함 browse 응답에서 재생목록만 추출한다', async () => {
    const {posted, respondWith} = boot();

    await respondWith('https://www.youtube.com/youtubei/v1/browse', LIBRARY_RESPONSE, {
      body: LIBRARY_REQUEST,
    });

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
    await respondWith('https://www.youtube.com/youtubei/v1/browse', LIBRARY_RESPONSE, {
      body: '{"browseId":"FEwhat_to_watch"}',
    });

    expect(messagesOfType(posted, 'LIBRARY')).toHaveLength(0);
  });

  it('보관함에 이미 머물러 있으면 캐시된 목록을 즉시 되돌려준다', async () => {
    const {sandbox, posted, respondWith} = boot();
    await respondWith('https://www.youtube.com/youtubei/v1/browse', LIBRARY_RESPONSE, {
      body: LIBRARY_REQUEST,
    });
    posted.length = 0;

    sandbox.window.__YTM.openLibrary();

    const library = messagesOfType(posted, 'LIBRARY').pop();
    expect(library).toBeDefined();
    expect(library!.payload).toHaveLength(1);
  });

  it('player 응답에서 곡 정보를 뽑고 "- Topic" 접미사를 정리한다', async () => {
    /* 곡 이름은 /watch 에서만 내보낸다. player 응답이 오는 실제 맥락도 그곳이다. */
    const {posted, respondWith} = boot('/watch');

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

  describe('세션 판정', () => {
    /*
     * 이 화면 깜빡임의 뿌리. PROFILE 은 확정 전에도 isLoggedIn:false 를 내보내므로
     * 그것만 보면 "아직 모른다"와 "로그아웃"이 같아 보인다. SESSION 은 확정됐을
     * 때만 나와야 한다.
     */
    it('확정 전에는 아무 판정도 내보내지 않는다', () => {
      const {posted, tickers} = boot('/', undefined, {LOGGED_IN: undefined});
      tickers.forEach(fn => fn());

      expect(messagesOfType(posted, 'SESSION')).toHaveLength(0);

      /*
       * 그동안 PROFILE 은 isLoggedIn:false 를 내보내고 있다. 바로 이 값을
       * 로그아웃으로 읽어서 화면이 깜빡였다 —— 그래서 둘을 나눠 두었다.
       */
      const profile = messagesOfType(posted, 'PROFILE').pop();
      expect(profile).toBeDefined();
      expect(profile!.payload.isLoggedIn).toBe(false);
    });

    it('유튜브가 로그아웃이라고 답하면 로그아웃으로 판정한다', async () => {
      const {posted, respondWith} = boot('/');

      await respondWith('https://www.youtube.com/youtubei/v1/browse', {
        responseContext: {mainAppWebResponseContext: {loggedOut: true}},
      });

      expect(messagesOfType(posted, 'SESSION').pop()!.payload).toEqual({status: 'signedOut'});
    });

    it('유튜브가 로그인이라고 답하면 로그인으로 판정한다', async () => {
      const {posted, respondWith} = boot('/');

      await respondWith('https://www.youtube.com/youtubei/v1/browse', {
        responseContext: {mainAppWebResponseContext: {loggedOut: false}},
      });

      expect(messagesOfType(posted, 'SESSION').pop()!.payload).toEqual({status: 'signedIn'});
    });

    /* ytcfg.LOGGED_IN 은 페이지가 스스로 적어 둔 값이라 그 자체로 결론이다. */
    it('ytcfg 의 LOGGED_IN 이 boolean 이면 그것으로 판정한다', () => {
      const {posted} = boot('/');

      const verdicts = messagesOfType(posted, 'SESSION');
      expect(verdicts).toHaveLength(1);
      expect(verdicts[0].payload).toEqual({status: 'signedIn'});
    });

    it('같은 판정을 두 번 보내지 않는다', async () => {
      const {posted, respondWith} = boot('/');

      await respondWith('https://www.youtube.com/youtubei/v1/browse', {
        responseContext: {mainAppWebResponseContext: {loggedOut: false}},
      });
      await respondWith('https://www.youtube.com/youtubei/v1/browse', {
        responseContext: {mainAppWebResponseContext: {loggedOut: false}},
      });

      expect(messagesOfType(posted, 'SESSION')).toHaveLength(1);
    });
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
      navLinks
        .map(link => link.href)
        .filter(Boolean)
        .pop() ?? '';

    it('곡을 고르면 t=0 을 붙여 언제나 처음부터 튼다', () => {
      const {sandbox, navLinks} = boot('/watch');

      sandbox.window.__YTM.playTrack('abc123XYZ01', 'PLxyz');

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

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      /* 유튜브가 t=0 을 무시하고 저장된 위치에서 열었다. */
      media.currentTime = 1800;
      tick();

      expect(seekCalls).toEqual([0]);
    });

    it('처음부터 흐르고 있으면 건드리지 않는다', () => {
      const {sandbox, seekCalls, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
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

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      /* 곡이 물리기도 전에 사용자가 재생바를 끌어 옮겼다. */
      sandbox.window.__YTM.seek(1200);
      media.currentTime = 1200;
      tick();

      expect(seekCalls).toEqual([1200]);
    });
  });

  describe('메타데이터 위생', () => {
    it('영상 ID 형식이 아니면 제목을 내보내지 않는다', () => {
      /*
       * 플레이어는 초기화 중에 형식에 맞지 않는 ID 와 함께 엉뚱한 제목을 잠깐
       * 내놓는다. 그걸 그대로 흘리면 화면에 정체불명의 문자열이 곡 제목처럼 뜬다.
       */
      const {posted, tick} = bootWithPlayer('ux', '정체불명의 문자열');

      tick();

      const titles = messagesOfType(posted, 'TRACK').map(m => m.payload.title);
      expect(titles.every(t => t === '')).toBe(true);
    });

    it('형식에 맞는 ID 면 제목을 정상적으로 내보낸다', async () => {
      const {posted, respondWith, tick} = bootWithPlayer('abc123XYZ01');

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'abc123XYZ01', title: '진짜 제목', author: '채널'},
      });
      tick();

      expect(
        messagesOfType(posted, 'TRACK')
          .map(m => m.payload.title)
          .pop(),
      ).toBe('진짜 제목');
    });

    it('재생할 미디어가 없으면 이름을 내보내지 않는다', async () => {
      const {sandbox, posted, respondWith, tick} = bootWithPlayer('kpi7uvB1zo3', 'iVklgHGM');
      sandbox.document.querySelector = () => null; // 미디어 엘리먼트가 아직 없다

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'kpi7uvB1zo3', title: 'iVklgHGM', author: '?'},
      });
      tick();

      const titles = messagesOfType(posted, 'TRACK').map(m => m.payload.title);
      expect(titles.every(t => t === '')).toBe(true);
    });

    it('/watch 가 아니면 이름을 내보내지 않는다', async () => {
      /*
       * 보관함 화면에서도 플레이어가 광고 소재를 미리 물고 있어서 그럴듯한 ID 와
       * 토큰 제목이 딸려 온다. 이 앱이 곡을 트는 곳은 /watch 뿐이다.
       */
      const {sandbox, posted, respondWith, tick} = bootWithPlayer('ZHLe92VmAnM', 'kyaNd5UA');
      sandbox.location.pathname = '/feed/playlists';

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'ZHLe92VmAnM', title: 'kyaNd5UA', author: '?'},
      });
      tick();

      const titles = messagesOfType(posted, 'TRACK').map(m => m.payload.title);
      expect(titles.every(t => t === '')).toBe(true);
    });

    it('광고가 떠 있으면 그 제목을 곡 정보로 내보내지 않는다', async () => {
      /*
       * 광고가 뜨면 플레이어의 현재 영상은 광고 자체다. 그 제목은 사람이 읽을
       * 값이 아니므로(토큰 문자열) 화면에 올리면 안 된다.
       */
      const {sandbox, posted, respondWith, tick} = bootWithPlayer('LtYl8CtL3PC', 'YXKfHhqZ');
      sandbox.window.__YTM_AD_ACTIVE__ = () => true;

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'LtYl8CtL3PC', title: 'YXKfHhqZ', author: '?'},
      });
      tick();

      const last = messagesOfType(posted, 'TRACK').pop();
      expect(last!.payload.title).toBe('');
      expect(last!.payload.artist).toBe('');
      expect(last!.payload.coverUrl).toBe('');
    });

    it('광고가 지나가면 원래 곡 정보를 다시 내보낸다', async () => {
      const {sandbox, posted, respondWith, tick} = bootWithPlayer('abc123XYZ01', '진짜 제목');
      let adActive = true;
      sandbox.window.__YTM_AD_ACTIVE__ = () => adActive;

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'abc123XYZ01', title: '진짜 제목', author: '채널'},
      });
      tick();
      expect(messagesOfType(posted, 'TRACK').pop()!.payload.title).toBe('');

      adActive = false;
      tick();

      expect(messagesOfType(posted, 'TRACK').pop()!.payload.title).toBe('진짜 제목');
    });

    it('형식에 맞지 않는 ID 의 player 응답은 기억하지 않는다', async () => {
      const {posted, respondWith, tick} = bootWithPlayer('abc123XYZ01');

      await respondWith('https://www.youtube.com/youtubei/v1/player', {
        videoDetails: {videoId: 'ux', title: 'jb', author: '?'},
      });
      tick();

      const titles = messagesOfType(posted, 'TRACK').map(m => m.payload.title);
      expect(titles.includes('jb')).toBe(false);
    });
  });

  describe('로딩 상태 — 소리가 실제로 날 때까지', () => {
    const loadingOf = (posted: Array<{type: string; payload: any}>) =>
      messagesOfType(posted, 'TRACK')
        .map(m => m.payload.isLoading)
        .pop();

    it('재생 중으로 바뀌어도 위치가 안 늘면 아직 로딩이다 (버퍼링)', () => {
      const {sandbox, posted, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      /* 플레이어는 재생 상태로 들어갔지만 소리는 아직 안 난다. */
      media.paused = false;
      media.currentTime = 0;
      tick();
      tick();

      expect(loadingOf(posted)).toBe(true);
    });

    it('위치가 실제로 전진하면 로딩을 걷는다', () => {
      const {sandbox, posted, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      media.paused = false;
      media.currentTime = 0;
      tick();
      media.currentTime = 0.3;
      tick();

      expect(loadingOf(posted)).toBe(false);
    });

    it('듣는 도중 버퍼링으로 끊기면 다시 로딩으로 돌아간다', () => {
      const {sandbox, posted, media, tick, fireMedia} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      media.paused = false;
      media.currentTime = 10;
      tick();
      media.currentTime = 11;
      tick();
      expect(loadingOf(posted)).toBe(false);

      fireMedia('waiting');
      expect(loadingOf(posted)).toBe(true);
    });
  });

  describe('이전/다음 버튼', () => {
    it('다음을 누르면 즉시 로딩 상태가 된다', () => {
      const {sandbox, posted, media, tick} = bootWithPlayer();

      /* 먼저 정상 재생 상태를 만든다. */
      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      media.paused = false;
      media.currentTime = 10;
      tick();
      media.currentTime = 11;
      tick();
      expect(
        messagesOfType(posted, 'TRACK')
          .map(m => m.payload.isLoading)
          .pop(),
      ).toBe(false);

      /* 아직 곡이 바뀌기 전인데도 표시는 곧바로 켜져야 한다. */
      sandbox.window.__YTM.next();
      tick();

      expect(
        messagesOfType(posted, 'TRACK')
          .map(m => m.payload.isLoading)
          .pop(),
      ).toBe(true);
    });

    it('이전도 마찬가지다', () => {
      const {sandbox, posted, media, tick} = bootWithPlayer();

      sandbox.window.__YTM.playTrack('abc123XYZ01', '');
      media.paused = false;
      media.currentTime = 10;
      tick();
      media.currentTime = 11;
      tick();

      sandbox.window.__YTM.prev();
      tick();

      expect(
        messagesOfType(posted, 'TRACK')
          .map(m => m.payload.isLoading)
          .pop(),
      ).toBe(true);
    });
  });

  describe('다음 곡 미리 받기', () => {
    it('소리가 나기 시작한 뒤에 다음 곡의 player 응답을 미리 받는다', async () => {
      const {sandbox, media, tick, loadPlaylist, innertubeCalls} = bootWithPlayer('vid0000001A');
      await loadPlaylist('PLxyz', ['vid0000001A', 'vid0000002B', 'vid0000003C']);
      sandbox.location.search = '?v=v1&list=PLxyz';

      /* 아직 소리가 안 난다 → 지금 곡을 늦출 수 있으므로 아무것도 안 한다. */
      tick();
      /* 요청은 인증 헤더 계산을 거쳐 비동기로 나간다. 기다린 뒤에 봐야 의미가 있다. */
      await new Promise<void>(resolve => setTimeout(resolve, 40));
      expect(innertubeCalls()).toEqual([]);

      media.paused = false;
      media.currentTime = 1;
      tick();
      media.currentTime = 2;
      tick();
      await new Promise<void>(resolve => setTimeout(resolve, 40));

      expect(innertubeCalls()).toEqual([{endpoint: 'player', target: 'vid0000002B'}]);
    });

    it('같은 곡을 듣는 동안 반복해서 요청하지 않는다', async () => {
      const {sandbox, media, tick, loadPlaylist, innertubeCalls} = bootWithPlayer('vid0000001A');
      await loadPlaylist('PLxyz', ['vid0000001A', 'vid0000002B']);
      sandbox.location.search = '?v=v1&list=PLxyz';

      media.paused = false;
      for (const time of [1, 2, 3, 4]) {
        media.currentTime = time;
        tick();
      }
      await new Promise<void>(resolve => setTimeout(resolve, 40));

      expect(innertubeCalls()).toHaveLength(1);
    });

    it('마지막 곡이면 받을 것이 없다', async () => {
      const {sandbox, media, tick, loadPlaylist, innertubeCalls} = bootWithPlayer('vid0000002B');
      await loadPlaylist('PLxyz', ['vid0000001A', 'vid0000002B']);
      sandbox.location.search = '?v=v2&list=PLxyz';

      media.paused = false;
      media.currentTime = 1;
      tick();
      media.currentTime = 2;
      tick();
      await new Promise<void>(resolve => setTimeout(resolve, 40));

      expect(innertubeCalls()).toEqual([]);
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
            playlist: {
              playlist: {
                contents: [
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
                ],
              },
            },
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
      'play',
      'pause',
      'toggle',
      'next',
      'prev',
      'seek',
      'playPlaylist',
      'openPlaylist',
      'playTrack',
      'openLibrary',
      'resync',
    ].forEach(method => expect(typeof api[method]).toBe('function'));
  });
});
