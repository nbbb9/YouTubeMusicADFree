/**
 * 앱 아이콘 생성기.
 *
 *   npm run icon
 *
 * 디자인 상수 하나에서 아래를 전부 만들어 낸다.
 *   1. assets/icon.svg, assets/icon-round.svg   (디자인 원본)
 *   2. 밀도별 mipmap 폴더의 ic_launcher(_round).png  (구형 안드로이드용 래스터)
 *   3. drawable 의 ic_launcher_background/foreground.xml  (적응형 아이콘, 벡터)
 *   4. mipmap-anydpi-v26 의 ic_launcher(_round).xml
 *
 * 벡터 드로어블은 stroke-dasharray 를 지원하지 않는다. 그래서 점선 링은
 * 짧은 호를 여러 개 그려서 흉내낸다 —— 그 좌표 계산이 이 스크립트의 핵심이다.
 *
 * PNG 래스터화는 macOS 의 qlmanage + sips 를 쓴다. 다른 OS 에서는 3·4번(벡터)만
 * 만들어지는데, 적응형 아이콘이 API 26+ 를 덮으므로 실사용에는 문제가 없다.
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PROJECT_ROOT = path.join(__dirname, '..');
const ASSETS_DIR = path.join(PROJECT_ROOT, 'assets');
const RES_DIR = path.join(PROJECT_ROOT, 'android/app/src/main/res');

/* ── 디자인 상수 ───────────────────────────────────────────── */

const SIZE = 512;
const CENTER = SIZE / 2;

const COLORS = {
  bgFrom: '#0D0D11',
  bgTo: '#1A1A24',
  redFrom: '#FF1E4B',
  redTo: '#CC0000',
  glow: '#FF0033',
  vinylFill: '#141419',
  vinylStroke: '#262630',
  grooveStroke: '#2E2E3B',
};

const GLOW_RADIUS = 160;
const RING_RADIUS = 140;
const RING_DASH = 10;
const RING_GAP = 16;
const VINYL_RADIUS = 105;
const GROOVE_RADIUS = 70;

/** 재생 삼각형. 원본 디자인 좌표 그대로다. */
const PLAY_PATH =
  'M225 185C225 176.906 234.103 172.126 241.103 176.677L331.103 237.802C337.036 ' +
  '241.832 337.036 250.668 331.103 254.698L241.103 315.823C234.103 320.374 225 ' +
  '315.594 225 307.5V185Z';

/**
 * 적응형 아이콘은 108dp 중 가운데 66dp 만 안전 영역이다.
 * 원본 비율 그대로 두면 마스크 안에서 꽉 차 보이므로 줄여 준다.
 */
const ADAPTIVE_SCALE = 0.67;

/* ── 점선 링을 호 조각으로 ──────────────────────────────────── */

/**
 * 반지름 r 위에 dash/gap 패턴을 호로 흩뿌린다.
 *
 * 원둘레를 패턴 길이로 나누어 개수를 정하고, 딱 떨어지도록 간격을 다시 계산한다.
 * 그래야 한 바퀴 돌았을 때 이음매가 생기지 않는다.
 */
function dashedRingPath(radius, dashLength, gapLength) {
  const circumference = 2 * Math.PI * radius;
  const count = Math.round(circumference / (dashLength + gapLength));
  const stepAngle = (2 * Math.PI) / count;
  const dashAngle = dashLength / radius;

  const pointAt = angle => [
    (CENTER + radius * Math.cos(angle)).toFixed(2),
    (CENTER + radius * Math.sin(angle)).toFixed(2),
  ];

  const segments = [];
  for (let i = 0; i < count; i++) {
    const start = i * stepAngle;
    const [x1, y1] = pointAt(start);
    const [x2, y2] = pointAt(start + dashAngle);
    // sweep-flag 1 = 시계 방향. 짧은 호라 large-arc-flag 는 항상 0.
    segments.push(`M${x1},${y1} A${radius},${radius} 0 0 1 ${x2},${y2}`);
  }
  return segments.join(' ');
}

/* ── 1. SVG ────────────────────────────────────────────────── */

