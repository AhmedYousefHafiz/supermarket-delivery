import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useUiStore } from '../stores/uiStore';
import { LANGUAGES } from './languages';
import type { Language } from './languages';
import core from './locales/translations.json';

type Node = { [key: string]: Node } | string;
type Bilingual = { [key: string]: Bilingual } | { en: string; ar: string };

/**
 * Each feature owns `<module>/i18n/translations.json`, where every leaf is `{ "en": "...", "ar": "..." }`
 * (top-level keys must be unique across files). They are merged with the core file and split per
 * language here, so `t('key.path')` calls do not depend on file layout.
 */
const isLeaf = (node: Bilingual): node is { en: string; ar: string } =>
  typeof (node as { en?: unknown }).en === 'string' &&
  typeof (node as { ar?: unknown }).ar === 'string';

const pick = (node: Bilingual, lang: Language): Node =>
  isLeaf(node)
    ? node[lang]
    : Object.fromEntries(
        Object.entries(node).map(([key, child]) => [key, pick(child as Bilingual, lang)]),
      );

const files = import.meta.glob<Bilingual>(
  ['../../modules/*/i18n/translations.json', '../../shared/i18n/translations.json'],
  { eager: true, import: 'default' },
);
const merged = Object.values(files).reduce<Bilingual>((acc, file) => ({ ...acc, ...file }), {
  ...(core as Bilingual),
});
const en = pick(merged, 'en') as Record<string, unknown>;
const ar = pick(merged, 'ar') as Record<string, unknown>;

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
