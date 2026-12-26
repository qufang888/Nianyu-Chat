import { describe, it, expect } from 'vitest';
import {
  hasAuthoritativeGate,
  isDynamicGlyphVisible,
  restoreNativeIfNoGlyph,
  applyCursorNeverBlankGuard,
  clearAllNativeSuppression,
  applyBallCursorLevel,
  GLYPH_MARKER_ATTR,
} from '../../src/cursor/nativeCursorGuard';
import { GATE_CLASS, HIDDEN_CLASS, NATIVE_HIDDEN_CLASS } from '../../src/cursor/types';
import type { CursorDocumentLike, ClassListLike, BallCursorLevelState } from '../../src/cursor/nativeCursorGuard';

function makeClassList(classes: string[] = []): ClassListLike {
  const set = new Set(classes);
  return {
    add(c: string) { set.add(c); },
    remove(c: string) { set.delete(c); },
    contains(c: string) { return set.has(c); },
    [Symbol.iterator]() { return set[Symbol.iterator](); },
  } as unknown as ClassListLike;
}

function makeDoc(classes: string[], glyph?: { style: Record<string, string> }): CursorDocumentLike {
  const doc: CursorDocumentLike = {
    body: { classList: makeClassList(classes) },
  };
  if (glyph) {
    doc.querySelector = () => glyph;
  }
  return doc;
}

describe('nativeCursorGuard - hasAuthoritativeGate', () => {
  it('returns true when GATE_CLASS present', () => {
    const doc = makeDoc([GATE_CLASS]);
    expect(hasAuthoritativeGate(doc)).toBe(true);
  });
  it('returns false when GATE_CLASS absent', () => {
    const doc = makeDoc([]);
    expect(hasAuthoritativeGate(doc)).toBe(false);
  });
});

describe('nativeCursorGuard - isDynamicGlyphVisible', () => {
  it('returns false when no querySelector', () => {
    const doc: CursorDocumentLike = { body: { classList: makeClassList([]) } };
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns false when no glyph host', () => {
    const doc = makeDoc([]);
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns false when glyph hidden via visibility', () => {
    const doc = makeDoc([], { style: { visibility: 'hidden', display: '', opacity: '1' } });
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns false when glyph hidden via display:none', () => {
    const doc = makeDoc([], { style: { visibility: '', display: 'none', opacity: '1' } });
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns false when opacity 0', () => {
    const doc = makeDoc([], { style: { visibility: '', display: '', opacity: '0' } });
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns false when img display:none', () => {
    const doc = makeDoc([], {
      style: { visibility: '', display: '', opacity: '1' },
      querySelector: () => ({ style: { display: 'none' } }),
    } as unknown as CursorDocumentLike);
    expect(isDynamicGlyphVisible(doc)).toBe(false);
  });
  it('returns true when glyph visible', () => {
    const doc = makeDoc([], { style: { visibility: '', display: '', opacity: '1' } });
    expect(isDynamicGlyphVisible(doc)).toBe(true);
  });
});

describe('nativeCursorGuard - restoreNativeIfNoGlyph', () => {
  it('returns false and does nothing when glyph visible', () => {
    const doc = makeDoc([], { style: { visibility: '', display: '', opacity: '1' } });
    const changed = restoreNativeIfNoGlyph(doc);
    expect(changed).toBe(false);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
    expect(doc.body.classList.contains(HIDDEN_CLASS)).toBe(false);
  });
  it('returns false and keeps suppression when authoritative gate present', () => {
    const doc = makeDoc([GATE_CLASS, NATIVE_HIDDEN_CLASS, HIDDEN_CLASS]);
    const changed = restoreNativeIfNoGlyph(doc);
    expect(changed).toBe(false);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(true);
    expect(doc.body.classList.contains(HIDDEN_CLASS)).toBe(true);
  });
  it('returns true and removes both classes when no glyph, no gate, both classes present', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS, HIDDEN_CLASS]);
    const changed = restoreNativeIfNoGlyph(doc);
    expect(changed).toBe(true);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
    expect(doc.body.classList.contains(HIDDEN_CLASS)).toBe(false);
  });
  it('returns false when neither class present', () => {
    const doc = makeDoc([]);
    const changed = restoreNativeIfNoGlyph(doc);
    expect(changed).toBe(false);
  });
});

