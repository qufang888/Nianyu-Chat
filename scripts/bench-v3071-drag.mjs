#!/usr/bin/env node
/**
 * bench-v3071-drag.mjs — v3.0.71 拖拽顺滑实证基准（修复前后对比 + 极限速度档）。
 *
 * 前置：应用以 `NY_DRAG_BENCH=1 npx electron . --remote-debugging-port=9222` 运行。
 *   - NY_DRAG_POLL=0 → 基线（纯渲染层 mousemove 路径）
 *   - NY_DRAG_POLL 不设 → 修复后（主进程 8ms 轮询接管）
 *
 * 用法：node scripts/bench-v3071-drag.mjs [caseFilter]
 *   caseFilter 可选（按 id 子串过滤，如 flash / zig / extreme / mini / normal）。
 *
 * 手法（参考根目录 _gui_drag*.mjs 既有 GUI 基准）：Win32 SendInput 真鼠标按住标题栏拖动，
 * 同时采集：
 *   1. 渲染层收到并处理的 mousemove（CDP 注入捕获监听打点）；
 *   2. 主进程收到 window-drag-to 的到达时间线（drag-bench:arm 打点）；
 *   3. 目标窗口实际位置（主进程 8ms 采样 getBounds）vs 光标真实位置（getCursorScreenPoint）；
 *   4. 轮询 tick 实际到达节奏（poll 回调内打点）与写位（SetWindowPos）节奏（flushDragTo 内打点）。
 *
 * 工况（每个 case 3 轮，无效轮自动重试）：
 *   normal-main-clean/load   1000px/s × 1.1s 主窗（原有档）
 *   extreme-main-clean/load  0.5s 划过整个主屏宽度（≈4000~5000px/s）主窗
 *   extreme-mini-clean       0.5s 整屏 小窗
 *   flash-main-clean         A 档：0.1s 划过整屏（≈19000~25000px/s）主窗
 *   flash-mini-clean         A 档：0.1s 整屏 小窗
 *   zig-main-clean           B 档：不规则折返 0.7s（10~40ms 随机换向，100~400px/段，覆盖整屏）主窗
 *   zig-mini-clean           B 档：折返 小窗（贴边吸附回弹检测）
 *
 * 判定指标：最长停顿（目标 ≤32ms）、最大滞后 px / ms / 帧数（按 displayFrequency 折算）、
 * 松手追尾 px、松手后停表延迟（目标 ≤100ms）、折返回弹次数/幅度（小窗吸附）、tick/写位实际节奏。
 * 结果 JSON 写入仓库外 H:/NY/_bench_v3071_report.json。
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const CDP_PORT = 9222;
const OUT = resolve(import.meta.dirname, '../../', '_bench_v3071_report.json');
const LOAD_CHUNK_BUSY_MS = 120;  // 合成负载：每块忙循环时长（模拟重渲染帧）
const LOAD_CHUNK_IDLE_MS = 30;   // 合成负载：块间让出
const FILTER = process.argv[2] || '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 档位定义 ----------
const PROFILES = {
  normal: { label: '1000px/s', durMs: 1100, dyRatio: 120, distX: (dpr) => Math.round(1000 * 1.1 * dpr), place: 'normal' },
  extreme: { label: '0.5s整屏', durMs: 500, dyRatio: 60, distX: () => 'full', place: 'extreme' },
  flash: { label: '0.1s整屏', durMs: 100, dyRatio: 0, distX: () => 'full', place: 'extreme' },
  zig: { label: '折返0.7s', durMs: 700, dyRatio: 0, distX: () => 'zig', place: 'normal' },
};

// ---------- CDP 连接（主窗 + 小窗） ----------
const listTargets = async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json());

const list = await listTargets();
if (!list.find((t) => t.type === 'page' && t.url.includes('dist/index.html') && !t.url.includes('#mini'))) {
  // 主窗可能在托盘（未创建/隐藏）：经悬浮球页 showMainWindow() 唤出
  const ball = list.find((t) => t.url.includes('floating-ball.html'));
  if (ball) {
    const bws = new WebSocket(ball.webSocketDebuggerUrl);
    let bid = 0;
    const bp = new Map();
    bws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && bp.has(m.id)) { bp.get(m.id)(m); bp.delete(m.id); } };
    await new Promise((r) => bws.onopen = r);
    bws.send(JSON.stringify({ id: ++bid, method: 'Runtime.evaluate', params: { expression: 'window.api.showMainWindow().then(() => "ok")', awaitPromise: true, returnByValue: true } }));
    await sleep(2500);
    bws.close();
  }
}

const connect = async (target) => {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((r) => ws.onopen = r);
  const send = (method, params = {}) => new Promise((res) => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (!r || !r.result || r.result.exceptionDetails) {
      console.error('EVAL 异常:', expr.slice(0, 70), JSON.stringify(r).slice(0, 300));
    }
    return r?.result?.result?.value;
  };
  await ev(`(() => {
    if (!window.__nyProbeInstalled) {
      window.__nyProbeInstalled = true;
      window.__nyProbe = { armed: false, moves: [] };
      window.addEventListener('mousemove', (e) => {
        if (window.__nyProbe && window.__nyProbe.armed) {
          window.__nyProbe.moves.push({ t: Date.now(), sx: e.screenX, sy: e.screenY });
        }
      }, true);
    }
    return true;
  })()`);
  return { ws, send, ev, targetId: target.id };
};

let mainTarget = (await listTargets()).find((t) => t.type === 'page' && t.url.includes('dist/index.html') && !t.url.includes('#mini'));
if (!mainTarget) { console.error('未找到主窗页面（dist/index.html）'); process.exit(2); }
const mainCdp = await connect(mainTarget);

// 小窗：确保打开（miniOpen），连上它的 page target（url 含 #mini）
const ensureMini = async () => {
  let t = (await listTargets()).find((x) => x.type === 'page' && x.url.includes('#mini'));
  if (!t) {
    await mainCdp.ev(`window.api.miniOpen ? window.api.miniOpen().then(() => 'opened') : 'no-api'`);
    await sleep(1500);
    t = (await listTargets()).find((x) => x.type === 'page' && x.url.includes('#mini'));
  }
  if (!t) return null;
  return { target: t, cdp: await connect(t) };
};
const miniInfo = await ensureMini();
const CDP = { main: mainCdp, mini: miniInfo ? miniInfo.cdp : null };

// ---------- SendInput 真鼠标拖动（PowerShell P/Invoke，参考既有 GUI 基准手法） ----------
// 物理像素坐标系（SetProcessDPIAware）；落点从目标窗 OS 窗口矩形取标题栏中点。
// dxArg: 数字 | 'full'（扫到主屏右缘） | 'zig'（B 档：随机折返，dur 为总时长）。
const PS_SCRIPT = `$src = @"
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public class M {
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
  public const uint LEFTDOWN=2, LEFTUP=4;
  static INPUT[] Make(uint flags) {
    INPUT[] a = new INPUT[1]; a[0].type = 0;
    a[0].mi.dwFlags = flags;
    return a;
  }
  public static void Down() { SendInput(1, Make(LEFTDOWN), Marshal.SizeOf(typeof(INPUT))); }
  public static void Up() { SendInput(1, Make(LEFTUP), Marshal.SizeOf(typeof(INPUT))); }
  public static List<object[]> FindElectronWindows() {
    var res = new List<object[]>();
    uint[] pids = GetElectronPids();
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
  public static uint[] GetElectronPids() {
    var ps = System.Diagnostics.Process.GetProcessesByName("electron");
    var arr = new uint[ps.Length];
    for (int i = 0; i < ps.Length; i++) arr[i] = (uint)ps[i].Id;
    return arr;
  }
}
"@
Add-Type -TypeDefinition $src
[M]::SetProcessDPIAware() | Out-Null
[M]::timeBeginPeriod(1) | Out-Null
$dxArg = $args[0]; $dy = [int]$args[1]; $dur = [int]$args[2]; $target = $args[3]
$wins = [M]::FindElectronWindows()
if ($wins.Count -eq 0) { Write-Output "NO-ELECTRON-WINDOW"; exit 1 }
$cands = New-Object System.Collections.ArrayList
foreach ($w in $wins) {
  $w3 = [int]$w[3]; $w4 = [int]$w[4]
  if ($target -eq "mini") {
    # 小窗物理尺寸带（340x520 DIP × 缩放）；主窗（>900 宽）与球窗（<200）被排除
    if ($w3 -ge 230 -and $w3 -le 480 -and $w4 -ge 330 -and $w4 -le 720) { [void]$cands.Add($w) }
  } else {
    [void]$cands.Add($w)
  }
}
if ($cands.Count -eq 0) { Write-Output "NO-TARGET-WINDOW:$target"; exit 1 }
$best = $null; $bestArea = 0
foreach ($w in $cands) { $a = [int]$w[3] * [int]$w[4]; if ($a -gt $bestArea) { $bestArea = $a; $best = $w } }
$sx = [int]$best[1] + [int]([int]$best[3] / 2)
$sy = [int]$best[2] + 20
$screenW = [M]::GetSystemMetrics(0)
$screenH = [M]::GetSystemMetrics(1)
if ($dxArg -eq "full") {
  $dx = $screenW - $sx - 4
  if ($dx -lt 300) { Write-Output "FULL-SWEEP-TOO-SHORT dx=$dx sx=$sx rect=$($best[1]),$($best[2]),$($best[3]),$($best[4])"; exit 1 }
} elseif ($dxArg -ne "zig") {
  $dx = [int]$dxArg
}
$pt = New-Object M+POINT
$pt.x = $sx; $pt.y = $sy
$under = [M]::WindowFromPoint($pt)
$root = [M]::GetAncestor($under, 2)
if ($root -ne [IntPtr]$best[0] -and $under -ne [IntPtr]$best[0]) { Write-Output "CLICK-MISS hwnd=$($best[0]) under=$under root=$root point=$sx,$sy rect=$($best[1]),$($best[2]),$($best[3]),$($best[4])"; exit 1 }
if ($dxArg -ne "zig") {
  Write-Output "drag-from: $sx,$sy rect=$($best[1]),$($best[2]),$($best[3]),$($best[4]) dx=$dx dy=$dy dur=$dur target=$target screen=$($screenW)x$($screenH)"
  $steps = [Math]::Max(2, [int]$dur)
  [System.Threading.Thread]::Sleep(120)
  [M]::SetCursorPos($sx, $sy) | Out-Null; [System.Threading.Thread]::Sleep(80)
  [M]::Down(); [System.Threading.Thread]::Sleep(60)
  # Stopwatch 绝对时间表调度：Sleep(ms) 实际粒度 ~15.6ms，逐 step sleep 会让 0.5s/0.1s 整屏拖慢到 1s+
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  for ($i = 1; $i -le $steps; $i++) {
    $due = [int]($dur * $i / $steps)
    while ($sw.ElapsedMilliseconds -lt $due) { [System.Threading.Thread]::Sleep(1) }
    [M]::SetCursorPos([int]($sx + $dx * $i / $steps), [int]($sy + $dy * $i / $steps)) | Out-Null
  }
  $realMs = $sw.ElapsedMilliseconds
  Write-Output "move-loop: steps=$steps dur=$dur realMs=$realMs"
  [System.Threading.Thread]::Sleep(60)
} else {
  # B 档：不规则折返——每 10~40ms 随机换方向（上下左右/斜向），单段 100~400px，覆盖整屏，总时长 $dur
  Write-Output "drag-from: $sx,$sy rect=$($best[1]),$($best[2]),$($best[3]),$($best[4]) dx=zig dur=$dur target=$target screen=$($screenW)x$($screenH)"
  $rnd = New-Object System.Random
  $x = $sx; $y = $sy
  [System.Threading.Thread]::Sleep(120)
  [M]::SetCursorPos($x, $y) | Out-Null; [System.Threading.Thread]::Sleep(80)
  [M]::Down(); [System.Threading.Thread]::Sleep(60)
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $legs = 0; $path = 0.0
  $dirs = @(@(1,0),@(-1,0),@(0,1),@(0,-1),@(1,1),@(1,-1),@(-1,1),@(-1,-1))
  while ($sw.ElapsedMilliseconds -lt $dur) {
    $legMs = $rnd.Next(10, 41)
    $legLen = $rnd.Next(100, 401)
    $d = $dirs[$rnd.Next(0, 8)]
    $tx = [int]($x + $d[0] * $legLen)
    $ty = [int]($y + $d[1] * $legLen)
    # clamp 进屏幕（留 30px 边距，光标不出屏）
    if ($tx -lt 30) { $tx = 30 }; if ($tx -gt $screenW - 30) { $tx = $screenW - 30 }
    if ($ty -lt 30) { $ty = 30 }; if ($ty -gt $screenH - 30) { $ty = $screenH - 30 }
    $legs++
    $path += [Math]::Sqrt(($tx - $x) * ($tx - $x) + ($ty - $y) * ($ty - $y))
    $subs = [Math]::Max(1, [int]($legMs / 3))
    $legStart = $sw.ElapsedMilliseconds
    for ($s = 1; $s -le $subs; $s++) {
      $due = $legStart + [int]($legMs * $s / $subs)
      while ($sw.ElapsedMilliseconds -lt $due) { [System.Threading.Thread]::Sleep(1) }
      [M]::SetCursorPos([int]($x + ($tx - $x) * $s / $subs), [int]($y + ($ty - $y) * $s / $subs)) | Out-Null
    }
    $x = $tx; $y = $ty
  }
  Write-Output "zig-stats: legs=$legs path=$([int]$path) realMs=$($sw.ElapsedMilliseconds)"
  [System.Threading.Thread]::Sleep(50)
}
# 安全释放：先把光标收回到目标窗标题栏中部再松开（绝不落在 ✕ 等按钮上）
$wins2 = [M]::FindElectronWindows()
$rel = $null; $relArea = 0
foreach ($w in $wins2) {
  $w3 = [int]$w[3]; $w4 = [int]$w[4]
  if ($target -eq "mini") { if (-not ($w3 -ge 230 -and $w3 -le 480 -and $w4 -ge 330 -and $w4 -le 720)) { continue } }
  $a = $w3 * $w4; if ($a -gt $relArea) { $relArea = $a; $rel = $w }
}
if ($rel -ne $null) {
  [M]::SetCursorPos([int]([int]$rel[1] + [int]([int]$rel[3] / 2)), [int]([int]$rel[2] + 20)) | Out-Null
  [System.Threading.Thread]::Sleep(30)
}
[M]::Up()
Write-Output "drag-done"
`;
const psDrag = (dx, dy, durationMs, target) => {
  const tmp = resolve(import.meta.dirname, '../../', '_bench_v3071_sendinput.ps1');
  writeFileSync(tmp, PS_SCRIPT);
  const out = execFileSync('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', tmp,
    String(dx), String(dy), String(durationMs), String(target)], { encoding: 'utf8' });
  if (/NO-ELECTRON-WINDOW|NO-TARGET-WINDOW|CLICK-MISS|FULL-SWEEP-TOO-SHORT/.test(out)) throw new Error('拖拽落点校验失败: ' + out.trim());
  return out;
};

// ---------- 指标计算 ----------
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const gapStats = (arr) => {
  let max = 0, sum = 0, n = 0;
  for (let i = 1; i < arr.length; i++) { const d = arr[i] - arr[i - 1]; if (d > max) max = d; sum += d; n++; }
  return { count: arr.length, maxGapMs: max, avgMs: n ? Math.round((sum / n) * 10) / 10 : 0 };
};
const analyze = ({ samples, ipc, renderer, ticks, writes, displayFrequency, workArea, releaseAt, dpr, nominalDipPxS, minEvents }) => {
  const freq = displayFrequency || 60;
  const dragStartT = renderer.length ? renderer[0].t : (ipc.length ? ipc[0].t : null);
  if (!dragStartT) return { error: '无拖动', valid: false };
  const inWin = samples.filter((s) => s.t >= dragStartT - 50 && s.t <= releaseAt + 400);
  if (inWin.length < 10) return { error: '采样不足', valid: false };
  let anchorIdx = -1;
  for (let i = 1; i < inWin.length; i++) {
    if (dist(inWin[i].wx, inWin[i].wy, inWin[i - 1].wx, inWin[i - 1].wy) > 0.25) { anchorIdx = i - 1; break; }
  }
  if (anchorIdx < 0) return { error: '窗口未移动', valid: false };
  const offx = inWin[anchorIdx].cx - inWin[anchorIdx].wx;
  const offy = inWin[anchorIdx].cy - inWin[anchorIdx].wy;
  let longestStallMs = 0, stallStart = -1, stallCount = 0, maxLagPx = 0, endLagPx = 0;
  let afterReleaseJumpPx = 0, bounceCount = 0, maxBouncePx = 0, dirFlipCount = 0;
  const wa = workArea || { x: 0, y: 0, width: 2560, height: 1440 };
  const SNAP_EDGE_BAND = 14; // MINI_SNAP_PX=12 + 2 容差：仅贴近 workArea 边缘才可能发生吸附
  let prev = inWin[anchorIdx];
  for (let i = anchorIdx + 1; i < inWin.length; i++) {
    const s = inWin[i];
    const lag = dist(s.cx - offx, s.cy - offy, s.wx, s.wy);
    if (s.t <= releaseAt) {
      maxLagPx = Math.max(maxLagPx, lag);
      endLagPx = lag;
      // 反向位移拆分：
      //  (a) 吸附回弹/抖动 = 窗口贴近 workArea 边缘带（≤14px）且反向位移 ≤16px（MINI_SNAP_PX=12 量级）
      //  (b) 滞后方向反转 = 其余反向步（跟随滞后 ~1-4 帧时，光标急折返回导致的正常瞬态，非吸附）
      const cdx = s.cx - prev.cx, cdy = s.cy - prev.cy;
      const wdx = s.wx - prev.wx, wdy = s.wy - prev.wy;
      const cMove = Math.hypot(cdx, cdy), wMove = Math.hypot(wdx, wdy);
      if (cMove > 2 && wMove > 0.5 && (cdx * wdx + cdy * wdy) < 0) {
        const edgeDist = Math.min(
          Math.abs(prev.wx - wa.x), Math.abs(prev.wx + (prev.ww || 0) - (wa.x + wa.width)),
          Math.abs(prev.wy - wa.y), Math.abs(prev.wy + (prev.wh || 0) - (wa.y + wa.height)),
        );
        if (edgeDist <= SNAP_EDGE_BAND && wMove <= 16) {
          bounceCount++;
          maxBouncePx = Math.max(maxBouncePx, wMove);
        } else {
          dirFlipCount++;
        }
      }
    }
    const cMoved = dist(s.cx, s.cy, prev.cx, prev.cy);
    const wMoved = dist(s.wx, s.wy, prev.wx, prev.wy);
    if (cMoved > 1.5 && wMoved < 0.25) {
      if (stallStart < 0) { stallStart = prev.t; if (s.t <= releaseAt) stallCount++; }
      longestStallMs = Math.max(longestStallMs, s.t - stallStart);
    } else stallStart = -1;
    if (s.t > releaseAt && s.t < releaseAt + 300) {
      afterReleaseJumpPx = Math.max(afterReleaseJumpPx, dist(s.wx, s.wy, prev.wx, prev.wy));
    }
    prev = s;
  }
  // 松手后停表延迟（最后一次写位时刻 - 松手时刻）与停表后漂移
  const postWrites = (writes || []).filter((t) => t >= releaseAt - 20 && t <= releaseAt + 400);
  const stopLatencyMs = postWrites.length ? Math.max(0, postWrites[postWrites.length - 1] - releaseAt) : 0;
  const posAtStop = inWin.find((s) => s.t >= releaseAt + 120) || inWin[inWin.length - 1];
  const posAtEnd = inWin[inWin.length - 1];
  const postStopDriftPx = Math.round(dist(posAtStop.wx, posAtStop.wy, posAtEnd.wx, posAtEnd.wy) * 10) / 10;
  // 实测速度（拖动主段：光标位移/时间，DIP；折返档看路径均速 avg）
  const c0 = inWin[anchorIdx];
  let c1 = inWin[anchorIdx];
  let pathLen = 0;
  for (let i = anchorIdx + 1; i < inWin.length; i++) {
    if (inWin[i].t > releaseAt) break;
    pathLen += dist(inWin[i].cx, inWin[i].cy, inWin[i - 1].cx, inWin[i - 1].cy);
    c1 = inWin[i];
  }
  const dragDurMs = Math.max(1, c1.t - c0.t);
  const speedDipPxS = Math.round((Math.hypot(c1.cx - c0.cx, c1.cy - c0.cy) / dragDurMs) * 1000);
  const avgSpeedDipPxS = Math.round((pathLen / dragDurMs) * 1000);
  // 名义速度（PS 精确时间表实测：整屏 dx / move-loop realMs；折返为 path/realMs）优先，
  // 光标采样折算作为兜底（拖后 60ms 停顿与安全释放回心会稀释采样折算速度）
  const effSpeedDipPxS = nominalDipPxS > 0 ? Math.round(nominalDipPxS) : speedDipPxS;
  const speedPhysPxS = Math.round(effSpeedDipPxS * (dpr || 1));
  const lagMs = effSpeedDipPxS > 0 ? (maxLagPx / effSpeedDipPxS) * 1000 : 0;
  const lagFrames = Math.round(((lagMs * freq) / 1000) * 10) / 10;
  // 窗口更新节奏（拖动期）
  let maxWinGapMs = 0, winUpdates = 0, lastMoveT = -1;
  prev = inWin[0];
  for (let i = 1; i < inWin.length; i++) {
    const s = inWin[i];
    if (dist(s.wx, s.wy, prev.wx, prev.wy) > 0.25) {
      winUpdates++;
      if (lastMoveT >= 0) maxWinGapMs = Math.max(maxWinGapMs, s.t - lastMoveT);
      lastMoveT = s.t;
    }
    prev = s;
  }
  let maxMoveGapMs = 0;
  for (let i = 1; i < renderer.length; i++) maxMoveGapMs = Math.max(maxMoveGapMs, renderer[i].t - renderer[i - 1].t);
  let maxIpcGapMs = 0;
  for (let i = 1; i < ipc.length; i++) maxIpcGapMs = Math.max(maxIpcGapMs, ipc[i].t - ipc[i - 1].t);
  const tickStats = gapStats((ticks || []).filter((t) => t >= dragStartT && t <= releaseAt + 150));
  const writeStats = gapStats((writes || []).filter((t) => t >= dragStartT && t <= releaseAt + 150));
  const minEv = minEvents || 20;
  const valid = renderer.length >= minEv && ipc.length >= minEv;
  return {
    longestStallMs, stallCount, maxLagPx: Math.round(maxLagPx * 10) / 10,
    lagMs: Math.round(lagMs * 10) / 10, lagFrames,
    endLagPx: Math.round(endLagPx * 10) / 10,
    afterReleaseJumpPx: Math.round(afterReleaseJumpPx * 10) / 10,
    stopLatencyMs, postStopDriftPx,
    bounceCount, maxBouncePx: Math.round(maxBouncePx * 10) / 10, dirFlipCount,
    speedDipPxS: effSpeedDipPxS, cursorSpeedDipPxS: speedDipPxS, avgSpeedDipPxS, speedPhysPxS, dragDurMs,
    winUpdates, maxWinGapMs, maxMoveGapMs, maxIpcGapMs,
    tickCount: tickStats.count, tickMaxGapMs: tickStats.maxGapMs, tickAvgMs: tickStats.avgMs,
    writeCount: writeStats.count, writeMaxGapMs: writeStats.maxGapMs, writeAvgMs: writeStats.avgMs,
    displayFrequency: freq,
    rendererMoves: renderer.length, ipcCount: ipc.length, samples: inWin.length,
    valid,
  };
};

// ---------- 单轮测量 ----------
const runOnce = async (caseDef, roundLabel) => {
  const { profile: profKey, target, load } = caseDef;
  const prof = PROFILES[profKey];
  const cdp = CDP[target];
  if (!cdp) return { label: roundLabel, error: 'no-target', valid: false };
  const { send, ev } = cdp;
  await send('Page.bringToFront'); await sleep(250);
  if (!(await ev('!!window.api && !!window.api.dragBenchArm'))) {
    console.error('window.api.dragBenchArm 不存在：应用必须以 NY_DRAG_BENCH=1 启动');
    process.exit(2);
  }
  const wi = JSON.parse(await ev(`JSON.stringify({
    dpr: window.devicePixelRatio || 1,
    tb: (() => { const t = document.querySelector('.custom-titlebar'); const r = t.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })(),
  })`));
  if (!wi.tb) return { label: roundLabel, error: 'no-titlebar', valid: false };
  // 摆位：极限整屏档把窗口贴近左缘（让「划过整屏」有整屏宽度可扫）；其余档摆中位。
  // 顺序：先 place 再 arm——arm 里做 show/moveTop/focus，保证摆位后仍是最前窗口（Z 序）。
  let bounds;
  if (prof.place === 'extreme') {
    bounds = target === 'mini'
      ? { x: Math.round(40 / wi.dpr - 170), y: 200, width: 340, height: 520 }
      : { x: Math.round(40 / wi.dpr - 600), y: 150, width: 1200, height: 800 };
  } else {
    bounds = target === 'mini'
      ? { x: 800, y: 200, width: 340, height: 520 }
      : { x: 200, y: 150, width: 1200, height: 800 };
  }
  await ev(`(async () => { await window.api.dragBenchPlace(${JSON.stringify({ target, bounds })}); })()`);
  await ev(`(async () => { await window.api.dragBenchArm('${target}'); })()`);
  await sleep(300);
  const vis = await ev(`document.visibilityState + '|' + document.hasFocus()`);
  // 只要求「可见 + 在 Z 序最前」（arm 的 moveTop 保证；PS 侧还有 WindowFromPoint 落点校验）。
  // Windows 限制后台进程抢前台键盘焦点，hasFocus 可能为 false —— mousedown 自身会激活窗口，
  // 不影响真鼠标拖动有效性，故不作为失败条件（此前误杀 zig-main 全部轮次）。
  if (!String(vis).startsWith('visible')) {
    console.error(`前台校验失败（${vis}），本轮跳过`);
    await ev(`(async () => { await window.api.dragBenchDump(); })()`);
    return { label: roundLabel, error: 'not-focused', valid: false };
  }
  await ev(`window.__nyProbe.moves = []; window.__nyProbe.armed = true;`);
  if (load) {
    await ev(`(async () => {
      window.__nyLoadUntil = Date.now() + ${prof.durMs + 400};
      (function loop() {
        if (Date.now() >= window.__nyLoadUntil) return;
        const t0 = performance.now();
        while (performance.now() - t0 < ${LOAD_CHUNK_BUSY_MS}) { /* 忙循环 */ }
        setTimeout(loop, ${LOAD_CHUNK_IDLE_MS});
      })();
    })()`);
  }
  const dxSpec = prof.distX(wi.dpr);
  const dy = Math.round(prof.dyRatio * wi.dpr);
  const psOut = psDrag(dxSpec, dy, prof.durMs, target);
  // psDrag 在 Up() 后返回 → 此刻即「真实松手时刻」（含 PowerShell 启动开销，比 t0 估算准）
  const releaseAt = Date.now();
  await sleep(900);
  await ev(`window.__nyProbe.armed = false;`);
  const dump = await ev(`(async () => JSON.stringify(await window.api.dragBenchDump()))()`);
  const renderer = await ev(`JSON.stringify(window.__nyProbe.moves)`);
  const dj = JSON.parse(dump);
  // 名义速度：PS 输出是精确时间表实测（整屏 dx / realMs；折返 path / realMs）
  const dxM = psOut.match(/dx=(\d+)/);
  const loopM = psOut.match(/move-loop: steps=\d+ dur=\d+ realMs=(\d+)/);
  const zigM = psOut.match(/zig-stats: legs=\d+ path=(\d+) realMs=(\d+)/);
  let nominalPhys = 0;
  if (loopM && dxM) nominalPhys = (Number(dxM[1]) / Math.max(1, Number(loopM[1]))) * 1000;
  else if (zigM) nominalPhys = (Number(zigM[1]) / Math.max(1, Number(zigM[2]))) * 1000;
  const data = analyze({
    samples: dj.samples, ipc: dj.ipc, renderer: JSON.parse(renderer),
    ticks: dj.ticks, writes: dj.writes, displayFrequency: dj.displayFrequency, workArea: dj.workArea,
    releaseAt, dpr: wi.dpr,
    nominalDipPxS: nominalPhys > 0 ? nominalPhys / (wi.dpr || 1) : 0,
    minEvents: prof.durMs <= 150 ? 6 : 20,
  });
  if (!data.valid) {
    console.log(`[${roundLabel}] ⚠无效轮 (${data.error || '拖动未生效'})`);
    return { label: roundLabel, ...data, valid: false };
  }
  const psNote = (psOut.match(/(?:move-loop|zig-stats):[^\r\n]*/) || [''])[0].trim();
  console.log(`[${roundLabel}] 速度≈${data.speedDipPxS}px/s(路径均速${data.avgSpeedDipPxS}) 停顿=${data.longestStallMs}ms×${data.stallCount} 滞后=${data.maxLagPx}px=${data.lagMs}ms=${data.lagFrames}帧@${data.displayFrequency}Hz 松手滞后=${data.endLagPx}px 追尾=${data.afterReleaseJumpPx}px 停表=${data.stopLatencyMs}ms 漂移=${data.postStopDriftPx}px 吸附回弹=${data.bounceCount}次/最大${data.maxBouncePx}px 滞后反转=${data.dirFlipCount} tick=${data.tickAvgMs}ms(峰值${data.tickMaxGapMs}) 写位=${data.writeAvgMs}ms(峰值${data.writeMaxGapMs}) 窗口更新=${data.winUpdates} | ${psNote}`);
  return { label: roundLabel, ...data, psNote };
};

const runValid = async (caseDef, idx, tries = 4) => {
  for (let a = 1; a <= tries; a++) {
    const r = await runOnce(caseDef, `${caseDef.id}#${idx}${a > 1 ? `(重试${a - 1})` : ''}`);
    if (r.valid) return r;
    await sleep(500);
  }
  return { label: `${caseDef.id}#${idx}`, valid: false, invalid: true };
};

