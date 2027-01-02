#!/usr/bin/env node
/**
 * bench-v3071-realenv.mjs — v3.0.71 真实环境复现矩阵（动态光标 / 玻璃主题 / 最大化还原 / 高Hz鼠标 / 大 DOM）。
 *
 * 前置：应用以 `NY_DRAG_BENCH=1 npx electron . --remote-debugging-port=9222` 运行（轮询开/关用 NY_DRAG_POLL 控制）。
 * 用法：node scripts/bench-v3071-realenv.mjs [选项]
 *   --cursor=1        开动态光标（trail+particles 全开）
 *   --theme=vibrant   切换主题（aura/vibrant 等玻璃主题）
 *   --bulk=3000       注入 N 个模拟聊天历史节点（*4 元素）撑大 DOM（复现真实会话的样式重算/全树查询开销）
 *   --max=1           拖动前最大化窗口（触发 beginMaxDragRestore 还原路径）
 *   --prof=1          拖动期 CDP CPU 采样（200µs），输出 top 自耗时函数
 *   --profiles=flash,extreme,zig  要跑的档位（默认 flash,extreme）
 *   --target=main|mini|both         (默认 main)
 *   --rounds=3
 *
 * 采集：窗口/光标时间线（主进程 8ms 采样+iPad打点 via drag-bench）、rAF 帧间隔、body class 变更次数、
 * mousemove/mouseout/mouseleave 计数、Performance.getMetrics（Layout/RecalcStyle 次数与耗时、Script/Task 耗时）、
 * CDP CPU profile top 函数。
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const PORT = 9222;
const OUT = resolve(import.meta.dirname, '../../', '_bench_v3071_realenv_report.json');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1'];
}));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rounds = Math.max(1, Number(args.rounds || 3));
const PROFILES = {
  flash: { durMs: 100, distX: () => 'full', place: 'extreme', dyRatio: 0 },
  extreme: { durMs: 500, distX: () => 'full', place: 'extreme', dyRatio: 60 },
  zig: { durMs: 700, distX: () => 'zig', place: 'normal', dyRatio: 0 },
};
const profNames = String(args.profiles || 'flash,extreme').split(',').filter((x) => PROFILES[x]);
const targets = String(args.target || 'main') === 'both' ? ['main', 'mini'] : [String(args.target || 'main')];

// ---------- CDP ----------
const listT = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json());
const connect = async (t) => {
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  await new Promise((r) => ws.onopen = r);
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; p.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (!r || !r.result || r.result.exceptionDetails) console.error('EVAL 异常:', expr.slice(0, 60), JSON.stringify(r).slice(0, 200));
    return r?.result?.result?.value;
  };
  // 热路径计时包装（独立守卫，页面会话内只装一次）
  await ev(`(() => {
    if (window.__wrapInstalled) return true;
    window.__wrapInstalled = true;
    window.__efp = []; window.__act = []; window.__gcs = [];
    try {
      const oEfp = Document.prototype.elementFromPoint;
      Document.prototype.elementFromPoint = function (x, y) {
        const t0 = performance.now();
        const r = oEfp.call(this, x, y);
        if (window.__tel && window.__tel.armed) window.__efp.push(Math.round((performance.now() - t0) * 10) / 10);
        return r;
      };
      const oQs = Document.prototype.querySelector;
      Document.prototype.querySelector = function (sel) {
        const t0 = performance.now();
        const r = oQs.call(this, sel);
        if (String(sel) === ':active' && window.__tel && window.__tel.armed) window.__act.push(Math.round((performance.now() - t0) * 10) / 10);
        return r;
      };
      const oGcs = window.getComputedStyle;
      window.getComputedStyle = function (el, ps) {
        const t0 = performance.now();
        const r = oGcs.call(window, el, ps);
        if (window.__tel && window.__tel.armed) window.__gcs.push(Math.round((performance.now() - t0) * 10) / 10);
        return r;
      };
    } catch (e) { window.__wrapErr = String(e); }
    return true;
  })()`);
  // 安装 telemetry（一次性）
  await ev(`(() => {
    if (window.__telInstalled) return true;
    window.__telInstalled = true;
    window.__tel = { armed: false, raf: [], mm: 0, mo: 0, ml: 0, mut: 0, hiddenFlip: 0, lastHidden: false };
    (function loop(t) { if (window.__tel && window.__tel.armed) window.__tel.raf.push(performance.now()); requestAnimationFrame(loop); })(performance.now());
    window.addEventListener('mousemove', () => { if (window.__tel.armed) window.__tel.mm++; }, true);
    window.addEventListener('mouseout', (e) => { if (!e.relatedTarget && window.__tel.armed) window.__tel.mo++; }, true);
    document.addEventListener('mouseleave', () => { if (window.__tel.armed) window.__tel.ml++; }, true);
    window.__efp = []; window.__act = []; window.__gcs = [];
    const mo = new MutationObserver((ms) => {
      if (!window.__tel.armed) return;
      for (const m of ms) {
        if (m.type === 'attributes' && m.target === document.body) {
          window.__tel.mut++;
          const h = document.body.classList.contains('cursor-hidden');
          if (h !== window.__tel.lastHidden) { window.__tel.hiddenFlip++; window.__tel.lastHidden = h; }
          if (m.attributeName === 'class') {
            const before = new Set(String(m.oldValue || '').split(/\s+/).filter(Boolean));
            const after = new Set(document.body.className.split(/\s+/).filter(Boolean));
            for (const c of after) if (!before.has(c)) window.__clsDiff[c + '+'] = (window.__clsDiff[c + '+'] || 0) + 1;
            for (const c of before) if (!after.has(c)) window.__clsDiff[c + '-'] = (window.__clsDiff[c + '-'] || 0) + 1;
          }
        }
      }
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    return true;
  })()`);
  return { ws, send, ev };
};

const list0 = await listT();
if (!list0.find((t) => t.type === 'page' && t.url.includes('dist/index.html') && !t.url.includes('#mini'))) {
  const ball = list0.find((t) => t.type === 'page' && t.url.includes('floating-ball.html'));
  if (ball) {
    const bws = new WebSocket(ball.webSocketDebuggerUrl); let bid = 0; const bp = new Map();
    bws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && bp.has(m.id)) { bp.get(m.id)(m); bp.delete(m.id); } };
    await new Promise((r) => bws.onopen = r);
    bws.send(JSON.stringify({ id: ++bid, method: 'Runtime.evaluate', params: { expression: 'window.api.showMainWindow().then(() => "ok")', awaitPromise: true, returnByValue: true } }));
    await sleep(2500); bws.close();
  }
}
const mainT = (await listT()).find((t) => t.type === 'page' && t.url.includes('dist/index.html') && !t.url.includes('#mini'));
if (!mainT) { console.error('无主窗'); process.exit(2); }
const main = await connect(mainT);
let mini = null;
if (targets.includes('mini')) {
  let mt = (await listT()).find((t) => t.type === 'page' && t.url.includes('#mini'));
  if (!mt) { await main.ev(`window.api.miniOpen ? window.api.miniOpen().then(() => 1) : 0`); await sleep(1500); mt = (await listT()).find((t) => t.type === 'page' && t.url.includes('#mini')); }
  if (mt) mini = await connect(mt);
}
const CDP = { main, mini };

// ---------- 环境施加 ----------
console.log('env flags:', JSON.stringify(args));
const s0 = JSON.parse(await main.ev(`(async () => JSON.stringify(await window.api.getSettings()))()`));
console.log('before: theme=', s0.theme, 'cursorEnabled=', s0.customCursor && s0.customCursor.enabled, 'nodes=', await main.ev(`document.getElementsByTagName('*').length`));
if (args.cursor === '1' || args.cursor === '0') {
  const on = args.cursor === '1';
  await main.ev(`(async () => {
    const s = await window.api.getSettings();
    await window.api.saveSettings({ customCursor: { ...s.customCursor, enabled: ${on}, trailEnabled: true, particlesEnabled: true, trailMaxLength: 24, maxParticles: 64, idleHideMs: 300000 } });
    return 'ok';
  })()`);
  await sleep(500);
}
console.log('cursor module mounted:', await main.ev(`!!document.querySelector('[data-ny-cursor-glyph]')`));
if (args.theme) {
  await main.ev(`(async () => { await window.api.saveSettings({ theme: ${JSON.stringify(args.theme)} }); return 'ok'; })()`);
  await sleep(800);
  console.log('theme now:', await main.ev(`document.documentElement.getAttribute('data-theme')`));
}
if (args.bulk) {
  const n = Number(args.bulk);
  await main.ev(`(() => {
    if (document.getElementById('ny-bench-bulk')) return 'exists';
    const box = document.createElement('div');
    box.id = 'ny-bench-bulk';
    box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0;opacity:0.01;contain:layout style;';
    let html = '';
    for (let i = 0; i < ${n}; i++) html += '<div class="bench-row"><span class="b-av"></span><span class="b-name">角色' + (i % 50) + '</span><span class="b-txt">历史消息内容 ' + i + '</span></div>';
    box.innerHTML = html;
    document.body.appendChild(box);
    return document.getElementsByTagName('*').length;
  })()`);
  console.log('bulk nodes now:', await main.ev(`document.getElementsByTagName('*').length`));
}

// ---------- PS SendInput（同 bench 主脚本） ----------
const PS_SCRIPT = `$src = @"
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public class NyBenchInputM {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] i, int s);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint p);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int x; public int y; }
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int left; public int top; public int right; public int bottom; }
  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT { public uint type; public MOUSEINPUT mi; }
  public const uint MOVE=1, LEFTDOWN=2, LEFTUP=4;
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  static INPUT[] Make(uint flags) { INPUT[] a = new INPUT[1]; a[0].type = 0; a[0].mi.dwFlags = flags; return a; }
  static INPUT[] MakeMove(int dx, int dy) {
    INPUT[] a = new INPUT[1]; a[0].type = 0;
    a[0].mi.dx = dx; a[0].mi.dy = dy; a[0].mi.dwFlags = MOVE;
    return a;
  }
  public static void Down() { SendInput(1, Make(LEFTDOWN), Marshal.SizeOf(typeof(INPUT))); }
  public static void Up() { SendInput(1, Make(LEFTUP), Marshal.SizeOf(typeof(INPUT))); }
  // Real physical mouse relative motion via Win32 raw input queue
  public static void MoveRel(int dx, int dy) { SendInput(1, MakeMove(dx, dy), Marshal.SizeOf(typeof(INPUT))); }
  public static POINT CurPos() { POINT p; GetCursorPos(out p); return p; }
  public static List<object[]> FindElectronWindows() {
    var res = new List<object[]>();
    var ps = System.Diagnostics.Process.GetProcessesByName("electron");
    var pids = new uint[ps.Length];
    for (int i = 0; i < ps.Length; i++) pids[i] = (uint)ps[i].Id;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (Array.IndexOf(pids, pid) < 0) return true;
      var sb = new System.Text.StringBuilder(256);
      GetClassName(h, sb, 256);
      if (sb.ToString() != "Chrome_WidgetWin_1") return true;
      RECT r; GetWindowRect(h, out r);
      int w = r.right - r.left, ht = r.bottom - r.top;
      if (w < 200 || ht < 150) return true;
      res.Add(new object[] { h, r.left, r.top, w, ht });
      return true;
    }, IntPtr.Zero);
    return res;
  }
}
"@
Add-Type -TypeDefinition $src -ErrorAction Stop
[NyBenchInputM]::SetProcessDPIAware() | Out-Null
[NyBenchInputM]::timeBeginPeriod(1) | Out-Null
$dxArg = $args[0]; $dy = [int]$args[1]; $dur = [int]$args[2]; $target = $args[3]; $inputMode = $args[4]
$wins = [NyBenchInputM]::FindElectronWindows()
if ($wins.Count -eq 0) { Write-Output "NO-ELECTRON-WINDOW"; exit 1 }
$cands = New-Object System.Collections.ArrayList
foreach ($w in $wins) {
  $w3 = [int]$w[3]; $w4 = [int]$w[4]
  if ($target -eq "mini") { if ($w3 -ge 230 -and $w3 -le 480 -and $w4 -ge 330 -and $w4 -le 720) { [void]$cands.Add($w) } } else { [void]$cands.Add($w) }
}
if ($cands.Count -eq 0) { Write-Output "NO-TARGET-WINDOW:$target"; exit 1 }
$best = $null; $bestArea = 0
foreach ($w in $cands) { $a = [int]$w[3] * [int]$w[4]; if ($a -gt $bestArea) { $bestArea = $a; $best = $w } }
$sx = [int]$best[1] + [int]([int]$best[3] / 2)
$sy = [int]$best[2] + 20
$screenW = [NyBenchInputM]::GetSystemMetrics(0)
$screenH = [NyBenchInputM]::GetSystemMetrics(1)
if ($dxArg -eq "full") {
  $dx = $screenW - $sx - 4
  if ($dx -lt 300) { Write-Output "FULL-SWEEP-TOO-SHORT dx=$dx sx=$sx rect=$($best[1]),$($best[2]),$($best[3]),$($best[4])"; exit 1 }
} elseif ($dxArg -ne "zig") { $dx = [int]$dxArg }
$pt = New-Object NyBenchInputM+POINT
$pt.x = $sx; $pt.y = $sy
$under = [NyBenchInputM]::WindowFromPoint($pt)
$root = [NyBenchInputM]::GetAncestor($under, 2)
if ($root -ne [IntPtr]$best[0] -and $under -ne [IntPtr]$best[0]) { Write-Output "CLICK-MISS hwnd=$($best[0]) under=$under root=$root point=$sx,$sy"; exit 1 }
if ($dxArg -ne "zig") {
  Write-Output "drag-from: $sx,$sy rect=$($best[1]),$($best[2]),$($best[3]),$($best[4]) dx=$dx dur=$dur target=$target input=$inputMode"
  $steps = [Math]::Max(2, [int]$dur)
  [System.Threading.Thread]::Sleep(120)
  [NyBenchInputM]::SetCursorPos($sx, $sy) | Out-Null; [System.Threading.Thread]::Sleep(80)
  [NyBenchInputM]::Down(); [System.Threading.Thread]::Sleep(60)
  $cx = $sx; $cy = $sy; $rx = $sx; $ry = $sy
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  for ($i = 1; $i -le $steps; $i++) {
    $due = [int]($dur * $i / $steps)
    while ($sw.ElapsedMilliseconds -lt $due) { [System.Threading.Thread]::Sleep(1) }
    $tx = [int]($sx + $dx * $i / $steps); $ty = [int]($sy + $dy * $i / $steps)
    if ($inputMode -eq "sendinput") {
      [NyBenchInputM]::MoveRel($tx - $cx, $ty - $cy)
      $cx = $tx; $cy = $ty
    } else {
      [NyBenchInputM]::SetCursorPos($tx, $ty) | Out-Null
      $cx = $tx; $cy = $ty
    }
  }
  Write-Output "move-loop: steps=$steps realMs=$($sw.ElapsedMilliseconds)"
  [System.Threading.Thread]::Sleep(60)
} else {
  Write-Output "drag-from: $sx,$sy dx=zig dur=$dur target=$target input=$inputMode"
  $rnd = New-Object System.Random
  $x = $sx; $y = $sy
  [System.Threading.Thread]::Sleep(120)
  [NyBenchInputM]::SetCursorPos($x, $y) | Out-Null; [System.Threading.Thread]::Sleep(80)
  [NyBenchInputM]::Down(); [System.Threading.Thread]::Sleep(60)
  $cx = $sx; $cy = $sy; $rx = $sx; $ry = $sy
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $legs = 0; $path = 0.0
  $dirs = @(@(1,0),@(-1,0),@(0,1),@(0,-1),@(1,1),@(1,-1),@(-1,1),@(-1,-1))
  while ($sw.ElapsedMilliseconds -lt $dur) {
    $legMs = $rnd.Next(10, 41); $legLen = $rnd.Next(100, 401); $d = $dirs[$rnd.Next(0, 8)]
    $tx = [int]($x + $d[0] * $legLen); $ty = [int]($y + $d[1] * $legLen)
    if ($tx -lt 30) { $tx = 30 }; if ($tx -gt $screenW - 30) { $tx = $screenW - 30 }
    if ($ty -lt 30) { $ty = 30 }; if ($ty -gt $screenH - 30) { $ty = $screenH - 30 }
    $legs++; $path += [Math]::Sqrt(($tx - $x) * ($tx - $x) + ($ty - $y) * ($ty - $y))
    $subs = [Math]::Max(1, [int]($legMs / 3)); $legStart = $sw.ElapsedMilliseconds
    for ($ss = 1; $ss -le $subs; $ss++) {
      $due = $legStart + [int]($legMs * $ss / $subs)
      while ($sw.ElapsedMilliseconds -lt $due) { [System.Threading.Thread]::Sleep(1) }
      $gx = [int]($x + ($tx - $x) * $ss / $subs); $gy = [int]($y + ($ty - $y) * $ss / $subs)
      if ($inputMode -eq "sendinput") { [NyBenchInputM]::MoveRel($gx - $cx, $gy - $cy) }
      else { [NyBenchInputM]::SetCursorPos($gx, $gy) | Out-Null }
      $cx = $gx; $cy = $gy
    }
    $x = $tx; $y = $ty
  }
  Write-Output "zig-stats: legs=$legs path=$([int]$path) realMs=$($sw.ElapsedMilliseconds)"
  [System.Threading.Thread]::Sleep(50)
}
$wins2 = [NyBenchInputM]::FindElectronWindows()
$rel = $null; $relArea = 0
foreach ($w in $wins2) {
  $w3 = [int]$w[3]; $w4 = [int]$w[4]
  if ($target -eq "mini") { if (-not ($w3 -ge 230 -and $w3 -le 480 -and $w4 -ge 330 -and $w4 -le 720)) { continue } }
  $a = $w3 * $w4; if ($a -gt $relArea) { $relArea = $a; $rel = $w }
}
if ($rel -ne $null) {
  $rx = [int]([int]$rel[1] + [int]([int]$rel[3] / 2)); $ry = [int]([int]$rel[2] + 20)
  if ($inputMode -eq "sendinput") { [NyBenchInputM]::MoveRel($rx - $cx, $ry - $cy) }
  else { [NyBenchInputM]::SetCursorPos($rx, $ry) | Out-Null }
  [System.Threading.Thread]::Sleep(30)
}
[NyBenchInputM]::Up()
$fp = [NyBenchInputM]::CurPos()
Write-Output "drag-done final-cursor=$($fp.x),$($fp.y) expected-center=$rx,$ry"

`;
const psFile = resolve(import.meta.dirname, '../../', '_bench_realenv_sendinput.ps1');
const psDrag = (dx, dy, durMs, target, mode) => {
  writeFileSync(psFile, PS_SCRIPT);
  const out = execFileSync('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', psFile, String(dx), String(dy), String(durMs), String(target), String(mode)], { encoding: 'utf8' });
  if (/NO-ELECTRON-WINDOW|NO-TARGET-WINDOW|CLICK-MISS|FULL-SWEEP-TOO-SHORT/.test(out)) throw new Error('PS: ' + out.trim());
  return out;
};

// ---------- 指标 ----------
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const analyze = ({ samples, ipc, renderer, releaseAt, dpr, nominalDipPxS }) => {
  const dragStartT = renderer.length ? renderer[0].t : (ipc.length ? ipc[0].t : null);
  if (!dragStartT) return { error: '无拖动', valid: false };
  const inWin = samples.filter((s) => s.t >= dragStartT - 50 && s.t <= releaseAt + 400);
  if (inWin.length < 10) return { error: '采样不足', valid: false };
  // 锚定抓取偏移：窗口首次移动前一刻；若首次移动是「最大化还原跳变」（单步 >40px），
  // 在跳变样本之后再锚定（还原会换抓取偏移——computeFirstFrame 按比例落位，旧偏移失效）。
  let anchorIdx = -1;
  for (let i = 1; i < inWin.length; i++) {
    const wm = dist(inWin[i].wx, inWin[i].wy, inWin[i - 1].wx, inWin[i - 1].wy);
    if (wm > 0.25) { anchorIdx = wm > 40 ? i : i - 1; break; }
  }
  if (anchorIdx < 0) return { error: '窗口未移动', valid: false };
  const offx = inWin[anchorIdx].cx - inWin[anchorIdx].wx;
  const offy = inWin[anchorIdx].cy - inWin[anchorIdx].wy;
  let longestStallMs = 0, stallStart = -1, stallCount = 0, maxLagPx = 0, afterReleaseJumpPx = 0;
  let prev = inWin[anchorIdx];
  for (let i = anchorIdx + 1; i < inWin.length; i++) {
    const s = inWin[i];
    const lag = dist(s.cx - offx, s.cy - offy, s.wx, s.wy);
    if (s.t <= releaseAt) maxLagPx = Math.max(maxLagPx, lag);
    const cMoved = dist(s.cx, s.cy, prev.cx, prev.cy);
    const wMoved = dist(s.wx, s.wy, prev.wx, prev.wy);
    if (cMoved > 1.5 && wMoved < 0.25) {
      if (stallStart < 0) { stallStart = prev.t; if (s.t <= releaseAt) stallCount++; }
      longestStallMs = Math.max(longestStallMs, s.t - stallStart);
    } else stallStart = -1;
    if (s.t > releaseAt && s.t < releaseAt + 300) afterReleaseJumpPx = Math.max(afterReleaseJumpPx, dist(s.wx, s.wy, prev.wx, prev.wy));
    prev = s;
  }
  const effSpeed = nominalDipPxS > 0 ? nominalDipPxS : 1;
  const lagMs = (maxLagPx / effSpeed) * 1000;
  return {
    valid: renderer.length >= 4 && ipc.length >= 4,
    longestStallMs, stallCount, maxLagPx: Math.round(maxLagPx * 10) / 10,
    lagMs: Math.round(lagMs * 10) / 10, lagFrames: Math.round((lagMs * 180) / 1000 * 10) / 10,
    afterReleaseJumpPx: Math.round(afterReleaseJumpPx * 10) / 10,
    rendererMoves: renderer.length, ipcCount: ipc.length,
  };
};
const metricSum = (mObj) => { const o = {}; for (const { name, value } of (mObj.metrics || [])) o[name] = value; return o; };
const topFns = (profile, n = 10) => {
  if (!profile) return [];
  const nodeById = new Map();
  for (const nd of profile.nodes) nodeById.set(nd.id, nd);
  const self = new Map();
  const td = profile.timeDeltas || []; const samples = profile.samples || [];
  for (let i = 0; i < samples.length; i++) {
    const nd = nodeById.get(samples[i]); if (!nd) continue;
    const d = td[i] || 0;
    self.set(nd.id, (self.get(nd.id) || 0) + d);
  }
  const arr = [...self.entries()].map(([id, us]) => {
    const cf = nodeById.get(id).callFrame || {};
    return { fn: (cf.functionName || '(anon)') + '@' + String(cf.url || '').split('/').pop().split('?')[0] + ':' + (cf.lineNumber ?? '?'), us };
  }).sort((a, b) => b.us - a.us).slice(0, n);
  return arr.map((x) => `${x.fn} ${(x.us / 1000).toFixed(1)}ms`);
};

// ---------- 单轮 ----------
const runOnce = async (target, profName, round, label) => {
  const prof = PROFILES[profName];
  const cdp = CDP[target];
  if (!cdp) return { label, valid: false, error: 'no-target' };
  const { send, ev } = cdp;
  await send('Page.bringToFront'); await sleep(200);
  const wi = JSON.parse(await ev(`JSON.stringify({ dpr: window.devicePixelRatio || 1 })`));
  await ev(`(async () => { await window.api.dragBenchArm('${target}'); return 1; })()`);
  // 摆位 / 最大化
  if (args.max === '1' && target === 'main') {
    await ev(`(async () => {
      await window.api.dragBenchPlace({ target: 'main', bounds: { x: 200, y: 150, width: 1200, height: 800 } });
      window.api.windowControl('maximize');
      return 1;
    })()`);
    await sleep(700);
  } else {
    const bounds = prof.place === 'extreme'
      ? (target === 'mini'
        ? { x: Math.round(40 / wi.dpr - 170), y: 200, width: 340, height: 520 }
        : { x: Math.round(40 / wi.dpr - 600), y: 150, width: 1200, height: 800 })
      : (target === 'mini'
        ? { x: 800, y: 200, width: 340, height: 520 }
        : { x: 200, y: 150, width: 1200, height: 800 });
    await ev(`(async () => { await window.api.dragBenchPlace(${JSON.stringify({ target, bounds })}) ; return 1; })()`);
    await sleep(300);
  }
  if (!String(await ev(`document.visibilityState`)).startsWith('visible')) return { label, valid: false, error: 'not-visible' };
  // 重置遥测
  await ev(`window.__tel.raf = []; window.__tel.mm = 0; window.__tel.mo = 0; window.__tel.ml = 0; window.__tel.mut = 0; window.__tel.hiddenFlip = 0; window.__efp = []; window.__act = []; window.__gcs = []; window.__clsDiff = {}; window.__tel.lastHidden = document.body.classList.contains('cursor-hidden'); window.__tel.armed = true;`);
  await send('Performance.enable').catch(() => {});
  const mBefore = metricSum(await send('Performance.getMetrics'));
  if (args.prof === '1') { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 }); await send('Profiler.start'); }
  const dxSpec = prof.distX(wi.dpr);
  const dy = Math.round((prof.dyRatio || 0) * wi.dpr);
  const psOut = psDrag(dxSpec, dy, prof.durMs, target, args.input || 'warp');
  const releaseAt = Date.now();
  await sleep(700);
  await ev(`window.__tel.armed = false;`);
  let profile = null;
  if (args.prof === '1') { const pr = await send('Profiler.stop'); profile = pr?.result?.profile || pr?.profile || null; }
  const mAfter = metricSum(await send('Performance.getMetrics'));
  const tel = JSON.parse(await ev(`JSON.stringify({ raf: window.__tel.raf, mm: window.__tel.mm, mo: window.__tel.mo, ml: window.__tel.ml, mut: window.__tel.mut, hiddenFlip: window.__tel.hiddenFlip })`));
  const hot = JSON.parse(await ev(`JSON.stringify({ efp: window.__efp || [], act: window.__act || [], gcs: window.__gcs || [], clsDiff: window.__clsDiff || {}, wrapErr: window.__wrapErr || null })`));
  const sumStat = (arr) => arr.length ? `${arr.length}次/总${Math.round(arr.reduce((x, y) => x + y, 0))}ms/最慢${Math.max(...arr)}ms` : '0次';
  const moves = JSON.parse(await ev(`JSON.stringify(window.__nyProbeMoves || [])`));
  const dj = JSON.parse(await ev(`(async () => JSON.stringify(await window.api.dragBenchDump()))()`));
  // rAF 间隔
  const rafs = tel.raf; let rafAvg = 0, rafMax = 0, rafLong = 0;
  if (rafs.length > 1) {
    let sum = 0;
    for (let i = 1; i < rafs.length; i++) { const g = rafs[i] - rafs[i - 1]; sum += g; if (g > rafMax) rafMax = g; if (g > 20) rafLong++; }
    rafAvg = sum / (rafs.length - 1);
  }
  const dxM = psOut.match(/dx=(\d+)/); const loopM = psOut.match(/move-loop: steps=\d+ realMs=(\d+)/); const zigM = psOut.match(/zig-stats: legs=\d+ path=(\d+) realMs=(\d+)/);
  let nominalDIP = 0;
  if (loopM && dxM) nominalDIP = (Number(dxM[1]) / Math.max(1, Number(loopM[1]))) * 1000 / wi.dpr;
  else if (zigM) nominalDIP = (Number(zigM[1]) / Math.max(1, Number(zigM[2]))) * 1000 / wi.dpr;
  const data = analyze({ samples: dj.samples, ipc: dj.ipc, renderer: moves, releaseAt, dpr: wi.dpr, nominalDipPxS: nominalDIP });
  const d = (k) => Math.round(((mAfter[k] || 0) - (mBefore[k] || 0)) * 1000) / 1000;
  const out = {
    label, valid: data.valid, ...data,
    efpStat: sumStat(hot.efp), actStat: sumStat(hot.act), gcsStat: sumStat(hot.gcs),
    efpMax: hot.efp.length ? Math.max(...hot.efp) : 0, efpCount: hot.efp.length,
    nominalDIP: Math.round(nominalDIP),
    rafCount: rafs.length, rafAvg: Math.round(rafAvg * 10) / 10, rafMax: Math.round(rafMax * 10) / 10, rafLong,
    mouseMoves: tel.mm, mouseOutNull: tel.mo, mouseLeave: tel.ml, bodyClassMut: tel.mut, hiddenFlip: tel.hiddenFlip,
    layoutDelta: d('LayoutCount'), recalcDelta: d('RecalcStyleCount'),
    layoutMs: Math.round(d('LayoutDuration') * 1000), recalcMs: Math.round(d('RecalcStyleDuration') * 1000),
    scriptMs: Math.round(d('ScriptDuration') * 1000), taskMs: Math.round(d('TaskDuration') * 1000),
    top: args.prof === '1' ? topFns(profile, 10) : undefined,
  };
  if (args.trace === '1' && dj.samples && dj.samples.length) {
    const s0 = dj.samples[0].t;
    console.log('   TRACE t/wx/cx: ' + dj.samples.filter((_, i) => i % 2 === 0).map((s) => `${s.t - s0}:${s.wx}/${s.cx}`).join(' '));
  }
  const evs = (dj.events || []);
  if (evs.length && dj.samples && dj.samples.length) {
    const s0 = dj.samples[0].t;
    console.log('   events:', evs.map((e) => e.tag + '@+' + Math.round(e.t - s0) + 'ms').join(' '));
  }
  const clsTop = Object.entries(hot.clsDiff || {}).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => k + '×' + v).join(' ');
  if (clsTop) console.log('   bodyClassDiff:', clsTop);
  console.log(`[${label}] ${out.valid ? '' : (data.error || '无效 ')}停顿=${out.longestStallMs}ms×${out.stallCount} 滞后=${out.maxLagPx}px/${out.lagMs}ms/${out.lagFrames}帧 追尾=${out.afterReleaseJumpPx}px | rAF ${out.rafCount}帧 avg${out.rafAvg}ms max${out.rafMax}ms >20ms×${out.rafLong} | 事件 mm=${out.mouseMoves} outNull=${out.mouseOutNull} leave=${out.mouseLeave} bodyMut=${out.bodyClassMut} hiddenFlip=${out.hiddenFlip} | 热路径: elementFromPoint=${out.efpStat} :active=${out.actStat} getComputedStyle=${out.gcsStat} | Layout+${out.layoutDelta}(${out.layoutMs}ms) Recalc+${out.recalcDelta}(${out.recalcMs}ms) Script=${out.scriptMs}ms Task=${out.taskMs}ms | ${(psOut.match(/(?:move-loop|zig-stats|drag-done)[^\r\n]*/g) || []).join(' | ')}`);
  if (out.top && out.top.length) console.log('   top:', out.top.slice(0, 6).join(' | '));
  return out;
};

// renderer 探针（在主/小窗各装一次）
for (const t of ['main', 'mini']) {
  if (!CDP[t]) continue;
  await CDP[t].ev(`(() => {
    if (window.__nyProbeInstalled) return true;
    window.__nyProbeInstalled = true;
    window.__nyProbeMoves = [];
    window.addEventListener('mousemove', (e) => { if (window.__npmArmed) window.__nyProbeMoves.push({ t: Date.now(), sx: e.screenX, sy: e.screenY }); }, true);
    return true;
  })()`);
}
const armProbe = async (cdp) => cdp.ev(`window.__nyProbeMoves = []; window.__npmArmed = true;`);
const disarmProbe = async (cdp) => cdp.ev(`window.__npmArmed = false;`);
// 让 analyze 的 renderer 时间线用 __nyProbeMoves（与 __nyProbe.moves 区分）
const wrapRun = async (target, profName, round) => {
  const label = `${target}/${profName}#${round}${args.cursor === '1' ? '+cur' : ''}${args.theme ? '+' + args.theme : ''}${args.bulk ? '+dom' + args.bulk : ''}${args.max === '1' ? '+max' : ''}${args.prof === '1' ? '+prof' : ''}${args.input === 'sendinput' ? '+SENDINPUT' : ''}`;
  await armProbe(CDP[target]);
  const r = await runOnce(target, profName, round, label);
  await disarmProbe(CDP[target]).catch(() => {});
  return r;
};

const results = [];
for (const tg of targets) {
  for (const pn of profNames) {
    for (let i = 1; i <= rounds; i++) {
      try { results.push(await wrapRun(tg, pn, i)); } catch (e) { console.log(`[${tg}/${pn}#${i}] 异常: ${e.message}`); results.push({ label: `${tg}/${pn}#${i}`, valid: false, error: e.message }); }
    }
  }
}
main.ws.close(); if (mini) mini.ws.close();
writeFileSync(OUT, JSON.stringify({ flags: args, capturedAt: new Date().toISOString(), results }, null, 2));
console.log(`\n报告：${OUT}`);
