const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const {withNativeWind} = require('nativewind/metro'); // NativeWind 모듈 불러오기

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {};

// 기본 설정과 병합
const mergedConfig = mergeConfig(getDefaultConfig(__dirname), config);

// NativeWind 설정을 래핑하여 내보내기 (global.css와 연결)
module.exports = withNativeWind(mergedConfig, {input: './global.css'});
