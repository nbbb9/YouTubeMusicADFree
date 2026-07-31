/** tokens.js 의 타입 선언. 값의 단일 출처는 tokens.js 다. */

/** 두 테마가 똑같이 갖는 색 이름들. */
export interface ColorPalette {
  brand: string;
  success: string;
  canvas: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  content: string;
  contentMuted: string;
  contentSubtle: string;
  contentFaint: string;
  accent: string;
  onAccent: string;
}

export declare const dark: ColorPalette;
export declare const light: ColorPalette;

export declare const radius: {
  sm: number;
  md: number;
  lg: number;
  xl: number;
  full: number;
};

export declare const spacing: {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
};

export declare const colorNames: Array<keyof ColorPalette>;
export declare function toRgbChannels(hex: string): string;
