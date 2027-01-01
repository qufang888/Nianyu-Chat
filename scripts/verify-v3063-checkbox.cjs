#!/usr/bin/env node
/**
 * verify-v3063-checkbox.cjs — v3.0.63 BUG-1 Electron 真渲染计算样式闸门。
 *
 * 在 Chromium 中注入真实构建产物（variables-*.css + main-*.css），逐套切换 14 主题，
 * 读取 checked checkbox 的 ::after border-left-color 与自身 background-color 的计算值，
 * 断言勾号与底色 WCAG 对比度 ≥4.5:1、勾号非透明且与底色不同；
 * 同时校验 LEFT_NAV / right placement 的 .theme-tooltip-arrow 真实计算样式指向左侧。
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.on('window-all-closed', (e) => e.preventDefault());

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? '  <<< ' + extra : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
};

app.whenReady().then(async () => {
  const ROOT = path.resolve(__dirname, '..');
  const assetsDir = path.join(ROOT, 'dist', 'assets');
  const varsCss = fs.readdirSync(assetsDir).find((f) => /^variables-.*\.css$/.test(f));
  const mainCss = fs.readdirSync(assetsDir).find((f) => /^main-.*\.css$/.test(f));
  ok('构建产物 CSS 齐全', !!varsCss && !!mainCss);
  if (!varsCss || !mainCss) { app.exit(1); return; }

  const win = new BrowserWindow({ show: false, width: 1200, height: 800, webPreferences: { sandbox: false } });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(
    '<!doctype html><html><head></head><body>' +
    '<input id="cb" type="checkbox" checked />' +
    '<div id="tt" class="theme-tooltip" data-placement="right" style="left:200px;top:200px">' +
    '<span class="theme-tooltip-arrow"></span>提示</div>' +
    '</body></html>'
  ));
  await win.webContents.insertCSS(fs.readFileSync(path.join(assetsDir, varsCss), 'utf8'));
  await win.webContents.insertCSS(fs.readFileSync(path.join(assetsDir, mainCss), 'utf8'));
  // 禁 transition，直接读取每套主题的终态（否则 0.3s linear 插值会让相邻采样读到上一主题起点）
  await win.webContents.insertCSS('html, html * { transition: none !important; animation: none !important; }');

  const THEMES = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember',
    'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
  const result = await win.webContents.executeJavaScript(`(() => {
    const THEMES = ${JSON.stringify(THEMES)};
    const cb = document.getElementById('cb');
    const arrow = document.querySelector('#tt .theme-tooltip-arrow');
    const parse = (s) => {
    s = String(s || '').trim();
    const okm = s.match(/^oklab\(\s*([^)]+)\)$/i);
    if (okm) {
      const nums = okm[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      if (nums.length >= 3 && nums.slice(0,3).every(Number.isFinite)) {
        const lin2 = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1/2.4) - 0.055);
        const l_ = nums[0] + 0.3963377774 * nums[1] + 0.2158037573 * nums[2];
        const m_ = nums[0] - 0.1055613458 * nums[1] - 0.0638541728 * nums[2];
        const s2 = nums[0] - 0.0894841775 * nums[1] - 1.2914855480 * nums[2];
        const l3 = l_ ** 3, m3 = m_ ** 3, s3 = s2 ** 3;
        const rr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
        const gg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
        const bb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
        return [Math.round(lin2(rr)*255), Math.round(lin2(gg)*255), Math.round(lin2(bb)*255)];
      }
      return null;
    }
      const m = String(s || '').match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)/i);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    };
    const cr = (a, b) => {
      const ca = parse(a), cb2 = parse(b);
      if (!ca || !cb2) return null;
      const lum = (c) => {
        const [r, g, bl] = c.map((v) => { const n = v / 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      };
      const la = lum(ca), lb = lum(cb2);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    const out = [];
    for (const t of THEMES) {
      document.documentElement.setAttribute('data-theme', t);
      void cb.offsetHeight; // 强制同步样式刷新
      const cs = getComputedStyle(cb, '::after');
      const bg = getComputedStyle(cb).backgroundColor;
      const check = cs.borderLeftColor;
      out.push({ theme: t, bg, check, opacity: cs.opacity, cr: cr(check, bg) });
    }
    document.documentElement.setAttribute('data-theme', 'wechat');
    const as = getComputedStyle(arrow);
    return {
      themes: out,
      arrowLeft: as.left,
      arrowBorderRight: as.borderRightColor,
      arrowBorderBottom: as.borderBottomColor,
      arrowBorderLeftWidth: as.borderLeftWidth,
      arrowBorderRightWidth: as.borderRightWidth,
    };
  })()`);

  ok('14 主题真实生效（非 @property 初始值 #5ad1f5 卡死）',
    new Set(result.themes.map((r) => r.bg)).size >= 10,
    [...new Set(result.themes.map((r) => r.bg))].join(', '));
  for (const r of result.themes) {
    ok(`[真渲染 ${r.theme}] 勾号 ${r.check} vs 底色 ${r.bg} 对比度 ${r.cr?.toFixed(2)} ≥ 4.5:1`,
      r.cr !== null && r.cr >= 4.5 && r.opacity === '1' && r.check !== r.bg,
      JSON.stringify(r));
  }
  ok('data-placement="right" 箭头在左缘、右色不透明且左色透明（三角形指向左，非朝上）',
    result.arrowLeft === '-12px' &&
    result.arrowBorderRight !== 'rgba(0, 0, 0, 0)' &&
    /^(?:rgba?|oklab|color)\(/.test(result.arrowBorderRight) &&
    result.arrowBorderBottom === 'rgba(0, 0, 0, 0)' &&
    parseFloat(result.arrowBorderLeftWidth) === 0 &&
    parseFloat(result.arrowBorderRightWidth) === 6,
    JSON.stringify(result));

  console.log('\n============================================================');
  console.log(`断言：${pass} 通过 / ${fail} 失败`);
  if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
  win.destroy();
  app.exit(fail ? 1 : 0);
});
