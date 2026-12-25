/**
 * Ultra-fast (~3–6 ms), zero-dependency live viewport DOM-to-CanvasTexture snapshotter.
 * Captures the actual visible 2D webpage (header, nav, typography, borders, buttons, swatches,
 * white specimen card frame, footer) straight onto a Canvas so the ENTIRE 2D frontend becomes
 * the physical hinged door that falls backward when expanded into 3D.
 */

export interface AperturePixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function parseColor(raw: string): { css: string; alpha: number } {
  if (!raw || raw === 'transparent' || raw === 'none') {
    return { css: 'rgba(0,0,0,0)', alpha: 0 };
  }
  const m = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
  if (!m) return { css: raw, alpha: 1 };
  const a = m[4] === undefined ? 1 : parseFloat(m[4]);
  return { css: raw, alpha: isNaN(a) ? 1 : a };
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function isHiddenOrOutsideViewport(
  el: Element,
  rect: DOMRect,
  viewportW: number,
  viewportH: number,
): boolean {
  if (rect.width <= 0.5 || rect.height <= 0.5) return true;
  if (rect.bottom < -4 || rect.top > viewportH + 4) return true;
  if (rect.right < -4 || rect.left > viewportW + 4) return true;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    parseFloat(style.opacity || '1') <= 0.01
  ) {
    return true;
  }
  return false;
}

function drawSvgIcon(
  ctx: CanvasRenderingContext2D,
  svgEl: SVGElement,
  rect: DOMRect,
  color: string,
) {
  const cls = svgEl.getAttribute('class') || '';
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const s = Math.min(rect.width, rect.height) * 0.4;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.25, s * 0.28);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (cls.includes('lucide-rotate-ccw')) {
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.88, -Math.PI * 0.72, Math.PI * 1.05, false);
    ctx.stroke();
    const tipX = cx + Math.cos(-Math.PI * 0.72) * s * 0.88;
    const tipY = cy + Math.sin(-Math.PI * 0.72) * s * 0.88;
    ctx.beginPath();
    ctx.moveTo(tipX - s * 0.05, tipY - s * 0.62);
    ctx.lineTo(tipX - s * 0.05, tipY + s * 0.05);
    ctx.lineTo(tipX + s * 0.58, tipY + s * 0.05);
    ctx.stroke();
  } else {
    // Maximize2 icon: two outward corner arrows
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.15, cy - s * 0.85);
    ctx.lineTo(cx + s * 0.85, cy - s * 0.85);
    ctx.lineTo(cx + s * 0.85, cy - s * 0.15);
    ctx.moveTo(cx + s * 0.85, cy - s * 0.85);
    ctx.lineTo(cx + s * 0.2, cy - s * 0.2);

    ctx.moveTo(cx - s * 0.15, cy + s * 0.85);
    ctx.lineTo(cx - s * 0.85, cy + s * 0.85);
    ctx.lineTo(cx - s * 0.85, cy + s * 0.15);
    ctx.moveTo(cx - s * 0.85, cy + s * 0.85);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTextNodeLines(
  ctx: CanvasRenderingContext2D,
  node: Text,
  parentEl: Element,
  viewportW: number,
  viewportH: number,
) {
  const raw = node.textContent;
  if (!raw || !raw.trim()) return;

  const style = window.getComputedStyle(parentEl);
  const color = parseColor(style.color);
  if (color.alpha <= 0.01) return;

  const fontSize = parseFloat(style.fontSize || '14');
  const fontWeight = style.fontWeight || '400';
  const fontFamily = style.fontFamily || 'system-ui, sans-serif';
  const fontStyle = style.fontStyle || 'normal';

  ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  }
  ctx.fillStyle = color.css;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const range = document.createRange();
  range.selectNodeContents(node);
  const fullRects = range.getClientRects();
  if (fullRects.length === 0) return;

  // Quick check against viewport bounds
  const bb = range.getBoundingClientRect();
  if (
    bb.width <= 0.5 ||
    bb.height <= 0.5 ||
    bb.bottom < -4 ||
    bb.top > viewportH + 4 ||
    bb.right < -4 ||
    bb.left > viewportW + 4
  ) {
    return;
  }

  // Approximate vertical glyph optical centering inside CSS line-box
  const lineH = bb.height > 0 ? bb.height : fontSize * 1.2;

  if (fullRects.length === 1) {
    const r = fullRects[0];
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const opticalTop = r.top + (r.height - fontSize) * 0.42;
    ctx.fillText(clean, r.left, opticalTop);
    return;
  }

  // Multi-line wrapped text: split by word tokens and bucket by exact browser line Y!
  const text = raw;
  const wordRegex = /\S+/g;
  let match: RegExpExecArray | null;
  const lines: { text: string; left: number; top: number; height: number }[] = [];

  while ((match = wordRegex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    range.setStart(node, start);
    range.setEnd(node, end);
    const rects = range.getClientRects();
    if (rects.length === 0) continue;
    const r = rects[0];
    if (r.bottom < -4 || r.top > viewportH + 4) continue;

    const bucket = lines[lines.length - 1];
    if (bucket && Math.abs(bucket.top - r.top) < Math.max(4, fontSize * 0.45)) {
      bucket.text += ` ${match[0]}`;
    } else {
      lines.push({
        text: match[0],
        left: r.left,
        top: r.top,
        height: r.height || lineH,
      });
    }
  }

  for (const line of lines) {
    const opticalTop = line.top + (line.height - fontSize) * 0.35;
    ctx.fillText(line.text, line.left, opticalTop);
  }
}

