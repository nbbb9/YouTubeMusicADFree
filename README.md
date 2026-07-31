# YtMusicAdFree

구글 계정으로 로그인해 내 YouTube Music 재생목록을 보고, 화면 밖 WebView 로
**광고 없이 오디오만** 재생하는 안드로이드 앱.

---

## 동작 원리

### 1. Headless WebView 한 개

`src/components/HeadlessYoutubeCore.tsx` 가 마운트하는 WebView **하나**가 전부다.
평소에는 화면 밖(`left: -9999`)에서 오디오만 담당하고, 로그인할 때만 스타일을 바꿔
전면으로 올라온다.

> 로그인 전용 WebView 를 따로 두지 않는 이유: 인스턴스가 하나면 쿠키 동기화 문제도,
> "로그인 후 N초 뒤 reload" 같은 타이밍 땜질도 애초에 생기지 않는다.

User-Agent 는 상황에 따라 갈아 끼운다 (자세한 근거는 아래 3-1 참고).

> ⚠️ 구글은 2023-07-24 부터 임베디드 WebView 로그인을 차단한다(`disallowed_useragent`).
> UA 위장은 성공 확률을 올릴 뿐 **보장이 아니다.** 자세한 내용과 대안은 아래 "알려진 한계" 참고.

### 2. 광고 차단 — Brave / uBlock Origin 방식 이식

`src/core/webview/scriptlets/AdBlockScriptlet.ts`

네트워크를 막는 게 아니라, **InnerTube 응답 JSON 에서 광고 편성 필드를 지운다.**
플레이어는 "광고가 편성되지 않은 영상"으로 인식하므로 광고 영상 자체를 요청하지 않고,
광고 차단기 탐지에도 걸리지 않는다.

이식한 원본 규칙:

| 출처 | 규칙 |
|---|---|
| uBlockOrigin/uAssets `filters/filters.txt` | `music.youtube.com##+js(json-prune, playerResponse.adPlacements playerResponse.playerAds playerResponse.adSlots adPlacements playerAds adSlots important)` |
| uBlockOrigin/uAssets `filters/filters.txt` | `##+js(json-prune, entries.[-].command.reelWatchEndpoint.adClientParams.isAd)` |
| brave/adblock-lists `brave-specific.txt` | `music.youtube.com##+js(brave-video-bg-play)` |
| brave/adblock-lists `brave-specific.txt` | `music.youtube.com##+js(brave-disable-pageview-api)` |

구현 방식:

1. **`json-prune`** — `JSON.parse` 와 `Response.prototype.json` 을 후킹해 위 경로를 삭제.
   `[-]` 와일드카드로 배열 원소도 순회한다. 원문에 광고 키가 없으면 순회를 건너뛴다.
2. **인라인 응답** — `/watch` 직접 진입 시 HTML 에 박혀 오는 `ytInitialPlayerResponse` 는
   setter 를 걸어 대입 시점에 가지친다.
3. **`brave-video-bg-play`** (MIT, mozilla/video-bg-play 기반) — 화면 밖 WebView 는
   `document.hidden` 이 될 수 있고 그러면 YouTube 가 스스로 멈춘다. 가시성 API 를
   "항상 보이는 중"으로 고정하고, `_lact` 를 5분마다 갱신해 유휴 정지도 막는다.
4. **최후 방어선** — 그래도 광고가 재생되면 스킵 버튼을 누르거나 `currentTime` 을
   끝으로 밀어 즉시 종료한다.
5. **코스메틱 필터** — 프로모션 배너는 CSS 한 장으로 숨긴다. (매 틱 DOM 을 뒤지지 않는다)

이 후킹들은 페이지 스크립트보다 **먼저** 걸려야 의미가 있으므로
`injectedJavaScriptBeforeContentLoaded` 로 주입한다.

> ⚠️ 광고 차단은 상대가 계속 바뀌는 영역이다. YouTube 가 응답 구조를 바꾸면
> `PRUNE_PATHS` 를 위 필터 목록의 최신 규칙에 맞춰 갱신해야 한다.

만약 YouTube 가 차단을 탐지해 재생을 막기 시작하면, 매니페스트 가지치기만 끄고
"재생된 광고 스킵"은 유지할 수 있다. 실기기에서 A/B 로 확인해 본 결과 현재는
가지치기가 재생을 막는 원인이 아니었지만, 안전판으로 남겨 둔다.

```ts
new ScriptletRegistry([
  new AdBlockScriptlet({pruneManifest: false}),
  new BridgeScriptlet(),
]);
```

### 3. /musicpremium 함정 (실기기 디버깅으로 밝혀낸 핵심)

