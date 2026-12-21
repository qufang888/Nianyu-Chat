/**
 * NHPP 纯算法核心（无 electron / 无 fs / 无全局状态）。
 * ============================================================================
 * v3.0.31：把 electron/proactive.ts 内的 thinning 采样原语提炼为纯函数，
 * 供「聊天主动消息 NHPP」「日记留言 NHPP」与新增的「多行为主动调度」共用同一套
 * Lewis-Shedler thinning 算法——这是**复用同一引擎核心**，不是新建第二套 NHPP。
 *
 * 行为兼容：proactive.ts 的 sampleCandidate 改为调用本模块的 thinningSample，
 * 传入完全相同的参数与默认 RNG（Math.random），调用序列与旧实现逐字一致，
 * 因此聊天/日记 NHPP 的采样分布与行为**逐位不变**。
 *
 * 本文件不依赖任何运行时环境，QA 可 transpileModule + new Function 直接真跑。
 */

/** 泊松采样：Knuth 小 λ 精确法 + 大 λ 正态近似（与 proactive.ts 原实现一致）。 */
export function poissonSample(lambda: number, rng: () => number = Math.random): number {
  if (lambda <= 0) return 0;
  if (lambda > 30) return Math.round(lambda + Math.sqrt(lambda) * gauss(rng));
  let k = 0;
  let p = 1;
  const L = Math.exp(-lambda);
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

/** 标准正态（Box-Muller），与 proactive.ts 原实现一致。 */
export function gauss(rng: () => number = Math.random): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface ThinningSampleOptions {
  /** 当前时间戳（ms）。 */
  now: number;
  /** 前向采样窗口（ms）。 */
  windowMs: number;
  /** 窗口内强度上界（条/小时），由调用方按自身强度函数计算。 */
  lambdaMax: number;
  /** 任意时刻强度（条/小时），入参为时间戳 ms。 */
  intensityAt: (timestampMs: number) => number;
  /** 可注入随机源（QA 确定性断言）。默认 Math.random。 */
  rng?: () => number;
}

/**
 * Lewis-Shedler thinning：从 λ(t) 采样窗口内下一个候选时刻。
 * 窗口内无接受点 → 返回窗口末端（由调用方决定顺延/重算）。
 */
export function thinningSample(opts: ThinningSampleOptions): number | null {
  const { now, windowMs, intensityAt } = opts;
  const rng = opts.rng || Math.random;
  const end = now + windowMs;
  const hourMs = 3600_000;
  const lambdaMax = opts.lambdaMax;
  const expected = (lambdaMax * windowMs) / hourMs;
  const nCand = poissonSample(Math.max(0.05, expected), rng);
  const accepted: number[] = [];
  for (let i = 0; i < nCand; i++) {
    const t = now + rng() * windowMs;
    if (rng() < intensityAt(t) / Math.max(1e-9, lambdaMax)) accepted.push(t);
  }
  if (accepted.length === 0) return end;
  accepted.sort((a, b) => a - b);
  return accepted[0] < end ? accepted[0] : end;
}

/**
 * 时段强度曲线：白天/夜间基线 + 若干高峰小时的倍数。
 * 复用 proactive.baselineAt 的"小时带小数"口径。
 */
export function curveAt(
  t: Date,
  baselineDay: number,
  baselineNight: number,
  peakHours: readonly number[] = [],
  peakMultiplier = 1,
  dayStart = 8,
  dayEnd = 24
): number {
  const h = t.getHours() + t.getMinutes() / 60;
  let base = h >= dayStart && h < dayEnd ? baselineDay : baselineNight;
  if (peakMultiplier > 1 && peakHours.some((p) => h >= p && h < p + 1)) base *= peakMultiplier;
  return base;
}

/** 数值钳制。 */
export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

/** 本地时区的 YYYY-MM-DD。 */
export function localDate(t: Date): string {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
