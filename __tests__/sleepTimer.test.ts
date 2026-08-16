import {
  MIN_FADE_MINUTES,
  SleepTimerService,
  canFadeOut,
} from '@/features/player/SleepTimerService';
import type {SleepTimerSnapshot} from '@/features/player/SleepTimerService';

const MINUTE = 60_000;

const setup = () => {
  let now = 0;
  const volumes: number[] = [];
  const pauses: number[] = [];
  const snapshots: SleepTimerSnapshot[] = [];

  const service = new SleepTimerService(
    {
      setVolume: level => volumes.push(level),
      pause: () => pauses.push(now),
    },
    snapshot => snapshots.push(snapshot),
    () => now,
  );

  return {
    service,
    volumes,
    pauses,
    snapshots,
    advance: (ms: number) => {
      now += ms;
    },
    at: () => now,
  };
};

describe('SleepTimerService', () => {
  it('시간이 다 되는 순간 멈춘다 — 그 전에는 멈추지 않는다', () => {
    const {service, pauses, advance} = setup();

    service.start(10 * MINUTE, false);

    advance(9 * MINUTE);
    service.tick();
    expect(pauses).toHaveLength(0);

    advance(MINUTE);
    service.tick();
    expect(pauses).toHaveLength(1);
  });

  it('페이드아웃을 끄면 음량을 건드리지 않는다', () => {
    const {service, volumes, advance} = setup();

    service.start(10 * MINUTE, false);
    volumes.length = 0; // 시작 시 1로 맞추는 것은 제외

    for (let minute = 0; minute < 10; minute++) {
      advance(MINUTE);
      service.tick();
    }

    /* 끝에서 되돌리는 1 하나만 있어야 한다. */
    expect(volumes).toEqual([1]);
  });

  it('페이드아웃을 켜면 마지막 구간에서 음량이 단조롭게 줄어든다', () => {
    const {service, volumes, advance} = setup();

    service.start(10 * MINUTE, true);
    volumes.length = 0;

    /* 페이드 구간(마지막 90초) 전에는 건드리지 않는다. */
    advance(8 * MINUTE);
    service.tick();
    expect(volumes).toEqual([]);

    advance(MINUTE + 45_000); // 남은 15초
    service.tick();
    const first = volumes[volumes.length - 1];
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);

    advance(10_000); // 남은 5초
    service.tick();
    const second = volumes[volumes.length - 1];
    expect(second).toBeLessThan(first);
  });

  it('끝나면 음량을 되돌린다 — 다음에 직접 틀었을 때 조용하면 안 된다', () => {
    const {service, volumes, advance} = setup();

    service.start(2 * MINUTE, true);
    advance(2 * MINUTE);
    service.tick();

    expect(volumes[volumes.length - 1]).toBe(1);
  });

  it(`${MIN_FADE_MINUTES}분 미만이면 켜 두어도 페이드를 걸지 않는다`, () => {
    const {service, volumes, advance} = setup();

    service.start(60_000, true); // 1분
    volumes.length = 0;

    /* 끝 직전까지 음량을 건드리지 않아야 한다. */
    advance(55_000);
    service.tick();
    expect(volumes).toEqual([]);

    advance(5_000);
    service.tick();
    /* 끝에서 되돌리는 1 하나뿐. */
    expect(volumes).toEqual([1]);
  });

  it('짧은 타이머는 페이드 구간을 절반으로 줄인다', () => {
    const {service, volumes, advance} = setup();

    /* 2분짜리. 90초를 그대로 쓰면 시작 30초 만에 줄어들기 시작한다. */
    service.start(120_000, true);
    volumes.length = 0;

    advance(40_000); // 남은 80초 — 절반(60초)보다 이르다
    service.tick();
    expect(volumes).toEqual([]);

    advance(40_000); // 남은 40초 — 페이드 구간
    service.tick();
    expect(volumes[volumes.length - 1]).toBeLessThan(1);
  });

  it('사용자가 끄면 그 자리에서 멈추고 음량을 되돌린다', () => {
    const {service, volumes, pauses, snapshots, advance} = setup();

    service.start(10 * MINUTE, true);
    advance(9 * MINUTE + 40_000);
    service.tick();
    volumes.length = 0;

    service.stop();

    expect(volumes).toEqual([1]);
    /* 사용자가 직접 껐으므로 재생을 멈추지는 않는다. */
    expect(pauses).toHaveLength(0);
    expect(snapshots[snapshots.length - 1].isRunning).toBe(false);
  });

  it('돌고 있지 않으면 tick 은 아무 일도 하지 않는다', () => {
    const {service, volumes, pauses} = setup();

    service.tick();
    service.tick();

    expect(volumes).toEqual([]);
    expect(pauses).toEqual([]);
  });

  it('0 이하의 시간으로는 시작하지 않는다', () => {
    const {service, snapshots} = setup();

    service.start(0, true);

    expect(snapshots).toEqual([]);
  });

  it('남은 시간은 tick 횟수가 아니라 시계로 센다', () => {
    const {service, snapshots, advance} = setup();

    service.start(10 * MINUTE, false);
    advance(3 * MINUTE);
    service.tick();

    expect(snapshots[snapshots.length - 1].remainingMs).toBe(7 * MINUTE);
  });
});

describe('canFadeOut', () => {
  it(`${MIN_FADE_MINUTES}분 미만이면 서서히 줄이기를 쓸 수 없다`, () => {
    expect(canFadeOut(1)).toBe(false);
  });

  it(`${MIN_FADE_MINUTES}분부터 쓸 수 있다`, () => {
    expect(canFadeOut(MIN_FADE_MINUTES)).toBe(true);
    expect(canFadeOut(30)).toBe(true);
  });
});

/* ── 저장소 ──────────────────────────────────────────────── */

import {NativeModules} from 'react-native';

import {
  DEFAULT_SLEEP_TIMER,
  readSleepTimerSettings,
  saveSleepTimerSettings,
} from '@/features/player/sleepTimerRepository';

const prefs = {
  sleepTimer: undefined as string | undefined,
  setSleepTimer(json: string) {
    prefs.sleepTimer = json;
  },
};

describe('sleepTimerRepository', () => {
  beforeEach(() => {
    prefs.sleepTimer = undefined;
    (NativeModules as Record<string, unknown>).AppPreferences = prefs;
  });

  it('저장한 설정을 그대로 읽어 온다', () => {
    saveSleepTimerSettings({playlistId: 'PLa', durationMinutes: 45, fadeOut: false});
    expect(readSleepTimerSettings()).toEqual({
      playlistId: 'PLa',
      durationMinutes: 45,
      fadeOut: false,
    });
  });

  it('저장된 적이 없으면 기본값', () => {
    expect(readSleepTimerSettings()).toEqual(DEFAULT_SLEEP_TIMER);
  });

  it('망가진 값이어도 기본값으로 넘어간다', () => {
    prefs.sleepTimer = '{망가진';
    expect(readSleepTimerSettings()).toEqual(DEFAULT_SLEEP_TIMER);
  });

  it('필드가 이상하면 그 필드만 기본값으로 되돌린다', () => {
    prefs.sleepTimer = JSON.stringify({playlistId: 7, durationMinutes: -5, fadeOut: 'yes'});
    expect(readSleepTimerSettings()).toEqual({
      playlistId: '',
      durationMinutes: DEFAULT_SLEEP_TIMER.durationMinutes,
      fadeOut: DEFAULT_SLEEP_TIMER.fadeOut,
    });
  });
});
