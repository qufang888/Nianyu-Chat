/**
 * 念语 v3.0.32 模型配置字段：占位提示与真实值分离（纯函数，零 React/DOM 依赖）。
 * ============================================================================
 * 背景（用户指定的历史 Bug）：Base URL 示例内容曾被错误写入输入框真实 value，
 * 导致"用户没填却被当成已配置"。本模块建立统一规则：
 *   - placeholder 只作示例展示，永不写入 value；
 *   - 供应商的官方端点视为"内部默认配置"（effectiveBaseUrl 计算），与用户输入分离；
 *   - 切换供应商不污染已保存的用户输入；空值保持真实空值。
 *
 * 差异化提示按协议给出（OpenAI 兼容 / Anthropic 兼容 / Gemini / 本地），
 * 不把所有供应商强行设成同一地址格式。
 */
import { PROVIDER_DEFAULTS, type Provider } from '../types';

/** 该供应商是否有系统内部默认 Base URL（官方端点）。 */
export function hasInternalBaseUrl(provider: Provider): boolean {
  return !!(PROVIDER_DEFAULTS[provider]?.baseUrl || '').trim();
}

/** 该供应商是否在 UI 隐藏 Base URL 输入框（官方直连，用户无需填写）。 */
export function isBaseUrlHidden(provider: Provider): boolean {
  return provider === 'openai' || provider === 'deepseek' || provider === 'anthropic';
}

/**
 * 计算实际生效的 Base URL：用户输入优先，空值回落系统内部默认。
 * 这是"内部默认"与"用户输入"分离的单一真源——输入框 value 始终只反映用户输入。
 */
export function effectiveBaseUrl(provider: Provider, userBaseUrl: string | undefined): string {
  const user = (userBaseUrl || '').trim();
  if (user) return user;
  return (PROVIDER_DEFAULTS[provider]?.baseUrl || '').trim();
}

/**
 * Base URL 输入框占位提示（按协议动态匹配，仅示例，绝不写入 value）。
 * - OpenAI 兼容：服务商提供的兼容端点示例
 * - Anthropic 兼容：/v1/messages 网关示例
 * - Gemini：官方 v1beta 端点
 * - 本地：Ollama / LM Studio 示例
 * - 官方直连（隐藏字段）：空串（字段不展示）
 */
export function baseUrlPlaceholder(provider: Provider): string {
  if (isBaseUrlHidden(provider)) return '';
  switch (provider) {
    case 'gemini': return 'https://generativelanguage.googleapis.com/v1beta';
    case 'anthropic-compatible': return 'https://your-gateway.com/v1';
    case 'local': return 'http://localhost:11434/v1';
    case 'openai-compatible':
    default: return 'https://api.example.com/v1';
  }
}

/**
 * 切换供应商时，是否应把该供应商的官方默认写入输入 value。
 * 结论：永不写入——官方默认走 effectiveBaseUrl 内部回落，输入 value 保持用户真实输入/空。
 * 这样既满足"不覆盖已保存配置"，也满足"未填写时真实为空"。
 */
export function baseUrlOnProviderSwitch(provider: Provider, previousUserValue: string): string {
  void provider;
  return previousUserValue; // 原样保留用户输入（含空串）
}

