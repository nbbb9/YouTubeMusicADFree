# YtMusicAdFree

구글 계정으로 로그인해 **유튜브 재생목록을 광고 없이 소리만** 재생하는 안드로이드 앱.

화면 밖 WebView 로 youtube.com 을 구동하고, 광고는 응답과 DOM 양쪽에서 제거한다.

- 화면을 꺼도, 홈으로 나가도 계속 재생 —— 잠금화면 컨트롤과 앨범 이미지까지
- 미니 플레이어 · 재생목록 시트 · 가로 모드 분할 화면
- 잠자기 모드(서서히 소리 줄이기) · 보관함 표시 목록 관리
- 색 테마 2종 · 라이트/다크 · 한국어/English/日本語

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

`src/core/youtube/scriptlets/AdBlockScriptlet.ts`, `src/core/youtube/adPolicy.ts`

세 겹이다.

| 층 | 무엇을 하는가 | 언제 |
|---|---|---|
| 편성(manifest) 제거 | InnerTube 응답에서 광고 슬롯 필드를 비운다 | **세션의 첫 곡만** |
| DOM 스킵 | 광고가 뜨면 음소거 → 스킵 → 끝으로 밀기 | 항상 |
| 코스메틱 CSS | 피드·마스트헤드 배너를 숨긴다 | 항상 |

#### 편성 제거는 첫 곡에만 켠다

편성에 손대면 플레이어가 재생 전 버퍼 구간에서 멈춰 선다. 곡마다 광고 편성이
다르니 멈추는 시간도 달라진다 —— "어떤 곡은 빠른데 어떤 곡은 매번 느리다"의 정체다.

같은 5곡, 같은 세션에서 잰 버퍼 구간(미디어가 붙은 뒤 소리가 날 때까지):

| 방식 | 측정값(ms) |
|---|---|
| `empty` (빈 값으로 해소) | 4400 / 21175 / 0 / 4349 / 177 |
| `off` (건드리지 않음) | **125 / 189 / 224 / 274 / 195** |

`delete`(uBO 원본)는 더 나빴다 —— 콜드 스타트 평균 10.0초, `off` 는 2.9초.
필드가 "없는" 상태가 플레이어의 상태 기계를 멈춰 세운다.

그런데 `off` 로만 두면 **세션의 첫 재생에 프리롤이 붙는다.** 광고 시간까지 포함해
재면 이렇다:

| 방식 | 첫 곡 | 이후 |
|---|---|---|
| `off` | 27.5초 | 2.7~3.1초 |
| `empty` | 7.7초 | 7.1~14.1초 |

그래서 **첫 곡만 `empty`, 소리가 실제로 나기 시작하면 `off`** 로 푼다. 각 방식의
나쁜 쪽만 피하는 셈이다. 이 규칙 하나만 아는 것이 `AdStrategyPolicy`(`adPolicy.ts`)이고,
값은 `AD_BLOCK_FIRST_PLAY_STRATEGY` / `AD_BLOCK_MANIFEST_STRATEGY`
(`src/config/defaults.ts`)로 바꾼다.

#### DOM 스킵

편성을 풀어 둔 구간에서는 광고가 실제로 뜨므로 반응이 빨라야 한다.
`MutationObserver` 로 광고가 뜨는 즉시(감시 틱 1초가 아니라 100ms 안에) 반응하고,
건너뛰기 **전에 음소거부터** 건다. 사용자가 직접 꺼 둔 소리는 되돌리지 않는다.

스킵 버튼을 눌렀다고 끝난 것으로 치지 않는다 —— 버튼은 광고 시작과 동시에 DOM 에
들어오지만 몇 초 뒤에야 실제로 눌린다. 눌리든 안 눌리든 `currentTime` 을 끝으로
밀어 확실히 끝낸다.

#### 코스메틱 CSS

셀렉터는 실기기 DOM 에서 광고의 조상 사슬을 그대로 떠서 정했다:

```
ytd-rich-item-renderer > ytd-ad-slot-renderer > ytd-in-feed-ad-layout-renderer
  > … feed-ad-metadata-view-model … ad-badge-view-model
```

- 격자 칸까지 지우려면 `:has()` 가 필요한데, **반드시 별도 규칙**이어야 한다.
  CSS 는 콤마 목록 중 하나만 문법 오류여도 규칙 전체를 버리므로, 같이 두면
  `:has()` 를 모르는 엔진에서 차단이 통째로 날아간다.
- `ytd-rich-item-renderer` 나 `yt-lockup-view-model` 처럼 평범한 영상도 쓰는 그릇은
  숨기면 안 된다. 테스트가 이 오탐을 막는다.

