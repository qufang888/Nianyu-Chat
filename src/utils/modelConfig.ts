/**
 * 模型配置完整性判定（纯函数，无 React / Electron / DOM 依赖）。
 *
 * v3.0.32 C：从 ModelEditor 的保存校验抽出唯一真源，供初始设置关闭条件、
 * 向导 finish、App 显示条件共用。口径与 ModelEditor 原有需要项完全一致：
 * 名称、模型 ID 必填；内置 provider 免 baseUrl，其它 provider 必须填 baseUrl。
 */
import type { ModelConfig } from '../types';

/** 内置 provider 使用固定端点，不需要用户填写 baseUrl。 */
export function isBuiltinProvider(provider: string): boolean {
  return provider === 'openai' || provider === 'deepseek' || provider === 'anthropic';
}

/**
 * 单个模型配置是否完整可保存。
 * @param m 待判定的模型配置
 */
export function isModelConfigComplete(m: ModelConfig): boolean {
  return !!m.name.trim() && !!m.model.trim() && (isBuiltinProvider(m.provider) || !!m.baseUrl.trim());
}

/**
 * 是否存在至少一枚已启用且完整的模型配置。
 * @param models 设置中的模型数组（可为空 / undefined）
 */
export function hasUsableModel(models: ModelConfig[] | undefined): boolean {
  return (models || []).some((m) => m.enabled && isModelConfigComplete(m));
}
