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
  elasticSample, ELASTIC_PACKETS, ELASTIC_MAX_HEIGHT, WATER_MAX_MOTION,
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

test('elastic crests and troughs are local, asynchronous and small', () => {
  const mag = v => Math.hypot(...v);
  const unit = v => v.map(x => x / mag(v));
  const dot = (a,b) => a.reduce((s,x,j) => s + x * b[j], 0);
  const [a,b] = ELASTIC_PACKETS;
  // Support requires dot(dir, center) > 0.14 for both; their sum is too short.
  assert.ok(mag(a.center.map((x,j) => x + b.center[j])) < 0.28);
  const d = ELASTIC_PACKETS.map(w => unit(w.center));
  const s = ELASTIC_PACKETS.map((w,j) => {
    assert.ok(2 * Math.PI / w.omega > 4.8);
    const timeAtZero = (dot(w.k,d[j]) + w.phase) / w.omega;
    return [timeAtZero - 1 / w.omega, timeAtZero + 1 / w.omega];
  });
  for (const [j, p] of d.entries()) {
    assert.ok(elasticSample(...p,s[j][0]).height > 0.006);
    assert.ok(elasticSample(...p,s[j][1]).height < -0.006);
  }
  assert.ok(Math.abs(elasticSample(...d[0], 0).height - elasticSample(...d[1], 0).height) > 0.004);
  for (let i=0;i<3000;i++) {
    const y=-1+2*i/2999;
    const r=Math.sqrt(1-y*y), angle=i*2.3999632;
    const pos=[r*Math.cos(angle), y, r*Math.sin(angle)];
    const t=i*0.113, dt=1/60;
    const value=elasticSample(...pos,t).height;
    assert.ok(Math.abs(value)<=ELASTIC_MAX_HEIGHT);
    assert.ok(Math.abs(elasticSample(...pos,t+dt).height-value)<=0.017*dt);
  }
  assert.ok(WATER_BASE_RADIUS*(1+WATER_FLOOR-WATER_MAX_MOTION)>EARTH_RADIUS*1.012);
  assert.ok(WATER_SURFACE_BOUND >= WATER_BASE_RADIUS*(1+LUNAR_TIDE+SOLAR_TIDE+WATER_MAX_MOTION));
});

test('elastic displacement and analytic normal slope agree across packet edges', () => {
  const eps = 1e-6;
  for (const x of [-1,-.65,-.33,-.13,.12,.31,.64,1]) {
    for (const t of [0,1.2,3.6,11.8]) {
      const p = [x, 0.4, -0.3];
      const { gradient } = elasticSample(...p,t);
      for (let j=0;j<3;j++) {
        const a=p.slice(), b=p.slice();
        a[j]-=eps; b[j]+=eps;
        const numerical=(elasticSample(...b,t).height-elasticSample(...a,t).height)/(2*eps);
        assert.ok(Math.abs(numerical-gradient[j])<1e-9);
      }
    }
  }
});
