const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const load=n=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','data',n),'utf8'));
const perf=load('performance.json'),ks2=load('primary-performance.json'),cohorts=load('primary-cohort-context.json'),national=load('academic-comparators.json');
const school=urn=>perf.schools.find(s=>String(s.urn)===urn);
test('2026 KS2 published results and cohort coverage are real, historical years retained',()=>{
 const results=Object.values(ks2.schools);
 assert.ok(results.filter(s=>Number.isFinite(s.years?.['2025/26']?.combinedExpected)).length>=155);
 assert.ok(Object.values(cohorts.schools).filter(s=>s.years?.['2025/26']).length>=157);
 assert.ok(results.some(s=>s.years?.['2024/25']&&s.years?.['2023/24']));
});
test('national comparison is unique by URN, grade 7+ and subgroup data agree with tracked schools, 2025/26 P8 not fabricated',()=>{
 const seen=new Set(national.schools.map(s=>String(s.urn)));
 assert.equal(seen.size,national.schools.length);
 const coverage=national.schools.filter(s=>Number.isFinite(s.years?.['202526']?.total?.attainment8)).length;
 assert.equal(coverage,national.coverage2026);assert.ok(coverage>=2500);
 const m=school('140862'),n=national.schools.find(s=>String(s.urn)==='140862').years;
 assert.equal(m.gcse['202526'].attainment8,79.6);assert.equal(m.gcse['202526'].englishMaths7Plus,82);
 assert.equal(n['202526'].groups['Disadvantage status'].Disadvantaged.attainment8,77.7);
 assert.equal(m.ks4Breakdowns['202526'].groups['Disadvantage status'].Disadvantaged.attainment8,77.7);
 assert.equal(m.gcse['202324'].progress8,2.56);
 for(const s of national.schools)for(const year of ['202425','202526']){const r=s.years?.[year];if(!r)continue;assert.ok(r.total?.progress8==null);for(const groups of Object.values(r.groups||{}))for(const g of Object.values(groups))assert.ok(g.progress8==null);}
 for(const urn of ['138227','142654','102055','136910','134693','138651'])assert.ok(Number.isFinite(school(urn)?.gcse?.['202526']?.attainment8),'Missing comparator '+urn);
});
test('A-level official series is not mislabelled as 2026; historical years remain',()=>{
 assert.ok(perf.schools.some(s=>s.alevel?.['202425']));
 assert.ok(perf.schools.every(s=>!s.alevel?.['202526']));
});
