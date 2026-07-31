import {asBoolean, asNumber, asString, formatDuration, isRecord, progressRatio} from '@/utils';

describe('formatDuration', () => {
  it('1시간 미만은 m:ss', () => {
    expect(formatDuration(0.4)).toBe('0:00');
    expect(formatDuration(9)).toBe('0:09');
    expect(formatDuration(95)).toBe('1:35');
    expect(formatDuration(3599)).toBe('59:59');
  });

  // 3시간짜리 재생목록 영상이 실제로 있다(실기기에서 202:14 로 표시되던 케이스).
  it('1시간 이상은 h:mm:ss', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(12134)).toBe('3:22:14');
  });

  it('유효하지 않은 값은 0:00', () => {
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(NaN)).toBe('0:00');
    expect(formatDuration(Infinity)).toBe('0:00');
  });
});

describe('progressRatio', () => {
  it('0~1 로 정규화한다', () => {
    expect(progressRatio(50, 200)).toBe(0.25);
    expect(progressRatio(0, 200)).toBe(0);
  });

  it('길이를 모르거나 범위를 벗어나면 안전한 값', () => {
    expect(progressRatio(10, 0)).toBe(0);
    expect(progressRatio(300, 200)).toBe(1);
    expect(progressRatio(NaN, 200)).toBe(0);
  });
});

describe('guards', () => {
  it('isRecord 는 객체만 통과시킨다', () => {
    expect(isRecord({a: 1})).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord([1])).toBe(true);
    expect(isRecord('x')).toBe(false);
  });

  it('asString / asNumber / asBoolean 은 타입이 다르면 기본값', () => {
    expect(asString('a')).toBe('a');
    expect(asString(1)).toBe('');
    expect(asNumber(3)).toBe(3);
    expect(asNumber(NaN)).toBe(0);
    expect(asNumber('3')).toBe(0);
    expect(asBoolean(true)).toBe(true);
    expect(asBoolean('true')).toBe(false);
  });
});
