# YtMusicAdFree

구글 계정으로 로그인해 **유튜브 재생목록을 광고 없이 소리만** 재생하는 안드로이드 앱.

화면 밖 WebView 로 youtube.com 을 구동하고, 광고는 응답 단계에서 제거한다.

> YouTube Music 이 아니라 **순수 유튜브**를 쓴다.
> YTM 은 무료 계정의 웹 재생을 Premium 뒤에 가둬 둔다 —— 실기기에서 `/musicpremium`
> 강제 이동과 재생 1초 후 강제 정지를 확인했다. youtube.com 은 광고만 견디면
> 무료로 재생되고, 그 광고를 우리가 없앤다.

---

## 동작 원리

### 1. Headless WebView 한 개

`src/core/youtube/HeadlessYoutubeCore.tsx` 가 마운트하는 WebView **하나**가 전부다.
평소에는 화면 밖(`left: -9999`)에서 오디오만 담당하고, 로그인할 때만 스타일을 바꿔
전면으로 올라온다.

> 로그인 전용 WebView 를 따로 두지 않는 이유: 인스턴스가 하나면 쿠키 동기화 문제도,
> "로그인 후 N초 뒤 reload" 같은 타이밍 땜질도 애초에 생기지 않는다.

### 2. 광고 차단 — Brave / uBlock Origin 방식 이식

`src/core/youtube/scriptlets/AdBlockScriptlet.ts`

**광고 편성(manifest)에는 손대지 않는다.** 광고는 정상적으로 편성되고, 뜨는 즉시
DOM 단계에서 소리를 끊고 건너뛴다. 차단 건수도 그쪽에서 센다.

> **편성을 건드리지 않는 이유 — 곡마다 로딩 속도가 달랐던 원인.**
> 광고 필드를 지우거나 비우면 플레이어가 재생 전 버퍼 구간에서 멈춰 선다.
> 곡마다 광고 편성이 다르니 멈추는 시간도 달라진다.
>
> 같은 5곡, 같은 세션에서 잰 버퍼 구간(미디어가 붙은 뒤 소리가 날 때까지):
>
> | 방식 | 측정값(ms) |
> |---|---|
> | `empty` (빈 값으로 해소) | 4400 / 21175 / 0 / 4349 / 177 |
> | `off` (건드리지 않음) | **125 / 189 / 224 / 274 / 195** |
>
> `delete`(uBO 원본)는 더 나빴다 —— 콜드 스타트 평균 10.0초, `off` 는 2.9초.
>
> 대신 `off` 에서는 광고가 실제로 편성되므로 DOM 쪽 차단이 빨라야 한다.
> `MutationObserver` 로 광고가 뜨는 즉시(감시 틱 1초가 아니라 100ms 안에) 반응하고,
> 건너뛰기 **전에 음소거부터** 건다. 광고가 사라지면 되돌린다 ——
> 사용자가 직접 꺼 둔 소리는 건드리지 않는다.
>
> 방식은 `AD_BLOCK_MANIFEST_STRATEGY`(`src/config/defaults.ts`)로 바꿀 수 있다.

> **지우지 않고 비우는 이유.** uBO 원본은 필드를 통째로 삭제한다(`json-prune`).
> 그렇게 하면 플레이어가 버퍼링 상태에 오래 머문다 —— 실기기 콜드 스타트 3회 평균
> **10.0초**(6.7 / 15.8 / 7.7). 같은 조건에서 빈 값으로 해소하면 **2.9초**
> (2.2 / 3.1 / 3.3)로, 차단을 아예 끈 경우(2.9초)와 같다. 필드가 "없는" 상태가
> 플레이어의 상태 기계를 멈춰 세운다는 뜻이다.
>
> 방식은 `AD_BLOCK_MANIFEST_STRATEGY`(`src/config/defaults.ts`)로 바꿀 수 있다.
> `'empty'`(기본) · `'delete'`(uBO 원본) · `'off'`(편성은 두고 DOM 스킵만).

