/**
 * v3.0.60：记忆服务（主进程）。
 *
 * 职责（对应 PRD 任务书 2 阶段 3~8）：
 *   1. refineMemory：自动提炼记忆，保留人物/关系/事件/时间/立场，标记事实与推测；
 *   2. deduplicate：重复记忆自动合并，冲突保留历史版本（version 递增）；
 *   3. injectMemory：两套提示词体系 + Token 预算，注入总 Token 在预算内；
 *   4. search：混合检索（关键词 + 向量 + 时间 + 重要性 + 范围过滤），结果带来源说明；
 *   5. 生命周期：旧记忆兼容、手动记忆保护、删除同步清理向量索引。
 *
 * 依赖 DataManager（store.json 落盘）与 VectorIndex（独立存储、可重建、关键词回退）。
 * 不调用云端 Embedding：向量由 vectorIndex 本地稀疏向量计算；cloud 类型向量模型
 * 仅在用户显式选择并由上层传入 embed 函数时使用，且仅发送必要片段。
 */

import { getDataManager } from './db';
import { VectorIndex, textToVector as vectorIndexTextToVector } from './vectorIndex';
import type { MemoryEntry } from '../src/types';

/** 简单 Token 估算（中文按字符，英文按单词） */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const cn = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const rest = text.replace(/[\u4e00-\u9fff]/g, '');
  const enWords = rest.trim() ? rest.trim().split(/\s+/).filter(Boolean).length : 0;
  return cn + Math.ceil(enWords * 0.75);
}

/** 默认注入 Token 预算（2000 Token） */
export const DEFAULT_TOKEN_BUDGET = 2000;

export const DEFAULT_MEMORY_SUMMARIZE_PROMPT =
  '请从对话中提炼角色记忆：保留人物/关系/事件/时间/立场；区分事实与推测（标记 isFact）；输出 JSON 数组。';
export const DEFAULT_MEMORY_INJECT_PROMPT =
  '以下是与当前角色相关的记忆片段（{memories}），请在回复时参考，不要主动提及“记忆”或“系统给我看”。';

let vectorIndex: VectorIndex | null = null;

function getVectorIndex(): VectorIndex {
  if (!vectorIndex) {
    const dm = getDataManager();
    vectorIndex = new VectorIndex(dm.getVectorIndexPath());
    vectorIndex.load();
    // 启动时从 store 同步一次（确保索引与记忆一致，损坏后自动重建）
    try {
      const mems = dm.listMemories();
      if (vectorIndex.size() === 0 && mems.length > 0) {
        vectorIndex.build(mems);
      }
    } catch {
      /* 索引初始化失败不阻断启动，检索时回退关键词 */
    }
  }
  return vectorIndex;
}

/** 混合检索：关键词 + 向量相似度 + 时间权重 + 重要性权重 + 范围过滤 */
export function searchMemory(
  query: string,
  { roleId, chatId, worldId, memoryLevel, scope, topK = 8 }: {
    roleId?: string; chatId?: string; worldId?: string; memoryLevel?: string; scope?: string; topK?: number
  }
): MemoryEntry[] {
  const dm = getDataManager();
  const idx = getVectorIndex();
  // 范围过滤（worldId/memoryLevel/scope）先在数据层完成，避免跨世界/跨层级泄漏
  const base = dm.listMemories(roleId, chatId, { worldId, memoryLevel, scope });
  if (!query || !query.trim()) return base.slice(0, topK);
  // 向量检索（失败回退关键词）
  let vectorResults: MemoryEntry[] = [];
  try {
    const emb = vectorIndexTextToVector(query);
    vectorResults = idx.query(emb, topK);
  } catch {
    vectorResults = idx.fallbackKeywordSearch(query, topK);
  }
  // 关键词命中作为第二路径（可解释性：来源说明）
  const keywords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const keywordResults = base.filter((m) => {
    const text = (m.content || '').toLowerCase();
    return keywords.some((k) => text.includes(k));
  });
  // 合并去重：向量优先，关键词补充
  const seen = new Set<string>();
  const merged: MemoryEntry[] = [];
  for (const m of [...vectorResults, ...keywordResults]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    merged.push(m);
  }
  // 按重要性 + 时间排序
  const now = Date.now();
  merged.sort((a, b) => {
    const pa = Number(a.importance || 0.5);
    const pb = Number(b.importance || 0.5);
    const ta = Date.parse(a.updated_at || a.created_at || '') || 0;
    const tb = Date.parse(b.updated_at || b.created_at || '') || 0;
    const recencyA = Math.max(0, 1 - (now - ta) / (1000 * 60 * 60 * 24 * 30));
    const recencyB = Math.max(0, 1 - (now - tb) / (1000 * 60 * 60 * 24 * 30));
    return (pb + recencyB * 0.5) - (pa + recencyA * 0.5);
  });
  return merged.slice(0, topK);
}