> **유튜브는 Trusted Types 를 강제한다.** 주입 스크립트에서 `innerHTML` 을 쓰면
> 예외가 난다. DOM 을 만들 때는 `createElement` 만 쓴다.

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

## 앱이 하는 일

### 인증 — 스플래시와 갈림길

앱을 켜면 **세션 확인이 끝날 때까지 본 화면을 그리지 않는다.** 확인 전에 그리면
"로그인이 필요합니다"가 한 번 번쩍였다가 사라진다.

```
                  ┌── 확인 중 ──→ SplashScreen
쿠키 + 웹뷰 판정 ─┼── 로그아웃 ──→ SignInScreen  ("구글 로그인으로 이동")
                  └── 로그인   ──→ 본 화면
```

판단 근거는 둘이고, 규칙은 `features/auth/sessionPolicy.ts` 한 곳에 있다.

| 근거 | 출처 | 성격 |
|---|---|---|
| 세션 쿠키 유무 | 네이티브 `CookieManager` | 없으면 **즉시** 로그아웃 확정 (기다릴 것 없음) |
| 웹뷰 판정 | `ytcfg.LOGGED_IN` / InnerTube 의 `loggedOut` | 최종심 |

핵심은 **`undefined` 는 "아니다"가 아니라는 것**이다. 쿠키를 *못 읽은 것*과
*없는 것*을 구분한다. 뭉치면 네이티브 모듈이 없는 환경에서 멀쩡히 로그인한
사용자가 로그인 화면으로 쫓겨난다.

브릿지는 `PROFILE` 과 별도로 `SESSION` 메시지를 보낸다. `PROFILE` 은 "지금 아는 한
이렇다"를 계속 갱신하는 값이라 확정 전에도 `isLoggedIn:false` 가 나가지만,
`SESSION` 은 확정됐을 때 딱 한 번만 나간다.

> 재생 엔진(WebView)은 세 갈래 **모두**에 붙어 있다. 세션을 확인하는 주체가 그
> WebView 라서, 스플래시 중에 언마운트하면 확인 자체가 시작되지 않는다.

### 계정

계정 팝업 하나가 전부다.

| 동작 | 방식 |
|---|---|
| 계정 전환 / 추가 | `accounts.google.com/AccountChooser` 로 이동 |
| 계정 목록 | InnerTube `account/accounts_list` |
| 목록에서 전환 | 응답이 준 `accountSigninToken.signinUrl` 로 배경 이동 |
| 로그아웃 | 네이티브 `CookieManager` 로 세션 쿠키 만료 |

**`ServiceLogin` 을 쓰면 안 된다.** 그쪽은 "세션이 *없으면* 로그인시켜라"라는 뜻이라
이미 로그인돼 있으면 구글이 곧장 튕겨 버린다 —— 계정 전환을 눌러도 선택 화면을 못 보고
유튜브 홈만 스쳐 지나갔다. `AccountChooser` 는 세션이 있어도 선택 화면을 띄운다.

**전환에 쿠키를 쓰지 않는다.** 멀티로그인의 활성 계정 선택은 서버가 중재하므로
손으로 쿠키를 바꿔 끼우는 방식은 되다 말다 한다. 응답에 들어 있는
`feature=masthead_switcher` 주소 —— 유튜브 자신의 전환기가 쓰는 그 경로 —— 로
이동시키면 서버가 세션을 갈아 주고 돌아온다.

**로그아웃은 반드시 네이티브다.** 세션 쿠키의 절반이 `HttpOnly` 라 `document.cookie`
에 보이지 않는다(실기기 확인: `HSID`·`SSID`·`__Secure-*PSID*`·`LOGIN_INFO` 는 JS 불가,
`SID`·`APISID`·`SAPISID` 는 읽힘). JS 로 지우면 핵심이 남아 로그인 상태가 유지된다.
지울 때 `PREF`·`SOCS`(동의)·`VISITOR_INFO1_LIVE` 는 남긴다 —— 로그아웃은 "누구인지
잊는 것"이지 "처음으로 되돌리는 것"이 아니다.

### 잠자기 모드

`features/player/SleepTimerService.ts` —— 시계를 주입받는 순수 타이머라 화면 없이 시험된다.

- **소리가 실제로 날 때부터 센다.** `arm()` 으로 걸어 두고 `begin()` 은 재생이 확인된
  뒤에 부른다. 이전에는 프리롤 광고 15초가 타이머에 먹혀 2분을 걸면 1분 45초에 끝났다.
