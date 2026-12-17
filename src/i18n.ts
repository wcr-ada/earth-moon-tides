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
  gravityPair: string;
  synodicAxis: string;
  springAligned: string;
  neapRightAngle: string;
  lunarComponent: string;
  solarComponent: string;
  combinedComponent: string;
  modelNote: string;
  lightLegend: string;
  gravityLegend: string;
  syzygyTitle: string;
  quadratureTitle: string;
  springRange: string;
  neapRange: string;
  // 8 Lunar Phases
  phases: Array<{ name: string; sublabel: string }>;
  callouts: { moon: string; sun: string; nearBulge: string; farBulge: string };

}

export const TRANSLATIONS: Record<Lang, Translations> = {
  zh: {
    pageTitle: '地月系统 · 平衡潮示意',
    orbitalHeader: '轨道力学',
    orbitalSub: '圆轨道示意 · 力的方向',
    tidalHeader: '潮汐分析',
    tidalSub: '相对潮汐指数（无量纲）',
    springNeapHeader: '大潮与小潮',
    springNeapSub: '同一纬圈上的引潮势比较',
    lunarPhasesHeader: '月相周期',
    lunarPhasesSub: '从地球所见（北半球示意）',
    formationHeader: '日地月排列',
    formationSub: '相对潮汐指数',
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
    gravityPair: '地球与月球受到等大、反向的引力',
    synodicAxis: '朔望月（29.5 天）',
    springAligned: '大潮 · 共线',
    neapRightAngle: '小潮 · 直角',
    lunarComponent: '月球分量',
    solarComponent: '太阳分量',
    combinedComponent: '合成指数',
    lightLegend: '阳光',
    gravityLegend: '相互引力',
    modelNote: '空间视角 ≠ 地面月相 · 隆起夸张 · 不是潮位预报',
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
    callouts: { moon: '月球 · 空间视角', sun: '阳光方向', nearBulge: '向月侧隆起', farBulge: '背月侧隆起' },
  },
  en: {
    pageTitle: 'Earth–Moon System · Equilibrium Tide',
    orbitalHeader: 'ORBITAL MECHANICS',
    orbitalSub: 'CIRCULAR ORBIT · GRAVITY',
    tidalHeader: 'TIDAL ANALYSIS',
    tidalSub: 'RELATIVE TIDAL INDEX, UNITLESS',
    springNeapHeader: 'SPRING & NEAP TIDES',
    springNeapSub: 'POTENTIAL ALONG THE EQUATOR',
    lunarPhasesHeader: 'LUNAR PHASES',
    lunarPhasesSub: 'AS SEEN FROM EARTH · NORTHERN VIEW',
    formationHeader: 'SUN–EARTH–MOON ALIGNMENT',
    formationSub: 'DIMENSIONLESS TIDAL INDEX',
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
    gravityPair: 'Equal and opposite gravitational forces',
    synodicAxis: 'SYNODIC MONTH · 29.5 DAYS',
    springAligned: 'SPRING · ALIGNED',
    neapRightAngle: 'NEAP · AT RIGHT ANGLES',
    lunarComponent: 'Lunar term',
    solarComponent: 'Solar term',
    combinedComponent: 'Combined index',
    lightLegend: 'Sunlight',
    gravityLegend: 'Mutual gravity',
    modelNote: 'Space view ≠ Earth phase · Bulges exaggerated · Not a forecast',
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
    callouts: { moon: 'Moon · space view', sun: 'Sunlight direction', nearBulge: 'Near-side bulge', farBulge: 'Far-side bulge' },
  },
};
