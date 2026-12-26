import { describe, it, expect } from 'vitest';
import { computeTooltipPosition } from '../../src/components/ThemeTooltip';
import type { AnchorRect, ObstacleRect, TooltipZone } from '../../src/types';

const viewW = 800;
const viewH = 600;
const tipW = 120;
const tipH = 40;

const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };

const zones: TooltipZone[] = ['LEFT_NAV', 'TOP_TOOLBAR', 'BOTTOM_TOOLBAR', 'RIGHT_PANEL', 'DEFAULT'];

describe('Tooltip - PRD scenario: request queue panel center obstacle', () => {
  it('avoids request queue panel obstacle in center area', () => {
    // Simulate a request queue panel occupying the center of the viewport
    const obstacles: ObstacleRect[] = [
      { left: 300, top: 200, right: 500, bottom: 400 },
    ];
    for (const zone of zones) {
      const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, zone);
      // Tooltip must not overlap the obstacle
      const o = obstacles[0];
      const overlap =
        Math.min(result.x + tipW, o.right) - Math.max(result.x, o.left) > 2 &&
        Math.min(result.y + tipH, o.bottom) - Math.max(result.y, o.top) > 2;
      expect(overlap).toBe(false);
      // Tooltip must stay within viewport
      expect(result.x).toBeGreaterThanOrEqual(8);
      expect(result.y).toBeGreaterThanOrEqual(8);
      expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
      expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
    }
  });
});

describe('Tooltip - PRD scenario: mini-chat world book / identity selector obstacle', () => {
  it('avoids world book / identity selector obstacle area', () => {
    // Simulate a mini-chat world book panel on the right side
    const obstacles: ObstacleRect[] = [
      { left: 600, top: 100, right: 790, bottom: 500 },
    ];
    const anchorNearRight: AnchorRect = { left: 580, top: 100, bottom: 120, width: 40, height: 20 };
    for (const zone of zones) {
      const result = computeTooltipPosition(anchorNearRight, tipW, tipH, viewW, viewH, obstacles, zone);
      const o = obstacles[0];
      const overlap =
        Math.min(result.x + tipW, o.right) - Math.max(result.x, o.left) > 2 &&
        Math.min(result.y + tipH, o.bottom) - Math.max(result.y, o.top) > 2;
      expect(overlap).toBe(false);
      expect(result.x).toBeGreaterThanOrEqual(8);
      expect(result.y).toBeGreaterThanOrEqual(8);
      expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
      expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
    }
  });
});

describe('Tooltip - all zones produce valid placements with obstacles', () => {
  it('every zone returns a valid in-viewport placement when obstacles present', () => {
    const obstacles: ObstacleRect[] = [
      { left: 0, top: 0, right: 800, bottom: 100 }, // top strip blocked
      { left: 0, top: 500, right: 800, bottom: 600 }, // bottom strip blocked
    ];
    for (const zone of zones) {
      const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, zone);
      expect(result.placement).toMatch(/^(top|bottom|left|right)$/);
      expect(result.x).toBeGreaterThanOrEqual(8);
      expect(result.y).toBeGreaterThanOrEqual(8);
      expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
      expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
    }
  });
});

describe('Tooltip - fallback when all candidates blocked', () => {
  it('returns clamped valid position even when entire viewport is obstacle', () => {
    const obstacles: ObstacleRect[] = [
      { left: 0, top: 0, right: viewW, bottom: viewH },
    ];
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, 'DEFAULT');
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });
});
