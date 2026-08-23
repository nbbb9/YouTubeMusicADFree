/**
 * 사전 배럴.
 *
 * 말마다 파일을 나눈 이유: 한 파일에 세 언어가 섞여 있으면 같은 열쇠의 번역들이
 * 수백 줄 떨어져 있어 대조가 안 된다. 열쇠의 출처는 여전히 ko 하나다.
 */
export {ko} from './ko';
export type {MessageKey, Messages} from './ko';
export {en} from './en';
export {ja} from './ja';