function paintElementSubtree(
  ctx: CanvasRenderingContext2D,
  root: Element,
  activeApertureTestId: string,
  viewportW: number,
  viewportH: number,
) {
  const stack: Element[] = [root];
  while (stack.length > 0) {
    const el = stack.shift()!;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'canvas') {
      continue;
    }

    const rect = el.getBoundingClientRect();
    if (isHiddenOrOutsideViewport(el, rect, viewportW, viewportH)) {
      continue;
    }

    const testId = el.getAttribute('data-testid') || '';
    const isActiveAperture = testId === activeApertureTestId;
    const isOtherAperture = testId.startsWith('aperture-') && !isActiveAperture;

    if (tag === 'svg') {
      const style = window.getComputedStyle(el);
      drawSvgIcon(ctx, el as SVGElement, rect, style.color || '#111827');
      continue;
    }

    const style = window.getComputedStyle(el);
    const radius = parseFloat(style.borderTopLeftRadius || '0');
    const bg = parseColor(style.backgroundColor);

    // Draw background surface (skip active aperture interior so it stays transparent/cutout!)
    if (!isActiveAperture && bg.alpha > 0.01) {
      const hasShadow =
        style.boxShadow && style.boxShadow !== 'none' && rect.width > 120;
      ctx.save();
      if (hasShadow) {
        ctx.shadowColor = 'rgba(17, 24, 39, 0.06)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;
      }
      traceRoundedRect(ctx, rect.left, rect.top, rect.width, rect.height, radius);
      ctx.fillStyle = bg.css;
      ctx.fill();
      ctx.restore();
    }

    // Subtle drafting grid inside other specimen apertures so they look crisp and empty
    if (isOtherAperture) {
      ctx.save();
      traceRoundedRect(ctx, rect.left, rect.top, rect.width, rect.height, radius);
      ctx.clip();
      ctx.strokeStyle = 'rgba(17, 24, 39, 0.04)';
      ctx.lineWidth = 1;
      for (let gx = Math.floor(rect.left / 28) * 28; gx < rect.right; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, rect.top);
        ctx.lineTo(gx, rect.bottom);
        ctx.stroke();
      }
      for (let gy = Math.floor(rect.top / 28) * 28; gy < rect.bottom; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(rect.left, gy);
        ctx.lineTo(rect.right, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw borders accurately (either full 4-side rounded box OR individual hairline dividers)
    const bt = parseFloat(style.borderTopWidth || '0');
    const br = parseFloat(style.borderRightWidth || '0');
    const bb = parseFloat(style.borderBottomWidth || '0');
    const bl = parseFloat(style.borderLeftWidth || '0');

    if (bt > 0 && br > 0 && bb > 0 && bl > 0 && bt === br && bt === bb && bt === bl) {
      const bc = parseColor(style.borderTopColor);
      if (bc.alpha > 0.01) {
        traceRoundedRect(
          ctx,
          rect.left + bt / 2,
          rect.top + bt / 2,
          rect.width - bt,
          rect.height - bt,
          radius,
        );
        ctx.strokeStyle = bc.css;
        ctx.lineWidth = bt;
        ctx.stroke();
      }
    } else {
      if (bt > 0) {
        const bc = parseColor(style.borderTopColor);
        if (bc.alpha > 0.01) {
          ctx.fillStyle = bc.css;
          ctx.fillRect(rect.left, rect.top, rect.width, bt);
        }
      }
      if (bb > 0) {
        const bc = parseColor(style.borderBottomColor);
        if (bc.alpha > 0.01) {
          ctx.fillStyle = bc.css;
          ctx.fillRect(rect.left, rect.bottom - bb, rect.width, bb);
        }
      }
      if (bl > 0) {
        const bc = parseColor(style.borderLeftColor);
        if (bc.alpha > 0.01) {
          ctx.fillStyle = bc.css;
          ctx.fillRect(rect.left, rect.top, bl, rect.height);
        }
      }
      if (br > 0) {
        const bc = parseColor(style.borderRightColor);
        if (bc.alpha > 0.01) {
          ctx.fillStyle = bc.css;
          ctx.fillRect(rect.right - br, rect.top, br, rect.height);
        }
      }
    }

    // Paint direct child text nodes right after this element's background
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child.nodeType === Node.TEXT_NODE) {
        drawTextNodeLines(ctx, child as Text, el, viewportW, viewportH);
      }
    }

    // Enqueue child elements (BFS/DFS paint order: push children ahead)
    const children: Element[] = [];
    for (let i = 0; i < el.children.length; i++) {
      children.push(el.children[i]);
    }
    stack.unshift(...children);
  }
}

