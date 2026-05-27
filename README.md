# 프로젝트 구조

YtMusicAdFree/
├── src/
│   ├── assets/        # 아이콘, 이미지 자원
│   ├── components/    # UI 컴포넌트 (프레젠테이션 계층)
│   ├── config/        # 앱 전역 설정 (URL, API Key 등)
│   ├── core/          # [중요] 광고 차단 엔진, 필터 매니저 등 핵심 도메인 로직 (인터페이스와 구현체 분리)
│   ├── screens/       # 화면 단위 컴포넌트 (웹뷰가 담길 메인 스크린 등)
│   └── utils/         # 범용 유틸리티 함수
├── App.tsx            # 앱의 진입점 (여기서 의존성을 주입하고 라우팅을 초기화)
├── tailwind.config.js
└── ...

# IOS 및 Android 빌드
## iOS 의존성 설치
cd ios && pod install && cd ..

## Metro 번들러 실행 (터미널 1)
npm start

## 앱 실행 (터미널 2)
npm run ios # 또는 npm run android