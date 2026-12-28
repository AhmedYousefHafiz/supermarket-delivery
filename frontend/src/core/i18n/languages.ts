export type Language = 'en' | 'ar';
export type Direction = 'ltr' | 'rtl';

export const LANGUAGES: Record<Language, { label: string; dir: Direction }> = {
  en: { label: 'English', dir: 'ltr' },
  ar: { label: 'العربية', dir: 'rtl' },
};

export interface Localized {
  en: string;
  ar: string;
}

export const pick = (value: Localized, language: Language): string => value[language];
