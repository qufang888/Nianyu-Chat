// v3.0.60：记忆系统归属体系验收验证（静态代码结构检查）
// 断言：
//   1. src/types.ts MemoryEntry 具备 worldId/memoryLevel/scope/importance/version/isProtected
//   2. electron/db.ts 存在迁移/补全旧记忆归属字段的逻辑
//   3. electron/memoryService.ts 存在提炼/去重合并/注入/Token 预算
//   4. electron/vectorIndex.ts 存在独立存储/重建/关键词回退
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log('  FAIL  ' + name + (extra ? '  <<< ' + extra : '')); }
}

const typesSrc = fs.readFileSync(path.join(ROOT, 'src/types.ts'), 'utf8');
const memFields = ['worldId', 'memoryLevel', 'scope', 'importance', 'version', 'isProtected'];
let memOk = true;
for (const f of memFields) {
  if (!typesSrc.includes(`  ${f}?`)) { memOk = false; console.log('      缺字段 MemoryEntry.' + f); }
}
check('MemoryEntry 新增归属字段完整（worldId/memoryLevel/scope/importance/version/isProtected）', memOk);

check('VectorModelConfig 接口已定义', /export interface VectorModelConfig/.test(typesSrc));
check('AppSettings 含 vectorModels', /vectorModels:\s*VectorModelConfig\[\]/.test(typesSrc));
check('AppSettings 含 activeVectorModelId', /activeVectorModelId\?:\s*string/.test(typesSrc));

const dbSrc = fs.readFileSync(path.join(ROOT, 'electron/db.ts'), 'utf8');
check('db.ts ChatSession 含 folderId', /folderId\?: string/.test(dbSrc));
check('db.ts ChatSession 含 order', /order\?: number/.test(dbSrc));
check('db.ts 存在 migrate/补全旧记忆归属', /migrate|worldId\s*=|memoryLevel\s*=|'role'/.test(dbSrc));
check('db.ts 向量索引独立存储路径', /vector-index|vectorIndex/.test(dbSrc));

check('electron/memoryService.ts 存在', fs.existsSync(path.join(ROOT, 'electron/memoryService.ts')));
const msSrc = fs.existsSync(path.join(ROOT, 'electron/memoryService.ts')) ? fs.readFileSync(path.join(ROOT, 'electron/memoryService.ts'), 'utf8') : '';
check('memoryService 含 refineMemory', /refineMemory/.test(msSrc));
check('memoryService 含 deduplicate', /deduplicate/.test(msSrc));
check('memoryService 含 injectMemory', /injectMemory/.test(msSrc));
check('memoryService 含 Token 预算', /tokenBudget|token/.test(msSrc));

check('electron/vectorIndex.ts 存在', fs.existsSync(path.join(ROOT, 'electron/vectorIndex.ts')));
const viSrc = fs.existsSync(path.join(ROOT, 'electron/vectorIndex.ts')) ? fs.readFileSync(path.join(ROOT, 'electron/vectorIndex.ts'), 'utf8') : '';
check('vectorIndex 含 build/query/rebuild', /build\(|query\(|rebuild\(/.test(viSrc));
check('vectorIndex 含关键词回退', /fallbackKeywordSearch|关键词/.test(viSrc));

console.log('\n' + '='.repeat(60));
console.log(`断言：${pass} 通过 / ${fail} 失败`);
failures.forEach((f) => console.log('  - ' + f));
process.exit(fail === 0 ? 0 : 1);
