import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function asModule(path, imports = {}) {
  let source = await fs.readFile(new URL(path, import.meta.url), 'utf8');
  for (const [from,to] of Object.entries(imports)) source = source.replace(`'${from}'`,`'${to}'`);
  const js = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}

const typesUrl = await asModule('../src/types.ts');
const { equilibriumIndex, lunarOrbitPosition, lunarIlluminatedFraction, ORBIT_RADIUS, SUN_DIRECTION, LUNAR_TIDE, SOLAR_TIDE } =
  await import(typesUrl);
const {
  equilibriumPotential, fusedRelief, fusedReliefSlope, swellHeight, WATER_FLOOR, WATER_BLEND,
  SWELLS, SWELL_MAX_HEIGHT, SWELL_MAX_SPEED, EARTH_RADIUS, WATER_BASE_RADIUS, WATER_SURFACE_BOUND,
} = await import(await asModule('../src/tidalSurface.ts', {'./types':typesUrl}));
const close = (actual,expected) => assert.ok(Math.abs(actual-expected) < 1e-12, `${actual} ≠ ${expected}`);
for (const [name,phase,dot,light] of [
  ['new',0,1,0],['first quarter',.25,0,.5],['full',.5,-1,1],['last quarter',.75,0,.5]
]) {
  test(`${name}: correct alignment, Earth-view fraction, and distance`, () => {
    const point = lunarOrbitPosition(phase);
    close(point.reduce((acc,c,i) => acc+c*SUN_DIRECTION[i],0)/ORBIT_RADIUS,dot);
    close(Math.hypot(...point),ORBIT_RADIUS);
    close(lunarIlluminatedFraction(phase),light);
  });
}
test('combined index is periodic, with both spring/neap pairs and no metres', () => {
  const min=(LUNAR_TIDE-SOLAR_TIDE)/(LUNAR_TIDE+SOLAR_TIDE);
  for (const phase of [0,.5,1]) close(equilibriumIndex(phase),1);
  for (const phase of [.25,.75]) close(equilibriumIndex(phase),min);
  for (let i=0;i<=80;i++) {
    const p=i/80, a=equilibriumIndex(p);
    assert.ok(a>=min-1e-12 && a<=1+1e-12);
    close(a,equilibriumIndex(p+.5));
    close(Math.hypot(...lunarOrbitPosition(p)),ORBIT_RADIUS);
  }
});


test('radial union is C² across both shoulders and preserves unblended peaks', () => {
  for (const point of [WATER_FLOOR-WATER_BLEND, WATER_FLOOR, WATER_FLOOR+WATER_BLEND]) {
    const eps=1e-6;
    const left=(fusedRelief(point)-fusedRelief(point-eps))/eps;
    const right=(fusedRelief(point+eps)-fusedRelief(point))/eps;
    const left2=(fusedReliefSlope(point)-fusedReliefSlope(point-eps))/eps;
    const right2=(fusedReliefSlope(point+eps)-fusedReliefSlope(point))/eps;
    assert.ok(Math.abs(left-right)<2e-5);
    assert.ok(Math.abs(left2-right2)<2e-4);
    assert.ok(Math.abs((left+right)/2-fusedReliefSlope(point))<1e-6);
  }
  const peak=equilibriumPotential(1,1);
  close(peak, equilibriumPotential(-1,-1));
  close(fusedRelief(peak),peak);
  close(fusedRelief(equilibriumPotential(0,0)),WATER_FLOOR);
});

test('decorative swell stays slow, small and outside the opaque Earth', () => {
  assert.ok(SWELL_MAX_HEIGHT<0.0054);
  assert.ok(SWELL_MAX_SPEED<0.0042);
  assert.ok(SWELLS.every(w => Math.PI*2/w.omega>6.7));
  const unit=[0.6,0.8,0], dt=1/60;
  for(let i=0;i<1200;i++){
    const r=swellHeight(...unit,i*dt), next=swellHeight(...unit,(i+1)*dt);
    assert.ok(Math.abs(r)<=SWELL_MAX_HEIGHT);
    assert.ok(Math.abs(next-r)<=SWELL_MAX_SPEED*dt);
  }
  assert.ok(WATER_BASE_RADIUS*(1+WATER_FLOOR-SWELL_MAX_HEIGHT)>EARTH_RADIUS*1.012);
  assert.ok(WATER_SURFACE_BOUND>WATER_BASE_RADIUS*(1+LUNAR_TIDE+SOLAR_TIDE));
});
