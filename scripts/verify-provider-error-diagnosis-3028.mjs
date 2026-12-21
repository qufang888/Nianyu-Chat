// v3.0.28 行为级闸门：模型服务商错误诊断（状态码 + detail 联合判断）
// 用 TypeScript 真转译执行 src/utils/errorDiagnosis.ts，不靠正则猜实现。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Module from 'node:module';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const tsPath = path.join(root, 'src/utils/errorDiagnosis.ts');
const source = fs.readFileSync(tsPath, 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText;
const mod = new Module(tsPath);
mod.filename = tsPath;
mod.paths = Module._nodeModulePaths(path.dirname(tsPath));
mod._compile(js, tsPath);
const { diagnoseProviderError, diagnoseError, DIAGNOSIS_CATALOG, AI_HELP_HINT } = mod.exports;

let pass = 0;
let fail = 0;
const ok = (name, cond) => {
  if (cond) { pass += 1; console.log('PASS', name); }
  else { fail += 1; console.error('FAIL', name); }
};

const d = (input) => diagnoseProviderError(input);

// 用户给定映射：不能只看状态码，但纯状态码也要能归类。
ok('400 -> badRequest', d({ status: 400 }).kind === 'badRequest');
ok('401 -> auth', d({ status: 401 }).kind === 'auth');
ok('403 -> forbidden', d({ status: 403 }).kind === 'forbidden');
ok('429 -> rateLimit', d({ status: 429 }).kind === 'rateLimit');
ok('500 -> serverError', d({ status: 500 }).kind === 'serverError');
ok('503 -> serverError', d({ status: 503 }).kind === 'serverError');
ok('network code -> network', d({ code: 'exception', message: 'fetch failed' }).kind === 'network');

// detail 优先于状态码。
const quota403 = d({ status: 403, detail: '{"error":{"code":"insufficient_quota","message":"billing hard limit reached"}}' });
ok('403 + insufficient_quota -> quota (detail priority)', quota403.kind === 'quota' && quota403.source === 'detail');
const auth400 = d({ status: 400, detail: 'invalid_api_key provided' });
ok('400 + invalid_api_key -> auth (detail priority)', auth400.kind === 'auth' && auth400.source === 'detail');
const rate500 = d({ status: 500, detail: 'rate_limit_exceeded: too many requests' });
ok('500 + rate_limit -> rateLimit (detail priority)', rate500.kind === 'rateLimit' && rate500.source === 'detail');
const model404 = d({ status: 404, detail: 'The model `foo` does not exist' });
ok('404 + model detail -> modelNotFound', model404.kind === 'modelNotFound');
const ctx400 = d({ status: 400, detail: 'context_length_exceeded: maximum context is 8192 tokens' });
ok('400 + context detail -> contextLength', ctx400.kind === 'contextLength');
const serverWithDetail = d({ status: 503, detail: 'service unavailable: overloaded' });
ok('503 + server detail -> serverError from detail', serverWithDetail.source === 'detail' && serverWithDetail.kind === 'serverError');

// 用户可见解释逐字存在。
const byKind = new Map(DIAGNOSIS_CATALOG.map((x) => [x.kind, x]));
ok('400 explanation exact', byKind.get('badRequest').what.zh === '请求参数或消息格式可能不受支持');
ok('401 explanation exact', byKind.get('auth').what.zh === 'API Key 或身份验证有问题');
ok('403 explanation exact', byKind.get('forbidden').what.zh === '服务商拒绝了请求');
ok('429 explanation exact', byKind.get('rateLimit').what.zh === '请求频率或额度达到限制');
ok('5xx explanation exact', byKind.get('serverError').what.zh === '服务商服务器异常');
ok('network explanation exact', byKind.get('network').what.zh === '无法正常连接服务');

// 四问完整。
for (const item of DIAGNOSIS_CATALOG) {
  ok(`four questions ${item.kind}`, ['what', 'why', 'action', 'recovery'].every((k) => item[k]?.zh && item[k]?.en));
}
for (const kind of ['badRequest', 'auth', 'forbidden', 'rateLimit', 'quota', 'serverError', 'network']) {
  const r = d({ status: 400, detail: kind === 'quota' ? 'insufficient_quota' : '' });
  const item = byKind.get(kind);
  ok(`diagnosis fields ${kind}`, !!(r.what?.zh && r.why?.zh && r.action?.zh && r.recovery?.zh && item.title.zh));
}

// 信号透传，便于 UI 显示"识别依据"。
ok('signals include detail token', quota403.signals.includes('quota/balance'));
ok('fallback source', d({ message: 'something odd' }).source !== '');

// i18n 10 处新增键同步。
const keys = [
  'errorBubble.what','errorBubble.why','errorBubble.action','errorBubble.recovery',
  'errorBubble.source','errorBubble.sourceDetail','errorBubble.sourceStatus','errorBubble.sourceFallback',
  'settings.errorGuideTitle','settings.errorGuideDesc','settings.errorStatsTitle','settings.errorStatsDesc','settings.errorStatsEmpty',
];
const tr = fs.readFileSync(path.join(root, 'src/i18n/translations.ts'), 'utf8');
for (const k of keys) ok(`translations.ts has ${k}`, tr.includes(`'${k}'`));
for (const name of ['de','es','fr','ja','ko','pt','ru','zh-Hant']) {
  const obj = JSON.parse(fs.readFileSync(path.join(root, `src/i18n/locales/${name}.json`), 'utf8'));
  ok(`${name} all diagnosis keys non-empty`, keys.every((k) => typeof obj[k] === 'string' && obj[k].length > 0));
}

// v3.0.29：未知错误 / 兜底提示追加 AI 助手求助语（zh/en 逐字）
const unknownItem = byKind.get('unknown');
ok('unknown action/recovery 追加求助语（zh）',
  unknownItem.action.zh.includes(AI_HELP_HINT.zh) && unknownItem.recovery.zh.includes(AI_HELP_HINT.zh));
ok('unknown action/recovery 追加求助语（en）',
  unknownItem.action.en.includes(AI_HELP_HINT.en) && unknownItem.recovery.en.includes(AI_HELP_HINT.en));
const fallback = diagnoseError('some unexpected local problem');
ok('fallback solution 追加求助语（zh）', fallback.solution.zh.includes(AI_HELP_HINT.zh));
ok('fallback solution 追加求助语（en）', fallback.solution.en.includes(AI_HELP_HINT.en));
ok('求助语位于原提示下方', unknownItem.action.zh.indexOf('\n') > 0 &&
  unknownItem.action.zh.indexOf(AI_HELP_HINT.zh) > unknownItem.action.zh.indexOf('\n'));

// 可证伪开关：关闭 detail 优先时应失败。
if (process.env.NY_QA_DIAG_BREAK === '1') {
  ok('BREAK: detail priority removed', quota403.kind === 'forbidden');
}

console.log(`\nverify-provider-error-diagnosis-3028: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
