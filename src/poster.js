// Pure HTML5 Canvas 2D renderer for museum-grade 1200x630 Foil-Stamped 2026 Yearbook Poster PNG.
// Zero external image dependencies — crisp typography, foil frame, Q1–Q4 constellation arc, and Netlify DB stamp.

import { ARCHETYPES } from './shared/domain.mjs';

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = '';
  let idx = 0;

  while (idx < words.length) {
    const word = words[idx];
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
      idx += 1;
    } else if (!current) {
      // Single very long token — trim to fit
      let trimmed = word;
      while (trimmed.length > 2 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines.push(`${trimmed}…`);
      idx += 1;
      if (lines.length === maxLines) return lines;
    } else {
      lines.push(current);
      current = '';
      if (lines.length === maxLines - 1) {
        // Fill the final allowed line cleanly with remaining words
        let finalLine = '';
        let overflowed = false;
        while (idx < words.length) {
          const next = finalLine ? `${finalLine} ${words[idx]}` : words[idx];
          if (ctx.measureText(next).width <= maxWidth) {
            finalLine = next;
            idx += 1;
          } else {
            overflowed = true;
            break;
          }
        }
        if (overflowed) {
          if (!finalLine) finalLine = words[idx];
          while (finalLine.length > 3 && ctx.measureText(`${finalLine}…`).width > maxWidth) {
            finalLine = finalLine.slice(0, -1);
          }
          finalLine = `${finalLine.trimEnd()}…`;
        }
        lines.push(finalLine);
        return lines;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderYearbookPoster(canvas, log, dbModeLabel = 'NETLIFY DATABASE · POSTGRES') {
  const W = 1200;
  const H = 630;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const archMeta = ARCHETYPES.find((a) => a.id === log.archetype) || ARCHETYPES[0];
  const accent = archMeta.accent || '#F5C451';

  // 1. Deep Midnight Indigo Cotton Rag Paper Base
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#0B1120');
  bgGrad.addColorStop(0.55, '#101A33');
  bgGrad.addColorStop(1, '#090F1E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold & mint atmospheric studio glow
  const glowGold = ctx.createRadialGradient(220, 120, 10, 220, 120, 440);
  glowGold.addColorStop(0, 'rgba(245, 196, 81, 0.14)');
  glowGold.addColorStop(1, 'rgba(245, 196, 81, 0)');
  ctx.fillStyle = glowGold;
  ctx.fillRect(0, 0, W, H);

  const glowMint = ctx.createRadialGradient(1020, 480, 10, 1020, 480, 380);
  glowMint.addColorStop(0, 'rgba(52, 211, 153, 0.12)');
  glowMint.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = glowMint;
  ctx.fillRect(0, 0, W, H);

  // Subtle archival dot grain
  ctx.fillStyle = 'rgba(245, 196, 81, 0.055)';
  for (let gx = 28; gx < W; gx += 28) {
    for (let gy = 28; gy < H; gy += 28) {
      ctx.fillRect(gx, gy, 1.3, 1.3);
    }
  }

  // 2. Double Foil-Stamped Editorial Border
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.6)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 14);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 196, 81, 0.18)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 10);
  ctx.stroke();

  // Top Header Strip
  ctx.fillStyle = '#F5C451';
  ctx.font = '600 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('✦ SHIPLOG 2026 · YEAR IN REVIEW ALMANAC · EDITION MMXXVI', 56, 66);

  // Right Database Badge Pill
  const badgeText = `● ${dbModeLabel}`;
  ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
  const badgeW = Math.min(360, ctx.measureText(badgeText).width + 28);
  const badgeX = W - 56 - badgeW;
  drawRoundedRect(ctx, badgeX, 47, badgeW, 28, 14);
  ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#34D399';
  ctx.fillText(badgeText, badgeX + 14, 65);

  // Divider line under masthead
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.22)';
  ctx.beginPath();
  ctx.moveTo(56, 86);
  ctx.lineTo(W - 56, 86);
  ctx.stroke();

  // 3. Left Column — Builder Identity, Serif Headline, Milestones & Lesson (zero overlap guaranteed)
  const leftX = 56;
  const leftW = 674;

  // Archetype Ribbon
  const archLabel = `${archMeta.code} · ${log.archetype.toUpperCase()}`;
  ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
  const archW = ctx.measureText(archLabel).width + 24;
  drawRoundedRect(ctx, leftX, 102, archW, 26, 13);
  ctx.fillStyle = 'rgba(12, 18, 34, 0.85)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillText(archLabel, leftX + 12, 119);

  // Builder Handle
  ctx.fillStyle = '#34D399';
  ctx.font = '600 14px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`${log.displayName}  ${log.builderHandle}`, leftX + archW + 16, 120);

  // Main Serif Title (max 2 full wrapped lines)
  ctx.fillStyle = '#F4F1EA';
  ctx.font = '700 34px "Fraunces", Georgia, serif';
  const titleLines = wrapLines(ctx, log.title, leftW, 2);
  let cursorY = 166;
  for (const line of titleLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += 40;
  }

  // Primary stack subtitle
  ctx.fillStyle = '#93A1BE';
  ctx.font = '500 13px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`STACK: ${log.primaryStack}   ·   SHIPPED: ${log.shippedCount} MILESTONES`, leftX, cursorY + 2);
  cursorY += 20;

  // Lesson Pull-Quote Box pinned cleanly above footer
  const lessonY = 468;
  const lessonH = 88;
  const maxMilestonesBottom = lessonY - 14;
  const rowH = 38;
  const rowGap = 8;

  const milestones = (log.milestones || []).slice(0, 4);
  for (const m of milestones) {
    if (cursorY + rowH > maxMilestonesBottom) break;
    drawRoundedRect(ctx, leftX, cursorY, leftW, rowH, 8);
    ctx.fillStyle = 'rgba(22, 32, 58, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Quarter Pill
    drawRoundedRect(ctx, leftX + 10, cursorY + 8, 38, 22, 5);
    ctx.fillStyle = 'rgba(245, 196, 81, 0.16)';
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(m.quarter, leftX + 21, cursorY + 23);

    // Impact right-aligned
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    const impactStr = String(m.impact || '').slice(0, 26);
    const impactW = ctx.measureText(impactStr).width;
    ctx.fillStyle = '#34D399';
    ctx.fillText(impactStr, leftX + leftW - impactW - 14, cursorY + 23);

    // Milestone title truncated cleanly
    const availTitleW = leftW - impactW - 92;
    ctx.fillStyle = '#F4F1EA';
    ctx.font = '600 14px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    const [mLine] = wrapLines(ctx, m.title, Math.max(180, availTitleW), 1);
    ctx.fillText(mLine || m.title, leftX + 58, cursorY + 24);

    cursorY += rowH + rowGap;
  }

  // Lesson Pull-Quote Box
  drawRoundedRect(ctx, leftX, lessonY, leftW, lessonH, 10);
  ctx.fillStyle = 'rgba(245, 196, 81, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.36)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#F5C451';
  ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('2026 HARD-WON LESSON', leftX + 16, lessonY + 22);

  ctx.fillStyle = '#FDE68A';
  ctx.font = 'italic 500 16px "Fraunces", Georgia, serif';
  const lessonLines = wrapLines(ctx, `“${log.lesson2026}”`, leftW - 32, 2);
  let ly = lessonY + 46;
  for (const l of lessonLines) {
    ctx.fillText(l, leftX + 16, ly);
    ly += 22;
  }

  // 4. Right Column — Foil Seal Emblem + Q1–Q4 Constellation Arc + Stamps
  const rightX = 762;
  const rightW = 382;

  // Foil Seal Card
  drawRoundedRect(ctx, rightX, 102, rightW, 214, 14);
  ctx.fillStyle = 'rgba(18, 26, 47, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Concentric Gold Seal Ring (generous radius so label never touches dashed stroke)
  const cx = rightX + rightW / 2;
  const cy = 196;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245, 196, 81, 0.08)';
  ctx.fill();
  ctx.strokeStyle = '#F5C451';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 69, 0, Math.PI * 2);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  const valStr = String(log.keyMetricValue || '2026');
  ctx.font = valStr.length > 6 ? '700 26px "JetBrains Mono", Consolas, monospace' : '700 34px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(valStr, cx, cy + 6);

  ctx.fillStyle = '#C5CEDF';
  ctx.font = '600 10px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const [lblLine] = wrapLines(ctx, String(log.keyMetricLabel || 'Shipped Metric').toUpperCase(), 116, 1);
  ctx.fillText(lblLine || '2026 METRIC', cx, cy + 28);

  ctx.fillStyle = '#93A1BE';
  ctx.font = '500 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('VERIFIED 2026 FOIL SEAL', cx, 300);
  ctx.textAlign = 'left';

  // Q1–Q4 Constellation Arc Plate
  drawRoundedRect(ctx, rightX, 332, rightW, 150, 12);
  ctx.fillStyle = 'rgba(18, 26, 47, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#F5C451';
  ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('Q1 → Q4 MOMENTUM CONSTELLATION', rightX + 18, 356);

  const scores = log.quarterScores || [1, 1, 1, 1];
  const maxScore = Math.max(1, ...scores);
  const pts = scores.map((val, idx) => {
    const px = rightX + 46 + idx * 96;
    const py = 442 - (val / maxScore) * 56;
    return { px, py, val, q: `Q${idx + 1}` };
  });

  ctx.strokeStyle = 'rgba(197, 206, 223, 0.12)';
  ctx.lineWidth = 1;
  for (let g = 0; g < 3; g += 1) {
    const gy = 384 + g * 29;
    ctx.beginPath();
    ctx.moveTo(rightX + 20, gy);
    ctx.lineTo(rightX + rightW - 20, gy);
    ctx.stroke();
  }

  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.px, p.py);
    else ctx.lineTo(p.px, p.py);
  });
  const lineGrad = ctx.createLinearGradient(rightX + 40, 0, rightX + rightW - 40, 0);
  lineGrad.addColorStop(0, '#FF6B6B');
  lineGrad.addColorStop(0.5, '#F5C451');
  lineGrad.addColorStop(1, '#34D399');
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 3;
  ctx.stroke();

  const nodeColors = ['#FF6B6B', '#F5C451', '#FBBF24', '#34D399'];
  pts.forEach((p, idx) => {
    ctx.beginPath();
    ctx.arc(p.px, p.py, 7, 0, Math.PI * 2);
    ctx.fillStyle = nodeColors[idx];
    ctx.fill();
    ctx.strokeStyle = '#0C1222';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#C5CEDF';
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${p.q} (${p.val})`, p.px, 466);
  });
  ctx.textAlign = 'left';

  // Community Reactions Summary Plate
  drawRoundedRect(ctx, rightX, 498, rightW, 58, 10);
  ctx.fillStyle = 'rgba(22, 32, 58, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.24)';
  ctx.stroke();

  const rx = log.reactions || { ship: 0, grit: 0, craft: 0, legend: 0 };
  const stampItems = [
    `🚀 ${rx.ship}`,
    `🔥 ${rx.grit}`,
    `✨ ${rx.craft}`,
    `🏆 ${rx.legend}`
  ];
  ctx.font = '600 15px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = '#F4F1EA';
  stampItems.forEach((txt, i) => {
    ctx.fillText(txt, rightX + 20 + i * 90, 533);
  });

  // 5. Footer Archival Stamp
  ctx.fillStyle = '#93A1BE';
  ctx.font = '500 12px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`PERMANENT SLUG: /?slug=${log.slug}`, 56, 586);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F5C451';
  ctx.fillText('SHIPLOG 2026 · NETLIFY DATABASE · 0001_init.sql', W - 56, 586);
  ctx.textAlign = 'left';

  return canvas;
}
