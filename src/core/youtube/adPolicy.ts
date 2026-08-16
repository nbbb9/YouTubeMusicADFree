import type {AdManifestStrategy} from './scriptlets';
import type {TrackState} from '@/types';

/**
 * 광고 편성을 언제 막고 언제 풀지 정하는 규칙.
 *
 * 두 방식 모두 대가가 있다. 실기기에서 같은 5곡을 광고 시간까지 세어 재면:
 *
 *   off    첫 곡 27.5초 (프리롤 광고), 이후 2.7~3.1초  — 첫 곡만 나쁘다
 *   empty  첫 곡  7.7초, 이후 7.1 / 7.1 / 14.1 / 2.1초 — 매 곡이 대가를 치른다
 *
 * 유튜브는 세션의 첫 재생에만 프리롤을 붙인다. 그래서 첫 곡에는 편성을 막고
 * (empty), 소리가 실제로 나기 시작하면 풀어 준다(off). 각 방식의 나쁜 쪽만
 * 피하는 셈이다.
 *
 * 이 클래스는 "지금 어느 방식인가"만 안다. 주입도 재생도 화면도 모른다.
 */
export class AdStrategyPolicy {
  private settled = false;

  constructor(
    /** 첫 곡에 쓸 방식. 편성을 막아 프리롤을 없앤다. */
    private readonly firstPlay: AdManifestStrategy = 'empty',
    /** 첫 곡이 들리기 시작한 뒤에 쓸 방식. 편성을 건드리지 않아 빠르다. */
    private readonly steady: AdManifestStrategy = 'off',
  ) {}

  current(): AdManifestStrategy {
    return this.settled ? this.steady : this.firstPlay;
  }

  /**
   * 트랙 상태가 갱신될 때마다 부른다.
   *
   * "광고가 아닌 진짜 소리가 났다"를 한 번 확인하면 그때부터 풀어 준다.
   * isLoading 은 광고와 버퍼링을 포함해 웹뷰가 계산해 준 값이다.
   *
   * @return 방식이 바뀌었으면 true.
   */
  observe(track: TrackState): boolean {
    if (this.settled) {
      return false;
    }
    if (!track.isPlaying || track.isLoading) {
      return false;
    }

    this.settled = true;
    return true;
  }
}
