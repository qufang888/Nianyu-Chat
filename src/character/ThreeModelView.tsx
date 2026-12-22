// 3D 角色渲染（V3）—— GLB / GLTF / VRM。
//
// 为什么用动态 import：three 与 three-vrm 体积不小，主界面只在「桌宠角色」里用到，
// 静态引入会让首屏 bundle 多出近 1MB。这里按需加载，加载失败也不影响其它功能。
//
// 合规：不内置任何第三方模型；用户导入的模型只在其本机渲染，不上传、不打包。
import React, { useEffect, useRef } from 'react';
import type { CharacterExpression } from './PlaceholderCharacter';
import type { VRMPoseRig } from './vrmPose';
import {
  capturePoseRig, detectNaturalBase, writeBone, mapEyeToAngles,
  applyGazeHead, smooth, clamp01, VRM_GAZE_DISTANCE, VRM_GAZE_HEAD_RATIO,
} from './vrmPose';
// v3.0.36：状态 → clip 挑选规则（纯函数，GLB / VRM 共用）
import {
  ANIM_CROSSFADE_SEC, ANIM_ROLE_IDLE, animRoleOf, buildClipMap,
} from './animState';

interface Props {
  url: string;
  kind: 'vrm' | 'glb';
  expression: CharacterExpression;
  /** 0~1 口型开合（由舞台的语音分析驱动；桌面窗恒为 0） */
  mouth: number;
  blink: boolean;
  /** v3.0.8：光标视线（-1~1；0=正中），VRM 眼球 + 头部都消费 */
  eyeX?: number;
  eyeY?: number;
  /** v3.0.8：角色级待机动作幅度倍率 0~1，缺省 1 */
  motionAmplitude?: number;
  /** GLB 待机动画裁剪名：精确命中 clip.name 时优先播放，否则走内置正则/最长兜底 */
  idleClip?: string;
  /** v3.0.36：角色显式状态 → clip 名映射（状态名 → 名字/候选数组） */
  states?: Record<string, string | string[]>;
  /** v3.0.36：模型自带动画开关（'off' = 只用程序化待机；auto/on 跟随动画门禁） */
  modelMotion?: 'auto' | 'on' | 'off';
  /** v3.0.36：character 分组动画速度倍率（mixer.timeScale；缺省 1） */
  animSpeed?: number;
  /** v3.0.8：character 分组 && animCharacterIdle 的合取结果 */
  motionEnabled?: boolean;
  /** v3.0.8：character 分组 && animCharacterGaze 的合取结果 */
  gazeEnabled?: boolean;
  /** v3.0.8：拖拽中 / 菜单打开中，动作与凝视 0.2s 平滑让位 */
  gestureHold?: boolean;
  /**
   * 舞台缩放倍率（v3.0.3）。缺省 1 ⇒ 桌宠窗行为与改动前逐字等价。
   *
   * 用途：舞台里 3D 模型的盒子会随 zoom 变大，若渲染分辨率不变，放大后就是「一张 1× 截图放大」。
   * 因此这里同时做两件事：
   *   ① 画布本身随盒子变大（CSS 100% + ResizeObserver 自动跟随）；
   *   ② 渲染像素比再乘一个 zoom，让后备缓冲的像素数随放大同步增长 ⇒ 真正的高分辨率。
   */
  zoom?: number;
  /**
   * 纯渲染分辨率倍率（v3.0.6 引入，v3.0.12 桌面恒 1）：**只抬高 WebGL 后备缓冲，不改变模型几何尺寸**。
   * 桌宠窗传 1 —— 角色改为 1:1 布局盒、窗口物理放大，pr=dpr 即为屏幕 1:1；
   * 舞台不传（=1），沿用盒子放大方案。与 zoom 的区别：zoom 会同时缩放 modelGroup，
   * resolutionScale 只影响像素密度，不参与几何。
   */
  resolutionScale?: number;
  onError?: (message: string) => void;
}

/** 表情 → VRM 预设表情名（VRM0 的旧名一并尝试，取到哪个用哪个） */
const EXPRESSION_MAP: Record<CharacterExpression, string[]> = {
  neutral: [],
  happy: ['happy', 'joy', 'fun'],
  angry: ['angry', 'anger'],
  shy: ['relaxed', 'fun', 'shy'],
  surprised: ['surprised', 'surprise'],
  thinking: ['relaxed', 'think'],
  wave: ['happy', 'joy'],
  nod: [],
  shake: [],
  yawn: ['aa', 'jawOpen', 'yawn'],
  greet: ['happy', 'joy'],
  dragged: ['surprised', 'surprise'],
};

/**
 * 把期望的表情名映射到**模型里真实存在的名字**（v3.0.6）。
 *
 * 为什么必须做这一步：three-vrm v3 对 VRM0 模型会把 `presetName: unknown` 的自定义表情
 * 按原始大小写保留（实测早濑优香模型是 `Blink` / `Joy` / `Angry`，而不是规范 preset 的
 * `blink` / `happy`）。直接 `getExpression('blink')` 会返回 null ⇒ 自动眨眼永远不触发，
 * 这正是用户「导入后像贴图一样不动」的直接原因之一。
 *
 * 这里只做**大小写不敏感的名字匹配**（不猜语义），命中哪个用哪个；模型没定义就返回空数组，
 * 由调用方静默降级（呼吸/待机仍生效）。
 *
 * ⚠️ QA P0（v3.0.6）：three-vrm v3 的 `VRMExpression.name` **不是**表情名，
 * 而是 `VRMExpression_${expressionName}`（见 lib/three-vrm.module.js:76）；
 * 真实名字在 `.expressionName`。此前用裸对象 mock `{name:'Blink'}` 验证导致假阳性，
 * 用真实 manager 时 blink/happy/angry/口型全部解析为空 ⇒ 眨眼永不触发。
 * 这里优先读 `.expressionName`，`.name` 仅作兜底并剥掉 `VRMExpression_` 前缀。
 */
