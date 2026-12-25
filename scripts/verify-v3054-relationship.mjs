#!/usr/bin/env node
/**
 * verify-v3054-relationship.mjs — v3.0.54 Bug 1 行为级实证：
 * 「关系值面板 → 让 AI 重新判定关系」在 bondSnapshot 与当前聊天快照一致时仍无条件进入 AI 判定。
 *
 * 不是静态 grep：直接从 electron/main.ts 抽取真实 `relationship:trigger` handler 与
 * `computeChatSnapshot` 函数体、从 src/builtinIds.ts 抽取真实 `isTutorChatId`，
 * 用 esbuild 真转译 TypeScript 后在沙箱中执行，注入受控 dm / requestRelationshipAndMoments 桩，
 * 断言手动触发：
 *   1. 同条件 role.bondSnapshot === computeChatSnapshot(...) 下不返回 noNewContent，
 *      且 requestRelationshipAndMoments 以 { force:true, doMoments:false, doRelationship:true } 被调用；
 *   2. 成功后仍保留 dm.updateRole(roleId, { bondSnapshot: sig }) 快照更新；
 *   3. 小念 isTutorChatId 禁用拦截仍在（不调用 AI，返回 tutor_feature_disabled）；
 *   4. withMoments=true, doRelationship=false（朋友圈单独生成）与异常路径行为正确。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { transformSync } from 'esbuild';
import vm from 'node:vm';

const ROOT = resolve(import.meta.dirname, '..');
const readLocal = (p) => readFileSync(resolve(ROOT, p), 'utf8').replace(/\r/g, '');

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

/** 从源码按大括号配对抽取函数体（真源码，非复制粘贴） */
const extractBalanced = (src, startIdx, openChar = '{', closeChar = '}') => {
  let depth = 0, i = startIdx;
  for (; i < src.length; i++) {
    if (src[i] === openChar) depth++;
    else if (src[i] === closeChar) {
      depth--;
      if (depth === 0) return src.slice(startIdx, i + 1);
    }
  }
  throw new Error(`抽取失败：未找到配对的 ${closeChar}（起点 ${startIdx}）`);
};

const mainSrc = readLocal('electron/main.ts');
const idsSrc = readLocal('src/builtinIds.ts');

// 1) 抽取真实 relationship:trigger handler
const triggerMarker = "ipcMain.handle('relationship:trigger',";
const triggerStart = mainSrc.indexOf(triggerMarker);
if (triggerStart < 0) throw new Error('未找到 relationship:trigger handler');
const handlerArrowStart = mainSrc.indexOf('async (', triggerStart);
const handlerBodyStart = mainSrc.indexOf('{', handlerArrowStart);
const handlerBody = extractBalanced(mainSrc, handlerBodyStart);
const handlerExpr = mainSrc.slice(handlerArrowStart, handlerBodyStart + 1) + handlerBody.slice(1, -1) + '}';
const handlerJs = transformSync(`module.exports = ${handlerExpr};`, { loader: 'ts', format: 'cjs' }).code;

// 2) 抽取真实 computeChatSnapshot
const snapMarker = 'function computeChatSnapshot(';
const snapStart = mainSrc.indexOf(snapMarker);
if (snapStart < 0) throw new Error('未找到 computeChatSnapshot');
const snapBodyStart = mainSrc.indexOf('{', snapStart);
const snapFn = mainSrc.slice(snapStart, snapBodyStart + 1) + extractBalanced(mainSrc, snapBodyStart).slice(1);
const snapJs = transformSync(snapFn + '\nmodule.exports = computeChatSnapshot;', { loader: 'ts', format: 'cjs' }).code;

// 3) 抽取真实 isTutorChatId（含 TUTOR_ROLE_ID）
const tutorJs = transformSync(idsSrc + '\nmodule.exports = { isTutorChatId, TUTOR_ROLE_ID };', { loader: 'ts', format: 'cjs' }).code;

const sandbox = { module: { exports: {} }, exports: {} };
vm.runInNewContext(tutorJs, sandbox);
const { isTutorChatId, TUTOR_ROLE_ID } = sandbox.module.exports;
const snapSandbox = { module: { exports: {} }, exports: {} };
snapSandbox.dm = { getMessages: () => [{ id: 1, content: '你好，千代' }, { id: 2, content: '今天过得怎么样？' }] };
vm.runInNewContext(snapJs, snapSandbox);
const computeChatSnapshot = snapSandbox.module.exports;

console.log('\n=== 源码契约 ===');
ok('relationship:trigger handler 源码含手动触发逻辑、不含 noNewContent 快照守卫',
  handlerBody.includes('requestRelationshipAndMoments') &&
  !handlerBody.includes('noNewContent: true') && !handlerBody.includes('role.bondSnapshot === sig'));
