/**
 * 4 단계 버전(major.minor.patch.build)의 단일 출처와 규칙.
 *
 * 값은 저장소 루트의 version.json 하나에만 있다. gradle 도(build.gradle),
 * 스크립트도 여기를 본다. 두 군데에 적어 두면 반드시 한쪽만 올리게 된다.
 *
 * package.json 의 version 은 일부러 두지 않았다. npm 의 version 필드는
 * 3 단계 semver 만 허용해서 1.2.0.0 을 담을 수 없고, 억지로 1.2.0 을 적어 두면
 * "어느 쪽이 진짜 버전인가"가 매번 헷갈린다. 이 저장소는 private 라 없어도 된다.
 */
const fs = require('fs');
const path = require('path');

const VERSION_FILE = path.resolve(__dirname, '..', '..', 'version.json');

/** 올릴 수 있는 자리. 앞쪽일수록 큰 변화다. */
const LEVELS = ['major', 'minor', 'patch', 'build'];

/**
 * major 를 뺀 나머지 자리의 한계.
 *
 * versionCode 를 자리수로 눌러 담기 때문에(아래 toVersionCode) 100 이 되면
 * 윗자리를 침범한다. 침범하면 버전이 뒤로 가는 것처럼 보여 설치가 막힌다.
 */
const MAX_MINOR_PART = 99;

/** 안드로이드 versionCode 상한(플레이 스토어 기준). major 자리를 여기에 맞춘다. */
const MAX_MAJOR = 2100;

function parseVersion(text) {
  const parts = String(text).trim().split('.');

  if (parts.length !== LEVELS.length) {
    throw new Error(`버전은 ${LEVELS.length} 단계여야 합니다(예: 1.2.0.0): ${text}`);
  }

  return parts.map((part, index) => {
    if (!/^\d+$/.test(part)) {
      throw new Error(`버전의 ${LEVELS[index]} 자리는 숫자여야 합니다: ${text}`);
    }
    return Number(part);
  });
}

/** 규칙을 어긴 버전은 빌드 전에 여기서 걸러 낸다. */
function assertValid(numbers) {
  const [major, ...rest] = numbers;

  if (major > MAX_MAJOR) {
    throw new Error(`major 는 ${MAX_MAJOR} 를 넘을 수 없습니다(versionCode 상한).`);
  }
  rest.forEach((value, index) => {
    if (value > MAX_MINOR_PART) {
      throw new Error(
        `${LEVELS[index + 1]} 는 ${MAX_MINOR_PART} 를 넘을 수 없습니다(versionCode 자리 겹침). ` +
          '윗자리를 올리세요.',
      );
    }
  });
}

/**
 * 안드로이드가 "어느 쪽이 새 버전인가"를 판단하는 정수.
 *
 * 사람이 따로 관리하면 반드시 올리는 걸 잊는다 —— 그러면 받는 사람 폰이
 * 설치를 거부한다. 네 자리를 그대로 눌러 담아 자동으로 만든다.
 *
 *   1.2.0.0 -> 1020000 · 1.2.0.1 -> 1020001 · 2.0.0.0 -> 2000000
 */
function toVersionCode([major, minor, patch, build]) {
  return major * 1000000 + minor * 10000 + patch * 100 + build;
}

function readVersion() {
  const raw = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8'));
  const numbers = parseVersion(raw.version);
  assertValid(numbers);

  return {numbers, name: numbers.join('.'), code: toVersionCode(numbers)};
}

function writeVersion(numbers) {
  assertValid(numbers);
  fs.writeFileSync(VERSION_FILE, `${JSON.stringify({version: numbers.join('.')}, null, 2)}\n`);
}

/** 고른 자리를 1 올리고, 그보다 아랫자리는 전부 0 으로 되돌린다. */
function bump(numbers, level) {
  const index = LEVELS.indexOf(level);
  if (index === -1) {
    throw new Error(`올릴 자리는 ${LEVELS.join(' / ')} 중 하나여야 합니다: ${level}`);
  }

  return numbers.map((value, i) => {
    if (i < index) {
      return value;
    }
    return i === index ? value + 1 : 0;
  });
}

module.exports = {LEVELS, VERSION_FILE, bump, parseVersion, readVersion, toVersionCode, writeVersion};
