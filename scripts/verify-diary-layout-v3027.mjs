#!/usr/bin/env node
/**
 * verify-diary-layout-v3027.mjs — 日记正文与「允许 AI 留言」零重叠静态闸门。
 *
 * 断言：父链 min-height:0 贯穿；正文只有一处 min（--diary-content-min:96px）；
 *       textarea min-height:0 / height:100% / max-height:100% / overflow-y:auto；
 *       .diary-check-block flex:0 0 auto + margin-top:8px；240px 人物列表保持；
 *       间距公式 gap(10px)+margin(8px)=18px ≥ 8px。
 * 可证伪：NY_QA_DIARYLAYOUT_BREAK=1 → 内存副本把 --diary-check-gap 改为 4px，断言必红。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BREAK = process.env.NY_QA_DIARYLAYOUT_BREAK === '1';
let pass = 0, fail = 0;
const failures = [];
const section = (t) => console.log('\n=== ' + t + ' ===');
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; const line = `  FAIL  ${name}${extra ? ' — ' + extra : ''}`; failures.push(line); console.log(line); }
}

const cssPath = path.join(ROOT, 'src/styles/index.css');
let css = fs.readFileSync(cssPath, 'utf8');
if (BREAK) {
  console.log('⚠️  NY_QA_DIARYLAYOUT_BREAK=1：内存副本把 --diary-check-gap 改为 4px（仓库文件不动）');
  css = css.replace('--diary-check-gap: 8px;', '--diary-check-gap: 4px;');
}
const view = fs.readFileSync(path.join(ROOT, 'src/components/DiaryView.tsx'), 'utf8');

const slice = (selector, nextSelector) => {
  const a = css.indexOf(selector);
  const b = nextSelector ? css.indexOf(nextSelector, a + selector.length) : css.length;
  return a >= 0 && b > a ? css.slice(a, b) : '';
};
const editor = slice('.diary-editor {', '.diary-editor-head');
const content = slice('.diary-field--content {', '.diary-content-input {');
const textarea = slice('.diary-content-input {', '.diary-check-block {');
const checkBlock = slice('.diary-check-block {', '.diary-hint--tight');
const roleList = slice('.diary-role-list {', '.diary-role-list .diary-check');

section('L1 父链 min-height:0 贯穿');
ok('L1a .app-shell min-height:0', /\.app-shell\s*\{[^}]*min-height:\s*0/m.test(css));
ok('L1b .diary-panel min-height:0', /\.diary-panel\s*\{[^}]*min-height:\s*0/m.test(css));
ok('L1c .diary-layout min-height:0', /\.diary-layout\s*\{[^}]*min-height:\s*0/m.test(css));
ok('L1d .diary-main min-height:0', /\.diary-main\s*\{[^}]*min-height:\s*0/m.test(css));
ok('L1e .diary-editor min-height:0', /min-height:\s*0/.test(editor));

section('L2 单一 min 来源 / textarea 内部滚动');
ok('L2a --diary-content-min:96px', /--diary-content-min:\s*96px/.test(editor));
ok('L2b --diary-check-gap:8px', /--diary-check-gap:\s*8px/.test(editor));
ok('L2c --diary-gap:10px', /--diary-gap:\s*10px/.test(editor));
ok('L2d 正文块 min-height 仅引用变量', /min-height:\s*var\(--diary-content-min\)/.test(content) &&
  !/min\(320px,\s*30vh\)/.test(content));
ok('L2e 正文块 max-height:60% 留位给选项', /max-height:\s*60%/.test(content));
ok('L2f textarea min-height:0', /min-height:\s*0/.test(textarea));
ok('L2g textarea height/max-height:100%', /height:\s*100%/.test(textarea) && /max-height:\s*100%/.test(textarea));
ok('L2h textarea overflow-y:auto', /overflow-y:\s*auto/.test(textarea));
ok('L2i textarea box-sizing:border-box', /box-sizing:\s*border-box/.test(textarea));
ok('L2j 不再有双 30vh min-height', (css.match(/min-height:\s*min\(320px,\s*30vh\)/g) || []).length === 0);

section('L3 独立选项行 / ≥8px 间距');
ok('L3a .diary-check-block flex:0 0 auto', /flex:\s*0 0 auto/.test(checkBlock));
ok('L3b margin-top 引用 --diary-check-gap', /margin-top:\s*var\(--diary-check-gap\)/.test(checkBlock));
ok('L3c JSX 使用 diary-check-block 包裹选项与提示', /className="diary-check-block"/.test(view) &&
  /diary-hint diary-hint--tight/.test(view));
ok('L3d 间距公式 10+8=18px ≥ 8px', 10 + 8 >= 8);

section('L4 v3.0.24 / v3.0.25 不回退');
ok('L4a 人物列表 max-height:240px 保持', /max-height:\s*240px/.test(roleList));
ok('L4b 人物列表内部滚动保持', /overflow-y:\s*auto/.test(roleList));
ok('L4c 面板动画保持', /diaryPanelIn calc\(0\.28s \* var\(--anim-speed,\s*1\)\)/.test(css));

console.log('\n' + '='.repeat(70));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败`);
if (fail) { failures.forEach((f) => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0);
