import './styles.css';
import { EarthMoonScene } from './scene/EarthMoonScene';
import { LunarInteriorScene } from './scene/LunarInteriorScene';
import { HudPanels } from './hud/HudPanels';
import { AmbientSynth } from './audio/AmbientSynth';
import { Lang, TRANSLATIONS } from './i18n';
import { SimulationState } from './types';

let currentLang: Lang = (localStorage.getItem('tides-lang') as Lang) === 'en' ? 'en' : 'zh';
let audioEnabled = false;

const state: SimulationState = {
  phase: 0.48,
  earthRotation: 2.19,
  elapsed: 0,
  paused: false,
  speed: 1.0,
  showLabels: true,

};

const sceneContainer = document.getElementById('scene-container')!;
const calloutLayer = document.getElementById('callout-layer')!;
const interiorContainer = document.getElementById('lunar-interior-canvas')!;

const mainScene = new EarthMoonScene(sceneContainer, calloutLayer);
const interiorScene = new LunarInteriorScene(interiorContainer);
const synth = new AmbientSynth();


const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const sliderSpeed = document.getElementById('slider-speed') as HTMLInputElement;
const valSpeed = document.getElementById('val-speed') as HTMLSpanElement;
const btnLabels = document.getElementById('btn-labels') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnLang = document.getElementById('btn-lang') as HTMLButtonElement;

function selectPhase(targetPhase: number): void {
  state.phase = targetPhase;
  state.paused = true;
  btnPlay.textContent = TRANSLATIONS[currentLang].play;
  mainScene.resetCamera();
}
const hud = new HudPanels(selectPhase, currentLang);

function applyLanguage(lang: Lang): void {
  currentLang = lang;
  localStorage.setItem('tides-lang', lang);
  document.documentElement.lang = lang;

  const t = TRANSLATIONS[lang];
  document.title = t.pageTitle;

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as keyof typeof t;
    const val = t[key];
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  btnPlay.textContent = state.paused ? t.play : t.pause;
  btnAudio.textContent = audioEnabled ? t.audioOn : t.audioOff;
  btnLang.textContent = t.langBtn;

  hud.setLang(lang);
  mainScene.setLang(lang);
}

function togglePlay(): void {
  state.paused = !state.paused;
  const t = TRANSLATIONS[currentLang];
  btnPlay.textContent = state.paused ? t.play : t.pause;
}

btnPlay.addEventListener('click', togglePlay);

sliderSpeed.addEventListener('input', () => {
  state.speed = parseFloat(sliderSpeed.value);
  valSpeed.textContent = `${state.speed.toFixed(1)}×`;
});

document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectPhase(Number(btn.dataset.phase));
  });
});

btnLabels.addEventListener('click', () => {
  state.showLabels = !state.showLabels;
  btnLabels.classList.toggle('active', state.showLabels);
});

btnAudio.addEventListener('click', () => {
  audioEnabled = synth.toggle();
  const t = TRANSLATIONS[currentLang];
  btnAudio.textContent = audioEnabled ? t.audioOn : t.audioOff;
  btnAudio.classList.toggle('active', audioEnabled);
});

btnReset.addEventListener('click', () => mainScene.resetCamera());

btnLang.addEventListener('click', () => {
  applyLanguage(currentLang === 'zh' ? 'en' : 'zh');
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !(e.target instanceof HTMLElement && e.target.closest('button, input'))) {
    e.preventDefault();
    togglePlay();
  } else if (e.key.toLowerCase() === 'l') {
    state.showLabels = !state.showLabels;
    btnLabels.classList.toggle('active', state.showLabels);
  } else if (e.key.toLowerCase() === 'r') {
    mainScene.resetCamera();
  }
});

// Initialize language on boot
applyLanguage(currentLang);

let lastTs = performance.now();
let waterElapsed = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);

  const dt = Math.max(0, Math.min((now - lastTs) / 1000, 0.05));
  lastTs = now;

  if (!state.paused) {
    // Decorative ripples are not accelerated by the orbital playback slider.
    waterElapsed += dt;
    state.elapsed += dt * state.speed;
    state.phase = (state.phase + (dt * state.speed) / 36) % 1;
    state.earthRotation += dt * state.speed * 0.28;
  }

  mainScene.update(state, waterElapsed);
  interiorScene.update(state.elapsed);
  hud.update(state);
}

requestAnimationFrame(tick);