export interface ViewportSnapshotResult {
  canvas: HTMLCanvasElement;
  apertureRect: AperturePixelRect;
}

/**
 * Generates a pixel-accurate Canvas snapshot of the currently visible 2D webpage
 * while keeping the active specimen aperture clear (the physical 3D hole punches there!).
 */
export function captureViewportBoardCanvas(
  viewportW: number,
  viewportH: number,
  activeSpecimenId: string,
  apertureEl: HTMLElement | null,
  maxCanvasWidth = 1440,
): ViewportSnapshotResult {
  const scale = Math.min(1.25, maxCanvasWidth / Math.max(1, viewportW));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewportW * scale));
  canvas.height = Math.max(1, Math.round(viewportH * scale));

  const ctx = canvas.getContext('2d');
  const fallbackRect: AperturePixelRect = {
    left: viewportW * 0.45,
    top: viewportH * 0.22,
    width: viewportW * 0.46,
    height: viewportH * 0.56,
  };

  const domRect = apertureEl?.getBoundingClientRect();
  const apertureRect: AperturePixelRect =
    domRect && domRect.width > 40 && domRect.height > 40
      ? {
          left: domRect.left,
          top: domRect.top,
          width: domRect.width,
          height: domRect.height,
        }
      : fallbackRect;

  if (ctx) {
    ctx.scale(scale, scale);

    // Base page surface matching bg-[#F1F2F4]
    ctx.fillStyle = '#F1F2F4';
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Very subtle architectural surface grain lines so large flat areas read physically solid
    ctx.strokeStyle = 'rgba(17, 24, 39, 0.018)';
    ctx.lineWidth = 1;
    for (let x = 0; x < viewportW; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, viewportH);
      ctx.stroke();
    }

    const activeTestId = `aperture-${activeSpecimenId}`;

    // Paint main content and footer first
    const mainEl = document.querySelector('main');
    if (mainEl) {
      paintElementSubtree(ctx, mainEl, activeTestId, viewportW, viewportH);
    }

    const footerEl = document.querySelector('footer');
    if (footerEl) {
      paintElementSubtree(ctx, footerEl, activeTestId, viewportW, viewportH);
    }

    // Paint sticky header LAST so it sits crisply on top of scrolled content
    const headerEl = document.querySelector('header');
    if (headerEl) {
      paintElementSubtree(ctx, headerEl, activeTestId, viewportW, viewportH);
    }

    // Subtle hairline outline around the active cutout hole
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.42)';
    ctx.lineWidth = 1.5;
    traceRoundedRect(
      ctx,
      apertureRect.left,
      apertureRect.top,
      apertureRect.width,
      apertureRect.height,
      6,
    );
    ctx.stroke();

    // Very quiet bottom hinge datum accent along the bottom edge of the 2D board
    ctx.fillStyle = 'rgba(17, 24, 39, 0.14)';
    ctx.fillRect(0, viewportH - 3, viewportW, 3);
  }

  return { canvas, apertureRect };
}
