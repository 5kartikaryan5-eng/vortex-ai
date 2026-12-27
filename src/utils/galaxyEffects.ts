export interface AsteroidGrain {
  radius: number;
  angle: number;
  speed: number;
  yOffset: number;
  size: number;
  phase: number;
  tint: string;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  tint: string;
}

export interface GravityRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  tintRgb: string;
}

export interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  tintRgb: string;
}

export interface ProjectedPlanet {
  id: string;
  label: string;
  sx: number;
  sy: number;
  radius: number;
}

export interface DistantStarSpec {
  x: number;
  y: number;
  size: number;
  alpha: number;
  tint: string;
}

export function generateDistantStarfield(count = 1800): DistantStarSpec[] {
  const tints = [
    '#FFFFFF',
    '#F8FAFC',
    '#E0F2FE',
    '#BAE6FD',
    '#38BDF8',
    '#FEF3C7',
    '#FDE047',
  ];
  const stars: DistantStarSpec[] = [];
  for (let i = 0; i < count; i++) {
    // Low-discrepancy Halton-like quasi-random distribution for organic, non-grid starfields
    const rx = ((i * 0.61803398875 + (i % 17) * 0.037) % 1 + 1) % 1;
    const ry = ((i * 0.38196601125 + (i % 23) * 0.043) % 1 + 1) % 1;
    const sizeMod = (i * 13) % 12;
    stars.push({
      x: rx,
      y: ry,
      size: sizeMod < 6 ? 0.84 : sizeMod < 10 ? 1.18 : 1.48,
      alpha: 0.6 + ((i * 29) % 100) * 0.004,
      tint: tints[i % tints.length],
    });
  }
  return stars;
}

export function clampNormalized(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

export function computeParallaxCamera(pointerX: number, pointerY: number): {
  tiltX: number;
  tiltZ: number;
  shiftX: number;
  shiftY: number;
} {
  const px = clampNormalized(pointerX);
  const py = clampNormalized(pointerY);
  return {
    tiltX: 0.44 + py * 0.13,
    tiltZ: -0.1 + px * 0.1,
    shiftX: px * 24,
    shiftY: py * 16,
  };
}

export function generateAsteroidBelt(
  count = 210,
  minRadius = 192,
  maxRadius = 216,
): AsteroidGrain[] {
  const tints = [
    'rgba(226, 232, 240, 0.78)',
    'rgba(186, 230, 253, 0.72)',
    'rgba(253, 230, 138, 0.68)',
    'rgba(216, 180, 254, 0.65)',
  ];
  const span = Math.max(4, maxRadius - minRadius);
  const belt: AsteroidGrain[] = [];
  for (let i = 0; i < count; i++) {
    // Mars at 172, Jupiter at 240 -> place asteroid belt cleanly in 192..216 by default
    const t = (i * 0.61803398875) % 1;
    const u = (i * 0.38196601125) % 1;
    belt.push({
      radius: minRadius + t * span,
      angle: (i / count) * Math.PI * 2 + u * 0.35,
      speed: 0.056 + (1 - t) * 0.012,
      yOffset: (u - 0.5) * 12,
      size: 0.75 + ((i * 7) % 11) * 0.1,
      phase: (i * 1.7) % (Math.PI * 2),
      tint: tints[i % tints.length],
    });
  }
  return belt;
}

export function createSparkle(
  x: number,
  y: number,
  vx = 0,
  vy = 0,
  indexSeed = 0,
): SparkleParticle {
  const tints = ['125, 211, 252', '253, 224, 138', '196, 181, 253', '244, 114, 182'];
  return {
    x,
    y,
    vx,
    vy,
    size: 1.6 + (indexSeed % 3) * 0.7,
    life: 0,
    maxLife: 0.65 + (indexSeed % 4) * 0.14,
    tint: tints[Math.abs(indexSeed) % tints.length],
  };
}

export function advanceSparkles(sparkles: SparkleParticle[], dt: number): SparkleParticle[] {
  const next: SparkleParticle[] = [];
  for (let i = 0; i < sparkles.length; i++) {
    const p = sparkles[i];
    const life = p.life + dt;
    if (life >= p.maxLife) continue;
    next.push({
      ...p,
      x: p.x + p.vx * dt,
      y: p.y + p.vy * dt,
      vx: p.vx * 0.96,
      vy: p.vy * 0.96,
      life,
    });
  }
  return next;
}

export function nudgeSparklesFromRipple(
  sparkles: SparkleParticle[],
  rx: number,
  ry: number,
  influenceRadius = 190,
  strength = 120,
): SparkleParticle[] {
  if (sparkles.length === 0) return sparkles;
  return sparkles.map((p) => {
    const dx = p.x - rx;
    const dy = p.y - ry;
    const dist = Math.hypot(dx, dy);
    if (dist > influenceRadius) return p;
    const falloff = 1 - dist / influenceRadius;
    const ux = dist > 0.5 ? dx / dist : 1;
    const uy = dist > 0.5 ? dy / dist : 0;
    const impulse = strength * falloff;
    return {
      ...p,
      vx: p.vx + ux * impulse,
      vy: p.vy + uy * impulse,
    };
  });
}

export function computeRippleDisplacement(
  px: number,
  py: number,
  ripples: GravityRipple[],
): { dx: number; dy: number } {
  let totalDx = 0;
  let totalDy = 0;
  for (let i = 0; i < ripples.length; i++) {
    const rp = ripples[i];
    const vx = px - rp.x;
    const vy = py - rp.y;
    const dist = Math.hypot(vx, vy);
    const bandHalfWidth = 48;
    const deltaFromWavefront = Math.abs(dist - rp.radius);
    if (dist > 1 && deltaFromWavefront < bandHalfWidth) {
      const lifeFade = Math.max(0, 1 - rp.life / rp.maxLife);
      const waveShape = 1 - deltaFromWavefront / bandHalfWidth;
      const push = 16 * waveShape * lifeFade;
      totalDx += (vx / dist) * push;
      totalDy += (vy / dist) * push;
    }
  }
  return { dx: totalDx, dy: totalDy };
}

export function createGravityRipple(
  x: number,
  y: number,
  maxRadius = 175,
  tintRgb = '103, 232, 249',
): GravityRipple {
  return {
    x,
    y,
    radius: 6,
    maxRadius,
    life: 0,
    maxLife: 1.15,
    tintRgb,
  };
}

export function advanceRipples(ripples: GravityRipple[], dt: number): GravityRipple[] {
  const next: GravityRipple[] = [];
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    const life = r.life + dt;
    if (life >= r.maxLife) continue;
    const progress = life / r.maxLife;
    const eased = 1 - Math.pow(1 - progress, 3);
    next.push({
      ...r,
      life,
      radius: 6 + (r.maxRadius - 6) * eased,
    });
  }
  return next;
}

