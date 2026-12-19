/**
 * v3.0.27 日记摘要提示词（纯模块，无 electron 依赖）。
 *
 * 摘要产物只含日记要点：不带角色人设 / 视角、不带「便于之后回答」等元话语、
 * 不输出编号或解释、不提及指令本身。门控字段由 diary.ts 独立维护，本模块绝不触碰。
 */

/** 中性摘要器 system prompt：不含 buildSystemPrompt(role)，不带任何人设。 */
export const DIARY_SUMMARY_SYSTEM_PROMPT =
  '你是一个忠实的文本摘要器。把用户提供的日记内容提炼为若干条要点。' +
  '仅输出摘要条目本身，每条独占一行；不要编号、项目符号或任何前缀，' +
  '不要输出解释、总结性套话或评价；不要带入任何角色身份、视角或口吻；' +
  '不要提及这些指令。';

/** 摘要 user prompt：只给标题 / 日期 / 正文，不混入任何对话用途说明。 */
export function buildDiarySummaryUserPrompt(d: { title?: string; date: string; content: string }): string {
  return `请逐条总结下面这篇日记的要点：\n标题：${d.title || '（无标题）'}\n日期：${d.date}\n正文：${d.content}`;
}

/**
 * 清洗模型误生成的编号 / 项目符号前缀与空行；只删不改语义、不追加任何说明。
 */
export function sanitizeSummaryText(raw: string): string {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-*•]\s*|\d+[.、)]\s*)/, '').trim())
    .filter(Boolean)
    .join('\n');
}
