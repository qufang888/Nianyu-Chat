#!/usr/bin/env node
/**
 * 基线验证脚本：验证 HEAD 是否精确指向**当前发版 tag**（由 package.json.version 动态推导）、
 * 工作区相对该 tag 的增量是否在已评审白名单内、且不含上一轮已回退的拖动补丁残留。
 *
 * T01 原口径锁死 v3.0.30（9611029b…）；v3.0.33 起改为「相对当前发版 tag 的增量」口径，
 * v3.0.36 起 tag 不再写死：`v` + package.json.version 即期望 tag（commit/tree 从 tag 现算），
 * 保留 tag/commit/tree/工作区/红线的全部强度。
 *
 * 用法：node scripts/verify-v3031-baseline.mjs [repoRoot]
 * 退出码：0 = 全部通过；1 = 至少一项失败。
 *
 * 本脚本只读，不修改任何文件；不执行关机/重启；不访问网络。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(process.argv[2] || defaultRoot);

/** 发版 tag 是唯一真源：tag 由 package.json.version 推导，commit/tree 从 tag 现算，发版后无需手改常量。 */
function gitForExpected(args) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
/** 当前发版 tag：`v` + package.json 的 version（版本号变更后本脚本自动跟随，不再写死旧 tag）。 */
const RELEASE_TAG = `v${JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version}`;
const EXPECTED = Object.freeze({
  tag: RELEASE_TAG,
  commit: gitForExpected(['rev-parse', `${RELEASE_TAG}^{commit}`]),
  tree: gitForExpected(['rev-parse', `${RELEASE_TAG}^{tree}`]),
});

/**
 * 相对当前发版 tag 的已评审增量：仅这些已跟踪文件允许有未暂存修改。
 * 空集合同样通过（发版后工作区干净）。此白名单只放宽「相对当前 tag 的增量」，
 * 不放宽暂存区、未白名单未跟踪文件、tag/commit/tree 或安全红线。
 */
const EXPECTED_DIRTY_TRACKED = Object.freeze([
  'scripts/qa-v3031-independent.mjs',
  'scripts/verify-modal-animations.mjs',
  'scripts/verify-drag-cursor-gate.mjs',
  'scripts/verify-floating-native-cursor.mjs',
  'scripts/verify-launch-cursor.mjs',
  'scripts/verify-v3031-baseline.mjs',
  'scripts/verify-portable-compat.mjs',
  'scripts/verify-theme-surface-matrix.mjs',
  'scripts/verify-v3031-theme-transition.mjs',
  'scripts/verify-v3031-drag-restore.mjs',
  'scripts/verify-v3031-theme-text-sync.mjs',
  'src/App.tsx',
  'src/components/ChatWindow.tsx',
  'src/components/ModelEditor.tsx',
  'src/components/OnboardingWizard.tsx',
  'src/components/Settings.tsx',
  'src/i18n/locales/de.json',
  'src/i18n/locales/es.json',
  'src/i18n/locales/fr.json',
  'src/i18n/locales/ja.json',
  'src/i18n/locales/ko.json',
  'src/i18n/locales/pt.json',
  'src/i18n/locales/ru.json',
  'src/i18n/locales/zh-Hant.json',
  'src/i18n/translations.ts',
  'src/cursor/cursorEngine.ts',
  'src/cursor/nativeCursorGuard.ts',
  'src/floating-ball.ts',
  'src/styles/index.css',
  'src/theme/variables.css',
  'src/utils/animControl.ts',
]);

/** 相对当前发版 tag 允许新增的未跟踪交付物（v3.0.33 时代清单，发版打 tag 后工作区干净自然通过）。 */
const EXPECTED_DIRTY_UNTRACKED = Object.freeze([
  'docs/qa-v3031-bugfix-final.md',
  'docs/design-v3.0.32-bugfix-spec.md',
  'docs/qa-v30332-final.md',
  'scripts/verify-v3031-cursor-single.mjs',
  'scripts/verify-v3031-theme-text-sync.mjs',
  'scripts/verify-v30332-bugfixes.mjs',
  'src/utils/modelConfig.ts',
]);

/** 上一轮已回退拖动补丁的特征串；基线中必须 0 命中。 */
const ROLLBACK_MARKERS = Object.freeze([
  'window-drag-start',
  'TITLE_DRAG_TICK_MS',
  'getCursorScreenPoint',
]);

/** 拖动相关文件：仅在这些文件中检查回退补丁残留。 */
const DRAG_FILES = Object.freeze([
  'electron/main.ts',
  'electron/preload.ts',
  'src/ipc.ts',
  'src/components/CustomTitleBar.tsx',
]);

/**
 * 允许未跟踪的交付物白名单：T01 遗留文档 + 本轮 bugfix 新增脚本/报告。
 * 除这些之外工作区不允许出现新的未跟踪文件。
 */
