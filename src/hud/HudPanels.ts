import { Lang, TRANSLATIONS } from '../i18n';
import {
  equilibriumIndex,
  getActivePhaseIndex,
  lunarIlluminatedFraction,
  LUNAR_TIDE,
  SOLAR_TIDE,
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
      btn.dataset.phase = String(def.phaseCenter);
      btn.setAttribute('aria-pressed', 'false');
      const fraction = Math.round(lunarIlluminatedFraction(def.phaseCenter) * 100);

      const c = document.createElement('canvas');
      c.width = 60;
      c.height = 60;
      const ctx = c.getContext('2d')!;
      drawMiniMoon(ctx, 30, 30, 22, def.phaseCenter);

      const p = t.phases[idx];
      const lbl = document.createElement('div');
      lbl.className = 'phase-label';
      lbl.innerHTML = `${p.name}<div class="phase-sublabel">${p.sublabel}</div>`;

      c.setAttribute('aria-hidden', 'true');
      btn.dataset.illuminatedPercent = String(fraction);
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

    const day = (((state.phase % 1) + 1) % 1) * SYNODIC_MONTH_DAYS;
    this.synodicDayEl.textContent = t.dayLabel(day.toFixed(1));

    const activeIdx = getActivePhaseIndex(state.phase);
    this.phaseCards.forEach((el, idx) => {
      const active = idx === activeIdx;
      el.classList.toggle('active', active);
      if (active !== (el.getAttribute('aria-pressed') === 'true')) {
        el.setAttribute('aria-pressed', String(active));
      }
    });

    this.drawOrbitalVectors();
    this.drawTidalCycleChart(state);
    this.drawSpringNeapChart();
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

  private drawOrbitalVectors(): void {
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

    const dx = (mx - ex) / Math.hypot(mx - ex, my - ey);
    const dy = (my - ey) / Math.hypot(mx - ex, my - ey);
    const px = -dy * 6;
    const py = dx * 6;
    this.drawArrow(ctx, ex + 28 * dx + px, ey + 28 * dy + py,
      ex + 63 * dx + px, ey + 63 * dy + py, '#e660ff');
    this.drawArrow(ctx, mx - 14 * dx - px, my - 14 * dy - py,
      mx - 49 * dx - px, my - 49 * dy - py, '#e660ff');
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillStyle = '#efa8ff';
    ctx.textAlign = 'center';
    ctx.fillText(t.gravityPair, w / 2, 16, w - 8);
    ctx.fillStyle = '#c9dbea';
    ctx.font = 'italic 12px Georgia, serif';
    ctx.fillText('F = G·M·m / r²', w / 2, h - 8);
    ctx.textAlign = 'left';
  }

  private drawTidalCycleChart(state: SimulationState): void {
    const { ctx, w, h } = this.beginHiDpi(this.tidalCycleCanvas);
    const t = TRANSLATIONS[this.lang];
    const x0 = 27, x1 = w - 12, y0 = 28, y1 = h - 25;
    const toY = (a: number) => y1 - a * (y1 - y0);
    const toX = (p: number) => x0 + p * (x1 - x0);
    const normalizer = LUNAR_TIDE + SOLAR_TIDE;

    ctx.font = '10px Inter, sans-serif';
    const legends = [[t.combinedComponent, '#54e4ff'], [t.lunarComponent, '#a6a8ff'], [t.solarComponent, '#ffc06b']] as const;
    legends.forEach(([text, color], i) => {
      ctx.fillStyle = color;
      ctx.fillText('— ' + text, x0 + i * (x1 - x0) / 3, 14, (x1 - x0) / 3 - 6);
    });
    for (const a of [0, 0.25, 0.5, 0.75, 1]) {
      const y = toY(a);
      ctx.strokeStyle = 'rgba(90, 160, 230, 0.18)';
      ctx.beginPath(); ctx.moveTo(x0,y); ctx.lineTo(x1,y); ctx.stroke();
      ctx.fillStyle = '#9bb7d1'; ctx.fillText(a.toFixed(2).replace(/0$/, ''), 0, y + 3);
    }

    for (const [a, color] of [[LUNAR_TIDE / normalizer, '#a6a8ff'], [SOLAR_TIDE / normalizer, '#ffc06b']] as const) {
      ctx.setLineDash([4, 3]); ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(x0,toY(a)); ctx.lineTo(x1,toY(a)); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = '#54e4ff'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const p = i / 120;
      if (i === 0) ctx.moveTo(toX(p), toY(equilibriumIndex(p)));
      else ctx.lineTo(toX(p), toY(equilibriumIndex(p)));
    }
    ctx.stroke();

    const px = toX(state.phase);
    ctx.strokeStyle = 'rgba(255,255,255,.50)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px,y0); ctx.lineTo(px,y1); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px,toY(equilibriumIndex(state.phase)),3.5,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#9bb7d1'; ctx.textAlign = 'center'; ctx.fillText(t.synodicAxis,w/2,h-5); ctx.textAlign = 'left';
  }

  private drawSpringNeapChart(): void {
    const { ctx, w, h } = this.beginHiDpi(this.springNeapCanvas);
    const t = TRANSLATIONS[this.lang];
    const x0 = 20, x1 = w - 20, y0 = 28, y1 = h - 16;
    const midY = (y0 + y1) / 2;
    ctx.font = '11px Inter, sans-serif';
    ctx.fillStyle = '#54e4ff'; ctx.fillText('— ' + t.springAligned, x0, 14, (w-35)/2);
    ctx.fillStyle = '#ffc06b'; ctx.fillText('— ' + t.neapRightAngle, w/2+6, 14, (w-35)/2);
    ctx.strokeStyle = 'rgba(90, 160, 230, 0.25)';
    ctx.beginPath(); ctx.moveTo(x0, midY); ctx.lineTo(x1, midY); ctx.stroke();
    for (const [phase, color] of [[0,'#54e4ff'],[0.25,'#ffc06b']] as const) {
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i=0; i<=120; i++) {
        const u=i/120;
        const x=x0+u*(x1-x0);
        const y=midY-equilibriumIndex(phase)*Math.cos(u*Math.PI*4)*(y1-y0)*0.47;
        if(i===0)ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.fillStyle='#9bb7d1'; ctx.fillText('0°',x0,h-2);
    ctx.textAlign='right'; ctx.fillText('360°',x1,h-2); ctx.textAlign='left';
  }

  private drawTidalFormation(state: SimulationState): void {
    const { ctx, w, h } = this.beginHiDpi(this.tidalFormationCanvas);
    const t = TRANSLATIONS[this.lang];
    const spring = equilibriumIndex(state.phase) >= (1 + equilibriumIndex(0.25)) / 2;
    for (const [aligned, center, title, color] of [
      [true,w*0.26,t.syzygyTitle,'#54e4ff'],[false,w*0.74,t.quadratureTitle,'#ffc06b']
    ] as const) {
      const a = equilibriumIndex(aligned ? 0 : 0.25);
      this.drawAlignmentDiagram(ctx, center, 34, aligned, spring === aligned);
      ctx.textAlign='center'; ctx.fillStyle=color; ctx.font='600 10px Inter, sans-serif';
      ctx.fillText(title,center,75,w*0.44);
      ctx.fillStyle='rgba(90,160,230,.20)'; ctx.fillRect(center-45,95,90,7);
      ctx.fillStyle=color; ctx.fillRect(center-45,95,90*a,7);
      ctx.font='13px Inter, sans-serif'; ctx.fillText(a.toFixed(2),center,h-18);
      ctx.textAlign='left';
    }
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

    const sunX = cx - 44;
    const sunGrad = ctx.createRadialGradient(sunX, cy, 2, sunX, cy, 12);
    sunGrad.addColorStop(0, '#fff7cc');
    sunGrad.addColorStop(0.55, '#ffb733');
    sunGrad.addColorStop(1, 'rgba(255, 160, 0, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, cy, 12, 0, Math.PI * 2);
    ctx.fill();

    const moonX = syzygy ? cx + 34 : cx;
    const moonY = syzygy ? cy : cy - 22;
    ctx.fillStyle = '#cfd8e8';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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
