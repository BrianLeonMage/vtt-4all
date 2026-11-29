import { useTranslation } from 'react-i18next';
import type { Localized } from '@vtt4all/shared';

/** Devuelve una función que elige el texto de un dato del SRD según el idioma activo. */
export function useLoc(): (text: Localized) => string {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === 'es' ? 'es' : 'en';
  return (text) => text[lang];
}
