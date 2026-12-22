// 狗头军师专属工具（v3.0.30 新增）——真实可被 AI tool_calls 触发的本地受控工具
// ============================================================================
// 通过 electron/pluginBridge.ts 的静态白名单处理器注册，走任务 A 的
// 「权限判定 → 参数校验 → 执行 → 诊断记录 → 格式化回传」完整链路；
// 不执行任意 JS、不开放新 IPC 任意代码入口。档案独立加密落盘 goutou-profiles.json。
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import type { AppSettings, PluginTool } from '../src/types';
import { readText, writeText } from './secureStore';
import {
  formatKnowledgeHits,
  knowledgeStoreSummary,
  normalizeKnowledgeScope,
  searchKnowledgeInStore,
  type KnowledgeSearchResult,
} from './goutouKnowledge';
import { registerBuiltinPluginHandler } from './pluginBridge';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const GOUTOU_PROFILE_STORE_FILE = 'goutou-profiles.json';
export const GOUTOU_PROFILE_FIELDS_MAX = 24; // 单档案最多保留字段数
export const GOUTOU_PROFILE_FIELD_CHARS = 200; // 单字段最大字符数
export const GOUTOU_PROFILE_NOTES_MAX = 30; // 单档案最多关键事件条数

export interface GoutouProfile {
  id: string; // `${scope}::${subject}`
  scope: string;
  subject: string; // 对象代号（如「对象A」）
  fields: Record<string, string>; // MBTI / 主观评分 / 关系背景等
  notes: { at: string; text: string }[];
  consent: boolean; // 用户明确同意长期记忆后才允许写入
  updatedAt: string;
}

export interface GoutouProfileStore {
  version: number;
  profiles: GoutouProfile[];
}

/** 狗头军师内置插件的工具声明（由 builtinPlugins.ts 挂到 Plugin.tools） */
export const GOUTOU_PLUGIN_TOOLS: PluginTool[] = [
  {
    name: 'knowledge_search',
    description: '按当前问题在狗头军师专属知识库中按需检索最多 topK 个相关片段，返回来源（文件名+段号）与正文。',
    method: 'GET',
    handler: 'goutou.knowledge_search',
    inputSchema: {
      properties: {
        query: { type: 'string', description: '需要检索的问题或关键词' },
        topK: { type: 'string', description: '可选，返回片段数 1~8，默认 3' },
        category: { type: 'string', description: '可选，分类过滤：knowledge/practical/profile/general' },
      },
      required: ['query'],
    },
  },
  {
    name: 'profile_upsert',
    description: '在用户明确同意后，新增或更新某个对象的关系档案字段/关键事件（仅存有限字段，不保存整份聊天）。',
    method: 'GET',
    handler: 'goutou.profile_upsert',
    inputSchema: {
      properties: {
        subject: { type: 'string', description: '对象代号，如「对象A」或「我」' },
        fieldsJson: { type: 'string', description: 'JSON 对象字符串，如 {"MBTI":"INFJ","主观评分":"78"}' },
        note: { type: 'string', description: '可选，一条关键事件或偏好变化' },
        consent: { type: 'string', description: '用户已明确同意长期记忆时填 true' },
      },
      required: ['subject'],
    },
  },
  {
    name: 'profile_get',
    description: '读取当前作用域下已保存的关系档案（不存在时明确返回空，不推测补全）。',
    method: 'GET',
    handler: 'goutou.profile_get',
    inputSchema: {
      properties: {
        subject: { type: 'string', description: '可选，指定对象代号；留空返回该作用域全部档案' },
      },
      required: [],
    },
  },
  {
    name: 'workflow_status',
    description: '查询狗头军师多步骤工作流的当前执行状态、步骤进度与最近诊断。',
    method: 'GET',
    handler: 'goutou.workflow_status',
    inputSchema: {
      properties: { query: { type: 'string', description: '可选，占位的检索词，可留空字符串' } },
      required: [],
    },
  },
];

// ===== 纯函数 =====
export function profileKey(scope: string, subject: string): string {
  return `${normalizeKnowledgeScope(scope)}::${String(subject || '').trim()}`;
}

export function parseProfileFields(raw: string | undefined): Record<string, string> | { error: string } {
  if (!raw || !raw.trim()) return {};
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return { error: 'fieldsJson 不是合法 JSON 对象' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'fieldsJson 必须是对象' };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    const key = String(k).trim().slice(0, 40);
    if (!key) continue;
    out[key] = String(v ?? '').slice(0, GOUTOU_PROFILE_FIELD_CHARS);
    if (Object.keys(out).length >= GOUTOU_PROFILE_FIELDS_MAX) break;
  }
  return out;
}

export function formatProfile(profile: GoutouProfile): string {
  const fields = Object.entries(profile.fields).map(([k, v]) => `${k}: ${v}`).join('；') || '无字段';
  const notes = profile.notes.length ? profile.notes.map((n) => `${n.at.slice(0, 10)} ${n.text}`).join(' / ') : '无关键事件';
  return `[档案 ${profile.subject}｜scope=${profile.scope}｜同意=${profile.consent ? '是' : '否'}]\n字段：${fields}\n关键事件：${notes}`;
}

export function formatKnowledgeToolOutput(result: KnowledgeSearchResult, scope: string): string {
  const summary = knowledgeStoreSummary(scope);
  const header = `【狗头军师知识库按需检索｜scope=${scope}｜文档 ${summary.docCount} 份 / 片段 ${summary.chunkCount} 段｜命中 ${result.chunks.length} 段】`;
  const body = formatKnowledgeHits(result);
  const diag = result.diagnostics.length ? `\n诊断：${result.diagnostics.join('；')}` : '';
  return `${header}\n${body}${diag}`;
}

