/**
 * tinyasrWav.ts — 把 WAV 音频解码为 tinyasr 需要的 16kHz 单声道 Float32 PCM。
 *
 * 为什么要自己解析：内置离线 ASR（tinyasr）运行在主进程的 Worker 里，输入约定是
 * 16kHz mono Float32；渲染层用 blobToWav() 已经把录音重封装成 16-bit PCM WAV（16kHz 单声道），
 * 这里只做一件确定性的事：解析 RIFF/WAVE → 归一化 → 必要时线性重采样到 16kHz。
 * 不依赖 Electron / DOM，供 verify-tinyasr.mjs 直接转译做行为级断言。
 */

/** 解析 WAV 头并返回 16kHz 单声道 Float32 采样。失败抛 Error（带可读原因）。 */
export function decodeWavToMono16k(input: Uint8Array | Buffer): Float32Array {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.length < 12) throw new Error('音频过短，无法解析 WAV');
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('音频不是 WAV 格式（内置识别需要 WAV）');
  }
  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataStart = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      if (body + 16 > buf.length) break;
      audioFormat = buf.readUInt16LE(body);
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bitsPerSample = buf.readUInt16LE(body + 14);
      // WAVE_FORMAT_EXTENSIBLE（0xFFFE）：真实格式在 SubFormat GUID 的前 2 字节
      if (audioFormat === 0xfffe && size >= 40 && body + 26 <= buf.length) {
        audioFormat = buf.readUInt16LE(body + 24);
      }
    } else if (id === 'data') {
      dataStart = body;
      dataSize = Math.min(size, buf.length - body);
      // 某些编码器把 data size 写成 0xFFFFFFFF（流式），按剩余长度处理
      if (size === 0xffffffff || dataSize <= 0) dataSize = buf.length - body;
      if (size !== 0xffffffff) break;
    }
    offset = body + size + (size & 1); // RIFF 块按偶数字节对齐
    if (size === 0xffffffff) break;
  }
  if (!channels || !sampleRate || !bitsPerSample || audioFormat === 0) {
    throw new Error('WAV 头不完整（缺少 fmt 块）');
  }
  if (dataStart < 0 || dataSize <= 0) throw new Error('WAV 不包含音频数据');
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error(`不支持的 WAV 编码（format=${audioFormat}，仅支持 PCM / Float）`);
  }
  const bytesPerSample = bitsPerSample / 8;
  if (audioFormat === 1 && ![1, 2, 3, 4].includes(bytesPerSample)) {
    throw new Error(`不支持的 PCM 位深：${bitsPerSample}bit`);
  }
  if (audioFormat === 3 && bytesPerSample !== 4) {
    throw new Error(`不支持的 Float 位深：${bitsPerSample}bit`);
  }
  const frameBytes = bytesPerSample * channels;
  const frames = Math.floor(dataSize / frameBytes);
  if (frames <= 0) throw new Error('WAV 音频数据为空');
  const mono = new Float32Array(frames);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      const p = dataStart + i * frameBytes + ch * bytesPerSample;
      let v: number;
      if (audioFormat === 3) {
        v = view.getFloat32(p, true);
      } else if (bytesPerSample === 1) {
        v = (view.getUint8(p) - 128) / 128;
      } else if (bytesPerSample === 2) {
        v = view.getInt16(p, true) / 32768;
      } else if (bytesPerSample === 3) {
        const lo = view.getUint8(p);
        const mid = view.getUint8(p + 1);
        const hi = view.getInt8(p + 2);
        v = ((hi << 16) | (mid << 8) | lo) / 8388608;
      } else {
        v = view.getInt32(p, true) / 2147483648;
      }
      sum += v;
    }
    const out = sum / channels;
    mono[i] = Number.isFinite(out) ? Math.max(-1, Math.min(1, out)) : 0;
  }
  if (sampleRate === 16000) return mono;
  return resampleLinear(mono, sampleRate, 16000);
}

/** 线性插值重采样（仅在输入不是 16kHz 时兜底；正常链路 renderer 已重采样）。 */
export function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    const a = input[Math.min(input.length - 1, i0)];
    out[i] = a + (input[i1] - a) * frac;
  }
  return out;
}
