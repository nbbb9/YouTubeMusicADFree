/**
 * WebView 에 주입되는 JavaScript 조각.
 * 구현체는 반드시 재주입되어도 안전해야 한다(멱등).
 */
export interface IScriptlet {
  getSource(): string;
}
