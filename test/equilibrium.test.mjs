import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await fs.readFile(new URL('../src/types.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const { equilibriumIndex, lunarOrbitPosition, lunarIlluminatedFraction, ORBIT_RADIUS, SUN_DIRECTION, LUNAR_TIDE, SOLAR_TIDE } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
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