function resolveExpressionNames(mgr: any, candidates: string[]): string[] {
  if (!mgr || !Array.isArray(mgr.expressions)) return [];
  const available: string[] = mgr.expressions
    .map((e: any) => {
      const real = typeof e?.expressionName === 'string' ? e.expressionName : '';
      if (real) return real;
      const legacy = typeof e?.name === 'string' ? e.name : '';
      return legacy.startsWith('VRMExpression_') ? legacy.slice('VRMExpression_'.length) : legacy;
    })
    .filter(Boolean);
  const out: string[] = [];
  for (const c of candidates) {
    const hit = available.find((n) => n.toLowerCase() === c.toLowerCase());
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
}

/** 眨眼表情名解析：优先整体眨眼；VRM0 若只有左右眼分开的表情则两个一起驱动 */
function resolveBlinkNames(mgr: any): string[] {
  const whole = resolveExpressionNames(mgr, ['blink']);
  if (whole.length) return whole;
  const left = resolveExpressionNames(mgr, ['blink_l', 'eyeBlinkLeft', 'eye_blink_l']);
  const right = resolveExpressionNames(mgr, ['blink_r', 'eyeBlinkRight', 'eye_blink_r']);
  return [...left, ...right];
}

/**
 * VRM 自驱动生命感参数（v3.0.7 重做）。
 *
 * v3.0.6 的教训：呼吸 1.1° / 摆头 1.3° 在 228px 的角色上位移不到 1px，肉眼完全看不出来，
 * 用户只会看到眼睛在眨。v3.0.7 改为**真正可见**的待机动作：呼吸带胸腔起伏 + 头部转动/点头/侧倾
 * + 双臂自然摆动 + 身体重心微移，各部位周期互质避免"整齐划一像机器人"。
 * 所有角度都是**基于 rest 姿态的增量**，不累加、不漂移；拖动/菜单交互时由下层 gate 决定是否让位。
 */
/** 两次自动眨眼的间隔区间（毫秒）：2.2s ~ 5.2s，接近真人无意识眨眼频率 */
const VRM_BLINK_MIN_GAP_MS = 2200;
const VRM_BLINK_RANDOM_MS = 3000;
/** 一次眨眼的时长（毫秒）：闭合+张开共 130ms */
const VRM_BLINK_DURATION_MS = 130;
/** 呼吸周期（秒）：3.6s 一轮（比 v3.0.6 稍快，起伏更明显） */
const VRM_BREATH_PERIOD_SEC = 3.6;
/** 胸腔前倾幅度（弧度）：约 6.9°（QA 实测 4.6° 仅 1.6px 偏弱，上调到 3px 可见） */
const VRM_BREATH_ANGLE = 0.12;
/** 呼吸时胸腔的缩放起伏：峰值 +3%（配合旋转，肉眼可见"吸气挺胸"） */
const VRM_BREATH_SCALE = 0.03;
/** 头部左右转动：周期 6.4s、幅度约 16°（QA 实测 11° 仅 2.4px，上调到 >3px 可见） */
const VRM_HEAD_TURN_PERIOD_SEC = 6.4;
const VRM_HEAD_TURN_ANGLE = 0.28;
/** 头部上下点头：周期 5.3s、幅度约 8.6°（与转头周期错开，动作不机械） */
const VRM_HEAD_NOD_PERIOD_SEC = 5.3;
const VRM_HEAD_NOD_ANGLE = 0.15;
/** 头部侧倾：周期 9.7s、幅度约 3.5° */
const VRM_HEAD_TILT_PERIOD_SEC = 9.7;
const VRM_HEAD_TILT_ANGLE = 0.06;
/** 手臂自然摆动：周期 4.8s、幅度约 9°，左右反相（像轻轻晃动手臂） */
const VRM_ARM_SWAY_PERIOD_SEC = 4.8;
const VRM_ARM_SWAY_ANGLE = 0.16;
/** 手臂前后摆：周期 5.7s、幅度约 9.2°，左右反相 */
const VRM_ARM_SWING_PERIOD_SEC = 5.7;
const VRM_ARM_SWING_ANGLE = 0.16;
/** 身体重心左右微移：周期 8.3s、幅度约 3°（hips/spine 轻微摇摆） */
const VRM_BODY_SWAY_PERIOD_SEC = 8.3;
const VRM_BODY_SWAY_ANGLE = 0.052;
/**
 * 【已退役·仅留兼容导出】v3.0.6 的桌宠最低超采样倍率 1.5。
 * v3.0.12 起桌宠走 1:1 布局盒 + 物理窗口放大，恒传 resolutionScale={1}，本常量不再被渲染链使用；
 * 保留导出以免外部引用报错，勿在新代码里恢复 `max(MIN, scale)`（那会重新引入帧缓冲重分配抖动）。
 */
export const DESKTOP_RESOLUTION_SCALE_MIN = 1.5;
/**
 * pixelRatio 硬上限（v3.0.10 由 4 提到 12）：缩放上限放宽到 5× 后，
 * 桌宠 190×228 画布按 5× 显示时，缓冲必须达到 950×1140 才不糊。
 * 极端 dpr=2 + scale=5 需 pr≈12（190×12=2280px 缓冲，约 260 万像素，单窗可接受）。
 */
const MAX_PIXEL_RATIO = 12;
/** v3.0.8：自然站姿 0.4s 淡入，避免从 T-pose 瞬跳 */
const VRM_BASE_BLEND_SEC = 0.4;
/** v3.0.8：拖拽 / 菜单让位的平滑时常数（秒） */
const VRM_HOLD_SMOOTH_TAU = 0.2;

export const ThreeModelView: React.FC<Props> = ({
  url,
  kind,
  expression,
  mouth,
  blink,
  eyeX = 0,
  eyeY = 0,
  motionAmplitude = 1,
  idleClip,
  states,
  modelMotion = 'auto',
  animSpeed = 1,
  motionEnabled = true,
  gazeEnabled = true,
  gestureHold = false,
  zoom = 1,
  resolutionScale = 1,
  onError,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // 用 ref 把「当前状态」喂给动画循环，避免每次 props 变化重建 WebGL 场景
  const stateRef = useRef({ expression, mouth, blink });
  stateRef.current = { expression, mouth, blink };
  const errRef = useRef(onError);
  errRef.current = onError;
  // zoom 放进 ref：改缩放时**不重建** WebGL 场景，只更新渲染分辨率与模型缩放。
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // v3.0.6：纯分辨率倍率同样走 ref，避免改桌面缩放时重建 WebGL 场景。
  const resolutionScaleRef = useRef(resolutionScale);
  resolutionScaleRef.current = resolutionScale;
  // v3.0.8：视线 / 幅度 / 门禁 / 让位全部走 ref —— 改这些设置绝不重建 WebGL 场景。
  const eyeRef = useRef({ x: eyeX, y: eyeY });
  eyeRef.current = { x: eyeX, y: eyeY };
  const ampRef = useRef(motionAmplitude);
  ampRef.current = motionAmplitude;
  const gateRef = useRef({ motion: motionEnabled, gaze: gazeEnabled, hold: gestureHold, modelMotion });
  gateRef.current = { motion: motionEnabled, gaze: gazeEnabled, hold: gestureHold, modelMotion };
  // v3.0.36：状态映射与动画倍率同样走 ref —— 改它们不重建 WebGL 场景（deps 仍 [url, kind, idleClip]）
  const statesRef = useRef(states);
  statesRef.current = states;
  const animSpeedRef = useRef(animSpeed);
  animSpeedRef.current = animSpeed;
  /** 渲染器/模型组的跨渲染引用：供 zoom 变化时在不重建场景的前提下更新分辨率与缩放。 */
  const rendererRef = useRef<any>(null);
  const modelGroupRef = useRef<any>(null);
  const baseScaleRef = useRef(1);

  /**
   * 渲染像素比（v3.0.12 重写）：buffer 像素 = CSS 尺寸 × pixelRatio。
   *
   * - 桌宠：host CSS 布局盒已按 S 真实放大到 190S×228S（窗口也物理变大到 1100×1332），
   *   屏幕物理 = 190S×dpr；resolutionScale 恒 1 ⇒ pr=dpr，缓冲与屏幕 1:1。
   *   ⚠️ v3.0.11 及更早随 scale 提高 resolutionScale（max(1.5,S)）会在每档滚轮时触发
   *   setPixelRatio → WebGL 帧缓冲重分配，是「一跳一跳」闪动的首因，v3.0.12 已移除。
   * - 舞台：host CSS 盒子按 zoom 放大到 190×zoom；buffer=(190×zoom)×pr，pr=dpr 即 1:1。
   *   zoom 只管几何（modelGroup.scale），不再乘进 pr（v3.0.9 的 25 倍显存浪费已修）。
   *
   * 上限 MAX_PIXEL_RATIO=12 保留作极端 dpr 兜底（舞台/外部传值超限时截断）。
   */
  const applyPixelRatio = (r: any) => {
    if (!r) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // 不再对 rs 设 1.6 上限（v3.0.9「放到 2× 就糊」的根因）；桌面恒传 1 ⇒ pr=dpr 不再随 scale 变化。
    const rs = Math.max(1, resolutionScaleRef.current);
    const pr = Math.max(1, Math.min(MAX_PIXEL_RATIO, Math.round(dpr * rs * 100) / 100));
    if (typeof r.getPixelRatio === 'function' && r.getPixelRatio() === pr) return;
    r.setPixelRatio(pr);
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let renderer: any = null;
    let scene: any = null;
    let camera: any = null;
    let root: any = null;
    let mixer: any = null;
    /** v3.0.36：多 clip 状态机控制器（单 clip / 无 clip 时为 null，行为与旧版一致） */
    let clipCtl: {
      plan: { idle: number | null; map: Record<string, number> };
      update(role: string): void;
      dispose(): void;
    } | null = null;
    /** v3.0.36：VRM 自带 clip 在播（→ 跳过程序化骨骼待机块，保留 lookAt/眨眼/表情/口型） */
    let vrmClipActive = false;
    let vrm: any = null;
    let ro: ResizeObserver | null = null;
    /** v3.0.8：三层姿态运行时（自然站姿探测结果 + 凝视平滑量） */
    let rig: VRMPoseRig | null = null;
    /** v3.0.8：挂在 scene 下的视线目标，vrm.lookAt.target 每帧读它的世界坐标 */
    let gazeMarker: any = null;
    let headPos: any = null;
    let lastGazeOn = true;
    /** v3.0.8：拖拽/菜单让位的当前混合系数（1=全量动作，0=完全让位） */
    let holdBlend = 1;
    const exprCur: Record<string, number> = {};
    /** v3.0.6：VRM 生命感驱动用的骨骼引用（normalized bone，vrm.update 会同步到原始骨骼） */
    /** v3.0.7：待机动画骨骼 + 各自的 rest 姿态（每帧基于 rest 计算增量，绝不累加） */
    let breathBone: any = null;
    let breathBoneKey = 'chest';
    let headBone: any = null;
    let armL: any = null;
    let armR: any = null;
    let hipsBone: any = null;
    let spineBone: any = null;
    const restPose: Record<string, { x: number; y: number; z: number; sx: number; sy: number; sz: number }> = {};
    /** v3.0.6：模型里真实存在的表情名（VRM0 自定义名大小写不定，需运行时解析一次） */
    let blinkNames: string[] = [];
    let expressionNames: Record<string, string[]> = {};

    const fail = (msg: string) => {
      if (!disposed) errRef.current?.(msg);
    };

    const cleanup = () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      try {
        ro?.disconnect();
      } catch {
        /* 忽略 */
      }
      try {
        mixer?.stopAllAction?.();
      } catch {
        /* 忽略 */
      }
      try {
        clipCtl?.dispose();
      } catch {
        /* 忽略 */
      }
      clipCtl = null;
      vrmClipActive = false;
      try {
        root?.traverse?.((o: any) => {
          o.geometry?.dispose?.();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((mm: any) => mm?.dispose?.());
          else m?.dispose?.();
        });
      } catch {
        /* 忽略 */
      }
      try {
        renderer?.dispose?.();
        if (renderer?.domElement?.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      } catch {
        /* 忽略 */
      }
      renderer = null;
      rendererRef.current = null;
      modelGroupRef.current = null;
      scene = null;
      camera = null;
      root = null;
      vrm = null;
      mixer = null;
      breathBone = null;
      headBone = null;
      armL = null;
      armR = null;
      hipsBone = null;
      spineBone = null;
      blinkNames = [];
      expressionNames = {};
      if (gazeMarker?.parent) gazeMarker.parent.remove(gazeMarker);
      gazeMarker = null;
      headPos = null;
      rig = null;
    };

    /** 把模型归一化到相机前：包围盒居中，最高边缩放到 2 个单位高 */
    function mount(THREE: any, obj: any) {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      obj.position.x -= center.x;
      obj.position.y -= center.y;
      obj.position.z -= center.z;
      const group = new THREE.Group();
      group.add(obj);
      const h = Math.max(size.y, 0.001);
      // 基准缩放记下来：舞台放大时按 zoom 乘上去（模型本身变大，而不是拉伸画面）。
      baseScaleRef.current = 2 / h;
      group.scale.setScalar(baseScaleRef.current * Math.max(0.6, zoomRef.current));
      modelGroupRef.current = group;
      scene.add(group);
    }

    /**
     * v3.0.36：多动画状态机（GLB / VRM / Collada / FBX 共用）。
     *
     * - 状态源：外部 `expression`（12 态）→ `animRoleOf` 映射到内部角色名；
     * - 映射：`buildClipMap(clips, { idleClip, states })`（显式 states > 语义名正则 > 仅 idle 兜底最长）；
     * - 切换：旧 action `crossFadeFrom` 新 action（ANIM_CROSSFADE_SEC）；idle 循环，其余 LoopOnce +
     *   clampWhenFinished，播完（'finished'）自动淡回 idle；无匹配状态保持 idle 不报错；
     * - 只有 1 个 clip / 无 clip：调用方保持既有逻辑（不建状态机），行为零变化。
     */
    function setupClipMachine(THREE: any, clips: any[], targetRoot: any): boolean {
      if (!clips || !clips.length) return false;
      if (clips.length === 1) {
        mixer = new THREE.AnimationMixer(targetRoot);
        mixer.clipAction(clips[0]).play();
        return true;
      }
      const plan = buildClipMap(clips, { idleClip, states: statesRef.current });
      const mixerInst = new THREE.AnimationMixer(targetRoot);
      mixer = mixerInst;
      const actions = new Map<number, any>();
      let current: any = null;
      let currentRole = ANIM_ROLE_IDLE;
      /** 最近一次「请求的状态」：一次性动作播完自动回 idle 后，同一状态不得被重新点亮 */
      let requestedRole = ANIM_ROLE_IDLE;
      const getAction = (idx: number) => {
        let act = actions.get(idx);
        if (!act) {
          act = mixerInst.clipAction(clips[idx]);
          actions.set(idx, act);
        }
        return act;
      };
      const fadeTo = (idx: number | null, role: string, fade = true) => {
        if (idx == null || idx < 0 || idx >= clips.length) return;
        const next = getAction(idx);
        if (next === current) {
          currentRole = role;
          return;
        }
        next.reset();
        if (plan.idle != null && idx !== plan.idle) {
          next.setLoop(THREE.LoopOnce, 1);
          next.clampWhenFinished = true;
        } else {
          next.setLoop(THREE.LoopRepeat, Infinity);
        }
        next.enabled = true;
        next.setEffectiveTimeScale(1);
        next.setEffectiveWeight(1);
        next.play();
        if (fade && current) {
          try {
            next.crossFadeFrom(current, ANIM_CROSSFADE_SEC, false);
          } catch {
            /* 忽略：极端时序下交叉淡入失败仍可硬切 */
          }
        }
        current = next;
        currentRole = role;
      };
      const onFinished = (e: any) => {
        if (!e || !e.action) return;
        // 一次性动作播完 → 淡回 idle（idle 自身循环，不触发）
        if (plan.idle != null && e.action !== actions.get(plan.idle)) {
          fadeTo(plan.idle, ANIM_ROLE_IDLE);
        }
      };
      mixerInst.addEventListener('finished', onFinished);
      if (plan.idle != null) fadeTo(plan.idle, ANIM_ROLE_IDLE, false);
      clipCtl = {
        plan,
        update(role: string) {
          if (role === requestedRole) return;
          requestedRole = role;
          let idx: number | null = role === ANIM_ROLE_IDLE ? plan.idle : (plan.map[role] ?? null);
          let nextRole = role;
          if (idx == null) {
            // 无匹配 clip：保持/回到 idle，不报错
            if (currentRole === ANIM_ROLE_IDLE) return;
            idx = plan.idle;
            nextRole = ANIM_ROLE_IDLE;
          }
          fadeTo(idx, nextRole);
        },
        dispose() {
          try {
            mixerInst.removeEventListener('finished', onFinished);
          } catch {
            /* 忽略 */
          }
        },
      };
      return true;
    }

    function startLoop() {
      let last = performance.now();
      // v3.0.6：自驱动眨眼调度（与外部的 blink prop 取并集，互不覆盖）
      let nextBlinkAt = last + VRM_BLINK_MIN_GAP_MS + Math.random() * VRM_BLINK_RANDOM_MS;
      let blinkStartedAt = -1;
      /** v3.0.8：上一帧的门禁态，用于捕捉「开→关」瞬间把未完成的 base 淡入补齐 */
      let lastGroupOn = true;
      const tick = (now: number) => {
        if (disposed) return;
        raf = requestAnimationFrame(tick);
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        try {
          const st = stateRef.current;
          const g = gateRef.current;
          // v3.0.36：模型自带动画（GLB/VRM clip）门控 + 状态机切换。
          // timeScale = 门禁开 ? animSpeed : 0 → 关闭时冻结在最后一帧（不是继续播）。
          if (mixer) {
            const clipAllowed = g.motion && g.modelMotion !== 'off';
            mixer.timeScale = clipAllowed ? Math.max(0, Number(animSpeedRef.current) || 0) : 0;
            clipCtl?.update(animRoleOf(st.expression));
          }
          mixer?.update(dt);
          // 三档门禁的运行时兜底：CSS 的 applyAnimControl 管不到 WebGL 里的骨骼。
          const groupOn = !!(g.motion || g.gaze);
          // 拖拽 / 菜单：0.2s 平滑让位，避免动作瞬停瞬起。
          holdBlend = smooth(holdBlend, g.hold ? 0 : 1, dt, VRM_HOLD_SMOOTH_TAU);
          // 幅度只缩放程序化待机 delta；lookAt 眼球 / 眨眼 / 口型 / 表情都不受影响。
          const k = g.motion && groupOn ? clamp01(ampRef.current) * holdBlend : 0;
          const { yawRad, pitchRad } = mapEyeToAngles(eyeRef.current.x, eyeRef.current.y);
          const poseRig = rig;

          // ===== v3.0.7 待机动画 + v3.0.8 自然站姿 / 凝视（明显可见且不漂移）=====
          // 所有骨骼都基于**初始化时记录的 rest 姿态**做正弦增量，绝不累加、不漂移；
          // 必须在 vrm.update(dt) 之前写，update 才会把 normalized bone 同步到原始骨骼。
          const tSec = now / 1000;
          const wave = (period: number, phase = 0) => Math.sin(tSec * ((2 * Math.PI) / period) + phase);
          const applyBone = (bone: any, key: string, rx: number, ry: number, rz: number) => {
            if (!bone) return;
            const r = restPose[key];
            if (!r) return;
            const b = poseRig?.basePose[key];
            const bl = poseRig?.baseBlend ?? 0;
            // rest + base*blend + delta（K17 的 rest 字面量保留；base 由 vrmPose 探测得出）
            bone.rotation.x = r.x + rx + (b?.x ?? 0) * bl;
            bone.rotation.y = r.y + ry + (b?.y ?? 0) * bl;
            bone.rotation.z = r.z + rz + (b?.z ?? 0) * bl;
          };

          // 门禁从开→关：0.4s 自然站姿淡入可能还没走完，此时一次性补到 1 并落一次完整 base 姿态，
          // 避免手臂永久停在中间角度（关闭动画的结果必须是确定的自然站姿）。之后关闭态的帧零骨骼写入。
          if (!groupOn && lastGroupOn && poseRig) {
            poseRig.baseBlend = 1;
            for (const key of Object.keys(poseRig.bones)) writeBone(poseRig, key);
          }
          lastGroupOn = groupOn;

          // 门禁全关时：本帧不再写任何骨骼（加载 / 门禁关闭瞬间已落一次自然站姿），只保留表情/口型链路。
          if (groupOn) {
            // v3.0.36：VRM 自带 clip 在播时跳过整个程序化待机块（骨骼由 AnimationMixer 驱动，
            // basePose 混合也一并冻结在 clip 起始帧），但 lookAt 视线 / 自动眨眼 / 表情口型
            // （下方 ⑤⑥ 与 expressionManager）照常执行。
            if (!vrmClipActive) {
            if (poseRig) poseRig.baseBlend = Math.min(1, poseRig.baseBlend + dt / VRM_BASE_BLEND_SEC);

            // ① 身体重心：hips/spine 轻微左右摇摆 + 前后微倾（周期互质，避免整齐划一）
            const bodySway = wave(VRM_BODY_SWAY_PERIOD_SEC) * k;
            applyBone(hipsBone, 'hips', 0, 0, bodySway * VRM_BODY_SWAY_ANGLE);
            applyBone(spineBone, 'spine', wave(VRM_BREATH_PERIOD_SEC, 0.6) * 0.03 * k, 0, -bodySway * VRM_BODY_SWAY_ANGLE * 0.6);

            // ② 呼吸：胸腔前倾-回正 + 轻微缩放起伏（吸气挺胸，肉眼可见）
            if (breathBone) {
              const r0 = restPose[breathBoneKey] || restPose.chest || { x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1 };
              const b = poseRig?.basePose[breathBoneKey];
              const bl = poseRig?.baseBlend ?? 0;
              // r = rest + base*blend 的本帧快照（只读，不跨帧累加；K15/K17 字面量保留）
              const r = {
                x: r0.x + (b?.x ?? 0) * bl,
                y: r0.y + (b?.y ?? 0) * bl,
                z: r0.z + (b?.z ?? 0) * bl,
                sx: r0.sx, sy: r0.sy, sz: r0.sz,
              };
              const breath = ((wave(VRM_BREATH_PERIOD_SEC) + 1) / 2) * k; // 0..k
              breathBone.rotation.x = r.x - breath * VRM_BREATH_ANGLE;
              breathBone.rotation.y = r.y;
              breathBone.rotation.z = r.z;
              const s = 1 + breath * VRM_BREATH_SCALE;
              breathBone.scale.set(r.sx * s, r.sy * s, r.sz * s);
            }

            // ③ 头部：左右转动 + 点头 + 侧倾 + 凝视分量。
            //    凝视不受幅度 k 影响（拍板：幅度=0 身体静止但眼神仍跟随）。
            const headFollow = g.gaze ? VRM_GAZE_HEAD_RATIO * holdBlend : 0;
            if (poseRig) applyGazeHead(poseRig, yawRad, pitchRad, headFollow, dt);
            const gz = poseRig?.gaze || { yaw: 0, pitch: 0 };
            applyBone(
              headBone,
              'head',
              wave(VRM_HEAD_NOD_PERIOD_SEC) * VRM_HEAD_NOD_ANGLE * k + gz.pitch,
              wave(VRM_HEAD_TURN_PERIOD_SEC) * VRM_HEAD_TURN_ANGLE * k + gz.yaw,
              wave(VRM_HEAD_TILT_PERIOD_SEC) * VRM_HEAD_TILT_ANGLE * k
            );

            // ④ 双臂：左右反相自然摆动（k 先乘到波上，保留 K17 断言依赖的调用字面量）
            const armWave = wave(VRM_ARM_SWAY_PERIOD_SEC) * k;
            const armSwing = wave(VRM_ARM_SWING_PERIOD_SEC, 1.1) * k;
            applyBone(armL, 'leftUpperArm', armSwing * VRM_ARM_SWING_ANGLE, 0, armWave * VRM_ARM_SWAY_ANGLE);
            applyBone(armR, 'rightUpperArm', -armSwing * VRM_ARM_SWING_ANGLE, 0, -armWave * VRM_ARM_SWAY_ANGLE);
            // 前臂：反相轻摆，basePose 里的肘微屈由 writeBone 一并合成。
            if (poseRig) {
              writeBone(poseRig, 'leftLowerArm', armSwing * 0.35, 0, -armWave * 0.15);
              writeBone(poseRig, 'rightLowerArm', -armSwing * 0.35, 0, armWave * 0.15);
            }
            }
          }

          // ⑤ 视线目标：head 世界坐标 + tan(yaw/pitch)*D；three-vrm 在 update 内自动跟随。
          //    关闭 gaze 子开关时停掉 autoUpdate 并 reset，避免眼球停在最后一个角度。
          const wantGaze = groupOn && !!g.gaze;
          if (vrm?.lookAt) {
            vrm.lookAt.autoUpdate = groupOn && !!g.gaze;
            if (!wantGaze && lastGazeOn) {
              try {
                vrm.lookAt.reset?.();
              } catch {
                /* 模型没有 lookAt 预设时静默降级 */
              }
            }
            lastGazeOn = wantGaze;
          }
          if (wantGaze && gazeMarker && poseRig?.bones.head) {
            const head = poseRig.bones.head;
            if (!headPos) headPos = head.position.clone();
            head.updateWorldMatrix(true, false);
            head.getWorldPosition(headPos);
            gazeMarker.position.set(
              headPos.x + Math.tan(yawRad) * VRM_GAZE_DISTANCE,
              headPos.y + Math.tan(pitchRad) * VRM_GAZE_DISTANCE,
              headPos.z + VRM_GAZE_DISTANCE
            );
          }

          // ⑥ 自动眨眼：随机间隔触发一次「闭合→张开」的正弦脉冲；
          //    仅在模型确实有 blink preset 时才驱动（否则 setValue 会被 catch 吞掉白费 CPU）。
          let autoBlink = 0;
          if (blinkNames.length && groupOn) {
            if (now >= nextBlinkAt) {
              blinkStartedAt = now;
              nextBlinkAt = now + VRM_BLINK_MIN_GAP_MS + Math.random() * VRM_BLINK_RANDOM_MS;
            }
            if (blinkStartedAt >= 0) {
              const p = (now - blinkStartedAt) / VRM_BLINK_DURATION_MS;
              if (p >= 1) blinkStartedAt = -1;
              else autoBlink = Math.sin(Math.PI * p);
            }
          }

          // 表情 / 眨眼 / 口型：向目标值平滑逼近，避免弹跳
          const mgr = vrm?.expressionManager;
          if (mgr) {
            const targets: Record<string, number> = {};
            (expressionNames[st.expression] || []).forEach((n) => (targets[n] = 1));
            // 外部 blink 与自动眨眼取并集：主动眨一下不会压制自然的下一次眨眼
            const blinkValue = Math.max(st.blink ? 1 : 0, autoBlink);
            blinkNames.forEach((n) => (targets[n] = blinkValue));
            if (st.mouth > 0.02) {
              const mouthNames = resolveExpressionNames(mgr, ['aa', 'a', 'jawOpen']);
              mouthNames.forEach((n) => (targets[n] = Math.min(1, st.mouth)));
            }
            Object.keys(targets).forEach((n) => {
              const next = (exprCur[n] || 0) + (targets[n] - (exprCur[n] || 0)) * 0.28;
              exprCur[n] = next;
              try {
                mgr.setValue(n, next);
              } catch {
                /* 该模型没有这个表情，忽略 */
              }
            });
            Object.keys(exprCur).forEach((n) => {
              if (targets[n] !== undefined) return;
              const next = exprCur[n] * 0.75;
              exprCur[n] = next;
              try {
                mgr.setValue(n, next);
              } catch {
                /* 忽略 */
              }
            });
          }
          vrm?.update?.(dt);
          if (renderer && scene && camera) renderer.render(scene, camera);
        } catch {
          /* 单帧异常不中断循环 */
        }
      };
      raf = requestAnimationFrame(tick);
    }

    void (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      if (disposed) return;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      rendererRef.current = renderer;
      applyPixelRatio(renderer);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
      camera.position.set(0, 0.12, 4.3);
      camera.lookAt(0, 0.02, 0);
      scene.add(new THREE.AmbientLight(0xffffff, 1.7));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
      keyLight.position.set(1.2, 2, 2.6);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0x9fb6ff, 0.5);
      rimLight.position.set(-1.6, 1.2, -1.4);
      scene.add(rimLight);
      // v3.0.8：视线目标挂在 scene 下 ⇒ 它的 local position 就是世界坐标，
      // three-vrm 的 lookAt.update() 直接读 target.getWorldPosition()，无需额外换算。
      gazeMarker = new THREE.Object3D();
      gazeMarker.name = 'NianyuGazeTarget';
      gazeMarker.position.set(0, 0, VRM_GAZE_DISTANCE);
      scene.add(gazeMarker);

      /**
       * v3.0.13：滚动调尺寸时，1:1 布局盒每档都会改 host 尺寸 ⇒ ResizeObserver 每档触发。
       * 旧实现每次都调 renderer.setSize（Canvas 后备缓冲被重置 = 至少一帧全透明），
       * 而真正的场景绘制要等到下一帧 rAF ⇒ 滚轮过程中肉眼可见「闪一下」。
       * 现在：① 尺寸未变直接早退；② 尺寸真变时在同一任务内立即补一次同步渲染，
       * 让合成器永远看不到被清空的后备缓冲（零空帧），不必降低最终渲染分辨率。
       */
      let lastW = 0;
      let lastH = 0;
      const resize = () => {
        if (!renderer || !camera) return;
        const w = host.clientWidth || 1;
        const h = host.clientHeight || 1;
        if (w === lastW && h === lastH) return;
        lastW = w;
        lastH = h;
        // 画布尺寸随盒子变化（CSS 100%），像素比随 zoom 提升 ⇒ 后备缓冲像素数同步增长
        applyPixelRatio(renderer);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        // 同帧补绘：setSize 会清空 WebGL 后备缓冲，若等下一帧 rAF 才画，
        // 中间可能合成出一帧透明画布（= 用户看到的闪动）。
        if (scene) renderer.render(scene, camera);
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      const loader = new GLTFLoader();
      if (kind === 'vrm') {
        try {
          const vrmMod: any = await import('@pixiv/three-vrm');
          if (disposed) return;
          loader.register((parser: any) => new vrmMod.VRMLoaderPlugin(parser));
          loader.load(
            url,
            (gltf: any) => {
              if (disposed) return;
              root = gltf.scene;
              vrm = gltf.userData.vrm;
              if (vrm) {
                // VRM0 的模型朝 -Z，转 180° 才面向镜头
                try {
                  if (vrm.meta?.metaVersion === '0') vrmMod.VRMUtils.rotateVRM0(vrm);
                } catch {
                  /* meta 缺失时忽略 */
                }
                try {
                  vrmMod.VRMUtils.removeUnnecessaryVertices?.(root);
                  vrmMod.VRMUtils.combineSkeletons?.(root);
                } catch {
                  /* 忽略 */
                }
                // v3.0.7：抓取待机动画要用的一组 normalized 骨骼，并记录各自 rest 姿态。
                // 用 normalized 而非 raw：three-vrm 在 update() 里会把 normalized 姿态同步到原始骨骼，
                // 且不同 VRM 的骨骼层级差异被规范化，同一套角度对所有模型语义一致。
                // 缺某根骨骼就跳过对应动作（其余照常生效），不因单个模型骨骼缺失整体降级。
                try {
                  const hm = vrm?.humanoid;
                  const get = (name: string) => hm?.getNormalizedBoneNode?.(name) || null;
                  // 呼吸骨骼按优先级挑一个，并记录实际用的 key（tick 里按这个 key 取 rest）
                  const chest = get('chest');
                  const upperChest = get('upperChest');
                  const spine = get('spine');
                  breathBone = chest || upperChest || spine;
                  breathBoneKey = chest ? 'chest' : upperChest ? 'upperChest' : 'spine';
                  headBone = get('head');
                  armL = get('leftUpperArm');
                  armR = get('rightUpperArm');
                  hipsBone = get('hips');
                  spineBone = spine;
                  // v3.0.8：前臂过去完全没抓，肘部微屈无从谈起；现在一并纳入三层姿态。
                  const lowerArmL = get('leftLowerArm');
                  const lowerArmR = get('rightLowerArm');
                  const bones: Record<string, any> = {
                    chest, upperChest, spine, head: headBone, hips: hipsBone,
                    leftUpperArm: armL, rightUpperArm: armR,
                    leftLowerArm: lowerArmL, rightLowerArm: lowerArmR,
                  };
                  for (const [key, bone] of Object.entries(bones)) {
                    if (!bone) continue;
                    restPose[key] = {
                      x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z,
                      sx: bone.scale.x, sy: bone.scale.y, sz: bone.scale.z,
                    };
                  }
                  // 三层姿态：restPose 已冻结（上面逐字记录），basePose 由世界坐标探测一次性算出。
                  // v3.0.10：把 faceFront.z 传入，决定 head 俯仰符号（VRM0 +1 / VRM1 -1）
                  rig = capturePoseRig(hm, bones, restPose, vrm?.lookAt?.faceFront?.z);
                  detectNaturalBase(vrm, rig);
                  headPos = headBone ? headBone.position.clone() : null;
                  // three-vrm 3.4.0 的 lookAt 签名是 lookAt(position: Vector3)；连续跟随必须走
                  // target:Object3D + autoUpdate(默认 true)。VRMLookAtBoneApplier 只驱动眼球不驱动头，
                  // 头部跟随由 tick 内单独写 head bone 实现。
                  if (vrm?.lookAt && gazeMarker) {
                    vrm.lookAt.target = gazeMarker;
                    lastGazeOn = true;
                  }
                  // 若加载瞬间动画门禁就是关的：直接落一次自然站姿，避免 T-pose 永久残留
                  // （关闭档下 tick 不再写骨骼，所以这一步是必需的）。
                  const loadGate = gateRef.current;
                  if (!(loadGate.motion || loadGate.gaze)) {
                    rig.baseBlend = 1;
                    for (const key of Object.keys(bones)) writeBone(rig, key);
                  }
                } catch {
                  rig = null;
                  breathBone = null;
                  headBone = null;
                  armL = null;
                  armR = null;
                  hipsBone = null;
                  spineBone = null;
                }
                // v3.0.6：解析模型里真实存在的表情名（VRM0 自定义名如 Blink/Joy 与规范名不同）
                try {
                  const mgr = vrm?.expressionManager;
                  blinkNames = resolveBlinkNames(mgr);
                  expressionNames = {};
                  Object.keys(EXPRESSION_MAP).forEach((key) => {
                    expressionNames[key] = resolveExpressionNames(mgr, EXPRESSION_MAP[key as CharacterExpression]);
                  });
                } catch {
                  blinkNames = [];
                  expressionNames = {};
                }
              }
              mount(THREE, root);
              // v3.0.36：VRM 自带 clip（有动画 + 门禁允许 + 未禁用模型动作）→ 建 mixer 播放；
              // 播放期间 tick 跳过程序化骨骼待机块（vrmClipActive），lookAt/眨眼/表情/口型保留。
              if (gltf.animations?.length && motionEnabled !== false && modelMotion !== 'off') {
                const vrmClips: any[] = gltf.animations;
                if (vrmClips.length === 1) {
                  mixer = new THREE.AnimationMixer(root);
                  mixer.clipAction(vrmClips[0]).play();
                } else {
                  setupClipMachine(THREE, vrmClips, root);
                }
                vrmClipActive = true;
              }
              startLoop();
            },
            undefined,
            (err: any) => fail(String(err?.message || err || 'load failed'))
          );
        } catch (e: any) {
          fail(String(e?.message || e));
        }
        return;
      }

      // v3.0.36：非 glTF 的 3D 格式（FBX / OBJ / DAE / USDZ）按扩展名动态 import 对应 loader。
      // 每个 loader 各自动态 import（拆 chunk，不进首屏）；解析失败回调 onError，不白屏。
      // 复用同一套 mount / startLoop；这些格式一般无动画，obj/usdz 无 animations 则不建 mixer。
      const urlPath = url.split('?')[0].toLowerCase();
      const urlExt = urlPath.slice(urlPath.lastIndexOf('.') + 1);
      if (urlExt === 'fbx' || urlExt === 'obj' || urlExt === 'dae' || urlExt === 'usdz') {
        const onExtraParsed = (res: any) => {
          if (disposed) return;
          const obj = res?.scene || res?.scenes?.[0] || res;
          if (!obj) {
            fail('empty scene');
            return;
          }
          root = obj;
          mount(THREE, root);
          const extraClips: any[] = Array.isArray(res?.animations) ? res.animations : [];
          if (extraClips.length) {
            if (extraClips.length === 1) {
              mixer = new THREE.AnimationMixer(root);
              mixer.clipAction(extraClips[0]).play();
            } else {
              setupClipMachine(THREE, extraClips, root);
            }
          }
          startLoop();
        };
        const onExtraError = (err: any) => fail(String(err?.message || err || 'load failed'));
        try {
          if (urlExt === 'fbx') {
            const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
            if (disposed) return;
            new FBXLoader().load(url, (obj: any) => onExtraParsed(obj), undefined, onExtraError);
          } else if (urlExt === 'obj') {
            const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
            if (disposed) return;
            new OBJLoader().load(url, (obj: any) => onExtraParsed(obj), undefined, onExtraError);
          } else if (urlExt === 'dae') {
            const { ColladaLoader } = await import('three/examples/jsm/loaders/ColladaLoader.js');
            if (disposed) return;
            new ColladaLoader().load(url, (res: any) => onExtraParsed(res), undefined, onExtraError);
          } else {
            const { USDZLoader } = await import('three/examples/jsm/loaders/USDZLoader.js');
            if (disposed) return;
            new USDZLoader().load(url, (res: any) => onExtraParsed(res), undefined, onExtraError);
          }
        } catch (e: any) {
          fail(String(e?.message || e));
        }
        return;
      }

      loader.load(
        url,
        (gltf: any) => {
          if (disposed) return;
          root = gltf.scene || gltf.scenes?.[0];
          if (!root) {
            fail('empty scene');
            return;
          }
          mount(THREE, root);
          if (gltf.animations?.length) {
            // v3.0.6：市面 GLB 常带多段动画（idle / talk / walk…），旧实现只播 [0]，
            // 若第一段是 T-pose 或极短动作，用户就会觉得「导入后不会动」。
            // 这里按常见命名挑一个最适合桌宠待机的 clip：idle/loop/breath/stand 优先，
            // 其次取**时长最长**的一段（通常就是待机循环），避免选到瞬时动作。
            const clips: any[] = gltf.animations;
            // 用单词边界避免 "standard" 误命中 "stand"；兼容日文模型常见命名。
            const prefers = /(?:^|[_/\s-])(idle|loop|breath|stand|taiki|待機|アイドル)(?:[_/\s-]|$)/i;
            // v3.0.33：角色显式指定的 idleClip 精确命中时优先，命中失败静默沿用既有兜底。
            const explicit = idleClip ? clips.find((c: any) => c?.name === idleClip) : null;
            const named = clips.find((c: any) => prefers.test(c?.name || ''));
            const longest = clips.reduce((a: any, b: any) => ((b?.duration || 0) > (a?.duration || 0) ? b : a), clips[0]);
            const chosen = explicit || named || longest;
            if (clips.length === 1) {
              // 单 clip：与旧实现逐字等价（直接循环播，不建状态机）
              mixer = new THREE.AnimationMixer(root);
              mixer.clipAction(chosen).play();
            } else {
              // v3.0.36：多 clip → 状态机 + 交叉淡入（idle 优先级与上面 chosen 同源）
              setupClipMachine(THREE, clips, root);
            }
          }
          startLoop();
        },
        undefined,
        (err: any) => fail(String(err?.message || err || 'load failed'))
      );
    })().catch((e) => fail(String(e?.message || e)));

    return cleanup;
    // onError 每次渲染都是新函数，不放进依赖，避免重建 WebGL 场景
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, kind, idleClip]);

  /**
   * v3.0.3/v3.0.6：舞台缩放或桌宠分辨率倍率变化时**不重建** WebGL 场景，只做两件事：
   *   ① 提升渲染分辨率（pixelRatio × zoom × resolutionScale）—— 否则放大后就是「1× 渲染结果被放大」；
   *   ② 按 zoom 缩放模型组 —— 放大的模型本身，而不是拉伸画面（resolutionScale 不参与，纯像素密度）。
   * 舞台不传 resolutionScale（=1），本 effect 对它仍等价于 v3.0.3 行为。
   */
  useEffect(() => {
    const r = rendererRef.current;
    const g = modelGroupRef.current;
    if (!r && !g) return;
    applyPixelRatio(r);
    if (g) g.scale.setScalar(baseScaleRef.current * Math.max(0.6, zoom));
  }, [zoom, resolutionScale]);

  return <div className="dc-model3d" ref={hostRef} />;
};

export default ThreeModelView;
