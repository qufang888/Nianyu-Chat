import { describe, it, expect } from 'vitest';
import {
  FLOATING_BALL_LEVEL,
  DESKTOP_CHARACTER_LEVEL,
  MINI_WINDOW_LEVEL,
  applyAlwaysOnTop,
  type AlwaysOnTopLevel,
} from '../../electron/windowLevels';

describe('windowLevels - layer hierarchy constants', () => {
  it('floating ball uses screen-saver (topmost on macOS)', () => {
    expect(FLOATING_BALL_LEVEL).toBe('screen-saver');
  });
  it('desktop character uses pop-up-menu (middle layer)', () => {
    expect(DESKTOP_CHARACTER_LEVEL).toBe('pop-up-menu');
  });
  it('mini window uses floating (bottom layer among the three)', () => {
    expect(MINI_WINDOW_LEVEL).toBe('floating');
  });
  it('hierarchy order matches contract: floating-ball > desktop-pet > mini-chat > main-window', () => {
    const order: AlwaysOnTopLevel[] = ['normal', 'floating', 'pop-up-menu', 'screen-saver'];
    const floatingIdx = order.indexOf(FLOATING_BALL_LEVEL);
    const petIdx = order.indexOf(DESKTOP_CHARACTER_LEVEL);
    const miniIdx = order.indexOf(MINI_WINDOW_LEVEL);
    expect(floatingIdx).toBeGreaterThan(petIdx);
    expect(petIdx).toBeGreaterThan(miniIdx);
  });
});

describe('windowLevels - applyAlwaysOnTop', () => {
  it('skips null window without throwing', () => {
    expect(() => applyAlwaysOnTop(null as unknown as never, true, 'floating')).not.toThrow();
  });
  it('skips destroyed window without throwing', () => {
    const destroyed = { isDestroyed: () => true } as unknown as never;
    expect(() => applyAlwaysOnTop(destroyed, true, 'floating')).not.toThrow();
  });
  it('calls setAlwaysOnTop with flag and level on valid window', () => {
    let captured: { flag: boolean; level: AlwaysOnTopLevel } | null = null;
    const win = {
      isDestroyed: () => false,
      setAlwaysOnTop: (flag: boolean, level: AlwaysOnTopLevel) => { captured = { flag, level }; },
    } as unknown as never;
    applyAlwaysOnTop(win, true, 'screen-saver');
    expect(captured).toEqual({ flag: true, level: 'screen-saver' });
  });
  it('passes flag=false while keeping level', () => {
    let captured: { flag: boolean; level: AlwaysOnTopLevel } | null = null;
    const win = {
      isDestroyed: () => false,
      setAlwaysOnTop: (flag: boolean, level: AlwaysOnTopLevel) => { captured = { flag, level }; },
    } as unknown as never;
    applyAlwaysOnTop(win, false, 'pop-up-menu');
    expect(captured).toEqual({ flag: false, level: 'pop-up-menu' });
  });
});
