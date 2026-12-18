import type { MiniAppTranslationLoader } from '@deskelio/mini-app-sdk'
import en from './i18n/en.json'

const english = { ...en };
export type EnglishTranslations = typeof english;

const locales = import.meta.glob<Record<string, unknown>>(['./i18n/*.json', '!./i18n/en.json'], { import: 'default' });

export const loadTranslations: MiniAppTranslationLoader = async (language) => {
    return language === 'en' ? english : locales['./i18n/' + language + '.json']?.();
};