이식한 원본 규칙:

| 출처 | 규칙 |
|---|---|
| uBlockOrigin/uAssets `filters/filters.txt` | `##+js(json-prune, playerResponse.adPlacements playerResponse.playerAds playerResponse.adSlots adPlacements playerAds adSlots important)` |
| uBlockOrigin/uAssets `filters/filters.txt` | `##+js(json-prune, entries.[-].command.reelWatchEndpoint.adClientParams.isAd)` |
| brave/adblock-lists `brave-specific.txt` | `##+js(brave-video-bg-play)` |

구현 방식:

1. **`json-prune`** — `JSON.parse` 와 `Response.prototype.json` 을 후킹해 위 경로를 처리한다.
   원래 타입을 지켜 비운다(배열 → `[]`, 불리언 → `false`). 타입이 바뀌거나 사라지면
   그 값을 읽는 쪽이 기대하던 모양이 깨져 상태 기계가 멈춘다.
   `[-]` 와일드카드로 배열 원소도 순회한다. 원문에 광고 키가 없으면 순회를 건너뛴다.
2. **인라인 응답** — `/watch` 직접 진입 시 HTML 에 박혀 오는 `ytInitialPlayerResponse` 는
   setter 를 걸어 대입 시점에 가지친다.
3. **`brave-video-bg-play`** (MIT, mozilla/video-bg-play 기반) — 화면 밖 WebView 는
   `document.hidden` 이 될 수 있고 그러면 유튜브가 스스로 멈춘다. 가시성 API 를
   "항상 보이는 중"으로 고정하고, `_lact` 를 5분마다 갱신해 유휴 정지도 막는다.
4. **최후 방어선** — 그래도 광고가 재생되면 스킵 버튼을 누르거나 `currentTime` 을
   끝으로 밀어 즉시 종료한다. 단 `ad-showing` 클래스만 믿지 않고 **실제 광고 UI 가
   DOM 에 있을 때만** 실행한다 —— 클래스는 광고가 끝난 뒤에도 남아 있어서,
   그것만 보고 스킵하면 멀쩡한 곡을 끝으로 밀어 버린다.
5. **코스메틱 필터** — 프로모션 배너는 CSS 한 장으로 숨긴다. (매 틱 DOM 을 뒤지지 않는다)

이 후킹들은 페이지 스크립트보다 **먼저** 걸려야 의미가 있으므로
`injectedJavaScriptBeforeContentLoaded` 로 주입한다.

> ⚠️ 광고 차단은 상대가 계속 바뀌는 영역이다. 유튜브가 응답 구조를 바꾸면
> `PRUNE_PATHS` 를 위 필터 목록의 최신 규칙에 맞춰 갱신해야 한다.

유튜브가 차단을 탐지해 재생을 막기 시작하면, 매니페스트 가지치기만 끄고
"재생된 광고 스킵"은 유지할 수 있다.

```ts
new ScriptletRegistry([
  new AdBlockScriptlet({pruneManifest: false}),
  new BridgeScriptlet(),
]);
```

### 2-1. 화면 전환은 왜 SPA 가 아닌가

`/watch` 로 갈 때 문서를 통째로 다시 받는다. SPA 전환이 안 되는 게 아니라,
**해 보니 더 느려서** 그렇게 두었다.

유튜브의 라우터를 직접 부르는 경로(`yt-navigate` 이벤트)는 구현돼 있고 동작한다
—— 켜면 문서 로드가 세션당 1회로 떨어진다. 그런데 실기기에서 재생 시작이 느려진다.
한 세션 안에서 `/watch` 내 곡 전환 5회씩:

| | 측정값(초) | 평균 | 문서 로드 |
|---|---|---|---|
| 라우터 ON (SPA) | 17.5 / 5.9 / 18.5 / 0.7 / 10.9 | 10.7 | 1회 |
| 라우터 OFF (전체 로드) | 7.7 / 6.6 / 7.4 / 2.6 / 2.3 | 5.3 | 6회 |