export function createShootingStar(width: number, height: number, seed = Math.random()): ShootingStar {
  const startFromLeft = seed < 0.65;
  const x = startFromLeft ? width * (0.08 + seed * 0.55) : width * (0.45 + (seed - 0.5) * 0.45);
  const y = height * (0.04 + ((seed * 7.3) % 1) * 0.34);
  const speed = 520 + ((seed * 13) % 1) * 260;
  const angle = startFromLeft ? 0.46 + (seed % 0.16) : Math.PI - 0.48 - (seed % 0.14);
  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    length: 85 + ((seed * 19) % 1) * 55,
    life: 0,
    maxLife: 0.95 + ((seed * 5) % 1) * 0.35,
    tintRgb: seed > 0.5 ? '186, 230, 253' : '254, 243, 199',
  };
}

export function advanceShootingStars(stars: ShootingStar[], dt: number): ShootingStar[] {
  const next: ShootingStar[] = [];
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const life = s.life + dt;
    if (life >= s.maxLife) continue;
    next.push({
      ...s,
      x: s.x + s.vx * dt,
      y: s.y + s.vy * dt,
      life,
    });
  }
  return next;
}

export function findHoveredPlanet(
  pointerX: number,
  pointerY: number,
  planets: ProjectedPlanet[],
): ProjectedPlanet | null {
  if (!Number.isFinite(pointerX) || !Number.isFinite(pointerY) || pointerX < 0 || pointerY < 0) {
    return null;
  }
  let best: ProjectedPlanet | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const hitRadius = Math.max(24, p.radius * 2.35);
    const dist = Math.hypot(pointerX - p.sx, pointerY - p.sy);
    if (dist <= hitRadius && dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}

/**
 * Caps device pixel ratio to keep the 3D Solar System crisp while maintaining
 * silky-smooth 60fps performance on mobile phones (max 1.5x) and laptops (max 2x).
 */
export function computeOptimalCanvasDpr(rawDpr: number, viewportWidth: number): number {
  const safeDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  const maxDpr = Number.isFinite(viewportWidth) && viewportWidth < 768 ? 1.5 : 2;
  return Math.min(maxDpr, Math.max(1, safeDpr));
}
