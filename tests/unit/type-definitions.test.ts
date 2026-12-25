import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const typesPath = path.resolve(__dirname, '../../src/types.ts');
const typesContent = fs.readFileSync(typesPath, 'utf-8');

describe('TypeScript Type Definitions - Tooltip types', () => {
  it('should define TooltipZone type', () => {
    expect(typesContent).toContain("export type TooltipZone = 'LEFT_NAV' | 'TOP_TOOLBAR' | 'BOTTOM_TOOLBAR' | 'RIGHT_PANEL' | 'DEFAULT';");
  });

  it('should define TooltipPlacement type', () => {
    expect(typesContent).toContain("export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';");
  });

  it('should define TooltipZonePriority interface', () => {
    expect(typesContent).toContain('export interface TooltipZonePriority {');
    expect(typesContent).toContain('zone: TooltipZone;');
    expect(typesContent).toContain('priority: TooltipPlacement[];');
  });

  it('should define TOOLTIP_ZONE_PRIORITY constant', () => {
    expect(typesContent).toContain('export const TOOLTIP_ZONE_PRIORITY: Record<TooltipZone, TooltipPlacement[]> = {');
  });

  it('should have LEFT_NAV priority starting with right', () => {
    // Check the TOOLTIP_ZONE_PRIORITY mapping
    expect(typesContent).toContain("LEFT_NAV: ['right'");
  });

  it('should have TOP_TOOLBAR priority starting with bottom', () => {
    expect(typesContent).toContain("TOP_TOOLBAR: ['bottom'");
  });

  it('should have BOTTOM_TOOLBAR priority starting with top', () => {
    expect(typesContent).toContain("BOTTOM_TOOLBAR: ['top'");
  });

  it('should have RIGHT_PANEL priority starting with left', () => {
    expect(typesContent).toContain("RIGHT_PANEL: ['left'");
  });

  it('should have DEFAULT priority starting with bottom', () => {
    expect(typesContent).toContain("DEFAULT: ['bottom'");
  });
});