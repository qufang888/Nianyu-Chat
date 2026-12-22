#!/usr/bin/env node
/**
 * verify-usage-badge.mjs — v3.0.38 T04 逐消息/统计来源标识行为级闸门（esbuild 真转译）
 * ================================================================================
 * 把真实 src/utils/tokenFormat.ts 经 esbuild 转译为 CJS 后真跑，断言：
 *   A. 5 种 UsageSource × 3 种 TokenDisplayMode（exact/k/m）× 10 种语言 =
 *      150 条 formatUsageBadge 输出逐字断言；
 *   B. 边界与三态切换（missing 绝不填 0 / NaN 归一 / nextTokenMode 循环 /
 *      formatTokenBar 既有键不变）；
 *   C. usageSourceLabel / usageBucketLabel 10 语言均非空且不裸露键名；
 *   D. 10 处语言包键集同步（zh/en 两 block + 8 个 locale JSON）；
 *   E. 生产接入：StatsView 来源/归属桶/模型榜累计角标 + ChatWindow/MiniChat 同口径；
 *   F. 证伪变异（自证闸门非摆设）：注入「estimated 去掉估算标识 + missing 返回 '0'」，
 *      同一套 A 组断言必须对变异体判红。
 *
 * 用法：node scripts/verify-usage-badge.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const SRC_PATH = join(ROOT, 'src/utils/tokenFormat.ts');
const SOURCE = readFileSync(SRC_PATH, 'utf8');

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) {
    pass++;
    console.log('  ✔ ' + name);
  } else {
    fail++;
    const line = `  ✗ ${name}${extra ? ' — ' + extra : ''}`;
    failures.push(line);
    console.log(line);
  }
}
function section(title) { console.log('\n=== ' + title + ' ==='); }
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

/** esbuild 真转译（每个变体独立临时目录，避免 require 缓存） */
async function transpile(code, tag) {
  const work = mkdtempSync(join(tmpdir(), `ny-usage-badge-${tag}-`));
  const outFile = join(work, 'tokenFormat.cjs');
  try {
    await build({
      stdin: {
        contents: code,
        resolveDir: join(ROOT, 'src/utils'),
        sourcefile: 'tokenFormat.ts',
        loader: 'ts',
      },
      outfile: outFile,
      bundle: true,
      format: 'cjs',
      platform: 'node',
      target: 'es2020',
      logLevel: 'silent',
    });
    return { mod: createRequire(import.meta.url)(outFile), work };
  } catch (e) {
    console.error(`转译失败 (${tag})：`, e?.message || e);
    process.exit(2);
  }
}

/** 从 translations.ts 抽取 zh / en 两个内联字典 */
function parseInlineDict(src, lang) {
  const m = new RegExp(`\\n  ${lang}: \\{`).exec(src);
  if (!m) return null;
  const open = src.indexOf('{', m.index);
  let depth = 0;
  let end = -1;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end < 0) return null;
  const dict = {};
  const kv = /^\s*'([^']+)'\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*,?\s*$/gm;
  let e;
  while ((e = kv.exec(src.slice(open + 1, end))) !== null) {
    dict[e[1]] = e[2] ?? e[3] ?? '';
  }
  return dict;
}

