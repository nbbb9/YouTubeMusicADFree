/**
 * WebView 는 네이티브 모듈이라 Jest 환경에서 로드할 수 없다.
 * 렌더 트리에서의 자리만 지키는 더미로 대체한다.
 */
const React = require('react');
const {View} = require('react-native');

const WebView = React.forwardRef((props, ref) => {
  React.useImperativeHandle(ref, () => ({
    injectJavaScript: () => {},
    reload: () => {},
    goBack: () => {},
    goForward: () => {},
    stopLoading: () => {},
  }));
  return React.createElement(View, {testID: 'mock-webview', ...props});
});

WebView.displayName = 'WebView';

module.exports = {WebView, default: WebView};
