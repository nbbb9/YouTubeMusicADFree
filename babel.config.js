module.exports = {
  presets: ['module:@react-native/babel-preset', 'nativewind/babel'],
  // Reanimated 4 부터 worklets 플러그인이 react-native-worklets 로 분리되었다.
  // (react-native-reanimated/plugin 은 이제 여기로 넘겨주는 껍데기일 뿐이다.)
  // 반드시 plugins 배열의 마지막에 위치해야 한다.
  plugins: ['react-native-worklets/plugin'],
};
