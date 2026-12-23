import React, { useCallback, useMemo } from 'react';
import { useI18n } from '../i18n/I18nContext';

/** 内置模型参数预设定义（T05）。仅包含 Temperature / Top-P / Top-K 三项。 */
export interface ModelPreset {
  id: string;
  nameKey: string; // i18n 键
  temperature: number;
  topP: number;
  topK: number;
}

/** 五种内置预设 */
export const MODEL_PRESETS: ModelPreset[] = [
  { id: 'natural', nameKey: 'model.preset.natural', temperature: 0.75, topP: 0.90, topK: 40 },
  { id: 'immersion', nameKey: 'model.preset.immersion', temperature: 0.90, topP: 0.95, topK: 50 },
  { id: 'gentle', nameKey: 'model.preset.gentle', temperature: 0.75, topP: 0.90, topK: 40 },
  { id: 'creative', nameKey: 'model.preset.creative', temperature: 1.00, topP: 0.95, topK: 60 },
  { id: 'rigorous', nameKey: 'model.preset.rigorous', temperature: 0.50, topP: 0.85, topK: 30 },
];

/** 预设选择器的当前状态 */
export type ModelPresetStatus = 'natural' | 'immersion' | 'gentle' | 'creative' | 'rigorous' | 'custom';

/** 根据当前参数值推断所属预设；不匹配任何预设则返回 'custom' */
export function inferPresetStatus(
  temperature: number | undefined,
  topP: number | undefined,
  topK: number | undefined
): ModelPresetStatus {
  if (temperature === undefined || topP === undefined || topK === undefined) return 'custom';
  for (const preset of MODEL_PRESETS) {
    if (
      preset.temperature === temperature &&
      preset.topP === topP &&
      preset.topK === topK
    ) {
      return preset.id as ModelPresetStatus;
    }
  }
  return 'custom';
}

/** ModelPresetSelector 的属性 */
export interface ModelPresetSelectorProps {
  /** 当前预设状态（父组件维护） */
  status: ModelPresetStatus;
  /** 当前 Temperature（可选，未设置时由回退逻辑处理） */
  temperature: number | undefined;
  /** 当前 Top-P（可选） */
  topP: number | undefined;
  /** 当前 Top-K（可选） */
  topK: number | undefined;
  /** 用户选择某个预设时回调，携带该预设的三个参数值 */
  onPresetSelect: (preset: ModelPreset) => void;
  /** 用户手动改动任一参数时回调，状态应改为 'custom' */
  onCustomChange: () => void;
}

/**
 * 模型参数预设选择器（T05 基础框架）。
 *
 * 渲染五种内置预设按钮与「自定义」状态提示。
 * - 点击预设按钮 → 通过 onPresetSelect 回调把 Temperature/Top-P/Top-K 写回父组件
 * - 父组件若在外部手动改动任一参数 → 通过 onCustomChange 通知，状态置为 'custom'
 * - 所有可见文本均通过 i18n 读取，不硬编码
 */
export const ModelPresetSelector: React.FC<ModelPresetSelectorProps> = (props) => {
  const { status, temperature, topP, topK, onPresetSelect } = props;
  const { onCustomChange } = props;
  // onCustomChange 是父组件在检测到手动参数改动时调用的回调，由本组件接收并透传，
  // 本组件自身不主动调用（框架组件，T05 会在集成时赋予具体行为）。
  void onCustomChange;
  const { t } = useI18n();

  const handlePresetClick = useCallback(
    (preset: ModelPreset) => {
      onPresetSelect(preset);
    },
    [onPresetSelect]
  );

  // 当前选中的预设（用于高亮）
  const activePreset = useMemo(() => {
    return MODEL_PRESETS.find((p) => p.id === status);
  }, [status]);

  // 参数摘要文本（供「自定义」状态提示使用）
  const paramsSummary = useMemo(() => {
    const tVal = temperature !== undefined ? temperature.toFixed(2) : '—';
    const pVal = topP !== undefined ? topP.toFixed(2) : '—';
    const kVal = topK !== undefined ? topK.toString() : '—';
    return `T=${tVal} P=${pVal} K=${kVal}`;
  }, [temperature, topP, topK]);

  const isCustom = status === 'custom';

  return (
    <div className="model-preset-selector" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="model-preset-title" style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
        {t('model.preset.title')}
      </div>
      <div className="model-preset-list" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {MODEL_PRESETS.map((preset) => {
          const selected = activePreset?.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className="model-preset-btn"
              style={{
                flex: '0 0 auto',
                padding: '6px 12px',
                fontSize: 12,
                border: selected ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                background: selected ? 'var(--color-primary)' : 'var(--color-bg-secondary)',
                color: selected ? '#ffffff' : 'var(--color-text)',
                borderRadius: 6,
                // T04 修复：自定义状态下预设按钮必须仍可点击，否则用户永远无法从 custom 回切预设
                cursor: selected ? 'default' : 'pointer',
              }}
              onClick={() => handlePresetClick(preset)}
              title={t(preset.nameKey)}
            >
              {t(preset.nameKey)}
            </button>
          );
        })}
      </div>
      {isCustom && (
        <div className="model-preset-hint" style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 4 }}>
          {t('model.preset.customHint')} ({paramsSummary})
        </div>
      )}
      {!isCustom && activePreset && (
        <div className="model-preset-applied" style={{ fontSize: 11, color: 'var(--color-success)', marginTop: 4 }}>
          {t('model.preset.applied', { name: t(activePreset.nameKey) })}
        </div>
      )}
    </div>
  );
};
