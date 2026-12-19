/**
 * v3.0.27 生视频进度卡纯状态机（无 React / 无 electron 依赖）。
 *
 * dismissed 是终止态：卡片一旦关闭，同 key 的后续 progress / done 一律返回原数组引用，
 * 既不会重建任务，也不会产生任何 state 更新 / 重渲染。主窗 VideoBubble 与 QA 闸门共用此真源。
 */

/** 视频任务的全局唯一键三元组。 */
export interface VideoTaskKey {
  chatType: string;
  chatId: string;
  prompt: string;
}

/** 进度广播载荷。 */
export interface VideoProgressPayload extends VideoTaskKey {
  percent: number;
  status?: string;
}

/** 完成广播载荷。 */
export interface VideoDonePayload extends VideoTaskKey {
  ok: boolean;
  imagePath?: string;
  error?: string;
  warn?: string[];
}

/** 单个进度卡任务。 */
export interface VideoTask extends VideoTaskKey {
  id: string;
  percent: number;
  status?: string;
  done: boolean;
  ok?: boolean;
  imagePath?: string;
  error?: string;
  warn?: string[];
}

/** 完成后自动移除延迟（既有 8000ms 口径，登记硬编码清单）。 */
export const AUTO_REMOVE_MS = 8000;
/** 任务 key 分隔符（既有 "|" 口径）。 */
export const VIDEO_TASK_KEY_SEP = '|';

/** 生成与两个消费方完全一致的 key 字符串。 */
export function videoTaskKey(k: VideoTaskKey): string {
  return `${k.chatType}${VIDEO_TASK_KEY_SEP}${k.chatId}${VIDEO_TASK_KEY_SEP}${k.prompt}`;
}

/** 处理 video:progress：已 dismiss 直接返回原引用。 */
export function applyProgress(
  tasks: VideoTask[],
  payload: VideoProgressPayload,
  dismissed: Set<string>
): VideoTask[] {
  const id = videoTaskKey(payload);
  if (dismissed.has(id)) return tasks;
  const idx = tasks.findIndex((x) => x.id === id);
  if (idx === -1) {
    return [
      ...tasks,
      {
        id,
        chatType: payload.chatType,
        chatId: payload.chatId,
        prompt: payload.prompt,
        percent: payload.percent,
        status: payload.status,
        done: false,
      },
    ];
  }
  const next = [...tasks];
  next[idx] = { ...next[idx], percent: payload.percent, status: payload.status };
  return next;
}

/** 处理 video:done：已 dismiss 直接返回原引用；未 dismiss 且不存在时仍重建（v3.0.26 行为）。 */
export function applyDone(
  tasks: VideoTask[],
  payload: VideoDonePayload,
  dismissed: Set<string>
): VideoTask[] {
  const id = videoTaskKey(payload);
  if (dismissed.has(id)) return tasks;
  const idx = tasks.findIndex((x) => x.id === id);
  const patch: Partial<VideoTask> = {
    done: true,
    ok: payload.ok,
    imagePath: payload.imagePath,
    error: payload.error,
    warn: payload.warn,
    percent: payload.ok ? 100 : idx >= 0 ? tasks[idx].percent : 0,
  };
  if (idx === -1) {
    return [
      ...tasks,
      {
        id,
        chatType: payload.chatType,
        chatId: payload.chatId,
        prompt: payload.prompt,
        percent: patch.percent as number,
        done: true,
        ok: payload.ok,
        imagePath: payload.imagePath,
        error: payload.error,
        warn: payload.warn,
      },
    ];
  }
  const next = [...tasks];
  next[idx] = { ...next[idx], ...patch };
  return next;
}

/** 关闭任务：写入 dismissed 终止态并移除本地卡片。 */
export function dismissTask(tasks: VideoTask[], id: string, dismissed: Set<string>): VideoTask[] {
  dismissed.add(id);
  return tasks.filter((x) => x.id !== id);
}
