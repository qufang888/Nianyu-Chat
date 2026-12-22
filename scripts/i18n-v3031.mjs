#!/usr/bin/env node
/**
 * i18n-v3031.mjs — v3.0.31 字体导入 / 设置搜索历史 / 统一候选展开 文案 10 处同步。
 * 注入锚点：translations.ts 的 'settings.fontDesc'（zh/en 各 1 次）；8 个 locale JSON 合并键。
 * 用法：node scripts/i18n-v3031.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TRANS = path.join(ROOT, 'src/i18n/translations.ts');
const LOCALES = path.join(ROOT, 'src/i18n/locales');

const ZH = {
  'settings.fontImportTitle': '导入字体',
  'settings.fontImportDesc': '把网上下载的字体文件（TTF / OTF / WOFF / WOFF2 / TTC）直接拖到此处，或点下方按钮选择。导入后不会立即改变当前字体。',
  'settings.fontImportPick': '选择字体文件',
  'settings.fontImportDone': '字体已成功添加，请去设置中更新字体设置以完成字体修改。',
  'settings.fontImportFail': '字体导入失败，请确认文件未损坏后重试。',
  'settings.fontImportFailFormat': '不支持该字体格式，请选择 TTF / OTF / WOFF / WOFF2 / TTC 文件。',
  'settings.fontImportFailSize': '字体文件过大（上限 20MB），请压缩后重试。',
  'settings.fontCustomPrefix': '自定义：',
  'settings.fontTtcHint': 'TTC 字体仅支持集合中的第一个字体；如需其它字体，请先拆分为 TTF。',
  'settings.fontRemove': '移除',
  'settings.searchHistory': '搜索历史',
  'settings.searchHistoryDetail': '详情',
  'settings.searchHistoryRecent': '最近搜索',
  'settings.searchHistoryClear': '清空历史',
  'settings.searchHistoryRemove': '删除该历史',
  'settings.searchHistoryEmpty': '暂无搜索历史',
  'settings.searchHistoryHint': '点击历史词可快速搜索；输入内容后显示模糊匹配候选项。',
  'settings.searchExpandAll': '展开全部候选项（还有 {count} 个）',
  'settings.searchCollapseAll': '收起',
};

const EN = {
  'settings.fontImportTitle': 'Import font',
  'settings.fontImportDesc': 'Drop a downloaded font file (TTF / OTF / WOFF / WOFF2 / TTC) here, or pick one below. Importing alone does not change the current font.',
  'settings.fontImportPick': 'Pick font file',
  'settings.fontImportDone': 'Font added successfully. Go to Settings and select it to apply the change.',
  'settings.fontImportFail': 'Font import failed. Please check the file and try again.',
  'settings.fontImportFailFormat': 'Unsupported font format. Choose TTF / OTF / WOFF / WOFF2 / TTC.',
  'settings.fontImportFailSize': 'Font file is too large (20MB limit). Please compress it and retry.',
  'settings.fontCustomPrefix': 'Custom:',
  'settings.fontTtcHint': 'TTC fonts support only the first face in the collection; split it into TTF to use other faces.',
  'settings.fontRemove': 'Remove',
  'settings.searchHistory': 'Search history',
  'settings.searchHistoryDetail': 'Details',
  'settings.searchHistoryRecent': 'Recent searches',
  'settings.searchHistoryClear': 'Clear history',
  'settings.searchHistoryRemove': 'Remove this entry',
  'settings.searchHistoryEmpty': 'No search history yet',
  'settings.searchHistoryHint': 'Click a history entry to search again; type to see fuzzy matches.',
  'settings.searchExpandAll': 'Show all candidates ({count} more)',
  'settings.searchCollapseAll': 'Collapse',
};

function fmt(obj) {
  return Object.entries(obj).map(([k, v]) => `    '${k}': ${JSON.stringify(v)},`).join('\n');
}

let src = fs.readFileSync(TRANS, 'utf8');
// 幂等：重跑脚本先移除本脚本此前插入的键，避免重复定义。
for (const k of Object.keys(ZH)) {
  src = src.replace(new RegExp(`^    '${k.replace(/\./g, '\\.')}':.*\\n`, 'gm'), '');
}
const anchor = "    'settings.fontDesc':";
const first = src.indexOf(anchor);
if (first < 0) throw new Error('translations.ts zh anchor missing');
const second = src.indexOf(anchor, first + 1);
if (second < 0) throw new Error('translations.ts en anchor missing');
// 先插 en（后面），再插 zh（前面），避免偏移
src = src.slice(0, second) + fmt(EN) + '\n' + src.slice(second);
src = src.slice(0, first) + fmt(ZH) + '\n' + src.slice(first);
fs.writeFileSync(TRANS, src, 'utf8');

for (const file of fs.readdirSync(LOCALES).filter((f) => f.endsWith('.json'))) {
  const p = path.join(LOCALES, file);
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  Object.assign(data, EN);
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

console.log(`i18n v3.0.31 同步完成：zh/en + 8 locale，各新增 ${Object.keys(ZH).length} 键`);
