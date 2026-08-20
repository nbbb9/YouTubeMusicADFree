/**
 * 잠자기 타이머.
 *
 * 남은 시간을 세고, 끝날 무렵 소리를 줄이고, 정확히 끝나는 순간 멈춘다.
 * 그 세 가지만 안다 —— 무엇을 재생하는지, 화면에 어떻게 보이는지, 설정이 어디에
 * 저장되는지는 모른다. 바깥과는 아래 두 개로만 이야기한다.
 *
 * 시계와 재생 조작을 모두 주입받으므로 실제 시간을 기다리지 않고 검증할 수 있다.
 */

/** 타이머가 재생을 조작할 때 쓰는 통로. 누가 구현하든 상관없다. */
export interface SleepTimerPort {
  /** 0~1. 페이드아웃에 쓴다. */
  setVolume(level: number): void;
  /** 시간이 다 됐다. 앱을 끄지 않고 재생만 멈춘다. */
  pause(): void;
}

export interface SleepTimerSnapshot {
  isRunning: boolean;
  /** 남은 밀리초. 멈춰 있으면 0. */
  remainingMs: number;
  /** 지금 소리를 줄이는 중인가. 화면에 알려 주기 위한 값. */
  isFading: boolean;
  /** 예약은 됐지만 아직 소리가 나지 않아 세기 전. */
  isWaitingForPlayback: boolean;
}

export type Clock = () => number;

/**
 * 소리를 줄이는 데 쓰는 시간. 요구된 1~2분 사이에서 잡았다.
 *
 * 타이머가 이보다 짧으면 절반을 쓴다 —— 5분짜리에 90초를 쓰면 시작하자마자
 * 줄어들기 시작해서 "잠깐 틀어 두기" 가 되지 않는다.
 */
const FADE_MS = 90_000;

/**
 * 서서히 줄이기를 쓸 수 있는 최소 길이(분).
 *
 * 1분짜리에 페이드를 걸면 시작하자마자 작아진다 —— "잠깐 틀어 두기" 가 되지 않는다.
 * 화면과 실제 동작이 어긋나지 않도록 이 규칙은 여기 한 곳에만 둔다.
 */
export const MIN_FADE_MINUTES = 2;

export function canFadeOut(durationMinutes: number): boolean {
  return durationMinutes >= MIN_FADE_MINUTES;
}

const IDLE: SleepTimerSnapshot = {
  isRunning: false,
  remainingMs: 0,
  isFading: false,
  isWaitingForPlayback: false,
};

export class SleepTimerService {
  /** 예약만 된 상태. 소리가 날 때까지 시계를 돌리지 않는다. */
  private armed: {durationMs: number; fadeOut: boolean} | null = null;
  private endsAt: number | null = null;
  private fadeMs = FADE_MS;
  /** 페이드아웃을 쓸지. 끄면 끝까지 원래 음량으로 간다. */
  private fadeEnabled = true;
  /** 같은 값을 반복해서 내려보내지 않기 위해 마지막으로 건 음량을 기억한다. */
  private lastVolume = 1;

  constructor(
    private readonly port: SleepTimerPort,
    private readonly onChange: (snapshot: SleepTimerSnapshot) => void,
    private readonly now: Clock = Date.now,
  ) {}

  /**
   * 예약한다. 아직 세지 않는다.
   *
   * 누른 순간부터 세면 페이지 로드와 프리롤 광고가 그 시간에 포함된다 ——
   * 2분을 걸고 1분 45초만 듣게 되는 이유가 그것이었다. 실제로 소리가 나기
   * 시작할 때 begin() 이 불리면 그때부터 센다.
   *
   * @param durationMs 0 이하이면 예약하지 않는다.
   */
  arm(durationMs: number, fadeOut: boolean): void {
    if (durationMs <= 0) {
      return;
    }
    this.armed = {durationMs, fadeOut};
    this.endsAt = null;
    this.applyVolume(1);
    this.onChange(this.snapshot());
  }

  /** 소리가 나기 시작했다. 예약해 둔 시간을 이제부터 센다. */
  begin(): void {
    const armed = this.armed;
    if (!armed || this.endsAt !== null) {
      return;
    }
    this.armed = null;
    this.start(armed.durationMs, armed.fadeOut);
  }

  /** @param durationMs 0 이하이면 시작하지 않는다. */
  private start(durationMs: number, fadeOut: boolean): void {
    if (durationMs <= 0) {
      return;
    }

    this.endsAt = this.now() + durationMs;
    /*
     * 짧은 타이머에는 걸지 않는다. 화면은 같은 규칙(canFadeOut)으로 토글을 잠그지만,
     * 실제로 지키는 곳은 여기다 —— 판단이 두 곳에 있으면 언젠가 어긋난다.
     */
    this.fadeEnabled = fadeOut && canFadeOut(durationMs / 60_000);
    this.fadeMs = Math.min(FADE_MS, durationMs / 2);

    this.applyVolume(1);
    this.onChange(this.snapshot());
  }

  /** 사용자가 껐다. 예약만 된 상태도 함께 지운다. 음량은 원래대로 돌려놓는다. */
  stop(): void {
    if (this.endsAt === null && this.armed === null) {
      return;
    }
    this.armed = null;
    this.endsAt = null;
    this.applyVolume(1);
    this.onChange(IDLE);
  }

  /**
   * 주기적으로 불린다. 얼마나 자주 불리든 결과는 같다 ——
   * 남은 시간은 시계로 계산하고, 흘러간 횟수를 세지 않는다.
   */
  tick(): void {
    if (this.endsAt === null) {
      return;
    }

    const remaining = this.endsAt - this.now();

    if (remaining <= 0) {
      /* 정확히 이 순간에 멈춘다. 앱은 그대로 둔다. */
      this.endsAt = null;
      this.port.pause();
      /* 다음에 직접 재생할 때 소리가 없으면 안 되므로 되돌린다. */
      this.applyVolume(1);
      this.onChange(IDLE);
      return;
    }

    if (this.fadeEnabled && remaining < this.fadeMs) {
      this.applyVolume(remaining / this.fadeMs);
    }

    this.onChange(this.snapshot());
  }

  private snapshot(): SleepTimerSnapshot {
    if (this.endsAt === null) {
      return this.armed
        ? {isRunning: false, remainingMs: 0, isFading: false, isWaitingForPlayback: true}
        : IDLE;
    }
    const remainingMs = Math.max(0, this.endsAt - this.now());
    return {
      isRunning: true,
      remainingMs,
      isFading: this.fadeEnabled && remainingMs < this.fadeMs,
      isWaitingForPlayback: false,
    };
  }

  private applyVolume(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    /* 1% 미만의 변화는 보내지 않는다. 매 틱 같은 값을 웹뷰로 흘릴 이유가 없다. */
    if (Math.abs(clamped - this.lastVolume) < 0.01 && clamped !== 0 && clamped !== 1) {
      return;
    }
    this.lastVolume = clamped;
    this.port.setVolume(clamped);
  }
}
