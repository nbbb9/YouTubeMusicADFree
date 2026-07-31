/**
 * 빌드된 릴리스 APK 를 검사한다.
 *
 *   npm run apk:info
 *
 * 확인하는 것
 *   - 파일 크기와 만든 시각
 *   - 패키지명 / versionCode / versionName
 *   - 어떤 키로 서명됐는지  ← 남에게 주기 전 반드시 확인할 것
 *
 * "Android Debug" 로 나오면 아직 debug 키다. 그 키는 비밀번호가 공개돼 있다.
 */
const fs = require('fs');

const {APK_PATH, readApkInfo, readSigner, requireApk} = require('./lib/android-sdk');

requireApk();

const stat = fs.statSync(APK_PATH);
console.log(`파일    ${APK_PATH}`);
console.log(`크기    ${(stat.size / 1024 / 1024).toFixed(1)} MB`);
console.log(`빌드    ${stat.mtime.toLocaleString('ko-KR')}`);

const {packageName, versionName, versionCode} = readApkInfo(APK_PATH);
if (packageName) {
  console.log(`패키지  ${packageName}`);
  console.log(`버전    ${versionName} (versionCode ${versionCode})`);
}

const signer = readSigner(APK_PATH);
if (signer) {
  console.log(`서명    ${signer}`);

  if (signer.includes('Android Debug')) {
    console.log('');
    console.log('⚠️  debug 키로 서명됐습니다. 비밀번호가 공개된 키라 남에게 주면 안 됩니다.');
    console.log('   android/keystore.properties 를 만들고 다시 빌드하세요 (README 참고).');
  }
}
