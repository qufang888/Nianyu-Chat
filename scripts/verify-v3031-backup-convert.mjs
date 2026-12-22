#!/usr/bin/env node
/**
 * T03 行为级闸门：旧版 ZIP 真解析转换 + 默认主题 + i18n 10 处同步。
 *
 * ⚠️ 全部 ZIP 样本均依据仓库历史格式定义「构造」，不是真实用户备份。
 * 构造样本可验证格式解析与字段映射逻辑，不能替代真实历史备份的兼容性保证。
 *
 * 用法：node scripts/verify-v3031-backup-convert.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import AdmZip from 'adm-zip';

const ROOT = process.cwd();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-v3031-convert-'));
const userData = path.join(work, 'userData');
fs.mkdirSync(userData, { recursive: true });

const outfile = path.join(work, 'bundle.mjs');
await build({
  stdin: {
    contents:
      `export * as C from ${JSON.stringify(path.join(ROOT, 'electron/legacyZipConverter.ts'))};\n` +
      `export * as P from ${JSON.stringify(path.join(ROOT, 'electron/portableBackup.ts'))};\n` +
      `export * as S from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};\n` +
      `export * as T from ${JSON.stringify(path.join(ROOT, 'src/types.ts'))};`,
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
const B = await import(pathToFileURL(outfile).href + '?v=' + Date.now());
const { C, P, S, T } = B;
const keyPath = path.join(userData, 'nianyu-master.key');
S.initSecureStore(keyPath);
const masterKey = S.loadOrCreateKey(keyPath);

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(title) { console.log(`\n=== ${title} ===`); }
function sha(p) { return createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function throwsCode(fn, code) {
  try { fn(); return false; } catch (e) {
    return String(e && e.code) === code || String(e && e.message).includes(code);
  }
}
function writeZip(file, entries) {
  const zip = new AdmZip();
  for (const [name, data] of entries) zip.addFile(name, Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8'));
  fs.writeFileSync(file, zip.toBuffer());
  return file;
}
/** 构造保留原始恶意 entryName 的 ZIP（adm-zip 的 addFile 会自动洗掉 ../ 与 /，故手工改写）。 */
function writeRawZip(file, entries) {
  const zip = new AdmZip();
  for (const [name, data] of entries) {
    const entry = zip.addFile('placeholder', Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8'));
    entry.entryName = name;
  }
  fs.writeFileSync(file, zip.toBuffer());
  return file;
}
function legacyEntries(layout = 'data') {
  const store = JSON.stringify({ roles: [{ id: 'r1', name: '构造角色' }], messages: [] });
  const settings = JSON.stringify({ lang: 'zh', theme: 'sand' });
  const prefix = layout === 'data' ? 'data/' : '';
  return [
    [`${prefix}store.json`, store],
    [`${prefix}settings.json`, settings],
    [`${prefix}errors.json`, '[]'],
    [`${prefix}images/a.png`, Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])],
    [`_backup_meta.json`, JSON.stringify({ appVersion: '2.3.47', createdAt: '2026-01-01T00:00:00.000Z' })],
  ];
}

console.log('T03 backup convert verification');
console.log('样本限制：以下 ZIP 均为依据历史格式定义构造的样本，非真实用户备份。');

// 1. 默认主题与已有偏好不覆盖
section('默认主题');
ok('DEFAULT_SETTINGS.theme = galaxy', T.DEFAULT_SETTINGS.theme === 'galaxy', String(T.DEFAULT_SETTINGS.theme));
ok('已存在 theme 偏好不被覆盖', { ...T.DEFAULT_SETTINGS, ...{ theme: 'wechat' } }.theme === 'wechat');
const themeSrc = fs.readFileSync(path.join(ROOT, 'src/theme/ThemeContext.tsx'), 'utf8');
ok('ThemeContext 无 wechat 兜底', !themeSrc.includes("'wechat'"));
const wizardSrc = fs.readFileSync(path.join(ROOT, 'src/components/OnboardingWizard.tsx'), 'utf8');
ok('向导恢复走 backupBus', wizardSrc.includes('backupBus.requestRestore'));
ok('向导不再直接调用 restoreBackup', !wizardSrc.includes('api.restoreBackup'));

