/**
 * 把主进程自绘文件选择器返回的 dataURL 还原为 File，
 * 使既有的 processCursorImageFile / readFileAsDataURL 等业务逻辑零改动兼容。
 */
export function dataUrlToFile(dataUrl: string, name: string): File {
  const comma = dataUrl.indexOf(',');
  const mime = /^data:([^;]+)/.exec(dataUrl)?.[1] || 'application/octet-stream';
  const raw = comma >= 0 ? dataUrl.slice(comma + 1) : '';
  const bin = atob(raw);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: mime });
}
