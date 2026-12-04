import { WantedPosterData } from './types';

function getCrimeTitle(chaos: number, cash: number): string {
  if (cash >= 5000 || chaos >= 1500) return 'PUBLIC ENEMY #1 OF OFFICE HR';
  if (cash >= 2500 || chaos >= 800) return 'CERTIFIED 3D MENACE TO SOCIETY';
  if (cash >= 1000 || chaos >= 400) return 'SERIAL DESK GOBLIN';
  return 'SUSPICIOUSLY TINY BURGLAR';
}

export function renderWantedPoster(canvas: HTMLCanvasElement, data: WantedPosterData): Promise<void> {
  return new Promise((resolve) => {
    const W = 760;
    const H = 1020;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Warm parchment background
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#f5e4bc');
    grad.addColorStop(0.5, '#ebd29d');
    grad.addColorStop(1, '#dcba7c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle distressed paper speckles
    ctx.fillStyle = 'rgba(110, 68, 28, 0.07)';
    for (let i = 0; i < 180; i++) {
      const rx = (i * 97) % W;
      const ry = (i * 173) % H;
      ctx.fillRect(rx, ry, (i % 5) + 2, (i % 4) + 2);
    }

    // Double vintage western border
    ctx.strokeStyle = '#3b2010';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.lineWidth = 3;
    ctx.strokeRect(40, 40, W - 80, H - 80);

    // Top Header: WANTED
    ctx.fillStyle = '#991b1b';
    ctx.font = '900 92px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText('WANTED', W / 2, 132);

    ctx.fillStyle = '#3b2010';
    ctx.font = '900 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('— DEAD OR WADDLING · OFFICE SECURITY ALERT —', W / 2, 168);

    // Mugshot frame box
    const mx = 96;
    const my = 192;
    const mw = W - 192;
    const mh = 370;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(mx, my, mw, mh);

    const drawBottomDetails = () => {
      // Mugshot height ruler lines overlaid softly on right edge
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.textAlign = 'right';
      const marks = ["3'0\"", "2'6\"", "2'0\"", "1'6\"", "1'0\""];
      for (let i = 0; i < marks.length; i++) {
        const y = my + 48 + i * 68;
        ctx.beginPath();
        ctx.moveTo(mx + mw - 60, y);
        ctx.lineTo(mx + mw - 8, y);
        ctx.stroke();
        ctx.fillText(marks[i], mx + mw - 12, y - 6);
      }

      // Frame border around mugshot
      ctx.strokeStyle = '#3b2010';
      ctx.lineWidth = 6;
      ctx.strokeRect(mx, my, mw, mh);

      // Slanted red rubber stamp
      ctx.save();
      ctx.translate(mx + mw - 110, my + mh - 46);
      ctx.rotate(-0.18);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
      ctx.fillRect(-120, -28, 240, 56);
      ctx.strokeRect(-120, -28, 240, 56);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 20px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MESHY 3D SUSPECT', 0, 7);
      ctx.restore();

      // Bounty amount
      ctx.textAlign = 'center';
      ctx.fillStyle = '#3b2010';
      ctx.font = '900 24px Georgia, serif';
      ctx.fillText('TOTAL STOLEN BOUNTY', W / 2, 616);

      ctx.fillStyle = '#15803d';
      ctx.font = '900 74px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`$${data.cash.toLocaleString()}`, W / 2, 692);

      // Crime Rank Ribbon
      ctx.fillStyle = '#3b2010';
      ctx.fillRect(96, 718, W - 192, 46);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 21px -apple-system, sans-serif';
      ctx.fillText(getCrimeTitle(data.chaosScore, data.cash), W / 2, 749);

      // Structured Rap Sheet Details
      ctx.textAlign = 'left';
      const rows = [
        ['SUSPECT ALIAS:', data.characterName],
        ['BIGGEST HEIST:', `${data.biggestLootName} ($${data.biggestLootValue.toLocaleString()})`],
        ['ITEMS STOLEN:', `${data.stolenCount} Oversized Office Props`],
        ['CHAOS & SLIPPERS:', `${data.chaosScore.toLocaleString()} Chaos · Flattened ${data.pancakesSurvived}x`],
      ];

      let ry = 804;
      for (const [k, v] of rows) {
        ctx.fillStyle = '#7c2d12';
        ctx.font = '900 18px -apple-system, sans-serif';
        ctx.fillText(k, 98, ry);
        ctx.fillStyle = '#1c1917';
        ctx.font = '700 19px -apple-system, sans-serif';
        ctx.fillText(v.slice(0, 36), 282, ry);
        ry += 36;
      }

      // Footer tagline
      ctx.textAlign = 'center';
      ctx.fillStyle = '#57361d';
      ctx.font = '800 16px -apple-system, sans-serif';
      ctx.fillText('GNOME HEIST 3D  ·  POWERED BY MESHY 3D  ·  SHARE YOUR HEIST!', W / 2, 968);
      resolve();
    };

    if (data.mugshotDataUrl) {
      const img = new Image();
      img.onload = () => {
        // Center-crop the live 3D screenshot cleanly into the mugshot box
        const imgRatio = img.width / img.height;
        const boxRatio = mw / mh;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgRatio > boxRatio) {
          sw = img.height * boxRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / boxRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, mx, my, mw, mh);
        drawBottomDetails();
      };
      img.onerror = () => drawBottomDetails();
      img.src = data.mugshotDataUrl;
    } else {
      drawBottomDetails();
    }
  });
}
