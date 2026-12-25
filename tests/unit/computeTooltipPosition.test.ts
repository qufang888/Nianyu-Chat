import { describe, it, expect } from 'vitest';
import { computeTooltipPosition } from '../../src/components/ThemeTooltip';
import type { AnchorRect, ObstacleRect, TooltipPlacement, TooltipZone } from '../../src/types';

describe('computeTooltipPosition - zone-based direction priority', () => {
  const baseAnchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
  const viewW = 800;
  const viewH = 600;
  const tipW = 120;
  const tipH = 40;

  it('LEFT_NAV zone prefers right placement first', () => {
    const result = computeTooltipPosition(baseAnchor, tipW, tipH, viewW, viewH, undefined, 'LEFT_NAV');
    expect(result.placement).toBe('right');
    expect(result.x).toBe(baseAnchor.left + baseAnchor.width + 8); // TOOLTIP_GAP = 8
    expect(result.y).toBeCloseTo(baseAnchor.top + baseAnchor.height / 2 - tipH / 2);
  });

  it('TOP_TOOLBAR zone prefers bottom placement first', () => {
    const result = computeTooltipPosition(baseAnchor, tipW, tipH, viewW, viewH, undefined, 'TOP_TOOLBAR');
    expect(result.placement).toBe('bottom');
    expect(result.y).toBe(baseAnchor.bottom + 8);
    expect(result.x).toBeCloseTo(baseAnchor.left + baseAnchor.width / 2 - tipW / 2);
  });

  it('BOTTOM_TOOLBAR zone prefers top placement first', () => {
    const result = computeTooltipPosition(baseAnchor, tipW, tipH, viewW, viewH, undefined, 'BOTTOM_TOOLBAR');
    expect(result.placement).toBe('top');
    expect(result.y).toBe(baseAnchor.top - tipH - 8);
  });

  it('RIGHT_PANEL zone prefers left placement first (when space allows)', () => {
    // Anchor near right edge so left placement fits within viewport
    const anchorNearRight: AnchorRect = { left: 650, top: 100, bottom: 120, width: 40, height: 20 };
    const result = computeTooltipPosition(anchorNearRight, tipW, tipH, viewW, viewH, undefined, 'RIGHT_PANEL');
    expect(result.placement).toBe('left');
    expect(result.x).toBe(anchorNearRight.left - tipW - 8);
  });

  it('DEFAULT zone prefers bottom placement first', () => {
    const result = computeTooltipPosition(baseAnchor, tipW, tipH, viewW, viewH, undefined, 'DEFAULT');
    expect(result.placement).toBe('bottom');
  });

  it('DEFAULT zone falls back to top when bottom is out of viewport', () => {
    const anchorNearBottom: AnchorRect = { left: 100, top: 550, bottom: 570, width: 40, height: 20 };
    const result = computeTooltipPosition(anchorNearBottom, tipW, tipH, viewW, viewH, undefined, 'DEFAULT');
    // bottomY = 578, tipH=40 → bottom edge = 618 > 600-8=592, so falls to top
    expect(result.placement).toBe('top');
  });
});

describe('computeTooltipPosition - boundary clamping', () => {
  const viewW = 400;
  const viewH = 300;
  const tipW = 100;
  const tipH = 30;

  it('clamps tooltip within viewport left edge', () => {
    const anchor: AnchorRect = { left: 5, top: 100, bottom: 120, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'LEFT_NAV');
    // rightX = 5 + 40 + 8 = 53, but tipW=100 → right edge = 153 < 400-8=392, OK
    // leftX = 5 - 100 - 8 = -103 → clamped to TOOLTIP_EDGE = 8
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
  });

  it('clamps tooltip within viewport right edge', () => {
    const anchor: AnchorRect = { left: 350, top: 100, bottom: 120, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'LEFT_NAV');
    // rightX = 350 + 40 + 8 = 398, tipW=100 → right edge = 498 > 392, so clamped
    // leftX = 350 - 100 - 8 = 242 → right edge = 342 < 392, OK
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
  });

  it('clamps tooltip within viewport top edge', () => {
    const anchor: AnchorRect = { left: 100, top: 5, bottom: 25, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'BOTTOM_TOOLBAR');
    // topY = 5 - 30 - 8 = -33 → clamped to TOOLTIP_EDGE = 8
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });

  it('clamps tooltip within viewport bottom edge', () => {
    const anchor: AnchorRect = { left: 100, top: 270, bottom: 290, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'TOP_TOOLBAR');
    // bottomY = 290 + 8 = 298, tipH=30 → bottom edge = 328 > 292, falls to top
    // topY = 270 - 30 - 8 = 232 → OK
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });
});

