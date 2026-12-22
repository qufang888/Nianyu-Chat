#!/usr/bin/env node
/**
 * verify-v3036-pet-compat.mjs — v3.0.36 桌宠兼容性（资源/动画层）行为闸门。
 *
 * 覆盖五件事：
 *   1. 序列帧（精灵图）：electron/spriteFrames.ts 的**真实**识别函数（esbuild 转译后实跑）+ 导入接线；
 *   2. FBX / OBJ / DAE / USDZ：主进程扩展名识别 + ThreeModelView 动态 import 四个 loader + unsupported_format；
 *   3. GLB 多动画状态机：src/character/animState.ts 的**真实**挑选/映射函数 + ThreeModelView 接线；
 *   4. Live2D 主动 motion：组名读取、model.motion 调用、冷却、参数驱动让位/回落；
 *   5. VRM 自带 clip：mixer 建立 + clip 在播时跳过程序化骨骼块（保留 lookAt/眨眼/表情口型）。
 *
 * 诚实标注：全部是「纯函数真执行 + 源码级接线断言」，**不是真机 GUI 采样**；
 * 真实 three/pixi 渲染、模型动画观感仍需真机验证。
 *
 * 用法：node scripts/verify-v3036-pet-compat.mjs
 * 退出码：0 = 全绿；1 = 至少一项失败。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.cwd();
const S = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? `  <<< ${extra}` : ''}`); }
}
function section(t) { console.log(`\n=== ${t} ===`); }

// ---------- 真实模块转译 ----------
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-pet-v3036-'));
async function load(rel, extraExports = '') {
  const outfile = path.join(work, rel.replace(/[^\w]/g, '_') + '.mjs');
  await build({
    stdin: {
      contents: `export * from ${JSON.stringify(path.join(ROOT, rel))};\n${extraExports}`,
      loader: 'ts',
      resolveDir: ROOT,
    },
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2020',
    logLevel: 'silent',
  });
  return import(pathToFileURL(outfile).href + '?v=' + Date.now() + Math.random());
}
const SF = await load('electron/spriteFrames.ts');
const AS = await load('src/character/animState.ts');

// ============================================================================
section('A. 序列帧识别（真实 spriteFrames 实跑）');
{
  ok('常量：3~300 帧、缺省 12fps、1~24 夹紧',
    SF.SPRITE_MIN_FRAMES === 3 && SF.SPRITE_MAX_FRAMES === 300 &&
    SF.SPRITE_DEFAULT_FPS === 12 && SF.SPRITE_MIN_FPS === 1 && SF.SPRITE_MAX_FPS === 24);
  ok('帧扩展名白名单含 png/jpg/jpeg/webp/bmp/avif，不含 gif/apng/svg',
    ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'].every((e) => SF.SPRITE_FRAME_EXT.has(e)) &&
    !['gif', 'apng', 'svg'].some((e) => SF.SPRITE_FRAME_EXT.has(e)));

  // 自动序列：从 1 起、跨 3 帧
  const seq1 = SF.detectSpriteSequence(['a/run_01.png', 'a/run_02.png', 'a/run_03.png', 'a/run_04.png']);
  ok('自动探测：同目录同前缀从 01 起 4 帧 → 按数字序排好',
    !!seq1 && seq1.frames.length === 4 && seq1.frames[0] === 'a/run_01.png' &&
    seq1.frames[3] === 'a/run_04.png' && seq1.entry === 'a/run_01.png' && seq1.fps === 12,
    JSON.stringify(seq1));
  // 从 0 起
  const seq0 = SF.detectSpriteSequence(['f0.png', 'f1.png', 'f2.png']);
  ok('自动探测：从 0 起 3 帧也识别', !!seq0 && seq0.frames.length === 3, JSON.stringify(seq0));
  // 不足 3 帧
  ok('自动探测：仅 2 帧不识别', SF.detectSpriteSequence(['f1.png', 'f2.png']) === null);
  // 不连续
  ok('自动探测：不连续（缺 3）不识别',
    SF.detectSpriteSequence(['f1.png', 'f2.png', 'f4.png']) === null);
  // 不是从 0/1 起
  ok('自动探测：从 2 起不识别（避免把任意编号图当序列）',
    SF.detectSpriteSequence(['f2.png', 'f3.png', 'f4.png']) === null);
  // 不支持的帧扩展名
  ok('自动探测：gif / svg 序列不识别',
    SF.detectSpriteSequence(['a1.gif', 'a2.gif', 'a3.gif']) === null &&
    SF.detectSpriteSequence(['a1.svg', 'a2.svg', 'a3.svg']) === null);
  // 取帧数最多的一组
  const multi = SF.detectSpriteSequence([
    'x_1.png', 'x_2.png', 'x_3.png',
    'y_1.webp', 'y_2.webp', 'y_3.webp', 'y_4.webp', 'y_5.webp',
  ]);
  ok('自动探测：多组并存取帧数最多的一组', !!multi && multi.frames.length === 5 && multi.frames[0] === 'y_1.webp',
    JSON.stringify(multi));

  // 显式 sprite.json
  const files = ['sprite.json', 'a_01.png', 'a_02.png', 'a_03.png', 'extra/other.png'];
  const readJson = (rel) => (rel === 'sprite.json' ? { frames: ['a_01.png', 'a_02.png', 'a_03.png'], fps: 8 } : null);
  const explicit = SF.detectSprite(files, readJson);
  ok('显式 sprite.json：frames + fps 生效（优先于自动探测）',
    !!explicit && explicit.frames.length === 3 && explicit.fps === 8 && explicit.entry === 'a_01.png',
    JSON.stringify(explicit));
  const badFps = SF.parseSpriteManifest({ frames: ['a_01.png', 'a_02.png', 'a_03.png'], fps: 999 }, files, 'sprite.json');
  ok('显式 sprite.json：fps 越界夹紧到 24', !!badFps && badFps.fps === 24);
  const noFps = SF.parseSpriteManifest({ frames: ['a_01.png', 'a_02.png', 'a_03.png'] }, files, 'sprite.json');
  ok('显式 sprite.json：fps 缺省 12', !!noFps && noFps.fps === 12);
  ok('显式 sprite.json：帧数 <3 拒绝',
    SF.parseSpriteManifest({ frames: ['a_01.png', 'a_02.png'] }, files, 'sprite.json') === null);
  ok('显式 sprite.json：帧文件不在包内拒绝（不信任清单）',
    SF.parseSpriteManifest({ frames: ['a_01.png', 'nope.png', 'a_02.png'] }, files, 'sprite.json') === null);
  ok('显式 sprite.json：路径穿越 ../ 拒绝',
    SF.parseSpriteManifest({ frames: ['../evil.png', 'a_02.png', 'a_03.png'] }, files, 'sprite.json') === null);
  ok('显式 sprite.json：非静态位图（gif/svg）拒绝',
    SF.parseSpriteManifest({ frames: ['g1.gif', 'g2.gif', 'g3.gif'] }, ['sprite.json', 'g1.gif', 'g2.gif', 'g3.gif'], 'sprite.json') === null);
  ok('显式 sprite.json：超过 300 帧拒绝', (() => {
    const many = Array.from({ length: 301 }, (_, i) => `p_${String(i).padStart(3, '0')}.png`);
    return SF.parseSpriteManifest({ frames: many }, ['sprite.json', ...many], 'sprite.json') === null;
  })());
  // 清单坏了 → 回落自动探测
  const fallback = SF.detectSprite(['sprite.json', 'b_01.png', 'b_02.png', 'b_03.png'], () => { throw new Error('bad json'); });
  ok('显式 sprite.json 损坏 → 静默回落自动序列', !!fallback && fallback.frames.length === 3, JSON.stringify(fallback));
  // 子目录清单：帧相对清单目录
  const sub = SF.parseSpriteManifest(
    { frames: ['s1.png', 's2.png', 's3.png'] },
    ['art/sprite.json', 'art/s1.png', 'art/s2.png', 'art/s3.png'],
    'art/sprite.json'
  );
  ok('子目录 sprite.json：帧路径相对清单目录解析',
    !!sub && sub.frames[0] === 'art/s1.png' && sub.frames[2] === 'art/s3.png', JSON.stringify(sub));
}

// ============================================================================
section('B. 动画状态 → clip / motion 组挑选（真实 animState 实跑）');
{
  const clips = [
    { name: 'Idle_Loop', duration: 4 },
    { name: 'Walk', duration: 2 },
    { name: 'Talk', duration: 3 },
    { name: 'Wave', duration: 1.5 },
    { name: 'Happy', duration: 1 },
    { name: 'Angry', duration: 1 },
  ];
  ok('idle：语义名正则命中 Idle_Loop',
    AS.pickIdleClipIndex(clips) === 0, String(AS.pickIdleClipIndex(clips)));
  ok('idle：idleClip 精确命中优先于正则', (() => {
    const c2 = [{ name: 'idle_loop', duration: 5 }, { name: 'SpecialIdle', duration: 1 }];
    return AS.pickIdleClipIndex(c2, 'SpecialIdle') === 1 && AS.pickIdleClipIndex(c2) === 0;
  })());
  ok('idle：无语义名 → 取时长最长', AS.pickIdleClipIndex([{ name: 'a', duration: 1 }, { name: 'b', duration: 9 }]) === 1);
  ok('单 clip：idle 返回 0（与旧单 clip 行为一致）', AS.pickIdleClipIndex([{ name: 'x', duration: 1 }]) === 0);
  ok('空 clips：返回 null', AS.pickIdleClipIndex([]) === null && AS.pickClipForRole([], 'happy') === null);

  ok('角色 talk → Talk clip', AS.pickClipForRole(clips, 'talk') === 2);
  ok('角色 wave → Wave clip', AS.pickClipForRole(clips, 'wave') === 3);
  ok('角色 happy → Happy clip', AS.pickClipForRole(clips, 'happy') === 4);
  ok('角色 angry → Angry clip', AS.pickClipForRole(clips, 'angry') === 5);
  ok('角色 neutral 视为 idle → idle clip', AS.pickClipForRole(clips, 'neutral') === 0);
  ok('无匹配角色（如 nod）→ null（调用方保持 idle，不报错）', AS.pickClipForRole(clips, 'nod') === null);

  // 显式 states 优先于正则
  const states = { happy: 'Angry', talk: ['NoSuch', 'Wave'], drag: 'Walk' };
  ok('显式 states 优先：happy → Angry（即使有 Happy clip）',
    AS.pickClipForRole(clips, 'happy', { states }) === 5);
  ok('显式 states 支持候选数组（先 NoSuch 后 Wave）',
    AS.pickClipForRole(clips, 'talk', { states }) === 3);
  ok('显式 idle 映射：states.idle 命中自定义名', (() => {
    const c2 = [{ name: 'AAA', duration: 5 }, { name: 'BBB', duration: 1 }];
    return AS.pickClipForRole(c2, 'idle', { states: { idle: 'BBB' } }) === 1;
  })());

  const map = AS.buildClipMap(clips, { states });
  ok('buildClipMap：idle + 命中状态成表，无匹配不入表',
    map.idle === 0 && map.map.talk === 3 && map.map.wave === 3 && map.map.happy === 5 &&
    map.map.angry === 5 && map.map.nod === undefined, JSON.stringify(map));
  ok('buildClipMap：drag 经显式 states（drag→Walk）入表', map.map.drag === 1, JSON.stringify(map.map));

  // Live2D / 命名组通用挑选
  const groups = ['Idle', 'TapBody', 'Happy', 'Angry'];
  ok('pickGroupIndex：显式 states 命中组名',
    AS.pickGroupIndex(groups, 'happy', { happy: 'Angry' }) === 3);
  ok('pickGroupIndex：回落别名（happy→[joy,smile] 等）',
    AS.pickGroupIndex(groups, 'happy', undefined, ['happy', 'joy']) === 2);
  ok('pickGroupIndex：无匹配返回 -1（调用方静默回落参数驱动）',
    AS.pickGroupIndex(groups, 'thinking', undefined, ['thinking', 'think']) === -1);
  ok('pickGroupIndex：neutral 视为 idle 命中 states.idle',
    AS.pickGroupIndex(groups, 'neutral', { idle: 'Idle' }) === 0);
  ok('交叉淡入时长为 0.25s', AS.ANIM_CROSSFADE_SEC === 0.25);
}

// ============================================================================
section('C. 主进程素材层（electron/characterAssets.ts + spriteFrames 接线）');
const assets = S('electron/characterAssets.ts');
{
  ok('MODEL_EXT 含 fbx/obj/dae/usdz', /'fbx'[\s\S]{0,40}'obj'[\s\S]{0,40}'dae'[\s\S]{0,40}'usdz'/.test(assets));
  ok('不支持格式表含 blend（stl/3ds/abc 等）',
    /UNSUPPORTED_MODEL_EXT = new Set\(\[[^\]]*'blend'[^\]]*\]\)/.test(assets));
  ok('fbx/obj/dae/usdz 归入 kind=glb 且打分低于 glb/gltf（780 < 800）',
    /EXTRA_MODEL_EXT\.has\(e\)\) candidates\.push\(\{ kind: 'glb', entry: rel, score: 780 \+ base \}\)/.test(assets) &&
    /e === 'glb' \|\| e === 'gltf'[\s\S]{0,80}score: 800 \+ base/.test(assets));
  ok('序列帧作为候选（sprite）且分数 520（低于模型类，高于普通图片 500）',
    /kind: 'sprite', entry: rel, score: 520 \+ base/.test(assets));
  ok('优先序保持：model3.json > vrm > glb > model.json > IMAGE_EXT（旧闸门口径）',
    assets.indexOf("e === 'model3.json'") < assets.indexOf("e === 'vrm'") &&
    assets.indexOf("e === 'vrm'") < assets.indexOf("e === 'glb'") &&
    assets.indexOf("e === 'glb'") < assets.indexOf("e === 'model.json'") &&
    assets.indexOf("e === 'model.json'") < assets.indexOf('IMAGE_EXT.has'));
  ok('importOne 调 detectSprite（先显式 sprite.json 再自动序列），结果带 frames/frameFps',
    /detectSprite\(files, readJson\)/.test(assets) &&
    /frames: sprite\.frames, frameFps: sprite\.fps/.test(assets));
  ok('importOne：无入口时优先报 unsupported_format:<ext>，否则 no_model',
    /error: unsupported \? `unsupported_format:\$\{unsupported\.ext\}` : 'no_model'/.test(assets));
  ok('addToSettings 把 frames/frameFps 存进 DesktopCharacter（可选字段）',
    /it\.kind === 'sprite' && \(it\.frames\?\.length \|\| 0\) > 1[\s\S]{0,80}frames: it\.frames, frameFps: it\.frameFps/.test(assets));
  ok('拖拽认领：目录/zip 含 sprite.json 或序列，单文件含 unsupported 扩展 → 接管',
    /hasSpriteManifest\(files\)/.test(assets) && /hasSpriteManifest\(names\)/.test(assets) &&
    /MODEL_EXT\.has\(ext\) \|\| IMAGE_EXT\.has\(ext\) \|\| UNSUPPORTED_MODEL_EXT\.has\(ext\)/.test(assets));
}

// ============================================================================
section('D. 序列帧渲染（SpriteView + ModelView 分发）');
const spriteView = S('src/character/SpriteView.tsx');
const modelView = S('src/character/ModelView.tsx');
{
  ok('SpriteView 复用 .dc-modelimg（不新增 CSS 类）',
    /className="dc-modelimg"/.test(spriteView) && !/className="[^"]*sprite/.test(spriteView));
  ok('SpriteView 用 rAF 累加器按 fps × speed 切帧',
    /requestAnimationFrame\(tick\)/.test(spriteView) &&
    /acc \+= dt \* rate/.test(spriteView) &&
    /const rate = Math\.max\(0, Number\(st\.fps\) \|\| 0\) \* Math\.max\(0, Number\(st\.speed\) \|\| 0\)/.test(spriteView));
  ok('SpriteView：motionEnabled=false 冻结（不推进帧，累加器清零）',
    /if \(!st\.motionEnabled\) \{\s*acc = 0;\s*return;\s*\}/.test(spriteView));
  ok('SpriteView：任一帧 load 失败跳过，全部失败回调 onError',
    /failedRef\.current\.add\(i\)/.test(spriteView) &&
    /failedRef\.current\.size >= urlsRef\.current\.length[\s\S]{0,80}errRef\.current\?\.\('sprite load failed'\)/.test(spriteView));
  ok('ModelView：kind=sprite 且 >1 帧走 SpriteView（≤1 帧沿用 <img>）',
    /character\.kind === 'sprite' && \(character\.frames\?\.length \|\| 0\) > 1/.test(modelView) &&
    /<SpriteView[\s\S]{0,260}fps=\{character\.frameFps \?\? 12\}/.test(modelView) &&
    /speed=\{frameSpeed\}/.test(modelView));
  ok('ModelView：frameSpeed 透传 ThreeModelView（animSpeed）与 Live2DView（animSpeed/motionEnabled）',
    /animSpeed=\{frameSpeed\}/.test(modelView) &&
    /<Live2DView[\s\S]{0,420}motionEnabled=\{motionEnabled\}[\s\S]{0,200}states=\{character\.states\}[\s\S]{0,120}modelMotion=\{character\.modelMotion\}/.test(modelView));
  ok('CharacterApp 用 getGroupAnimSpeed(settings,\'character\') 传 frameSpeed',
    /const charAnimSpeed = settings \? getGroupAnimSpeed\(settings, 'character'\) : 1;/.test(S('src/character/CharacterApp.tsx')) &&
    /frameSpeed=\{charAnimSpeed\}/.test(S('src/character/CharacterApp.tsx')));
  ok('CharacterStage 同步传 frameSpeed（舞台与桌宠同口径）',
    /const charAnimSpeed = settings \? getGroupAnimSpeed\(settings, 'character'\) : 1;/.test(S('src/components/CharacterStage.tsx')) &&
    /frameSpeed=\{charAnimSpeed\}/.test(S('src/components/CharacterStage.tsx')));
}

// ============================================================================
section('E. 3D 渲染（ThreeModelView：多格式 loader / GLB 状态机 / VRM 自带 clip）');
const three = S('src/character/ThreeModelView.tsx');
{
  ok('四种 loader 全部动态 import（拆 chunk，无静态 three 引入）',
    /await import\('three\/examples\/jsm\/loaders\/FBXLoader\.js'\)/.test(three) &&
    /await import\('three\/examples\/jsm\/loaders\/OBJLoader\.js'\)/.test(three) &&
    /await import\('three\/examples\/jsm\/loaders\/ColladaLoader\.js'\)/.test(three) &&
    /await import\('three\/examples\/jsm\/loaders\/USDZLoader\.js'\)/.test(three) &&
    !/^import .*from 'three'/m.test(three));
  ok('按扩展名分发：fbx/obj/dae/usdz 分支 + 其余沿用 GLTFLoader',
    /urlExt === 'fbx' \|\| urlExt === 'obj' \|\| urlExt === 'dae' \|\| urlExt === 'usdz'/.test(three) &&
    /const loader = new GLTFLoader\(\)/.test(three));
  ok('四种格式统一走 mount + startLoop，解析失败回调 fail（onError）不白屏',
    /const onExtraParsed = \(res: any\) =>/.test(three) && /mount\(THREE, root\)/.test(three) &&
    /const onExtraError = \(err: any\) => fail\(/.test(three));
  ok('无 animations 不建 mixer（obj/usdz）', /if \(extraClips\.length\)/.test(three));

  ok('GLB 多 clip 建状态机（单 clip 保持旧行为）',
    /if \(clips\.length === 1\) \{/.test(three) &&
    /mixer = new THREE\.AnimationMixer\(root\);\s*mixer\.clipAction\(chosen\)\.play\(\);/.test(three) &&
    /setupClipMachine\(THREE, clips, root\);/.test(three));
  ok('旧 idle 优先逻辑（prefers/idleClip/最长）保留',
    three.includes("const prefers = /(?:^|[_/\\s-])(idle|loop|breath|stand|taiki|待機|アイドル)(?:[_/\\s-]|$)/i;") &&
    /const named = clips\.find/.test(three) && /const longest = clips\.reduce/.test(three));
  ok('状态机：crossFadeFrom + LoopOnce/clampWhenFinished + finished 回 idle',
    /next\.crossFadeFrom\(current, ANIM_CROSSFADE_SEC, false\)/.test(three) &&
    /setLoop\(THREE\.LoopOnce, 1\)/.test(three) &&
    /clampWhenFinished = true/.test(three) &&
    /addEventListener\('finished', onFinished\)/.test(three) &&
    /fadeTo\(plan\.idle, ANIM_ROLE_IDLE\)/.test(three));
  ok('状态机：无匹配保持 idle（不报错）', /idx = plan\.idle;\s*nextRole = ANIM_ROLE_IDLE;/.test(three));
  ok('状态源为 expression：clipCtl.update(animRoleOf(st.expression))',
    /clipCtl\?\.update\(animRoleOf\(st\.expression\)\)/.test(three));
  ok('mixer.timeScale 受门禁 + animSpeed 控制（关=0 冻结；modelMotion=off 禁用）',
    /const clipAllowed = g\.motion && g\.modelMotion !== 'off'/.test(three) &&
    /mixer\.timeScale = clipAllowed \? Math\.max\(0, Number\(animSpeedRef\.current\) \|\| 0\) : 0;/.test(three));
  ok('states / animSpeed / modelMotion 走 ref（不重建 WebGL；deps 仍 [url, kind, idleClip]）',
    /const statesRef = useRef\(states\)/.test(three) && /const animSpeedRef = useRef\(animSpeed\)/.test(three) &&
    /\}, \[url, kind, idleClip\]\);/.test(three));

  ok('VRM 自带 clip：有 animations + 门禁允许 + modelMotion≠off → 建 AnimationMixer',
    /gltf\.animations\?\.length && motionEnabled !== false && modelMotion !== 'off'/.test(three) &&
    /vrmClipActive = true/.test(three));
  ok('VRM clip 在播时跳过程序化骨骼待机块（保 basePose 混合一起跳过）',
    /if \(groupOn\) \{[\s\S]{0,260}if \(!vrmClipActive\) \{/.test(three));
  ok('VRM 保留 lookAt 视线 / 自动眨眼 / 表情口型（位于跳过块之外）', (() => {
    const skipIdx = three.indexOf('if (!vrmClipActive) {');
    const gazeIdx = three.indexOf('const wantGaze = groupOn && !!g.gaze;');
    const blinkIdx = three.indexOf('let autoBlink = 0;');
    const exprIdx = three.indexOf('const mgr = vrm?.expressionManager;');
    return skipIdx > 0 && gazeIdx > skipIdx && blinkIdx > skipIdx && exprIdx > skipIdx;
  })());
  ok('VRM 仍保留呼吸/头部/手臂写法（418 条门禁 K17/K18 断言依赖）',
    /breathBone\.rotation\.x = r\.x - breath \* VRM_BREATH_ANGLE/.test(three) &&
    /applyBone\(\s*headBone,/.test(three));
  ok('弹窗/卸载清理：stopAllAction + clipCtl.dispose', /clipCtl\?\.dispose\(\)/.test(three) && /mixer\?\.stopAllAction\?\.\(\)/.test(three));
}

// ============================================================================
section('F. Live2D 主动 motion（Live2DView）');
const l2d = S('src/character/Live2DView.tsx');
{
  ok('读取 motionManager.definitions 的组名（仅非空数组组）',
    /motionManager\?\.definitions/.test(l2d) && /Array\.isArray\(\(defs as any\)\[k\]\)/.test(l2d));
  ok('按 states / EXPRESSION_KEYS 映射组名，调 model.motion(group, undefined, NORMAL=2)',
    /pickGroupIndex\(\s*motionGroups,\s*role,\s*g\.states,\s*EXPRESSION_KEYS\[role as CharacterExpression\] \|\| \[\]\s*\)/.test(l2d) &&
    /model\.motion\(group, undefined, LIVE2D_MOTION_PRIORITY\)/.test(l2d) &&
    /LIVE2D_MOTION_PRIORITY = 2/.test(l2d));
  ok('冷却 600ms + 同角色不重播', /LIVE2D_MOTION_COOLDOWN_MS = 600/.test(l2d) &&
    /role === lastMotionRole \|\| now - lastMotionAt < LIVE2D_MOTION_COOLDOWN_MS/.test(l2d));
  ok('modelMotion=off / motionEnabled=false → 不触发（静默）',
    /if \(g\.modelMotion === 'off'\) return false;/.test(l2d) && /if \(!g\.motionEnabled\) return false;/.test(l2d));
  ok('调 motion 失败 / 无定义组 → 静默回落参数驱动（catch 返回 false）',
    /catch \{\s*return false;\s*\}/.test(l2d) && /if \(!motionGroups\.length\) return false;/.test(l2d));
  ok('motion 正在播（currentPriority>0）→ 参数驱动让位；空闲/缺失回落 5 参数',
    /motionBusy = Number\(model\?\.internalModel\?\.motionManager\?\.state\?\.currentPriority \|\| 0\) > 0/.test(l2d) &&
    /const paramIdle = g\.motionEnabled && !motionBusy;/.test(l2d) &&
    /setParam\('ParamAngleZ', 'PARAM_ANGLE_Z'/.test(l2d) &&
    /setParam\('ParamBodyAngleZ', 'PARAM_BODY_ANGLE_Z'/.test(l2d) &&
    /setParam\('ParamBreath', 'PARAM_BREATH'/.test(l2d));
  ok('让位期：口型仅 mouth>0.02 写、眨眼仅 blink 写 0',
    /if \(st\.mouth > 0\.02\) setParam\('ParamMouthOpenY'/.test(l2d) &&
    /if \(st\.blink\) \{\s*setParam\('ParamEyeLOpen', 'PARAM_EYE_L_OPEN', 0\);/.test(l2d));
  ok('加载进入 + 状态变化各触发一次 tryMotion',
    /tryMotion\(animRoleOf\(stateRef\.current\.expression\), true\)/.test(l2d) &&
    /applyExpression\(cur\);\s*tryMotion\(animRoleOf\(cur\)\);/.test(l2d));
  ok('既有能力保留：runtime 缺失提示 / 缩放分辨率 / 参数 API 双版本',
    /missing-cubism4/.test(l2d) && /targetResolution/.test(l2d) && /setParameterValueById/.test(l2d) && /setParamFloat/.test(l2d));
}

// ============================================================================
section('G. i18n 10 处（4 个新键）与角色面板接线');
{
  const trans = S('src/i18n/translations.ts');
  const keys = ['characters.kindSprite', 'characters.capSprite', 'characters.frameFps', 'characters.errUnsupportedFormat'];
  ok('translations.ts 含 4 个新键', keys.every((k) => trans.includes(`'${k}'`)));
  const zhBlock = trans.slice(trans.indexOf('  zh: {'), trans.indexOf('  en: {'));
  const enBlock = trans.slice(trans.indexOf('  en: {'), trans.indexOf('  de:'));
  ok('zh / en 块都有 4 键（chunk 定位成功）', keys.every((k) => zhBlock.includes(`'${k}'`)) && keys.every((k) => enBlock.includes(`'${k}'`)));
  const locales = ['de', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-Hant'];
  const badLoc = [];
  for (const loc of locales) {
    const raw = S(`src/i18n/locales/${loc}.json`);
    let dict;
    try { dict = JSON.parse(raw); } catch { badLoc.push(loc + ':bad-json'); continue; }
    for (const k of keys) {
      if (typeof dict[k] !== 'string' || !dict[k].trim()) badLoc.push(`${loc}:${k}`);
    }
    if (!String(dict['characters.errUnsupportedFormat'] || '').includes('{ext}')) badLoc.push(`${loc}:missing-{ext}`);
  }
  ok('8 个 locale JSON 均含 4 键且非空、errUnsupportedFormat 带 {ext} 占位符', badLoc.length === 0, badLoc.join(', '));
  const coll = S('src/components/CharacterCollection.tsx');
  ok('角色面板：sprite 用 kindSprite 标签；能力说明用 capSprite + frameFps',
    /if \(k === 'sprite'\) return t\('characters\.kindSprite'\)/.test(coll) &&
    /t\('characters\.capSprite'\)[\s\S]{0,60}t\('characters\.frameFps'\)/.test(coll));
  ok('角色面板：unsupported_format 显示专门文案（带扩展名）',
    /err\.startsWith\('unsupported_format:'\)/.test(coll) &&
    /t\('characters\.errUnsupportedFormat', \{ ext: err\.slice\('unsupported_format:'\.length\) \}\)/.test(coll));
  ok('角色面板：no_model 仍走 errNoModel（旧行为不变）', /err === 'no_model'[\s\S]{0,60}t\('characters\.errNoModel'\)/.test(coll));
}

console.log('');
console.log(`SUMMARY: ${passed}/${passed + failed} passed`);
if (failed > 0) {
  console.error('PET_COMPAT_VERIFY=FAIL');
  process.exitCode = 1;
} else {
  console.log('PET_COMPAT_VERIFY=PASS');
}