const trans = read('src/i18n/translations.ts');
const DICTS = {
  zh: parseInlineDict(trans, 'zh'),
  en: parseInlineDict(trans, 'en'),
};
for (const lang of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant']) {
  DICTS[lang] = JSON.parse(read(`src/i18n/locales/${lang}.json`));
}
function makeT(dict) {
  return (key, vars) => {
    let str = dict[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  };
}

const SOURCES = ['api', 'gateway_total', 'estimated', 'missing', 'legacy'];
const MODES = ['exact', 'k', 'm'];
const TOKENS = 1234;
const COUNTS = { exact: '1234', k: '1.2K', m: '0.00M' };

/** 期望徽标核心串（与实现独立的规格口径，供正常版与变异版共用） */
function expectedBadge(source, mode, lang) {
  const n = COUNTS[mode];
  const label = DICTS[lang][`usage.source.${source}`];
  if (source === 'missing') return '—';
  if (source === 'estimated') return `~${n}（${label}）`;
  if (source === 'legacy') return `${n}（${label}）`;
  return n; // api / gateway_total 正常显示
}

function runMatrix(M, label) {
  let hit = 0;
  let miss = 0;
  for (const lang of Object.keys(DICTS)) {
    const t = makeT(DICTS[lang]);
    for (const source of SOURCES) {
      for (const mode of MODES) {
        const actual = M.formatUsageBadge(TOKENS, source, mode, t);
        const expect = expectedBadge(source, mode, lang);
        if (actual === expect) hit++;
        else miss++;
      }
    }
  }
  return { hit, miss, total: Object.keys(DICTS).length * SOURCES.length * MODES.length };
}

const { mod: M, work } = await transpile(SOURCE, 'normal');
try {
  section('A. 5 种 source × 3 种 mode × 10 种语言（150 条逐字断言）');
  const matrix = runMatrix(M, 'normal');
  ok(`A1 全矩阵精确匹配（${matrix.hit}/${matrix.total}）`, matrix.miss === 0, `差异 ${matrix.miss} 条`);
  // 逐源 × 逐模式给出可读细分（中文口径）
  const zhT = makeT(DICTS.zh);
  for (const source of SOURCES) {
    for (const mode of MODES) {
      const actual = M.formatUsageBadge(TOKENS, source, mode, zhT);
      ok(`A2 ${source}/${mode} → ${actual}`, actual === expectedBadge(source, mode, 'zh'));
    }
  }
  ok('A3 estimated 在三种单位下均带 ~ 与「估算」标识',
    MODES.every((m) => {
      const s = M.formatUsageBadge(TOKENS, 'estimated', m, zhT);
      return s.startsWith('~') && s.includes('估算') && s.includes(COUNTS[m]);
    }));
  ok('A4 legacy 在三种单位下均带「历史」标识',
    MODES.every((m) => M.formatUsageBadge(TOKENS, 'legacy', m, zhT).includes('历史')));
  ok('A5 missing 在三种单位下恒为 —（绝不填 0）',
    MODES.every((m) => M.formatUsageBadge(TOKENS, 'missing', m, zhT) === '—'));
  ok('A6 api 与 gateway_total 均正常显示（无估算/缺失/历史前缀）',
    MODES.every((m) => {
      const a = M.formatUsageBadge(TOKENS, 'api', m, zhT);
      const g = M.formatUsageBadge(TOKENS, 'gateway_total', m, zhT);
      return a === COUNTS[m] && g === COUNTS[m];
    }));

  section('B. 边界与既有三态循环不回归');
  ok('B1 missing 即使 tokens=0 也返回 —', M.formatUsageBadge(0, 'missing', 'm', zhT) === '—');
  ok('B2 estimated NaN 归一为 ~0（估算）', M.formatUsageBadge(NaN, 'estimated', 'exact', zhT) === '~0（估算）');
  ok('B3 nextTokenMode 三态循环', M.nextTokenMode('exact') === 'k' && M.nextTokenMode('k') === 'm' && M.nextTokenMode('m') === 'exact');
  ok('B4 formatTokenBar 仍用既有 chat.tokenBar 键',
    M.formatTokenBar(1234, 5678, 'k', zhT) === '本对话 1.2K · 累计 5.7K tokens');
  ok('B5 身份函数 t 时来源标签回退中文而非裸露键名',
    M.formatUsageBadge(1234, 'estimated', 'exact', (k) => k) === '~1234（估算）');

  section('C. 来源/归属桶标签（10 语言）');
  const NEW_KEYS = [
    'usage.source.api', 'usage.source.gateway_total', 'usage.source.estimated',
    'usage.source.missing', 'usage.source.legacy',
    'usage.bucket.unattributed', 'usage.bucket.archived', 'usage.modelRankCumulative',
    'usage.deleteArchiveHint',
  ];
  ok('C1 9 个新键在 10 处语言包全部存在且非空',
    NEW_KEYS.every((k) => Object.values(DICTS).every((d) => typeof d[k] === 'string' && d[k].length > 0)));
  ok('C2 usageSourceLabel 10 语言 × 5 来源均非空且不裸露键名',
    Object.keys(DICTS).every((lang) => {
      const t = makeT(DICTS[lang]);
      return SOURCES.every((s) => {
        const label = M.usageSourceLabel(s, t);
        return label && label !== `usage.source.${s}`;
      });
    }));
  ok('C3 usageBucketLabel 10 语言 × 2 桶均非空且不裸露键名',
    Object.keys(DICTS).every((lang) => {
      const t = makeT(DICTS[lang]);
      return ['unattributed', 'archived'].every((b) => {
        const label = M.usageBucketLabel(b, t);
        return label && label !== `usage.bucket.${b}`;
      });
    }));

  section('D. 生产接入（统计页 / 主窗 / 小窗）');
  const SV = read('src/components/StatsView.tsx');
  const CW = read('src/components/ChatWindow.tsx');
  const MC = read('src/components/MiniChat.tsx');
  const RANK = read('src/utils/statsRank.ts');
  ok('D1 StatsView 消费 getUsageSummary 且保留 3s 轮询',
    /api\.getUsageSummary\(\)/.test(SV) && /setInterval\(refresh, 3000\)/.test(SV));
  ok('D2 StatsView 渲染 5 类来源 + 未归属 + 已归档桶',
    /data-usage-source=\{source\}/.test(SV) &&
    /data-usage-bucket="unattributed"/.test(SV) &&
    /data-usage-bucket="archived"/.test(SV));
  ok('D3 StatsView 模型榜含「含已归档历史」累计口径标识',
    /data-usage-cumulative="modelRank"/.test(SV) && /usage\.modelRankCumulative/.test(SV));
  ok('D4 StatsView 全局展示值来自 summary.global.tokens', /summary\?\.global\?\.tokens/.test(SV));
  for (const [name, code] of [['ChatWindow', CW], ['MiniChat', MC]]) {
    ok(`D5 ${name} 接入 formatUsageBadge + usageInfo + 三态切换`,
      /formatUsageBadge\(/.test(code) && /usageInfo=\{usageInfoFor\(m\)\}/.test(code) &&
      /nextTokenMode\(m\)/.test(code) && /data-usage-source=\{usageInfo\.source\}/.test(code));
    ok(`D6 ${name} 账本同源刷新（getUsageSummary + getUsageList + 3s）`,
      /api\.getUsageSummary\(\)/.test(code) && /api\.getUsageList\(/.test(code) &&
      /setInterval\(refreshUsage, 3000\)/.test(code));
  }
  ok('D8 ChatWindow 删除聊天确认弹窗含归档口径说明',
    /usage\.deleteArchiveHint/.test(CW) && /api\.showConfirm!\(confirmText\)/.test(CW));
  ok('D7 statsRank 排序口径未被破坏（token 降序 + 名称 A→Z + <10% 并入其它）',
    /sortByTokensDesc/.test(RANK) && /OTHER_THRESHOLD = 0\.1/.test(RANK) && /return byName\(a, b\)/.test(RANK));

  section('E. 证伪变异（注入 estimated 去标识 + missing 填 0 → 必须判红）');
  const beforeEst = "  if (source === 'estimated') return `~${count}（${usageSourceLabel('estimated', t)}）`;";
  const beforeMiss = "  if (source === 'missing') return '—';";
  if (!SOURCE.includes(beforeEst) || !SOURCE.includes(beforeMiss)) {
    ok('E0 变异注入锚点存在', false, 'tokenFormat.ts 结构与预期不符，闸门不可信');
  } else {
    const mutated = SOURCE
      .replace(beforeEst, '  if (source === \'estimated\') return count;')
      .replace(beforeMiss, "  if (source === 'missing') return '0';");
    const { mod: MB, work: mutWork } = await transpile(mutated, 'mutant');
    try {
      const mat = runMatrix(MB, 'mutant');
      ok('E0 变异注入锚点存在', true);
      ok('E1 变异体 estimated 断言判红（估算标识确实被检验）', mat.miss >= 30, `变异差异 ${mat.miss} 条`);
      ok('E2 变异体 missing 断言判红（— 确实被检验）',
        MODES.every((m) => MB.formatUsageBadge(TOKENS, 'missing', m, zhT) !== '—'));
      ok('E3 正常版全绿且变异版全红（闸门具可证伪性）', matrix.miss === 0 && mat.miss > 0);
    } finally {
      rmSync(mutWork, { recursive: true, force: true });
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
if (failures.length) {
  console.log('\n失败项：');
  failures.forEach((f) => console.log('  ' + f));
}
process.exit(fail === 0 ? 0 : 1);
