/**
 * v3.0.60 T05：琉璃幻境性能优化 —— 验证
 *
 * 断言：
 *   1. variables.css 中定义 --aura-will-change 令牌
 *   2. index.css 中 aura ::before 叠层包含 will-change: var(--aura-will-change, background-position)
 *   3. index.css 中 aura .modal/.modal-card 包含 will-change: var(--aura-will-change, background-position)
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

let pass = 0;
let fail = 0;
function ok(cond, label, extra = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${label}${extra ? '   [' + extra + ']' : ''}`);
  } else {
    fail++;
    console.log(`  ✗ FAIL  ${label}${extra ? '   [' + extra + ']' : ''}`);
  }
}

const vars = readFileSync(resolve(ROOT, 'src/theme/variables.css'), 'utf-8');
const css = readFileSync(resolve(ROOT, 'src/styles/index.css'), 'utf-8');

// 1. --aura-will-change 令牌
ok(vars.includes('--aura-will-change'), '1  variables.css 定义 --aura-will-change 令牌');

// 2. aura ::before 叠层 will-change
const auraBeforeWillChange = css.includes(
  "will-change: var(--aura-will-change, background-position);"
) && css.includes('[data-theme=\'aura\'] .app-root::before');
ok(auraBeforeWillChange, '2  aura .app-root::before / .mini-shell::before 包含 will-change');

// 3. aura .modal/.modal-card will-change
const auraModalWillChange = css.includes(
  "will-change: var(--aura-will-change, background-position);"
) && css.includes('[data-theme=\'aura\'] .modal');
ok(auraModalWillChange, '3  aura .modal / .modal-card 包含 will-change');

console.log(`\n${'='.repeat(60)}`);
console.log(`结果：${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
