/**
 * v3.0.68 闸门：气泡冗余文字抑制 + 气泡翻转定位修复 + 请求队列气泡遮挡修复 + 全量线性缩回 + 动画总控覆盖。
 * 行为级：从真实 ThemeTooltip.tsx 提取 isRedundantTooltipText / computeTooltipPosition 真跑；
 * 静态：扫描 index.css / character.css 全部动画选择器是否登记 animControl、全部缩回是否 linear。
 * 用法：node scripts/verify-v3068-fixes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf-8').replace(/\r/g, '');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name); console.log('  FAIL  ' + name + (extra ? '  <<< ' + String(extra).slice(0, 240) : '')); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

// ===== 提取真实 TSX 纯函数 =====
const tooltipSrc = read('src/components/ThemeTooltip.tsx');
const a0 = tooltipSrc.indexOf('export function isRedundantTooltipText');
const a1 = tooltipSrc.indexOf('export function computeTooltipPosition');
const a2 = tooltipSrc.indexOf('\nconst TitleTooltipHost', a1);
const typeStubs = `
type TooltipPlacement='bottom'|'top'|'left'|'right';
type TooltipZone='LEFT_NAV'|'TOP_TOOLBAR'|'BOTTOM_TOOLBAR'|'RIGHT_PANEL'|'DEFAULT';
interface AnchorRect{left:number;top:number;bottom:number;width:number;height:number;}
interface ObstacleRect{left:number;top:number;right:number;bottom:number;}
const TOOLTIP_GAP=8;const TOOLTIP_EDGE=8;
const ZONE_PRIORITY:Record<TooltipZone,TooltipPlacement[]>={LEFT_NAV:['right','left','top','bottom'],TOP_TOOLBAR:['bottom','top','left','right'],BOTTOM_TOOLBAR:['top','bottom','left','right'],RIGHT_PANEL:['left','right','top','bottom'],DEFAULT:['bottom','top','left','right']};
`;
const js = ts.transpileModule(typeStubs + tooltipSrc.slice(a0, a2), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
const helpers = new Function('exports', `${js}\nreturn { isRedundantTooltipText, computeTooltipPosition };`)({});

// ===== A. 冗余气泡判定 =====
section('A. 气泡文字 = 控件文字 → 抑制（删除）');
const R = helpers.isRedundantTooltipText;
ok('完全相同 → 冗余', R('删除', '删除') === true);
ok('带 emoji/空白装饰的控件文字与气泡相同 → 冗余', R(' 🧩 跟随人物（或默认）模型 ', '跟随人物（或默认）模型') === true);
ok('预设按钮「沉浸」vs 气泡「沉浸」→ 冗余', R('沉浸', '沉浸') === true);
ok('符号按钮「✕」vs 气泡「清空」→ 不冗余（保留）', R('✕', '清空') === false);
ok('「×」vs「移除该条件」→ 不冗余（保留）', R('×', '移除该条件') === false);
ok('「导入并编辑」vs 更长的解释气泡 → 不冗余', R('导入并编辑', '导入并编辑 — 没有可编辑项') === false);
ok('空文本不误判', R('', '随便') === false && R('随便', '') === false);
ok('ThemeTooltip.schedule 调用 isRedundantTooltipText 并直接 hide()', /const ownText = \(el\.innerText \?\? el\.textContent \?\? ''\)\.trim\(\);/.test(tooltipSrc) && /if \(!truncated && isRedundantTooltipText\(ownText, text\)\) \{ hide\(\); return; \}/.test(tooltipSrc));
ok('截断（省略号）文本不抑制气泡（保留看全文价值）', /const truncated = el\.scrollWidth > el\.clientWidth \+ 1 \|\| el\.scrollHeight > el\.clientHeight \+ 1;/.test(tooltipSrc));
ok('ComboBox 选项 / 角色勾选 label / 统计用量 chip / 点赞收藏按钮 的重复气泡已静态删除',
  !read('src/components/ComboBox.tsx').includes('data-custom-title={m}') &&
  !read('src/components/DiaryView.tsx').includes('className="diary-check" data-custom-title={r.name}') &&
  !read('src/components/Settings.tsx').includes('className="diary-check" data-custom-title={role.name}') &&
  !read('src/components/StatsView.tsx').includes('data-custom-title={usageSourceLabel(source, t)}') &&
  !read('src/components/MomentsView.tsx').includes("data-custom-title={t('moments.like')}") &&
  !read('src/components/MomentsView.tsx').includes("data-custom-title={t('moments.favorite')}"));
const mp = read('src/components/ModelPresetSelector.tsx');
ok('ModelPresetSelector 预设按钮已删除与按钮文字相同的冗余气泡', !mp.includes('data-custom-title={t(preset.nameKey)}'));

// ===== B. 气泡定位翻转修复（其他操作·跟随人物模型行）=====
section('B. 气泡定位：放不下就真翻转，不再钳到锚点上');
const C = helpers.computeTooltipPosition;
const overlap = (x, y, w, h, an) =>
  x < an.left + an.width && x + w > an.left && y < an.bottom && y + h > an.top;
// 复现场景：菜单/弹层靠近窗口底部的行（锚点底部 588，视口高 600，气泡高 44）
const nearBottom = { left: 300, top: 560, bottom: 588, width: 120, height: 28 };
const r1 = C(nearBottom, 220, 44, 800, 600, [], 'DEFAULT');
ok('底部放不下 → 翻到锚点上方（placement=top）且不盖锚点',
  r1.placement === 'top' && r1.y + 44 <= nearBottom.top && !overlap(r1.x, r1.y, 220, 44, nearBottom),
  JSON.stringify(r1));
ok('底部翻转后仍与锚点保持 8px 间距、水平居中', nearBottom.top - (r1.y + 44) === 8 && r1.x === 250, JSON.stringify(r1));
// 顶部：正常向下弹出
const nearTop = { left: 300, top: 2, bottom: 30, width: 120, height: 28 };
const r2 = C(nearTop, 220, 44, 800, 600, [], 'DEFAULT');
ok('顶部放得下 → 保持下方弹出（placement=bottom）', r2.placement === 'bottom' && r2.y === 38, JSON.stringify(r2));
// 左右越界：只做垂直于弹出方向的居中钳制
const nearLeft = { left: 4, top: 200, bottom: 228, width: 80, height: 28 };
const r3 = C(nearLeft, 220, 44, 800, 600, [], 'DEFAULT');
ok('锚点贴左缘：仍向下弹出并水平钳进视口（不误翻）', r3.placement === 'bottom' && r3.x === 8 && r3.y === 236, JSON.stringify(r3));
// 正常中部
const mid = { left: 350, top: 280, bottom: 308, width: 100, height: 28 };
const r4 = C(mid, 200, 40, 800, 600, [], 'DEFAULT');
ok('中部正常：下方居中', r4.placement === 'bottom' && r4.x === 300 && r4.y === 316, JSON.stringify(r4));
// 极端小视口：所有方向都放不下 → 钳制兜底仍保证视口内可见
const tiny = C({ left: 40, top: 60, bottom: 80, width: 40, height: 20 }, 300, 200, 360, 240, [], 'DEFAULT');
ok('极端小视口 → 钳制兜底仍在视口内', tiny.x >= 8 && tiny.y >= 8 && tiny.x + 300 <= 352 && tiny.y + 200 <= 232, JSON.stringify(tiny));
ok('源码使用「先试原始几何，放不下换方向，全不行才钳制」而非先钳制再判 fits',
  tooltipSrc.includes('placeFor') && tooltipSrc.includes('for (const p of order)') && tooltipSrc.includes('coversAnchor') && !tooltipSrc.includes('const fits ='));

// ===== C. 请求队列气泡不遮挡面板 =====
section('C. 请求队列图标气泡：面板展开时不显示');
const qd = read('src/components/QueueDock.tsx');
ok('QueueDock 图标气泡按 expanded 条件显示（展开→undefined）', qd.includes("data-custom-title={expanded ? undefined : t('queue.dockTip')}"));
ok('不存在无条件给图标挂 dockTip 的写法', !/data-custom-title=\{t\('queue\.dockTip'\)\}/.test(qd));
ok('面板展开/收起均为 linear 过渡（淡入/缩回对称）',
  /\.queue-dock-panel\.expanded\s*\{[^}]*transform calc\(0\.2s \* var\(--anim-speed, 1\)\) linear/.test(read('src/styles/index.css')));

// ===== D. 全量线性缩回 =====
section('D. 全量气泡缩回线性审计');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
function cssRules(css) {
  const nc = stripComments(css);
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(nc))) out.push({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] });
  return out;
}
const mainCss = read('src/styles/index.css');
const charCss = read('src/styles/character.css');
const mainRules = cssRules(mainCss);
const charRules = cssRules(charCss);
const leavingRules = [...mainRules, ...charRules].filter((r) => /\.leaving|\.closing/.test(r.sel) && /(animation|transition)\s*:/.test(r.body) && !/anim-off|data-anim-off/.test(r.sel) && !/transition:\s*none/.test(r.body));
const nonLinearLeaving = leavingRules.filter((r) => !/linear/.test(r.body));
ok(`全部 .leaving/.closing 缩回规则均使用 linear（共 ${leavingRules.length} 条）`, leavingRules.length >= 15 && nonLinearLeaving.length === 0,
  nonLinearLeaving.map((r) => r.sel).join(' | '));
const outUses = [...mainRules, ...charRules].filter((r) => /popupLinearOut/.test(r.body));
ok('所有 popupLinearOut 使用点都带 linear（无裸 ease）', outUses.length > 0 && outUses.every((r) => /linear/.test(r.body)));
for (const [name, sel] of [['.theme-tooltip', '气泡宿主'], ['.hint-tip', '「!」说明气泡'], ['.select-menu-tip', '下拉说明气泡'], ['.stats-pie-tip', '统计饼图气泡'], ['.queue-dock-panel', '请求队列面板']]) {
  const hasEntry = mainRules.some((r) => r.sel.includes(name) && /(animation|transition)\s*:/.test(r.body) && /linear/.test(r.body));
  const hasExit = name === '.queue-dock-panel'
    ? mainRules.some((r) => r.sel.includes('.queue-dock-panel.expanded') && /linear/.test(r.body)) && mainRules.some((r) => r.sel.includes('.queue-dock-panel') && /linear/.test(r.body))
    : leavingRules.some((r) => r.sel.includes(name) && /linear/.test(r.body));
  ok(`${name}（${sel}）弹出/缩回均 linear`, hasEntry && hasExit);
}
ok('useRetract 缩回时长按时长基准线性计时（无缓动）',
  read('src/hooks/useRetract.ts').includes('scaledRetractMs(durationMs)'));
ok('桌面角色悬停名牌 .dc-name 改线性过渡并随速度变量', /\.dc-name\s*\{[\s\S]*?transition:\s*opacity calc\(0\.2s \* var\(--anim-speed, 1\)\) linear/.test(charCss));

// ===== E. 动画总控覆盖审计 =====
section('E. 所有动画可被设置里的动画总控控制');
const animCtl = read('src/utils/animControl.ts');
function unregistered(ruleList, cssLabel) {
  const miss = [];
  for (const r of ruleList) {
    if (!/(animation|transition)\s*:/.test(r.body)) continue;
    if (/@keyframes/.test(r.sel) || /anim-off|data-anim-off|reduced-motion|\[data-anim-pergroup/.test(r.sel)) continue;
    if (/theme-snap|ny-radius-live/.test(r.sel)) continue; // 快照帧/圆角滑杆瞬时预览刻意临时关过渡，非动画
    if (/stream-char|pseudo-char/.test(r.sel)) continue; // 流式恒开豁免
    const classes = [...r.sel.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
    if (!classes.length) continue;
    if (!classes.some((c) => animCtl.includes(`'.${c}'`) || animCtl.includes(`.${c}`))) miss.push(`${cssLabel}: ${r.sel}`);
  }
  return miss;
}
const missMain = unregistered(mainRules, 'index.css');
const missChar = unregistered(charRules, 'character.css');
ok('index.css 全部带动画选择器均登记 animControl（仅 theme-snap / ny-radius-live 快照帧豁免）', missMain.length === 0, missMain.slice(0, 6).join(' | '));
ok('character.css 全部带动画选择器均登记 animControl', missChar.length === 0, missChar.slice(0, 6).join(' | '));
const charGroup = animCtl.slice(animCtl.indexOf("id: 'character'"), animCtl.indexOf("id: 'diary'"));
ok('占位角色内联过渡类 .dc-body-group / .dc-arm / .dc-name 登记进 character 分组（主窗+角色窗）',
  /selectors: \[[^\]]*'\.dc-body-group'[^\]]*'\.dc-arm'[^\]]*'\.dc-name'/.test(charGroup) &&
  /character: \[[^\]]*'\.dc-body-group'[^\]]*'\.dc-arm'[^\]]*'\.dc-name'/.test(charGroup));
ok('character.css 的 anim-off / data-anim-off 兜底列表含 .dc-body-group / .dc-arm / .dc-name',
  /html\.anim-off \.dc-body-group,\s*html\.anim-off \.dc-arm,\s*html\.anim-off \.dc-name,/.test(charCss) &&
  /html\[data-anim-off~='character'\] \.dc-body-group,\s*html\[data-anim-off~='character'\] \.dc-arm,\s*html\[data-anim-off~='character'\] \.dc-name\s*\{/.test(charCss));
// 内联 transition 审计：所有 tsx 内联 transition 必须自带 animOn/门禁，或属于已登记类（PlaceholderCharacter）
const inlineHits = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); }
    else if (e.name.endsWith('.tsx') && !p.endsWith('PlaceholderCharacter.tsx')) {
      const s = fs.readFileSync(p, 'utf-8');
      const re = /transition:\s*(?:'|`)([^'`]+)(?:'|`)/g;
      let m;
      while ((m = re.exec(s))) {
        if (/^none$/.test(m[1].trim())) continue;
        const line = s.slice(Math.max(0, m.index - 220), m.index);
        if (!/animOn|isGroupEnabled|getAnimSpeed/.test(line)) inlineHits.push(path.relative(ROOT, p) + ': ' + m[1].slice(0, 40));
      }
    }
  }
}
walk(path.join(ROOT, 'src'));
ok('其余 tsx 内联 transition 全部由动画总控门控（animOn / isGroupEnabled）', inlineHits.length === 0, inlineHits.slice(0, 5).join(' | '));

// ===== F. 版本 / 文档 =====
section('F. 版本与文档同步');
ok('package.json 版本 ≥ 3.0.68', /^3\.0\.(6[89]|[7-9]\d)$/.test(JSON.parse(read('package.json')).version));
ok('版本更新记录 / 使用说明 含 v3.0.68 记录', read('版本更新记录.md').includes('v3.0.68') && read('使用说明.md').includes('v3.0.68'));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