- 페이드아웃은 2분 이상일 때만 고를 수 있다. 이 규칙은 서비스가 갖고 있고 화면은 묻기만 한다.

### 화면 구성

| 화면 | 비고 |
|---|---|
| 플레이어 | 세로는 스택, 가로는 좌우 분할. 회전해도 재생이 끊기지 않는다 |
| 미니 플레이어 | 플레이어 탭 밖에서 뜬다. 같은 `track` 하나를 읽으므로 어긋날 수 없다 |
| 재생목록 시트 | 앨범아트를 위로 밀면 열린다 |
| 보관함 | 목록별 표시/숨김을 기기에 저장한다(유튜브 데이터는 건드리지 않는다) |
| 설정 | 색 테마 · 밝기 · 언어 · 버전 |

### 테마와 언어

- 테마는 `design/tokens.js` 의 팔레트를 `ThemeProvider` 가 nativewind `vars()` 로
  CSS 변수에 심는다. **화면 코드는 한 줄도 바뀌지 않는다** —— `bg-canvas` 같은 클래스가
  변수를 읽기 때문이다.
- 언어는 한국어 사전이 열쇠의 출처다. `en`/`ja` 는 `Messages` 타입을 만족해야 하므로
  번역을 빠뜨리면 **컴파일이 막힌다.**
- 둘 다 네이티브 `SharedPreferences` 에 저장하고 `getConstants()` 로 **동기적으로** 읽는다.
  비동기 저장소였다면 첫 렌더가 기본값으로 그려진 뒤 갈아끼워지는 깜빡임이 생긴다.

---

## 백그라운드 재생

| 상황 | 결과 |
|---|---|
| 앱 안에서 탭 전환(플레이어 ↔ 보관함 ↔ 설정) | ✅ 끊기지 않음 |
| 재생목록 상세 열기 | ✅ 끊기지 않음 |
| 홈으로 나가기 / 화면 잠금 | ✅ 계속 재생 |
| 잠금화면·알림에서 재생/일시정지/이전/다음 | ✅ 동작 |

앱 안에서 끊기던 문제는 **화면 이동을 없애서** 해결했다. 예전에는 보관함을 열 때
SPA 를 보관함 페이지로 이동시켰기 때문에 `/watch` 를 떠나며 음악이 끊겼다.
지금은 InnerTube 를 직접 호출해 데이터만 가져오므로 페이지가 그대로 있다.

### 홈·잠금 상태는 왜 어려웠나

크로미움은 **창 가시성**을 근거로 백그라운드 WebView 의 미디어 파이프라인을 끊는다.
실기기 로그에서 재생 위치가 `t=154` 에 고정된 채 재생/정지만 반복하는 것으로 확인했다.
아래는 전부 효과가 없었다.

| 시도 | 결과 |
|---|---|
| 포그라운드 서비스 | 프로세스는 살아남지만 재생은 멈춤 |
| `document.hidden` 고정 (brave-video-bg-play) | 유튜브의 자체 정지만 막음 |
| `WebView.onResume()` + `resumeTimers()` | 재생 위치가 흐르지 않음 |
| `onWindowVisibilityChanged` 리플렉션 호출 | 효과 없음 |

결국 `patch-package` 로 `react-native-webview` 의 `onWindowVisibilityChanged` 를
덮어써 **항상 `VISIBLE` 을 보고하도록** 했다(`patches/react-native-webview+13.16.1.patch`).
서드파티를 포크하는 셈이라 마지막 수단이었다.

> ⚠️ 이 패치 파일에는 `.gradle` 캐시·바이너리 같은 빌드 산출물이 함께 들어가 있어
> 5MB 가 넘는다. 라이브러리를 올릴 때 다시 만들어야 하며, 그때는 소스 변경만
> 담기도록 정리하는 편이 좋다.

### 잠금화면 컨트롤

`PlaybackService.kt` 가 `MediaSessionCompat` 을 들고 `MediaStyle` 알림을 띄운다.
앨범 이미지는 `ArtworkLoader.kt` 가 캐시하며 비동기로 받아 `METADATA_KEY_ALBUM_ART` 로 넣는다.

명령을 웹뷰에 전달할 때 RN 의 `injectJavaScript` 를 쓰지 않는다. 그쪽은 UIManager 의
뷰 커맨드 큐를 타는데 **액티비티가 멈춰 있으면 그 큐가 흐르지 않아 명령이 사라진다.**
잠금화면 버튼이 먹지 않던 원인이었고, `nativeWebView.ts` 의 `evaluateInWebViews` 가
네이티브에서 직접 평가하도록 우회한다.