Premium 미가입 계정은 YouTube 가 **끊임없이 `/musicpremium` 업셀로 밀어낸다.**
그 페이지에는 플레이어도 보관함도 없어서 앱 전체가 마비된다. 심지어 호스트까지
`www.youtube.com` / `m.youtube.com` 으로 바뀌기 때문에, 도메인을 보고 동작하는
로직이 통째로 조용히 꺼져 버린다.

**해결책은 이동을 막는 것이다. 빠져나오려고 하면 안 된다.**

| 경로 | 대응 |
|---|---|
| 문서 이동 | 네이티브 `onShouldStartLoadWithRequest` 에서 `/musicpremium` 을 **거부** |
| SPA 라우팅 | `history.pushState/replaceState` 후킹으로 해당 URL만 **무시** |

빠져나오려는 시도가 왜 실패하는지도 기록해 둔다.

- `location.href` 로 다른 주소를 찍으면 서버가 또 업셀로 되돌린다
  → **1초마다 페이지가 재로드되는 무한 루프** (실기기에서 재현)
- 업셀을 감지해 다른 화면으로 이동시키면, 방금 시작한 **재생 페이지를 스스로 떠나** 음악이 끊긴다

그래서 `navigate()` 에는 전체 로드 폴백을 두지 않고 SPA 이동만 재시도한다.
남아 있는 `escapePremiumUpsell()` 은 위 두 방어를 모두 우회당했을 때만 도는
최후의 보루라서, 연속 3틱 이상 갇혀 있고 재생 중이 아닐 때만 움직인다.

### 3-1. User-Agent 는 상황마다 다르다 (둘 다 필요하다)

| 상황 | UA | 이유 |
|---|---|---|
| 로그인 | Android Chrome | 데스크톱 UA 면 구글이 임베디드 WebView 로 탐지해 차단 |
| 재생 | 데스크톱 Chrome | **모바일 UA 면 YouTube 가 재생 1초 만에 정지**시키고 업셀로 유도 |

둘 다 실기기 로그로 확인한 사실이다. 하나로 통일하면 반드시 한쪽이 깨진다.

### 3-2. 재생 유지는 "의도"로 관리한다

YouTube 는 비프리미엄 계정의 웹 재생을 몇 초마다 임의로 일시정지시킨다
(`ended=false`, 광고 아님, 다시 `play()` 하면 이어서 정상 재생).

그래서 "N초 동안 재생을 강제한다"는 시간 제한 방식으로는 부족하다.
대신 `userWantsPlayback` 이라는 **의도 플래그**를 두고, 사용자가 직접 멈추기 전까지는
일시정지될 때마다 이어서 재생한다. 60회 연속 실패하면 포기하고 UI 에 정지로 보여 준다.

### 4. 브릿지 — DOM 스크래핑 대신 InnerTube 도청

`src/core/webview/scriptlets/BridgeScriptlet.ts`

화면 밖 WebView 의 YTM 은 리스트를 **가상화**한다. 그래서 보관함을 DOM 에서 긁으면
항상 일부만 잡힌다. 대신 웹앱이 스스로 호출하는 `/youtubei/v1/*` 응답을 `fetch` 후킹으로
가로채 원본 JSON 에서 읽는다.

| 데이터 | 출처 |
|---|---|
| 재생목록 | `/youtubei/v1/browse` (요청 본문의 `FEmusic_liked_playlists` 로 정확히 식별) |
| 곡 제목·아티스트·앨범아트 | `/youtubei/v1/player` 의 `videoDetails` |
| 재생 상태·재생 위치 | `<video>` 엘리먼트 이벤트 |
| 재생 제어 | `movie_player` 공식 API (`playVideo`/`nextVideo`/`seekTo` …) |
| 로그인 여부 | `responseContext.mainAppWebResponseContext.loggedOut` + `Authorization` 헤더 |

보관함은 한 발 더 나아가서, **화면 이동 없이 InnerTube 를 직접 호출한다.**
YTM 자신이 보내는 요청에서 `Authorization: SAPISIDHASH` 헤더와 `context` 를 확보해 두었다가,
필요할 때 `browseId: FEmusic_liked_playlists` 로 우리가 직접 POST 한다.
SPA 라우터 구현에 의존하지 않고, 재생 중에도 끊기지 않는다.

로그인 판정에 DOM(`ytmusic-settings-button img`)이나 `ytcfg` 를 쓰지 않는 이유:
레이아웃과 렌더 타이밍에 따라 붙었다 안 붙었다 해서 "로그인했는데 로그인 필요"로 뜬다.
위 두 신호는 레이아웃과 무관하다.

상태는 **바뀔 때만** 보낸다. 1초 감시 틱은 값을 비교만 하고, 동일하면 메시지를 보내지 않는다.

화면 전환은 가짜 `yt-simple-endpoint` 앵커를 클릭해 SPA 라우터만 속인다(전체 리로드 방지).
2초 안에 URL 이 바뀌지 않으면 절대 주소로 폴백한다.

