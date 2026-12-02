import QRCode from 'qrcode';

export function haptic(pattern = 10) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore
  }
}

export async function generateRoomQrDataUrl(url) {
  try {
    return await QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: {
        dark: '#111113',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    });
  } catch {
    return null;
  }
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatSentence(blackText, answers) {
  const parts = String(blackText || '').split('______');
  if (parts.length === 1) {
    const extra = answers.filter(Boolean).join(' / ');
    return extra ? `${blackText}\n\n→ ${extra}` : blackText;
  }
  let out = '';
  parts.forEach((p, i) => {
    out += p;
    if (i < parts.length - 1) {
      let ans = (answers[i] || '________').trim();
      if (ans.endsWith('.') && !ans.endsWith('...') && parts[i + 1]) {
        if (/^[.,?!:;)\s\wáéíóúâêôãõçÁÉÍÓÚÂÊÔÃÕÇ/]/i.test(parts[i + 1])) {
          ans = ans.slice(0, -1);
        }
      }
      out += `「${ans}」`;
    }
  });
  return out;
}

export async function exportHallCardAsPng({ blackCard, answers = [], winnerName = '', round = 1 }) {
  const W = 720;
  const H = 1008; // Exact 5:7 Poker Card ratio @ 2x Retina
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background matte studio canvas
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, W, H);

  // Subtle gradient sheen
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1d1d22');
  grad.addColorStop(0.55, '#0d0d10');
  grad.addColorStop(1, '#070709');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle inner card frame
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Eyebrow
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(`HALL DA FAMA · RODADA ${round}`, 64, 92);

  // Main filled sentence
  const fullText = formatSentence(blackCard?.text || '', answers);
  const paragraphs = fullText.split('\n');
  const fontSize = fullText.length > 130 ? 34 : fullText.length > 80 ? 40 : 48;
  const lineH = Math.round(fontSize * 1.28);
  ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
  ctx.fillStyle = '#ffffff';

  let y = 166;
  const maxW = W - 128;
  for (const para of paragraphs) {
    if (!para.trim()) {
      y += Math.round(lineH * 0.5);
      continue;
    }
    const lines = wrapCanvasText(ctx, para, maxW);
    for (const ln of lines) {
      if (y > H - 200) break;
      ctx.fillText(ln, 64, y);
      y += lineH;
    }
  }

  // Winner pill badge
  if (winnerName) {
    const badgeText = `VENCEDOR: ${winnerName.toUpperCase()}`;
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    const tw = ctx.measureText(badgeText).width;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(64, H - 172, tw + 36, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#111113';
    ctx.fillText(badgeText, 82, H - 140);
  }

  // Footer branding
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText('Cartas Contra a Humanidade — Online PT-BR', 64, H - 72);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;

  const file = new File([blob], `cah-rodada-${round}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Cartas Contra a Humanidade · Rodada ${round}`,
        text: `${winnerName} venceu a rodada ${round}!`,
        files: [file],
      });
      return;
    } catch {
      // User cancelled or fallback to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cah-rodada-${round}.png`;
  a.click();
  URL.revokeObjectURL(url);
}
