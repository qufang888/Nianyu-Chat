/**
 * v3.0.27 生视频参数控件（主窗生视频弹窗 / 主窗图生视频 / 小窗图生视频共用）。
 * 纯受控组件：只负责收集用户意图，合法性由主进程 videoGenOptions.ts 唯一真源校验。
 */
import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { VideoGenerateOptions } from '../types';

/** 受控表单值（size 用字符串便于用户输入；duration 仅三档）。 */
export interface VideoOptionsValue {
  name: string;
  size: string;
  duration: 5 | 10 | 15;
}

/** 默认参数：名称空（自动生成）、1280x720、5 秒。 */
export const DEFAULT_VIDEO_OPTIONS: VideoOptionsValue = {
  name: '',
  size: '1280x720',
  duration: 5,
};

/** 仅保留已填写字段，交给 ipc 的可选 opts。 */
export function toVideoGenerateOptions(value: VideoOptionsValue): VideoGenerateOptions {
  const opts: VideoGenerateOptions = {};
  if (value.name && value.name.trim()) opts.name = value.name;
  if (value.size && value.size.trim()) opts.size = value.size;
  opts.duration = value.duration;
  return opts;
}

interface VideoOptionsFieldsProps {
  value: VideoOptionsValue;
  onChange: (next: VideoOptionsValue) => void;
  /** 小窗紧凑排布（同一组控件，仅 CSS class 不同）。 */
  compact?: boolean;
}

const VideoOptionsFields: React.FC<VideoOptionsFieldsProps> = ({ value, onChange, compact = false }) => {
  const { t } = useI18n();
  const cls = compact ? 'video-opt-row video-opt-row--compact' : 'video-opt-row';

  return (
    <div className="video-options-fields">
      <div className={cls}>
        <label className="video-opt-label" htmlFor={compact ? undefined : 'video-opt-name'}>
          {t('video.name')}
        </label>
        <input
          id={compact ? undefined : 'video-opt-name'}
          className="video-opt-input"
          type="text"
          maxLength={80}
          value={value.name}
          placeholder={t('video.namePlaceholder')}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </div>
      <div className={cls}>
        <label className="video-opt-label" htmlFor={compact ? undefined : 'video-opt-size'}>
          {t('video.size')}
        </label>
        <input
          id={compact ? undefined : 'video-opt-size'}
          className="video-opt-input video-opt-input--size"
          type="text"
          value={value.size}
          placeholder="1280x720"
          onChange={(e) => onChange({ ...value, size: e.target.value })}
        />
        <span className="video-opt-hint">{t('video.sizeHint')}</span>
      </div>
      <div className={cls}>
        <span className="video-opt-label">{t('video.duration')}</span>
        <div className="video-opt-segments" role="group" aria-label={t('video.duration')}>
          {([5, 10, 15] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              className={`video-opt-seg${value.duration === sec ? ' is-active' : ''}`}
              aria-pressed={value.duration === sec}
              onClick={() => onChange({ ...value, duration: sec })}
            >
              {sec} {t('video.sec')}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default VideoOptionsFields;
