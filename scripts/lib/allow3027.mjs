/**
 * 老版本「冻结区零 diff」闸门的 v3.0.27 显式继承升级白名单。
 *
 * 保留 v3.0.26 气泡闪动白名单原样，再追加本版已评审的视频参数 UI 精确 diff 行：
 *   - 主窗 / 小窗新增 VideoOptionsFields 受控参数组件
 *   - 三入口在 IPC 末尾追加 opts
 *   - video:done.warn 提示订阅
 * 其它任何改动仍判红；这不是删除旧断言，而是「旧白名单 + 本版白名单」的并集。
 */
import { ALLOWED_3026 } from './allow3026.mjs';

export const ALLOWED_3027 = new Set([
  '+// v3.0.27：生视频参数控件（主窗弹窗 + 图生视频共用）',
  "+import VideoOptionsFields, { DEFAULT_VIDEO_OPTIONS, toVideoGenerateOptions, type VideoOptionsValue } from './VideoOptionsFields';",
  '+  // v3.0.27：本次生视频参数（名称/比例/时长），仅随请求透传，不写入聊天消息',
  '+  const [videoOpts, setVideoOpts] = useState<VideoOptionsValue>({ ...DEFAULT_VIDEO_OPTIONS });',
  '+',
  '+  // v3.0.27：主进程参数校验回退提示（video:done.warn），不新增 IPC。',
  '+  useEffect(() => {',
  '+    const off = api.onVideoDone((_e, data) => {',
  '+      for (const code of data.warn || []) showToast(t(code));',
  '+    });',
  '+    return off;',
  '+  }, [showToast, t]);',
  '-      await api.generateVideo(chatType, chatId, prompt);',
  '+      await api.generateVideo(chatType, chatId, prompt, toVideoGenerateOptions(videoOpts));',
  '-        await api.generateImageFromImage(chatType, chatId, text, img, kind);',
  "+        await api.generateImageFromImage(chatType, chatId, text, img, kind, kind === 'video' ? toVideoGenerateOptions(videoOpts) : undefined);",
  '-            <span className="reply-flags">',
  '+            <>',
  '-              <button className="btn-ghost" disabled={sending} onClick={() => doGenerateFromImage(\'image\')}>',
  '+              <span className="reply-flags">',
  "-                {t('chat.genImageFromImage')}",
  "+                <button className=\"btn-ghost\" disabled={sending} onClick={() => doGenerateFromImage('image')}>",
  '-              </button>',
  "+                  {t('chat.genImageFromImage')}",
  '+',
  '+                </button>',
  '-              <button className="btn-ghost" disabled={sending} onClick={() => doGenerateFromImage(\'video\')}>',
  "+                <button className=\"btn-ghost\" disabled={sending} onClick={() => doGenerateFromImage('video')}>",
  "-                {t('chat.genVideoFromImage')}",
  "+                  {t('chat.genVideoFromImage')}",
  '-              </button>',
  '+                </button>',
  '-            </span>',
  '+              </span>',
  '+',
  '+              {/* v3.0.27：图生视频参数（生图入口忽略），与主窗生视频弹窗共用同一受控值 */}',
  '+              <VideoOptionsFields compact value={videoOpts} onChange={setVideoOpts} />',
  '+',
  '+            </>',
  '+              {/* v3.0.27：名称 / 比例 / 时长；合法性由主进程校验并回退提示 */}',
  '+              <VideoOptionsFields value={videoOpts} onChange={setVideoOpts} />',
  '+',
  '+// v3.0.27：小窗图生视频与生视频弹窗共用同一受控参数组件',
  '+  // v3.0.27：小窗图生视频参数（与生视频弹窗口径一致）',
  '+  // v3.0.27：与生视频参数回退提示共用 video:done.warn（不新增 IPC）。',
  '-      const res = await api.generateImageFromImage(current.chat_type, current.chat_id, text, img, kind);',
  '+      const res = await api.generateImageFromImage(',
  '+        current.chat_type, current.chat_id, text, img, kind,',
  "+        kind === 'video' ? toVideoGenerateOptions(videoOpts) : undefined",
  '+      );',
  '+            {/* v3.0.27：小窗紧凑参数行；生图入口忽略，图生视频透传 */}',
  '+            <VideoOptionsFields compact value={videoOpts} onChange={setVideoOpts} />',
]);

/** 判断 diff 是否只含 v3.0.26 + v3.0.27 两批已评审增量。 */
export function only3027Diff(diff) {
  const changed = String(diff || '')
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line) && !line.startsWith('+++') && !line.startsWith('---'));
  const bad = changed.filter((line) => !ALLOWED_3026.has(line) && !ALLOWED_3027.has(line));
  return { ok: bad.length === 0, bad };
}
