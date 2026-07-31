/**
 * 초 단위를 `m:ss` 또는 `h:mm:ss` 로 표시한다.
 *
 * 3시간짜리 재생목록 영상도 있으므로 1시간을 넘으면 시간 자리를 붙인다.
 * 음수·NaN·Infinity 는 전부 '0:00'.
 */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }

  const seconds = Math.floor(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;

  const pad = (value: number) => (value < 10 ? `0${value}` : String(value));

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

/** 0~1 사이의 진행률. duration 이 0 이면 0. */
export function progressRatio(position: number, duration: number): number {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) {
    return 0;
  }
  return Math.min(Math.max(position / duration, 0), 1);
}
