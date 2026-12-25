import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const cssPath = path.resolve(__dirname, '../../src/styles/index.css');
const cssContent = fs.readFileSync(cssPath, 'utf-8');

describe('CSS Visual Standards - .theme-tooltip', () => {
  it('should have max-width 240px', () => {
    expect(cssContent).toContain('.theme-tooltip {');
    const match = cssContent.match(/\.theme-tooltip\s*\{[\s\S]*?max-width:\s*240px[\s\S]*?\}/);
    expect(match).not.toBeNull();
  });

  it('should have padding 8px 5px', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?padding:\s*8px\s*5px[\s\S]*?\}/);
  });

  it('should have font-size 12px', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?font-size:\s*12px[\s\S]*?\}/);
  });

  it('should have line-height 1.4', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?line-height:\s*1\.4[\s\S]*?\}/);
  });

  it('should use var(--color-text) for color', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?color:\s*var\(--color-text\)[\s\S]*?\}/);
  });

  it('should use var(--color-panel) for background', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?background:\s*var\(--color-panel\)[\s\S]*?\}/);
  });

  it('should have 1px solid var(--color-border) border', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?border:\s*1px\s*solid\s*var\(--color-border\)[\s\S]*?\}/);
  });

  it('should use var(--radius-sm) for border-radius', () => {
    expect(cssContent).toMatch(/\.theme-tooltip\s*\{[\s\S]*?border-radius:\s*var\(--radius-sm\)[\s\S]*?\}/);
  });

  it('should have arrow element styles for all 4 placements', () => {
    expect(cssContent).toContain('.theme-tooltip-arrow');
    expect(cssContent).toContain('[data-placement="bottom"]');
    expect(cssContent).toContain('[data-placement="top"]');
    expect(cssContent).toContain('[data-placement="left"]');
    expect(cssContent).toContain('[data-placement="right"]');
  });

  it('should have enter animation popupLinearIn', () => {
    expect(cssContent).toContain('popupLinearIn');
  });

  it('should have exit animation popupLinearOut', () => {
    expect(cssContent).toContain('popupLinearOut');
  });
});

describe('CSS Visual Standards - .hint-tip', () => {
  it('should have max-width 240px', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?max-width:\s*240px[\s\S]*?\}/);
  });

  it('should have padding 8px 5px', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?padding:\s*8px\s*5px[\s\S]*?\}/);
  });

  it('should have font-size 12px', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?font-size:\s*12px[\s\S]*?\}/);
  });

  it('should have line-height 1.4', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?line-height:\s*1\.4[\s\S]*?\}/);
  });

  it('should use var(--color-text) for color', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?color:\s*var\(--color-text\)[\s\S]*?\}/);
  });

  it('should use var(--color-panel) for background', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?background:\s*var\(--color-panel\)[\s\S]*?\}/);
  });

  it('should have 1px solid var(--color-border) border', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?border:\s*1px\s*solid\s*var\(--color-border\)[\s\S]*?\}/);
  });

  it('should use var(--radius-sm) for border-radius', () => {
    expect(cssContent).toMatch(/\.hint-tip\s*\{[\s\S]*?border-radius:\s*var\(--radius-sm\)[\s\S]*?\}/);
  });
});

describe('CSS Visual Standards - .select-menu-tip', () => {
  it('should have max-width 240px', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?max-width:\s*240px[\s\S]*?\}/);
  });

  it('should have padding 8px 5px', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?padding:\s*8px\s*5px[\s\S]*?\}/);
  });

  it('should have font-size 12px', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?font-size:\s*12px[\s\S]*?\}/);
  });

  it('should have line-height 1.4', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?line-height:\s*1\.4[\s\S]*?\}/);
  });

  it('should use var(--color-text) for color', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?color:\s*var\(--color-text\)[\s\S]*?\}/);
  });

  it('should use var(--color-panel) for background', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?background:\s*var\(--color-panel\)[\s\S]*?\}/);
  });

  it('should have 1px solid var(--color-border) border', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?border:\s*1px\s*solid\s*var\(--color-border\)[\s\S]*?\}/);
  });

  it('should use var(--radius-sm) for border-radius', () => {
    expect(cssContent).toMatch(/\.select-menu-tip\s*\{[\s\S]*?border-radius:\s*var\(--radius-sm\)[\s\S]*?\}/);
  });
});

describe('CSS Visual Standards - .idle-awaiting-skip', () => {
  it('should use var(--theme-transition) for transition', () => {
    expect(cssContent).toMatch(/\.idle-awaiting-skip\s*\{[\s\S]*?transition:\s*var\(--theme-transition\)[\s\S]*?\}/);
  });

  it('should use var(--color-text) for color', () => {
    expect(cssContent).toMatch(/\.idle-awaiting-skip\s*\{[\s\S]*?color:\s*var\(--color-text\)[\s\S]*?\}/);
  });

  it('should use var(--color-panel) for background', () => {
    expect(cssContent).toMatch(/\.idle-awaiting-skip\s*\{[\s\S]*?background:\s*var\(--color-panel\)[\s\S]*?\}/);
  });

  it('should have 1px solid var(--color-border) border', () => {
    expect(cssContent).toMatch(/\.idle-awaiting-skip\s*\{[\s\S]*?border:\s*1px\s*solid\s*var\(--color-border\)[\s\S]*?\}/);
  });
});