/**
 * 앱 버전을 읽고 올린다.
 *
 *   npm run version              현재 버전 보기
 *   npm run version:build        1.2.0.0 -> 1.2.0.1
 *   npm run version:patch        1.2.0.5 -> 1.2.1.0
 *   npm run version:minor        1.2.1.0 -> 1.3.0.0
 *   npm run version:major        1.3.0.0 -> 2.0.0.0
 *   npm run version:set 1.5.0.0  원하는 값으로 바로
 *
 * 뒤에 --git 을 붙이면 커밋과 태그(v1.2.0.1)까지 만든다.
 *
 *   npm run version:patch -- --git
 *
 * 값은 version.json 에만 쓴다. 빌드할 때 gradle 이 그 파일을 읽으므로
 * versionName·versionCode·APK 파일명이 전부 따라온다.
 */
const {execFileSync} = require('child_process');

const {LEVELS, bump, parseVersion, readVersion, toVersionCode, writeVersion} = require('./lib/version');

const args = process.argv.slice(2);
const useGit = args.includes('--git');
const [command, value] = args.filter(arg => arg !== '--git');

function show(label, numbers) {
  console.log(`${label}  ${numbers.join('.')}  (versionCode ${toVersionCode(numbers)})`);
}

function commit(name) {
  /*
   * version.json 만 담는다. 작업 중인 다른 변경까지 같이 커밋해 버리면
   * "버전만 올리려 했는데 절반쯤 만든 기능이 딸려 들어가는" 사고가 난다.
   */
  execFileSync('git', ['add', 'version.json'], {stdio: 'inherit'});
  execFileSync('git', ['commit', '-m', `chore: v${name}`], {stdio: 'inherit'});
  execFileSync('git', ['tag', `v${name}`], {stdio: 'inherit'});
  console.log(`\n커밋과 태그 v${name} 를 만들었습니다.`);
}

function main() {
  const current = readVersion();

  if (!command) {
    show('현재', current.numbers);
    console.log(`\n올리기: ${LEVELS.map(level => `npm run version:${level}`).join('  ')}`);
    return;
  }

  const next =
    command === 'set'
      ? parseVersion(requireValue(value))
      : bump(current.numbers, command);

  writeVersion(next);

  show('이전', current.numbers);
  show('현재', next);

  if (useGit) {
    commit(next.join('.'));
  }
}

function requireValue(given) {
  if (!given) {
    throw new Error('설정할 버전을 함께 적어 주세요. 예: npm run version:set 1.5.0.0');
  }
  return given;
}

try {
  main();
} catch (error) {
  console.error(`\n✗ ${error.message}\n`);
  process.exit(1);
}
