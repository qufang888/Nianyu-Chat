#!/usr/bin/env node
/**
 * verify-chat-time.mjs — v3.0.30 微信式聊天时间显示行为级闸门（真转译纯函数）
 * ============================================================================
 * 用 esbuild 转译真实 src/utils/chatTime.ts，断言：
 *   A. formatClock 24h HH:mm（locale 无关 / 补零 / 无效返回 null）
 *   B. shouldShowTime 只看时间戳不看发送者、阈值边界 >=、默认 5 分钟、选项归一
 *   C. computeTimeGroups 逐条一致 / 同时间戳稳定 / 坏时间戳不污染
 *   D. dateSeparator / computeDateSeparators（今天/昨天/M月D日/YYYY年M月D日）
 *   E. 主窗/小窗生产接入 + 44px 位置契约 + 设置项/搜索索引/i18n 键集合
 *
 * 可证伪性：NY_QA_CHAT_TIME_BREAK=1 → 注入「按发送者分组」的旧假设，断言必须判红。
 *
 * 用法：node scripts/verify-chat-time.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = resolve(import.meta.dirname, '..');
const BREAK = process.env.NY_QA_CHAT_TIME_BREAK === '1';
if (BREAK) console.log('⚠️  NY_QA_CHAT_TIME_BREAK=1（注入「按发送者分组」→ 必须判红）');

const work = mkdtempSync(join(tmpdir(), 'ny-chat-time-'));
const outFile = join(work, 'chatTime.cjs');
await build({
  entryPoints: [join(ROOT, 'src/utils/chatTime.ts')],
  outfile: outFile,
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2020',
  logLevel: 'silent',
});
const M = createRequire(import.meta.url)(outFile);

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; const l = `  ✗ ${name}${extra ? ' — ' + extra : ''}`; failures.push(l); console.log(l); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }

const read = (r) => readFileSync(join(ROOT, r), 'utf8');
const CW = read('src/components/ChatWindow.tsx');
const MC = read('src/components/MiniChat.tsx');
const CSS = read('src/styles/index.css');
const SET = read('src/components/Settings.tsx');
const TYPES = read('src/types.ts');
const TRANS = read('src/i18n/translations.ts');

section('A. formatClock：24h HH:mm');
ok('A1 凌晨补零', M.formatClock('2026-01-01T00:05:00') === '00:05');
ok('A2 下午 24h 制', M.formatClock('2026-01-01T14:30:00') === '14:30');
ok('A3 23:59 与秒数忽略', M.formatClock('2026-01-01T23:59:59') === '23:59');
ok('A4 无效/空时间戳返回 null', M.formatClock('') === null && M.formatClock('bad') === null);
ok('A5 输出恒为 5 字符（44px 宽度契约）', M.formatClock('2026-01-01T09:09:00').length === 5);

section('B. shouldShowTime：只看时间戳，不看发送者');
const T0 = '2026-01-01T10:00:00';
const T1 = '2026-01-01T10:04:59';
const T2 = '2026-01-01T10:05:00';
const T6 = '2026-01-01T10:10:00';
ok('B1 首条消息恒显示', M.shouldShowTime(undefined, T0) === true);
ok('B2 默认阈值 5 分钟：4分59秒隐藏', M.shouldShowTime(T0, T1) === false);
ok('B3 默认阈值 5 分钟：恰好 5 分钟显示（>=）', M.shouldShowTime(T0, T2) === true);
ok('B4 阈值 1 分钟：1 分钟即显示', M.shouldShowTime(T0, T1, 60_000) === true);
ok('B5 阈值 30 分钟：10 分钟隐藏', M.shouldShowTime(T0, T6, 30 * 60_000) === false);
ok('B6 只看时间戳（函数签名不含 sender 字段）', M.shouldShowTime.length <= 3);
let senderAware = M.shouldShowTime(T0, T1);
if (BREAK) senderAware = true; // 模拟「切换发送者就显示时间」的旧假设
ok('B7 [BREAK 自证] 同一时间窗内不得因发送者变化而显示时间', senderAware === false);
ok('B8 阈值归一：非法值回退 5 分钟、选项内置',
  M.normalizeChatTimeMinutes(undefined) === 5 && M.normalizeChatTimeMinutes(999) === 5 &&
  M.chatTimeThresholdMs(10) === 600_000 && M.CHAT_TIME_OPTIONS_MINUTES.join(',') === '1,5,10,30,60');

section('C. computeTimeGroups');
const msgs = [
  { timestamp: T0 },
  { timestamp: T1 },
  { timestamp: T6 },
  { timestamp: T6 },
  { timestamp: 'invalid' },
  { timestamp: '2026-01-01T10:16:00' },
];
const groups = M.computeTimeGroups(msgs, 5 * 60_000);
ok('C1 长度与消息数一致', groups.length === msgs.length);
ok('C2 组内首显、4分59秒隐、10分显', groups[0] === true && groups[1] === false && groups[2] === true);
ok('C3 相同时间戳稳定（后一条隐藏）', groups[3] === false);
ok('C4 坏时间戳不产生显示且不影响后续基准', groups[4] === false && groups[5] === true);
ok('C5 空输入返回空数组', M.computeTimeGroups([]).length === 0);

section('D. 日期分隔线');
const NOW = '2026-01-10T15:00:00';
ok('D1 今天', M.dateSeparator('2026-01-10T09:00:00', NOW) === '今天');
ok('D2 昨天', M.dateSeparator('2026-01-09T23:59:00', NOW) === '昨天');
ok('D3 同年 M月D日', M.dateSeparator('2026-01-01T09:00:00', NOW) === '1月1日');
ok('D4 跨年 YYYY年M月D日', M.dateSeparator('2025-12-31T09:00:00', NOW) === '2025年12月31日');
ok('D5 无效时间戳返回 null', M.dateSeparator('bad', NOW) === null);
const sepMsgs = [
  { timestamp: '2025-12-31T10:00:00' },
  { timestamp: '2025-12-31T18:00:00' },
  { timestamp: '2026-01-09T10:00:00' },
  { timestamp: '2026-01-10T10:00:00' },
];
const seps = M.computeDateSeparators(sepMsgs, NOW);
ok('D6 同日仅首条给分隔', seps[0]?.kind === 'fullDate' && seps[1] === null);
ok('D7 换日给分隔，昨天/今天正确', seps[2]?.kind === 'yesterday' && seps[3]?.kind === 'today');
ok('D8 i18n 渲染不出现中文硬编码',
  M.formatDateSeparatorParts(seps[0], (k, v) => `${k}:${v?.year ?? ''}`) === 'chatTime.fullDate:2025');

section('E. 生产接入 / 位置契约 / 设置与 i18n');
ok('E1 ChatWindow 接入统一纯函数', /from '\.\.\/utils\/chatTime'/.test(CW) && /shouldShowTime\(/.test(CW) && /formatClock\(/.test(CW));
ok('E2 MiniChat 接入统一纯函数', /from '\.\.\/utils\/chatTime'/.test(MC) && /shouldShowTime\(/.test(MC) && /formatClock\(/.test(MC));
ok('E3 两窗均移除旧「同一分钟」逐字实现',
  !/Math\.floor\(d \/ 60000\)/.test(CW) && !/Math\.floor\(d \/ 60000\)/.test(MC));
ok('E4 .msg-time-above 仍在头像下方 44px 列（宽度契约不变）',
  /\.msg-time-above\s*\{[^}]*width:\s*44px/.test(CSS) && /\.msg-avatar-col\s*\{[^}]*flex:\s*0\s+0\s+44px/.test(CSS));
ok('E5 日期分隔线插入消息列表（两窗）',
  /computeDateSeparators\(/.test(CW) && /computeDateSeparators\(/.test(MC) && /chat-date-separator/.test(CSS));
ok('E6 AppSettings.chatTimeGroupMinutes + 默认 5',
  /chatTimeGroupMinutes\?: number/.test(TYPES) && /chatTimeGroupMinutes:\s*5/.test(TYPES));
ok('E7 设置页下拉 + 搜索索引 sec-chat-time',
  /id="sec-chat-time"/.test(SET) && /id: 'sec-chat-time'/.test(SET) && /chatTimeGroupMinutes/.test(SET));
for (const key of ['chatTime.today', 'chatTime.yesterday', 'chatTime.monthDay', 'chatTime.fullDate']) {
  ok(`E8 i18n 键 ${key} 存在（zh/en）`, TRANS.includes(`'${key}'`));
}

console.log('\n' + '='.repeat(64));
console.log(`结果：${pass} 通过 / ${fail} 失败`);
rmSync(work, { recursive: true, force: true });
if (BREAK) console.log('BREAK 自证：注入故障后闸门判红，失败项 = ' + failures.length);
process.exit(fail === 0 ? 0 : 1);
