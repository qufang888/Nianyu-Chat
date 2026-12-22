// 内置完整插件（v3.0.30 新增）——狗头军师从纯 Skill 升级为「Skill + Plugin」双形态
// ============================================================================
// 保留原内置 Skill（builtin-skill-goutoujunshi，纯 SKILL.md 提示词注入，兼容既有用户数据），
// 同时作为内置 Plugin 注册：声明专属知识库、4 个受控本地工具、多步骤工作流与配置。
// 幂等种子：按稳定 id 判重，不覆盖用户的启用/禁用状态与自定义配置。
import { GOUTOU_PLUGIN_TOOLS } from './goutouTools';
import { GOUTOUJUNSHI_SKILL_ID } from './builtinSkills';

// ===== 硬编码常量（同步登记 硬编码清单.md）=====
export const GOUTOUJUNSHI_PLUGIN_ID = 'builtin-plugin-goutoujunshi';
export const BUILTIN_PLUGIN_VERSION = 1;

export interface BuiltinPluginSeed {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  source: 'tool';
  tools: typeof GOUTOU_PLUGIN_TOOLS;
  capabilities: { http: boolean; js: boolean; knowledge: boolean; workflow: boolean };
  config: {
    skillId: string;
    knowledgeStore: string;
    profileStore: string;
    workflow: 'goutouWorkflow';
    manifestVersion: number;
  };
  enabled: boolean;
}

/** 狗头军师内置插件清单（manifest 的运行时落地形态） */
export const GOUTOUJUNSHI_PLUGIN_SEED: BuiltinPluginSeed = {
  id: GOUTOUJUNSHI_PLUGIN_ID,
  name: '狗头军师（完整插件）',
  description: '恋爱军师与情绪支持完整插件：专属知识库按需检索 + 关系档案工具 + 多步骤工作流程 + 来源追踪与安全边界。',
  version: '1.0.0',
  author: '念语内置',
  source: 'tool',
  tools: GOUTOU_PLUGIN_TOOLS,
  capabilities: { http: false, js: false, knowledge: true, workflow: true },
  config: {
    skillId: GOUTOUJUNSHI_SKILL_ID,
    knowledgeStore: 'goutou-knowledge.json',
    profileStore: 'goutou-profiles.json',
    workflow: 'goutouWorkflow',
    manifestVersion: 2,
  },
  enabled: true,
};

export const BUILTIN_PLUGIN_SEEDS: BuiltinPluginSeed[] = [GOUTOUJUNSHI_PLUGIN_SEED];

/** 导出 manifest JSON 文本（供 UI 展示 / 兼容 parsePluginManifest 校验） */
export function goutouPluginManifestJson(): string {
  return JSON.stringify({
    manifestVersion: 2,
    id: GOUTOUJUNSHI_PLUGIN_SEED.id,
    name: GOUTOUJUNSHI_PLUGIN_SEED.name,
    description: GOUTOUJUNSHI_PLUGIN_SEED.description,
    version: GOUTOUJUNSHI_PLUGIN_SEED.version,
    author: GOUTOUJUNSHI_PLUGIN_SEED.author,
    tools: GOUTOUJUNSHI_PLUGIN_SEED.tools,
    capabilities: GOUTOUJUNSHI_PLUGIN_SEED.capabilities,
    config: GOUTOUJUNSHI_PLUGIN_SEED.config,
  }, null, 2);
}

export function builtinPluginIds(): string[] {
  return BUILTIN_PLUGIN_SEEDS.map((s) => s.id);
}
