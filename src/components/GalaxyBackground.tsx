import { useEffect, useRef, useState } from 'react';
import {
  advanceRipples,
  advanceShootingStars,
  advanceSparkles,
  computeOptimalCanvasDpr,
  computeParallaxCamera,
  computeRippleDisplacement,
  createGravityRipple,
  createShootingStar,
  createSparkle,
  findHoveredPlanet,
  generateAsteroidBelt,
  generateDistantStarfield,
  nudgeSparklesFromRipple,
  type GravityRipple,
  type ProjectedPlanet,
  type ShootingStar,
  type SparkleParticle,
} from '../utils/galaxyEffects';

interface GalaxyBackgroundProps {
  isActive: boolean;
}

interface Star {
  x: number;
  y: number;
  size: number;
  baseAlpha: number;
  twinkleSpeed: number;
  driftX: number;
  driftY: number;
  phase: number;
  depth: number;
  hasSpikes: boolean;
  tint: string;
}

interface DustMote {
  x: number;
  y: number;
  size: number;
  driftX: number;
  driftY: number;
  phase: number;
  pulseSpeed: number;
  tone: 'cyan' | 'amber' | 'white';
}

interface PlanetDef {
  id:
    | 'mercury'
    | 'venus'
    | 'earth'
    | 'mars'
    | 'jupiter'
    | 'saturn'
    | 'uranus'
    | 'neptune';
  label: string;
  orbitRadius: number;
  orbitSpeed: number;
  initialAngle: number;
  inclination: number;
  radius: number;
  litColor: string;
  coreColor: string;
  shadowColor: string;
  auraColor: string;
  rimColor: string;
  trailRgb: string;
  trailArc: number;
  hasRing?: boolean;
  hasTiltedIceRing?: boolean;
  hasMoon?: boolean;
  bands?: string[];
}

const PLANETS: PlanetDef[] = [
  {
    id: 'mercury',
    label: 'Mercury • Swift World',
    orbitRadius: 64,
    orbitSpeed: 0.22,
    initialAngle: 0.72,
    inclination: 0.06,
    radius: 4.2,
    litColor: '#F8FAFC',
    coreColor: '#CBD5E1',
    shadowColor: '#1E293B',
    auraColor: 'rgba(241, 245, 249, 0.22)',
    rimColor: 'rgba(255, 255, 255, 0.86)',
    trailRgb: '226, 232, 240',
    trailArc: 0.4,
  },
  {
    id: 'venus',
    label: 'Venus • Shrouded Amber',
    orbitRadius: 96,
    orbitSpeed: 0.148,
    initialAngle: 2.35,
    inclination: -0.04,
    radius: 6.9,
    litColor: '#FFFBEB',
    coreColor: '#F59E0B',
    shadowColor: '#361E07',
    auraColor: 'rgba(253, 224, 71, 0.24)',
    rimColor: 'rgba(254, 240, 138, 0.90)',
    trailRgb: '253, 224, 71',
    trailArc: 0.42,
  },
  {
    id: 'earth',
    label: 'Earth • Living Oasis',
    orbitRadius: 134,
    orbitSpeed: 0.106,
    initialAngle: 4.55,
    inclination: 0.03,
    radius: 8.6,
    litColor: '#E0F2FE',
    coreColor: '#0EA5E9',
    shadowColor: '#062038',
    auraColor: 'rgba(56, 189, 248, 0.34)',
    rimColor: 'rgba(125, 211, 252, 0.96)',
    trailRgb: '56, 189, 248',
    trailArc: 0.44,
    hasMoon: true,
  },
  {
    id: 'mars',
    label: 'Mars • Crimson World',
    orbitRadius: 172,
    orbitSpeed: 0.08,
    initialAngle: 1.45,
    inclination: 0.05,
    radius: 6.1,
    litColor: '#FED7AA',
    coreColor: '#EA580C',
    shadowColor: '#2E0C06',
    auraColor: 'rgba(251, 146, 60, 0.26)',
    rimColor: 'rgba(253, 186, 116, 0.88)',
    trailRgb: '251, 146, 120',
    trailArc: 0.38,
  },
  {
    id: 'jupiter',
    label: 'Jupiter • Gas Giant',
    orbitRadius: 240,
    orbitSpeed: 0.05,
    initialAngle: 5.55,
    inclination: -0.04,
    radius: 15.0,
    litColor: '#FFF8EB',
    coreColor: '#E09F67',
    shadowColor: '#2B180B',
    auraColor: 'rgba(253, 224, 172, 0.24)',
    rimColor: 'rgba(254, 243, 199, 0.84)',
    trailRgb: '251, 211, 141',
    trailArc: 0.34,
    bands: ['#FFF8EB', '#D97736', '#FEF3C7', '#B4532A', '#FDE68A', '#C2612E', '#F3D5A5'],
  },
  {
    id: 'saturn',
    label: 'Saturn • Ringed Giant',
    orbitRadius: 306,
    orbitSpeed: 0.036,
    initialAngle: 3.12,
    inclination: 0.055,
    radius: 12.2,
    litColor: '#FFFBEB',
    coreColor: '#E5B869',
    shadowColor: '#281F10',
    auraColor: 'rgba(125, 211, 252, 0.22)',
    rimColor: 'rgba(224, 242, 254, 0.90)',
    trailRgb: '125, 211, 252',
    trailArc: 0.32,
    hasRing: true,
    bands: ['#FFF3CC', '#E0B263', '#FEF0C7', '#C7964A', '#F6DA99'],
  },
  {
    id: 'uranus',
    label: 'Uranus • Ice Giant',
    orbitRadius: 364,
    orbitSpeed: 0.025,
    initialAngle: 0.48,
    inclination: -0.045,
    radius: 9.4,
    litColor: '#F0FDFA',
    coreColor: '#06B6D4',
    shadowColor: '#083344',
    auraColor: 'rgba(103, 232, 249, 0.26)',
    rimColor: 'rgba(165, 243, 252, 0.92)',
    trailRgb: '103, 232, 249',
    trailArc: 0.28,
    hasTiltedIceRing: true,
    bands: ['#E0F2FE', '#67E8F9', '#06B6D4', '#A5F3FC'],
  },
  {
    id: 'neptune',
    label: 'Neptune • Deep Azure',
    orbitRadius: 418,
    orbitSpeed: 0.018,
    initialAngle: 4.02,
    inclination: 0.035,
    radius: 9.0,
    litColor: '#DBEAFE',
    coreColor: '#2563EB',
    shadowColor: '#091540',
    auraColor: 'rgba(96, 165, 250, 0.30)',
    rimColor: 'rgba(191, 219, 254, 0.94)',
    trailRgb: '96, 165, 250',
    trailArc: 0.26,
    bands: ['#BFDBFE', '#3B82F6', '#1D4ED8', '#60A5FA'],
  },
];