// ---------- 执行 ----------
const CASES = [
  { id: 'normal-main-clean', profile: 'normal', target: 'main', load: false },
  { id: 'normal-main-load', profile: 'normal', target: 'main', load: true },
  { id: 'extreme-main-clean', profile: 'extreme', target: 'main', load: false },
  { id: 'extreme-main-load', profile: 'extreme', target: 'main', load: true },
  { id: 'extreme-mini-clean', profile: 'extreme', target: 'mini', load: false },
  { id: 'flash-main-clean', profile: 'flash', target: 'main', load: false },
  { id: 'flash-mini-clean', profile: 'flash', target: 'mini', load: false },
  { id: 'zig-main-clean', profile: 'zig', target: 'main', load: false },
  { id: 'zig-mini-clean', profile: 'zig', target: 'mini', load: false },
].filter((c) => !FILTER || c.id.includes(FILTER));

for (const c of CASES) {
  const rounds = [];
  for (let i = 1; i <= 3; i++) rounds.push(await runValid(c, i));
  c.rounds = rounds;
}
mainCdp.ws.close();
if (CDP.mini) CDP.mini.ws.close();

const agg = (rounds, key) => {
  const v = rounds.filter((r) => r.valid).map((r) => r[key]);
  if (!v.length) return { max: -1, avg: -1 };
  return { max: Math.max(...v), avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 };
};
const summary = {};
for (const c of CASES) {
  const ok = c.rounds.filter((r) => r.valid);
  summary[c.id] = {
    validRounds: ok.length,
    speedDipPxS: agg(ok, 'speedDipPxS'), avgSpeedDipPxS: agg(ok, 'avgSpeedDipPxS'),
    longestStallMs: agg(ok, 'longestStallMs'), stallCount: agg(ok, 'stallCount'),
    maxLagPx: agg(ok, 'maxLagPx'), lagMs: agg(ok, 'lagMs'), lagFrames: agg(ok, 'lagFrames'),
    endLagPx: agg(ok, 'endLagPx'), afterReleaseJumpPx: agg(ok, 'afterReleaseJumpPx'),
    stopLatencyMs: agg(ok, 'stopLatencyMs'), postStopDriftPx: agg(ok, 'postStopDriftPx'),
    bounceCount: agg(ok, 'bounceCount'), maxBouncePx: agg(ok, 'maxBouncePx'), dirFlipCount: agg(ok, 'dirFlipCount'),
    tickAvgMs: agg(ok, 'tickAvgMs'), tickMaxGapMs: agg(ok, 'tickMaxGapMs'),
    writeAvgMs: agg(ok, 'writeAvgMs'), writeMaxGapMs: agg(ok, 'writeMaxGapMs'),
    writeCount: agg(ok, 'writeCount'),
    displayFrequency: ok.length ? ok[0].displayFrequency : 60,
  };
}
const report = {
  capturedAt: new Date().toISOString(),
  env: { poll: process.env.NY_DRAG_POLL || 'on' },
  filter: FILTER || '(all)',
  cases: CASES,
  summary,
};
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(`\n报告已写入 ${OUT}`);
for (const [k, s] of Object.entries(summary)) {
  console.log(`${k}: 速度≈${s.speedDipPxS.avg}px/s 停顿max=${s.longestStallMs.max}ms 滞后max=${s.maxLagPx.max}px(${s.lagMs.max}ms/${s.lagFrames.max}帧@${s.displayFrequency}Hz) 松手追尾max=${s.afterReleaseJumpPx.max}px 停表max=${s.stopLatencyMs.max}ms 吸附回弹max=${s.bounceCount.max}次/${s.maxBouncePx.max}px tick=${s.tickAvgMs.avg}ms 写位=${s.writeAvgMs.avg}ms [有效轮 ${s.validRounds}/3]`);
}
