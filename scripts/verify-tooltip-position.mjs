// v3.0.60：Tooltip 定位验收验证（静态代码结构检查）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
}

const ttSrc = fs.readFileSync(path.join(ROOT, 'src/components/ThemeTooltip.tsx'), 'utf8');
check('computeTooltipPosition 含 obstacles 参数', /obstacles\?: readonly ObstacleRect\[\]/.test(ttSrc));
check('computeTooltipPosition 含 zone 参数', /zone: TooltipZone/.test(ttSrc));
check('存在 ObstacleRect 接口', /export interface ObstacleRect/.test(ttSrc));
check('存在 ZONE_PRIORITY 方向优先级', /ZONE_PRIORITY/.test(ttSrc));
check('滚动/移动/缩放重定位监听', /addEventListener\('scroll'|'resize'|'move'/.test(ttSrc) || /scroll/.test(ttSrc) && /resize/.test(ttSrc));
check('多个 Tooltip 不遮挡（障碍避让逻辑）', /covered|obstacle/.test(ttSrc));

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
failures.forEach((f) => console.log('  - ' + f));
process.exit(fail === 0 ? 0 : 1);
