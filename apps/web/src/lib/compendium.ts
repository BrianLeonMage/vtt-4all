import { useTranslation } from 'react-i18next';

/** Idioma del compendio según el idioma de la interfaz. Lo no traducido llega en inglés. */
export function useCompendiumLang(): 'es' | 'en' {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === 'es' ? 'es' : 'en';
}

/** Etiquetas de valores del compendio (tamaños, rarezas, categorías); si no hay traducción, el valor tal cual. */
export function useCompendiumLabels() {
  const { t } = useTranslation();
  const label = (group: string, value: string | null | undefined) =>
    value ? t(`compendium.${group}.${value}`, { defaultValue: value.replace(/-/g, ' ') }) : '';
  return {
    size: (value: string) => label('sizes', value),
    rarity: (value: string | null) => label('rarities', value),
    category: (value: string) => label('categories', value),
  };
}