### 4. 통신 계약

`src/core/bridge/BridgeTypes.ts` 의 `parseWebMessage()` 만이 웹 메시지를 해석한다.
웹에서 오는 값은 신뢰하지 않고 전부 타입 검증을 거친다.

---

## 실행

```bash
npm install
```

```bash
npm start
```

```bash
npm run android
```

주입 스크립트를 실제로 `vm` 안에서 돌려 검증하는 테스트:

```bash
npm test
```

---

## 릴리스 APK 빌드

### 1. 서명 키 만들기 (최초 1회)

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore android/app/ytmusicadfree-release.keystore -alias ytmusicadfree -keyalg RSA -keysize 2048 -validity 10000
```

### 2. `android/keystore.properties` 작성 (gitignore 대상)

```
storeFile=ytmusicadfree-release.keystore
storePassword=위에서_정한_비밀번호
keyAlias=ytmusicadfree
keyPassword=위에서_정한_비밀번호
```

이 파일이 없으면 debug 키로 서명된다. 빌드는 되지만 배포용으로는 쓰면 안 된다.

### 3. 빌드

```bash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
```

결과물: `android/app/build/outputs/apk/release/app-release.apk`

`x86`/`x86_64` 는 에뮬레이터 전용이라 제외한다. 61MB → 31MB 로 줄어든다.

> ⚠️ **키스토어는 반드시 백업할 것.** 한번 배포한 뒤 키를 바꾸면 기존 사용자는
> 앱을 지우고 새로 설치해야만 업데이트할 수 있다. 되돌릴 방법이 없다.

버전을 올릴 때는 `android/app/build.gradle` 의 `versionCode`(정수, 반드시 증가)와
`versionName`(표시용 문자열)을 함께 수정한다.

---

## 백그라운드 재생 — 어디까지 되는가

| 상황 | 결과 |
|---|---|
| 앱 안에서 탭 전환(플레이어 ↔ 보관함) | ✅ 끊기지 않음 |
| 재생목록 상세 열기 | ✅ 끊기지 않음 |
| 홈으로 나가기 / 화면 잠금 | ❌ 멈춤 (아래 참고) |

앱 안에서 끊기던 문제는 **화면 이동을 없애서** 해결했다. 예전에는 보관함을 열 때
SPA 를 보관함 페이지로 이동시켰기 때문에 `/watch` 를 떠나며 음악이 끊겼다.
지금은 InnerTube 를 직접 호출해 데이터만 가져오므로 페이지가 그대로 있다.

홈/잠금은 아직 안 된다. 시도한 것과 결과를 남겨 둔다.

| 시도 | 결과 |
|---|---|
| 포그라운드 서비스 (`PlaybackService`) | ✅ 프로세스는 회수되지 않음 |
| `document.hidden` 고정 (brave-video-bg-play) | 유튜브의 자체 정지는 막음 |
| RN 타이머로 웹뷰 찌르기 (`nudge`) | ✅ 웹뷰가 응답은 함 (웹뷰 자체 타이머는 얼어 있음) |
| `WebView.onResume()` + `resumeTimers()` | ❌ 재생 위치가 흐르지 않음 |
| `onWindowVisibilityChanged` 리플렉션 호출 | ❌ 효과 없음 (제거함) |

원인은 크로미움이 **창 가시성**을 근거로 백그라운드 WebView 의 미디어 파이프라인을
끊어 버리는 것이다. 실기기 로그에서 재생 위치가 `t=154` 에 고정된 채 재생/정지만
반복하는 것으로 확인했다.

남은 방법은 `WebView` 를 상속해 `onWindowVisibilityChanged` 를 영구히 덮어쓰는 것인데,
`react-native-webview` 를 `patch-package` 로 수정해야 한다. 서드파티 라이브러리를
포크하는 셈이라 판단이 필요해 남겨 두었다.

## 알려진 한계

- **구글 로그인 차단**: 가장 큰 위험 요소. 구글은 임베디드 WebView 로그인을 정책적으로
  막는다(`disallowed_useragent`). 탐지 신호는 ① UA 의 `wv` 토큰 ② `X-Requested-With` 헤더
  ③ User-Agent Client Hints 다. ①은 제거했고 ②는 WebView 111+ 가 기본적으로 보내지 않지만,
  ③은 네이티브에서 제어할 수 없다.
  - **Chrome Custom Tabs 로 로그인해 세션을 넘겨받는 방식은 불가능하다.** Custom Tabs 는
    Chrome 의 쿠키 저장소를 쓰고, 앱 WebView 는 앱 전용 `CookieManager` 를 쓴다. 격리되어 있다.
  - **OAuth 도 대체재가 아니다.** OAuth 는 액세스 토큰을 줄 뿐, YTM 을 로그인 상태로 띄우는 데
    필요한 `SAPISID` / `__Secure-3PSID` 웹 세션 쿠키를 주지 않는다.
  - 근본 대안은 아키텍처 교체다. Custom Tabs + OAuth 로 **YouTube Data API v3** 에서 재생목록을
    받고, 재생은 비로그인 IFrame Player 로 하는 방식. 대신 YTM 전용 "좋아요 표시한 음악(LM)"
    같은 항목은 포기해야 한다.
- **백그라운드 재생**: `RNCWebView.onHostPause()` 가 비어 있어 앱을 내려도 오디오는
  계속 나온다. 다만 OS 가 프로세스를 회수하면 끊긴다. 확실히 하려면 Foreground Service
  가 필요하다(네이티브 모듈 작업).
- **미디어 알림 / 잠금화면 컨트롤**: 미구현. `MediaSession` 연동은 네이티브 작업이 필요하다.
- **보관함 페이지네이션**: browse 응답의 첫 페이지만 읽는다. 재생목록이 아주 많으면
  continuation 요청 처리가 추가로 필요하다.
- **릴리스 서명**: `android/app/build.gradle` 의 release 가 아직 debug keystore 를 쓴다.
  배포 전 별도 keystore 를 만들어 교체해야 한다.
- **iOS**: 현재는 안드로이드만 대상으로 한다.

---

## 구조

```
index.js                        → src/app/App
src/
├── app/                        앱 셸 (조립만 한다)
│   ├── App.tsx                 프로바이더
│   ├── AppShell.tsx            탭 전환 + 화면 배치
│   └── components/             AppHeader, TabBar
│
├── core/                       도메인 엔진 (화면을 모른다)
│   └── youtube/
│       ├── HeadlessYoutubeCore.tsx   WebView 호스트 + 명령 API
│       ├── useYoutubeSession.ts      ★ 엔진 <-> 앱 상태의 유일한 접점
│       ├── messageParser.ts          웹 메시지 검증
│       ├── userAgent.ts
│       └── scriptlets/               주입 스크립트
│
├── features/                   사용자 기능 (여기에 폴더를 추가하며 확장)
│   ├── player/{screens,components}
│   ├── library/{screens,components}
│   └── auth/components
│
├── design/                     디자인 시스템
│   ├── tokens.js               ★ 색·둥글기 단일 출처 (tailwind.config.js 와 공유)
│   ├── tokens.d.ts
│   └── components/             CircleButton, PillButton
│
├── types/                      도메인 타입 (값 없음, 타입만)
│   ├── models.ts               TrackState, UserProfile, Playlist
│   ├── bridge.ts               WebToNativeMessage, Diagnostics
│   └── player.ts               YoutubeController, AppTab
│
├── utils/                      순수 함수
│   ├── time.ts                 formatDuration, progressRatio
│   └── guards.ts               unknown 좁히기
│
└── config/                     상수
    ├── urls.ts
    └── defaults.ts