## 알려진 한계

- **구글 로그인 차단**: 가장 큰 위험 요소. 구글은 임베디드 WebView 로그인을 정책적으로
  막는다(`disallowed_useragent`). 탐지 신호는 ① UA 의 `wv` 토큰 ② `X-Requested-With` 헤더
  ③ User-Agent Client Hints 다. ①은 제거했고 ②는 WebView 111+ 가 기본적으로 보내지 않지만,
  ③은 네이티브에서 제어할 수 없다. 지금은 통과하지만 구글이 조이면 언제든 막힐 수 있다.
  - **Chrome Custom Tabs 우회는 불가능하다.** Custom Tabs 는 Chrome 의 쿠키 저장소를 쓰고,
    앱 WebView 는 앱 전용 `CookieManager` 를 쓴다. 격리되어 있다.
  - **네이티브 OAuth 도 대체재가 아니다.** OAuth 가 주는 것은 ID/액세스 **토큰**이고,
    youtube.com 이 요구하는 것은 `SID`·`__Secure-1PSID` 같은 웹 **세션 쿠키**다.
    토큰을 쿠키로 바꾸는 경로(`OAuthLogin`/`MergeSession`)는 구글 1st-party 클라이언트에만
    열려 있다.
  - **자체 아이디/비번 UI 도 불가능하다.** BotGuard(`isTrusted`)·CAPTCHA·2단계 인증·passkey
    때문에 폼 바깥의 상호작용이 반드시 필요하고, 애초에 남의 비밀번호를 앱이 평문으로
    받아서는 안 된다. 로그인 화면만은 진짜 구글 페이지여야 한다.
- **다중 계정 전환은 실기기 확인 전이다.** 계정 목록 조회와 전환 경로는 구현·검증했지만
  (아래 "계정" 참고), 테스트 기기에 구글 계정이 하나뿐이라 실제로 다른 계정으로 바뀌는
  것까지는 확인하지 못했다.
- **로그아웃 후에도 국가 도메인 쿠키가 남는다.** 구글은 `.google.co.kr` 처럼 국가 도메인에도
  세션 쿠키를 복사해 둔다(실기기에서 9건 확인). 이 앱은 youtube.com 과 accounts.google.com
  만 오가므로 로그아웃 자체는 완결되지만, 사본은 남는다. 서버 세션까지 끊으려면 구글
  로그아웃 엔드포인트를 한 번 태워야 한다.
- **재생이 중간에 멈추는 경우**: 드물게 곡 도중 멈추고 스스로 복구하지 못한다. WebView
  렌더러가 OOM 으로 회수되면 페이지가 초기화되는 것도 확인했다. 원인 추적 중이다.
- **목록 개수 제한**: 재생목록 영상은 시청 페이지의 재생 큐에서 읽으므로 대략 200개까지다.
  그보다 긴 목록은 continuation 요청 처리가 추가로 필요하다.
- **iOS**: 현재는 안드로이드만 대상으로 한다.

---

## 구조

