import {
  PlaybackStartupProfiler,
  formatStartupProfile,
} from '@/core/youtube/playbackTelemetry';
import type {StartupProfile} from '@/core/youtube/playbackTelemetry';
import {AdStrategyPolicy} from '@/core/youtube/adPolicy';
import {EMPTY_TRACK} from '@/config';
import type {TrackState} from '@/types';

const track = (over: Partial<TrackState>): TrackState => ({...EMPTY_TRACK, ...over});

describe('PlaybackStartupProfiler', () => {
  /** 시간을 손으로 돌린다. 실제 시계에 기대면 테스트가 흔들린다. */
  const fakeClock = () => {
    let now = 1000;
    return {now: () => now, advance: (ms: number) => (now += ms)};
  };

  it('준비 구간과 버퍼 구간을 나눠 잰다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.start('abc', '');
    clock.advance(2000);
    profiler.observe(track({videoId: 'abc', duration: 200})); // 미디어가 붙었다
    clock.advance(5000);
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true})); // 소리가 났다

    expect(reports).toEqual([
      {label: 'abc', toMediaMs: 2000, toSoundMs: 7000, reloaded: false},
    ]);
  });

  it('광고가 지나가는 동안은 시작으로 세지 않는다', () => {
    /*
     * 프리롤 광고가 흐르는 동안에도 미디어는 재생 중이다(음소거되어 있을 뿐).
     * 그걸 시작으로 세면 "2초 만에 재생됐다"고 보고하면서 사용자는 60초를
     * 조용히 기다리게 된다.
     */
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.start('abc', '');
    clock.advance(2000);
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true, isLoading: true}));
    expect(reports).toHaveLength(0);

    clock.advance(58000);
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true, isLoading: false}));

    expect(reports[0].toSoundMs).toBe(60000);
  });

  it('소리가 나기 전까지는 보고하지 않는다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.start('abc', '');
    profiler.observe(track({videoId: 'abc', duration: 200}));
    profiler.observe(track({videoId: 'abc', duration: 200, isLoading: true}));

    expect(reports).toHaveLength(0);
  });

  it('한 번의 선택에 한 번만 보고한다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.start('abc', '');
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true}));
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true}));

    expect(reports).toHaveLength(1);
  });

  it('이전 곡이 아직 재생 중이면 그 소리를 새 곡으로 세지 않는다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    /* 'old' 를 듣는 중에 'abc' 를 골랐다. */
    profiler.start('abc', 'old');
    profiler.observe(track({videoId: 'old', duration: 300, isPlaying: true}));
    expect(reports).toHaveLength(0);

    clock.advance(5000);
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true}));
    expect(reports[0].toSoundMs).toBe(5000);
  });

  it('중간에 문서가 다시 로드됐으면 표시한다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.start('abc', '');
    profiler.noteReload();
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true}));

    expect(reports[0].reloaded).toBe(true);
  });

  it('고르지 않았는데 온 재로드 통지는 무시한다', () => {
    const clock = fakeClock();
    const reports: StartupProfile[] = [];
    const profiler = new PlaybackStartupProfiler(p => reports.push(p), clock.now);

    profiler.noteReload();
    profiler.start('abc', '');
    profiler.observe(track({videoId: 'abc', duration: 200, isPlaying: true}));

    expect(reports[0].reloaded).toBe(false);
  });
});

describe('formatStartupProfile', () => {
  it('총·준비·버퍼를 한 줄로 보여 준다', () => {
    expect(
      formatStartupProfile({label: 'abc', toMediaMs: 2000, toSoundMs: 7000, reloaded: true}),
    ).toBe('시작 프로파일 총=7000ms (준비=2000ms + 버퍼=5000ms) 문서재로드 abc');
  });
});

describe('AdStrategyPolicy', () => {
  it('첫 곡에는 편성을 막고, 소리가 나면 푼다', () => {
    const policy = new AdStrategyPolicy('empty', 'off');
    expect(policy.current()).toBe('empty');

    /* 아직 광고가 지나가는 중 */
    expect(policy.observe(track({isPlaying: true, isLoading: true}))).toBe(false);
    expect(policy.current()).toBe('empty');

    expect(policy.observe(track({isPlaying: true, isLoading: false}))).toBe(true);
    expect(policy.current()).toBe('off');
  });

  it('한 번 풀면 다시 막지 않는다', () => {
    const policy = new AdStrategyPolicy('empty', 'off');
    policy.observe(track({isPlaying: true, isLoading: false}));

    expect(policy.observe(track({isPlaying: false, isLoading: true}))).toBe(false);
    expect(policy.current()).toBe('off');
  });

  it('재생 전에는 바뀌지 않는다', () => {
    const policy = new AdStrategyPolicy('empty', 'off');
    expect(policy.observe(track({isPlaying: false}))).toBe(false);
    expect(policy.current()).toBe('empty');
  });
});
