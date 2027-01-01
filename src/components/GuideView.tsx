// Nianyu - built-in user guide dialog (fully i18n-ized).
//
// All display content (titles, bodies, search keywords, dialog chrome) comes
// from the language data modules under src/guide/. The active language follows
// the app language from useI18n(); zh is bundled synchronously as fallback,
// every other language is lazy-loaded by src/guide/index.ts.
//
// Sync convention: src/guide/guideContent.zh.ts mirrors the root user-manual
// markdown in the repo root (that doc is the authoritative source); see
// guideContent.zh.ts's header for the full bilingual rule.
//
// Search reuses the global fuzzySearch source of truth (rankCandidates +
// highlightParts) and runs against the CURRENT language's sections.
//
// v3.0.60 修复同步：软件内手册（guideContent.zh.ts / guideContent.en.ts 的「桌面悬浮球」
// 与「v3.0.29 fixes & polish」章节）已同步说明气泡独立窗、3s/7s/10s 线性定时缩回、
// mouseleave 线性缩回、通知卡片独立气泡、主题首帧同步；对应软件外 使用说明.md /
// 版本更新记录.md / 硬编码清单.md 均已按实际改动同步。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import ErrorDiagnosisGuide from './ErrorDiagnosisGuide';
import { flashElement } from '../utils/flash';
import { MAX_SUGGESTIONS, highlightParts, rankCandidates } from '../utils/fuzzySearch';
import SuggestMore from './SuggestMore';
import { useRetract } from '../hooks/useRetract';
import { useI18n } from '../i18n/I18nContext';
import { loadGuideContent, zhGuideContent } from '../guide';
import type { GuideBlock, GuideContent, GuideListItem, GuideSectionData } from '../guide/guideTypes';

/** Parse inline markup: **bold** -> <b>, `code` -> <code>. */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts
    .filter((part) => part !== '')
    .map((part, i) => {
      if (part.length >= 5 && part.startsWith('**') && part.endsWith('**')) {
        return <b key={`${keyPrefix}${i}`}>{part.slice(2, -2)}</b>;
      }
      if (part.length >= 3 && part.startsWith('`') && part.endsWith('`')) {
        return <code key={`${keyPrefix}${i}`}>{part.slice(1, -1)}</code>;
      }
      return <React.Fragment key={`${keyPrefix}${i}`}>{part}</React.Fragment>;
    });
}

/** Render one list item (string, or text + one-level nested sub list). */
function renderListItem(item: GuideListItem, keyPrefix: string): React.ReactNode {
  if (typeof item === 'string') {
    return <>{renderInline(item, keyPrefix)}</>;
  }
  return (
    <>
      {renderInline(item.text, keyPrefix)}
      <ul>
        {item.sub.map((s, k) => (
          <li key={`${keyPrefix}-${k}`}>{renderInline(s, `${keyPrefix}-${k}`)}</li>
        ))}
      </ul>
    </>
  );
}

