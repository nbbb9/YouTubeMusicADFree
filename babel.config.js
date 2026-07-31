module.exports = {
  presets: ['module:@react-native/babel-preset', 'nativewind/babel'],
  plugins: [
    // '@/...' 를 src/ 로 해석한다. 폴더를 옮겨도 상대경로가 깨지지 않는다.
    [
      'module-resolver',
      {
        root: ['./src'],
        alias: {'@': './src'},
        extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
      },
    ],
    // Reanimated 4 부터 worklets 플러그인이 react-native-worklets 로 분리되었다.
    // (react-native-reanimated/plugin 은 이제 여기로 넘겨주는 껍데기일 뿐이다.)
    // 반드시 plugins 배열의 마지막에 위치해야 한다.
    'react-native-worklets/plugin',
  ],
};
