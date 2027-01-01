#!/usr/bin/env node
/**
 * verify-v3062-floating-ball.cjs — v3.0.62 悬浮球三窗真运行时行为闸门。
 *
 * 悬浮球气泡功能已彻底取消（无 tipWindow / role=tip / .fb-tip / tip IPC），
 * 仅保留球窗、快捷聊天面板窗、右键菜单窗，并在面板底部显示固定提示文字。
 *
 * 验证：
 *   A. 气泡功能移除 + 面板底部提示文字；
 *   B. R1：cursorPoll 抢先置 hoverBall=true 后，DOM mouseenter 仍能展开面板；
 *   C. 四种开闭时序下面板 bounds 逐像素不变，面板/菜单位置变化只发生在越界时；
 *   D. 拖拽中菜单顶边重定位（只动菜单）+ 四角零重叠/方位（初始选址保证，不挪面板）；
 *   E. BUG-2：右键菜单「悬浮球置顶」勾选框在勾选态 ::after opacity=1、14 主题对比度 ≥4.5:1，
 *      未勾选 opacity=0，点击切换后勾号同步变化。
 */
const { app, ipcMain, BrowserWindow, screen } = require('electron');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');

app.on('window-all-closed', (e) => e.preventDefault());
const DM = {
  getSettings: () => ({ theme: 'galaxy', glassEffect: false, floatingBall: { enabled: true, alwaysOnTop: true } }),
  saveSettings: () => {},
  logError: () => {},
};
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === './db' && parent && parent.filename && parent.filename.includes('floatingBall')) {
    return { getDataManager: () => DM };
  }
  return origLoad.apply(this, arguments);
};
const ROOT = path.resolve(__dirname, '..');
const fb = require(path.join(ROOT, 'dist-electron', 'electron', 'floatingBall.js'));