`/watch` 문서에는 서버가 `ytInitialPlayerResponse` 를 인라인으로 실어 준다.
문서를 새로 받으면 플레이어가 그걸 바로 쓰지만, SPA 전환은 `player`/`next` 를
네트워크로 따로 받아야 한다. 느린 회선에서는 그 왕복이 문서 하나보다 비싸다.

문서를 다시 받으면 페이지의 JS 상태가 날아가는데, 그 피해는 따로 막아 두었다.
곡 목록은 페이지의 `ytInitialData` 에서 다시 읽고, 로딩 표시는 앱이 들고 있어
웹뷰가 다시 뜨는 동안에도 유지된다.

바꾸려면 `BridgeScriptlet` 의 `routerNavigation` 옵션만 true 로 두면 된다.
회선이 빠른 환경에서는 뒤집힐 수 있다.

### 3. 인증 — SAPISIDHASH 를 직접 계산한다

`src/core/youtube/scriptlets/BridgeScriptlet.ts`

유튜브 웹 클라이언트가 매 요청에 붙이는 인증 헤더를 똑같이 만든다.

```
SAPISIDHASH <ts>_<SHA1(ts + " " + SAPISID + " " + origin)>
```

유튜브 자신도 브라우저에서 이 값을 계산하므로 SAPISID 쿠키는 JS 로 읽을 수 있다.

처음에는 유튜브가 보내는 요청을 엿봐서 헤더를 훔쳤는데, 실기기에서 자주 실패했다
(`authCaptured: false`). 직접 계산하면 남의 요청을 기다릴 필요가 없다.

이 덕분에 **화면을 이동하지 않고** 데이터를 가져온다 —— 탭을 눌러도 음악이 끊기지 않는
이유가 이것이다.

### 4. 데이터를 어디서 가져오는가

| 데이터 | 출처 |
|---|---|
| 내 재생목록 | InnerTube `browse` / `FEplaylist_aggregation` |
| 좋아요·나중에 볼 목록 | `LL` / `WL` — 위 피드에 안 나와서 따로 조회해 앞에 붙인다 |
| 재생목록 안의 영상 | **`/watch?list=<id>` 페이지 HTML 의 `ytInitialData`** |
| 재생 중인 곡 정보 | InnerTube `/player` 의 `videoDetails` |
| 계정 이름·사진 | InnerTube `account/account_menu` |
| 재생 상태·위치 | `<video>` 엘리먼트 이벤트 |
| 재생 제어 | `movie_player` 공식 API (`playVideo`/`nextVideo`/`seekTo` …) |
| 로그인 여부 | `responseContext.mainAppWebResponseContext.loggedOut` + `Authorization` 헤더 |

**영상 목록만 유독 HTML 을 긁는 이유**가 있다. 전부 실기기에서 확인한 결과다.

| 시도 | 결과 |
|---|---|
| InnerTube `browse` (`VL`+id) | 헤더만 오고 영상 목록이 통째로 없음 |
| InnerTube `next` (playlistId) | HTTP 404 |
| `/playlist?list=` 페이지 | 헤더만 있고 영상은 지연 로드 |
| **`/watch?list=` 페이지** | ✅ 재생 큐가 통째로 들어 있음 |

화면 이동이 아니라 `fetch` 로 HTML 만 받으므로 재생 중에도 안전하다.
`ytInitialData` 는 문자열 안에 중괄호가 섞여 있어 정규식으로 자르면 깨진다.
중괄호 짝을 세는 파서를 쓰고, 그 동작을 테스트로 고정해 두었다.

로그인 판정에 DOM 이나 `ytcfg` 를 쓰지 않는 이유: 레이아웃과 렌더 타이밍에 따라
붙었다 안 붙었다 해서 "로그인했는데 로그인 필요"로 뜬다. 위 두 신호는 레이아웃과 무관하다.