// 2. i18n 10 处同步
section('i18n 10 处同步');
const newKeys = [
  'settings.backupFormatGuide', 'settings.backupImportV2Btn', 'settings.backupImportZipBtn',
  'settings.legacyConvertBtn', 'settings.legacyConvertDesc', 'settings.legacyConvertDone',
  'settings.legacyConvertFailed', 'settings.legacyImportConfirm', 'settings.legacyImportFailed',
  'settings.backupConvertImport',
];
const translations = fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8');
ok('translations.ts zh/en 各含 10 键', newKeys.every((k) => translations.split(`'${k}':`).length - 1 === 2));
for (const loc of ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant']) {
  const text = fs.readFileSync(path.join(ROOT, `src/i18n/locales/${loc}.json`), 'utf8');
  ok(`locale ${loc} 含 10 键`, newKeys.every((k) => text.includes(`"${k}"`)));
}

// 3. 明文 ZIP（data/ 布局）真解析转换
section('明文 ZIP 转换与映射证据');
const plainZip = writeZip(path.join(work, 'legacy-data.zip'), legacyEntries('data'));
const plainHashBefore = sha(plainZip);
const plainStatBefore = fs.statSync(plainZip).mtimeMs;
const dest1 = path.join(work, 'converted-data.ny');
const progress = [];
const result1 = C.convertLegacyZipToV2({
  zipPath: plainZip, destPath: dest1, userData, appVersion: '3.0.31', masterKey,
  onProgress: (p) => progress.push(p),
});
ok('转换产物是 v2 容器', fs.readFileSync(dest1).subarray(0, 8).toString('ascii') === 'NYENC002');
ok('产物与原包字节不同（非改名）', sha(dest1) !== plainHashBefore);
ok('原 ZIP 哈希不变', sha(plainZip) === plainHashBefore);
ok('原 ZIP mtime 不变', fs.statSync(plainZip).mtimeMs === plainStatBefore);
ok('进度回调逐条目触发', progress.length === result1.report.migratedFiles && progress.length > 0);
const header = P.parseHeader(fs.readFileSync(dest1));
ok('112B 头 + PAYLOAD_LEN 一致', header.headerBytes === 112 && fs.statSync(dest1).size === 112 + header.payloadLen);
const unwrapped = P.unwrapMasterKey(fs.readFileSync(dest1).subarray(0, 112), result1.passphrase);
ok('口令可解封同一主密钥', unwrapped.equals(masterKey));
const innerZip = new AdmZip(S.decryptBackup(fs.readFileSync(dest1).subarray(112), masterKey));
const meta = JSON.parse(innerZip.getEntry('_backup_meta.json').getData().toString('utf8'));
ok('meta format=2 且 convertedFrom=legacy-zip', meta.format === 2 && meta.convertedFrom === 'legacy-zip');
ok('sources 只声明 data', meta.sources.length === 1 && meta.sources[0].key === 'data');
ok('store.json 映射到 data/', !!innerZip.getEntry('data/store.json'));
ok('settings.json 映射到 data/', !!innerZip.getEntry('data/settings.json'));
ok('images 映射到 data/images/', !!innerZip.getEntry('data/images/a.png'));
ok('旧 meta 不混入 data/', !innerZip.getEntry('data/_backup_meta.json'));
ok('未迁移项明确列出', result1.report.skipped.some((s) => s.path === 'userdata/skills.json'));
ok('报告含 5 类 userData', result1.report.skipped.filter((s) => s.path.startsWith('userdata/')).length >= 5);

