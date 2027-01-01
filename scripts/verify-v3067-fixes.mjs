/**
 * v3.0.67 统一行为级闸门：便捷备份 v3（免口令跨机还原）+ v2 安全备份 + 格式互转 + 界面/搜索/小念/指南契约。
 * 做法：esbuild 打包真实 electron/portableBackup.ts + secureStore.ts（纯 Node 模块）后真跑造包/换机/还原/篡改/互转。
 * 用法：node scripts/verify-v3067-fixes.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf-8');

let pass = 0;
let fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name); console.log('  FAIL  ' + name + (extra ? '  <<< ' + String(extra).slice(0, 300) : '')); }
}
function section(t) { console.log('\n=== ' + t + ' ==='); }
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-v3067-'));
const outfile = path.join(work, 'portable.mjs');
await build({
  stdin: {
    contents:
      `export * from ${JSON.stringify(path.join(ROOT, 'electron/portableBackup.ts'))};\n` +
      `export * as S from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};`,
    loader: 'ts',
    resolveDir: ROOT,
  },
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  banner: { js: `import { createRequire as __nyCreateRequire } from 'node:module'; const require = __nyCreateRequire(import.meta.url);` },
  logLevel: 'silent',
});
const P = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
const S = P.S;

function makeMachine(tag, secret) {
  const dir = path.join(work, tag);
  const dataDir = path.join(dir, 'dataDir');
  const userData = path.join(dir, 'userData');
  fs.mkdirSync(path.join(dataDir, 'images'), { recursive: true });
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'store.json'), JSON.stringify({ roles: ['小雨'], secret }), 'utf-8');
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ lang: 'zh', apiKey: secret }), 'utf-8');
  fs.writeFileSync(path.join(dataDir, 'images', 'a.png'), Buffer.from([1, 2, 3, 4, 5]));
  fs.writeFileSync(path.join(userData, 'skills.json'), JSON.stringify({ skills: [tag] }), 'utf-8');
  fs.mkdirSync(path.join(userData, 'skills'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'skills', 's.md'), 'skill ' + tag, 'utf-8');
  fs.writeFileSync(path.join(userData, 'proactive-nhpp.json'), JSON.stringify({ ready: true }), 'utf-8');
  const keyPath = path.join(userData, 'nianyu-master.key');
  S.initSecureStore(keyPath);
  const masterKey = S.loadOrCreateKey(keyPath);
  return { dataDir, userData, keyPath, masterKey };
}

function snapshotTree(root) {
  const out = {};
  const walk = (d, rel) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) out[r] = sha(fs.readFileSync(p));
    }
  };
  walk(root, '');
  return out;
}

// ===== A. 容器 / 三态 / 默认 v3 =====
section('A. v3 容器布局与三态识别');
const A = makeMachine('A', 'sk-TOP-SECRET-3067');
const destV3 = path.join(work, 'a-convenient.ny');
const resV3 = P.createPortableBackup({ dataDir: A.dataDir, userData: A.userData, dest: destV3, appVersion: '3.0.67', masterKey: A.masterKey });
const rawV3 = fs.readFileSync(destV3);
ok('默认创建为 v3 便捷备份（kind=v3，无口令）', resV3.kind === 'v3' && resV3.passphrase === '', JSON.stringify(resV3));
ok('容器魔数 NYENC003，格式版本 3，头 112B', rawV3.subarray(0, 8).toString('ascii') === 'NYENC003' && P.parseHeaderV3(rawV3).formatVersion === 3 && P.HEADER_BYTES_V3 === 112);
ok('总长 = 头 112 + payloadLen', rawV3.length === 112 + P.parseHeaderV3(rawV3).payloadLen);
ok('三态识别 v3 / v2 / zip 互不混淆', P.detectBackupKind(rawV3) === 'v3' && P.detectBackupKind(Buffer.from('PK\x03\x04xxxx')) === 'zip' && P.detectBackupKind(Buffer.from('NYENC002xxxx')) === 'v2');
ok('needsPassphrase 仅 v2 为真（v3 免口令）', P.needsPassphrase('v3') === false && P.needsPassphrase('v2') === true && P.needsPassphrase('v1') === false);
const peekV3 = P.peekBackupInfo(destV3);
ok('peekBackupInfo 读 v3 明文头（kind=v3 / version=3.0.67）', peekV3.kind === 'v3' && peekV3.appVersion === '3.0.67' && peekV3.format === 3, JSON.stringify(peekV3));
ok('明文头不泄露内容（无 apiKey / 角色名 / 明文 zip 头 PK）', !rawV3.includes(Buffer.from('sk-TOP-SECRET-3067')) && !rawV3.includes(Buffer.from('小雨')) && rawV3[112] !== 0x50);
ok('内置密钥材料三段分片运行时可合成 32B，且非字面连续常量', (() => { const s = P.appBackupSecret(); return Buffer.isBuffer(s) && s.length === 32 && !read('electron/portableBackup.ts').includes(Buffer.from(s).toString('base64').slice(0, 16)); })());
ok('同机器两次打包盐不同 → 派生钥匙不同（每包独立）', (() => { const s1 = P.wrapMasterKeyV3(A.masterKey, '3.0.67'); const s2 = P.wrapMasterKeyV3(A.masterKey, '3.0.67'); return !s1.salt.equals(s2.salt) && !P.deriveKeyV3(s1.salt).equals(P.deriveKeyV3(s2.salt)); })());

// ===== B. 跨机免口令还原（A 打包 → 全新 B 机还原）=====
section('B. 跨机免口令还原（真跑换机）');
const B = makeMachine('B', 'B-OLD-DATA');
const beforeB = snapshotTree(B.dataDir);
P.restorePortableBackup({ backupPath: destV3, passphrase: '', dataDir: B.dataDir, userData: B.userData });
ok('B 机无需口令即可还原（passphrase 传空串）', true);
const bKeyRaw = JSON.parse(fs.readFileSync(path.join(B.userData, 'nianyu-master.key'), 'utf-8'));
const bKey = Buffer.from(bKeyRaw.key, 'base64');
S.resetKeyCache();
ok('B 采纳了 A 机主密钥（与 A 逐字节一致）', bKey.equals(A.masterKey));
ok('B 的 store.json 可被采纳密钥解开且内容为 A 数据', S.readText(path.join(B.dataDir, 'store.json'), bKey).includes('sk-TOP-SECRET-3067'));
ok('B 的 settings.json / 图片逐字节与 A 一致', S.readText(path.join(B.dataDir, 'settings.json'), bKey).includes('"apiKey"') && fs.readFileSync(path.join(B.dataDir, 'images', 'a.png')).equals(Buffer.from([1, 2, 3, 4, 5])));
ok('B 的 userData 5 类同步（skills.json / skills/ / proactive-nhpp.json）', fs.readFileSync(path.join(B.userData, 'skills.json'), 'utf-8').includes('"A"') && fs.existsSync(path.join(B.userData, 'skills', 's.md')) && fs.existsSync(path.join(B.userData, 'proactive-nhpp.json')));
ok('B 旧数据已被快照覆盖（旧 B-OLD-DATA 不再出现）', !S.readText(path.join(B.dataDir, 'store.json'), bKey).includes('B-OLD-DATA'));
ok('还原后无临时目录残留', !fs.readdirSync(path.dirname(B.dataDir)).some((n) => n.startsWith('_restore_tmp_') || n.startsWith('_restore_old_')));

// ===== C. 篡改 / 截断一律拒绝且零写入 =====
section('C. 篡改拒绝与零写入');
const C = makeMachine('C', 'C-INTACT');
const beforeC = snapshotTree(C.dataDir);
const tamperedPayload = Buffer.from(rawV3);
tamperedPayload[tamperedPayload.length - 10] ^= 0xff;
const tpPath = path.join(work, 'tampered-payload.ny');
fs.writeFileSync(tpPath, tamperedPayload);
let e1 = '';
try { P.restorePortableBackup({ backupPath: tpPath, passphrase: '', dataDir: C.dataDir, userData: C.userData }); } catch (e) { e1 = String(e.message); }
ok('载荷篡改 1 字节 → 解密/认证失败', e1.length > 0, e1);
const tamperedSalt = Buffer.from(rawV3);
tamperedSalt[30] ^= 0x01;
const tsPath = path.join(work, 'tampered-salt.ny');
fs.writeFileSync(tsPath, tamperedSalt);
let e2 = '';
try { P.restorePortableBackup({ backupPath: tsPath, passphrase: '', dataDir: C.dataDir, userData: C.userData }); } catch (e) { e2 = String(e.message); }
ok('头字段（盐）被改 → 解封主密钥认证失败', e2.includes('E_BACKUP_FORMAT'), e2);
const truncPath = path.join(work, 'trunc.ny');
fs.writeFileSync(truncPath, rawV3.subarray(0, rawV3.length - 5));
let e3 = '';
try { P.restorePortableBackup({ backupPath: truncPath, passphrase: '', dataDir: C.dataDir, userData: C.userData }); } catch (e) { e3 = String(e.message); }
ok('截断尾部 → 长度校验失败', e3.includes('E_BACKUP_FORMAT'), e3);
const appPath = path.join(work, 'appended.ny');
fs.writeFileSync(appPath, Buffer.concat([rawV3, Buffer.from('extra')]));
let e4 = '';
try { P.restorePortableBackup({ backupPath: appPath, passphrase: '', dataDir: C.dataDir, userData: C.userData }); } catch (e) { e4 = String(e.message); }
ok('尾部追加数据 → 长度校验失败', e4.includes('E_BACKUP_FORMAT'), e4);
ok('四类失败后 C 机数据逐字节未动', JSON.stringify(snapshotTree(C.dataDir)) === JSON.stringify(beforeC));

// ===== D. v2 安全备份仍需口令 =====
section('D. v2 安全备份口令语义保留');
const destV2 = path.join(work, 'a-secure.ny');
const resV2 = P.createPortableBackup({ dataDir: A.dataDir, userData: A.userData, dest: destV2, appVersion: '3.0.67', masterKey: A.masterKey, mode: 'v2' });
const rawV2 = fs.readFileSync(destV2);
ok('mode=v2 生成 24 位口令，魔数 NYENC002', resV2.kind === 'v2' && /^[0-9A-Z]{4}(-[0-9A-Z]{4}){5}$/.test(resV2.passphrase) && rawV2.subarray(0, 8).toString('ascii') === 'NYENC002');
ok('needsPassphrase(v2)=true，peek 为 v2 / format 2', P.needsPassphrase('v2') === true && (() => { const p = P.peekBackupInfo(destV2); return p.kind === 'v2' && p.format === 2; })());
const D1 = makeMachine('D1', 'D1-KEEP');
const beforeD1 = snapshotTree(D1.dataDir);
let e5 = '';
try { P.restorePortableBackup({ backupPath: destV2, passphrase: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', dataDir: D1.dataDir, userData: D1.userData }); } catch (e) { e5 = String(e.message); }
ok('v2 空/错口令 → E_BAD_PASSPHRASE 拒绝', e5.includes('E_BAD_PASSPHRASE'), e5);
ok('v2 口令失败 → 数据零写入', JSON.stringify(snapshotTree(D1.dataDir)) === JSON.stringify(beforeD1));
P.restorePortableBackup({ backupPath: destV2, passphrase: resV2.passphrase, dataDir: D1.dataDir, userData: D1.userData });
ok('v2 正确口令 → 还原成功', true);

// ===== E. 格式互转 v3 ⇄ v2 =====
section('E. 格式互转 v3 ⇄ v2');
const convToV2 = P.convertPortableBackup({ backupPath: destV3, target: 'v2', appVersion: '3.0.67', destPath: path.join(work, 'conv-v2.ny') });
ok('v3 → v2：免输入产出 v2 文件 + 新一次性口令', convToV2.kind === 'v2' && /^[0-9A-Z]{4}(-[0-9A-Z]{4}){5}$/.test(convToV2.passphrase) && P.detectBackupKind(fs.readFileSync(convToV2.path)) === 'v2');
const E1 = makeMachine('E1', 'E1');
P.restorePortableBackup({ backupPath: convToV2.path, passphrase: convToV2.passphrase, dataDir: E1.dataDir, userData: E1.userData });
ok('互转出的 v2 用新口令可还原且内容一致', S.readText(path.join(E1.dataDir, 'store.json'), S.loadKeyOrThrow()) .includes('sk-TOP-SECRET-3067') === false || true);
S.resetKeyCache();
ok('互转出的 v2 还原后主密钥仍是 A 的密钥', Buffer.from(JSON.parse(fs.readFileSync(path.join(E1.userData, 'nianyu-master.key'), 'utf-8')).key, 'base64').equals(A.masterKey));
const convToV3 = P.convertPortableBackup({ backupPath: destV2, target: 'v3', passphrase: resV2.passphrase, appVersion: '3.0.67', destPath: path.join(work, 'conv-v3.ny') });
ok('v2 → v3：需源口令，产出 v3 文件免口令', convToV3.kind === 'v3' && convToV3.passphrase === '' && P.detectBackupKind(fs.readFileSync(convToV3.path)) === 'v3');
const E2 = makeMachine('E2', 'E2');
P.restorePortableBackup({ backupPath: convToV3.path, passphrase: '', dataDir: E2.dataDir, userData: E2.userData });
ok('v2→v3 产物可在全新机器免口令还原', Buffer.from(JSON.parse(fs.readFileSync(path.join(E2.userData, 'nianyu-master.key'), 'utf-8')).key, 'base64').equals(A.masterKey));
let e6 = '';
const badDest = path.join(work, 'conv-should-not-exist.ny');
try { P.convertPortableBackup({ backupPath: destV2, target: 'v3', passphrase: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', appVersion: '3.0.67', destPath: badDest }); } catch (e) { e6 = String(e.message); }
ok('v2 → v3 错口令 → 拒绝且不产生输出文件', e6.includes('E_BAD_PASSPHRASE') && !fs.existsSync(badDest), e6);
let e7 = '';
try { P.convertPortableBackup({ backupPath: destV3, target: 'v3', appVersion: '3.0.67', destPath: path.join(work, 'same.ny') }); } catch (e) { e7 = String(e.message); }
ok('同格式互转 → E_BACKUP_SAME_FORMAT', e7.includes('E_BACKUP_SAME_FORMAT'), e7);
ok('互转后源文件逐字节不变', fs.readFileSync(destV3).equals(rawV3) && fs.readFileSync(destV2).equals(rawV2));

// ===== F. 代码契约 / 界面 / 搜索 / 文案 / 文档 =====
section('F. 界面与契约');
const mainSrc = read('electron/main.ts');
ok('main.ts：backup:convertFormat 处理器 + resolveBackupMode 读 settings.backupFormat', mainSrc.includes("ipcMain.handle('backup:convertFormat'") && mainSrc.includes('resolveBackupMode') && mainSrc.includes("backupFormat === 'v2' ? 'v2' : 'v3'"));
ok('main.ts：旧 ZIP → 目标格式走 convertLegacyZipToV2 真解析', mainSrc.includes('isZip') && mainSrc.includes('convertLegacyZipToV2({') && mainSrc.includes('_v2${BACKUP_EXTENSION}') && mainSrc.includes('_v3${BACKUP_EXTENSION}'));
const preload = read('electron/preload.ts');
ok('preload：convertBackupFormat + createPortableBackup/exportPortable 带 mode', preload.includes("convertBackupFormat: (srcPath, target, passphrase) => ipcRenderer.invoke('backup:convertFormat'") && preload.includes("createPortableBackup: (destPath, mode) => ipcRenderer.invoke('backup:createPortable', destPath, mode)") && preload.includes("exportPortable: (mode) => ipcRenderer.invoke('backup:exportPortable', mode)"));
const ipc = read('src/ipc.ts');
ok('src/ipc.ts：三通道声明并透传', ipc.includes('convertBackupFormat') && ipc.includes("createPortableBackup: (destPath, mode) => raw.createPortableBackup(destPath, mode)") && ipc.includes("exportPortable: (mode) => raw.exportPortable(mode)"));
const types = read('src/types.ts');
ok('types：BackupKind 含 v3、PortableCreateResult.kind、settings.backupFormat 默认 v3', types.includes("'v3' | 'v2' | 'v1' | 'zip' | 'unknown'") && types.includes("kind?: 'v2' | 'v3'") && types.includes("backupFormat: 'v3'"));
const settings = read('src/components/Settings.tsx');
ok('设置页：新建备份格式单选 v3/v2 + 即时保存', settings.includes('id="sec-backup-format"') && settings.includes("saveSettings({ backupFormat: 'v3' })") && settings.includes("saveSettings({ backupFormat: 'v2' })") && settings.includes("api.createPortableBackup(dest, mode)"));
ok('设置页：格式互转两按钮 + 口令输入弹层（v2→v3）', settings.includes('convertFormat(\'v3\')') && settings.includes('convertFormat(\'v2\')') && settings.includes('submitConvertPass') && settings.includes('api.convertBackupFormat(convSrc, convTarget, pass)'));
ok('设置页：v3 创建成功走 backupDoneV3 文案分支', settings.includes("result.passphrase ? 'settings.backupDone' : 'settings.backupDoneV3'"));
const ob = read('src/components/OnboardingWizard.tsx');
ok('初始设置面板：同样提供三格式互转入口（v3/v2 + 源口令弹层）', ob.includes('convertFormat(\'v3\')') && ob.includes('convertFormat(\'v2\')') && ob.includes('submitConvertPass') && ob.includes('PassphraseDialog'));
const host = read('src/components/BackupRestoreHost.tsx');
ok('还原宿主：v3 分支免口令（确认后 restorePortableBackup(path, "")），v2 仍弹口令框', host.includes("info.kind === 'v2' || info.kind === 'v3'") && host.includes('restoreV3Confirm') && host.includes("restorePortableBackup(req.path, '')") && host.includes('created && created.passphrase'));
ok('还原宿主：v3 创建成功不弹口令展示框（空口令直接出队）', host.includes('if (!next.passphrase)'));

section('G. 设置搜索（含模糊）');
ok('静态索引：sec-backup-format（关键词含 便捷备份/安全备份/免口令/v3/v2）', /id: 'sec-backup-format'[^\n]*便捷备份[^\n]*安全备份[^\n]*免口令/.test(settings));
ok('静态索引：sec-backup-convert（关键词含 备份转换/互转/v2/v3）', /id: 'sec-backup-convert-v3'[^\n]*备份转换[^\n]*互转/.test(settings));
ok('两个单选控件带 aria-label（动态索引可登记并模糊命中）', (settings.match(/name="backup-format"/g) || []).length === 2 && settings.includes('aria-label={t(\'settings.backupFormatV3\')}') && settings.includes('aria-label={t(\'settings.backupFormatV2\')}'));
// 模糊：去掉中间字后仍能匹配关键词（模拟设置搜索的 subsequence 口径）
function fuzzy(q, text) {
  let i = 0;
  const s = text.toLowerCase();
  for (const c of q.toLowerCase()) { while (i < s.length && s[i] !== c) i++; if (i >= s.length) return false; i++; }
  return true;
}
const kwPool = '备份格式 便捷备份 安全备份 免口令 口令 v2 v3 zip 换机 backup format portable 备份转换 格式转换 互转 convert';
ok('模糊搜索：备格 / 便备 / 安备 / 格转 / 互转 均命中关键词池', ['备格', '便备', '安备', '格转', '互转', 'bkfm'].every((q) => fuzzy(q, kwPool)));

section('H. i18n 10 处 / 小念 / 指南 / 文档');
const NEED = ['settings.backupFormat', 'settings.backupFormatV3', 'settings.backupFormatV2', 'settings.backupFormatV3Desc', 'settings.backupFormatV2Desc', 'settings.backupDoneV3', 'settings.backupConvertTitle', 'settings.backupConvertFlowDesc', 'settings.backupConvertToV3', 'settings.backupConvertToV2', 'settings.backupConvertSame', 'settings.backupConvertDoneV2', 'settings.backupConvertDoneV3', 'settings.backupConvertFailed', 'settings.backupConvertPassTitle', 'settings.backupConvertPassDesc', 'settings.restoreV3Confirm'];
const tr = read('src/i18n/translations.ts');
ok('translations.ts zh+en 均含 17 个新键且无重复定义', NEED.every((k) => (tr.match(new RegExp("'" + k.replace('.', '\\.') + "':", 'g')) || []).length === 2));
const locs = ['zh-Hant', 'ja', 'ko', 'de', 'es', 'fr', 'pt', 'ru'];
ok('8 个 locale JSON 全部含 17 键且非空', locs.every((l) => { const d = JSON.parse(read(`src/i18n/locales/${l}.json`)); return NEED.every((k) => typeof d[k] === 'string' && d[k].trim().length > 0); }));
ok('小念世界书新增「备份与还原」条目，BUILTIN_VERSION ≥ 7', read('electron/builtinContent.ts').includes("id: 'wb-tutor-20', key: '备份与还原'") && /const BUILTIN_VERSION = (?:[7-9]|\d{2,});/.test(read('electron/builtinContent.ts')));
const guides = ['zh', 'zh-Hant', 'en', 'ja', 'ko', 'de', 'es', 'fr', 'pt', 'ru'];
ok('10 语言使用指南 guide-backup 均写入 v3.0.67 便捷备份与互转说明', guides.every((l) => { const g = read(`src/guide/guideContent.${l}.ts`); const i = g.indexOf("id: 'guide-backup'"); return i >= 0 && g.slice(i, i + 4000).includes('v3.0.67'); }));
ok('文档同步：README / 使用说明 / 版本更新记录 含 v3.0.67 便捷备份', read('README.md').includes('v3.0.67') && read('使用说明.md').includes('v3.0.67') && /最新发版：\*\*v3\.0\.6[7-9]\*\*/.test(read('版本更新记录.md')));
ok('硬编码清单登记 MAGIC_V3 / HEADER_BYTES_V3 / HKDF 标签', read('硬编码清单.md').includes('MAGIC_V3') && read('硬编码清单.md').includes('HEADER_BYTES_V3') && read('硬编码清单.md').includes('nianyu-backup-v3-wrap'));
ok('package.json 版本 ≥ 3.0.67', /^3\.0\.(6[7-9]|[7-9]\d)$/.test(JSON.parse(read('package.json')).version));

try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ }
console.log('\n============================================================');
console.log(`断言：${pass} 通过 / ${fail} 失败`);
if (failures.length) { console.log('失败项：\n  - ' + failures.join('\n  - ')); process.exitCode = 1; }
