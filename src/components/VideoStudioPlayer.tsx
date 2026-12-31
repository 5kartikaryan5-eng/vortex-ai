import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { ProceduralVideoSpec } from '../types/chat';
import { OFFICIAL_VORTEX_LOGO_URL } from '../utils/imageWatermark';
import {
  startIndianTtsPlayback,
  type IndianTtsPlaybackHandle,
} from '../utils/indianTtsPlayer';
import {
  PROCEDURAL_RECORD_FPS,
  PROCEDURAL_VIDEO_DURATION_SEC,
  type ProceduralFrameState,
  createProceduralParticles,
  formatVideoClock,
  getVideoCanvasDimensions,
  pickSupportedWebmMimeType,
  sampleProceduralFrame,
} from '../utils/proceduralVideo';

interface VideoStudioPlayerProps {
  spec: ProceduralVideoSpec;
  onRegenerateScene: () => void;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  spec: ProceduralVideoSpec,
  frame: ProceduralFrameState,
  W: number,
  H: number,
) {
  const { palette, backdropType } = spec;
  const t = frame.timeSec;

  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.7, palette.skyBottom);
  skyGrad.addColorStop(1, palette.groundBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Twinkling stars
  if (spec.hasStars) {
    ctx.save();
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 197 + spec.seed) % W);
      const sy = ((i * 131 + spec.seed * 3) % Math.round(H * 0.62));
      const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * 2.2 + i * 1.3));
      ctx.fillStyle = palette.highlight;
      ctx.globalAlpha = twinkle * 0.72;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) * 0.65 + 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Horizon radial glow
  const hGlow = ctx.createRadialGradient(W * 0.5, H * 0.72, 20, W * 0.5, H * 0.72, W * 0.6);
  hGlow.addColorStop(0, `${palette.horizonGlow}55`);
  hGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGlow;
  ctx.fillRect(0, 0, W, H);

  // Celestial body (moon / sun / ringed planet)
  if (spec.hasCelestialBody !== 'none') {
    const cx = W * 0.76 - frame.progress * 32;
    const cy = H * 0.23;
    const r = spec.hasCelestialBody === 'sun' ? 78 : 68;
    const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.8);
    halo.addColorStop(0, `${palette.highlight}66`);
    halo.addColorStop(0.5, `${palette.primary}22`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.fillStyle = palette.highlight;
    ctx.shadowColor = palette.primary;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (spec.hasCelestialBody === 'planet') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.strokeStyle = `${palette.secondary}BB`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.85, r * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sweeping stadium or concert floodlights
  if (spec.hasStadiumLights) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const towers = [W * 0.16, W * 0.84];
    towers.forEach((tx, idx) => {
      const sway = Math.sin(t * 1.6 + idx * 1.9) * 140;
      const beamGrad = ctx.createLinearGradient(tx, 85, W * 0.5 + sway, H * 0.82);
      beamGrad.addColorStop(0, `${palette.highlight}4D`);
      beamGrad.addColorStop(0.6, `${palette.secondary}1E`);
      beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(tx - 24, 85);
      ctx.lineTo(tx + 24, 85);
      ctx.lineTo(W * 0.5 + sway + 210, H * 0.85);
      ctx.lineTo(W * 0.5 + sway - 210, H * 0.85);
      ctx.closePath();
      ctx.fill();

      // Floodlight rack
      ctx.fillStyle = palette.highlight;
      ctx.shadowColor = palette.secondary;
      ctx.shadowBlur = 26;
      ctx.fillRect(tx - 32, 72, 64, 18);
    });
    ctx.restore();
  }

  // Backdrop architecture & terrain
  const shift = -frame.progress * 70;
  if (backdropType === 'stadium') {
    // Stadium bowl stands
    ctx.fillStyle = palette.silhouette;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.56);
    ctx.quadraticCurveTo(W * 0.5, H * 0.42, W, H * 0.56);
    ctx.lineTo(W, H * 0.78);
    ctx.lineTo(0, H * 0.78);
    ctx.closePath();
    ctx.fill();

    // Cheering crowd silhouettes in stands
    ctx.fillStyle = `${palette.primary}38`;
    for (let i = 0; i < 42; i++) {
      const cx = (i / 41) * W;
      const arcY = H * 0.52 + Math.pow((cx - W / 2) / (W / 2), 2) * 58;
      const bob = Math.abs(Math.sin(t * 7 + i * 0.9)) * 8;
      ctx.beginPath();
      ctx.arc(cx, arcY - bob, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (backdropType === 'cyber_city' || backdropType === 'stage_concert') {
    const buildingHeights = [230, 310, 185, 355, 260, 290, 210, 340, 240, 280];
    buildingHeights.forEach((bh, idx) => {
      const bx = idx * 145 + (shift % 145);
      const by = H * 0.74 - bh;
      ctx.fillStyle = palette.silhouette;
      ctx.fillRect(bx, by, 122, bh + 40);
      ctx.fillStyle = idx % 2 === 0 ? `${palette.primary}77` : `${palette.secondary}77`;
      ctx.fillRect(bx + 12, by + 16, 98, 4);
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
          if ((idx + row + col) % 2 === 0) {
            ctx.fillRect(bx + 18 + col * 32, by + 34 + row * 28, 16, 10);
          }
        }
      }
    });
  } else if (backdropType === 'ocean') {
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const baseY = H * (0.64 + layer * 0.08);
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 32) {
        const wy = baseY + Math.sin(x * 0.012 + t * (2.2 + layer) + layer) * (12 + layer * 4);
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? palette.secondary : layer === 1 ? palette.groundTop : palette.groundBottom;
      ctx.globalAlpha = layer === 0 ? 0.45 : 0.9;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    // Mountains + atmospheric ridge
    ctx.fillStyle = palette.silhouette;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.62);
    ctx.lineTo(240 + shift, H * 0.45);
    ctx.lineTo(520 + shift, H * 0.6);
    ctx.lineTo(800 + shift, H * 0.42);
    ctx.lineTo(1080 + shift, H * 0.58);
    ctx.lineTo(W + 140, H * 0.48);
    ctx.lineTo(W + 140, H);
    ctx.closePath();
    ctx.fill();

    if (backdropType === 'anime_dojo') {
      const tx = 950 + shift;
      const ty = H * 0.52;
      ctx.fillRect(tx, ty, 12, 120);
      ctx.fillRect(tx + 76, ty, 12, 120);
      ctx.fillRect(tx - 18, ty - 6, 124, 12);
      ctx.fillRect(tx - 8, ty + 24, 104, 8);
    }
  }

  // Ground plane (skip overwriting ocean waves completely)
  if (backdropType !== 'ocean') {
    const groundY = H * 0.74;
    const groundGrad = ctx.createLinearGradient(0, groundY, 0, H);
    groundGrad.addColorStop(0, palette.groundTop);
    groundGrad.addColorStop(1, palette.groundBottom);
    ctx.fillStyle = groundGrad;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 12);
    ctx.quadraticCurveTo(W * 0.5, groundY - 12, W, groundY + 10);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFireworks(
  ctx: CanvasRenderingContext2D,
  spec: ProceduralVideoSpec,
  frame: ProceduralFrameState,
) {
  if (!spec.hasFireworks || frame.fireworks.length === 0) return;
  const colors = [spec.palette.primary, spec.palette.secondary, spec.palette.accent];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const fw of frame.fireworks) {
    const progress = fw.age / 1.65;
    const radius = 14 + progress * 135;
    const alpha = Math.max(0, 1 - Math.pow(progress, 1.35));
    const color = colors[fw.colorSlot];

    const rays = 20;
    for (let r = 0; r < rays; r++) {
      const angle = (r / rays) * Math.PI * 2 + fw.seedOffset;
      const sx = fw.cx + Math.cos(angle) * radius;
      const sy = fw.cy + Math.sin(angle) * radius + progress * progress * 34;
      const tailX = fw.cx + Math.cos(angle) * Math.max(4, radius - 30);
      const tailY = fw.cy + Math.sin(angle) * Math.max(4, radius - 30) + progress * progress * 22;

      ctx.strokeStyle = r % 2 === 0 ? color : spec.palette.highlight;
      ctx.lineWidth = 3 * alpha;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      ctx.fillStyle = spec.palette.highlight;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5 * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawForegroundSubjects(
  ctx: CanvasRenderingContext2D,
  spec: ProceduralVideoSpec,
  frame: ProceduralFrameState,
  W: number,
  H: number,
) {
  const { palette, subjectKind } = spec;
  const t = frame.timeSec;
  const count = Math.max(1, Math.min(5, spec.subjectCount));
  const isPortrait = H > W;
  const spacingScale = isPortrait ? 0.56 : 1;

  if (subjectKind === 'trophy_players') {
    const centerX = frame.subjectPrimaryX;
    const baseGroundY = H * 0.766;
    const offsets =
      count === 1
        ? [0]
        : count === 2
          ? [-90 * spacingScale, 90 * spacingScale]
          : [-175, 0, 175, -310, 310].slice(0, count).map((dx) => dx * spacingScale);

    offsets.forEach((dx, idx) => {
      const isCaptain = idx === 1 || (count === 1 && idx === 0);
      const jump = Math.abs(Math.sin(t * 5.2 + idx * 1.1)) * (isCaptain ? 34 : 26);
      const px = centerX + dx;
      const py = baseGroundY - jump;

      ctx.save();
      // Player glow aura
      ctx.shadowColor = isCaptain ? palette.primary : palette.secondary;
      ctx.shadowBlur = isCaptain ? 22 : 12;

      // Legs
      ctx.strokeStyle = palette.silhouette;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px - 10, py - 42);
      ctx.lineTo(px - 20, py + 2);
      ctx.moveTo(px + 10, py - 42);
      ctx.lineTo(px + 20, py + 2);
      ctx.stroke();

      // Jersey Torso
      ctx.fillStyle = isCaptain ? palette.secondary : palette.primary;
      drawRoundedRectPath(ctx, px - 18, py - 94, 36, 54, 10);
      ctx.fill();

      // Head
      ctx.fillStyle = palette.silhouette;
      ctx.beginPath();
      ctx.arc(px, py - 110, 15, 0, Math.PI * 2);
      ctx.fill();

      // Raised cheering arms
      const armWave = Math.sin(t * 8 + idx) * 0.25;
      ctx.strokeStyle = palette.highlight;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(px - 14, py - 84);
      ctx.lineTo(px - 36, py - 122 + armWave * 24);
      ctx.moveTo(px + 14, py - 84);
      ctx.lineTo(px + 36, py - 122 - armWave * 24);
      ctx.stroke();

      // Golden World Cup / Champion Trophy held high by captain
      if (isCaptain) {
        const ty = py - 148;
        ctx.fillStyle = palette.primary;
        ctx.shadowColor = palette.highlight;
        ctx.shadowBlur = 28;
        // Cup bowl
        ctx.beginPath();
        ctx.moveTo(px - 22, ty - 28);
        ctx.lineTo(px + 22, ty - 28);
        ctx.quadraticCurveTo(px + 14, ty + 4, px + 5, ty + 6);
        ctx.lineTo(px - 5, ty + 6);
        ctx.quadraticCurveTo(px - 14, ty + 4, px - 22, ty - 28);
        ctx.closePath();
        ctx.fill();
        // Stem & pedestal
        ctx.fillRect(px - 4, ty + 6, 8, 16);
        ctx.fillRect(px - 14, ty + 20, 28, 7);
        // Handles
        ctx.strokeStyle = palette.highlight;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px - 21, ty - 16, 8, Math.PI * 0.5, Math.PI * 1.5);
        ctx.arc(px + 21, ty - 16, 8, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    });
    return;
  }

  if (subjectKind === 'anime_swordsman') {
    const px = frame.subjectPrimaryX;
    const py = frame.subjectPrimaryY;

    // Sweeping elemental slash arc
    if (frame.slashPulse > 0.06) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = frame.slashPulse;
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 26 * frame.slashPulse;
      ctx.lineCap = 'round';
      ctx.shadowColor = palette.primary;
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.arc(px + 20, py - 58, 195, -Math.PI * 0.85, Math.PI * 0.35);
      ctx.stroke();

      ctx.strokeStyle = palette.highlight;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    // Flowing scarf ribbon
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 92);
    for (let s = 1; s <= 7; s++) {
      const sx = px - s * 22;
      const sy = py - 92 + Math.sin(t * 11 - s * 0.9) * (6 + s * 2);
      ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.shadowColor = palette.primary;
    ctx.shadowBlur = 14;
    ctx.stroke();

    // Haori cape & silhouette warrior
    ctx.fillStyle = palette.silhouette;
    ctx.beginPath();
    ctx.moveTo(px - 14, py - 94);
    ctx.lineTo(px + 14, py - 94);
    ctx.lineTo(px + 22, py - 24);
    ctx.lineTo(px - 44, py - 18 + Math.sin(t * 8) * 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Legs
    ctx.strokeStyle = palette.silhouette;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 38);
    ctx.lineTo(px - 32, py + 4);
    ctx.moveTo(px + 10, py - 38);
    ctx.lineTo(px + 34, py + 4);
    ctx.stroke();

    // Head + glowing eye
    ctx.beginPath();
    ctx.arc(px + 4, py - 110, 15, 0, Math.PI * 2);
    ctx.fillStyle = palette.silhouette;
    ctx.fill();
    ctx.fillStyle = palette.highlight;
    ctx.shadowColor = palette.primary;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(px + 11, py - 112, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Glowing katana
    const bladeAngle = -0.35 + Math.sin(t * 7) * 0.45 - frame.slashPulse * 0.85;
    ctx.save();
    ctx.translate(px + 18, py - 74);
    ctx.rotate(bladeAngle);
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 5;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(98, -10);
    ctx.stroke();
    ctx.strokeStyle = palette.highlight;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    return;
  }

  if (subjectKind === 'cyber_vehicle') {
    const px = frame.subjectPrimaryX;
    const py = frame.subjectPrimaryY;
    ctx.save();
    // Neon speed trail behind vehicle
    const trailGrad = ctx.createLinearGradient(px - 360, py, px, py);
    trailGrad.addColorStop(0, 'rgba(0,0,0,0)');
    trailGrad.addColorStop(1, `${palette.primary}AA`);
    ctx.fillStyle = trailGrad;
    ctx.fillRect(px - 360, py - 18, 340, 12);

    // Sleek futuristic chassis
    ctx.fillStyle = palette.silhouette;
    ctx.shadowColor = palette.primary;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(px - 95, py);
    ctx.lineTo(px - 75, py - 34);
    ctx.lineTo(px - 10, py - 46);
    ctx.lineTo(px + 75, py - 24);
    ctx.lineTo(px + 102, py - 6);
    ctx.lineTo(px + 92, py + 6);
    ctx.lineTo(px - 95, py + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Glowing neon wheels
    [-58, 56].forEach((wx) => {
      ctx.beginPath();
      ctx.arc(px + wx, py + 6, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#050811';
      ctx.fill();
      ctx.strokeStyle = palette.secondary;
      ctx.lineWidth = 4;
      ctx.stroke();
    });
    ctx.restore();
    return;
  }

  if (subjectKind === 'rocket') {
    const px = frame.subjectPrimaryX;
    const py = frame.subjectPrimaryY;
    ctx.save();
    // Exhaust flame cone
    const flameLen = 78 + Math.sin(t * 28) * 18;
    const flameGrad = ctx.createLinearGradient(px, py + 40, px, py + 40 + flameLen);
    flameGrad.addColorStop(0, palette.highlight);
    flameGrad.addColorStop(0.45, palette.primary);
    flameGrad.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(px - 16, py + 40);
    ctx.lineTo(px + 16, py + 40);
    ctx.lineTo(px, py + 40 + flameLen);
    ctx.closePath();
    ctx.fill();

    // Rocket hull
    ctx.fillStyle = palette.highlight;
    ctx.shadowColor = palette.secondary;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(px, py - 74);
    ctx.quadraticCurveTo(px + 26, py - 20, px + 22, py + 40);
    ctx.lineTo(px - 22, py + 40);
    ctx.quadraticCurveTo(px - 26, py - 20, px, py - 74);
    ctx.closePath();
    ctx.fill();

    // Fins & window
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(px - 22, py + 12);
    ctx.lineTo(px - 42, py + 48);
    ctx.lineTo(px - 22, py + 40);
    ctx.moveTo(px + 22, py + 12);
    ctx.lineTo(px + 42, py + 48);
    ctx.lineTo(px + 22, py + 40);
    ctx.fill();

    ctx.fillStyle = palette.secondary;
    ctx.beginPath();
    ctx.arc(px, py - 14, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Dynamic runners / dancers / astronauts / mecha
  const groupOffsets = (
    count === 1 ? [0] : count === 2 ? [-95, 95] : [-165, 0, 165, -290, 290].slice(0, count)
  ).map((dx) => dx * spacingScale);
  groupOffsets.forEach((dx, idx) => {
    const px = frame.subjectPrimaryX + dx;
    const bounce = Math.abs(Math.sin(t * 5.8 + idx * 1.2)) * 22;
    const py = frame.subjectPrimaryY - bounce;

    ctx.save();
    ctx.fillStyle = palette.silhouette;
    ctx.shadowColor = idx % 2 === 0 ? palette.primary : palette.secondary;
    ctx.shadowBlur = 18;

    // Torso
    drawRoundedRectPath(ctx, px - 16, py - 92, 32, 52, 9);
    ctx.fill();
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Head / Visor
    ctx.beginPath();
    ctx.arc(px, py - 110, 16, 0, Math.PI * 2);
    ctx.fill();
    if (subjectKind === 'astronaut') {
      ctx.fillStyle = palette.secondary;
      ctx.beginPath();
      ctx.ellipse(px + 4, py - 110, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dynamic limbs
    const swing = Math.sin(t * 6.5 + idx) * 26;
    ctx.strokeStyle = palette.highlight;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 12, py - 80);
    ctx.lineTo(px - 36, py - 60 - swing);
    ctx.moveTo(px + 12, py - 80);
    ctx.lineTo(px + 36, py - 60 + swing);
    ctx.moveTo(px - 8, py - 40);
    ctx.lineTo(px - 18 + swing * 0.5, py + 4);
    ctx.moveTo(px + 8, py - 40);
    ctx.lineTo(px + 18 - swing * 0.5, py + 4);
    ctx.stroke();
    ctx.restore();
  });
}

function drawParticlesAndVfx(
  ctx: CanvasRenderingContext2D,
  spec: ProceduralVideoSpec,
  frame: ProceduralFrameState,
  particles: ReturnType<typeof createProceduralParticles>,
  W: number,
  H: number,
) {
  const { palette, particleKind } = spec;
  const t = frame.timeSec;
  const colors = [palette.primary, palette.secondary, palette.accent];

  // Radial speed lines when active
  if (spec.hasSpeedLines) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fx = frame.subjectPrimaryX;
    const fy = frame.subjectPrimaryY - 50;
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2 + Math.sin(t * 14 + i) * 0.03;
      const innerR = 210 + ((i * 47 + Math.floor(t * 420)) % 190);
      ctx.strokeStyle = i % 3 === 0 ? palette.primary : 'rgba(255,255,255,0.4)';
      ctx.globalAlpha = 0.24 * frame.actionIntensity;
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.1;
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(angle) * innerR, fy + Math.sin(angle) * innerR);
      ctx.lineTo(fx + Math.cos(angle) * W, fy + Math.sin(angle) * W);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Particle system (confetti / embers / rain / star_dust / petals / bubbles)
  ctx.save();
  for (const p of particles) {
    const color = colors[p.colorSlot];
    const dirY = particleKind === 'embers' || particleKind === 'bubbles' ? -1 : 1;
    const px = ((p.baseX + p.speedX * t + Math.sin(t * 2.4 + p.phase) * 28) % W + W) % W;
    const py = ((p.baseY + p.speedY * dirY * t) % H + H) % H;

    if (particleKind === 'confetti' || particleKind === 'petals') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 4.5 + p.phase);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      ctx.restore();
    } else if (particleKind === 'rain_streaks' || spec.hasRain) {
      ctx.strokeStyle = palette.highlight;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 10, py + 24);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.colorSlot === 2 ? palette.highlight : color;
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 3.5 + p.phase);
      ctx.beginPath();
      ctx.arc(px, py, p.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function VideoStudioPlayer({ spec, onRegenerateScene }: VideoStudioPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const videoAspectRatio = spec.aspectRatio === '9:16' ? '9:16' : '16:9';
  const { width: canvasWidth, height: canvasHeight } = useMemo(
    () => getVideoCanvasDimensions(videoAspectRatio),
    [videoAspectRatio],
  );
  const particles = useMemo(
    () => createProceduralParticles(76, spec.seed, canvasWidth, canvasHeight),
    [spec.seed, canvasWidth, canvasHeight],
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAmbientMuted, setIsAmbientMuted] = useState(true);
  const [voiceNarrationEnabled, setVoiceNarrationEnabled] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgressPct, setRecordProgressPct] = useState(0);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const elapsedRef = useRef(0);
  const isPlayingRef = useRef(true);
  const isRecordingRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('Audio' in window || 'speechSynthesis' in window);
  const narrationPlaybackRef = useRef<IndianTtsPlaybackHandle | null>(null);

  const stopNarrationSpeech = useCallback(() => {
    narrationPlaybackRef.current?.stop();
    narrationPlaybackRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakNarration = useCallback((text: string) => {
    if (typeof window === 'undefined') return;
    narrationPlaybackRef.current?.stop();
    narrationPlaybackRef.current = startIndianTtsPlayback(text, {
      preferredGender: 'female',
      onComplete: () => {
        narrationPlaybackRef.current = null;
      },
    });
  }, []);

  useEffect(() => {
    const logoImg = new Image();
    logoImg.onload = () => {
      logoImgRef.current = logoImg;
    };
    logoImg.src = OFFICIAL_VORTEX_LOGO_URL;

    return () => {
      stopNarrationSpeech();
    };
  }, [stopNarrationSpeech]);

  const drawFrame = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvasWidth;
      const H = canvasHeight;
      const frame = sampleProceduralFrame(spec, timeSec, W, H);

      ctx.save();
      ctx.translate(W / 2 + frame.cameraPanX + frame.shakeX, H / 2 + frame.cameraPanY + frame.shakeY);
      ctx.scale(frame.cameraZoom, frame.cameraZoom);
      ctx.translate(-W / 2, -H / 2);

      drawBackdrop(ctx, spec, frame, W, H);
      drawFireworks(ctx, spec, frame);
      drawForegroundSubjects(ctx, spec, frame, W, H);
      drawParticlesAndVfx(ctx, spec, frame, particles, W, H);

      ctx.restore();

      // Cinematic widescreen framing bars
      ctx.fillStyle = 'rgba(4, 6, 14, 0.84)';
      ctx.fillRect(0, 0, W, 32);
      ctx.fillRect(0, H - 36, W, 36);

      // 3-Part Cinematic Subtitle Caption
      if (frame.activeSubtitle && frame.subtitleOpacity > 0.04) {
        ctx.save();
        ctx.globalAlpha = frame.subtitleOpacity;
        const fontSize = W < H ? 17 : 22;
        ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
        const textW = Math.min(W - 48, ctx.measureText(frame.activeSubtitle).width + 44);
        const boxX = (W - textW) / 2;
        const boxY = H - 96;

        drawRoundedRectPath(ctx, boxX, boxY, textW, 44, 12);
        ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
        ctx.fill();
        ctx.strokeStyle = `${spec.palette.primary}88`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(frame.activeSubtitle, W / 2, boxY + 22, textW - 24);
        ctx.restore();
      }

      // Top-Right "Vortex AI" Circular Logo Badge
      ctx.save();
      const badgeW = 148;
      const badgeH = 40;
      const badgeX = W - badgeW - 22;
      const badgeY = 44;

      ctx.shadowColor = 'rgba(0, 229, 255, 0.45)';
      ctx.shadowBlur = 14;
      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 20);
      ctx.fillStyle = 'rgba(5, 8, 17, 0.9)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const circleR = 12.5;
      const circleCx = badgeX + 21;
      const circleCy = badgeY + badgeH / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(circleCx, circleCy, circleR, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#07090E';
      ctx.fillRect(circleCx - circleR, circleCy - circleR, circleR * 2, circleR * 2);
      if (logoImgRef.current) {
        ctx.drawImage(
          logoImgRef.current,
          circleCx - circleR * 1.15,
          circleCy - circleR * 1.15,
          circleR * 2.3,
          circleR * 2.3,
        );
      } else {
        const g = ctx.createRadialGradient(circleCx - 3, circleCy - 3, 2, circleCx, circleCy, circleR);
        g.addColorStop(0, '#00E5FF');
        g.addColorStop(1, '#7C3AED');
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(circleCx, circleCy, circleR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = '700 15px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#ECFEFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Vortex AI', badgeX + 41, circleCy + 0.5);
      ctx.restore();
    },
    [particles, spec, canvasWidth, canvasHeight],
  );

  // Reset timeline on new scene spec
  useEffect(() => {
    elapsedRef.current = 0;
    setElapsedSec(0);
    isPlayingRef.current = true;
    setIsPlaying(true);
    stopNarrationSpeech();
    drawFrame(0);
  }, [spec, drawFrame, stopNarrationSpeech]);

  // 60fps animation loop
  useEffect(() => {
    let rafId = 0;
    let prevTs: number | null = null;
    let lastUiSync = 0;

    const tick = (ts: number) => {
      if (prevTs !== null && isPlayingRef.current && !isRecordingRef.current) {
        const dt = Math.min(0.25, (ts - prevTs) / 1000);
        const nextTime = elapsedRef.current + dt;

        if (nextTime >= PROCEDURAL_VIDEO_DURATION_SEC) {
          elapsedRef.current = PROCEDURAL_VIDEO_DURATION_SEC;
          isPlayingRef.current = false;
          setElapsedSec(PROCEDURAL_VIDEO_DURATION_SEC);
          setIsPlaying(false);
        } else {
          elapsedRef.current = nextTime;
          if (ts - lastUiSync >= 50) {
            lastUiSync = ts;
            setElapsedSec(nextTime);
          }
        }
      }

      prevTs = ts;
      if (!isRecordingRef.current) {
        drawFrame(elapsedRef.current);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [drawFrame]);

  const handlePlayPause = () => {
    if (isRecording) return;
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      stopNarrationSpeech();
      return;
    }

    if (elapsedRef.current >= PROCEDURAL_VIDEO_DURATION_SEC - 0.05) {
      elapsedRef.current = 0;
      setElapsedSec(0);
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
    if (voiceNarrationEnabled) {
      speakNarration(spec.narrationScript);
    }
  };

  const handleReplay = () => {
    if (isRecording) return;
    elapsedRef.current = 0;
    setElapsedSec(0);
    isPlayingRef.current = true;
    setIsPlaying(true);
    drawFrame(0);
    if (voiceNarrationEnabled) {
      speakNarration(spec.narrationScript);
    }
  };

  const handleSeek = (nextSec: number) => {
    if (isRecording) return;
    const clamped = Math.max(0, Math.min(PROCEDURAL_VIDEO_DURATION_SEC, nextSec));
    elapsedRef.current = clamped;
    setElapsedSec(clamped);
    drawFrame(clamped);
  };

  const handleToggleNarration = () => {
    setVoiceNarrationEnabled((prev) => {
      const next = !prev;
      if (next) {
        speakNarration(spec.narrationScript);
      } else {
        stopNarrationSpeech();
      }
      return next;
    });
  };

  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setExportNotice('Video recording is not supported in this browser.');
      return;
    }

    setExportNotice(null);
    stopNarrationSpeech();
    isPlayingRef.current = false;
    setIsPlaying(false);
    isRecordingRef.current = true;
    setIsRecording(true);
    setRecordProgressPct(0);

    try {
      const stream = canvas.captureStream(PROCEDURAL_RECORD_FPS);
      const mimeType = pickSupportedWebmMimeType();
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });
      mediaRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      const recordingFinished = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] || 'video/webm' }));
        };
        recorder.onerror = () => reject(new Error('MediaRecorder export error.'));
      });

      drawFrame(0);
      recorder.start(250);

      const startMs = performance.now();
      await new Promise<void>((resolve) => {
        const stepRecord = (now: number) => {
          const recElapsed = (now - startMs) / 1000;
          const clamped = Math.min(PROCEDURAL_VIDEO_DURATION_SEC, recElapsed);
          elapsedRef.current = clamped;
          drawFrame(clamped);
          setElapsedSec(clamped);
          setRecordProgressPct(
            Math.min(100, Math.round((clamped / PROCEDURAL_VIDEO_DURATION_SEC) * 100)),
          );

          if (recElapsed < PROCEDURAL_VIDEO_DURATION_SEC) {
            window.requestAnimationFrame(stepRecord);
          } else {
            resolve();
          }
        };
        window.requestAnimationFrame(stepRecord);
      });

      recorder.stop();
      const videoBlob = await recordingFinished;

      const blobUrl = URL.createObjectURL(videoBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `vortex-video-${spec.seed}.webm`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    } catch {
      setExportNotice('Could not export video file on this device.');
    } finally {
      mediaRecorderRef.current = null;
      isRecordingRef.current = false;
      setIsRecording(false);
      setRecordProgressPct(0);
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount recorder error
        }
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (isAmbientMuted || !isPlaying) {
      if (audioGainRef.current && audioCtxRef.current) {
        audioGainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.2);
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) {
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 480;
        filter.connect(master);
        [82.41, 123.47, 164.81].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.value = freq;
          const g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.08 : 0.028;
          osc.connect(g).connect(filter);
          osc.start();
        });
        audioCtxRef.current = ctx;
        audioGainRef.current = master;
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      audioGainRef.current?.gain.setTargetAtTime(0.45, audioCtxRef.current.currentTime, 0.25);
    } catch {
      // Ignore blocked audio contexts
    }
  }, [isAmbientMuted, isPlaying]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const handleFullscreenToggle = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      }
    } catch {
      // Gracefully ignore restricted fullscreen requests
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="video-studio-player"
      className={`mx-auto w-full overflow-hidden rounded-2xl border border-white/12 bg-[#111116]/95 backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.65)] ${
        isFullscreen
          ? 'flex max-w-none flex-col justify-between rounded-none border-0 bg-black'
          : videoAspectRatio === '9:16'
            ? 'max-w-[380px]'
            : 'max-w-[680px]'
      }`}
    >
      {/* Clean unboxed editorial header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#16161C]/90 px-4 py-2.5">
        <div className="min-w-0">
          <h3
            data-testid="video-scene-title"
            className="truncate font-[var(--font-display)] text-sm sm:text-[15px] font-semibold text-neutral-100"
          >
            {spec.title}
          </h3>
          <p
            data-testid="video-scene-meta"
            className="truncate text-xs text-neutral-400 tabular-nums"
          >
            {spec.mood} · {videoAspectRatio} · {canvasWidth}×{canvasHeight} · 60fps · 10s
          </p>
        </div>
      </div>

      {/* Locked 16:9 or 9:16 Live 60fps Canvas */}
      <div
        className={`relative w-full bg-[#050507] ${
          videoAspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video'
        }`}
      >
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          data-testid="video-studio-canvas"
          onClick={handlePlayPause}
          className="h-full w-full cursor-pointer object-contain"
        />
      </div>

      {/* Timeline Scrubber + Playable Controls + .webm Download */}
      <div className="space-y-3 border-t border-white/10 bg-[#141419]/95 px-4 py-3">
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={PROCEDURAL_VIDEO_DURATION_SEC}
            step={0.05}
            value={Math.min(PROCEDURAL_VIDEO_DURATION_SEC, elapsedSec)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            disabled={isRecording}
            data-testid="video-timeline"
            aria-label="Video timeline"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#3B82F6] disabled:cursor-not-allowed"
          />
          <span
            data-testid="video-time-display"
            className="shrink-0 text-xs font-medium text-neutral-300 tabular-nums"
          >
            {formatVideoClock(elapsedSec)} / {formatVideoClock(PROCEDURAL_VIDEO_DURATION_SEC)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="video-play-pause"
              onClick={handlePlayPause}
              disabled={isRecording}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#3B82F6]/50 bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.3)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_22px_rgba(59,130,246,0.48)] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="video-replay"
              onClick={handleReplay}
              disabled={isRecording}
              aria-label="Replay video"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-2 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.3)] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay</span>
            </button>

            {speechSupported && (
              <button
                type="button"
                data-testid="video-narration-toggle"
                aria-pressed={voiceNarrationEnabled}
                onClick={handleToggleNarration}
                disabled={isRecording}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6] ${
                  voiceNarrationEnabled
                    ? 'border-[#3B82F6]/60 bg-[#2563EB] text-white shadow-[0_0_16px_rgba(37,99,235,0.36)]'
                    : 'border-white/12 bg-[#1A1A22] text-neutral-200 hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.3)]'
                }`}
              >
                <span>
                  {voiceNarrationEnabled ? '🔊 AI Voice Narration: ON' : '🔊 AI Voice Narration'}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="video-regenerate-btn"
              onClick={onRegenerateScene}
              disabled={isRecording}
              aria-label="Regenerate video scene"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-2 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.3)] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>Regenerate</span>
            </button>

            <button
              type="button"
              data-testid="video-mute-toggle"
              onClick={() => setIsAmbientMuted((m) => !m)}
              aria-pressed={!isAmbientMuted}
              aria-label={isAmbientMuted ? 'Unmute ambient sound' : 'Mute ambient sound'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6] ${
                !isAmbientMuted
                  ? 'border-sky-400/60 bg-[#2563EB]/30 text-sky-100'
                  : 'border-white/12 bg-[#1A1A22] text-neutral-200 hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white'
              }`}
            >
              {isAmbientMuted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>{isAmbientMuted ? 'Unmute' : 'Sound On'}</span>
            </button>

            <button
              type="button"
              data-testid="video-download-btn"
              onClick={handleDownloadVideo}
              disabled={isRecording}
              aria-label="Download HD Video"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#3B82F6]/55 bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.32)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_22px_rgba(59,130,246,0.5)] active:scale-[0.98] disabled:opacity-65 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <span>
                {isRecording
                  ? `⏳ Recording .webm (${recordProgressPct}%)`
                  : '⬇️ Download HD Video'}
              </span>
            </button>

            <button
              type="button"
              data-testid="video-fullscreen-btn"
              onClick={() => void handleFullscreenToggle()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#1A1A22] text-neutral-200 transition-all hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white active:scale-[0.98] shrink-0 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {exportNotice && <p className="text-xs text-amber-300">{exportNotice}</p>}
      </div>
    </div>
  );
}