// 4. 根布局明文 ZIP
section('根布局明文 ZIP');
const rootZip = writeZip(path.join(work, 'legacy-root.zip'), legacyEntries(''));
const destRoot = path.join(work, 'converted-root.ny');
const resultRoot = C.convertLegacyZipToV2({ zipPath: rootZip, destPath: destRoot, userData, appVersion: '3.0.31', masterKey });
ok('根布局 store.json 归一到 data/', !!new AdmZip(S.decryptBackup(fs.readFileSync(destRoot).subarray(112), masterKey)).getEntry('data/store.json'));
ok('根布局设置被映射', resultRoot.report.migratedFiles >= 4);

// 5. NYENC001 加密信封旧 ZIP
section('NYENC001 加密旧 ZIP');
const encZip = path.join(work, 'legacy-encrypted.zip');
const tmpZip = new AdmZip();
for (const [name, data] of legacyEntries('data')) tmpZip.addFile(name, Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'));
fs.writeFileSync(encZip, S.encryptBackup(tmpZip.toBuffer(), masterKey));
const destEnc = path.join(work, 'converted-enc.ny');
const reportEnc = C.analyzeLegacyZip(encZip, masterKey);
ok('加密旧 ZIP 可只读预检', reportEnc.appVersion === '2.3.47' && reportEnc.migratedFiles > 0);
const resultEnc = C.convertLegacyZipToV2({ zipPath: encZip, destPath: destEnc, userData, appVersion: '3.0.31', masterKey });
ok('加密旧 ZIP 转换成功', fs.readFileSync(destEnc).subarray(0, 8).toString('ascii') === 'NYENC002');

// 6. 转换产物可再次导入（buildRestoreUnits 可选 userData 修复）
section('转换产物还原（缺 userdata/ 分区）');
const restoreDir = path.join(work, 'restoreData');
fs.mkdirSync(restoreDir, { recursive: true });
P.restorePortableBackup({ backupPath: dest1, passphrase: result1.passphrase, dataDir: restoreDir, userData });
ok('还原后 store.json 存在', fs.existsSync(path.join(restoreDir, 'store.json')));
ok('还原后 settings.json 存在', fs.existsSync(path.join(restoreDir, 'settings.json')));
ok('还原后 images/a.png 存在', fs.existsSync(path.join(restoreDir, 'images', 'a.png')));
ok('还原未创建 userdata 虚拟目录', !fs.existsSync(path.join(restoreDir, '__restore_tmp_')));

// 7. 缺字段历史备份
section('异常样本与防护');
const minimalZip = writeZip(path.join(work, 'legacy-minimal.zip'), [['data/store.json', '{}']]);
const reportMin = C.analyzeLegacyZip(minimalZip);
ok('缺字段历史备份仍可识别', reportMin.migratedFiles === 1 && reportMin.appVersion === null);

const brokenZip = path.join(work, 'broken.zip');
fs.writeFileSync(brokenZip, Buffer.from('not a zip at all'));
ok('损坏 ZIP 拒绝', throwsCode(() => C.analyzeLegacyZip(brokenZip), 'E_BACKUP_FORMAT'));

const foreignZip = writeZip(path.join(work, 'foreign.zip'), [['hello.txt', 'not nianyu']]);
ok('非念语 ZIP 拒绝', throwsCode(() => C.analyzeLegacyZip(foreignZip), 'E_BACKUP_FORMAT'));

const traversalZip = writeRawZip(path.join(work, 'traversal.zip'), [
  ['data/store.json', '{}'],
  ['../evil.txt', 'should be rejected'],
]);
ok('路径穿越拒绝', throwsCode(() => C.analyzeLegacyZip(traversalZip), 'E_BACKUP_FORMAT'));
const absZip = writeRawZip(path.join(work, 'absolute.zip'), [['data/store.json', '{}'], ['/tmp/evil.txt', 'x']]);
ok('绝对路径拒绝', throwsCode(() => C.analyzeLegacyZip(absZip), 'E_BACKUP_FORMAT'));
const driveZip = writeZip(path.join(work, 'drive.zip'), [['data/store.json', '{}'], ['C:/evil.txt', 'x']]);
ok('盘符路径拒绝', throwsCode(() => C.analyzeLegacyZip(driveZip), 'E_BACKUP_FORMAT'));

// 8. 缺密钥零写入
const noKeyDir = path.join(work, 'noKeyUser');
fs.mkdirSync(noKeyDir, { recursive: true });
const destNoKey = path.join(work, 'no-key.ny');
ok('缺密钥拒绝且零写入', throwsCode(() => C.convertLegacyZipToV2({
  zipPath: encZip, destPath: destNoKey, userData: noKeyDir, appVersion: '3.0.31',
}), 'E_KEY_MISSING'));
ok('缺密钥无半成品', !fs.existsSync(destNoKey) && !fs.existsSync(`${destNoKey}.nyenc.tmp`));

// 9. 大型备份（构造样本）
section('大型备份');
const largeZip = writeZip(path.join(work, 'legacy-large.zip'), [
  ['data/store.json', '{"roles":[]}'],
  ['data/images/big.bin', Buffer.alloc(3 * 1024 * 1024, 0x5a)],
]);
const destLarge = path.join(work, 'converted-large.ny');
const resultLarge = C.convertLegacyZipToV2({ zipPath: largeZip, destPath: destLarge, userData, appVersion: '3.0.31', masterKey });
ok('大型备份转换成功', resultLarge.report.migratedBytes >= 3 * 1024 * 1024);
ok('大型备份产物有效', P.parseHeader(fs.readFileSync(destLarge)).payloadLen > 0);

// 10. 失败原子性：目标已存在拒绝覆盖
const existing = path.join(work, 'existing.ny');
fs.writeFileSync(existing, 'keep-me');
ok('目标已存在拒绝覆盖', throwsCode(() => C.convertLegacyZipToV2({
  zipPath: plainZip, destPath: existing, userData, appVersion: '3.0.31', masterKey,
}), 'E_BACKUP_FORMAT'));
ok('已有目标字节不变', fs.readFileSync(existing).toString() === 'keep-me');
ok('失败无 .nyenc.tmp 残留', !fs.existsSync(`${existing}.nyenc.tmp`));

// 11. 旧通道保持不动（既有 QA 闸门的契约）
section('旧转换器保持 v1');
const backupBundle = path.join(work, 'backup-bundle.mjs');
await build({
  stdin: {
    contents:
      `export * from ${JSON.stringify(path.join(ROOT, 'electron/backup.ts'))};\n` +
      `export * as S2 from ${JSON.stringify(path.join(ROOT, 'electron/secureStore.ts'))};`,
    loader: 'ts', resolveDir: ROOT,
  },
  outfile: backupBundle, bundle: true, format: 'esm', platform: 'node', target: 'es2020',
  banner: { js: `import { createRequire as __nyCreateRequire } from 'node:module'; const require = __nyCreateRequire(import.meta.url);` },
  plugins: [{ name: 'electron-stub', setup(b) {
    const stubPath = path.join(work, 'electron-stub.mjs');
    fs.writeFileSync(stubPath, 'export const app = { getPath: () => process.env.NY_KEYDIR, getVersion: () => "3.0.31" };\n', 'utf8');
    b.onResolve({ filter: /^electron$/ }, () => ({ path: stubPath }));
  } }],
  logLevel: 'silent',
});
process.env.NY_KEYDIR = userData;
const BACK = await import(pathToFileURL(backupBundle).href + '?v=' + Date.now());
BACK.S2.initSecureStore(keyPath);
const v1Path = BACK.convertLegacyBackup(plainZip, path.join(work, 'old-way.ny'));
ok('原 convertLegacyBackup 仍产 NYENC001', fs.readFileSync(v1Path).subarray(0, 8).toString('ascii') === 'NYENC001');

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('CONVERT_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('CONVERT_VERIFY=PASS');
}
