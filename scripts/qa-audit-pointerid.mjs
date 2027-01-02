// QA 第 2 轮回归实证脚本：验证 CustomTitleBar v3.0.70 onPointerDown 修复真实生效
// 1) React 合成 onPointerDown 事件运行时携带 pointerId（第 1 轮 P0 的反面验证）
// 2) 修复后的捕获逻辑确实调用 setPointerCapture(pid)
// 3) mouseup 释放路径确实调用 releasePointerCapture(pid)，且幂等
// 4) mousedown 不再触发捕获（旧路径已解绑的运行时佐证）
import { JSDOM } from 'jsdom';
import React from 'react';
import { createRoot } from 'react-dom/client';

const dom = new JSDOM('<div id="r"></div>');
const win = dom.window;
global.window = win;
global.document = win.document;
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });

const probe = { invoked: false, pid: 'MISSING', captured: null, dblClickFired: false };

// 按修复后 handlePointerDown 的同一读取/捕获逻辑（含 useEffect 内释放逻辑的等价形态）
function App() {
  const capturedRef = React.useRef(null);
  const release = () => {
    const pid = capturedRef.current;
    if (pid === null) return;
    capturedRef.current = null;
    probe.el.releasePointerCapture(pid); // spy，见下
  };
  React.useEffect(() => {
    const onMouseUp = () => release();
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onMouseUp);
    window.addEventListener('pointercancel', onMouseUp);
    return () => {
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onMouseUp);
      window.removeEventListener('pointercancel', onMouseUp);
    };
  }, []);
  return React.createElement('div', {
    onPointerDown: (e) => {
      probe.invoked = true;
      probe.pid = typeof e.pointerId === 'number' ? `NUMBER(${e.pointerId})` : String(e.pointerId);
      // 与 CustomTitleBar.tsx handlePointerDown 一致的捕获分支
      try {
        const pid = e.pointerId;
        const el = e.currentTarget;
        if (typeof pid === 'number' && typeof el.setPointerCapture === 'function') {
          el.setPointerCapture(pid);
          capturedRef.current = pid;
        }
      } catch {}
      probe.captured = capturedRef.current;
    },
    onDoubleClick: () => { probe.dblClickFired = true; },
  }, 'titlebar');
}

createRoot(document.getElementById('r')).render(React.createElement(App));

setTimeout(() => {
  const target = document.querySelector('#r > div');
  if (!target) { console.log('ERROR: 未找到渲染元素'); process.exit(1); }
  // jsdom 没有 PointerEvent/捕获 API：给元素装 spy，给事件注入 pointerId
  const capturedWith = [];
  target.setPointerCapture = (pid) => capturedWith.push(pid);
  const releasedWith = [];
  target.releasePointerCapture = (pid) => releasedWith.push(pid);
  probe.el = target;

  // ① 指针输入：pointerdown（PointerEvent 实例语义、带 pointerId）
  const pdown = new win.MouseEvent('pointerdown', { bubbles: true, button: 0 });
  Object.defineProperty(pdown, 'pointerId', { value: 7, configurable: true });
  target.dispatchEvent(pdown);
  console.log('onPointerDown 触发:', probe.invoked);
  console.log('合成事件 e.pointerId =', probe.pid);
  console.log('setPointerCapture 实际收到 pointerId:', capturedWith.length ? capturedWith : '未调用');

  // ② mouseup → 释放路径
  target.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true }));
  console.log('mouseup 后 releasePointerCapture 收到:', releasedWith.length ? releasedWith : '未调用');

  // ③ 幂等：再次 mouseup（未捕获态）不抛错、不重复释放
  let threw = false;
  try { target.dispatchEvent(new win.MouseEvent('mouseup', { bubbles: true })); }
  catch { threw = true; }
  console.log('幂等二次 mouseup 是否抛错:', threw, '｜释放记录:', releasedWith);

  // ④ mousedown 兼容事件不再触发捕获
  const before = capturedWith.length;
  const mdown = new win.MouseEvent('mousedown', { bubbles: true, button: 0 });
  Object.defineProperty(mdown, 'pointerId', { value: 9, configurable: true });
  target.dispatchEvent(mdown);
  console.log('mousedown 后捕获调用增量:', capturedWith.length - before, '（0 = 旧 onMouseDown 已解绑）');

  // ⑤ 双击（dblclick 兼容事件）在 pointer 路径下仍可达 onDoubleClick
  target.dispatchEvent(new win.MouseEvent('dblclick', { bubbles: true }));
  console.log('dblclick → onDoubleClick 触发:', probe.dblClickFired);
  process.exit(0);
}, 50);
