import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useUiStore } from '../stores/uiStore';
import { LANGUAGES } from './languages';
import type { Language } from './languages';
import ar from './locales/ar.json';
import en from './locales/en.json';

/** Keeps <html lang> and <html dir> in sync so Tailwind logical utilities flip for RTL. */
function applyDocumentLanguage(language: Language): void {
  document.documentElement.lang = language;
  document.documentElement.dir = LANGUAGES[language].dir;
}

const initial = useUiStore.getState().language;

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});
applyDocumentLanguage(initial);

// The store is the single source of truth for the language.
useUiStore.subscribe((state) => {
  if (state.language !== i18n.language) void i18n.changeLanguage(state.language);
  applyDocumentLanguage(state.language);
});

export default i18n;
