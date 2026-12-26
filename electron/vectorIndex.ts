/**
 * v3.0.60：轻量向量索引（纯 JavaScript，无原生编译依赖）。
 *
 * 设计要点：
 *   · 独立存储文件（dataDir/vector-index.json），与 store.json 分离，saveStore
 *     全量重写时不牵连向量索引；
 * * 可重建：索引损坏/缺失时，从 store.json 的 memories 重新构建；
 *   · 失败回退：向量检索抛异常时自动回退关键词检索；
 *   · 索引同步：add/update/delete 时同步增量更新，不全量重建。
 *
 * 向量本身采用基于字符串标记的稀疏向量（分词 + TF-IDF 风格权重），余弦相似度
 * 计算全部在主进程内完成，不调用任何外部 Embedding API。云端 Embedding 由
 * memoryService 按需调用（仅发送必要片段，不上传全部聊天记录）。
 */

import fs from 'node:fs';
import path from 'node:path';
import type { MemoryEntry } from '../src/types';

export interface VectorEntry {
  id: string;
  text: string; // 用于检索的文本（记忆内容）
  vector: number[]; // 稀疏向量（词 -> 权重的展开，长度固定为 DIMENSIONS）
  memory: MemoryEntry;
}

/** 向量维度（稀疏向量桶数） */
export const DIMENSIONS = 256;

/** 分词：中英文混合，按非字母数字切分，过短词丢弃 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\w\u4e00-\u9fff]+/)
    .filter((t) => t.length > 0)
    .filter((t) => !/^\d+$/.test(t));
}

/** 把文本映射为稀疏向量（哈希入桶 + TF 权重，归一化） */
export function textToVector(text: string): number[] {
  const vec = new Array(DIMENSIONS).fill(0);
  const tokens = tokenize(text);
  const counts: Record<string, number> = {};
  for (const t of tokens) counts[t] = (counts[t] || 0) + 1;
  const maxCount = Math.max(1, ...Object.values(counts));
  for (const [t, c] of Object.entries(counts)) {
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
    const idx = ((h % DIMENSIONS) + DIMENSIONS) % DIMENSIONS;
    vec[idx] += c / maxCount;
  }
  // L2 归一化
  let norm = 0;
  for (let i = 0; i < DIMENSIONS; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < DIMENSIONS; i++) vec[i] /= norm;
  return vec;
}

/** 余弦相似度（两向量均已归一化，取点积） */
function cosine(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < DIMENSIONS; i++) s += a[i] * b[i];
  return s;
}

export class VectorIndex {
  private indexPath: string;
  private entries: VectorEntry[] = [];
  private loaded = false;

  constructor(indexPath: string) {
    this.indexPath = indexPath;
  }

  /** 加载已持久化的索引；文件不存在/损坏时为空索引（后续可 rebuild） */
  load(): void {
    if (this.loaded) return;
    try {
      if (fs.existsSync(this.indexPath)) {
        const raw = JSON.parse(fs.readFileSync(this.indexPath, 'utf8'));
        if (Array.isArray(raw.entries)) {
          this.entries = raw.entries.filter((e: any) => e && e.id && e.vector && e.text);
        }
      }
    } catch {
      // 索引损坏：置空，由 rebuild() 从 store.json 重建
      this.entries = [];
    }
    this.loaded = true;
  }

  /** 确保已加载 */
  private ensureLoaded(): void {
    if (!this.loaded) this.load();
  }

  /** 从 MemoryEntry 数组全量构建索引（损坏后重建调用） */
  build(entries: MemoryEntry[]): void {
    this.entries = entries.map((m) => ({
      id: m.id,
      text: m.content || '',
      vector: textToVector(m.content || ''),
      memory: m,
    }));
    this.persist();
  }

  /** 持久化到独立文件（写失败不抛，仅记录） */
  private persist(): void {
    try {
      const dir = path.dirname(this.indexPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.indexPath, JSON.stringify({ entries: this.entries }, null, 2), 'utf8');
    } catch (e) {
      console.error('向量索引持久化失败', e);
    }
  }

  /** 增量增/改一条记忆 */
  upsert(m: MemoryEntry): void {
    this.ensureLoaded();
    const vec = textToVector(m.content || '');
    const idx = this.entries.findIndex((e) => e.id === m.id);
    const entry: VectorEntry = { id: m.id, text: m.content || '', vector: vec, memory: m };
    if (idx >= 0) this.entries[idx] = entry;
    else this.entries.push(entry);
    this.persist();
  }

  /** 删除一条记忆的索引（同步清理辅助索引） */
  remove(id: string): void {
    this.ensureLoaded();
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.id !== id);
    if (this.entries.length !== before) this.persist();
  }

  /** 向量相似度检索，返回 topK 条记忆（相似度从高到低） */
  query(embedding: number[], topK: number): MemoryEntry[] {
    this.ensureLoaded();
    const q = Array.isArray(embedding) && embedding.length === DIMENSIONS ? embedding : textToVector(String(embedding));
    const scored = this.entries.map((e) => ({ entry: e, score: cosine(q, e.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, topK));
    return scored.map((s) => s.entry.memory);
  }

  /** 关键词回退检索：向量检索失败/不可用时调用 */
  fallbackKeywordSearch(query: string, topK: number): MemoryEntry[] {
    this.ensureLoaded();
    const tokens = tokenize(query);
    if (tokens.length === 0) return [];
    const scored = this.entries.map((e) => {
      const text = (e.text || '').toLowerCase();
      let hits = 0;
      for (const t of tokens) if (text.includes(t)) hits++;
      return { entry: e, score: hits / tokens.length };
    }).filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, topK));
    return scored.map((s) => s.entry.memory);
  }

  /** 当前索引条目数（供健康检查） */
  size(): number {
    this.ensureLoaded();
    return this.entries.length;
  }

  /** 重建索引（从外部传入全部记忆） */
  rebuild(entries: MemoryEntry[]): void {
    this.build(entries);
  }
}