```
index.js                        → src/app/App
version.json                    ★ 버전 단일 출처 (android/app/build.gradle 이 읽는다)
patches/                        react-native-webview 배경 재생 패치
src/
├── app/                        앱 셸 (조립만 한다)
│   ├── App.tsx                 프로바이더 (테마 · 언어 · 안전영역)
│   ├── AppShell.tsx            인증 갈림길 + 탭 전환 + 화면 배치
│   └── components/             AppHeader, TabBar
│
├── core/                       도메인 엔진 (화면을 모른다)
│   └── youtube/
│       ├── HeadlessYoutubeCore.tsx   WebView 호스트 + 명령 API
│       ├── useYoutubeSession.ts      ★ 엔진 <-> 앱 상태의 유일한 접점
│       ├── messageParser.ts          웹 메시지 검증
│       ├── sessionStore.ts           세션 쿠키 (네이티브)
│       ├── nativeWebView.ts          액티비티가 멈춰도 닿는 주입 경로
│       ├── playbackService.ts        포그라운드 서비스 · 잠금화면 컨트롤
│       ├── playbackTelemetry.ts      재생 시작 지연 계측 (관찰만 한다)
│       ├── adPolicy.ts               첫 곡만 편성 차단 → 이후 해제
│       ├── userAgent.ts              로그인용 / 재생용 UA
│       └── scriptlets/               주입 스크립트 (AdBlock, Bridge)
│
├── features/                   사용자 기능
│   ├── player/                 플레이어 · 미니 플레이어 · 재생목록 시트 · 잠자기 모드
│   ├── library/                보관함 · 재생목록 상세 · 표시 목록 관리
│   ├── auth/                   스플래시 · 로그인 화면 · 계정 팝업 · 세션 규칙
│   └── settings/               테마 · 밝기 · 언어 · 버전
│
├── design/                     디자인 시스템
│   ├── tokens.js               ★ 테마 팔레트 단일 출처 (tailwind.config.js 와 공유)
│   ├── ThemeProvider.tsx       팔레트를 CSS 변수로 심는다
│   ├── appearanceStorage.ts    테마 · 밝기 저장 (동기)
│   ├── usePressScale.ts        누름 반응
│   └── components/             버튼 · 시트 · 전환 애니메이션 · FadeInImage …
│
├── i18n/                       한국어 · 영어 · 일본어
│   ├── messages.ts             ★ 한국어가 열쇠의 출처
│   ├── translate.ts            {자리} 치환 + 단수/복수
│   └── I18nProvider.tsx
│
├── types/                      도메인 타입 (값 없음, 타입만)
├── utils/                      순수 함수
└── config/                     상수 (주소 · 기본값)

android/app/src/main/java/com/ytmusicadfree/
├── PlaybackService.kt          포그라운드 서비스 + MediaSession
├── ArtworkLoader.kt            잠금화면 앨범 이미지 (캐시)
├── AppPreferencesModule.kt     테마 · 언어 · 숨긴 목록 · 잠자기 설정 (동기 상수)
└── SessionCookieModule.kt      세션 쿠키 읽기 · 삭제
```

### 의존 방향

```
app  →  features  →  design / i18n
 ↓         ↓              ↓
core  →  types / utils / config
```

위에서 아래로만 의존한다. `core` 는 화면을 모르고, `types`/`utils` 는 아무것도 모른다.
`core` 가 `features` 를 import 하는 일은 없다 —— 그래서 쿠키 저장소처럼 "인프라"인
것들은 `features/auth` 가 아니라 `core/youtube` 에 있다.

### 경로 별칭

`@/` 가 `src/` 를 가리킨다 (`babel.config.js` + `tsconfig.json` + `jest.config.js` 3곳이 짝을 이룬다).

```ts
import type {TrackState} from '@/types';
import {formatDuration} from '@/utils';
import {CircleButton} from '@/design';
```

### 확장할 때

| 하고 싶은 것 | 손댈 곳 |
|---|---|
| 화면 추가 | `features/<이름>/` + `types/player.ts` 의 `AppTab` + `TabBar.tsx` 의 `TABS` |
| 테마 추가 | `design/tokens.js` 의 `themes` + `tokens.d.ts` 의 `ThemeName` (설정 화면이 자동으로 따라온다) |
| 언어 추가 | `i18n/messages.ts` 에 사전 + `languageStorage.ts` 의 `ResolvedLanguage` |
| 공용 버튼 추가 | `design/components/` |
| 재생 명령 추가 | `types/player.ts` 의 `YoutubeController` → `HeadlessYoutubeCore` → 스크립트의 `window.__YTM` |
| 웹 → 앱 메시지 추가 | `types/bridge.ts` → `messageParser.ts`(검증) → `HeadlessYoutubeCore` |

### 테스트

```bash
npm test
```

주입 스크립트는 문자열이라 컴파일러가 지켜 주지 않는다. 그래서 실제로 `vm` 안에서
돌려 검증한다(`__tests__/scriptlets.test.ts`). 화면 조각은 `__tests__/support/renderWithTheme.tsx`
가 앱과 같은 프로바이더로 감싸 준다.

**테스트를 믿기 전에 일부러 깨 본다.** 구현을 반대로 바꿨을 때 테스트가 실제로
실패하는지 확인하지 않으면, 통과하는 테스트가 아무것도 지키지 않고 있을 수 있다.
실제로 이 방식으로 "무엇도 검증하지 않던" 테스트를 여러 번 잡아냈다.

### 주입 스크립트를 왜 안 쪼갰나

`BridgeScriptlet` 은 2000줄이 넘지만 하나의 IIFE 다. 안의 함수들이 `innertube`,
`sessionLoggedIn`, `diag` 같은 클로저 변수를 공유하기 때문에, 파일만 나누면
"어느 조각이 어느 변수를 건드리는지" 를 추적할 수 없는 숨은 결합이 생긴다.
파일 경계보다 섹션 주석이 더 정직해서 한 파일로 둔다.
