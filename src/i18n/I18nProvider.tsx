import React, {createContext, useCallback, useContext, useMemo, useState} from 'react';

import {en, ja, ko} from './messages';
import type {MessageKey, Messages} from './messages';
import {readLanguage, resolveLanguage, saveLanguage} from './languageStorage';
import type {Language, ResolvedLanguage} from './languageStorage';
import {translate} from './translate';
import type {MessageParams} from './translate';

const DICTIONARIES: Record<ResolvedLanguage, Messages> = {ko, en, ja};

export interface I18nContextValue {
  /** 사용자가 고른 값. 'system' 일 수 있다. */
  language: Language;
  /** 지금 화면에 쓰이는 말. */
  resolved: ResolvedLanguage;
  setLanguage(language: Language): void;
  t(key: MessageKey, params?: MessageParams): string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * 앱 전체에 말을 공급한다.
 *
 * 사전을 고르는 일만 한다. 어떤 문구인지는 messages 가, 값을 채우는 규칙은
 * translate 가 안다. 화면은 t() 만 부른다.
 */
export const I18nProvider = ({children}: {children: React.ReactNode}) => {
  const [language, setLanguageState] = useState<Language>(readLanguage);
  const resolved = resolveLanguage(language);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    saveLanguage(next);
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const messages = DICTIONARIES[resolved];
    return {
      language,
      resolved,
      setLanguage,
      t: (key, params) => translate(messages, key, params),
    };
  }, [language, resolved, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

/**
 * 문구 접근점.
 *
 * 화면 조각은 이 훅만 알면 된다 —— 어느 말인지, 어디에 저장되는지는 모른다.
 */
export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) {
    throw new Error('useI18n 은 I18nProvider 안에서만 쓸 수 있습니다.');
  }
  return value;
}

/** 문구만 필요할 때. */
export const useTranslate = (): I18nContextValue['t'] => useI18n().t;