describe('nativeCursorGuard - applyCursorNeverBlankGuard', () => {
  it('returns false when suppress=true (pressure active, no self-heal)', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS, HIDDEN_CLASS]);
    const changed = applyCursorNeverBlankGuard(doc, true);
    expect(changed).toBe(false);
    // suppression must remain
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(true);
  });
  it('self-heals when suppress=false and no glyph', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS, HIDDEN_CLASS]);
    const changed = applyCursorNeverBlankGuard(doc, false);
    expect(changed).toBe(true);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
    expect(doc.body.classList.contains(HIDDEN_CLASS)).toBe(false);
  });
  it('does not remove when suppress=false but glyph visible', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS, HIDDEN_CLASS], { style: { visibility: '', display: '', opacity: '1' } });
    const changed = applyCursorNeverBlankGuard(doc, false);
    expect(changed).toBe(false);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(true);
  });
});

describe('nativeCursorGuard - clearAllNativeSuppression', () => {
  it('removes both classes unconditionally', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS, HIDDEN_CLASS, GATE_CLASS]);
    clearAllNativeSuppression(doc);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
    expect(doc.body.classList.contains(HIDDEN_CLASS)).toBe(false);
    // GATE_CLASS is not touched
    expect(doc.body.classList.contains(GATE_CLASS)).toBe(true);
  });
});

describe('nativeCursorGuard - applyBallCursorLevel', () => {
  const baseState: BallCursorLevelState = { enabled: false, owned: false };

  it('enabled=false removes GATE_CLASS and NATIVE_HIDDEN_CLASS', () => {
    const doc = makeDoc([GATE_CLASS, NATIVE_HIDDEN_CLASS]);
    const result = applyBallCursorLevel(doc, { ...baseState, enabled: false });
    expect(result.gate).toBe(false);
    expect(result.nativeHidden).toBe(false);
    expect(doc.body.classList.contains(GATE_CLASS)).toBe(false);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
  });

  it('enabled=true owned=true removes GATE_CLASS, adds NATIVE_HIDDEN_CLASS', () => {
    const doc = makeDoc([]);
    const result = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true });
    expect(result.gate).toBe(false);
    expect(result.nativeHidden).toBe(true);
    expect(doc.body.classList.contains(GATE_CLASS)).toBe(false);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(true);
  });

  it('enabled=true owned=false adds GATE_CLASS, removes NATIVE_HIDDEN_CLASS', () => {
    const doc = makeDoc([NATIVE_HIDDEN_CLASS]);
    const result = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: false });
    expect(result.gate).toBe(true);
    expect(result.nativeHidden).toBe(false);
    expect(doc.body.classList.contains(GATE_CLASS)).toBe(true);
    expect(doc.body.classList.contains(NATIVE_HIDDEN_CLASS)).toBe(false);
  });

  it('is idempotent: repeated calls converge to same state', () => {
    const doc = makeDoc([]);
    const s1 = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true });
    const s2 = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true });
    expect(s1).toEqual(s2);
    // switch to not-owned then back
    applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: false });
    const s3 = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true });
    expect(s3.gate).toBe(false);
    expect(s3.nativeHidden).toBe(true);
  });

  it('dragging flag does not change class output (informational only)', () => {
    const doc = makeDoc([]);
    const r1 = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true, dragging: true });
    const r2 = applyBallCursorLevel(doc, { ...baseState, enabled: true, owned: true, dragging: false });
    expect(r1.gate).toBe(r2.gate);
    expect(r1.nativeHidden).toBe(r2.nativeHidden);
  });

  it('constants are defined as expected', () => {
    expect(GATE_CLASS).toBe('cursor-gate-off');
    expect(NATIVE_HIDDEN_CLASS).toBe('cursor-native-hidden');
    expect(HIDDEN_CLASS).toBe('cursor-hidden');
    expect(GLYPH_MARKER_ATTR).toBe('data-ny-cursor-glyph');
  });
});
