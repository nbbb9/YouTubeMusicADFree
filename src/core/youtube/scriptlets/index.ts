import {AD_BLOCK_FIRST_PLAY_STRATEGY} from '@/config';

import {AdBlockScriptlet} from './AdBlockScriptlet';
import {BridgeScriptlet} from './BridgeScriptlet';
import type {IScriptlet} from './IScriptlet';

export type {IScriptlet};
export {AdBlockScriptlet, BridgeScriptlet};
export type {AdManifestStrategy} from './AdBlockScriptlet';

/**
 * 주입 페이로드를 조립한다.
 *
 * 전부 document-start 에 주입한다. 광고 차단 후킹(JSON.parse / Response.json)은
 * 페이지 스크립트보다 먼저 걸려야 의미가 있고, 브릿지의 fetch 도청도 마찬가지다.
 * DOM 이 필요한 로직은 스크립트 내부에서 readyState 를 보고 스스로 지연 실행한다.
 *
 * onLoad 페이로드는 안전망이다. 두 스크립트 모두 전역 플래그로 멱등성을 보장하므로
 * 중복 실행되어도 후킹이 이중으로 걸리지 않는다.
 */
export class ScriptletRegistry {
  private readonly scriptlets: readonly IScriptlet[];

  constructor(
    scriptlets: readonly IScriptlet[] = [
      new AdBlockScriptlet({manifestStrategy: AD_BLOCK_FIRST_PLAY_STRATEGY}),
      new BridgeScriptlet(),
    ],
  ) {
    this.scriptlets = scriptlets;
  }

  /** injectedJavaScriptBeforeContentLoaded 용 */
  getDocumentStartSource(): string {
    return this.scriptlets.map(s => s.getSource()).join('\n') + '\ntrue;';
  }

  /** injectedJavaScript 용 (document-start 주입이 실패했을 때의 안전망) */
  getOnLoadSource(): string {
    return this.getDocumentStartSource();
  }
}
