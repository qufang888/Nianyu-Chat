#!/usr/bin/env node
/**
 * verify-identity-nickname-v3026.mjs — v3.0.26 Bug 3「切换身份后人物昵称跟着变」闸门。
 *
 * 行为级：从生产源码 electron/main.ts 抽出 selfRoleNamingInstruction 真函数执行，
 * 断言新身份出现在称呼指令中、旧身份被明确排除；再做源码落点断言：
 *   N1 单聊 / 群聊的【对话对象（用户）设定】都带称呼指令
 *   N2 本轮最后一条 user 消息也带称呼指令（防长历史稀释）
 *   N3 sender_name 由 resolveActiveSelfRole 解析（含 chatSelfRoles per-chat 覆盖）
 *   N4 历史消息 sender_name 不被回写（不改写历史）
 *
 * 可证伪：NY_QA_NICKNAME_BREAK=1 → 把指令里的「请以「${selfRole.name}」称呼用户」删掉 → N0/N1 必红。
 * 用法：node scripts/verify-identity-nickname-v3026.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_NICKNAME_BREAK === '1';
const section = (t) => console.log('\n=== ' + t + ' ===');
let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

let mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_NICKNAME_BREAK 已启用：称呼指令被抹掉（闸门应红）');
  mainSrc = mainSrc.replace('请以「${selfRole.name}」称呼用户；', '请以「主人」称呼用户；');
}

section('N0 真函数行为');
const start = mainSrc.indexOf('function selfRoleNamingInstruction(');
const end = mainSrc.indexOf('function buildSystemPrompt(', start);
ok('N0a 生产源码存在 selfRoleNamingInstruction', start >= 0 && end > start);
let fn = null;
if (start >= 0 && end > start) {
  // 生产源码是 TS（参数带类型注解），用 esbuild 转成 JS 后再真执行
  const body = mainSrc.slice(start, end).trim();
  const { transformSync } = await import('esbuild');
  const js = transformSync(`${body}\nexport { selfRoleNamingInstruction };`, { loader: 'ts', format: 'esm' }).code;
  const { pathToFileURL } = await import('node:url');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const tmp = join(mkdtempSync(join(tmpdir(), 'ny-nick-3026-')), 'helper.mjs');
  writeFileSync(tmp, js, 'utf8');
  fn = (await import(pathToFileURL(tmp).href)).selfRoleNamingInstruction;
}
const tip = fn ? fn({ name: '新身份', id: 's2' }) : '';
ok('N0b 指令含当前新身份', tip.includes('新身份'), tip);
ok('N0c 指令明确禁止沿用历史旧称呼', /历史消息里若出现其它名字.*不要再用它称呼/.test(tip), tip);
ok('N0d 无身份时不产出多余 token', fn && fn(undefined) === '' && fn({ name: '' }) === '');

section('N1–N4 落点');
const singleStart = mainSrc.indexOf('function buildMessagesForRole(');
const groupStart = mainSrc.indexOf('function buildGroupMessages(');
const groupEnd = mainSrc.indexOf('function getGroupMemberNames(', groupStart);
const single = mainSrc.slice(singleStart, groupStart);
const group = mainSrc.slice(groupStart, groupEnd);
ok('N1a 单聊身份块含称呼指令', single.includes('【对话对象（用户）设定】') && /b\.push\(selfRoleNamingInstruction\(selfRole\)\)/.test(single));
ok('N1b 群聊身份块含称呼指令', group.includes('【对话对象（用户）设定】') && /b\.push\(selfRoleNamingInstruction\(selfRole\)\)/.test(group));
ok('N2a 单聊最后一轮 user 消息带称呼提醒', /const namingTip = selfRoleNamingInstruction\(selfRole\)/.test(single) && /finalUserContent = `\$\{finalUserContent\}\\n（\$\{namingTip\}）`/.test(single));
ok('N2b 群聊最后一轮 user 消息带称呼提醒', /const groupNamingTip = selfRoleNamingInstruction\(selfRole\)/.test(group) && /last\.content \+= `\\n（\$\{groupNamingTip\}）`/.test(group));
ok('N3a 用户消息 sender_name 取解析后的自我身份', /const selfRole = resolveActiveSelfRole\(settings, p\.chatType, p\.chatId\)/.test(mainSrc) && /sender_name:\s*selfRole\?\.name \|\| '我'/.test(mainSrc));
ok("N3b per-chat 覆盖优先、default 回落全局",
  /settings\.chatSelfRoles\?\.\[`\$\{chatType\}:\$\{chatId\}`\]/.test(mainSrc) &&
  /override === 'none'/.test(mainSrc) && /settings\.currentSelfRoleId/.test(mainSrc));
ok('N4 历史消息 sender_name 未被回写',
  !/m\.sender_name\s*=\s*selfRole/.test(single + group) && !/history\.forEach\([^)]*sender_name/.test(single + group));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
