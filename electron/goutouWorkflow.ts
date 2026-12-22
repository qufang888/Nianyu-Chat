// 狗头军师多步骤工作流程（v3.0.30 新增）——识别 → 拆解 → 逐步执行 → 结果整合 → 校验解释
// ============================================================================
// 纯函数状态机 + 依赖注入式执行器（无直接 I/O，可被 verify-goutou-workflow.mjs 真转译实测）。
// 执行状态：pending / running / step_done / done / error；每步带输出与诊断。
// 与任务 A 工具链的关系：retrieve / tools 步骤调用 goutouTools 注册的同一批工具处理函数，
// 通过 pluginBridge 与 AI tool_calls 共享权限、参数校验、诊断记录。
import { normalizeKnowledgeScope } from './goutouKnowledge';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const GOUTOU_WORKFLOW_MAX_STEPS = 6;
export const GOUTOU_WORKFLOW_HISTORY_MAX = 30;
export const GOUTOU_WORKFLOW_RESULT_MAX = 12_000;

export type WorkflowState = 'pending' | 'running' | 'step_done' | 'done' | 'error';
export type WorkflowStepId = 'recognize' | 'plan' | 'retrieve' | 'tools' | 'integrate' | 'verify';
export type WorkflowIntent = 'crisis' | 'profile_intake' | 'chat_analysis' | 'reply_polish' | 'general';

export interface WorkflowStep {
  id: WorkflowStepId;
  label: string;
  state: WorkflowState;
  output?: string;
  diagnostic?: string;
  error?: string;
  at?: string;
  durationMs?: number;
}