```

### 의존 방향

```
app  →  features  →  design
 ↓         ↓           ↓
core  →  types / utils / config
```

위에서 아래로만 의존한다. `core` 는 화면을 모르고, `types`/`utils` 는 아무것도 모른다.
그래서 화면을 갈아엎어도 엔진은 그대로고, 엔진을 바꿔도 화면은 그대로다.

### 경로 별칭

`@/` 가 `src/` 를 가리킨다 (`babel.config.js` + `tsconfig.json` + `jest.config.js` 3곳이 짝을 이룬다).
폴더를 옮겨도 `../../../` 가 깨지지 않는다.

```ts
import type {TrackState} from '@/types';
import {formatDuration} from '@/utils';
import {CircleButton} from '@/design';
```

### 확장할 때

| 하고 싶은 것 | 손댈 곳 |
|---|---|
| 화면 추가 | `features/<이름>/` 폴더 + `types/player.ts` 의 `AppTab` + `app/components/TabBar.tsx` 의 `TABS` |
| 테마 변경 | `design/tokens.js` **한 곳** (tailwind 와 앱 코드가 같이 따라온다) |
| 공용 버튼 추가 | `design/components/` |
| 재생 명령 추가 | `types/player.ts` 의 `YoutubeController` → `HeadlessYoutubeCore` → 스크립트의 `window.__YTM` |

### 주입 스크립트를 왜 안 쪼갰나

`BridgeScriptlet` 은 1000줄이 넘지만 하나의 IIFE 다. 안의 함수들이 `innertube`,
`sessionLoggedIn`, `diag` 같은 클로저 변수를 공유하기 때문에, 파일만 나누면
"어느 조각이 어느 변수를 건드리는지" 를 추적할 수 없는 숨은 결합이 생긴다.
파일 경계보다 섹션 주석이 더 정직해서 한 파일로 둔다.