function buildSvg({round}) {
  const cornerRadius = round ? CENTER : 115;

  return `<svg width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="${SIZE}" height="${SIZE}" rx="${cornerRadius}" fill="url(#bg-gradient)"/>

  <circle cx="${CENTER}" cy="${CENTER}" r="${GLOW_RADIUS}" fill="url(#glow-gradient)" opacity="0.3"/>

  <circle cx="${CENTER}" cy="${CENTER}" r="${RING_RADIUS}" stroke="url(#red-gradient)" stroke-width="6" stroke-dasharray="${RING_DASH} ${RING_GAP}" stroke-linecap="round" opacity="0.7"/>

  <circle cx="${CENTER}" cy="${CENTER}" r="${VINYL_RADIUS}" fill="${COLORS.vinylFill}" stroke="${COLORS.vinylStroke}" stroke-width="4"/>
  <circle cx="${CENTER}" cy="${CENTER}" r="${GROOVE_RADIUS}" stroke="${COLORS.grooveStroke}" stroke-width="2" stroke-dasharray="6 6"/>

  <path d="${PLAY_PATH}" fill="url(#red-gradient)"/>

  <defs>
    <linearGradient id="bg-gradient" x1="0" y1="0" x2="${SIZE}" y2="${SIZE}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${COLORS.bgFrom}"/>
      <stop offset="1" stop-color="${COLORS.bgTo}"/>
    </linearGradient>
    <linearGradient id="red-gradient" x1="180" y1="180" x2="340" y2="340" gradientUnits="userSpaceOnUse">
      <stop stop-color="${COLORS.redFrom}"/>
      <stop offset="1" stop-color="${COLORS.redTo}"/>
    </linearGradient>
    <radialGradient id="glow-gradient" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${CENTER} ${CENTER}) rotate(90) scale(${GLOW_RADIUS})">
      <stop stop-color="${COLORS.glow}"/>
      <stop offset="1" stop-color="${COLORS.glow}" stop-opacity="0"/>
    </radialGradient>
  </defs>
</svg>
`;
}

/* ── 3. 벡터 드로어블 ──────────────────────────────────────── */

/** #RRGGBB -> #AARRGGBB (벡터 드로어블은 알파를 색에 넣어야 그라데이션 투명이 된다) */
const withAlpha = (hex, alphaHex) => `#${alphaHex}${hex.slice(1)}`;

function buildBackgroundDrawable() {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- 자동 생성 파일 — scripts/generate-icon.js 를 고치고 npm run icon 을 실행할 것 -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="${SIZE}"
    android:viewportHeight="${SIZE}">

  <path android:pathData="M0,0h${SIZE}v${SIZE}h-${SIZE}z">
    <aapt:attr name="android:fillColor">
      <gradient
          android:type="linear"
          android:startX="0" android:startY="0"
          android:endX="${SIZE}" android:endY="${SIZE}">
        <item android:offset="0" android:color="${COLORS.bgFrom}"/>
        <item android:offset="1" android:color="${COLORS.bgTo}"/>
      </gradient>
    </aapt:attr>
  </path>
</vector>
`;
}

function buildForegroundDrawable() {
  const ringPath = dashedRingPath(RING_RADIUS, RING_DASH, RING_GAP);
  const groovePath = dashedRingPath(GROOVE_RADIUS, 6, 6);

  /** 원 하나를 pathData 로. 위·아래 반원 두 개를 이어 붙인다. */
  const circlePath = r =>
    `M${CENTER},${CENTER - r} A${r},${r} 0 1 1 ${CENTER},${CENTER + r} ` +
    `A${r},${r} 0 1 1 ${CENTER},${CENTER - r} Z`;

  return `<?xml version="1.0" encoding="utf-8"?>
<!-- 자동 생성 파일 — scripts/generate-icon.js 를 고치고 npm run icon 을 실행할 것 -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="${SIZE}"
    android:viewportHeight="${SIZE}">

  <!-- 적응형 아이콘 마스크 안에 들어가도록 가운데 기준으로 축소한다 -->
  <group
      android:pivotX="${CENTER}" android:pivotY="${CENTER}"
      android:scaleX="${ADAPTIVE_SCALE}" android:scaleY="${ADAPTIVE_SCALE}">

    <!-- 붉은 글로우 -->
    <path android:pathData="${circlePath(GLOW_RADIUS)}" android:fillAlpha="0.3">
      <aapt:attr name="android:fillColor">
        <gradient
            android:type="radial"
            android:centerX="${CENTER}" android:centerY="${CENTER}"
            android:gradientRadius="${GLOW_RADIUS}">
          <item android:offset="0" android:color="${COLORS.glow}"/>
          <item android:offset="1" android:color="${withAlpha(COLORS.glow, '00')}"/>
        </gradient>
      </aapt:attr>
    </path>

    <!-- 사운드 웨이브 링 (dasharray 미지원이라 호 조각으로 그린다) -->
    <path
        android:pathData="${ringPath}"
        android:strokeWidth="6"
        android:strokeAlpha="0.7"
        android:strokeLineCap="round">
      <aapt:attr name="android:strokeColor">
        <gradient
            android:type="linear"
            android:startX="180" android:startY="180"
            android:endX="340" android:endY="340">
          <item android:offset="0" android:color="${COLORS.redFrom}"/>
          <item android:offset="1" android:color="${COLORS.redTo}"/>
        </gradient>
      </aapt:attr>
    </path>

    <!-- 바이닐 판 -->
    <path
        android:pathData="${circlePath(VINYL_RADIUS)}"
        android:fillColor="${COLORS.vinylFill}"
        android:strokeColor="${COLORS.vinylStroke}"
        android:strokeWidth="4"/>

    <!-- 안쪽 홈 -->
    <path
        android:pathData="${groovePath}"
        android:strokeColor="${COLORS.grooveStroke}"
        android:strokeWidth="2"/>

    <!-- 재생 심볼 -->
    <path android:pathData="${PLAY_PATH}">
      <aapt:attr name="android:fillColor">
        <gradient
            android:type="linear"
            android:startX="180" android:startY="180"
            android:endX="340" android:endY="340">
          <item android:offset="0" android:color="${COLORS.redFrom}"/>
          <item android:offset="1" android:color="${COLORS.redTo}"/>
        </gradient>
      </aapt:attr>
    </path>
  </group>
</vector>
`;
}

const ADAPTIVE_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- 자동 생성 파일 — scripts/generate-icon.js -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@drawable/ic_launcher_background"/>
  <foreground android:drawable="@drawable/ic_launcher_foreground"/>
  <monochrome android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
`;

/* ── 2. PNG 래스터화 (macOS 전용) ──────────────────────────── */

const DENSITIES = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
};