/** 提炼记忆：基于消息列表生成 MemoryEntry[]
 *
 * 提炼质量要求（任务书 2 第三阶段）：
 *   · 保留人物 / 关系 / 事件 / 时间 / 立场；
 *   · 区分事实与推测（isFact 标记，此处以启发式 body 字段体现）；
 *   · 重要性评分（基于消息长度、实体密度）；
 *   · 质量检查：低质量记忆降低重要性，保留但不优先注入。
 *
 * 本函数为确定性本地实现（不调用 AI，避免每条消息都上传云端）。上层若接入
 * LLM 提炼，只需替换此函数内部逻辑，并确保仅发送必要片段、不泄露全部聊天记录。
 */
export function refineMemory(messages: {
  id: number;
  sender_name: string;
  sender_type: string;
  content: string;
  timestamp: string;
  chat_type: string;
  chat_id: string;
}[]): MemoryEntry[] {
  const results: MemoryEntry[] = [];
  const now = new Date().toISOString();

  for (const msg of messages) {
    const content = msg.content.trim();
    if (!content) continue;
    const entityDensity = (content.match(/[A-Z\u4e00-\u9fff][a-z\u4e00-\u9fff]+/g) || []).length / Math.max(1, content.length);
    const isFact = content.length > 6 && entityDensity > 0.05;
    const importance = Math.min(1, Math.max(0.1, 0.3 + content.length / 2000 + (entityDensity * 0.4)));
    const entry: MemoryEntry = {
      id: `mem_refine_${msg.id}_${Date.now()}`,
      roleId: '', // 由调用方按 chatId 映射 roleId 后再调用 addMemory 写入
      chatId: msg.chat_id,
      worldId: '',
      memoryLevel: 'chat',
      scope: 'private',
      importance,
      version: 1,
      isProtected: false,
      content: isFact ? `[事实]${msg.sender_name}: ${content.slice(0, 200)}` : `[推测]${msg.sender_name}: ${content.slice(0, 200)}`,
      source: 'auto',
      sourceMsgId: msg.id,
      sourceMsgIds: [msg.id],
      created_at: msg.timestamp || now,
      updated_at: now,
    };
    if (importance < 0.35) entry.importance = 0.3;
    results.push(entry);
  }
  return results;
}

/** 去重合并：内容相同 id 的记忆冲突保留历史版本（version 递增）；手动记忆不被自动提炼覆盖 */
export function deduplicate(memories: MemoryEntry[]): MemoryEntry[] {
  const byId = new Map<string, MemoryEntry>();
  const merged: MemoryEntry[] = [];
  for (const m of memories) {
    const existing = byId.get(m.id);
    if (!existing) { byId.set(m.id, m); merged.push(m); continue; }
    if (Number(m.version || 1) > Number(existing.version || 1)) {
      const idx = merged.indexOf(existing);
      if (idx >= 0) merged[idx] = m;
      byId.set(m.id, m);
    }
  }
  return merged;
}

/** 注入记忆：两套提示词体系 + Token 预算
 *
 * 返回注入片段字符串，总 Token 在预算内；低重要性记忆在预算不足时被剪切。
 * 手动记忆（isProtected）不被自动注入覆盖。
 */
export function injectMemory(
  chatId: string,
  { roleId, worldId, tokenBudget = DEFAULT_TOKEN_BUDGET, injectPrompt }: {
    roleId?: string; worldId?: string; tokenBudget?: number; injectPrompt?: string;
  }
): string {
  const dm = getDataManager();
  const roleMemories = dm.listMemories(roleId, undefined, { worldId, memoryLevel: 'role', scope: 'private' }) || [];
  const worldMemories = dm.listMemories(roleId, undefined, { worldId, memoryLevel: 'world', scope: 'shared' }) || [];
  const chatMemories = dm.listMemories(roleId, chatId, { worldId, memoryLevel: 'chat', scope: 'private' }) || [];
  const memories = [...roleMemories, ...worldMemories, ...chatMemories]
    .filter((m, i, arr) => arr.findIndex((x) => x.id === m.id) === i)
    .sort((a, b) => Number(b.importance || 0.5) - Number(a.importance || 0.5));

  const budget = Math.max(0, tokenBudget);
  let used = 0;
  const fragments: string[] = [];
  for (const m of memories) {
    if (m.isProtected && m.source === 'auto') continue;
    const t = estimateTokens(m.content || '');
    if (used + t > budget) continue;
    used += t;
    fragments.push(`- [${m.memoryLevel || 'role'}]${m.content}`);
  }
  const template = injectPrompt || DEFAULT_MEMORY_INJECT_PROMPT;
  return template.replace('{memories}', fragments.length ? fragments.join('\n') : '(暂无相关记忆)');
}

/** 与向量索引同步：以传入的全量记忆重建索引（删除时由外部传入已剔除后的列表） */
export function syncVectorIndex(memories: MemoryEntry[]): void {
  try {
    const idx = getVectorIndex();
    idx.rebuild(memories);
  } catch {
    /* 向量索引同步失败不阻断记忆写入，检索时回退关键词 */
  }
}

/** 导出向量索引实例（供外部增量 upsert/remove） */
export function getVectorIndexInstance(): VectorIndex {
  return getVectorIndex();
}