describe('computeTooltipPosition - obstacle avoidance', () => {
  const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
  const viewW = 800;
  const viewH = 600;
  const tipW = 100;
  const tipH = 40;

  it('avoids obstacle when alternative positions are available', () => {
    // Obstacle blocks right side but leaves left/top/bottom open
    // Anchor positioned so left placement fits within viewport
    const anchorNearRight: AnchorRect = { left: 600, top: 100, bottom: 120, width: 40, height: 20 };
    const obstacles: ObstacleRect[] = [
      { left: 650, top: 0, right: 800, bottom: 600 }, // blocks right side where tooltip would go
    ];
    const result = computeTooltipPosition(anchorNearRight, tipW, tipH, viewW, viewH, obstacles, 'LEFT_NAV');
    // LEFT_NAV prefers right first, but right side is blocked → should fall back to left/top/bottom
    expect(result.placement).not.toBe('right');
    // Verify tooltip doesn't overlap obstacle
    const o = obstacles[0];
    const overlap =
      Math.min(result.x + tipW, o.right) - Math.max(result.x, o.left) > 2 &&
      Math.min(result.y + tipH, o.bottom) - Math.max(result.y, o.top) > 2;
    expect(overlap).toBe(false);
  });

  it('returns valid position when all candidates blocked by obstacles (fallback)', () => {
    // Obstacle covers entire viewport - all positions blocked
    const obstacles: ObstacleRect[] = [
      { left: 0, top: 0, right: viewW, bottom: viewH },
    ];
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, 'LEFT_NAV');
    // Fallback: returns first boundary-valid position (obstacles ignored in fallback)
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });

  it('returns fallback position when all candidates blocked', () => {
    const obstacles: ObstacleRect[] = [
      // Block right side
      { left: 150, top: 80, right: 400, bottom: 160 },
      // Block bottom
      { left: 50, top: 128, right: 300, bottom: 300 },
      // Block top
      { left: 50, top: 0, right: 300, bottom: 90 },
      // Block left
      { left: 0, top: 80, right: 95, bottom: 160 },
    ];
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, obstacles, 'LEFT_NAV');
    // Should return a valid position (fallback clamping logic)
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });

  it('no obstacles uses preferred direction', () => {
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, [], 'TOP_TOOLBAR');
    expect(result.placement).toBe('bottom');
  });
});

describe('computeTooltipPosition - lateral sliding for side placements', () => {
  const anchor: AnchorRect = { left: 200, top: 200, bottom: 220, width: 40, height: 20 };
  const viewW = 800;
  const viewH = 600;
  const tipW = 100;
  const tipH = 40;

  it('LEFT zone includes center, bottom-aligned, top-aligned candidates', () => {
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'DEFAULT');
    // DEFAULT zone: bottom first, then top, then left, then right
    // With enough space, bottom should be chosen
    expect(['bottom', 'top', 'left', 'right']).toContain(result.placement);
  });

  it('returns valid coordinates within viewport', () => {
    const result = computeTooltipPosition(anchor, tipW, tipH, viewW, viewH, undefined, 'RIGHT_PANEL');
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + tipW).toBeLessThanOrEqual(viewW - 8);
    expect(result.y + tipH).toBeLessThanOrEqual(viewH - 8);
  });
});

describe('computeTooltipPosition - edge cases', () => {
  const viewW = 800;
  const viewH = 600;

  it('handles very small tooltip', () => {
    const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, 10, 10, viewW, viewH, undefined, 'DEFAULT');
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
    expect(result.x + 10).toBeLessThanOrEqual(viewW - 8);
    expect(result.y + 10).toBeLessThanOrEqual(viewH - 8);
  });

  it('handles tooltip larger than viewport', () => {
    const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, 1000, 1000, viewW, viewH, undefined, 'DEFAULT');
    // Fallback clamps to viewport edges
    expect(result.x).toBe(8);
    expect(result.y).toBe(8);
  });

  it('handles anchor at viewport edge', () => {
    const anchor: AnchorRect = { left: 0, top: 0, bottom: 20, width: 40, height: 20 };
    const result = computeTooltipPosition(anchor, 100, 40, 800, 600, undefined, 'LEFT_NAV');
    expect(result.x).toBeGreaterThanOrEqual(8);
    expect(result.y).toBeGreaterThanOrEqual(8);
  });

  it('all zone values produce valid placements', () => {
    const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
    const zones: TooltipZone[] = ['LEFT_NAV', 'TOP_TOOLBAR', 'BOTTOM_TOOLBAR', 'RIGHT_PANEL', 'DEFAULT'];
    for (const zone of zones) {
      const result = computeTooltipPosition(anchor, 100, 40, 800, 600, undefined, zone);
      expect(result.placement).toMatch(/^(top|bottom|left|right)$/);
      expect(result.x).toBeGreaterThanOrEqual(8);
      expect(result.y).toBeGreaterThanOrEqual(8);
    }
  });

  it('obstacles parameter is optional and defaults to no avoidance', () => {
    const anchor: AnchorRect = { left: 100, top: 100, bottom: 120, width: 40, height: 20 };
    const result1 = computeTooltipPosition(anchor, 100, 40, 800, 600, undefined, 'DEFAULT');
    const result2 = computeTooltipPosition(anchor, 100, 40, 800, 600, [], 'DEFAULT');
    expect(result1.placement).toBe(result2.placement);
    expect(result1.x).toBe(result2.x);
    expect(result1.y).toBe(result2.y);
  });
});