상태는 **바뀔 때만** 보낸다. 1초 감시 틱은 값을 비교만 하고, 동일하면 메시지를 보내지 않는다.

### 5. User-Agent 는 상황마다 다르다 (둘 다 필요하다)

| 상황 | UA | 이유 |
|---|---|---|
| 로그인 | Android Chrome | 데스크톱 UA 면 구글이 임베디드 WebView 로 탐지해 차단(`disallowed_useragent`) |
| 재생 | 데스크톱 Chrome | 모바일 UA 면 유튜브가 모바일 웹 제약을 건다 |

하나로 통일하면 반드시 한쪽이 깨진다.
UA prop 이 바뀐 **다음**에 페이지를 이동해야 새 UA 가 적용되므로, 이동은 렌더가
커밋된 뒤(effect)에 한다.

### 6. 통신 계약

`src/core/youtube/messageParser.ts` 만이 웹 메시지를 해석한다.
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

## APK 만들어서 공유하기

주변 사람 몇 명에게 파일로 건네주는 것을 전제로 한다.
Play 스토어 배포는 불가능하다 —— 유튜브 광고 우회는 YouTube 이용약관과 Play 정책
위반이라 심사에서 거부된다.

### 전제 조건

| 필요한 것 | 확인 |
|---|---|
| JDK 17 | `java -version` |
| Android SDK | `android/local.properties` 에 `sdk.dir=...` (Android Studio 를 깔면 자동 생성) |
| 의존성 | `npm install` |

---

### 최초 1회 — 서명 키 만들기

APK 는 서명돼야 설치된다. 키를 안 만들면 **debug 키로 조용히 서명되고 빌드는 성공한다.**
그 키는 비밀번호가 `android` 로 공개돼 있어서, 남에게 줄 파일에 쓰면 안 된다.

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore android/app/release.keystore -alias ytmusicadfree -keyalg RSA -keysize 2048 -validity 10000
```

비밀번호와 이름·조직을 묻는다. 이름 같은 건 아무거나 넣어도 되지만
**비밀번호는 반드시 기억해야 한다.**

이어서 `android/keystore.properties` 를 만든다 (gitignore 되어 커밋되지 않는다):

```
storeFile=release.keystore
storePassword=위에서_정한_비밀번호
keyAlias=ytmusicadfree
keyPassword=위에서_정한_비밀번호
```

> ⚠️ **키스토어 파일과 비밀번호는 백업해 둘 것.**
> 나중에 새 버전을 줄 때 키가 다르면, 받은 사람은 앱을 지우고 새로 깔아야 한다.
> 잃어버리면 되돌릴 방법이 없다.

---

### WebStorm 에서 버튼 하나로 빌드하기

실행 구성이 `.idea/runConfigurations/` 에 들어 있다(저장소에 함께 커밋된다).
WebStorm 을 다시 열면 우측 상단 실행 구성 목록에 **APK** / **버전** 두 폴더로 뜬다.

**APK**

| 구성 | 하는 일 |
|---|---|
| **APK 빌드** | 지금 버전 그대로 릴리스 APK 생성 → 버전·서명 출력 → **바탕화면으로 복사** |
| **APK 빌드 (버전 ↑)** | 빌드 번호를 1 올린 뒤 위와 동일 —— **남에게 줄 때는 이것** |
| **APK 폰에 설치** | USB 로 연결된 폰에 설치 |

**버전** (자세한 내용은 아래 "새 버전을 줄 때")

| 구성 | 1.2.0.0 → |
|---|---|
| **버전 확인** | (바꾸지 않고 출력만) |
| **버전 ↑ 빌드** | 1.2.0.**1** |
| **버전 ↑ 패치** | 1.2.**1**.0 |
| **버전 ↑ 마이너** | 1.**3**.0.0 |
| **버전 ↑ 메이저** | **2**.0.0.0 |

목록에 안 보이면 **File → Reload All from Disk** 를 한 번 누르면 된다.

직접 만들고 싶다면: 실행 구성 드롭다운 → **Edit Configurations…** → `+` → **npm**
→ package.json 은 프로젝트 것, Command 는 `run`, Scripts 에서 원하는 스크립트를 고른다.
같은 창의 **Store as project file** 을 켜야 `.idea/runConfigurations/` 에 파일로 남아
저장소에 커밋된다.

터미널에서는 이렇게 한다.

```bash
npm run apk
```

빌드가 끝나면 이런 결과가 나온다.

```
파일    .../app-release.apk
크기    30.9 MB
버전    1.2.0.0 (versionCode 1020000)
서명    CN=내가_넣은_이름, ...

