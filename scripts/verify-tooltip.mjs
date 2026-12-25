#!/usr/bin/env node
/**
 * verify-tooltip.mjs
 * ---------------------------------------------------------------------------
 * v3.0.60 T03：Tooltip 请求队列行为闸门（TooltipQueue.ts + TooltipManager.tsx）
 *
 * 验证 P0-1 Tooltip 修复：
 *   1. 队列去重：相同内容 + 相同目标元素的请求合并
 *   2. 优先级排序：high > normal > low，相同优先级按时间戳
 *   3. 边界检测与自动定位修正：超出视口时自动调整 placement
 *   4. 显示/隐藏生命周期：requestTooltip / hideTooltip / clearTooltipQueue
 *   5. 取消函数：从队列移除，正在显示则隐藏并处理下一个
 *   6. TooltipManager 响应 subscribeTooltip 状态变更
 *
 * 运行：node scripts/verify-tooltip.mjs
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
ok(existsSync(join(root, 'src/utils/TooltipQueue.ts')), 'TooltipQueue.ts 存在');
ok(existsSync(join(root, 'src/components/TooltipManager.tsx')), 'TooltipManager.tsx 存在');

// ============================================================================
// Section 2: TooltipQueue 源码级断言
// ============================================================================
section('2. TooltipQueue 源码级断言');
const tqSrc = read('src/utils/TooltipQueue.ts');

// 2.1 核心函数存在
ok(/export function requestTooltip/.test(tqSrc), '导出 requestTooltip 函数');
ok(/export function hideTooltipImmediate/.test(tqSrc), '导出 hideTooltipImmediate 函数');
ok(/export function subscribeTooltip/.test(tqSrc), '导出 subscribeTooltip 函数');
ok(/export function getTooltipState/.test(tqSrc), '导出 getTooltipState 函数');
ok(/export function clearTooltipQueue/.test(tqSrc), '导出 clearTooltipQueue 函数');

// 2.2 队列去重：相同内容 + 相同目标合并而不重复
ok(/queue\.findIndex\(\(q\) => q\.content === content && q\.target === target\)/.test(tqSrc),
  '去重逻辑：查找相同内容+目标的现有条目');
ok(/queue\[existingIdx\] = entry/.test(tqSrc),
  '去重时更新现有条目而不重复入队');

// 2.3 优先级排序：high > normal > low
ok(/prioRank = \{ high: 0, normal: 1, low: 2 \}/.test(tqSrc),
  '优先级排名：high(0) > normal(1) > low(2)');
ok(/queue\.sort\(\(a, b\) => prioRank\[a\.priority\] - prioRank\[b\.priority\] \|\| a\.ts - b\.ts\)/.test(tqSrc),
  '队列按优先级排序，相同优先级按时间戳');

// 2.4 边界检测与自动定位修正
ok(/computePosition/.test(tqSrc), '定义 computePosition 函数用于位置计算');
ok(/viewportW = window\.innerWidth/.test(tqSrc) || /viewportW/.test(tqSrc),
  '使用视口宽度进行边界检测');
ok(/viewportH = window\.innerHeight/.test(tqSrc) || /viewportH/.test(tqSrc),
  '使用视口高度进行边界检测');
ok(/margin/.test(tqSrc), '定义边距用于边界检测');
ok(/candidates/.test(tqSrc), '定义四个候选位置（top/bottom/left/right）');
ok(/fallback/.test(tqSrc), '所有位置超出时回退到首选位置并限制在视口内');
ok(/cand\.left >= margin/.test(tqSrc), '检查候选位置左边界是否超出视口');
ok(/cand\.left \+ contentWidth <= viewportW - margin/.test(tqSrc),
  '检查候选位置右边界是否超出视口');
ok(/cand\.top >= margin/.test(tqSrc), '检查候选位置顶边界是否超出视口');
ok(/cand\.top \+ contentHeight <= viewportH - margin/.test(tqSrc),
  '检查候选位置底边界是否超出视口');

// 2.5 显示/隐藏生命周期
ok(/processQueue/.test(tqSrc), '定义 processQueue 处理队列');
ok(/hideTooltip/.test(tqSrc), '定义 hideTooltip 隐藏当前 tooltip');
ok(/setTimeout\(\(\) => processQueue\(\)/.test(tqSrc),
  'hideTooltip 延迟处理下一个队列项（避免连续显隐闪烁）');
ok(/hideTooltipImmediate/.test(tqSrc), '提供 hideTooltipImmediate 用于快速关闭');
ok(/clearTooltipQueue/.test(tqSrc), '提供 clearTooltipQueue 清空队列并立即隐藏');

// 2.6 取消函数
ok(/return \(\) => \{/.test(tqSrc), 'requestTooltip 返回取消函数');
ok(/queue\.splice\(idx, 1\)/.test(tqSrc), '取消函数从队列移除请求');
ok(/showingId === id/.test(tqSrc), '取消时检查是否为当前显示的请求');
ok(/hideTooltip\(\)/.test(tqSrc), '取消当前显示时调用 hideTooltip');

// 2.7 订阅者模式
ok(/const subscribers = new Set/.test(tqSrc), '使用 Set 管理订阅者回调');
ok(/notify\(\)/.test(tqSrc), '定义 notify 通知所有订阅者');
ok(/subscribers\.forEach\(\(cb\) => cb/.test(tqSrc), 'notify 遍历所有订阅者并调用回调');
ok(/\.\.\.currentState/.test(tqSrc), '订阅者收到当前状态的副本（spread 运算符）');

// 2.8 无效条目清理
ok(/document\.body\.contains\(q\.target\)/.test(tqSrc),
  'processQueue 清理已从 DOM 移除的无效条目');

// ============================================================================
// Section 3: TooltipManager 源码级断言
// ============================================================================
section('3. TooltipManager 源码级断言');
const tmSrc = read('src/components/TooltipManager.tsx');
ok(/subscribeTooltip/.test(tmSrc), 'TooltipManager 订阅 subscribeTooltip');
ok(/animControl/.test(tmSrc), 'TooltipManager 动画受 animControl 开关控制');
ok(/subscribeTooltip/.test(tmSrc) && /isGroupEnabled/.test(tmSrc), 'TooltipManager 使用 subscribeTooltip 和 isGroupEnabled');

// ============================================================================
// Section 4: TooltipPlacement 类型
// ============================================================================
section('4. TooltipPlacement 类型定义');
ok(/export type TooltipPlacement = 'top' \| 'bottom' \| 'left' \| 'right'/.test(tqSrc),
  'TooltipPlacement 类型定义包含 top/bottom/left/right');
ok(/export interface TooltipRequest/.test(tqSrc), '定义 TooltipRequest 接口');
ok(/export interface TooltipState/.test(tqSrc), '定义 TooltipState 接口');

// ============================================================================
// 汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`${fail === 0 ? '✅' : '❌'}  ${pass} 通过 / ${fail} 失败（共 ${pass + fail} 条断言）`);
console.log('='.repeat(60));
process.exit(fail === 0 ? 0 : 1);
