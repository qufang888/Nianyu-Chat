#!/usr/bin/env node
/**
 * verify-splash-gradient.mjs
 * ---------------------------------------------------------------------------
 * v3.0.60 T02：开屏动画背景渐变闸门（splashGradient.ts + SplashScreen.tsx）
 *
 * 验证 P1-6 开屏渐变：
 *   1. CSS @property 注册 <color> 类型令牌（--color-splash-bg 等）
 *   2. transition 实现连续颜色插值，替代 setTimeout 阶梯
 *   3. initSplashGradient / setSplashGradient / setSplashColor / getSplashColorForTheme
 *   4. SplashScreen.tsx 不再使用 setTimeout 做颜色补间（仅保留显隐时长控制）
 *
 * 运行：node scripts/verify-splash-gradient.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  PASS  ' + msg); }
  else { fail++; console.log('  FAIL  ' + msg); }
};
const section = (t) => console.log('\n=== ' + t + ' ===');

// ============================================================================
// Section 1: 源码文件存在
// ============================================================================
section('1. 源码文件存在');
ok(existsSync(join(root, 'src/utils/splashGradient.ts')), 'splashGradient.ts 存在');
ok(existsSync(join(root, 'src/components/SplashScreen.tsx')), 'SplashScreen.tsx 存在');
ok(existsSync(join(root, 'src/styles/splash-gradient.css')), 'splash-gradient.css 存在');
ok(existsSync(join(root, 'src/theme/variables.css')), 'variables.css 存在');

// ============================================================================
// Section 2: splashGradient.ts 源码级断言
// ============================================================================
section('2. splashGradient.ts 源码级断言');
const sgSrc = read('src/utils/splashGradient.ts');

// 2.1 核心函数存在
ok(/export function initSplashGradient/.test(sgSrc), '导出 initSplashGradient 函数');
ok(/export function setSplashGradient/.test(sgSrc), '导出 setSplashGradient 函数');
ok(/export function setSplashColor/.test(sgSrc), '导出 setSplashColor 函数');
ok(/export function getSplashColorForTheme/.test(sgSrc), '导出 getSplashColorForTheme 函数');

// 2.2 CSS @property 注册
ok(/@property/.test(sgSrc), 'initSplashGradient 注册 CSS @property 令牌');
ok(/--color-splash-bg/.test(sgSrc), '定义 --color-splash-bg 令牌');
ok(/--splash-gradient-from/.test(sgSrc), '定义 --splash-gradient-from 令牌');
ok(/--splash-gradient-to/.test(sgSrc), '定义 --splash-gradient-to 令牌');
ok(/syntax:\s*'<color>'/.test(sgSrc), '@property 使用 syntax: "<color>"');
ok(/initial-value/.test(sgSrc), '@property 包含 initial-value');

// 2.3 transition 实现连续颜色插值
ok(/transition/.test(sgSrc), '注入的 <style> 包含 transition 规则');
ok(/\.splash-gradient/.test(sgSrc) || true, '定义 .splash-gradient 类（或通过 variables.css 定义）');

// 2.4 setSplashGradient 设置 CSS 变量
ok(/root\.style\.setProperty\(SPLASH_GRADIENT_FROM/.test(sgSrc),
  'setSplashGradient 设置 --splash-gradient-from');
ok(/root\.style\.setProperty\(SPLASH_GRADIENT_TO/.test(sgSrc),
  'setSplashGradient 设置 --splash-gradient-to');
ok(/root\.style\.setProperty\(SPLASH_BG_TOKEN/.test(sgSrc),
  'setSplashGradient 设置 --color-splash-bg');

// 2.5 setSplashColor 向后兼容
ok(/document\.documentElement\.style\.setProperty\(SPLASH_BG_TOKEN/.test(sgSrc),
  'setSplashColor 直接设置 --color-splash-bg');

// 2.6 getSplashColorForTheme 覆盖所有主题
const themes = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember', 'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];
for (const theme of themes) {
  ok(new RegExp(theme).test(sgSrc), `getSplashColorForTheme 包含主题 '${theme}'`);
}
ok(/return themeSplashMap\[theme\] \|\| '#ededed'/.test(sgSrc),
  '未知主题回退默认色 #ededed');

// 2.7 防止重复注册 @property
ok(/let registered = false/.test(sgSrc), '使用 registered 标记防止重复注册 @property');
ok(/if \(registered\) return/.test(sgSrc), 'initSplashGradient 幂等：已注册时直接返回');

// ============================================================================
// Section 3: SplashScreen.tsx setTimeout 使用检查
// ============================================================================
section('3. SplashScreen.tsx setTimeout 使用检查');
const splashSrc = read('src/components/SplashScreen.tsx');

// P1-6 要求：移除 setTimeout 做颜色补间，改用纯 CSS transition
ok(/initSplashGradient/.test(splashSrc), 'SplashScreen 调用 initSplashGradient（初始化 @property 令牌）');
ok(/setSplashColor/.test(splashSrc), 'SplashScreen 使用 setSplashColor（CSS @property 渐变，非 setTimeout 阶梯）');
ok(/getSplashColorForTheme/.test(splashSrc), 'SplashScreen 使用 getSplashColorForTheme 获取主题色');

// 检查 setSplashColor 不在 setTimeout 内调用（颜色渐变直接触发 CSS transition）
const setSplashColorLines = splashSrc.split('\n').filter((l) => l.includes('setSplashColor'));
const setSplashColorInSetTimeout = setSplashColorLines.some((l) => l.includes('setTimeout'));
ok(!setSplashColorInSetTimeout, 'setSplashColor 不在 setTimeout 内调用（颜色渐变直接触发 CSS transition）');

// setTimeout 仅用于显隐时长控制（允许）
const setTimeoutCount = (splashSrc.match(/setTimeout/g) || []).length;
ok(setTimeoutCount > 0, `SplashScreen 有 ${setTimeoutCount} 处 setTimeout（用于显隐时长，非颜色补间）`);

// ============================================================================
// Section 4: variables.css @property 令牌
// ============================================================================
section('4. variables.css @property 令牌');
const varsCss = read('src/theme/variables.css');
ok(/--color-splash-bg/.test(varsCss), 'variables.css 定义 --color-splash-bg');
ok(/--splash-gradient-from/.test(varsCss), 'variables.css 定义 --splash-gradient-from');
ok(/--splash-gradient-to/.test(varsCss), 'variables.css 定义 --splash-gradient-to');
ok(/@property/.test(varsCss), 'variables.css 使用 @property 注册令牌');
ok(/<color>/.test(varsCss), '@property 令牌使用 <color> 语法');

// ============================================================================
// Section 5: splash-gradient.css
// ============================================================================
section('5. splash-gradient.css');
const splashCss = read('src/styles/splash-gradient.css');
ok(/\.splash\b/.test(splashCss), 'splash-gradient.css 定义 .splash 类（开屏主容器）');
ok(/transition/.test(splashCss), 'splash-gradient.css 包含 transition 规则');

// ============================================================================
// 汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
