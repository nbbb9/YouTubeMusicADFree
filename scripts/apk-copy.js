/**
 * 빌드된 APK 를 공유하기 쉬운 자리로 복사한다.
 *
 *   npm run apk:copy
 *   → ~/Desktop/APK/YTADFree/YTADFree-v1.0.apk
 *
 * gradle 이 뱉는 자리(android/app/build/outputs/...)는 경로가 길고 파일명이 전부
 * app-release.apk 라 카톡으로 보낼 때 어떤 버전인지 알 수 없다.
 * 그래서 버전을 붙인 이름으로 바탕화면에 복사해 둔다.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const {APK_PATH, readApkInfo, requireApk} = require('./lib/android-sdk');

/** 공유용 폴더. 바꾸려면 여기만 고치면 된다. */
const DEST_DIR = path.join(os.homedir(), 'Desktop', 'APK', 'YTADFree');

requireApk();

const {versionName, versionCode} = readApkInfo(APK_PATH);

/* 버전을 못 읽어도 복사는 해야 하므로 이름만 단순하게 떨어뜨린다. */
const fileName = versionName ? `YTADFree-v${versionName}.apk` : 'YTADFree.apk';
const destPath = path.join(DEST_DIR, fileName);

fs.mkdirSync(DEST_DIR, {recursive: true});
fs.copyFileSync(APK_PATH, destPath);

const sizeMb = (fs.statSync(destPath).size / 1024 / 1024).toFixed(1);

console.log('');
console.log(`복사됨  ${destPath}`);
console.log(`        ${sizeMb} MB${versionCode ? ` · versionCode ${versionCode}` : ''}`);
