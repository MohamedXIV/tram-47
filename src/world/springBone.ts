export interface SpringBoneConfig {
  /** Spring stiffness (higher = snappier return to rest). Default: 120 */
  stiffness?: number;
  /** Velocity damping (higher = less oscillation). Default: 14 */
  damping?: number;
  /** Gravity pull along Y (negative = downward). Default: -0.4 */
  gravityY?: number;
  /** Maximum radial offset from anchor in world units. Default: 0.25 */
  maxDisplacement?: number;
}

export interface SpringBoneState {
  offsetX: number;
  offsetY: number;
  velX: number;
  velY: number;
  angleRad: number;
}

/**
 * Pure TypeScript 2D damped-harmonic Spring Bone for secondary animation.
 * Ideal for tarboosh tassels, scarves, coat hems, head follow-through,
 * and swaying 1947 Cairo café lanterns — zero WASM/physics bundle overhead.
 */
export class SpringBone2D {
  private readonly stiffness: number;
  private readonly damping: number;
  private readonly gravityY: number;
  private readonly maxDisplacement: number;

  private offsetX = 0;
  private offsetY = 0;
  private velX = 0;
  private velY = 0;
  private prevAnchorX: number | null = null;
  private prevAnchorY: number | null = null;

  constructor(config: SpringBoneConfig = {}) {
    this.stiffness = config.stiffness ?? 120;
    this.damping = config.damping ?? 14;
    this.gravityY = config.gravityY ?? -0.4;
    this.maxDisplacement = config.maxDisplacement ?? 0.25;
  }

  public reset(anchorX = 0, anchorY = 0): void {
    this.offsetX = 0;
    this.offsetY = 0;
    this.velX = 0;
    this.velY = 0;
    this.prevAnchorX = anchorX;
    this.prevAnchorY = anchorY;
  }

  /**
   * Advances the spring by dt seconds given the parent anchor position
   * and optional external wind force (windX, windY).
   */
  public step(
    dt: number,
    anchorX: number,
    anchorY: number,
    windX = 0,
    windY = 0
  ): SpringBoneState {
    const safeDt = Math.max(0.0001, Math.min(dt, 0.05));

    if (this.prevAnchorX !== null && this.prevAnchorY !== null) {
      // Inertia: when the parent moves right, the trailing bone lags left
      const dx = anchorX - this.prevAnchorX;
      const dy = anchorY - this.prevAnchorY;
      this.offsetX -= dx;
      this.offsetY -= dy;
    }
    this.prevAnchorX = anchorX;
    this.prevAnchorY = anchorY;

    const accX = -this.stiffness * this.offsetX - this.damping * this.velX + windX;
    const accY =
      -this.stiffness * this.offsetY -
      this.damping * this.velY +
      this.gravityY +
      windY;

    this.velX += accX * safeDt;
    this.velY += accY * safeDt;
    this.offsetX += this.velX * safeDt;
    this.offsetY += this.velY * safeDt;

    const dist = Math.hypot(this.offsetX, this.offsetY);
    if (dist > this.maxDisplacement && dist > 0) {
      const scale = this.maxDisplacement / dist;
      this.offsetX *= scale;
      this.offsetY *= scale;
      this.velX *= 0.5;
      this.velY *= 0.5;
    }

    const angleRad = Math.atan2(this.offsetX, Math.max(0.15, -this.offsetY + 0.25));
    return this.getState(angleRad);
  }

  public getState(angleOverride?: number): SpringBoneState {
    const angleRad =
      angleOverride ??
      Math.atan2(this.offsetX, Math.max(0.15, -this.offsetY + 0.25));
    return {
      offsetX: this.offsetX,
      offsetY: this.offsetY,
      velX: this.velX,
      velY: this.velY,
      angleRad,
    };
  }
}

/**
 * Multi-segment chain of SpringBone2D nodes (e.g., long shawl, scarf tail, or hanging rope).
 */
export class SpringChain2D {
  private readonly nodes: SpringBone2D[];
  private readonly segmentLength: number;

  constructor(
    segments: number,
    segmentLength = 0.14,
    config: SpringBoneConfig = {}
  ) {
    this.segmentLength = segmentLength;
    this.nodes = Array.from(
      { length: Math.max(1, segments) },
      () => new SpringBone2D(config)
    );
  }

  public step(
    dt: number,
    rootX: number,
    rootY: number,
    windX = 0,
    windY = 0
  ): Array<{ x: number; y: number; angleRad: number }> {
    const points: Array<{ x: number; y: number; angleRad: number }> = [];
    let parentX = rootX;
    let parentY = rootY;

    for (let i = 0; i < this.nodes.length; i++) {
      const restY = parentY - this.segmentLength;
      const st = this.nodes[i].step(dt, parentX, restY, windX, windY);
      const x = parentX + st.offsetX;
      const y = restY + st.offsetY;
      points.push({ x, y, angleRad: st.angleRad });
      parentX = x;
      parentY = y;
    }
    return points;
  }
}
