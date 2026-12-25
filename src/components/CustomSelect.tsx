import React from 'react';
import SelectMenu, { SelectOption } from './SelectMenu';

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string | React.ReactNode; disabled?: boolean }[];
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  placeholder?: string;
}

/**
 * CustomSelect - 设置页专用自定义选择组件
 *
 * 基于 SelectMenu.tsx 的轻量封装，替代原生 <select>。
 * 原生 <select> 的弹层是 OS 级控件，CSS `cursor:none` 无法穿透，
 * 且自定义光标 Canvas 位于 BrowserWindow 内、无法覆盖 OS 弹层，
 * 导致动态光标失效、出现割裂的原生光标。
 * 本组件的下拉面板是普通 DOM（portal 到 body），受 body.cursor-hidden 管控，
 * 自定义光标可正常覆盖。
 *
 * 面板弹出/收回复用 popupLinearIn/Out 关键帧，受 animControl.ts 的
 * ctxmenu/search/panel 分组门控（三档动画开关可独立开关）。
 */
const CustomSelect: React.FC<CustomSelectProps> = ({
  value, onChange, options, disabled, className, style, title, placeholder,
}) => {
  const menuOptions: SelectOption[] = options.map((opt) => ({
    value: opt.value,
    label: opt.label,
    disabled: opt.disabled,
  }));

  return (
    <SelectMenu
      value={value}
      onChange={onChange}
      options={menuOptions}
      disabled={disabled}
      className={className}
      style={style}
      data-custom-title={title}
      placeholder={placeholder}
    />
  );
};

export default CustomSelect;