function rasterize(svgPath, outputName) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'icon-'));

  try {
    // qlmanage 는 <파일명>.png 로 떨어뜨린다.
    execFileSync('qlmanage', ['-t', '-s', String(SIZE), '-o', tempDir, svgPath], {
      stdio: 'ignore',
    });

    const rendered = path.join(tempDir, `${path.basename(svgPath)}.png`);
    if (!fs.existsSync(rendered)) {
      return false;
    }

    // 512 에서 각 밀도로 줄인다. 키우는 것보다 줄이는 쪽이 깨끗하다.
    for (const [dir, size] of Object.entries(DENSITIES)) {
      const targetDir = path.join(RES_DIR, dir);
      fs.mkdirSync(targetDir, {recursive: true});

      execFileSync(
        'sips',
        ['-z', String(size), String(size), rendered, '--out', path.join(targetDir, outputName)],
        {stdio: 'ignore'},
      );
    }
    return true;
  } catch {
    return false;
  } finally {
    fs.rmSync(tempDir, {recursive: true, force: true});
  }
}

/* ── 실행 ──────────────────────────────────────────────────── */

fs.mkdirSync(ASSETS_DIR, {recursive: true});

const squircleSvg = path.join(ASSETS_DIR, 'icon.svg');
const roundSvg = path.join(ASSETS_DIR, 'icon-round.svg');
fs.writeFileSync(squircleSvg, buildSvg({round: false}));
fs.writeFileSync(roundSvg, buildSvg({round: true}));
console.log('SVG      assets/icon.svg, assets/icon-round.svg');

const drawableDir = path.join(RES_DIR, 'drawable');
fs.mkdirSync(drawableDir, {recursive: true});
fs.writeFileSync(path.join(drawableDir, 'ic_launcher_background.xml'), buildBackgroundDrawable());
fs.writeFileSync(path.join(drawableDir, 'ic_launcher_foreground.xml'), buildForegroundDrawable());

const anydpiDir = path.join(RES_DIR, 'mipmap-anydpi-v26');
fs.mkdirSync(anydpiDir, {recursive: true});
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), ADAPTIVE_ICON_XML);
fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), ADAPTIVE_ICON_XML);
console.log('적응형   drawable/ic_launcher_{background,foreground}.xml + mipmap-anydpi-v26/');

const squircleOk = rasterize(squircleSvg, 'ic_launcher.png');
const roundOk = rasterize(roundSvg, 'ic_launcher_round.png');

if (squircleOk && roundOk) {
  console.log(`PNG      ${Object.keys(DENSITIES).length}개 밀도 x 2종 생성`);
} else {
  console.log('PNG      건너뜀 (qlmanage/sips 없음 — macOS 전용). 적응형 아이콘은 정상 생성됨');
}
