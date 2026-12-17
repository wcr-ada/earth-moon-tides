export type Lang = 'zh' | 'en';

export interface Translations {
  pageTitle: string;
  // Panel Headers & Subtitles
  orbitalHeader: string;
  orbitalSub: string;
  tidalHeader: string;
  tidalSub: string;
  springNeapHeader: string;
  springNeapSub: string;
  lunarPhasesHeader: string;
  lunarPhasesSub: string;
  formationHeader: string;
  formationSub: string;
  interiorHeader: string;
  interiorSub: string;
  // Interior Legend
  crust: string;
  crustMeta: string;
  mantle: string;
  mantleMeta: string;
  outerCore: string;
  outerCoreMeta: string;
  innerCore: string;
  innerCoreMeta: string;
  // Controls
  play: string;
  pause: string;
  speed: string;
  presetNew: string;
  presetFirstQtr: string;
  presetFull: string;
  presetLastQtr: string;
  labels: string;
  audioOn: string;
  audioOff: string;
  resetView: string;
  langBtn: string;
  // Dynamic HUD Canvas Text
  dayLabel: (d: string) => string;
  centrifugalL1: string;
  centrifugalL2: string;
  gravitationalL1: string;
  gravitationalL2: string;
  synodicAxis: string;
  monthlyAxis: string;
  springAligned: string;
  neapRightAngle: string;
  syzygyTitle: string;
  quadratureTitle: string;
  springRange: string;
  neapRange: string;
  // 8 Lunar Phases
  phases: Array<{ name: string; sublabel: string }>;
  // 3D Projected Callouts
  callouts: {
    orbit: string;
    axial: string;
    lunarBulge: string;
    solarBulge: string;
    pullEM: string;
    pullME: string;
    distance: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  zh: {
    pageTitle: '地月轨道力学与潮汐流体 3D 模拟',
    orbitalHeader: '轨道力学',
    orbitalSub: '轨道受力矢量',
    tidalHeader: '潮汐分析',
    tidalSub: '朔望周期潮汐振幅',
    springNeapHeader: '大潮与小潮',
    springNeapSub: '周期潮汐振幅变化',
    lunarPhasesHeader: '月相周期',
    lunarPhasesSub: '月相变化周期',
    formationHeader: '潮汐形成振幅',
    formationSub: '相对潮汐振幅对比',
    interiorHeader: '月球内部剖面',
    interiorSub: '内部结构与熔融核心',
    crust: '月壳 CRUST',
    crustMeta: '约 50 km 斜长岩',
    mantle: '月幔 MANTLE',
    mantleMeta: '硅酸盐岩石层',
    outerCore: '外核 OUTER CORE',
    outerCoreMeta: '熔融铁镍层',
    innerCore: '内核 INNER CORE',
    innerCoreMeta: '约 1,600 K 固态',
    play: '▶ 播放',
    pause: '⏸ 暂停',
    speed: '倍速',
    presetNew: '新月',
    presetFirstQtr: '上弦月',
    presetFull: '满月',
    presetLastQtr: '下弦月',
    labels: '标注',
    audioOn: '🔊 音效',
    audioOff: '🔇 音效',
    resetView: '重置视角',
    langBtn: '中 / EN',
    dayLabel: (d) => `第 ${d} 天`,
    centrifugalL1: '离心力',
    centrifugalL2: '矢量 (Fc)',
    gravitationalL1: '万有引力',
    gravitationalL2: '拉力 (Fg)',
    synodicAxis: '朔望月周期（第 1–4 周 · 29.5 天）',
    monthlyAxis: '月相周期（第 1–4 周）',
    springAligned: '大潮（共线叠加）',
    neapRightAngle: '小潮（90° 抵消）',
    syzygyTitle: '朔望（共线）',
    quadratureTitle: '方照（90°）',
    springRange: '大潮潮差范围',
    neapRange: '小潮潮差范围',
    phases: [
      { name: '满月', sublabel: '(第 14.8 天)' },
      { name: '亏凸月', sublabel: 'Waning' },
      { name: '下弦月', sublabel: 'Last Qtr' },
      { name: '残月', sublabel: 'Crescent' },
      { name: '新月', sublabel: '(第 0 天)' },
      { name: '蛾眉月', sublabel: 'Waxing' },
      { name: '上弦月', sublabel: 'First Qtr' },
      { name: '盈凸月', sublabel: 'Gibbous' },
    ],
    callouts: {
      orbit: '月球公转轨道 (27.3 天)',
      axial: '地球自转轴<br/>(24 小时)',
      lunarBulge: '月球潮汐<br/>流体隆起',
      solarBulge: '太阳潮汐隆起<br/>(间接)',
      pullEM: '地球对月球的<br/>万有引力',
      pullME: '月球对地球的<br/>引潮力',
      distance: '平均地月距离：384,400 公里',
    },
  },
  en: {
    pageTitle: 'Earth-Moon Orbital Mechanics & Tidal Simulation',
    orbitalHeader: 'ORBITAL MECHANICS',
    orbitalSub: 'ORBITAL FORCE VECTORS',
    tidalHeader: 'TIDAL ANALYSIS',
    tidalSub: 'TIDAL AMPLITUDE OVER CYCLE',
    springNeapHeader: 'SPRING & NEAP TIDES',
    springNeapSub: 'TIDAL AMPLITUDE OVER CYCLE',
    lunarPhasesHeader: 'LUNAR PHASES',
    lunarPhasesSub: 'LUNAR PHASE CYCLE',
    formationHeader: 'TIDAL FORMATION AMPLITUDE',
    formationSub: 'RELATIVE TIDAL AMPLITUDE',
    interiorHeader: 'LUNAR INTERIOR CROSS-SECTION',
    interiorSub: 'LUNAR INTERIOR & ALIGNMENT',
    crust: 'CRUST',
    crustMeta: '~50 km Anorthosite',
    mantle: 'MANTLE',
    mantleMeta: 'Silicate Rock',
    outerCore: 'OUTER CORE',
    outerCoreMeta: 'Molten Fe-Ni',
    innerCore: 'INNER CORE',
    innerCoreMeta: '~1,600 K Solid',
    play: '▶ Play',
    pause: '⏸ Pause',
    speed: 'Speed',
    presetNew: 'New',
    presetFirstQtr: '1st Qtr',
    presetFull: 'Full',
    presetLastQtr: 'Last Qtr',
    labels: 'Labels',
    audioOn: '🔊 Audio',
    audioOff: '🔇 Audio',
    resetView: 'Reset View',
    langBtn: 'EN / 中',
    dayLabel: (d) => `DAY ${d}`,
    centrifugalL1: 'Centrifugal',
    centrifugalL2: 'vector (Fc)',
    gravitationalL1: 'Gravitational',
    gravitationalL2: 'pull (Fg)',
    synodicAxis: 'SYNODIC CYCLE (Weeks 1–4 · 29.5 Days)',
    monthlyAxis: 'MONTHLY CYCLE (Weeks 1–4)',
    springAligned: 'SPRING TIDE (Aligned)',
    neapRightAngle: 'NEAP TIDE (90°)',
    syzygyTitle: 'SYZYGY (ALIGNED)',
    quadratureTitle: 'QUADRATURE (90°)',
    springRange: 'SPRING TIDE RANGE',
    neapRange: 'NEAP TIDE RANGE',
    phases: [
      { name: 'FULL MOON', sublabel: '(Day 14.8)' },
      { name: 'WANING', sublabel: 'GIBBOUS' },
      { name: 'LAST', sublabel: 'QUARTER' },
      { name: 'WANING', sublabel: 'CRESCENT' },
      { name: 'NEW MOON', sublabel: '(Day 0)' },
      { name: 'WAXING', sublabel: 'CRESCENT' },
      { name: 'FIRST', sublabel: 'QUARTER' },
      { name: 'WAXING', sublabel: 'GIBBOUS' },
    ],
    callouts: {
      orbit: "MOON'S ORBIT (27.3 DAYS)",
      axial: "EARTH'S AXIAL ROTATION<br/>(24 HR)",
      lunarBulge: 'LUNAR TIDAL<br/>BULGE',
      solarBulge: 'SOLAR TIDAL BULGE<br/>(INDIRECT)',
      pullEM: 'GRAVITATIONAL PULL<br/>FROM EARTH ON MOON',
      pullME: 'GRAVITATIONAL PULL<br/>FROM MOON ON EARTH',
      distance: 'AVERAGE DISTANCE: 384,400 KM',
    },
  },
};
