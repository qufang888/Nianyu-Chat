// Guide content registry: picks the content module for the active app language.
//
// zh is bundled synchronously as the instant fallback (matches the i18n
// dictionary fallback chain zh → en → key); every other language is lazy-loaded
// so the guide text never bloats the main bundle. A missing/failed dynamic
// import falls back to zh instead of breaking the dialog.

import type { Lang } from '../i18n/translations';
import type { GuideContent } from './guideTypes';
import { guideContent as zhGuideContent } from './guideContent.zh';

type GuideContentModule = { guideContent: GuideContent };

const LOADERS: Partial<Record<Lang, () => Promise<GuideContentModule>>> = {
  // Populated per language as guideContent.<lang>.ts files land:
  // en: () => import('./guideContent.en'),
  // ja: () => import('./guideContent.ja'),
  // ko: () => import('./guideContent.ko'),
  // 'zh-Hant': () => import('./guideContent.zh-Hant'),
  // de: () => import('./guideContent.de'),
  // es: () => import('./guideContent.es'),
  // fr: () => import('./guideContent.fr'),
  // pt: () => import('./guideContent.pt'),
  // ru: () => import('./guideContent.ru'),
};

/** Load the guide content for the given language (zh resolves synchronously). */
export async function loadGuideContent(lang: Lang): Promise<GuideContent> {
  if (lang === 'zh') return zhGuideContent;
  const loader = LOADERS[lang];
  if (!loader) return zhGuideContent;
  try {
    const mod = await loader();
    return mod?.guideContent ?? zhGuideContent;
  } catch {
    return zhGuideContent;
  }
}

export { zhGuideContent };
