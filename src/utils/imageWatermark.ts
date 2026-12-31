export const OFFICIAL_VORTEX_LOGO_URL = '/assets/aistudio/Screenshot__66__86e472c2.png';

export interface WatermarkLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  margin: number;
  paddingX: number;
  iconSize: number;
  iconX: number;
  iconY: number;
  textX: number;
  textY: number;
  fontSize: number;
}

/**
 * Computes proportional bottom-right pill coordinates sized to cleanly cover
 * Draws an opaque, branded "Vortex AI" bottom-right badge on exported PNG images.
 */
export function computeWatermarkLayout(
  imageWidth: number,
  imageHeight: number,
): WatermarkLayout {
  const safeW = Math.max(256, Math.round(imageWidth));
  const safeH = Math.max(256, Math.round(imageHeight));
  const minDim = Math.min(safeW, safeH);

  const margin = Math.max(6, Math.round(minDim * 0.008));
  const height = Math.max(42, Math.round(minDim * 0.072));
  const width = Math.max(176, Math.round(Math.max(height * 3.7, safeW * 0.305)));
  const radius = Math.round(height * 0.32);

  const x = Math.max(0, safeW - width - margin);
  const y = Math.max(0, safeH - height - margin);

  const paddingX = Math.max(11, Math.round(height * 0.25));
  const iconSize = Math.max(24, Math.round(height * 0.62));
  const iconX = x + paddingX;
  const iconY = y + Math.round((height - iconSize) / 2);

  const fontSize = Math.max(15, Math.round(height * 0.41));
  const gap = Math.max(9, Math.round(height * 0.2));
  const textX = iconX + iconSize + gap;
  const textY = y + height / 2;

  return {
    x,
    y,
    width,
    height,
    radius,
    margin,
    paddingX,
    iconSize,
    iconX,
    iconY,
    textX,
    textY,
    fontSize,
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image for canvas watermark: ${src}`));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws a generated image onto an offscreen HTML5 Canvas, paints a dark frosted
 * "Vortex AI" pill with the official circular logo over the bottom-right corner,
 * and exports a clean PNG Blob.
 */
export async function bakeVortexWatermarkPng(
  sourceBlob: Blob,
  logoUrl: string = OFFICIAL_VORTEX_LOGO_URL,
): Promise<Blob> {
  const sourceObjectUrl = URL.createObjectURL(sourceBlob);

  try {
    const baseImg = await loadImageElement(sourceObjectUrl);
    const width = baseImg.naturalWidth || 1024;
    const height = baseImg.naturalHeight || 1024;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('HTML5 Canvas 2D context unavailable.');
    }

    ctx.drawImage(baseImg, 0, 0, width, height);

    const layout = computeWatermarkLayout(width, height);

    // Sleek opaque dark pill with outer drop shadow & cyan rim (fully masks underlying watermark)
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = Math.max(10, Math.round(layout.height * 0.35));
    ctx.shadowOffsetY = Math.max(2, Math.round(layout.height * 0.08));

    const pillGrad = ctx.createLinearGradient(
      layout.x,
      layout.y,
      layout.x + layout.width,
      layout.y + layout.height,
    );
    pillGrad.addColorStop(0, '#050811');
    pillGrad.addColorStop(0.55, '#090F1E');
    pillGrad.addColorStop(1, '#100C26');

    drawRoundedRectPath(ctx, layout.x, layout.y, layout.width, layout.height, layout.radius);
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.restore();

    // Glowing cyan/purple pill border
    ctx.save();
    drawRoundedRectPath(ctx, layout.x, layout.y, layout.width, layout.height, layout.radius);
    const borderGrad = ctx.createLinearGradient(
      layout.x,
      layout.y,
      layout.x + layout.width,
      layout.y + layout.height,
    );
    borderGrad.addColorStop(0, 'rgba(0, 229, 255, 0.62)');
    borderGrad.addColorStop(1, 'rgba(124, 58, 237, 0.58)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = Math.max(1.5, layout.height * 0.032);
    ctx.stroke();
    ctx.restore();

    // Circular Vortex logo icon
    const iconCenterX = layout.iconX + layout.iconSize / 2;
    const iconCenterY = layout.iconY + layout.iconSize / 2;
    const iconRadius = layout.iconSize / 2;

    let logoImg: HTMLImageElement | null = null;
    try {
      logoImg = await loadImageElement(logoUrl);
    } catch {
      logoImg = null;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(iconCenterX, iconCenterY, iconRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#07090E';
    ctx.fillRect(layout.iconX, layout.iconY, layout.iconSize, layout.iconSize);

    if (logoImg) {
      const zoom = 1.18;
      const drawSize = layout.iconSize * zoom;
      const offset = (drawSize - layout.iconSize) / 2;
      ctx.drawImage(
        logoImg,
        layout.iconX - offset,
        layout.iconY - offset,
        drawSize,
        drawSize,
      );
    } else {
      const fallbackGrad = ctx.createLinearGradient(
        layout.iconX,
        layout.iconY,
        layout.iconX + layout.iconSize,
        layout.iconY + layout.iconSize,
      );
      fallbackGrad.addColorStop(0, '#00E5FF');
      fallbackGrad.addColorStop(1, '#7C3AED');
      ctx.fillStyle = fallbackGrad;
      ctx.fillRect(layout.iconX, layout.iconY, layout.iconSize, layout.iconSize);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(iconCenterX, iconCenterY, iconRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.lineWidth = Math.max(1, layout.height * 0.025);
    ctx.stroke();
    ctx.restore();

    // Glowing "Vortex AI" label
    ctx.save();
    ctx.font = `700 ${layout.fontSize}px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0, 229, 255, 0.68)';
    ctx.shadowBlur = Math.max(6, Math.round(layout.fontSize * 0.45));
    ctx.fillStyle = '#ECFEFF';
    ctx.fillText('Vortex AI', layout.textX, layout.textY + 1);
    ctx.restore();

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode watermarked PNG image.'));
        }
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(sourceObjectUrl);
  }
}