복사됨  /Users/<이름>/Desktop/APK/YTADFree/YTADFree-v1.2.0.0.apk
        30.9 MB · versionCode 1020000
```

**서명 줄이 `CN=Android Debug` 면 아직 debug 키다.** `keystore.properties` 를 확인하고
다시 빌드한다. 이 경우 경고 문구가 같이 출력된다.

마지막에 **바탕화면의 `APK/YTADFree/` 폴더로 복사**된다. gradle 이 뱉는 자리는 경로가
길고 파일명이 전부 `app-release.apk` 라 카톡으로 보낼 때 어떤 버전인지 알 수 없다.
그래서 버전을 붙인 이름으로 따로 떨어뜨린다. 복사 위치를 바꾸려면
`scripts/apk-copy.js` 의 `DEST_DIR` 만 고치면 된다.

빌드가 꼬이면 한 번 청소한다.

```bash
npm run apk:clean
```

---

### 내 폰에서 먼저 확인

```bash
npm run apk:install
```

`INSTALL_FAILED_UPDATE_INCOMPATIBLE` 가 뜨면 **서명이 다른 앱이 이미 깔려 있다는 뜻이다**
(개발 중 쓰던 debug 빌드). 지우고 다시 설치한다.

```bash
adb uninstall com.ytmusicadfree
```

---

### 파일 건네주기

바탕화면 `APK/YTADFree/YTADFree-v1.2.0.0.apk` 를 그대로 보내면 된다.

| 방법 | 비고 |
|---|---|
| 카카오톡 파일 전송 | 가장 간단. 31MB 라 무리 없다 |
| 구글 드라이브 링크 | 여러 명에게 한 번에 |

**받는 사람에게 미리 알려줄 것** —— 안 알려주면 십중팔구 설치를 못 한다.

1. APK 를 누르면 "출처를 알 수 없는 앱" 경고가 뜬다 → **설정 → 이 출처 허용**
2. 이어서 Play 프로텍트 경고가 뜬다 → **자세히 → 무시하고 설치**

둘 다 Google 에 등록되지 않은 앱이면 무조건 나오는 경고다. 앱에 문제가 있어서가 아니다.

---

### 새 버전을 줄 때

버전은 **4 단계**다.

```
1 . 2 . 0 . 0
│   │   │   └── build   같은 기능을 다시 내보낼 때
│   │   └────── patch   버그 수정
│   └────────── minor   기능 추가
└────────────── major   크게 갈아엎었을 때
```

단일 출처는 저장소 루트의 **`version.json`** 하나다.
`android/app/build.gradle` 이 빌드할 때 그 값을 읽어 가므로 gradle 은 손댈 필요가 없다.

```bash
npm run version
```

| 명령 | 1.2.0.0 → |
|---|---|
| `npm run version` | (바꾸지 않고 출력만) |
| `npm run version:build` | 1.2.0.**1** |
| `npm run version:patch` | 1.2.**1**.0 |
| `npm run version:minor` | 1.**3**.0.0 |
| `npm run version:major` | **2**.0.0.0 |

**윗자리를 올리면 아랫자리는 0 으로 돌아간다.** 원하는 값으로 바로 가려면:

```bash
npm run version:set 1.5.0.0
```

커밋과 태그(`v1.2.0.1`)까지 함께 만들려면 뒤에 `--git` 을 붙인다.
`version.json` 만 담아 커밋하므로 작업 중인 다른 변경이 딸려 들어가지 않는다.

```bash
npm run version:build -- --git
```

올린 뒤 빌드하면 APK 파일명까지 따라온다. 둘을 한 번에 하려면 `npm run apk:next`.

```
버전    1.2.0.1 (versionCode 1020001)
→ ~/Desktop/APK/YTADFree/YTADFree-v1.2.0.1.apk
```

**versionCode 는 자동으로 계산된다.** 안드로이드가 "이게 더 새 버전인가"를 판단하는
정수인데, 손으로 관리하면 반드시 올리는 걸 잊는다 —— 잊으면 받는 사람 폰이
설치를 거부한다. 네 자리를 그대로 눌러 담는다.

| version | versionCode |
|---|---|
| 1.2.0.0 | 1020000 |
| 1.2.0.1 | 1020001 |
| 1.2.1.0 | 1020100 |
| 2.0.0.0 | 2000000 |

minor·patch·build 는 99 까지만 담기며(major 는 2100 까지), 넘으면 빌드가
그 자리에서 멈춘다. 규칙의 원본은 `scripts/lib/version.js` 에 있다.

> `package.json` 에는 `version` 필드를 두지 않았다. npm 의 `version` 은 3 단계
> semver 만 허용해 `1.2.0.0` 을 담을 수 없고, 억지로 `1.2.0` 을 적어 두면 어느 쪽이
> 진짜 버전인지 매번 헷갈린다. 이 저장소는 `private` 라 없어도 된다.

같은 키로 서명했다면 받는 사람은 그냥 새 APK 를 눌러 덮어쓰면 된다.
데이터(로그인 상태)도 유지된다.

---

### 자주 겪는 오류

| 증상 | 원인과 해결 |
|---|---|
| `SDK location not found` | `android/local.properties` 에 `sdk.dir=/Users/<이름>/Library/Android/sdk` 추가 |
| `keystore was tampered with` | `keystore.properties` 의 비밀번호가 틀렸다 |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | 서명이 다른 앱이 깔려 있다. `adb uninstall com.ytmusicadfree` |
| 실행하면 흰 화면 | JS 번들이 안 들어갔다. `npm run apk:clean` 후 재빌드 |
| 바탕화면에 복사가 안 됨 | 빌드가 실패한 것이다. 위쪽 gradle 오류를 먼저 볼 것 |
| WebStorm 에 실행 구성이 안 보임 | File → Reload All from Disk |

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
  ③은 네이티브에서 제어할 수 없다. 지금은 통과하지만 구글이 조이면 언제든 막힐 수 있다.
  - **Chrome Custom Tabs 로 로그인해 세션을 넘겨받는 우회는 불가능하다.** Custom Tabs 는
    Chrome 의 쿠키 저장소를 쓰고, 앱 WebView 는 앱 전용 `CookieManager` 를 쓴다. 격리되어 있다.
  - **OAuth 도 대체재가 아니다.** OAuth 는 액세스 토큰을 줄 뿐, 로그인 상태로 페이지를 띄우는 데
    필요한 `SAPISID` / `__Secure-3PSID` 웹 세션 쿠키를 주지 않는다.
- **홈 화면·잠금 상태 재생**: 아직 안 된다. 원인과 시도한 것들은 위의
  "백그라운드 재생 — 어디까지 되는가" 참고. 앱 안에서의 화면 전환은 끊기지 않는다.
- **미디어 알림 컨트롤**: 알림은 뜨지만 재생/일시정지 버튼은 없다.
  `MediaSession` 연동이 필요하다.
- **목록 개수 제한**: 재생목록 영상은 시청 페이지의 재생 큐에서 읽으므로 대략 200개까지다.
  그보다 긴 목록은 continuation 요청 처리가 추가로 필요하다.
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
│       ├── playbackService.ts        포그라운드 서비스 제어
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