// v3.0.64：Electron 主进程 stdout 被管道消费时，下游提前关闭会抛 EPIPE: broken pipe
// 并弹「A JavaScript error occurred in the main process」错误窗；此处安全吞掉 EPIPE。
const rawLog = console.log.bind(console);
console.log = (...args) => {
  try { rawLog(...args); }
  catch (e) { if (e && e.code === 'EPIPE') return; throw e; }
};
// Windows / Electron（Node 22）下 stdout/stderr 断管的 EPIPE 是异步派发为
// process.stdout / process.stderr 的 'error' 事件，try/catch 捕获不到；
// 必须注册 'error' 监听器，否则下游（如 head/tail）提前关闭会弹主进程错误窗。
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (e) => { if (e && e.code === 'EPIPE') return; throw e; });
}

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const eqRect = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const inWa = (r, wa) => r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const winOf = (role) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`role=${role}`));
const ballRealOf = (b) => ({ x: b.x + 4, y: b.y + 4, width: 60, height: 60 });
const panelOpaqueOf = (p) => ({ x: p.x + 14, y: p.y + 14, width: p.width - 28, height: p.height - 28 });
const centerDist = (r, b) => Math.hypot(r.x + r.width / 2 - (b.x + 34), r.y + r.height / 2 - (b.y + 34));
/** 面板方位唯一真源（v3.0.65：近角固定布局 + 其余 calcPanelDir() 边界翻转）的测试侧镜像 */
function expectedPanel(b, wa) {
  if (fb.isCornerBall(b.x, b.y, wa)) return fb.calcCornerPanelRect(b.x, b.y, wa);
  const bx = b.x, by = b.y;
  let h = bx + 34 <= wa.x + wa.width / 2 ? 'right' : 'left';
  let v = by + 34 <= wa.y + wa.height / 2 ? 'down' : 'up';
  const rightOk = bx + 62 + 320 <= wa.x + wa.width;
  const leftOk = bx - 304 >= wa.x;
  const downOk = by + 62 + 460 <= wa.y + wa.height;
  const upOk = by - 454 >= wa.y;
  if (h === 'right' && !rightOk && leftOk) h = 'left';
  else if (h === 'left' && !leftOk && rightOk) h = 'right';
  if (v === 'down' && !downOk && upOk) v = 'up';
  else if (v === 'up' && !upOk && downOk) v = 'down';
  return { x: Math.round(bx + (h === 'right' ? 62 : -304)), y: Math.round(by + (v === 'down' ? 62 : -454)), width: 320, height: 460 };
}
const orientations = (p, m, b) => ({
  panelAbove: p.y + p.height <= b.y + 16 && p.y + p.height / 2 < b.y + 34,
  panelBelow: p.y >= b.y + 52 && p.y + p.height / 2 > b.y + 34,
  panelLeft: p.x + p.width <= b.x + 20,
  panelRight: p.x >= b.x + 48,
  menuLeft: m.x + m.width <= b.x + 16 && m.x + m.width / 2 < b.x + 34,
  menuRight: m.x >= b.x + 52 && m.x + m.width / 2 > b.x + 34,
  menuAbove: m.y + m.height <= b.y + 16,
  menuBelow: m.y >= b.y + 52,
});
/** WCAG 2.x 对比度（解析 getComputedStyle 的 rgb(...) / #hex） */
function contrast(cssA, cssB) {
  const parse = (s) => {
    const m = String(s || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    const h = String(s || '').trim().replace('#', '');
    if (h.length === 3) return h.split('').map((c) => parseInt(c + c, 16));
    if (h.length === 6) return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return null;
  };
  const a = parse(cssA), b = parse(cssB);
  if (!a || !b) return null;
  const lum = (c) => {
    const v = c.map((n) => { const x = n / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const sent = [];
app.on('browser-window-created', (_e, win) => {
  const orig = win.webContents.send.bind(win.webContents);
  win.webContents.send = (ch, ...args) => {
    sent.push({ role: (win.webContents.getURL().split('role=')[1] || '?').split('&')[0], ch, args });
    return orig(ch, ...args);
  };
});
const count = (ch) => sent.filter((s) => s.ch === ch).length;
const resetSent = () => { sent.length = 0; };

async function main() {
  await app.whenReady();
  for (const [ch, val] of [['settings:get', DM.getSettings()], ['chats:list', []], ['font:list', []]]) {
    if (!ipcMain.listenerCount(ch)) ipcMain.handle(ch, () => val);
  }
  fb.registerBallIPC();
  fb.createFloatingBall();
  fb.setBallMainWindow(new BrowserWindow({ show: false, webPreferences: { contextIsolation: true } }));
  // 就绪轮询替代固定 sleep(900)，避免慢机三窗未就绪导致偶发 exit 2
  let ball = null, menu = null, panel = null;
  for (let i = 0; i < 60; i++) {
    ball = winOf('ball');
    menu = winOf('menu');
    panel = winOf('panel');
    if (ball && menu && panel) break;
    await sleep(50);
  }
  if (!ball || !menu || !panel || winOf('tip')) {
    console.error('三窗未就绪或残留 tip 窗'); app.exit(2); return;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const b0 = ball.getBounds();
  const cursor = { x: b0.x + 34, y: b0.y + 34 };
  screen.getCursorScreenPoint = () => ({ x: cursor.x, y: cursor.y });
  ball.showInactive();

  const collapseAll = async () => {
    cursor.x = wa.x + 4; cursor.y = wa.y + 4;
    // v3.0.66：补发 mouseleave 让主进程 ballDomHover 复位 —— 否则下一次 mouseenter
    // 的 domEdge=false → expandPanel 不调用 → 面板停留在旧位置（ dp 2173 类失败根因）
    await ball.webContents.executeJavaScript(`document.querySelector('.fb-ball').dispatchEvent(new MouseEvent('mouseleave',{bubbles:false}))`).catch(() => {});
    await sleep(60);
    ipcMain.emit('ball:collapse', {});
    ipcMain.emit('menu:hide-done', {});
    if (menu.isVisible()) menu.hide();
    await sleep(420);
  };
  const expandPanelByDom = async () => {
    cursor.x = ball.getBounds().x + 34;
    cursor.y = ball.getBounds().y + 34;
    resetSent();
    await ball.webContents.executeJavaScript(`document.querySelector('.fb-ball').dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}))`);
    await sleep(420);
  };

  console.log('=== A. 悬浮球气泡功能彻底取消 + 面板底部提示 ===');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'electron/floatingBall.ts'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'electron/preload.ts'), 'utf8');
  const rendererSrc = fs.readFileSync(path.join(ROOT, 'src/floating-ball.ts'), 'utf8');
  ok('无 tipWindow / calcTipRect / TIP_W / role=tip 残留',
    !/tipWindow|calcTipRect|TIP_W|role=tip/.test(mainSrc) &&
    !/mountTip|role === 'tip'|fb-tip/.test(rendererSrc));
  ok('无 ballTipText / tipHideDone / onTipShow / onTipHide / tip:show / tip:hide IPC',
    !/ballTipText|tipHideDone|onTipShow|onTipHide|tip:show|tip:hide|ball:tip-text/.test(preloadSrc + mainSrc + rendererSrc));
  ok('仅 3 个悬浮球窗（ball / panel / menu），无 role=tip 窗口',
    BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes('floating-ball.html')).length === 3);

  console.log('\n=== B. R1：轮询抢先后 DOM mouseenter 仍展开面板 ===');
  cursor.x = wa.x + 4; cursor.y = wa.y + 4;
  ipcMain.emit('ball:hover-ball', {}, false);
  await sleep(280);
  cursor.x = b0.x + 34; cursor.y = b0.y + 34;
  await sleep(500); // cursorPoll 静默置 hoverBall=true，ballDomHover 仍 false
  resetSent();
  await ball.webContents.executeJavaScript(`document.querySelector('.fb-ball').dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}))`);
  await sleep(350);
  ok('轮询抢先置 hoverBall=true 后，真实 DOM mouseenter 仍展开面板',
    panel.isVisible() && count('panel:show') >= 1,
    `panel=${panel.isVisible()} panelShow=${count('panel:show')}`);
  const panelDomState = await panel.webContents.executeJavaScript(`(() => {
    const p = document.querySelector('.fb-panel');
    const h = document.querySelector('.fb-foot-hint');
    return { show: p && p.classList.contains('show'), hint: h && h.textContent.trim() };
  })()`);
  ok('面板 .fb-panel.show 且底部固定提示文字「点击悬浮球进入主页」可见',
    !!panelDomState && panelDomState.show && panelDomState.hint === '点击悬浮球进入主页',
    JSON.stringify(panelDomState));
  const pInit = panel.getBounds();
  ok('面板完整在 workArea 内且不遮球本体（不透明内容区零重叠）',
    inWa(pInit, wa) && !overlap(panelOpaqueOf(pInit), ballRealOf(ball.getBounds())),
    `panel=${JSON.stringify(pInit)} ball=${JSON.stringify(ball.getBounds())}`);

  console.log('\n=== C. 四种开闭时序：面板 bounds 逐像素不变，位置变化只发生在越界时 ===');
  // 时序 1：面板先开 → 菜单后开 → 菜单关闭
  const p0 = panel.getBounds();
  resetSent();
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(400);
  const p1 = panel.getBounds(), m1 = menu.getBounds(), br1 = ball.getBounds();
  console.log(`  [时序1] 面板先开→菜单后开: panel=${JSON.stringify(p1)} menu=${JSON.stringify(m1)} ball=${JSON.stringify(br1)}`);
  ok('时序1 面板先开→菜单后开：面板 bounds 逐像素不变', eqRect(p1, p0), `before=${JSON.stringify(p0)} after=${JSON.stringify(p1)}`);
  ok('时序1 菜单不越界、不遮球、不与面板重叠',
    menu.isVisible() && inWa(m1, wa) && !overlap(m1, ballRealOf(br1)) && !overlap(m1, p1),
    `menu=${JSON.stringify(m1)} panel=${JSON.stringify(p1)}`);
  ok('时序1 右键菜单绝不发送 panel:hide / panel:layout',
    count('panel:hide') === 0 && count('panel:layout') === 0,
    `panel:hide=${count('panel:hide')} panel:layout=${count('panel:layout')}`);
  ipcMain.emit('menu:hide-done', {});
  await sleep(250);
  ok('时序1 菜单关闭后：面板 bounds 仍逐像素不变', eqRect(panel.getBounds(), p0), JSON.stringify(panel.getBounds()));

  // 时序 2：菜单先开 → 面板后开（面板按边界决定方位，菜单自己重定位，面板不再因菜单变化）
  await collapseAll();
  resetSent();
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(250);
  const m2Before = menu.getBounds();
  await expandPanelByDom();
  const p2 = panel.getBounds(), m2After = menu.getBounds();
  console.log(`  [时序2] 菜单先开→面板后开: menuBefore=${JSON.stringify(m2Before)} panel=${JSON.stringify(p2)} menuAfter=${JSON.stringify(m2After)}`);
  ok('时序2 菜单先开→面板后开：面板 bounds 与时序1 逐像素一致', eqRect(p2, p0), `expected=${JSON.stringify(p0)} actual=${JSON.stringify(p2)}`);
  ok('时序2 菜单与面板零重叠（菜单自己重定位，面板不动）',
    panel.isVisible() && !overlap(m2After, p2) && !overlap(m2After, ballRealOf(ball.getBounds())) && inWa(m2After, wa),
    `menu=${JSON.stringify(m2After)} panel=${JSON.stringify(p2)}`);
  ok('时序2 面板未因菜单先开而触发 panel:hide / panel:layout',
    count('panel:hide') === 0 && count('panel:layout') === 0,
    `panel:hide=${count('panel:hide')} panel:layout=${count('panel:layout')}`);

  // 时序 4：反复右键开关菜单（面板全程不动）
  resetSent();
  let p4Stable = true;
  for (let i = 0; i < 5; i++) {
    ipcMain.emit('ball:ctx-menu', {});
    await sleep(120);
    if (!eqRect(panel.getBounds(), p0)) p4Stable = false;
    ipcMain.emit('menu:hide-done', {});
    await sleep(120);
    if (!eqRect(panel.getBounds(), p0)) p4Stable = false;
  }
  ok('时序4 反复右键开关菜单 5 轮：面板 bounds 全程逐像素不变', p4Stable);
  ok('时序4 反复开关菜单期间零面板换向 IPC',
    count('panel:hide') === 0 && count('panel:layout') === 0,
    `panel:hide=${count('panel:hide')} panel:layout=${count('panel:layout')}`);

  // 时序 3：拖拽中菜单顶边重定位（只动菜单；面板仅在自身越界时变）
  await collapseAll();
  await expandPanelByDom();
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(200);
  const dragStart = ball.getBounds();
  // 先在边界内小幅平移：面板跟随球平移、不换向；菜单跟随球平移、不重排
  resetSent();
  cursor.x = dragStart.x + 34; cursor.y = dragStart.y + 34;
  // v3.0.66：拖拽时面板跟随基线 = 拖拽开始瞬间的面板 bounds（base+delta 跟随）
  const pDragBase = panel.getBounds();
  ipcMain.emit('ball:drag-start', {}, 34, 34);
  const sx = cursor.x, sy = cursor.y;
  const midX = Math.max(wa.x + 4, dragStart.x - 80), midY = Math.max(wa.y + 4, dragStart.y - 80);
  for (let i = 1; i <= 5; i++) {
    cursor.x = Math.round(sx + (midX + 34 - sx) * i / 5);
    cursor.y = Math.round(sy + (midY + 34 - sy) * i / 5);
    await sleep(20);
  }
  await sleep(300);
  const midPanel = panel.getBounds(), midMenu = menu.getBounds(), midBall = ball.getBounds();
  const inBoundsMenuNoReflow = count('menu:reflow') === 0;
  // v3.0.66：拖拽期面板跟随 = panelFollowTarget(拖拽基线, 球位移, 工作区) —— 与菜单同一机制
  const dragDelta = { dx: midBall.x - dragStart.x, dy: midBall.y - dragStart.y };
  const panelFollowsTruth = eqRect(midPanel, fb.panelFollowTarget(pDragBase, dragDelta.dx, dragDelta.dy, wa));
  ok('时序3 边界内拖拽：面板按 panelFollowTarget(base+delta) 跟随球、菜单不随机重排',
    panelFollowsTruth && inBoundsMenuNoReflow && !overlap(midMenu, midPanel) && !overlap(midMenu, ballRealOf(midBall)),
    `panel=${JSON.stringify(midPanel)} expected=${JSON.stringify(fb.panelFollowTarget(pDragBase, dragDelta.dx, dragDelta.dy, wa))} menu=${JSON.stringify(midMenu)} reflow=${count('menu:reflow')}`);
  // 继续拖到顶边：菜单顶边 clamp 生效 → menu:reflow → calcMenuRect → menu:layout
  resetSent();
  const tx = Math.max(wa.x + 4, Math.min(midX, wa.x + wa.width - 72));
  const ty = wa.y + 4;
  const bxNow = ball.getBounds(), sx2 = cursor.x, sy2 = cursor.y;
  for (let i = 1; i <= 6; i++) {
    cursor.x = Math.round(sx2 + (tx + 34 - sx2) * i / 6);
    cursor.y = Math.round(sy2 + (ty + 34 - sy2) * i / 6);
    await sleep(20);
  }
  await sleep(400);
  const topMenu = menu.getBounds(), topPanel = panel.getBounds(), topBall = ball.getBounds();
  const topDelta = { dx: topBall.x - dragStart.x, dy: topBall.y - dragStart.y };
  ok('时序3 菜单顶边重定位：成对触发 menu:reflow + menu:layout',
    count('menu:reflow') >= 1 && count('menu:layout') >= 1,
    `reflow=${count('menu:reflow')} layout=${count('menu:layout')}`);
  ok('时序3 顶边重定位只动菜单；面板跟随或换向重定位（不遮球不挡菜单）',
    inWa(topMenu, wa) && !overlap(topMenu, ballRealOf(topBall)) && !overlap(topMenu, topPanel) &&
    inWa(topPanel, wa) && count('panel:hide') <= 1 && count('panel:layout') <= 1,
    `menu=${JSON.stringify(topMenu)} panel=${JSON.stringify(topPanel)} pft=${JSON.stringify(fb.panelFollowTarget(pDragBase, topDelta.dx, topDelta.dy, wa))} corner=${JSON.stringify(expectedPanel(topBall, wa))} panel:hide=${count('panel:hide')} panel:layout=${count('panel:layout')}`);
  ok('时序3 面板换向不因菜单顶边重定位额外触发（与 menu:reflow 次数无耦合）',
    count('menu:reflow') >= 1 && count('panel:hide') <= 1,
    `menu:reflow=${count('menu:reflow')} panel:hide=${count('panel:hide')}`);
  ipcMain.emit('ball:drag-end', {});
  await sleep(120);

  console.log('\n=== D. 四角零重叠与方位（v3.0.65：CORNER_ZONE=160 近角/贴边固定布局，绝不挪面板） ===');
  // v3.0.65：近角(CORNER_ZONE=160)固定布局——面板在球左/右、菜单在球上/下
  const corners = [
    ['右下角', wa.x + wa.width - 72, wa.y + wa.height - 72, 'panelLeft', 'menuAbove'],
    ['左下角', wa.x + 4, wa.y + wa.height - 72, 'panelRight', 'menuAbove'],
    ['右上角', wa.x + wa.width - 72, wa.y + 4, 'panelLeft', 'menuBelow'],
    ['左上角', wa.x + 4, wa.y + 4, 'panelRight', 'menuBelow'],
  ];
  const moveBallTo = async (x, y) => {
    const bb = ball.getBounds();
    cursor.x = bb.x + 34; cursor.y = bb.y + 34;
    ipcMain.emit('ball:drag-start', {}, 34, 34);
    const sxx = cursor.x, syy = cursor.y;
    for (let i = 1; i <= 6; i++) {
      cursor.x = Math.round(sxx + (x + 34 - sxx) * i / 6);
      cursor.y = Math.round(syy + (y + 34 - syy) * i / 6);
      await sleep(18);
    }
    // v3.0.66：等 ≥2 个 tick（16ms/tick）让最后一次 cursor 更新被 tick 消化（ballX/ballY 同步到终态）
    await sleep(40);
    cursor.x = x + 34; cursor.y = y + 34; // 二次确认终态（防最后迭代竞态）
    await sleep(40);
    ipcMain.emit('ball:drag-end', {});
    await sleep(120);
  };
  for (const [label, cx, cy, pKey, mKey] of corners) {
    await collapseAll();
    await moveBallTo(cx, cy);
    await expandPanelByDom();
    ipcMain.emit('ball:ctx-menu', {});
    await sleep(320);
    const br = ball.getBounds(), pr = panel.getBounds(), mr = menu.getBounds();
    const o = orientations(pr, mr, br);
    console.log(`  ${label} ball=(${br.x},${br.y}) panel=(${pr.x},${pr.y},${pr.width},${pr.height}) d=${centerDist(pr, br).toFixed(1)} menu=(${mr.x},${mr.y},${mr.width},${mr.height}) d=${centerDist(mr, br).toFixed(1)}`);
    ok(`[${label}] 面板 ${pKey === 'panelLeft' ? '在球左' : '在球右'} + 菜单 ${mKey === 'menuAbove' ? '在球上方' : '在球下方'}`,
      o[pKey] && o[mKey], `panelLeft=${o.panelLeft} panelRight=${o.panelRight} menuAbove=${o.menuAbove} menuBelow=${o.menuBelow}`);
    ok(`[${label}] 面板与菜单零重叠、不越界、不遮球真实域`,
      !overlap(pr, mr) && !overlap(mr, ballRealOf(br)) && !overlap(panelOpaqueOf(pr), ballRealOf(br)) &&
      inWa(pr, wa) && inWa(mr, wa),
      `panel=${JSON.stringify(pr)} menu=${JSON.stringify(mr)} ball=${JSON.stringify(br)}`);
  }

  // v3.0.65 截图 133438/133454 类近角坐标：球贴右边、距顶边 20~60px
  for (const dy of [20, 40, 60]) {
    await collapseAll();
    await moveBallTo(wa.x + wa.width - 72, wa.y + dy);
    await expandPanelByDom();
    const pClosed = panel.getBounds();
    ipcMain.emit('ball:ctx-menu', {});
    await sleep(320);
    const br = ball.getBounds(), pr = panel.getBounds(), mr = menu.getBounds();
    const o = orientations(pr, mr, br);
    const dm = centerDist(mr, br), dp = centerDist(pr, br);
    console.log(`  [近角右上 dy=${dy}] ball=(${br.x},${br.y}) panel=(${pr.x},${pr.y}) d=${dp.toFixed(1)} menu=(${mr.x},${mr.y}) d=${dm.toFixed(1)}`);
    ok(`[近角右上 dy=${dy}] 面板在球左 + 菜单在球下方、零重叠、不越界、不遮球`,
      o.panelLeft && o.menuBelow && !overlap(pr, mr) && !overlap(mr, ballRealOf(br)) &&
      !overlap(panelOpaqueOf(pr), ballRealOf(br)) && inWa(pr, wa) && inWa(mr, wa),
      `panel=${JSON.stringify(pr)} menu=${JSON.stringify(mr)} ball=${JSON.stringify(br)}`);
    ok(`[近角右上 dy=${dy}] 菜单中心距球心≤180、面板中心距球心≤420、面板贴近右边`,
      dm <= 180 && dp <= 420 && (wa.x + wa.width - (pr.x + pr.width)) <= 240,
      `dm=${dm.toFixed(1)} dp=${dp.toFixed(1)} rightGap=${wa.x + wa.width - (pr.x + pr.width)}`);
    ok(`[近角右上 dy=${dy}] 菜单开/关面板 bounds 逐像素不变`, eqRect(pr, pClosed));
    ipcMain.emit('menu:hide-done', {});
    await sleep(200);
    ok(`[近角右上 dy=${dy}] 菜单关闭后面板 bounds 仍逐像素不变`, eqRect(panel.getBounds(), pClosed));
  }

  console.log('\n=== E. BUG-2：右键菜单置顶勾选框勾号真渲染与 14 主题对比度 ===');
  // 回到右下角并展开菜单，避免拖拽残留状态影响 DOM 测试
  await collapseAll();
  await moveBallTo(wa.x + wa.width - 72, wa.y + wa.height - 72);
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(250);
  const aotState = () => menu.webContents.executeJavaScript(`(() => {
    const chk = document.querySelector('.fb-ctx-aot');
    const cs = getComputedStyle(chk, '::after');
    return { checked: chk.checked, opacity: cs.opacity,
      tick: cs.borderLeftColor, bg: getComputedStyle(chk).backgroundColor };
  })()`);
  const st0 = await aotState();
  ok('勾选态 checked=true 时 ::after opacity=1、勾号与底色明显可辨',
    st0.checked === true && st0.opacity === '1' && st0.tick !== st0.bg, JSON.stringify(st0));
  const themes = ['galaxy', 'wechat', 'dark', 'azure', 'frost', 'cyber', 'sand', 'indigo', 'pine', 'ember', 'rose', 'vibrant', 'graphite', 'aura'];
  let minCr = 99, minTheme = '';
  const measured = [];
  for (const theme of themes) {
    menu.webContents.send('theme:apply', { theme, immediate: true });
    await sleep(90);
    const st = await aotState();
    const cr = contrast(st.tick, st.bg);
    if (cr !== null && cr < minCr) { minCr = cr; minTheme = theme; }
    measured.push(`${theme}:${cr === null ? 'n/a' : cr.toFixed(2)}`);
    ok(`[${theme}] 勾选态勾号对比度 ≥4.5:1`, st.checked && st.opacity === '1' && cr !== null && cr >= 4.5,
      `tick=${st.tick} bg=${st.bg} CR=${cr === null ? 'n/a' : cr.toFixed(2)}`);
  }
  console.log(`  14 主题实测对比度：${measured.join('  ')}  最小=${minCr.toFixed(2)} (${minTheme})`);
  await menu.webContents.executeJavaScript(`document.querySelector('.fb-ctx-aot').click()`);
  await sleep(80);
  const stOff = await aotState();
  ok('取消勾选后 checked=false 且 ::after opacity=0', stOff.checked === false && stOff.opacity === '0', JSON.stringify(stOff));
  await menu.webContents.executeJavaScript(`document.querySelector('.fb-ctx-aot').click()`);
  await sleep(80);
  const stOn = await aotState();
  ok('再次勾选后 checked=true、::after opacity=1 且对比度 ≥4.5:1',
    stOn.checked === true && stOn.opacity === '1' && (contrast(stOn.tick, stOn.bg) ?? 0) >= 4.5,
    `tick=${stOn.tick} bg=${stOn.bg} CR=${(contrast(stOn.tick, stOn.bg) ?? 0).toFixed(2)}`);
  ok('勾号 CSS 使用 --color-primary-text（与球内图标同源）且含全局 checkbox 规则',
    /\.fb-ctx-aot-row input::after\{[^}]*border-left:2px solid var\(--color-primary-text\)/.test(rendererSrc) &&
    /input\[type='checkbox'\]:checked::after\{[^}]*border-left-color:var\(--color-primary-text\)/.test(rendererSrc));

  console.log('\n============================================================');
  console.log(`断言：${pass} 通过 / ${fail} 失败`);
  if (failures.length) console.log('失败项：\n  - ' + failures.join('\n  - '));
  app.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error('异常：', e.stack || e); app.exit(9); });
