import React from 'react';
import { useI18n } from '../i18n/I18nContext';

/**
 * 统一「展开详情 / 收起」入口（v3.0.31）。
 *
 * 用户铁律：默认只渲染 ≤5 条真实候选（零空白占位）；候选 >5 时给「展开详情」按钮，
 * 点击后展示全部候选（容器可滚动），排序/高亮/跳转/键盘导航保持原规则。
 * 本组件只负责按钮本身，不参与排序与渲染行数。
 */
interface Props {
  /** 候选总数（排序后，未截断）。 */
  total: number;
  /** 默认可见行数，固定 5。 */
  visible?: number;
  expanded: boolean;
  onToggle: () => void;
}

export const SuggestMore: React.FC<Props> = ({ total, visible = 5, expanded, onToggle }) => {
  const { t } = useI18n();
  if (total <= visible) return null;
  return (
    <button
      type="button"
      className="search-suggest-more"
      // 保持输入框焦点，避免 blur 抢先关闭面板（与 SearchSuggest 行项同口径）
      onMouseDown={(e) => e.preventDefault()}
      onClick={onToggle}
      aria-expanded={expanded}
    >
      {expanded
        ? t('settings.searchCollapseAll')
        : t('settings.searchExpandAll', { count: total - visible })}
    </button>
  );
};

export default SuggestMore;
