import { describe, expect, it } from 'vitest';
import {
  computeSpritesheetUV,
  getNeckAnchorOffset,
  type ModularSpritesheetLayout,
} from '../../src/world/modularCharacterRig';
import { SpringBone2D, SpringChain2D } from '../../src/world/springBone';

describe('D-11 Art Pipeline: Spring Bones & Modular Paper-Doll Math', () => {
  it('applies inertia lag when anchor moves and settles back toward rest', () => {
    const bone = new SpringBone2D({
      stiffness: 140,
      damping: 16,
      gravityY: 0,
      maxDisplacement: 0.3,
    });
    bone.reset(0, 0);

    // Sudden step to the right -> bone should lag to the left (negative offsetX)
    const lagged = bone.step(0.016, 0.2, 0);
    expect(lagged.offsetX).toBeLessThan(0);

    // Hold anchor steady for 1 second -> should converge near zero
    let settled = lagged;
    for (let i = 0; i < 60; i++) {
      settled = bone.step(0.016, 0.2, 0);
    }
    expect(Math.abs(settled.offsetX)).toBeLessThan(0.01);
  });

  it('clamps extreme displacement and propagates wind through a SpringChain2D', () => {
    const chain = new SpringChain2D(3, 0.15, {
      stiffness: 90,
      damping: 10,
      gravityY: -0.4,
      maxDisplacement: 0.2,
    });

    let points = chain.step(0.016, 0, 1.5, 4.0, 0);
    for (let i = 0; i < 20; i++) {
      points = chain.step(0.016, 0, 1.5, 4.0, 0);
    }
    expect(points).toHaveLength(3);
    // Positive wind should push chain tip to the right (+X)
    expect(points[2].x).toBeGreaterThan(0);
  });

  it('computes top-left spritesheet UVs and wraps neck anchors cleanly', () => {
    const topLeft = computeSpritesheetUV(6, 3, 0, 0);
    expect(topLeft.uScale).toBeCloseTo(1 / 6);
    expect(topLeft.vScale).toBeCloseTo(1 / 3);
    expect(topLeft.uOffset).toBeCloseTo(0);
    // Row 0 (top) maps to vOffset = 2/3 in Babylon bottom-left UV space
    expect(topLeft.vOffset).toBeCloseTo(2 / 3);

    const row2Frame3 = computeSpritesheetUV(6, 3, 3, 2);
    expect(row2Frame3.uOffset).toBeCloseTo(3 / 6);
    expect(row2Frame3.vOffset).toBeCloseTo(0);

    const layout: ModularSpritesheetLayout = {
      columns: 6,
      rows: 3,
      animations: {
        idle: { row: 0, frames: 2, fps: 4, neckAnchors: [{ dx: 0, dy: 0 }, { dx: 0, dy: 0.02 }] },
        walk: { row: 1, frames: 4, fps: 8, neckAnchors: [{ dx: 0, dy: 0 }, { dx: 0.01, dy: 0.04 }] },
        talk: { row: 2, frames: 2, fps: 6, neckAnchors: [{ dx: 0, dy: 0.01 }] },
      },
    };
    expect(getNeckAnchorOffset(layout, 'walk', 1)).toEqual({ dx: 0.01, dy: 0.04 });
    expect(getNeckAnchorOffset(layout, 'walk', 3)).toEqual({ dx: 0.01, dy: 0.04 });
  });
});
