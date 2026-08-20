module.exports = {
  preset: '@react-native/jest-preset',
  // __tests__/support 는 도우미다. 테스트 파일이 아니다.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/__tests__/support/'],
  moduleNameMapper: {
    // NativeWind 의 global.css 는 Metro 가 처리한다. Jest 에서는 무시한다.
    '\\.css$': '<rootDir>/__mocks__/styleMock.js',
    // babel.config.js 의 module-resolver 별칭과 짝을 맞춘다.
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // 기본값은 node_modules 를 전부 건너뛴다. JSX/TS 로 배포되는 패키지는 예외 처리한다.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|nativewind' +
      '|react-native-css-interop|react-native-safe-area-context|react-native-webview' +
      '|react-native-reanimated|react-native-worklets)/)',
  ],
};