ok('computeChatSnapshot 仍被 handler 用于成功后更新 bondSnapshot',
  handlerBody.includes('dm.updateRole(roleId, { bondSnapshot: sig })'));
ok('真实 isTutorChatId 识别教学小念 id', isTutorChatId(TUTOR_ROLE_ID) === true && isTutorChatId('chiyo') === false);

// 4) 注入受控桩，真实运行 handler
const calls = [];
const updates = [];
const mockDm = {
  getRole: (id) => mockDm._roles[id],
  updateRole: (id, patch) => { updates.push({ id, patch }); Object.assign(mockDm._roles[id], patch); },
  _roles: {},
};
const requestRelationshipAndMoments = async (chatType, chatId, roleId, opts) => {
  calls.push({ chatType, chatId, roleId, opts });
  return { ok: true, moments: opts.doMoments ? 1 : 0, aiCalled: true };
};
const hSandbox = {
  module: { exports: {} },
  exports: {},
  ipcMain: { handle: () => {} },
  dm: mockDm,
  isTutorChatId,
  computeChatSnapshot,
  requestRelationshipAndMoments,
};
vm.runInNewContext(handlerJs, hSandbox);
const trigger = hSandbox.module.exports;

console.log('\n=== 行为级实证（同条件 bondSnapshot === computeChatSnapshot） ===');
const sig = computeChatSnapshot('single', 'chiyo');
mockDm._roles.chiyo = { id: 'chiyo', bond: 42, bondSnapshot: sig };
const r1 = await trigger(null, 'single', 'chiyo', 'chiyo', false, true);
ok('快照一致时手动判定仍进入 AI（不返回 noNewContent）',
  r1.ok === true && r1.aiCalled === true && !('noNewContent' in r1), JSON.stringify(r1));
ok('手动判定调用参数 force:true / doMoments:false / doRelationship:true',
  calls.length === 1 && calls[0].opts.force === true && calls[0].opts.doMoments === false && calls[0].opts.doRelationship === true,
  JSON.stringify(calls[0]?.opts));
ok('成功后仍更新 bondSnapshot 快照字段',
  updates.length === 1 && updates[0].id === 'chiyo' && updates[0].patch.bondSnapshot === sig,
  JSON.stringify(updates));

// 再点一次（快照已写入且无新消息）—— 连续手动点击也必须每次都调 AI
const r2 = await trigger(null, 'single', 'chiyo', 'chiyo', false, true);
ok('连续第二次点击（快照仍一致）依旧调用 AI',
  r2.ok === true && r2.aiCalled === true && calls.length === 2, JSON.stringify(r2));

// 朋友圈单独生成（doRelationship=false）
calls.length = 0; updates.length = 0;
const r3 = await trigger(null, 'single', 'chiyo', 'chiyo', true, false);
ok('朋友圈单独生成走 doMoments:true / doRelationship:true=false 且不更新 bondSnapshot',
  r3.ok === true && calls.length === 1 && calls[0].opts.doMoments === true &&
  calls[0].opts.doRelationship === false && updates.length === 0, JSON.stringify(calls[0]?.opts));

// 小念禁用拦截仍在
calls.length = 0; updates.length = 0;
const r4 = await trigger(null, 'single', TUTOR_ROLE_ID, 'chiyo', false, true);
ok('小念 chatId 禁用拦截仍在（不调用 AI，返回 tutor_feature_disabled）',
  r4.ok === false && r4.error === 'tutor_feature_disabled' && calls.length === 0, JSON.stringify(r4));
// 小念聊天允许手动时刻（doRelationship=false）
const r5 = await trigger(null, 'single', TUTOR_ROLE_ID, 'chiyo', true, false);
ok('小念聊天 doRelationship=false 的手动时刻不被拦截',
  r5.ok === true && calls.length === 1 && calls[0].opts.doMoments === true, JSON.stringify(r5));

// 角色不存在与 AI 异常路径
const r6 = await trigger(null, 'single', 'chiyo', 'not-exist', false, true);
ok('角色不存在返回 ok:false 且不调用 AI', r6.ok === false && r6.error === '角色不存在', JSON.stringify(r6));
calls.length = 0;
const savedReq = hSandbox.requestRelationshipAndMoments;
hSandbox.requestRelationshipAndMoments = async () => { throw new Error('AI 超时'); };
const r7 = await trigger(null, 'single', 'chiyo', 'chiyo', false, true);
ok('AI 异常被 catch 为 ok:false 并带错误文本', r7.ok === false && String(r7.error).includes('AI 超时'), JSON.stringify(r7));
hSandbox.requestRelationshipAndMoments = savedReq;

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