const INTERACTIVE_UI_SELECTOR =
  'button, a, input, textarea, select, [role="button"], [role="tab"], .vortex-chat-card-3d, .vortex-user-card-3d, aside, header, footer';

export function GalaxyBackground({ isActive }: GalaxyBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(isActive);

  useEffect(() => {
    if (isActive) {
      setIsRunning(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsRunning(false);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [isActive]);

  useEffect(() => {
    if (!isRunning) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = computeOptimalCanvasDpr(window.devicePixelRatio || 1, width);

    // Pre-baked 645 full-Retina-DPR bright pinpoint stars (30% fewer stars, crisp clarity)
    const distantStarSpecs = generateDistantStarfield(645);
    const distantStarCanvas = document.createElement('canvas');
    let starPadW = 0;
    let starPadH = 0;

    const rebuildDistantStarLayer = (w: number, h: number, currentDpr: number) => {
      starPadW = Math.max(400, Math.ceil(w * 1.12));
      starPadH = Math.max(400, Math.ceil(h * 1.12));
      distantStarCanvas.width = Math.round(starPadW * currentDpr);
      distantStarCanvas.height = Math.round(starPadH * currentDpr);
      const dctx = distantStarCanvas.getContext('2d');
      if (!dctx) return;
      dctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      dctx.clearRect(0, 0, starPadW, starPadH);
      for (let i = 0; i < distantStarSpecs.length; i++) {
        const s = distantStarSpecs[i];
        const sx = s.x * starPadW;
        const sy = s.y * starPadH;
        dctx.globalAlpha = Math.min(0.9, s.alpha * 0.85);
        dctx.fillStyle = s.tint;
        dctx.beginPath();
        dctx.arc(sx, sy, s.size * 0.58, 0, Math.PI * 2);
        dctx.fill();
      }
      dctx.globalAlpha = 1;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = computeOptimalCanvasDpr(window.devicePixelRatio || 1, width);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      rebuildDistantStarLayer(width, height, dpr);
    };
    resize();

    const createRadialSprite = (size: number, stops: Array<[number, string]>) => {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (octx) {
        const half = size * 0.5;
        const grad = octx.createRadialGradient(half, half, 0, half, half, half);
        for (const [offset, color] of stops) {
          grad.addColorStop(offset, color);
        }
        octx.fillStyle = grad;
        octx.fillRect(0, 0, size, size);
      }
      return off;
    };

    // Ultra-sharp 768x768 Spiral Galaxies with radiant cores, vivid spiral arms & ~1,400 crisp arm stars
    const createHdSpiralGalaxy = (
      coreCenter: string,
      coreHalo: string,
      armGlow: string,
      starPrimary: string,
      starWarm: string,
      armsCount: 2 | 4,
    ) => {
      const size = 768;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const gctx = off.getContext('2d');
      if (!gctx) return off;

      const half = size * 0.5;
      gctx.translate(half, half);
      gctx.globalCompositeOperation = 'lighter';

      // Tightly confined galactic halo (rich color, zero muddy full-screen wash)
      const halo = gctx.createRadialGradient(0, 0, 3, 0, 0, half * 0.72);
      halo.addColorStop(0, coreCenter);
      halo.addColorStop(0.09, coreHalo);
      halo.addColorStop(0.32, armGlow.replace(/[\d.]+\)$/, '0.095)'));
      halo.addColorStop(0.68, armGlow.replace(/[\d.]+\)$/, '0.025)'));
      halo.addColorStop(1, 'rgba(3, 5, 9, 0)');
      gctx.fillStyle = halo;
      gctx.beginPath();
      gctx.arc(0, 0, half * 0.72, 0, Math.PI * 2);
      gctx.fill();

      // Brilliant, tight galactic nucleus
      const core = gctx.createRadialGradient(0, 0, 0, 0, 0, 34);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.3, coreCenter);
      core.addColorStop(0.7, coreHalo);
      core.addColorStop(1, 'rgba(3, 5, 9, 0)');
      gctx.fillStyle = core;
      gctx.beginPath();
      gctx.arc(0, 0, 34, 0, Math.PI * 2);
      gctx.fill();

      // Vivid logarithmic spiral arms with crisp dark dust lanes & glittering star clusters
      for (let arm = 0; arm < armsCount; arm++) {
        const baseOffset = (arm / armsCount) * Math.PI * 2;
        const isMainArm = arm % 2 === 0 || armsCount === 2;
        const maxSteps = isMainArm ? 128 : 96;

        for (let step = 0; step < maxSteps; step++) {
          const t = step / maxSteps;
          const theta = baseOffset + t * 3.95;
          const r = 14 + Math.pow(t, 1.07) * (half * 0.85);
          const sx = Math.cos(theta) * r;
          const sy = Math.sin(theta) * r;
          const fade = (1 - t * 0.88) * (isMainArm ? 0.16 : 0.09);

          const spineR = 4.8 + t * 10.5;
          const sg = gctx.createRadialGradient(sx, sy, 0, sx, sy, spineR);
          sg.addColorStop(0, armGlow.replace(/[\d.]+\)$/, `${fade.toFixed(3)})`));
          sg.addColorStop(1, 'rgba(3, 5, 9, 0)');
          gctx.fillStyle = sg;
          gctx.beginPath();
          gctx.arc(sx, sy, spineR, 0, Math.PI * 2);
          gctx.fill();

          const starsPerStep = isMainArm ? 4 : 3;
          for (let k = 0; k < starsPerStep; k++) {
            const hash = Math.sin((arm + 1) * 127.1 + step * 311.7 + k * 74.7) * 43758.5453;
            const frac = hash - Math.floor(hash);
            const hash2 = Math.sin((arm + 3) * 269.5 + step * 183.3 + k * 91.1) * 29432.12;
            const frac2 = hash2 - Math.floor(hash2);

            const spread = (frac - 0.5) * (7 + t * 24);
            const perpAngle = theta + Math.PI * 0.5;
            const px = sx + Math.cos(perpAngle) * spread;
            const py = sy + Math.sin(perpAngle) * spread;
            const starSize = frac2 > 0.84 ? 2.1 : frac2 > 0.44 ? 1.45 : 0.98;
            const starAlpha = (1 - t * 0.55) * (0.48 + frac2 * 0.52);

            gctx.globalAlpha = starAlpha;
            gctx.fillStyle = frac2 > 0.7 ? '#FFFFFF' : frac > 0.4 ? starPrimary : starWarm;
            gctx.beginPath();
            gctx.arc(px, py, starSize * 0.52, 0, Math.PI * 2);
            gctx.fill();
          }
        }
      }
      gctx.globalAlpha = 1;
      return off;
    };

    const hdGalaxyCyanGold = createHdSpiralGalaxy(
      'rgba(255, 251, 235, 0.98)',
      'rgba(253, 224, 71, 0.56)',
      'rgba(56, 189, 248, 0.56)',
      '#7DD3FC',
      '#FDE047',
      4,
    );
    const hdGalaxySapphireViolet = createHdSpiralGalaxy(
      'rgba(248, 250, 252, 0.96)',
      'rgba(216, 180, 254, 0.52)',
      'rgba(129, 140, 248, 0.54)',
      '#A5B4FC',
      '#F0ABFC',
      4,
    );
    const hdGalaxyGoldenCore = createHdSpiralGalaxy(
      'rgba(254, 249, 195, 0.96)',
      'rgba(251, 191, 36, 0.54)',
      'rgba(34, 211, 238, 0.48)',
      '#FCD34D',
      '#7DD3FC',
      2,
    );

    // Luminous, silky golden-amber solar atmospheric halos (slightly brighter without harsh glare)
    const solarOuterMistSprite = createRadialSprite(256, [
      [0, 'rgba(251, 191, 36, 0.33)'],
      [0.34, 'rgba(245, 158, 11, 0.145)'],
      [0.68, 'rgba(180, 83, 9, 0.044)'],
      [1, 'rgba(3, 5, 9, 0)'],
    ]);
    const solarInnerGoldSprite = createRadialSprite(256, [
      [0, 'rgba(254, 249, 195, 0.84)'],
      [0.36, 'rgba(253, 224, 71, 0.42)'],
      [0.74, 'rgba(245, 158, 11, 0.12)'],
      [1, 'rgba(3, 5, 9, 0)'],
    ]);

    // Subtle pinpoint starlight spark sprites (delicate glow, never over-bloomed)
    const sparkWhiteSprite = createRadialSprite(24, [
      [0, 'rgba(255, 255, 255, 0.88)'],
      [0.2, 'rgba(226, 232, 240, 0.36)'],
      [0.5, 'rgba(148, 163, 184, 0.06)'],
      [1, 'rgba(4, 4, 6, 0)'],
    ]);
    const sparkCyanSprite = createRadialSprite(24, [
      [0, 'rgba(240, 249, 255, 0.88)'],
      [0.2, 'rgba(147, 197, 253, 0.36)'],
      [0.5, 'rgba(59, 130, 246, 0.07)'],
      [1, 'rgba(4, 4, 6, 0)'],
    ]);
    const sparkGoldSprite = createRadialSprite(24, [
      [0, 'rgba(255, 251, 235, 0.88)'],
      [0.2, 'rgba(253, 230, 138, 0.36)'],
      [0.5, 'rgba(245, 158, 11, 0.07)'],
      [1, 'rgba(4, 4, 6, 0)'],
    ]);
    // Pre-baked 280x280 glowing cosmic gas nebula generator (multi-lobe luminous gas filaments)
    const createGlowingGasNebula = (
      primaryRgb: string,
      secondaryRgb: string,
      highlightRgb: string,
      seedOffset: number,
    ) => {
      const size = 280;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const nctx = off.getContext('2d');
      if (!nctx) return off;

      const half = size * 0.5;
      nctx.translate(half, half);
      nctx.globalCompositeOperation = 'lighter';

      // Soft outer gas envelope
      const outer = nctx.createRadialGradient(0, 0, 8, 0, 0, half * 0.94);
      outer.addColorStop(0, `rgba(${primaryRgb}, 0.14)`);
      outer.addColorStop(0.42, `rgba(${secondaryRgb}, 0.085)`);
      outer.addColorStop(0.75, `rgba(${primaryRgb}, 0.028)`);
      outer.addColorStop(1, 'rgba(4, 4, 6, 0)');
      nctx.fillStyle = outer;
      nctx.beginPath();
      nctx.arc(0, 0, half * 0.94, 0, Math.PI * 2);
      nctx.fill();

      // Overlapping glowing gas plumes / wisps
      for (let i = 0; i < 6; i++) {
        const ang = seedOffset + i * 1.08;
        const dist = 16 + (i % 3) * 20;
        const lx = Math.cos(ang) * dist;
        const ly = Math.sin(ang) * dist * 0.72;
        const plumeR = 44 + (i % 3) * 22;
        const plume = nctx.createRadialGradient(lx, ly, 2, lx, ly, plumeR);
        const rgb = i % 2 === 0 ? secondaryRgb : primaryRgb;
        plume.addColorStop(0, `rgba(${highlightRgb}, 0.12)`);
        plume.addColorStop(0.4, `rgba(${rgb}, 0.095)`);
        plume.addColorStop(1, 'rgba(4, 4, 6, 0)');
        nctx.fillStyle = plume;
        nctx.beginPath();
        nctx.arc(lx, ly, plumeR, 0, Math.PI * 2);
        nctx.fill();
      }
      return off;
    };

    const glowingGasNebulaA = createGlowingGasNebula(
      '37, 99, 235',
      '56, 189, 248',
      '147, 197, 253',
      0.4,
    );
    const glowingGasNebulaB = createGlowingGasNebula(
      '109, 40, 217',
      '59, 130, 246',
      '196, 181, 253',
      2.1,
    );

    // High-res sharp solar corona ray sprites
    const createCoronaRaySprite = (
      size: number,
      rayCount: number,
      halfSpread: number,
      innerColor: string,
    ) => {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (octx) {
        const half = size * 0.5;
        octx.translate(half, half);
        octx.globalCompositeOperation = 'lighter';
        for (let r = 0; r < rayCount; r++) {
          const angle = (r / rayCount) * Math.PI * 2;
          const lenFactor = 0.76 + 0.24 * Math.sin(r * 2.1);
          const rayLen = half * lenFactor;
          const grad = octx.createRadialGradient(0, 0, half * 0.16, 0, 0, rayLen);
          grad.addColorStop(0, innerColor);
          grad.addColorStop(0.45, 'rgba(217, 119, 6, 0.032)');
          grad.addColorStop(1, 'rgba(3, 5, 9, 0)');
          octx.fillStyle = grad;
          octx.beginPath();
          octx.moveTo(0, 0);
          octx.lineTo(Math.cos(angle - halfSpread) * rayLen, Math.sin(angle - halfSpread) * rayLen);
          octx.lineTo(Math.cos(angle + halfSpread) * rayLen, Math.sin(angle + halfSpread) * rayLen);
          octx.closePath();
          octx.fill();
        }
      }
      return off;
    };

    const coronaOuterSprite = createCoronaRaySprite(512, 16, 0.068, 'rgba(253, 224, 71, 0.26)');
    const coronaInnerSprite = createCoronaRaySprite(512, 12, 0.085, 'rgba(251, 146, 60, 0.19)');

    // Layer 2: 120 crisp twinkling stars with gentle drift & delicate pinpoints (no harsh over-glow)
    const LIVE_STAR_COUNT = 120;
    const starTints = ['#FFFFFF', '#F8FAFC', '#E0F2FE', '#BAE6FD', '#FEF3C7', '#FDE68A'];
    const liveStars: Star[] = Array.from({ length: LIVE_STAR_COUNT }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      size: i < 82 ? 0.85 + Math.random() * 0.45 : i < 110 ? 1.25 + Math.random() * 0.4 : 1.65 + Math.random() * 0.42,
      baseAlpha: i < 82 ? 0.55 + Math.random() * 0.3 : 0.74 + Math.random() * 0.2,
      twinkleSpeed: 1.0 + Math.random() * 1.8,
      driftX: 0.0022 + Math.random() * 0.0038,
      driftY: (Math.random() - 0.5) * 0.0022,
      phase: Math.random() * Math.PI * 2,
      depth: i < 82 ? 0.82 : 1.32,
      hasSpikes: i >= 112,
      tint: starTints[i % starTints.length],
    }));

    // Layer 3: 24 gentle drifting micro-starlight sparks nudged by gravitational ripples
    const DUST_COUNT = 24;
    const dustMotes: DustMote[] = Array.from({ length: DUST_COUNT }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      size: 2.2 + Math.random() * 2.6,
      driftX: 0.0055 + Math.random() * 0.0075,
      driftY: -0.0035 + Math.random() * 0.0045,
      phase: Math.random() * Math.PI * 2,
      pulseSpeed: 0.65 + Math.random() * 0.9,
      tone: i % 3 === 0 ? 'cyan' : i % 3 === 1 ? 'white' : 'amber',
    }));

    // Crisp twinkling asteroid / stardust belt between Mars (172) and Jupiter (240)
    const asteroidBelt = generateAsteroidBelt(210, 192, 216);

    let sparkles: SparkleParticle[] = [];
    let ripples: GravityRipple[] = [];
    let shootingStars: ShootingStar[] = [];
    let nextShootingStarDelay = 1.1;
    let sparkleSeed = 0;
    let lastTrailX = -999;
    let lastTrailY = -999;

    let pointerScreenX = -1;
    let pointerScreenY = -1;
    let hoveredPlanetId = '';

    type QueueItem = {
      kind: 0 | 1;
      zRot: number;
      sx: number;
      sy: number;
      size: number;
      planetIndex: number;
      angle: number;
    };

    const drawQueue: QueueItem[] = Array.from({ length: 1 + PLANETS.length }, () => ({
      kind: 0,
      zRot: 0,
      sx: 0,
      sy: 0,
      size: 0,
      planetIndex: -1,
      angle: 0,
    }));

    const projectedPlanets: ProjectedPlanet[] = PLANETS.map((p) => ({
      id: p.id,
      label: p.label,
      sx: 0,
      sy: 0,
      radius: p.radius,
    }));

    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerX = 0;
    let pointerY = 0;

    const emitTrailSparkle = (clientX: number, clientY: number) => {
      if (prefersReducedMotion || !isActive) return;
      const dx = clientX - lastTrailX;
      const dy = clientY - lastTrailY;
      if (Math.hypot(dx, dy) < 10) return;
      lastTrailX = clientX;
      lastTrailY = clientY;
      sparkleSeed += 1;
      const vx = (Math.random() - 0.5) * 26 - dx * 0.25;
      const vy = (Math.random() - 0.5) * 26 - dy * 0.25;
      sparkles.push(createSparkle(clientX, clientY, vx, vy, sparkleSeed));
      if (sparkles.length > 100) {
        sparkles = sparkles.slice(sparkles.length - 100);
      }
    };

    const updatePointerCoords = (clientX: number, clientY: number, isOpenSpace: boolean) => {
      if (width <= 0 || height <= 0) return;
      pointerTargetX = (clientX / width - 0.5) * 2;
      pointerTargetY = (clientY / height - 0.5) * 2;
      if (isOpenSpace) {
        pointerScreenX = clientX;
        pointerScreenY = clientY;
      } else {
        pointerScreenX = -1;
        pointerScreenY = -1;
      }
      emitTrailSparkle(clientX, clientY);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const isOverUi = Boolean(target && target.closest(INTERACTIVE_UI_SELECTOR));
      updatePointerCoords(e.clientX, e.clientY, !isOverUi);
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      const target = e.target as HTMLElement | null;
      const isOverUi = Boolean(target && target.closest(INTERACTIVE_UI_SELECTOR));
      updatePointerCoords(touch.clientX, touch.clientY, !isOverUi);
    };

    const handlePointerLeave = () => {
      pointerScreenX = -1;
      pointerScreenY = -1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion || !isActive) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest(INTERACTIVE_UI_SELECTOR)) {
        return;
      }
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
      ripples.push(createGravityRipple(e.clientX, e.clientY, 175, '103, 232, 249'));
      ripples.push(createGravityRipple(e.clientX, e.clientY, 110, '186, 230, 253'));
      if (ripples.length > 10) {
        ripples = ripples.slice(ripples.length - 10);
      }
      sparkles = nudgeSparklesFromRipple(sparkles, e.clientX, e.clientY, 195, 130);
      for (let i = 0; i < 10; i++) {
        sparkleSeed += 1;
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.35;
        const spd = 30 + Math.random() * 46;
        sparkles.push(
          createSparkle(e.clientX, e.clientY, Math.cos(a) * spd, Math.sin(a) * spd, sparkleSeed),
        );
      }
      if (sparkles.length > 110) {
        sparkles = sparkles.slice(sparkles.length - 110);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    // Brilliant, razor-sharp multi-layered Saturn crystalline rings with distinct Cassini Division gap
    const drawSaturnRingsHalf = (
      px: number,
      py: number,
      rPx: number,
      startAngle: number,
      endAngle: number,
      isFront: boolean,
      timeSec: number,
    ) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.34);

      const alphaBoost = isFront ? 1.15 : 0.88;

      // Crisp outer F-ring hairline
      ctx.beginPath();
      ctx.ellipse(0, 0, rPx * 2.58, rPx * 0.68, 0, startAngle, endAngle);
      ctx.strokeStyle = `rgba(240, 249, 255, ${Math.min(0.95, 0.56 * alphaBoost).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.85, rPx * 0.065);
      ctx.stroke();

      // Brilliant translucent ice-cyan A-ring
      ctx.beginPath();
      ctx.ellipse(0, 0, rPx * 2.36, rPx * 0.62, 0, startAngle, endAngle);
      ctx.strokeStyle = `rgba(186, 230, 253, ${Math.min(0.96, 0.78 * alphaBoost).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.3, rPx * 0.17);
      ctx.stroke();

      // Distinct dark Cassini Division separation (clean unstroked gap between 2.20 and 1.98)

      // Luminous sapphire-diamond B-ring
      ctx.beginPath();
      ctx.ellipse(0, 0, rPx * 1.88, rPx * 0.49, 0, startAngle, endAngle);
      ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.98, 0.86 * alphaBoost).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, rPx * 0.21);
      ctx.stroke();

      // Warm golden-pearl inner C-ring
      ctx.beginPath();
      ctx.ellipse(0, 0, rPx * 1.54, rPx * 0.40, 0, startAngle, endAngle);
      ctx.strokeStyle = `rgba(253, 224, 71, ${Math.min(0.92, 0.54 * alphaBoost).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.95, rPx * 0.11);
      ctx.stroke();

      // Crisp ice-crystal glints on front ring arc
      if (isFront) {
        ctx.globalCompositeOperation = 'lighter';
        for (let g = 0; g < 4; g++) {
          const ga = 0.35 + g * 0.82 + Math.sin(timeSec * 0.6 + g) * 0.05;
          const gx = Math.cos(ga) * rPx * 1.96;
          const gy = Math.sin(ga) * rPx * 0.51;
          const glintAlpha = 0.5 + 0.45 * Math.sin(timeSec * 2.2 + g * 2.1);
          ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(gx, gy, Math.max(0.85, rPx * 0.085), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.restore();
    };

    const drawUranusRing = (px: number, py: number, rPx: number, isFront: boolean) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(1.18);
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        rPx * 1.88,
        rPx * 0.4,
        0,
        isFront ? 0 : Math.PI,
        isFront ? Math.PI : Math.PI * 2,
      );
      ctx.strokeStyle = isFront ? 'rgba(186, 230, 253, 0.74)' : 'rgba(186, 230, 253, 0.38)';
      ctx.lineWidth = Math.max(0.95, rPx * 0.095);
      ctx.stroke();
      ctx.restore();
    };

    const drawPlanetBody = (
      planet: PlanetDef,
      px: number,
      py: number,
      rPx: number,
      cx: number,
      cy: number,
      timeSec: number,
      isHovered: boolean,
    ) => {
      const toSunX = cx - px;
      const toSunY = cy - py;
      const toSunLen = Math.hypot(toSunX, toSunY) || 1;
      const ux = toSunX / toSunLen;
      const uy = toSunY / toSunLen;
      const sunAngle = Math.atan2(uy, ux);

      // Subtle, tight jewel-like rim aura (never blurry haze)
      ctx.globalCompositeOperation = 'lighter';
      const auraRadius = rPx * (isHovered ? 2.4 : 1.75);
      const aura = ctx.createRadialGradient(px, py, rPx * 0.72, px, py, auraRadius);
      aura.addColorStop(0, isHovered ? planet.rimColor : planet.auraColor);
      aura.addColorStop(0.55, planet.auraColor.replace(/[\d.]+\)$/, isHovered ? '0.14)' : '0.05)'));
      aura.addColorStop(1, 'rgba(3, 5, 9, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(px, py, auraRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      if (planet.hasRing) {
        drawSaturnRingsHalf(px, py, rPx, Math.PI, Math.PI * 2, false, timeSec);
      }
      if (planet.hasTiltedIceRing) {
        drawUranusRing(px, py, rPx, false);
      }

      // Clipped crisp HD spherical planet surface
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, rPx, 0, Math.PI * 2);
      ctx.clip();

      const sphereGrad = ctx.createRadialGradient(
        px + ux * rPx * 0.42,
        py + uy * rPx * 0.42,
        rPx * 0.08,
        px,
        py,
        rPx * 1.04,
      );
      sphereGrad.addColorStop(0, planet.litColor);
      sphereGrad.addColorStop(0.52, planet.coreColor);
      sphereGrad.addColorStop(1, planet.shadowColor);
      ctx.fillStyle = sphereGrad;
      ctx.fillRect(px - rPx - 1, py - rPx - 1, rPx * 2 + 2, rPx * 2 + 2);

      if (planet.id === 'earth') {
        const shift = Math.sin(timeSec * 0.16) * rPx * 0.25;
        // Vibrant emerald continents over sapphire oceans
        ctx.fillStyle = 'rgba(52, 211, 153, 0.88)';
        ctx.beginPath();
        ctx.ellipse(
          px - rPx * 0.24 + shift,
          py - rPx * 0.12,
          rPx * 0.33,
          rPx * 0.22,
          0.38,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        ctx.fillStyle = 'rgba(16, 185, 129, 0.84)';
        ctx.beginPath();
        ctx.ellipse(
          px + rPx * 0.28 + shift * 0.7,
          py + rPx * 0.16,
          rPx * 0.26,
          rPx * 0.28,
          -0.3,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Bright swirling cloud wisps
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = Math.max(0.85, rPx * 0.1);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(px + shift * 0.5, py - rPx * 0.1, rPx * 0.56, 0.2, 1.55);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px - shift * 0.35, py + rPx * 0.24, rPx * 0.42, 3.2, 4.3);
        ctx.stroke();

        // Crisp polar ice cap
        ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.beginPath();
        ctx.ellipse(
          px + shift * 0.35,
          py - rPx * 0.78,
          rPx * 0.45,
          rPx * 0.13,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      } else if (planet.id === 'mars') {
        // Rich dark basalt albedo patches + bright white polar ice cap
        ctx.fillStyle = 'rgba(124, 45, 18, 0.56)';
        ctx.beginPath();
        ctx.ellipse(px - rPx * 0.18, py + rPx * 0.1, rPx * 0.32, rPx * 0.18, 0.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 251, 235, 0.78)';
        ctx.beginPath();
        ctx.ellipse(px, py - rPx * 0.82, rPx * 0.34, rPx * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (planet.bands && planet.bands.length > 0) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(planet.id === 'saturn' ? -0.34 : planet.id === 'uranus' ? 1.18 : -0.1);
        const bandH = (rPx * 2) / planet.bands.length;
        for (let b = 0; b < planet.bands.length; b++) {
          ctx.fillStyle = planet.bands[b];
          ctx.globalAlpha = planet.id === 'neptune' ? 0.56 : 0.78;
          ctx.fillRect(-rPx * 1.1, -rPx + b * bandH, rPx * 2.2, bandH * 0.86);
        }
        if (planet.id === 'jupiter') {
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.ellipse(rPx * 0.22, rPx * 0.24, rPx * 0.25, rPx * 0.145, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(254, 243, 199, 0.65)';
          ctx.lineWidth = Math.max(0.7, rPx * 0.045);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // Crisp 3D day/night terminator shadow (rich contrast without crushing shadowed limb)
      const terminator = ctx.createLinearGradient(
        px + ux * rPx * 0.95,
        py + uy * rPx * 0.95,
        px - ux * rPx * 0.95,
        py - uy * rPx * 0.95,
      );
      terminator.addColorStop(0, 'rgba(255, 251, 235, 0.18)');
      terminator.addColorStop(0.45, 'rgba(3, 5, 9, 0.02)');
      terminator.addColorStop(0.74, 'rgba(3, 5, 9, 0.54)');
      terminator.addColorStop(1, 'rgba(2, 4, 8, 0.82)');
      ctx.fillStyle = terminator;
      ctx.fillRect(px - rPx - 1, py - rPx - 1, rPx * 2 + 2, rPx * 2 + 2);

      ctx.restore();

      // Razor-sharp atmospheric rim-light crescent
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1, rPx - 0.5), sunAngle - 0.95, sunAngle + 0.95);
      ctx.strokeStyle = planet.rimColor;
      ctx.lineWidth = Math.max(0.95, rPx * (isHovered ? 0.18 : 0.11));
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      if (planet.hasRing) {
        drawSaturnRingsHalf(px, py, rPx, 0, Math.PI, true, timeSec);
      }
      if (planet.hasTiltedIceRing) {
        drawUranusRing(px, py, rPx, true);
      }

      if (planet.hasMoon) {
        const moonAngle = timeSec * 0.85;
        const moonDist = rPx * 2.2;
        const mx = px + Math.cos(moonAngle) * moonDist;
        const my = py + Math.sin(moonAngle) * moonDist * 0.42;
        const moonR = Math.max(1.7, rPx * 0.25);
        const moonGrad = ctx.createRadialGradient(
          mx + ux * moonR * 0.38,
          my + uy * moonR * 0.38,
          0.2,
          mx,
          my,
          moonR,
        );
        moonGrad.addColorStop(0, '#F8FAFC');
        moonGrad.addColorStop(0.62, '#94A3B8');
        moonGrad.addColorStop(1, '#1E293B');
        ctx.fillStyle = moonGrad;
        ctx.beginPath();
        ctx.arc(mx, my, moonR, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawSolarCoronaRays = (cx: number, cy: number, sunRadius: number, timeSec: number) => {
      const outerSize = sunRadius * 8.4;
      const innerSize = sunRadius * 6.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';

      ctx.save();
      ctx.rotate(timeSec * 0.045);
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(timeSec * 0.9);
      ctx.drawImage(coronaOuterSprite, -outerSize * 0.5, -outerSize * 0.5, outerSize, outerSize);
      ctx.restore();

      ctx.save();
      ctx.rotate(-timeSec * 0.032 + 0.26);
      ctx.globalAlpha = 0.82 + 0.18 * Math.cos(timeSec * 0.75);
      ctx.drawImage(coronaInnerSprite, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
      ctx.restore();

      ctx.restore();
    };

    const drawHoveredPlanetLabel = (planet: ProjectedPlanet) => {
      ctx.save();
      ctx.font = '500 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
      const textWidth = ctx.measureText(planet.label).width;
      const boxW = textWidth + 30;
      const boxH = 26;
      const anchorY = Math.max(boxH * 0.5 + 10, planet.sy - planet.radius - 26);
      const boxX = Math.max(12, Math.min(width - boxW - 12, planet.sx - boxW * 0.5));
      const boxY = anchorY - boxH * 0.5;

      ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(planet.sx, planet.sy - planet.radius - 4);
      ctx.lineTo(planet.sx, boxY + boxH);
      ctx.stroke();

      ctx.fillStyle = 'rgba(3, 5, 9, 0.92)';
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.58)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.arc(boxX + 12, boxY + boxH * 0.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F1F5F9';
      ctx.textBaseline = 'middle';
      ctx.fillText(planet.label, boxX + 20, boxY + boxH * 0.5 + 0.5);
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const damp = 1 - Math.exp(-3.8 * dt);
      pointerX += (pointerTargetX - pointerX) * damp;
      pointerY += (pointerTargetY - pointerY) * damp;

      if (!prefersReducedMotion) {
        elapsed += dt;
        sparkles = advanceSparkles(sparkles, dt);
        ripples = advanceRipples(ripples, dt);
        shootingStars = advanceShootingStars(shootingStars, dt);

        nextShootingStarDelay -= dt;
        if (nextShootingStarDelay <= 0) {
          shootingStars.push(createShootingStar(width, height, Math.random()));
          nextShootingStarDelay = 1.9 + Math.random() * 2.1;
        }
      }

      // Pure, crystal-clear deep obsidian black space (#040406) — zero blue tint
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#040406';
      ctx.fillRect(0, 0, width, height);

      const cam = computeParallaxCamera(pointerX, pointerY);
      const isDesktop = width >= 768;
      // Gentle living cosmic drift & breathing so background animates smoothly even at rest
      const driftCamX = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.16) * 10;
      const driftCamY = prefersReducedMotion ? 0 : Math.cos(elapsed * 0.13) * 6;
      const cx = width * 0.5 + cam.shiftX + driftCamX;
      const cy = height * 0.5 + cam.shiftY + driftCamY;
      const scaleFactor = Math.max(0.42, Math.min(width * 0.84, height) / 920);

      // Only 2 glowing nebula gas effects floating gently in empty space regions
      const neb1X = width * 0.2 + Math.sin(elapsed * 0.11) * 34 - pointerX * 8;
      const neb1Y = height * 0.25 + Math.cos(elapsed * 0.09) * 24 - pointerY * 6;
      const neb1R = Math.min(280, Math.max(170, width * 0.2));
      ctx.save();
      ctx.translate(neb1X, neb1Y);
      ctx.rotate(elapsed * 0.018);
      ctx.globalAlpha = 0.72 + 0.18 * Math.sin(elapsed * 0.28);
      ctx.drawImage(glowingGasNebulaA, -neb1R, -neb1R, neb1R * 2, neb1R * 2);
      ctx.restore();

      const neb2X = width * 0.8 + Math.cos(elapsed * 0.1) * 38 - pointerX * 10;
      const neb2Y = height * 0.72 + Math.sin(elapsed * 0.12) * 26 - pointerY * 7;
      const neb2R = Math.min(270, Math.max(165, width * 0.19));
      ctx.save();
      ctx.translate(neb2X, neb2Y);
      ctx.rotate(-elapsed * 0.015 + 0.5);
      ctx.globalAlpha = 0.7 + 0.2 * Math.cos(elapsed * 0.24);
      ctx.drawImage(glowingGasNebulaB, -neb2R, -neb2R, neb2R * 2, neb2R * 2);
      ctx.restore();

      // Layer 1: Full-Retina-DPR distant starfield with subtle breathing drift
      const starOffsetX = -width * 0.06 - pointerX * 4 + (prefersReducedMotion ? 0 : Math.sin(elapsed * 0.05) * 12);
      const starOffsetY = -height * 0.06 - pointerY * 3 + (prefersReducedMotion ? 0 : Math.cos(elapsed * 0.04) * 8);
      ctx.globalAlpha = 1;
      ctx.drawImage(
        distantStarCanvas,
        0,
        0,
        distantStarCanvas.width,
        distantStarCanvas.height,
        starOffsetX,
        starOffsetY,
        starPadW,
        starPadH,
      );

      // 3 Sharp, Luminous 768px Rotating Spiral Galaxies
      const drawAngledGalaxy = (
        sprite: HTMLCanvasElement,
        gx: number,
        gy: number,
        size: number,
        tiltAngle: number,
        squashY: number,
        spinSpeed: number,
      ) => {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(tiltAngle);
        ctx.scale(1, squashY);
        ctx.rotate(elapsed * spinSpeed);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.92;
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      };

      drawAngledGalaxy(
        hdGalaxyCyanGold,
        cx + width * (isDesktop ? 0.26 : 0.28) - pointerX * 5,
        cy - height * 0.28 - pointerY * 4,
        Math.max(175, Math.min(285, width * 0.2)),
        -0.38,
        0.52,
        0.036,
      );
      drawAngledGalaxy(
        hdGalaxySapphireViolet,
        cx - width * (isDesktop ? 0.29 : 0.3) - pointerX * 6,
        cy + height * 0.25 - pointerY * 4.5,
        Math.max(155, Math.min(245, width * 0.175)),
        0.44,
        0.44,
        -0.028,
      );
      drawAngledGalaxy(
        hdGalaxyGoldenCore,
        cx - width * (isDesktop ? 0.25 : 0.27) - pointerX * 4.5,
        cy - height * 0.25 - pointerY * 3.5,
        Math.max(138, Math.min(215, width * 0.155)),
        -0.2,
        0.58,
        0.024,
      );

      // Layer 2: Crisp gently drifting & twinkling stars (restrained glow, clean pinpoints)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < liveStars.length; i++) {
        const s = liveStars[i];
        const wrappedX = (((s.x + elapsed * s.driftX) % 1) + 1) % 1;
        const wrappedY = (((s.y + elapsed * s.driftY) % 1) + 1) % 1;
        const sx = wrappedX * width - pointerX * (s.size * 5 * s.depth);
        const sy = wrappedY * height - pointerY * (s.size * 3.5 * s.depth);
        const shimmer = 0.45 + 0.45 * Math.sin(elapsed * s.twinkleSpeed + s.phase);
        const alpha = Math.min(0.92, s.baseAlpha * shimmer);

        if (s.size >= 1.38) {
          const haloDiam = s.size * (s.hasSpikes ? 3.8 : 2.8);
          const haloSprite =
            s.tint === '#FEF3C7' || s.tint === '#FDE68A'
              ? sparkGoldSprite
              : s.tint === '#E0F2FE' || s.tint === '#BAE6FD'
                ? sparkCyanSprite
                : sparkWhiteSprite;
          ctx.globalAlpha = alpha * (0.24 + 0.16 * shimmer);
          ctx.drawImage(haloSprite, sx - haloDiam * 0.5, sy - haloDiam * 0.5, haloDiam, haloDiam);
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size * 0.62, 0, Math.PI * 2);
        ctx.fill();

        if (s.hasSpikes) {
          const spikeLen = s.size * (2.2 + 0.6 * shimmer);
          ctx.globalAlpha = Math.min(0.55, alpha * 0.52);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(sx - spikeLen, sy - 0.4, spikeLen * 2, 0.8);
          ctx.fillRect(sx - 0.4, sy - spikeLen, 0.8, spikeLen * 2);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // Graceful shooting stars streaking crisply across black space
      if (shootingStars.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let i = 0; i < shootingStars.length; i++) {
          const st = shootingStars[i];
          const progress = st.life / st.maxLife;
          const alpha = Math.sin(progress * Math.PI) * 0.72;
          const speed = Math.hypot(st.vx, st.vy) || 1;
          const ux = st.vx / speed;
          const uy = st.vy / speed;
          const tailX = st.x - ux * st.length;
          const tailY = st.y - uy * st.length;

          const grad = ctx.createLinearGradient(tailX, tailY, st.x, st.y);
          grad.addColorStop(0, `rgba(${st.tintRgb}, 0)`);
          grad.addColorStop(0.7, `rgba(${st.tintRgb}, ${(alpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(st.x, st.y);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Layer 3: Gentle drifting micro-starlight sparks nudged by gravitational ripples
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < dustMotes.length; i++) {
        const d = dustMotes[i];
        const wx = (((d.x + elapsed * d.driftX) % 1) + 1) % 1;
        const wy = (((d.y + elapsed * d.driftY) % 1) + 1) % 1;
        let dx = wx * width - pointerX * 16;
        let dy = wy * height - pointerY * 11;
        if (ripples.length > 0) {
          const disp = computeRippleDisplacement(dx, dy, ripples);
          dx += disp.dx;
          dy += disp.dy;
        }
        const breathAlpha = 0.24 + 0.28 * Math.sin(elapsed * d.pulseSpeed + d.phase);
        const sprite =
          d.tone === 'cyan'
            ? sparkCyanSprite
            : d.tone === 'white'
              ? sparkWhiteSprite
              : sparkGoldSprite;
        ctx.globalAlpha = breathAlpha;
        ctx.drawImage(sprite, dx - d.size * 0.5, dy - d.size * 0.5, d.size, d.size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // Interactive 3D Solar System Projection (with subtle autonomous tilt breathing)
      const tiltBreathX = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.025;
      const tiltBreathZ = prefersReducedMotion ? 0 : Math.cos(elapsed * 0.17) * 0.02;
      const cosTiltX = Math.cos(cam.tiltX + tiltBreathX);
      const sinTiltX = Math.sin(cam.tiltX + tiltBreathX);
      const cosTiltZ = Math.cos(cam.tiltZ + tiltBreathZ);
      const sinTiltZ = Math.sin(cam.tiltZ + tiltBreathZ);
      const fov = 780;
      const camDist = 740;

      const project3D = (x3: number, y3: number, z3: number) => {
        const yRot = y3 * cosTiltX - z3 * sinTiltX;
        const zRot = y3 * sinTiltX + z3 * cosTiltX;
        const xFinal = x3 * cosTiltZ - yRot * sinTiltZ;
        const yFinal = x3 * sinTiltZ + yRot * cosTiltZ;
        const depth = camDist + zRot;
        const perspective = fov / Math.max(140, depth);
        return {
          sx: cx + xFinal * perspective,
          sy: cy + yFinal * perspective,
          perspective,
          zRot,
        };
      };

      let queueCount = 0;
      {
        const sunItem = drawQueue[queueCount++];
        sunItem.kind = 0;
        sunItem.zRot = 0;
        sunItem.sx = cx;
        sunItem.sy = cy;
      }

      for (let i = 0; i < PLANETS.length; i++) {
        const planet = PLANETS[i];
        const angle = planet.initialAngle - elapsed * (planet.orbitSpeed * 1.28);
        const orbitR = planet.orbitRadius * scaleFactor;
        const x3 = Math.cos(angle) * orbitR;
        const z3 = Math.sin(angle) * orbitR;
        const y3 = Math.sin(angle) * orbitR * planet.inclination;
        const pt = project3D(x3, y3, z3);
        const rPx = planet.radius * pt.perspective * scaleFactor;

        const item = drawQueue[queueCount++];
        item.kind = 1;
        item.zRot = pt.zRot;
        item.sx = pt.sx;
        item.sy = pt.sy;
        item.size = rPx;
        item.planetIndex = i;
        item.angle = angle;

        projectedPlanets[i].sx = pt.sx;
        projectedPlanets[i].sy = pt.sy;
        projectedPlanets[i].radius = rPx;
      }

      const hoveredPlanet = findHoveredPlanet(pointerScreenX, pointerScreenY, projectedPlanets);
      const nextHoveredId = hoveredPlanet?.id ?? '';
      if (nextHoveredId !== hoveredPlanetId) {
        hoveredPlanetId = nextHoveredId;
        canvas.setAttribute('data-hovered-planet', nextHoveredId);
      }

      // Clean, thin glowing elliptical orbital rings
      for (let p = 0; p < PLANETS.length; p++) {
        const planet = PLANETS[p];
        const isRingHighlighted = hoveredPlanet?.id === planet.id;
        const r = planet.orbitRadius * scaleFactor;
        ctx.beginPath();
        const segs = 90;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const x3 = Math.cos(a) * r;
          const z3 = Math.sin(a) * r;
          const y3 = Math.sin(a) * r * planet.inclination;
          const pt = project3D(x3, y3, z3);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        if (isRingHighlighted) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(103, 232, 249, 0.25)';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.restore();
        }
        ctx.strokeStyle = isRingHighlighted
          ? 'rgba(186, 230, 253, 0.94)'
          : p % 2 === 0
            ? 'rgba(125, 211, 252, 0.32)'
            : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = isRingHighlighted ? 1.45 : 0.9;
        ctx.stroke();
      }

      // Razor-sharp twinkling asteroid / stardust belt between Mars and Jupiter
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < asteroidBelt.length; i++) {
        const grain = asteroidBelt[i];
        const angle = grain.angle - elapsed * grain.speed;
        const r = grain.radius * scaleFactor;
        const pt = project3D(
          Math.cos(angle) * r,
          grain.yOffset * scaleFactor,
          Math.sin(angle) * r,
        );
        const twinkle = 0.68 + 0.32 * Math.sin(elapsed * 2.0 + grain.phase);
        const radius = Math.max(0.62, grain.size * pt.perspective * scaleFactor * 0.78);
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = grain.tint;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Luminous comet-like glowing orbital trails behind all 8 planets
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < PLANETS.length; i++) {
        const planet = PLANETS[i];
        const headAngle = planet.initialAngle - elapsed * (planet.orbitSpeed * 1.28);
        const orbitR = planet.orbitRadius * scaleFactor;
        const trailSteps = 12;

        for (let step = 0; step < trailSteps; step++) {
          const t0 = step / trailSteps;
          const t1 = (step + 1) / trailSteps;
          const a0 = headAngle + t0 * planet.trailArc;
          const a1 = headAngle + t1 * planet.trailArc;

          const p0 = project3D(
            Math.cos(a0) * orbitR,
            Math.sin(a0) * orbitR * planet.inclination,
            Math.sin(a0) * orbitR,
          );
          const p1 = project3D(
            Math.cos(a1) * orbitR,
            Math.sin(a1) * orbitR * planet.inclination,
            Math.sin(a1) * orbitR,
          );

          const fade = (1 - t0) * (1 - t0);
          ctx.strokeStyle = `rgba(${planet.trailRgb}, ${(fade * 0.48).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.9, planet.radius * 0.25 * (1 - t0 * 0.72) * p0.perspective);
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // Depth-sorted Sun + 8 Planets
      const sorted = drawQueue.slice(0, queueCount).sort((a, b) => b.zRot - a.zRot);

      for (let i = 0; i < sorted.length; i++) {
        const item = sorted[i];
        if (item.kind === 0) {
          const sunPulse = 1 + Math.sin(elapsed * 1.3) * 0.02;
          const sunRadius = 23 * scaleFactor * sunPulse;

          drawSolarCoronaRays(cx, cy, sunRadius, elapsed);

          ctx.globalCompositeOperation = 'lighter';

          const outerDiam = sunRadius * 6.8;
          ctx.globalAlpha = 0.88;
          ctx.drawImage(
            solarOuterMistSprite,
            cx - outerDiam * 0.5,
            cy - outerDiam * 0.5,
            outerDiam,
            outerDiam,
          );

          const innerDiam = sunRadius * 3.35;
          ctx.globalAlpha = 0.94;
          ctx.drawImage(
            solarInnerGoldSprite,
            cx - innerDiam * 0.5,
            cy - innerDiam * 0.5,
            innerDiam,
            innerDiam,
          );

          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          const starGrad = ctx.createRadialGradient(
            cx - sunRadius * 0.18,
            cy - sunRadius * 0.18,
            sunRadius * 0.08,
            cx,
            cy,
            sunRadius,
          );
          starGrad.addColorStop(0, '#FFFFFF');
          starGrad.addColorStop(0.32, '#FEF08A');
          starGrad.addColorStop(0.7, '#F59E0B');
          starGrad.addColorStop(0.92, '#EA580C');
          starGrad.addColorStop(1, '#9A3412');
          ctx.fillStyle = starGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, sunRadius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const planetDef = PLANETS[item.planetIndex];
          drawPlanetBody(
            planetDef,
            item.sx,
            item.sy,
            item.size,
            cx,
            cy,
            elapsed,
            hoveredPlanet?.id === planetDef.id,
          );
        }
      }

      // Crisp gravitational light ripples
      if (ripples.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < ripples.length; i++) {
          const rp = ripples[i];
          const progress = rp.life / rp.maxLife;
          const alpha = (1 - progress) * (1 - progress) * 0.58;
          ctx.strokeStyle = `rgba(${rp.tintRgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.4 * (1 - progress * 0.5);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Interactive cursor stardust sparkle trail
      if (sparkles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sparkles.length; i++) {
          const sp = sparkles[i];
          const progress = sp.life / sp.maxLife;
          const alpha = (1 - progress) * 0.92;
          const diam = sp.size * (1 - progress * 0.4) * 3.8;
          const sprite =
            sp.tint === '125, 211, 252'
              ? sparkCyanSprite
              : sp.tint === '253, 224, 138'
                ? sparkGoldSprite
                : sparkWhiteSprite;
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprite, sp.x - diam * 0.5, sp.y - diam * 0.5, diam, diam);
        }
        ctx.restore();
      }

      if (hoveredPlanet) {
        drawHoveredPlanetLabel(hoveredPlanet);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (!prefersReducedMotion && isActive && !document.hidden) {
        frameId = requestAnimationFrame(drawFrame);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
      } else if (!prefersReducedMotion && isActive) {
        lastTime = performance.now();
        cancelAnimationFrame(frameId);
        frameId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden) {
      frameId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, [isRunning, isActive]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="galaxy-canvas"
      data-active={isActive ? 'true' : 'false'}
      data-running={isRunning ? 'true' : 'false'}
      data-hovered-planet=""
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-700 ease-out ${
        isActive ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
