import { Lang, TRANSLATIONS } from '../i18n';
import {
  getActivePhaseIndex,
  LUNAR_PHASES,
  SimulationState,
  SYNODIC_MONTH_DAYS,
} from '../types';

function drawMiniMoon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  phase: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#151e33';
  ctx.fill();
  ctx.clip();

  const p = ((phase % 1) + 1) % 1;
  const litColor = '#e6f1ff';
  const darkColor = '#151e33';

  if (p > 0.01 && p < 0.99) {
    const waxing = p < 0.5;
    const halfAngle = waxing ? -Math.PI / 2 : Math.PI / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, halfAngle, halfAngle + Math.PI, false);
    ctx.fillStyle = litColor;
    ctx.fill();

    const illum = Math.cos(p * Math.PI * 2);
    const rx = Math.abs(illum) * r;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = (waxing && p < 0.25) || (!waxing && p > 0.75) ? darkColor : litColor;
    ctx.fill();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(150, 200, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export class HudPanels {
  private orbitalCanvas: HTMLCanvasElement;
  private tidalCycleCanvas: HTMLCanvasElement;
  private springNeapCanvas: HTMLCanvasElement;
  private tidalFormationCanvas: HTMLCanvasElement;

  private forceEl: HTMLElement;
  private velocityEl: HTMLElement;
  private synodicDayEl: HTMLElement;
  private phaseCards: HTMLButtonElement[] = [];
  private phaseLabels: HTMLDivElement[] = [];
  private lang: Lang = 'zh';

  constructor(onSelectPhase: (phase: number) => void, initialLang: Lang = 'zh') {
    this.lang = initialLang;
    this.orbitalCanvas = document.getElementById('canvas-orbital-vectors') as HTMLCanvasElement;
    this.tidalCycleCanvas = document.getElementById('canvas-tidal-cycle') as HTMLCanvasElement;
    this.springNeapCanvas = document.getElementById('canvas-spring-neap') as HTMLCanvasElement;
    this.tidalFormationCanvas = document.getElementById('canvas-tidal-formation') as HTMLCanvasElement;

    this.forceEl = document.getElementById('val-force')!;
    this.velocityEl = document.getElementById('val-velocity')!;
    this.synodicDayEl = document.getElementById('val-synodic-day')!;

    this.buildLunarPhaseGrid(onSelectPhase);
  }

  public setLang(lang: Lang): void {
    this.lang = lang;
    const t = TRANSLATIONS[lang];
    this.phaseLabels.forEach((lbl, idx) => {
      const p = t.phases[idx];
      if (p) {
        lbl.innerHTML = `${p.name}<div class="phase-sublabel">${p.sublabel}</div>`;
      }
    });
  }

  private buildLunarPhaseGrid(onSelectPhase: (phase: number) => void): void {
    const grid = document.getElementById('lunar-phase-grid')!;
    grid.innerHTML = '';
    this.phaseCards = [];
    this.phaseLabels = [];

    const t = TRANSLATIONS[this.lang];

    LUNAR_PHASES.forEach((def, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'phase-card';

      const c = document.createElement('canvas');
      c.width = 60;
      c.height = 60;
      const ctx = c.getContext('2d')!;
      drawMiniMoon(ctx, 30, 30, 22, def.phaseCenter);

      const p = t.phases[idx];
      const lbl = document.createElement('div');
      lbl.className = 'phase-label';
      lbl.innerHTML = `${p.name}<div class="phase-sublabel">${p.sublabel}</div>`;

      btn.appendChild(c);
      btn.appendChild(lbl);
      btn.addEventListener('click', () => onSelectPhase(def.phaseCenter));

      grid.appendChild(btn);
      this.phaseCards.push(btn);
      this.phaseLabels.push(lbl);
    });
  }

  public update(state: SimulationState): void {
    const t = TRANSLATIONS[this.lang];
    this.forceEl.textContent = `${state.forceE20N.toFixed(2)}×10²⁰ N`;
    this.velocityEl.textContent = `${state.velocityKmS.toFixed(3)} km/s`;

    const day = (((state.phase % 1) + 1) % 1) * SYNODIC_MONTH_DAYS;
    this.synodicDayEl.textContent = t.dayLabel(day.toFixed(1));

    const activeIdx = getActivePhaseIndex(state.phase);
    this.phaseCards.forEach((el, idx) => {
      el.classList.toggle('active', idx === activeIdx);
    });

    this.drawOrbitalVectors(state);
    this.drawTidalCycleChart(state);
    this.drawSpringNeapChart(state);
    this.drawTidalFormation(state);
  }

  private beginHiDpi(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } {
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const w = canvas.width / 2;
    const h = canvas.height / 2;
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  private drawOrbitalVectors(state: SimulationState): void {
    const { ctx, w, h } = this.beginHiDpi(this.orbitalCanvas);
    const t = TRANSLATIONS[this.lang];

    ctx.strokeStyle = 'rgba(70, 140, 210, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, h - 8);
      ctx.stroke();
    }

    const ex = 98;
    const ey = h * 0.56;
    const mx = 232;
    const my = h * 0.34;

    ctx.strokeStyle = 'rgba(130, 200, 255, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.setLineDash([]);

    const eGrad = ctx.createRadialGradient(ex - 7, ey - 7, 4, ex, ey, 28);
    eGrad.addColorStop(0, '#62d0ff');
    eGrad.addColorStop(0.55, '#1b66b8');
    eGrad.addColorStop(1, '#09244d');
    ctx.fillStyle = eGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, 26, 0, Math.PI * 2);
    ctx.fill();

    const mGrad = ctx.createRadialGradient(mx - 4, my - 4, 2, mx, my, 13);
    mGrad.addColorStop(0, '#eef4ff');
    mGrad.addColorStop(1, '#6c778c');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();

    const pulse = 1 + Math.sin(state.elapsed * 3) * 0.08;
    this.drawArrow(ctx, ex, ey - 28, ex, ey - 28 - 32 * pulse, '#38e2ff');
    this.drawArrow(ctx, ex, ey + 28, ex, ey + 28 + 26 * pulse, '#38e2ff');
    this.drawArrow(ctx, ex + 26, ey - 4, ex + 26 + 44 * pulse, ey - 14, '#e660ff');
    this.drawArrow(ctx, mx - 14, my + 4, mx - 14 - 42 * pulse, my + 14, '#e660ff');

    ctx.font = '600 10px Inter, -apple-system, sans-serif';
    ctx.fillStyle = '#9ceeff';
    ctx.fillText(t.centrifugalL1, 16, 44);
    ctx.fillText(t.centrifugalL2, 16, 57);

    ctx.fillStyle = '#f3a6ff';
    ctx.fillText(t.gravitationalL1, 136, 26);
    ctx.fillText(t.gravitationalL2, 136, 39);

    ctx.fillStyle = '#d8ecff';
    ctx.font = 'italic 12px Georgia, serif';
    ctx.fillText('F = G·M·m / r²', 194, h - 14);
  }

  private drawTidalCycleChart(state: SimulationState): void {
    const { ctx, w, h } = this.beginHiDpi(this.tidalCycleCanvas);
    const t = TRANSLATIONS[this.lang];

    const padL = 34;
    const padR = 12;
    const padT = 14;
    const padB = 26;
    const cw = w - padL - padR;
    const ch = h - padT - padB;

    ctx.strokeStyle = 'rgba(90, 160, 230, 0.18)';
    ctx.fillStyle = '#89a7c7';
    ctx.font = '10px Inter, -apple-system, sans-serif';
    const yTicks = [0, 0.5, 1.0, 1.5, 2.0];
    for (const val of yTicks) {
      const y = padT + ch - (val / 2.0) * ch;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(`${val.toFixed(1)}m`, 4, y + 3);
    }

    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const syzygy = Math.abs(Math.cos(u * Math.PI * 2));
      const amp = 0.65 + syzygy * 1.15;
      const x = padL + u * cw;
      const y = padT + ch - (amp / 2.0) * ch;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#38e2ff';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const amp = 0.52 + Math.sin(u * Math.PI * 4) * 0.22;
      const x = padL + u * cw;
      const y = padT + ch - (amp / 2.0) * ch;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const normPhase = ((state.phase % 1) + 1) % 1;
    const px = padL + normPhase * cw;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + ch);
    ctx.stroke();
    ctx.setLineDash([]);

    const curSyzygy = Math.abs(Math.cos(normPhase * Math.PI * 2));
    const curY = padT + ch - ((0.65 + curSyzygy * 1.15) / 2.0) * ch;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, curY, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#89a7c7';
    ctx.textAlign = 'center';
    ctx.fillText(t.synodicAxis, padL + cw / 2, h - 6);
    ctx.textAlign = 'left';
  }

  private drawSpringNeapChart(state: SimulationState): void {
    const { ctx, w, h } = this.beginHiDpi(this.springNeapCanvas);
    const t = TRANSLATIONS[this.lang];

    const padL = 32;
    const padR = 12;
    const padT = 26;
    const padB = 34;
    const cw = w - padL - padR;
    const ch = h - padT - padB;
    const midY = padT + ch / 2;

    ctx.strokeStyle = 'rgba(110, 175, 240, 0.25)';
    ctx.beginPath();
    ctx.moveTo(padL, midY);
    ctx.lineTo(w - padR, midY);
    ctx.stroke();

    ctx.fillStyle = '#89a7c7';
    ctx.font = '9.5px Inter, -apple-system, sans-serif';
    ctx.fillText('+2m', 4, padT + 4);
    ctx.fillText(' 0m', 4, midY + 3);
    ctx.fillText('-2m', 4, padT + ch + 3);

    ctx.fillStyle = '#7ceeff';
    ctx.font = '600 9px Inter, -apple-system, sans-serif';
    ctx.fillText(t.springAligned, padL + 4, 12);
    ctx.fillStyle = '#ffc06b';
    ctx.textAlign = 'right';
    ctx.fillText(t.neapRightAngle, w - padR, 12);
    ctx.textAlign = 'left';

    const phaseShift = state.elapsed * 0.9;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const env = 0.45 + 0.55 * Math.abs(Math.cos(u * Math.PI * 2));
      const yVal = Math.sin(u * Math.PI * 4 - phaseShift) * env;
      const x = padL + u * cw;
      const y = midY - yVal * (ch * 0.45);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#38e2ff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const env = 0.25 + 0.3 * Math.abs(Math.sin(u * Math.PI * 2));
      const yVal = -Math.sin(u * Math.PI * 4 - phaseShift) * env;
      const x = padL + u * cw;
      const y = midY - yVal * (ch * 0.45);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const phases = [0, 0.25, 0.5, 0.75, 1.0];
    for (const p of phases) {
      const mx = padL + p * cw;
      drawMiniMoon(ctx, mx, h - 18, 7, p);
    }

    ctx.fillStyle = '#89a7c7';
    ctx.font = '9px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.monthlyAxis, padL + cw / 2, h - 3);
    ctx.textAlign = 'left';
  }

  private drawTidalFormation(state: SimulationState): void {
    const { ctx, h } = this.beginHiDpi(this.tidalFormationCanvas);
    const t = TRANSLATIONS[this.lang];

    const isSpringDominant = state.syzygyFactor >= 0.5;

    this.drawAlignmentDiagram(ctx, 82, 34, true, isSpringDominant);
    this.drawAlignmentDiagram(ctx, 236, 34, false, !isSpringDominant);

    ctx.font = '700 9.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isSpringDominant ? '#38e2ff' : '#8ea9c8';
    ctx.fillText(t.syzygyTitle, 82, 72);
    ctx.fillStyle = !isSpringDominant ? '#ffb347' : '#8ea9c8';
    ctx.fillText(t.quadratureTitle, 236, 72);

    this.drawBarGroup(ctx, 18, 80, 128, 66, [
      { value: 0.7, color: '#38bdf8' },
      { value: 1.0, color: '#38e2ff' },
      { value: 0.34, color: '#ffb347' },
    ]);

    this.drawBarGroup(ctx, 174, 80, 128, 66, [
      { value: 0.44, color: '#38bdf8' },
      { value: 0.68, color: '#22a6e0' },
      { value: 0.32, color: '#ffb347' },
    ]);

    ctx.fillStyle = '#c8def6';
    ctx.font = '600 9px Inter, -apple-system, sans-serif';
    ctx.fillText(t.springRange, 82, h - 6);
    ctx.fillText(t.neapRange, 236, h - 6);
    ctx.textAlign = 'left';
  }

  private drawAlignmentDiagram(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    syzygy: boolean,
    highlighted: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = highlighted ? 'rgba(56, 226, 255, 0.28)' : 'rgba(56, 180, 240, 0.16)';
    ctx.strokeStyle = highlighted ? '#38e2ff' : 'rgba(100, 180, 240, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, syzygy ? 18 : 13, syzygy ? 11 : 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2575c9';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();

    const sunX = cx + 44;
    const sunGrad = ctx.createRadialGradient(sunX, cy, 2, sunX, cy, 12);
    sunGrad.addColorStop(0, '#fff7cc');
    sunGrad.addColorStop(0.55, '#ffb733');
    sunGrad.addColorStop(1, 'rgba(255, 160, 0, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, cy, 12, 0, Math.PI * 2);
    ctx.fill();

    const moonX = syzygy ? cx - 34 : cx;
    const moonY = syzygy ? cy : cy - 22;
    ctx.fillStyle = '#cfd8e8';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBarGroup(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    bars: Array<{ value: number; color: string }>
  ): void {
    ctx.strokeStyle = 'rgba(90, 160, 230, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const gy = y + (i / 3) * h;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }

    const barW = 24;
    const gap = (w - bars.length * barW) / (bars.length + 1);
    bars.forEach((b, i) => {
      const bx = x + gap + i * (barW + gap);
      const bh = b.value * (h - 6);
      const by = y + h - bh;
      ctx.fillStyle = b.color;
      ctx.fillRect(bx, by, barW, bh);
    });
  }

  private drawArrow(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string
  ): void {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const head = 7;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
    ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