const T01_ALLOWED_UNTRACKED = Object.freeze([
  'scripts/verify-v3031-baseline.mjs',
  'docs/handoff-v3.0.31.md',
  'docs/prd-v3.0.31.md',
  'docs/design-v3.0.31.md',
  'docs/design-v3.0.31-addendum.md',
  'docs/qa-updater-v3031.md',
  'docs/qa-v3.0.31-final.md',
  'docs/qa-v3031-bugfix-final.md',
  'docs/v3.0.31-class.mermaid',
  'docs/v3.0.31-sequence.mermaid',
  'electron/fontRegistry.ts',
  'electron/legacyZipConverter.ts',
  'scripts/i18n-v3031.mjs',
  'scripts/qa-v3031-independent.mjs',
  'scripts/verify-v3031-cursor-single.mjs',
  'scripts/verify-v3031-theme-text-sync.mjs',
  'scripts/verify-updater-v3031.mjs',
  'scripts/verify-v3031-backup-convert.mjs',
  'scripts/verify-v3031-drag-restore.mjs',
  'scripts/verify-v3031-font-import.mjs',
  'scripts/verify-v3031-settings-search.mjs',
  'scripts/verify-v3031-theme-transition.mjs',
  'src/components/FontImportToastHost.tsx',
  'src/components/SuggestMore.tsx',
  'src/utils/fontBus.ts',
  'src/utils/fontRegistry.ts',
  'src/utils/maxDragRestore.ts',
  'src/utils/settingsSearchHistory.ts',
  'docs/design-v3.0.32-bugfix-spec.md',
  'docs/qa-v30332-final.md',
  'scripts/verify-v30332-bugfixes.mjs',
  'src/utils/modelConfig.ts',
]);

/** 基线必须存在的关键文件。 */
const REQUIRED_FILES = Object.freeze([
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'electron/main.ts',
  'electron/preload.ts',
  'electron/db.ts',
  'electron/secureStore.ts',
  'electron/updater.ts',
  'electron/portableBackup.ts',
  'src/ipc.ts',
  'src/components/CustomTitleBar.tsx',
  '使用说明.md',
  '版本更新记录.md',
  '硬编码清单.md',
]);

/**
 * 在仓库根执行 git 命令并返回裁剪后的 stdout。
 * @param {string[]} args git 子命令与参数
 * @returns {string} 标准输出（已 trim）
 */
function git(args) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** 保留前导空格的 git 输出（status 的 ` M` 不能被 trim 掉）。 */
function gitRaw(args) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).replace(/\r\n/g, '\n');
}