/** Map a guide block to JSX. diagnosisLang feeds the embedded ErrorDiagnosisGuide. */
function renderBlock(blk: GuideBlock, index: number, diagnosisLang: 'zh' | 'en'): React.ReactNode {
  const kp = `b${index}-`;
  switch (blk.type) {
    case 'p':
      return <p key={index}>{renderInline(blk.text, kp)}</p>;
    case 'h':
      return (
        <p key={index} style={{ marginTop: 10, fontWeight: 600 }}>
          {renderInline(blk.text, kp)}
        </p>
      );
    case 'ul':
      return (
        <ul key={index}>
          {blk.items.map((it, j) => (
            <li key={j}>{renderListItem(it, `${kp}u${j}-`)}</li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol key={index}>
          {blk.items.map((it, j) => (
            <li key={j}>{renderListItem(it, `${kp}o${j}-`)}</li>
          ))}
        </ol>
      );
    case 'diagnosis':
      return <ErrorDiagnosisGuide key={index} lang={diagnosisLang} />;
    default:
      return null;
  }
}

export function GuideView({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang } = useI18n();
  // zh is the synchronous fallback; switch languages by lazy-loading the
  // matching content module (see src/guide/index.ts).
  const [content, setContent] = useState<GuideContent>(zhGuideContent);
  const [q, setQ] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [suggestExpanded, setSuggestExpanded] = useState(false);

  useEffect(() => {
    let alive = true;
    loadGuideContent(lang).then((c) => {
      if (alive && c) setContent(c);
    });
    return () => {
      alive = false;
    };
  }, [lang]);

  // DIAGNOSIS_CATALOG data is zh/en only for now; other languages fall back
  // to English (same fallback convention as provider display names, T05).
  const diagnosisLang: 'zh' | 'en' = lang === 'zh' || lang === 'zh-Hant' ? 'zh' : 'en';

  const allResults = useMemo<GuideSectionData[]>(() => {
    // Search runs on the CURRENT language's sections via the single global
    // rankCandidates source of truth; empty query returns [] (no popup).
    if (!q.trim()) return [];
    return rankCandidates(q, content.sections, (s) => ({ label: s.title, keywords: s.kw }))
      .map((r) => r.item);
  }, [q, content]);
  // Default 5 suggestions, show-expander beyond that (<=5 renders exact count).
  const results = suggestExpanded ? allResults : allResults.slice(0, MAX_SUGGESTIONS);

  // v3.0.66：搜索候选面板关闭先播 linear 缩回再卸载（与设置页搜索候选同一契约，
  // 不再「瞬间消失」）。缩回期间沿用最后一次的候选列表与查询词渲染。
  const suggestUi = useRetract(showSuggest && allResults.length > 0 ? true : null);
  const lastRowsRef = useRef<{ list: GuideSectionData[]; query: string } | null>(null);
  if (results.length > 0) lastRowsRef.current = { list: results, query: q };
  const rowsForRender = suggestUi.shown
    ? (results.length > 0 ? results : lastRowsRef.current?.list || [])
    : [];
  const queryForRender = suggestUi.shown ? (q.trim() ? q : lastRowsRef.current?.query || '') : '';

  const goTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flashElement(el);
    }
    setShowSuggest(false);
    setQ('');
  };

  if (!open) return null;

  return (
    <div className="modal-mask" onClick={onClose}>
      <div
        className="modal modal-guide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-guide-title">{content.metaTitle}</div>
          <button type="button" className="btn-ghost" style={{ padding: '4px 12px' }} onClick={onClose}>
            {content.closeLabel}
          </button>
        </div>

        {/* In-guide search (same rules as the settings search box) */}
        <div style={{ padding: '12px 18px 0', position: 'relative' }}>
          <input
            type="text"
            className="settings-search-input"
            placeholder={content.searchPlaceholder}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSuggestExpanded(false);
              setShowSuggest(true);
            }}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => window.setTimeout(() => setShowSuggest(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) goTo(results[0].id);
              else if (e.key === 'Escape') setShowSuggest(false);
            }}
          />
          {suggestUi.shown && rowsForRender.length > 0 && (
            <div className={`settings-suggest${suggestUi.leaving ? ' leaving' : ''}`} style={{ position: 'absolute', top: 'calc(100% - 6px)', maxHeight: suggestExpanded ? '70vh' : undefined, overflowY: 'auto' }}>
              {rowsForRender.map((r) => (
                <div
                  key={r.id}
                  className="settings-suggest-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    goTo(r.id);
                  }}
                >
                  {highlightParts(r.title, queryForRender).map((p, k) =>
                    p.hit ? (
                      <mark key={k} className="search-hl">{p.text}</mark>
                    ) : (
                      <React.Fragment key={k}>{p.text}</React.Fragment>
                    )
                  )}
                </div>
              ))}
              <SuggestMore
                total={allResults.length}
                visible={MAX_SUGGESTIONS}
                expanded={suggestExpanded}
                onToggle={() => setSuggestExpanded((v) => !v)}
              />
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 22px 28px' }}>
          {content.sections.map((s) => (
            <section key={s.id} id={s.id} className="guide-section" style={{ marginBottom: 22, scrollMarginTop: 12 }}>
              <h3 style={{ fontSize: 15, margin: '0 0 8px', color: 'var(--color-primary-ink, #3a8fd0)' }}>{s.title}</h3>
              <div style={{ fontSize: 13.5, lineHeight: 1.7, color: 'var(--color-text, #1a1d24)' }}>
                {s.body.map((blk, i) => renderBlock(blk, i, diagnosisLang))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
