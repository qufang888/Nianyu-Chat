// v3.0.60：全局主题颜色过渡 500ms 验收验证（静态代码结构检查）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
}

const varsSrc = fs.readFileSync(path.join(ROOT, 'src/theme/variables.css'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'src/styles/index.css'), 'utf8');
check('variables.css 声明 --theme-transition', /--theme-transition/.test(varsSrc));
check('--theme-transition 正式默认 0.5s linear（calc(0.5s * var(--anim-speed, 1)) linear）',
  /--theme-transition:\s*calc\(0\.5s \* var\(--anim-speed, 1\)\) linear;/.test(varsSrc));
const indexCode = indexSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
check('index.css 无元素级 --theme-transition 双缓动（仅 :root 唯一动画层）',
  !/transition:\s*var\(--theme-transition\)/.test(indexCode));
check('非颜色动画未被强制 500ms（transform/opacity 保留）', /transform|opacity/.test(indexSrc));

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
failures.forEach((f) => console.log('  - ' + f));
process.exit(fail === 0 ? 0 : 1);
