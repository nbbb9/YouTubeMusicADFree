import {en, ja, ko, translate} from '@/i18n';
import type {MessageKey} from '@/i18n';

const KEYS = Object.keys(ko) as MessageKey[];

describe('사전', () => {
  it('세 말이 똑같은 열쇠를 갖는다', () => {
    expect(Object.keys(en).sort()).toEqual(KEYS.slice().sort());
    expect(Object.keys(ja).sort()).toEqual(KEYS.slice().sort());
  });

  it('빈 문구가 없다', () => {
    for (const key of KEYS) {
      expect(ko[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect(ja[key].trim()).not.toBe('');
    }
  });

  /*
   * 번역하면서 {title} 을 {name} 으로 바꿔 적기 쉽다. 그러면 화면에 값이 안 채워진
   * 채로 중괄호가 그대로 나오는데, 앱을 그 화면까지 켜 보기 전에는 모른다.
   */
  it('말마다 채울 자리가 같다', () => {
    /* 세로줄로 갈린 두 형에 같은 자리가 두 번 나오므로 중복은 지운다. */
    const slots = (template: string) =>
      [...new Set(template.match(/\{(\w+)\}/g) ?? [])].sort().join(',');

    for (const key of KEYS) {
      expect(`${key}: ${slots(en[key])}`).toBe(`${key}: ${slots(ko[key])}`);
      expect(`${key}: ${slots(ja[key])}`).toBe(`${key}: ${slots(ko[key])}`);
    }
  });
});

describe('translate', () => {
  it('자리에 값을 채운다', () => {
    expect(translate(ko, 'playlist.trackCount', {count: 12})).toBe('12곡');
    expect(translate(ko, 'visibility.summary', {total: 9, hidden: 2})).toBe(
      '전체 9개 · 숨김 2개',
    );
  });

  it('영어는 수에 따라 형을 고른다', () => {
    expect(translate(en, 'playlist.trackCount', {count: 1})).toBe('1 song');
    expect(translate(en, 'playlist.trackCount', {count: 2})).toBe('2 songs');
  });

  it('세로줄이 없는 말은 형이 하나뿐이다', () => {
    expect(translate(ja, 'playlist.trackCount', {count: 1})).toBe('1 曲');
  });

  it('못 채운 자리는 그대로 남겨 눈에 띄게 한다', () => {
    expect(translate(ko, 'playlist.trackCount', {})).toBe('{count}곡');
  });
});
