import {useCallback, useMemo, useState} from 'react';

/** 이 앱이 띄우는 시트들. 뒤로가기는 **가장 나중에 연 것**부터 닫는다. */
const SHEETS = ['account', 'queue', 'visibility', 'sleep'] as const;

export type SheetName = (typeof SHEETS)[number];

export interface Sheet {
  isOpen: boolean;
  open(): void;
  close(): void;
}

export interface SheetStack extends Record<SheetName, Sheet> {
  /**
   * 열려 있는 것 중 가장 위를 닫는다.
   *
   * @return 닫을 것이 있었으면 true. 뒤로가기를 우리가 처리했는지를 뜻한다.
   */
  closeTopmost(): boolean;
}

/**
 * 시트들의 열림 상태를 한 곳에서 관리한다.
 *
 * 화면마다 boolean 을 하나씩 들고 있으면, 뒤로가기 처리기가 그 전부를 알아야 하고
 * 시트를 하나 더할 때마다 처리기도 같이 고쳐야 한다 —— 빠뜨리면 뒤로가기가 시트를
 * 지나쳐 앱을 꺼 버린다.
 *
 * 여기서는 목록(SHEETS)이 곧 우선순위다. 시트를 더하려면 그 배열에만 넣으면 된다.
 */
export function useSheetStack(): SheetStack {
  const [openSheets, setOpenSheets] = useState<readonly SheetName[]>([]);

  const open = useCallback((name: SheetName) => {
    setOpenSheets(current => (current.includes(name) ? current : [...current, name]));
  }, []);

  const close = useCallback((name: SheetName) => {
    setOpenSheets(current => current.filter(item => item !== name));
  }, []);

  /*
   * 나중에 연 것이 위에 있다. 여는 순서를 그대로 기억해 두면 "무엇이 위인가"를
   * 따로 계산할 필요가 없다.
   *
   * 갱신 함수 안에서 결과를 꺼내지 않는다 —— 그 함수는 React 가 두 번 부를 수 있어
   * 부수효과를 두면 값이 어긋난다.
   */
  const closeTopmost = useCallback(() => {
    if (openSheets.length === 0) {
      return false;
    }
    setOpenSheets(current => current.slice(0, -1));
    return true;
  }, [openSheets]);

  return useMemo(() => {
    const stack = {closeTopmost} as SheetStack;
    for (const name of SHEETS) {
      stack[name] = {
        isOpen: openSheets.includes(name),
        open: () => open(name),
        close: () => close(name),
      };
    }
    return stack;
  }, [openSheets, open, close, closeTopmost]);
}
