import './styles.css';
import { EarthMoonScene } from './scene/EarthMoonScene';
import { LunarInteriorScene } from './scene/LunarInteriorScene';
import { HudPanels } from './hud/HudPanels';
import { AmbientSynth } from './audio/AmbientSynth';
import { MEAN_DISTANCE_KM, ORBIT_ECCENTRICITY, SimulationState } from './types';

const state: SimulationState = {
  phase: 0.48,
  earthRotation: -0.95,
  elapsed: 0,
  paused: false,
  speed: 1.0,
  showLabels: true,
  distanceKm: MEAN_DISTANCE_KM,
  forceE20N: 1.98,
  velocityKmS: 1.022,
  syzygyFactor: 1.0,
  tidalAmplitudeM: 1.8,
};

const sceneContainer = document.getElementById('scene-container')!;
const calloutLayer = document.getElementById('callout-layer')!;
const interiorContainer = document.getElementById('lunar-interior-canvas')!;

const mainScene = new EarthMoonScene(sceneContainer, calloutLayer);
const interiorScene = new LunarInteriorScene(interiorContainer);
const synth = new AmbientSynth();

const hud = new HudPanels((targetPhase) => {
  state.phase = targetPhase;
});

const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const sliderSpeed = document.getElementById('slider-speed') as HTMLInputElement;
const valSpeed = document.getElementById('val-speed') as HTMLSpanElement;
const btnLabels = document.getElementById('btn-labels') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;

function togglePlay(): void {
  state.paused = !state.paused;
  btnPlay.textContent = state.paused ? '▶ Play' : '⏸ Pause';
}

btnPlay.addEventListener('click', togglePlay);

sliderSpeed.addEventListener('input', () => {
  state.speed = parseFloat(sliderSpeed.value);
  valSpeed.textContent = `${state.speed.toFixed(1)}×`;
});

document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = parseFloat(btn.dataset.phase || '0');
    state.phase = p;
  });
});

btnLabels.addEventListener('click', () => {
  state.showLabels = !state.showLabels;
  btnLabels.classList.toggle('active', state.showLabels);
});

btnAudio.addEventListener('click', () => {
  const on = synth.toggle();
  btnAudio.textContent = on ? '🔊 Audio' : '🔇 Audio';
  btnAudio.classList.toggle('active', on);
});

btnReset.addEventListener('click', () => mainScene.resetCamera());

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  } else if (e.key.toLowerCase() === 'l') {
    state.showLabels = !state.showLabels;
    btnLabels.classList.toggle('active', state.showLabels);
  } else if (e.key.toLowerCase() === 'r') {
    mainScene.resetCamera();
  }
});

let lastTs = performance.now();

function tick(now: number): void {
  requestAnimationFrame(tick);

  const dt = Math.min((now - lastTs) / 1000, 0.05);
  lastTs = now;

  if (!state.paused) {
    state.elapsed += dt * state.speed;
    state.phase = (state.phase + (dt * state.speed) / 36) % 1;
    state.earthRotation += dt * state.speed * 0.28;
  }

  const anomaly = state.phase * Math.PI * 2;
  state.distanceKm = MEAN_DISTANCE_KM * (1 - ORBIT_ECCENTRICITY * Math.cos(anomaly));
  const distRatio = MEAN_DISTANCE_KM / state.distanceKm;
  state.forceE20N = 1.982 * distRatio * distRatio;
  state.velocityKmS = 1.022 * Math.sqrt(2 * distRatio - 1);
  state.syzygyFactor = Math.abs(Math.cos(anomaly));
  state.tidalAmplitudeM = 0.65 + state.syzygyFactor * 1.15;

  mainScene.update(state);
  interiorScene.update(state.elapsed);
  hud.update(state);
}

requestAnimationFrame(tick);
