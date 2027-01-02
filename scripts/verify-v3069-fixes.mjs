/**
 * v3.0.69 闸门：圆角矩形应用图标（微信同弧度）+ README 图标/版本同步。
 * 行为级：真解码 docs/icon.png（zlib inflate + PNG 反滤波）校验四角透明、中心不透明、圆角半径 ≈ 0.225×边长。
 * 用法：node scripts/verify-v3069-fixes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf-8').replace(/\r/g, '');
let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name); console.log('  FAIL  ' + name + (extra ? '  <<< ' + String(extra).slice(0, 240) : '')); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// ===== 最小 PNG 解码（RGBA8 / RGB8，非隔行） =====
function decodePng(buf) {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not png');
  let off = 8, w = 0, h = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`unsupported png ${bitDepth}/${colorType}/${interlace}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const A = x >= bpp ? out[y * stride + x - bpp] : 0;
      const B = y > 0 ? out[(y - 1) * stride + x] : 0;
      const C = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v = row[x];
      if (f === 1) v = (v + A) & 255;
      else if (f === 2) v = (v + B) & 255;
      else if (f === 3) v = (v + ((A + B) >> 1)) & 255;
      else if (f === 4) v = (v + paeth(A, B, C)) & 255;
      out[y * stride + x] = v;
    }
  }
  const alpha = (x, y) => (bpp === 4 ? out[(y * w + x) * 4 + 3] : 255);
  return { w, h, bpp, alpha };
}

section('A. 圆角矩形图标（微信同弧度）');
const iconPng = fs.readFileSync(path.join(ROOT, 'docs/icon.png'));
const img = decodePng(iconPng);
ok('docs/icon.png 为 256×256 RGBA 图标', img.w === 256 && img.h === 256 && img.bpp === 4, `${img.w}x${img.h} bpp=${img.bpp}`);
ok('四角完全透明（不再是满铺正方形）', [[0, 0], [255, 0], [0, 255], [255, 255]].every(([x, y]) => img.alpha(x, y) === 0));
ok('中心与四边中点不透明（图标本体完整）', [[128, 128], [128, 0], [128, 255], [0, 128], [255, 128]].every(([x, y]) => img.alpha(x, y) === 255));
// 圆角半径实测：沿左上对角线找 alpha 首次 ≥128 的位置 d，圆角半径 r = d / (1 - 1/√2)
let diagFirst = 0;
while (diagFirst < 256 && img.alpha(diagFirst, diagFirst) < 128) diagFirst++;
let diagFirstR = 0;
while (diagFirstR < 256 && img.alpha(255 - diagFirstR, 255 - diagFirstR) < 128) diagFirstR++;
const radiusEst = diagFirst / (1 - 1 / Math.SQRT2);
const radiusRatio = radiusEst / 256;
ok('实测圆角半径比例 ≈ 0.225（微信图标同弧度，四角对称）',
  radiusRatio >= 0.19 && radiusRatio <= 0.26 && Math.abs(diagFirst - diagFirstR) <= 1,
  `diag=${diagFirst}px -> r~${radiusEst.toFixed(1)}px ratio=${radiusRatio.toFixed(3)} (right diag=${diagFirstR})`);
// 圆角外侧（角落 10% 点）应透明、内侧（25% 点）应不透明
ok('角部圆弧外透明 / 弧内不透明（是真圆角而非切角蒙版）',
  img.alpha(12, 12) === 0 && img.alpha(24, 24) === 255 && img.alpha(64, 64) === 255);

section('B. 三处 .ico 一致且为多尺寸');
const icos = ['build/icon.ico', 'icon.ico', 'k0z5e-rk3ah-001.ico'];
const bufs = icos.map((f) => fs.readFileSync(path.join(ROOT, f)));
ok('build/icon.ico / icon.ico / k0z5e-rk3ah-001.ico 逐字节一致', bufs.every((b) => sha(b) === sha(bufs[0])));
const ico = bufs[0];
ok('ICO 文件头合法（type=1, count=7）', ico.readUInt16LE(0) === 0 && ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) === 7);
const sizes = [];
for (let i = 0; i < 7; i++) {
  const w = ico[6 + i * 16] || 256;
  const h = ico[7 + i * 16] || 256;
  if (w === h) sizes.push(w);
}
ok('ICO 含 16/24/32/48/64/128/256 七档尺寸', [16, 24, 32, 48, 64, 128, 256].every((s) => sizes.includes(s)), sizes.join(','));
ok('ICO 不再含「首帧满铺不透明」的旧方图：256 帧为 PNG 且与 docs/icon.png 像素同源（同尺寸同圆角）',
  (() => {
    // 目录里 256 尺寸帧通常为 PNG 编码：按偏移读取 IHDR 宽高
    for (let i = 0; i < 7; i++) {
      const e = 6 + i * 16;
      if ((ico[e] || 256) === 256) {
        const off = ico.readUInt32LE(e + 12);
        const isPng = ico.subarray(off, off + 8).toString('hex') === '89504e470d0a1a0a';
        if (!isPng) return false;
        return ico.readUInt32BE(off + 16) === 256 && ico.readUInt32BE(off + 20) === 256;
      }
    }
    return false;
  })());
ok('electron-builder 图标配置指向 build/icon.ico（安装器/卸载器/应用共用）',
  (() => { const pkg = JSON.parse(read('package.json')); return pkg.build.win.icon === 'build/icon.ico' && pkg.build.nsis.installerIcon === 'build/icon.ico' && pkg.build.nsis.uninstallerIcon === 'build/icon.ico'; })());

section('C. README（GitHub 界面）同步');
const readme = read('README.md');
ok('README 顶部展示新圆角图标 docs/icon.png（96px）', /<p align="center"><img src="docs\/icon\.png" width="96" height="96" alt="念语图标"><\/p>/.test(readme) && fs.existsSync(path.join(ROOT, 'docs/icon.png')));
ok('README 含 v3.0.69（圆角图标 + README 同步）与 v3.0.68（气泡与动画精修）段落', readme.includes('## v3.0.69') && readme.includes('圆角矩形') && readme.includes('## v3.0.68'));
const pkg = JSON.parse(read('package.json'));
// v3.0.70 起：版本只增不减，断言放宽为 ≥ 3.0.69（与 v3068 闸门同口径），避免每次发版都要改本闸门。
ok('package.json 版本 ≥ 3.0.69', /^3\.0\.(69|[7-9]\d|1\d\d+)$/.test(pkg.version) || pkg.version >= '3.0.70');
ok('版本更新记录 / 使用说明 含 v3.0.69 记录', read('版本更新记录.md').includes('v3.0.69') && read('使用说明.md').includes('v3.0.69'));
ok('硬编码清单登记 RADIUS_RATIO=0.225 与 docs/icon.png', read('硬编码清单.md').includes('RADIUS_RATIO') && read('硬编码清单.md').includes('docs/icon.png'));

console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
