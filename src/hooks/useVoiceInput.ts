import { useCallback, useRef, useState } from 'react';
import { api } from '../ipc';
import { blobToWav } from '../utils/audioConvert';

// 语音转文字：录音结束后识别，识别文本通过 onResult 回传（由调用方决定是否发送）。
// 不自动发送，仅把文本送入输入框，符合「识别文本进入输入框等手动发送」的约定。
export function useVoiceInput(onResult: (text: string) => void, onError?: (msg: string) => void) {
  const [recording, setRecording] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
  }, []);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        try {
          const rawBlob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
          // 读取用户配置的 ASR 上传格式（默认 wav）。wav 需在前端把 webm/opus 重封装为 PCM，
          // 否则多数第三方 ASR 服务端会因格式不支持返回 400。
          // v3.0.66：内置离线模型（tinyasr）固定需要 16kHz 单声道 WAV，无论 API 上传格式设置为何。
          let settings: any = null;
          try {
            settings = await api.getSettings();
          } catch {
            /* 读取失败则按默认 wav 处理 */
          }
          const engine: 'builtin' | 'api' = settings?.voice?.asrEngine === 'api' ? 'api' : 'builtin';
          const format: string = engine === 'builtin' ? 'wav' : settings?.voice?.asrFormat || 'wav';
          const language: string = settings?.voice?.asrLanguage || '';
          let sendBlob = rawBlob;
          if (format === 'wav') {
            try {
              sendBlob = await blobToWav(rawBlob);
            } catch {
              sendBlob = rawBlob;
            }
          }
          const buf = await sendBlob.arrayBuffer();
          const text = await api.transcribeAudio(new Uint8Array(buf), format, language);
          if (text && text.trim()) onResult(text.trim());
          else onError?.('识别结果为空');
        } catch (err) {
          console.error('[voice] transcribe failed', err);
          onError?.(err instanceof Error ? err.message : String(err));
        }
      };
      mr.start();
      recRef.current = mr;
      setRecording(true);
      // v3.0.66：内置模型在录音期间预热（提前加载 ~50MB 中文模型），停止录音后转写无需再等初始化
      void api
        .getSettings()
        .then((st: any) => {
          if (st?.voice?.asrEngine !== 'api') return api.warmupBuiltinAsr?.();
          return false;
        })
        .catch(() => {});
    } catch (err) {
      setRecording(false);
      console.error('[voice] mic error', err);
      onError?.(err instanceof Error ? err.message : String(err));
    }
  }, [onResult, onError]);

  const toggle = useCallback(() => {
    if (recording) stop();
    else void start();
  }, [recording, start, stop]);

  return { recording, toggle };
}
