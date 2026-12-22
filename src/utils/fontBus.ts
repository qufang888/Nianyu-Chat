/**
 * 字体导入渲染层事件总线（v3.0.31）。
 *
 * 定位：只负责「main.tsx 拖放 → FontImportToastHost 一次性提示」的进程内通知，
 * 不跨进程。字体资产本身走 IPC（font:import），不经过本总线。
 */
import type { FontAsset } from '../types';

export interface FontImportedEvent {
  asset: FontAsset;
}

export interface FontImportErrorEvent {
  message: string;
}

export type Unsub = () => void;

const importedSubs = new Set<(e: FontImportedEvent) => void>();
const errorSubs = new Set<(e: FontImportErrorEvent) => void>();

export const fontBus = {
  showImported(asset: FontAsset): void {
    importedSubs.forEach((cb) => cb({ asset }));
  },
  onImported(cb: (e: FontImportedEvent) => void): Unsub {
    importedSubs.add(cb);
    return () => importedSubs.delete(cb);
  },
  showError(message: string): void {
    errorSubs.forEach((cb) => cb({ message }));
  },
  onError(cb: (e: FontImportErrorEvent) => void): Unsub {
    errorSubs.add(cb);
    return () => errorSubs.delete(cb);
  },
};

export default fontBus;
