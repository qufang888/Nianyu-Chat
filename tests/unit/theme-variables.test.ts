import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const cssPath = path.resolve(__dirname, '../../src/theme/variables.css');
const cssContent = fs.readFileSync(cssPath, 'utf-8');

describe('Theme variables - --theme-transition', () => {
  it('should be defined with calc(0.3s * var(--anim-speed, 1)) linear', () => {
    const match = cssContent.match(/--theme-transition:\s*([^;]+);/);
    expect(match).not.toBeNull();
    expect(match![1].trim()).toBe('calc(0.3s * var(--anim-speed, 1)) linear');
  });

  it('should not use 0.5s (old value)', () => {
    const oldMatch = cssContent.match(/--theme-transition:\s*calc\(0\.5s[^;]*\);/);
    expect(oldMatch).toBeNull();
  });
});

describe('Theme variables - :root transition list', () => {
  it('should include --theme-transition for all registered color tokens', () => {
    const rootBlock = cssContent.match(/^:root\s*\{([\s\S]*?)\n\}/m);
    expect(rootBlock).not.toBeNull();
    const rootContent = rootBlock![1];

    // All @property color tokens should use --theme-transition
    const colorTokens = [
      '--color-text', '--color-text-secondary', '--color-text-muted',
      '--color-primary', '--color-primary-text', '--color-primary-ink',
      '--color-nav-icon', '--color-nav-active', '--color-system-msg',
      '--color-select-text', '--color-bubble-ai-text', '--color-bubble-user-text',
      '--color-input-fg', '--color-success', '--color-warn', '--color-info',
      '--color-danger', '--color-danger-ink', '--color-danger-text',
      '--color-panel', '--color-panel-alt',
      '--color-chat-bg', '--color-nav-bg', '--color-input-bg', '--color-hover',
      '--color-nav-active-bg', '--color-border', '--color-select-bg',
      '--color-bubble-ai', '--color-flash-bg',
    ];

    for (const token of colorTokens) {
      const pattern = new RegExp(`${token}\\s+var\\(--theme-transition\\)`);
      expect(rootContent).toMatch(pattern), `Missing ${token} with --theme-transition in :root transition`;
    }
  });

  it('should have --theme-transition defined as a CSS custom property', () => {
    expect(cssContent).toContain('--theme-transition: calc(0.3s * var(--anim-speed, 1)) linear;');
  });
});

describe('Theme variables - @property registrations', () => {
  const registeredProperties = [
    '--color-primary', '--color-primary-text', '--color-primary-ink',
    '--color-chat-scrim', '--color-text', '--color-text-secondary',
    '--color-text-muted', '--color-nav-icon', '--color-nav-active',
    '--color-system-msg', '--color-select-text', '--color-bubble-ai-text',
    '--color-bubble-user-text', '--color-input-fg', '--color-success',
    '--color-warn', '--color-info', '--color-danger', '--color-danger-ink',
    '--color-danger-text', '--color-panel', '--color-panel-alt',
    '--color-chat-bg', '--color-nav-bg', '--color-input-bg', '--color-hover',
    '--color-nav-active-bg', '--color-border', '--color-select-bg',
    '--color-bubble-ai', '--color-flash-bg', '--color-flash-ring',
    '--color-search-surface', '--color-search-hl-bg', '--color-search-active-bg',
    '--titlebar-border', '--titlebar-btn-hover', '--titlebar-close-hover-bg',
    '--titlebar-text', '--titlebar-icon', '--titlebar-close-hover-icon',
    '--aura-accent', '--auto-contrast-base', '--auto-contrast-scrim',
    '--auto-contrast-flip-text',
  ];

  for (const prop of registeredProperties) {
    it(`should register @property ${prop}`, () => {
      expect(cssContent).toContain(`@property ${prop} {`);
    });
  }
});

describe('Theme variables - 15 theme colors preserved', () => {
  const themeNames = ['wechat', 'dark', 'vibrant', 'azure', 'galaxy', 'pine', 'ember',
    'frost', 'rose', 'cyber', 'graphite', 'indigo', 'sand', 'aura'];

  // Verify theme color definitions exist (they should be in theme blocks)
  it('should contain all 15 theme names in CSS', () => {
    for (const theme of themeNames) {
      expect(cssContent).toContain(`[data-theme='${theme}']`), `Missing theme definition for ${theme}`;
    }
  });
});