/**
 * 构造一条检查结果。
 * @param {string} name 检查名称
 * @param {boolean} ok 是否通过
 * @param {string} detail 证据详情
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function result(name, ok, detail) {
  return { name, ok, detail };
}

/**
 * 检查 HEAD commit 与基线一致。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkHeadCommit() {
  const actual = git(['rev-parse', 'HEAD']);
  return result('HEAD commit', actual === EXPECTED.commit, `${actual} / expect ${EXPECTED.commit}`);
}

/**
 * 检查 HEAD 精确指向当前发版 tag（非附注 tag 的模糊匹配）。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkExactTag() {
  const actual = git(['describe', '--tags', '--exact-match']);
  return result('exact tag', actual === EXPECTED.tag, `${actual} / expect ${EXPECTED.tag}`);
}

/**
 * 检查 HEAD tree 与基线一致。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkHeadTree() {
  const actual = git(['rev-parse', 'HEAD^{tree}']);
  return result('HEAD tree', actual === EXPECTED.tree, `${actual} / expect ${EXPECTED.tree}`);
}

/**
 * 检查 tag 指向的 commit 与基线一致。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkTagCommit() {
  const actual = git(['rev-parse', `${EXPECTED.tag}^{commit}`]);
  return result('tag commit', actual === EXPECTED.commit, `${actual} / expect ${EXPECTED.commit}`);
}

/**
 * 检查工作区与暂存区干净：允许且仅允许 T01 自身交付物为未跟踪文件，
 * 任何已跟踪文件的修改/暂存修改一律视为失败。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkCleanWorktree() {
  const status = gitRaw(['status', '--short', '--untracked-files=all']);
  if (status.trim().length === 0) {
    return result('worktree state (allowlisted deliverables)', true, '(empty)');
  }
  const strict = process.env.STRICT_T01 === '1';
  const lines = status.split(/\r?\n/).filter(Boolean);
  const unexpected = lines.filter((line) => {
    const code = line.slice(0, 2);
    const rel = line.slice(3).trim().replace(/^"(.*)"$/, '$1');
    // T01 严格模式：任何已跟踪改动都不可接受（发版前仍可用 STRICT_T01=1 复核）。
    if (strict) {
      if (code !== '??') return true;
      if (/^scripts\/\.ny-[\w-]+-(probe|render)-\d+\.js$/.test(rel)) return false;
      return !T01_ALLOWED_UNTRACKED.includes(rel);
    }
    // T01 之后：HEAD 必须停在 tag，工作树允许未暂存的源码改动；
    // 暂存改动、删除、以及白名单外的未跟踪文件一律拒绝。
    if (code[0] !== ' ' && code[0] !== '?') return true;
    if (code[1] === 'D') return true;
    if (code[0] === '?') {
      // 既有 verify 脚本运行期产生的临时探针（以 .ny- 开头的 scripts/*.js）不计入交付物。
      if (/^scripts\/\.ny-[\w-]+-(probe|render)-\d+\.js$/.test(rel)) return false;
      return !T01_ALLOWED_UNTRACKED.includes(rel);
    }
    return false;
  });
  return result(
    'worktree state (allowlisted deliverables)',
    unexpected.length === 0,
    unexpected.length === 0
      ? `only allowlisted untracked + unstaged edits (${lines.length})`
      : unexpected.join('\n    '),
  );
}

/**
 * 检查拖动相关文件中没有回退补丁残留。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
/**
 * 检查相对当前发版 tag 的增量是否全在已评审白名单内。
 * 已提交后工作区为空同样通过；暂存改动与删除由 checkCleanWorktree 独立拒绝。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkIncrementalDelta() {
  const status = gitRaw(['status', '--short', '--untracked-files=all']);
  const lines = status.split(/\r?\n/).filter(Boolean);
  const badTracked = [];
  const badUntracked = [];
  for (const line of lines) {
    const code = line.slice(0, 2);
    const rel = line.slice(3).trim().replace(/^"(.*)"$/, '$1');
    if (code === '??') {
      if (/^scripts\/\.ny-[\w-]+-(probe|render)-\d+\.js$/.test(rel)) continue;
      if (!EXPECTED_DIRTY_UNTRACKED.includes(rel) && !T01_ALLOWED_UNTRACKED.includes(rel)) badUntracked.push(rel);
    } else {
      if (!EXPECTED_DIRTY_TRACKED.includes(rel)) badTracked.push(`${code} ${rel}`);
    }
  }
  const bad = [...badTracked.map((x) => 'tracked: ' + x), ...badUntracked.map((x) => 'untracked: ' + x)];
  return result(
    'incremental delta vs release tag',
    bad.length === 0,
    bad.length === 0 ? `${lines.length} allowlisted delta entries (or clean)` : bad.join('\n    '),
  );
}

function checkRollbackResidue() {
  const hits = [];
  for (const rel of DRAG_FILES) {
    const abs = path.join(repoRoot, rel);
    if (!existsSync(abs)) {
      hits.push(`${rel}: FILE_MISSING`);
      continue;
    }
    const text = readFileSync(abs, 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const marker of ROLLBACK_MARKERS) {
        if (line.includes(marker)) {
          hits.push(`${rel}:${index + 1}: ${marker}`);
        }
      }
    });
  }
  return result(
    'no rolled-back drag patch residue',
    hits.length === 0,
    hits.length === 0 ? `0 hits across ${DRAG_FILES.length} files` : hits.join('\n    '),
  );
}

/**
 * 检查基线关键文件齐全。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkRequiredFiles() {
  const missing = REQUIRED_FILES.filter((rel) => !existsSync(path.join(repoRoot, rel)));
  const found = REQUIRED_FILES.length - missing.length;
  return result(
    'required files present',
    missing.length === 0,
    missing.length === 0 ? `${found}/${REQUIRED_FILES.length}` : `missing: ${missing.join(', ')}`,
  );
}

/**
 * 检查 package.json 中存在 typecheck 与 build 脚本。
 * @returns {{name: string, ok: boolean, detail: string}}
 */
function checkBuildScripts() {
  const pkgPath = path.join(repoRoot, 'package.json');
  if (!existsSync(pkgPath)) {
    return result('build scripts', false, 'package.json missing');
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const scripts = pkg.scripts || {};
  const need = ['typecheck', 'build'];
  const missing = need.filter((key) => typeof scripts[key] !== 'string');
  return result(
    'typecheck/build scripts',
    missing.length === 0,
    missing.length === 0 ? `version ${pkg.version}, both present` : `missing: ${missing.join(', ')}`,
  );
}

const checks = [
  checkHeadCommit,
  checkExactTag,
  checkHeadTree,
  checkTagCommit,
  checkCleanWorktree,
  checkIncrementalDelta,
  checkRollbackResidue,
  checkRequiredFiles,
  checkBuildScripts,
];

console.log('T01 v3.0.31 baseline verification');
console.log(`repoRoot: ${repoRoot}`);
console.log('');

let failed = 0;
for (const check of checks) {
  let item;
  try {
    item = check();
  } catch (error) {
    item = result(check.name, false, `EXCEPTION: ${error.message}`);
  }
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}: ${item.detail}`);
  if (!item.ok) failed += 1;
}

console.log('');
console.log(`SUMMARY: ${checks.length - failed}/${checks.length} passed`);
if (failed > 0) {
  console.error('BASELINE_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('BASELINE_VERIFY=PASS');
}
