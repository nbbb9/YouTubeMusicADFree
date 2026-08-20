import type {MessageKey, Messages} from './messages';

/** {이름} 자리에 넣을 값들. */
export type MessageParams = Record<string, string | number>;

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * 세로줄이 있으면 단수/복수 중 하나를 고른다.
 *
 * 한국어·일본어처럼 수에 따라 형이 바뀌지 않는 말은 세로줄을 아예 쓰지 않으므로
 * 이 함수를 그냥 통과한다. 영어만 "1 song / 2 songs" 를 위해 두 형을 적는다.
 */
const pickForm = (template: string, params?: MessageParams): string => {
  const forms = template.split('|');
  if (forms.length < 2) {
    return template;
  }
  return Number(params?.count) === 1 ? forms[0] : forms[1];
};

/**
 * 사전에서 한 줄을 꺼내 값들을 채운다.
 *
 * 어느 말인지, 그 말을 누가 골랐는지는 모른다 —— 사전과 열쇠만 안다.
 * 덕분에 화면 없이도 그대로 시험할 수 있다.
 */
export function translate(
  messages: Messages,
  key: MessageKey,
  params?: MessageParams,
): string {
  const template = pickForm(messages[key], params);
  if (!params) {
    return template;
  }
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const value = params[name];
    /* 못 채운 자리는 그대로 남긴다. 조용히 빈칸이 되면 원인을 찾기 어렵다. */
    return value === undefined ? whole : String(value);
  });
}
