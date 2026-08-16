import type {TrackState} from '@/types';

/**
 * 재생 시작이 어느 구간에서 늦어지는지 재는 것만 담당한다.
 *
 * 웹뷰 안에 두면 잴 수가 없다. 곡을 고를 때마다 문서가 다시 로드되면서 페이지의
 * 상태가 통째로 사라지기 때문이다 —— 정작 오래 걸리는 경우일수록 측정값이 먼저
 * 죽는다. 그래서 그 사이에도 살아 있는 앱 쪽에 둔다.
 *
 * 아무것도 바꾸지 않고 관찰만 한다. 재생 로직도 화면도 이 파일을 몰라도 된다.
 */

/** 곡을 고른 뒤 거치는 관문. 순서대로 도달한다. */
export interface StartupProfile {
  /** 무엇을 재려 했는지(곡 제목 등). 로그를 읽을 때의 단서다. */
  label: string;
  /** 선택 -> 미디어가 붙어 길이를 알게 되기까지(ms). 페이지·플레이어 준비 구간. */
  toMediaMs: number | null;
  /**
   * 선택 -> 듣고 싶은 소리가 실제로 나기까지(ms).
   *
   * "미디어가 재생 중"만으로는 부족하다. 프리롤 광고가 흐르는 동안에도 미디어는
   * 재생 중이고(우리가 음소거해 두었을 뿐) 그걸 시작으로 세면 체감과 어긋난다.
   * 웹뷰가 광고·버퍼링을 포함해 계산해 주는 isLoading 이 걷힐 때를 기준으로 삼는다.
   */
  toSoundMs: number | null;
  /** 이 사이에 브릿지가 다시 떴는가(= 문서를 다시 받았는가). */
  reloaded: boolean;
}

export type StartupReporter = (profile: StartupProfile) => void;

/** 테스트에서 시간을 고정할 수 있도록 시계를 주입받는다. */
export type Clock = () => number;

/**
 * 한 번의 "곡 고르기"를 관문 단위로 좇는다.
 *
 * start() 로 열고, 들어오는 트랙 상태를 observe() 에 계속 넘기면 된다.
 * 소리가 나는 순간 한 번 보고하고 스스로 닫힌다.
 */
export class PlaybackStartupProfiler {
  private expected = '';
  private from = '';
  private startedAt: number | null = null;
  private mediaAt: number | null = null;
  private reloaded = false;

  constructor(
    private readonly report: StartupReporter,
    private readonly now: Clock = Date.now,
  ) {}

  /**
   * 사용자가 곡을 골랐다.
   *
   * @param expectedVideoId 노린 곡. 재생목록을 통째로 걸었다면 빈 문자열.
   * @param fromVideoId     고른 시점에 재생 중이던 곡.
   *
   * fromVideoId 가 필요한 이유: 듣던 곡이 계속 흘러나오는 상태에서 다른 곡을
   * 고르면, 그 소리를 "새 곡이 시작됐다"로 오인해 0ms 가 찍힌다.
   */
  start(expectedVideoId: string, fromVideoId: string): void {
    this.expected = expectedVideoId;
    this.from = fromVideoId;
    this.startedAt = this.now();
    this.mediaAt = null;
    this.reloaded = false;
  }

  /** 노린 곡이 실제로 걸렸는가. isPreparing 과 같은 규칙을 쓴다. */
  private arrived(videoId: string): boolean {
    return this.expected ? videoId === this.expected : !!videoId && videoId !== this.from;
  }

  /** 브릿지가 새로 떴다 = 문서를 다시 받았다. */
  noteReload(): void {
    if (this.startedAt !== null) {
      this.reloaded = true;
    }
  }

  /**
   * 트랙 상태가 갱신될 때마다 부른다.
   *
   * 길이를 알게 된 시점을 "미디어가 붙었다"로 본다. 그 전은 페이지와 플레이어를
   * 준비하는 구간이고, 그 뒤는 실제로 데이터를 받아 소리를 내는 구간이다.
   * 둘 중 어디가 긴지가 곧 원인을 가른다.
   */
  observe(track: TrackState): void {
    if (this.startedAt === null) {
      return;
    }

    /* 노린 곡이 걸리기 전의 상태는 아직 이전 곡의 것이다. */
    if (!this.arrived(track.videoId)) {
      return;
    }

    if (this.mediaAt === null && track.duration > 0) {
      this.mediaAt = this.now();
    }

    /*
     * 광고가 지나가는 중이거나 버퍼링 중이면 아직이다.
     * isLoading 은 웹뷰가 그 둘을 포함해 계산해 준다.
     */
    if (!track.isPlaying || track.isLoading) {
      return;
    }

    const elapsed = this.now() - this.startedAt;
    const toMedia = this.mediaAt === null ? null : this.mediaAt - this.startedAt;

    this.startedAt = null;
    this.report({
      label: this.expected || `(재생목록) ${track.videoId}`,
      toMediaMs: toMedia,
      toSoundMs: elapsed,
      reloaded: this.reloaded,
    });
  }
}

/** 사람이 읽을 한 줄로. */
export function formatStartupProfile(profile: StartupProfile): string {
  const media = profile.toMediaMs === null ? '?' : String(profile.toMediaMs);
  const sound = profile.toSoundMs === null ? '?' : String(profile.toSoundMs);
  const after =
    profile.toMediaMs === null || profile.toSoundMs === null
      ? '?'
      : String(profile.toSoundMs - profile.toMediaMs);

  return (
    `시작 프로파일 총=${sound}ms (준비=${media}ms + 버퍼=${after}ms)` +
    `${profile.reloaded ? ' 문서재로드' : ''} ${profile.label}`
  );
}