// ===== 主进程存储（独立加密文件 goutou-profiles.json）=====
let storePath = '';
let store: GoutouProfileStore = { version: 1, profiles: [] };
let loaded = false;

function file(): string {
  if (!storePath) storePath = path.join(app.getPath('userData'), GOUTOU_PROFILE_STORE_FILE);
  return storePath;
}

function ensureLoaded(): GoutouProfileStore {
  if (loaded) return store;
  try {
    const p = file();
    const raw = fs.existsSync(p) ? JSON.parse(readText(p)) : null;
    store = raw && Array.isArray(raw.profiles)
      ? { version: 1, profiles: raw.profiles }
      : { version: 1, profiles: [] };
  } catch {
    store = { version: 1, profiles: [] };
  }
  loaded = true;
  return store;
}

function flush(): void {
  try {
    writeText(file(), JSON.stringify(store, null, 2));
  } catch {
    /* 不打断聊天链路 */
  }
}

export function listProfiles(scope = 'global'): GoutouProfile[] {
  const clean = normalizeKnowledgeScope(scope);
  return [...ensureLoaded().profiles.filter((p) => p.scope === clean)];
}

export function getProfile(scope: string, subject: string): GoutouProfile | undefined {
  const key = profileKey(scope, subject);
  return ensureLoaded().profiles.find((p) => p.id === key);
}

export function upsertProfile(
  scope: string,
  subject: string,
  fields: Record<string, string>,
  note?: string,
  consent = false
): GoutouProfile {
  const clean = normalizeKnowledgeScope(scope);
  const cleanSubject = String(subject || '').trim().slice(0, 60);
  const key = profileKey(clean, cleanSubject);
  const cur = ensureLoaded();
  let profile = cur.profiles.find((p) => p.id === key);
  if (!profile) {
    profile = { id: key, scope: clean, subject: cleanSubject, fields: {}, notes: [], consent: !!consent, updatedAt: new Date().toISOString() };
    cur.profiles.push(profile);
  }
  if (consent) profile.consent = true;
  Object.assign(profile.fields, fields);
  if (note && note.trim()) {
    profile.notes.push({ at: new Date().toISOString(), text: note.trim().slice(0, 300) });
    while (profile.notes.length > GOUTOU_PROFILE_NOTES_MAX) profile.notes.shift();
  }
  profile.updatedAt = new Date().toISOString();
  flush();
  return profile;
}

export function deleteProfile(scope: string, subject: string): boolean {
  const key = profileKey(scope, subject);
  const cur = ensureLoaded();
  const before = cur.profiles.length;
  cur.profiles = cur.profiles.filter((p) => p.id !== key);
  if (cur.profiles.length === before) return false;
  flush();
  return true;
}

/** 注册四类内置工具处理器（由 main.ts 启动时调用一次） */
export function registerGoutouToolHandlers(deps: {
  getSettings: () => AppSettings;
  getWorkflowStatus: () => string;
}): void {
  const scopeOf = (settings: AppSettings): string =>
    normalizeKnowledgeScope(settings.goutouPlugin?.scope || 'global');

  registerBuiltinPluginHandler('goutou.knowledge_search', (values) => {
    const settings = deps.getSettings();
    if (settings.goutouPlugin?.knowledgeEnabled === false) {
      return '知识库检索已关闭（设置 → 狗头军师 → 知识库检索开关）';
    }
    const topK = Number(values.topK) > 0 ? Math.min(Number(values.topK), 8) : (settings.goutouPlugin?.topK || 3);
    const result = searchKnowledgeInStore(
      scopeOf(settings),
      values.query || '',
      topK
    );
    return formatKnowledgeToolOutput(result, scopeOf(settings));
  });

  registerBuiltinPluginHandler('goutou.profile_upsert', (values) => {
    const settings = deps.getSettings();
    const subject = String(values.subject || '').trim();
    if (!subject) return '档案写入失败：缺少对象代号 subject';
    // 唯一真源是设置页里用户亲自勾选的 memoryConsent；模型参数里的 consent 只是本次意图提示，
    // 不能由模型自报同意绕过用户授权。用户撤销后所有写入立即停止。
    const consent = settings.goutouPlugin?.memoryConsent === true &&
      String(values.consent || '').toLowerCase() !== 'false';
    if (!consent) {
      return '档案未写入：需要用户在设置页明确同意长期记忆；未保存、不得声称已记住。';
    }
    const parsed = parseProfileFields(values.fieldsJson);
    if ('error' in parsed) return `档案写入失败：${parsed.error}`;
    const saved = upsertProfile(scopeOf(settings), subject, parsed, values.note, consent);
    return `档案已保存：${formatProfile(saved)}`;
  });

  registerBuiltinPluginHandler('goutou.profile_get', (values) => {
    const settings = deps.getSettings();
    const scope = scopeOf(settings);
    const subject = String(values.subject || '').trim();
    if (subject) {
      const p = getProfile(scope, subject);
      return p ? formatProfile(p) : `scope=${scope} 下没有「${subject}」的档案（未保存，不推测补全）`;
    }
    const all = listProfiles(scope);
    return all.length ? all.map(formatProfile).join('\n\n') : `scope=${scope} 下暂无档案（未保存，不推测补全）`;
  });

  registerBuiltinPluginHandler('goutou.workflow_status', () => deps.getWorkflowStatus());
}

export function setProfileStorePathForTest(p: string): void {
  storePath = p;
  loaded = false;
  store = { version: 1, profiles: [] };
}
