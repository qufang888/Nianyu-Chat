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
 *   C. 菜单先开、面板后开 → 菜单重定位且不与面板重叠；
 *   D. 菜单打开后拖球到四边+四角，顶边/遮球时 menu:reflow → calcMenuRect → menu:layout
 *      两阶段重定位；菜单与面板零重叠、不顶边、不遮球；finishDrag 清理定时器。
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

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inWa = (r, wa) => r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const winOf = (role) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`role=${role}`));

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
  await sleep(900);
  const ball = winOf('ball');
  const menu = winOf('menu');
  const panel = winOf('panel');
  if (!ball || !menu || !panel || winOf('tip')) {
    console.error('三窗未就绪或残留 tip 窗'); app.exit(2); return;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const b0 = ball.getBounds();
  const cursor = { x: b0.x + 34, y: b0.y + 34 };
  screen.getCursorScreenPoint = () => ({ x: cursor.x, y: cursor.y });
  ball.showInactive();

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
  // 面板窗含 14px 透明内边距（PANEL_PAD），球窗含 4px 内边距，按不透明内容区判零重叠
  const panelOpaque = { x: panel.getBounds().x + 14, y: panel.getBounds().y + 14, width: 320 - 28, height: 460 - 28 };
  const ballReal = { x: ball.getBounds().x + 4, y: ball.getBounds().y + 4, width: 60, height: 60 };
  ok('面板完整在 workArea 内且不遮球本体（不透明内容区零重叠）',
    inWa(panel.getBounds(), wa) && !overlap(panelOpaque, ballReal),
    `panel=${JSON.stringify(panel.getBounds())} ball=${JSON.stringify(ball.getBounds())}`);

  console.log('\n=== C. 菜单先开、面板后开 → 菜单重定位且零重叠 ===');
  ipcMain.emit('ball:collapse', {});
  await sleep(400);
  resetSent();
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(120);
  const m0 = menu.getBounds();
  ok('右键菜单初始可见、不遮球、完整在 workArea 内',
    menu.isVisible() && !overlap(m0, ball.getBounds()) && inWa(m0, wa), JSON.stringify(m0));
  cursor.x = wa.x + 4; cursor.y = wa.y + 4;
  ipcMain.emit('ball:hover-ball', {}, false);
  await sleep(280);
  resetSent();
  cursor.x = b0.x + 34; cursor.y = b0.y + 34;
  ipcMain.emit('ball:hover-ball', {}, true);
  await sleep(450);
  ok('菜单先开、面板后开 → menu:reflow + menu:layout 两阶段重定位',
    count('menu:reflow') >= 1 && count('menu:layout') >= 1,
    `reflow=${count('menu:reflow')} layout=${count('menu:layout')}`);
  const pr = panel.getBounds(), mr = menu.getBounds(), br = ball.getBounds();
  ok('菜单与快捷聊天面板零重叠（不顶边、不遮球）',
    panel.isVisible() && !overlap(mr, pr) && !overlap(mr, br) && inWa(mr, wa) && inWa(pr, wa),
    `menu=${JSON.stringify(mr)} panel=${JSON.stringify(pr)}`);
  const ballCx = br.x + br.width / 2, ballCy = br.y + br.height / 2;
  const dp = Math.hypot(pr.x + pr.width / 2 - ballCx, pr.y + pr.height / 2 - ballCy);
  const dm = Math.hypot(mr.x + mr.width / 2 - ballCx, mr.y + mr.height / 2 - ballCy);
  const panelAbove = pr.y + pr.height <= br.y + 12 && pr.y + pr.height / 2 < ballCy;
  const menuLeft = mr.x + mr.width <= br.x + 12 && mr.x + mr.width / 2 < ballCx;
  ok('右下角联合布局：面板在球上方 + 菜单在球左侧，且两者均贴近球',
    dp <= 400 && (dm <= 220 || br.x - (mr.x + mr.width) <= 48) && panelAbove && menuLeft,
    `panel=(${pr.x},${pr.y},${pr.width},${pr.height}) ball=(${br.x},${br.y}) d=${dp.toFixed(1)} above=${panelAbove} menu=(${mr.x},${mr.y},${mr.width},${mr.height}) d=${dm.toFixed(1)} left=${menuLeft}`);
  ipcMain.emit('ball:collapse', {});
  await sleep(400);
  resetSent();
  ipcMain.emit('ball:ctx-menu', {});
  await sleep(120);

  console.log('\n=== D. 四边 + 四角拖球菜单两阶段换向 ===');
  const targets = [
    ['上边', wa.x + Math.round(wa.width / 2), wa.y],
    ['右上角', wa.x + wa.width - 1, wa.y],
    ['右边', wa.x + wa.width - 1, wa.y + Math.round(wa.height / 2)],
    ['右下角', wa.x + wa.width - 1, wa.y + wa.height - 1],
    ['下边', wa.x + Math.round(wa.width / 2), wa.y + wa.height - 1],
    ['左下角', wa.x, wa.y + wa.height - 1],
    ['左边', wa.x, wa.y + Math.round(wa.height / 2)],
    ['左上角', wa.x, wa.y],
  ];
  let reflowCases = 0;
  for (const [label, tx, ty] of targets) {
    resetSent();
    const bb = ball.getBounds();
    cursor.x = bb.x + 34; cursor.y = bb.y + 34;
    ipcMain.emit('ball:ctx-menu', {});
    await sleep(80);
    ipcMain.emit('ball:drag-start', {}, 34, 34);
    const sx = cursor.x, sy = cursor.y;
    for (let i = 1; i <= 6; i++) {
      cursor.x = Math.round(sx + (tx - sx) * i / 6);
      cursor.y = Math.round(sy + (ty - sy) * i / 6);
      await sleep(20);
    }
    await sleep(280);
    const mr = menu.getBounds(), br = ball.getBounds();
    const pr = panel.isVisible() ? panel.getBounds() : null;
    const rCount = count('menu:reflow'), lCount = count('menu:layout');
    const phaseOk = (rCount === 0 && lCount === 0) || (rCount >= 1 && lCount >= 1);
    if (rCount >= 1) reflowCases++;
    ok(`[${label}] 仅顶边/遮球时成对触发 menu:reflow + menu:layout`,
      phaseOk, `reflow=${rCount} layout=${lCount}`);
    ok(`[${label}] 菜单完整在 workArea 内、不遮球/面板`,
      inWa(mr, wa) && !overlap(mr, br) && (!pr || !overlap(mr, pr)),
      `menu=${JSON.stringify(mr)} ball=${JSON.stringify(br)} panel=${pr ? JSON.stringify(pr) : 'hidden'}`);
    ipcMain.emit('ball:drag-end', {});
    await sleep(60);
  }
  ok('四边+角落共触发 ≥4 次两阶段换向重弹', reflowCases >= 4, `cases=${reflowCases}`);
  resetSent();
  const layoutAfterEnd = count('menu:layout');
  await sleep(400);
  ok('finishDrag 清理 menuReflowTimer（拖拽结束后无迟到重弹）',
    count('menu:layout') === layoutAfterEnd,
    `afterEnd=${count('menu:layout') - layoutAfterEnd}`);

  console.log('\n============================================================');
  console.log(`断言：${pass} 通过 / ${fail} 失败`);
  if (failures.length) console.log('失败项：\n  - ' + failures.join('\n  - '));
  app.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error('异常：', e.stack || e); app.exit(9); });