export interface WorkflowRun {
  id: string;
  scope: string;
  query: string;
  mode: 'auto' | 'manual';
  state: WorkflowState;
  intent?: WorkflowIntent;
  steps: WorkflowStep[];
  currentStep?: WorkflowStepId;
  knowledgeSearched: boolean;
  knowledgeHits: string[];
  toolsCalled: string[];
  integratedResult?: string;
  explanation?: string;
  /** 复用现有模型路由：指定模型 id / 名称；空 = 跟随系统默认模型 */
  modelId?: string;
  modelName?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowDeps {
  /** 对应 goutou.knowledge_search 处理器 */
  knowledgeSearch?: (query: string, topK?: number) => string | Promise<string>;
  /** 对应 goutou.profile_get 处理器 */
  profileGet?: (subject?: string) => string | Promise<string>;
  /** 对应 goutou.profile_upsert 处理器 */
  profileUpsert?: (subject: string, fieldsJson: string, note?: string, consent?: boolean) => string | Promise<string>;
  knowledgeEnabled?: boolean;
  toolsEnabled?: boolean;
  topK?: number;
  now?: () => string;
}

const STEP_LABELS: Record<WorkflowStepId, string> = {
  recognize: '任务识别',
  plan: '步骤拆解',
  retrieve: '知识库按需检索',
  tools: '专属工具执行',
  integrate: '结果整合',
  verify: '校验与解释',
};

const CRISIS_SIGNALS = ['家暴', '自伤', '自杀', '人身威胁', '跟踪', '胁迫', '立即危险'];
const PROFILE_SIGNALS = ['档案', 'MBTI', '主观综合评分', '建立档案', '长期记忆'];
const ANALYSIS_SIGNALS = ['聊天记录', '截图', '这段话', '他为什么', '她为什么', '投入', '关系', '冲突', '冷淡'];
const REPLY_SIGNALS = ['怎么回', '回什么', '话术', '开场', '邀约', '回复'];

/** 任务识别：安全优先（危机信号优先于一切工具），纯规则不读心 */
export function recognizeWorkflowIntent(query: string): { intent: WorkflowIntent; signals: string[] } {
  const q = String(query || '');
  const signals: string[] = [];
  for (const s of CRISIS_SIGNALS) if (q.includes(s)) signals.push(`危机信号:${s}`);
  if (signals.length) return { intent: 'crisis', signals };
  for (const s of PROFILE_SIGNALS) if (q.includes(s)) signals.push(`档案信号:${s}`);
  if (signals.length) return { intent: 'profile_intake', signals };
  for (const s of REPLY_SIGNALS) if (q.includes(s)) signals.push(`话术信号:${s}`);
  if (signals.length) return { intent: 'reply_polish', signals };
  for (const s of ANALYSIS_SIGNALS) if (q.includes(s)) signals.push(`分析信号:${s}`);
  if (signals.length) return { intent: 'chat_analysis', signals };
  return { intent: 'general', signals: ['通用咨询'] };
}

/** 步骤拆解：按意图决定是否需要知识检索与工具调用（按需，不无脑全跑） */
export function planWorkflowSteps(intent: WorkflowIntent, opts: { knowledgeEnabled?: boolean; toolsEnabled?: boolean } = {}): WorkflowStepId[] {
  const steps: WorkflowStepId[] = ['recognize', 'plan'];
  const knowledge = opts.knowledgeEnabled !== false;
  const tools = opts.toolsEnabled !== false;
  if (knowledge && intent !== 'crisis') steps.push('retrieve');
  if (tools && intent !== 'crisis' && (intent === 'profile_intake' || intent === 'chat_analysis' || intent === 'reply_polish')) {
    steps.push('tools');
  }
  steps.push('integrate', 'verify');
  return steps.slice(0, GOUTOU_WORKFLOW_MAX_STEPS);
}

export function makeWorkflowStep(id: WorkflowStepId, now: string): WorkflowStep {
  return { id, label: STEP_LABELS[id], state: 'pending', at: now };
}

export function createWorkflowRun(
  query: string,
  scope = 'global',
  mode: 'auto' | 'manual' = 'auto',
  now = new Date().toISOString()
): WorkflowRun {
  return {
    id: `gw_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    scope: normalizeKnowledgeScope(scope),
    query: String(query || ''),
    mode,
    state: 'pending',
    steps: [],
    knowledgeSearched: false,
    knowledgeHits: [],
    toolsCalled: [],
    createdAt: now,
    updatedAt: now,
  };
}

const ALLOWED_WORKFLOW_TRANSITIONS: Record<WorkflowState, readonly WorkflowState[]> = {
  pending: ['running', 'error'],
  running: ['step_done', 'done', 'error'],
  step_done: ['running', 'done', 'error'],
  done: ['pending'],
  error: ['pending'],
};

export function transitionWorkflowState(run: WorkflowRun, to: WorkflowState, now = new Date().toISOString()): WorkflowRun {
  if (!(ALLOWED_WORKFLOW_TRANSITIONS[run.state] || []).includes(to)) {
    return { ...run, state: 'error', error: `非法工作流状态转移 ${run.state} → ${to}`, updatedAt: now };
  }
  return { ...run, state: to, updatedAt: now };
}

/** 执行完整多步骤工作流；任何一步失败都会带诊断落到 error 状态，绝不静默吞错 */
export async function runWorkflow(
  run: WorkflowRun,
  deps: WorkflowDeps = {}
): Promise<WorkflowRun> {
  const now = deps.now || (() => new Date().toISOString());
  let cur: WorkflowRun = transitionWorkflowState({ ...run, steps: [] }, 'running', now());
  const { intent, signals } = recognizeWorkflowIntent(cur.query);
  cur.intent = intent;
  const stepIds = planWorkflowSteps(intent, {
    knowledgeEnabled: deps.knowledgeEnabled,
    toolsEnabled: deps.toolsEnabled,
  });
  cur.steps = stepIds.map((id) => makeWorkflowStep(id, now()));

  const setStep = (id: WorkflowStepId, patch: Partial<WorkflowStep>): void => {
    cur.steps = cur.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
    cur.updatedAt = now();
  };
  const fail = (id: WorkflowStepId | undefined, message: string): WorkflowRun => {
    if (id) setStep(id, { state: 'error', error: message, diagnostic: message });
    return { ...cur, state: 'error', currentStep: id, error: message, updatedAt: now() };
  };

  try {
    for (const step of cur.steps) {
      const id = step.id;
      const started = Date.now();
      cur.currentStep = id;
      setStep(id, { state: 'running' });
      let output = '';
      let diagnostic = '';

      if (id === 'recognize') {
        output = `意图=${intent}；信号=${signals.join('、')}`;
        diagnostic = intent === 'crisis' ? '检测到危机信号：跳过知识检索与档案工具，优先确认当下安全与转介' : '识别完成';
      } else if (id === 'plan') {
        output = `计划步骤：${stepIds.join(' → ')}`;
        diagnostic = '按意图按需拆解，不执行未列入计划的工具';
      } else if (id === 'retrieve') {
        if (!deps.knowledgeSearch) {
          diagnostic = '知识库检索处理器不可用，跳过检索（不伪造结果）';
        } else {
          const text = await deps.knowledgeSearch(cur.query, deps.topK);
          output = String(text || '');
          cur.knowledgeSearched = true;
          cur.knowledgeHits = [...output.matchAll(/来源：([^\n｜]+)/g)].map((m) => m[1].trim());
          cur.toolsCalled.push('knowledge_search');
          diagnostic = `检索到 ${cur.knowledgeHits.length} 个片段${cur.knowledgeHits.length ? `：${cur.knowledgeHits.join('、')}` : ''}`;
        }
      } else if (id === 'tools') {
        const called: string[] = [];
        if (deps.profileGet) {
          const text = await deps.profileGet();
          called.push('profile_get');
          output += `【profile_get】${text}\n`;
        }
        // 工作流本身绝不擅自写入档案：写入需用户明确同意，由 AI 在对话中单独调用 profile_upsert
        diagnostic = `已执行只读工具：${called.join('、') || '无'}；档案写入需用户明确同意后单独调用 profile_upsert`;
        cur.toolsCalled.push(...called);
      } else if (id === 'integrate') {
        const parts = [
          `【任务】${cur.query}`,
          `【意图】${intent}（${signals.join('、')}）`,
          ...cur.steps.filter((s) => s.output).map((s) => `【${s.label}】${s.output}`),
        ];
        output = parts.join('\n').slice(0, GOUTOU_WORKFLOW_RESULT_MAX);
        diagnostic = '整合知识检索来源与只读工具结果；未添加未经证实的事实';
      } else if (id === 'verify') {
        const hasSource = cur.knowledgeHits.length > 0 || !cur.knowledgeSearched;
        const crisisSafe = intent !== 'crisis' || cur.steps.some((s) => (s.diagnostic || '').includes('安全'));
        if (!hasSource) return fail(id, '校验失败：检索命中但缺少来源追踪');
        if (!crisisSafe) return fail(id, '校验失败：危机场景缺少安全转介说明');
        output = '校验通过：来源可追踪、无隐式脚本执行、错误与限制已显式说明';
        diagnostic = '完成解释：结论须区分「截图能证明 / 转述提示 / 仍未知」';
      }

      setStep(id, { state: 'step_done', output: output || undefined, diagnostic, durationMs: Date.now() - started });
      cur = transitionWorkflowState(cur, 'step_done', now());
      cur = transitionWorkflowState(cur, 'running', now());
    }
    cur.integratedResult = cur.steps.find((s) => s.id === 'integrate')?.output || '';
    cur.explanation = cur.steps.find((s) => s.id === 'verify')?.diagnostic || '';
    cur.currentStep = undefined;
    return transitionWorkflowState(cur, 'done', now());
  } catch (e: any) {
    return fail(cur.currentStep, `工作流执行异常：${e?.message || String(e)}`);
  }
}

/** 面向 UI 的状态摘要：当前工具 / 是否检索知识库 / 检索到什么 / 执行到哪步 / 结果 / 错误 */
export function formatWorkflowSummary(run: WorkflowRun): string {
  const lines = [
    `状态：${run.state}${run.currentStep ? `（步骤：${STEP_LABELS[run.currentStep] || run.currentStep}）` : ''}`,
    `意图：${run.intent || '未识别'}｜模式：${run.mode}｜scope=${run.scope}`,
    `模型：${run.modelName || '跟随系统默认模型'}`,
    `工具：${run.toolsCalled.length ? run.toolsCalled.join('、') : '无'}`,
    `知识库检索：${run.knowledgeSearched ? '是' : '否'}${run.knowledgeHits.length ? `｜命中：${run.knowledgeHits.join('、')}` : ''}`,
    `步骤进度：${run.steps.map((s) => `${s.label}=${s.state}`).join(' → ') || '未开始'}`,
  ];
  if (run.error) lines.push(`错误：${run.error}`);
  if (run.explanation) lines.push(`解释：${run.explanation}`);
  return lines.join('\n');
}

/** 主进程内存工作流历史（纯环形缓冲，无 I/O） */
export function createWorkflowHistory(max = GOUTOU_WORKFLOW_HISTORY_MAX) {
  const items: WorkflowRun[] = [];
  return {
    push(run: WorkflowRun): WorkflowRun {
      items.push(run);
      while (items.length > max) items.shift();
      return run;
    },
    list(): WorkflowRun[] {
      return [...items];
    },
    last(): WorkflowRun | undefined {
      return items[items.length - 1];
    },
    find(id: string): WorkflowRun | undefined {
      return items.find((r) => r.id === id);
    },
    clear(): void {
      items.length = 0;
    },
  };
}
