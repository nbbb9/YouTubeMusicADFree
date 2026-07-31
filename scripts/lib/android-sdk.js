/**
 * APK 관련 스크립트가 함께 쓰는 도구.
 *
 * Android SDK 의 build-tools 는 버전별 폴더에 깔리고 PATH 에도 없어서,
 * 매번 최신 버전을 찾아 절대경로로 실행해야 한다.
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PROJECT_ROOT = path.join(__dirname, '..', '..');

/** gradle 이 릴리스 APK 를 떨어뜨리는 자리. */
const APK_PATH = path.join(
  PROJECT_ROOT,
  'android/app/build/outputs/apk/release/app-release.apk',
);

/** build-tools 는 버전별로 깔리므로 가장 최신 것을 고른다. */
function findBuildTool(name) {
  const sdkRoot =
    process.env.ANDROID_HOME ||
    process.env.ANDROID_SDK_ROOT ||
    path.join(os.homedir(), 'Library/Android/sdk');

  const buildToolsDir = path.join(sdkRoot, 'build-tools');
  if (!fs.existsSync(buildToolsDir)) {
    return null;
  }

  const versions = fs.readdirSync(buildToolsDir).sort();
  for (let i = versions.length - 1; i >= 0; i--) {
    const candidate = path.join(buildToolsDir, versions[i], name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/** 실패해도 스크립트를 죽이지 않는다. 정보 출력이 목적이라 없으면 없는 대로 넘어간다. */
function run(tool, args) {
  try {
    return execFileSync(tool, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
  } catch {
    return '';
  }
}

/** APK 에서 패키지명·버전을 읽는다. 못 읽으면 빈 값. */
function readApkInfo(apkPath) {
  const aapt = findBuildTool('aapt2');
  if (!aapt) {
    return {};
  }

  const badging = run(aapt, ['dump', 'badging', apkPath]);
  const packageLine = badging.split('\n').find(line => line.startsWith('package:'));
  if (!packageLine) {
    return {};
  }

  const pick = key => (packageLine.match(new RegExp(`${key}='([^']*)'`)) || [])[1] || '';
  return {
    packageName: pick('name'),
    versionName: pick('versionName'),
    versionCode: pick('versionCode'),
  };
}

/** 어떤 키로 서명됐는지. debug 키면 남에게 주면 안 된다. */
function readSigner(apkPath) {
  const apksigner = findBuildTool('apksigner');
  if (!apksigner) {
    return '';
  }

  const certs = run(apksigner, ['verify', '--print-certs', apkPath]);
  const dnLine = certs.split('\n').find(line => line.includes('certificate DN'));
  return dnLine ? dnLine.split('certificate DN:')[1].trim() : '';
}

function requireApk() {
  if (!fs.existsSync(APK_PATH)) {
    console.error('APK 가 없습니다. 먼저 `npm run apk` 를 실행하세요.');
    process.exit(1);
  }
}

module.exports = {APK_PATH, PROJECT_ROOT, findBuildTool, run, readApkInfo, readSigner, requireApk};
