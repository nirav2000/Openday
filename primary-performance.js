(()=>{'use strict';
const $=s=>document.querySelector(s);
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const percent=v=>Number.isFinite(v)?v+'%':'—';
const NATIONAL={'2025/26':{combinedExpected:63,combinedHigher:9,readingExpected:75,writingExpected:73,mathsExpected:75,gpsExpected:74,scienceExpected:82},'2024/25':{combinedExpected:62,combinedHigher:8,readingExpected:75,writingExpected:72,mathsExpected:74,gpsExpected:73,scienceExpected:82},'2023/24':{combinedExpected:61,combinedHigher:8}};
const HELP={combinedExpected:'Percentage of Year 6 pupils who met the expected standard in reading, writing AND maths. Reading and maths require scaled score 100+; writing uses teacher assessment.',combinedHigher:'Percentage meeting higher standard in reading and maths (110+) and greater depth in writing.',readingExpected:'Percentage achieving a scaled score of at least 100 in reading.',writingExpected:'Percentage assessed at expected standard or greater depth in writing.',mathsExpected:'Percentage achieving a scaled score of at least 100 in maths.'};
let schools=[],schoolResults={},context={},chosen=null,selectedYear=null;
const query=new URLSearchParams(location.search).get('school')||'';
function record(s){return schoolResults[String(s.urn)]||schoolResults[s.name]||{}}
function years(s){return Object.keys(record(s).years||{}).sort().reverse()}
function latest(s){const year=years(s)[0];return {year,value:record(s).years?.[year]||{}}}
function schoolContext(s,year){return context[String(s.urn)]?.years?.[year]||{}}
function difference(value,field,year){const benchmark=NATIONAL[year]?.[field];if(!Number.isFinite(value)||!Number.isFinite(benchmark))return null;return Math.round((value-benchmark)*10)/10}
function deltaText(value,field,year){const delta=difference(value,field,year);return delta===null?'No comparable national benchmark':(delta>0?'+':'')+delta+' points vs England'}
function scoreCard(title,field,year,v,featured){const value=v[field],bench=NATIONAL[year]?.[field],delta=difference(value,field,year);return '<article class="result-card '+(featured?'featured':'')+'"><div class="overline">'+escapeHTML(title)+'</div><div class="value">'+(Number.isFinite(value)?value+'<small>%</small>':'—')+'</div><div class="difference '+(delta!==null&&delta<0?'negative':'')+'">'+escapeHTML(deltaText(value,field,year))+'</div><div class="compare-bar"><span style="width:'+(Number.isFinite(value)?Math.min(100,value):0)+'%"></span>'+(Number.isFinite(bench)?'<i style="left:'+bench+'%" title="England average '+bench+'%"></i>':'')+'</div><div class="compare-legend"><span>School '+percent(value)+'</span><span>England '+percent(bench)+'</span></div><p>'+escapeHTML(HELP[field])+'</p></article>'}
function contextCard(label,value,desc){return '<div class="context-stat"><strong>'+escapeHTML(value)+'</strong><span>'+escapeHTML(label)+'</span>'+(desc?'<span>'+escapeHTML(desc)+'</span>':'')+'</div>'}
function historyChart(s){const entries=Object.entries(record(s).years||{}).sort((a,b)=>b[0].localeCompare(a[0]));if(!entries.length)return '<p>No published historical results.</p>';return entries.map(([year,r])=>'<div class="history-row"><span>'+escapeHTML(year.slice(2))+'</span><div class="track"><span style="width:'+(Number.isFinite(r.combinedExpected)?r.combinedExpected:0)+'%"></span></div><strong>'+percent(r.combinedExpected)+'</strong></div>').join('')}

function sparkline(s,field='combinedExpected',compact=false){
 const entries=Object.entries(record(s).years||{}).filter(([year,r])=>Number.isFinite(r[field])).sort((a,b)=>a[0].localeCompare(b[0]));
 if(entries.length<2)return '<span class="spark-missing" title="At least two published years required">—</span>';
 const values=entries.map(([year,r])=>r[field]),first=values[0],last=values[values.length-1],change=last-first;
 const low=Math.max(0,Math.min(...values)-8),high=Math.min(100,Math.max(...values)+8),span=Math.max(1,high-low);
 const points=values.map((v,i)=>({x:8+i*104/(values.length-1),y:38-(v-low)/span*30}));
 const line=points.map((p,i)=>(i?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1)).join(' ');
 const tone=change>=5?'up':change<=-5?'down':'steady',label=tone==='up'?'Rising':tone==='down'?'Falling':'Broadly stable';
 const title=entries.map(([year,r])=>year+': '+r[field]+'%').join(' · ');
 return '<span class="spark-wrap '+tone+'" title="'+escapeHTML(title)+'"><svg class="spark" viewBox="0 0 120 46" role="img" aria-label="'+escapeHTML(label+' from '+first+'% to '+last+'% over '+entries.length+' published years')+'"><path d="'+line+'" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+points.map(p=>'<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="3" fill="currentColor"/>').join('')+'</svg><span class="spark-label">'+(compact?(change>0?'+':'')+change+'pp':label+' · '+(change>0?'+':'')+change+' points')+'</span></span>';
}
function cohortTrend(s){
 const rows=Object.entries(record(s).years||{}).map(([year,r])=>({year,value:r.combinedExpected,n:schoolContext(s,year).eligibleYear6})).filter(x=>Number.isFinite(x.value)&&Number.isFinite(x.n)&&x.n>0).sort((a,b)=>b.year.localeCompare(a.year)).slice(0,3);
 if(rows.length<2)return '<p class="context-note">Pupil-weighted trend needs at least two years with published Year 6 cohort counts.</p>';
 const n=rows.reduce((a,x)=>a+x.n,0),weighted=rows.reduce((a,x)=>a+x.value*x.n,0)/n;
 return '<div class="trend-summary"><strong>'+weighted.toFixed(1)+'%</strong><span>Weighted combined expected across '+rows.length+' years · '+n+' pupil-year observations</span></div><p class="context-note">Each year contributes in proportion to its eligible Year 6 cohort. This is a descriptive average, not an adjusted quality score or statistical confidence interval.</p>';
}
function ranking(s,year,field){const current=record(s).years?.[year]?.[field];if(!Number.isFinite(current))return '';const scores=schools.map(x=>record(x).years?.[year]?.[field]).filter(Number.isFinite).sort((a,b)=>b-a);if(!scores.length)return '';return 'Position '+(scores.filter(x=>x>current).length+1)+' of '+scores.length+' tracked schools with comparable '+year+' data (range '+scores[scores.length-1]+'%–'+scores[0]+'%). Not a national ranking.'}
function detail(s){chosen=s;const all=years(s),year=all.includes(selectedYear)?selectedYear:all[0];selectedYear=year||null;const v=record(s).years?.[year]||{},ctx=schoolContext(s,year);const cohort=ctx.eligibleYear6,disadv=ctx.disadvantagedPercent,eal=ctx.ealPercent,sen=ctx.senSupportPercent,ehcp=ctx.ehcpPercent;const sources=[v.sourceUrl,ctx.sourceUrl].filter(Boolean);const rankingText=ranking(s,year,'combinedExpected');
const subjects=[['Reading','readingExpected'],['Writing','writingExpected'],['Maths','mathsExpected'],['Grammar & spelling','gpsExpected'],['Science','scienceExpected']].map(([name,key])=>'<div class="subject-card"><span>'+escapeHTML(name)+'</span><strong>'+percent(v[key])+'</strong><small>'+escapeHTML(deltaText(v[key],key,year))+'</small></div>').join('');
$('#detail').innerHTML='<article class="school-detail"><div class="detail-heading"><div><span class="eyebrow">SCHOOL PROFILE · '+escapeHTML(s.area||'ENGLAND')+'</span><h2>'+escapeHTML(s.name)+'</h2><div class="detail-meta">URN '+escapeHTML(s.urn||'Not recorded')+' · '+escapeHTML(year||'No published assessment year')+'</div></div><label>Academic year <select id="year-picker" class="year-picker">'+all.map(y=>'<option value="'+escapeHTML(y)+'" '+(y===year?'selected':'')+'>'+escapeHTML(y)+'</option>').join('')+'</select></label></div><div class="result-grid">'+scoreCard('COMBINED EXPECTED','combinedExpected',year,v,true)+scoreCard('COMBINED HIGHER','combinedHigher',year,v,false)+'</div><div class="detail-columns"><section class="detail-panel"><h3>Year 6 cohort & pupil intake</h3><p>For the same academic year, where official information is available.</p><div class="context-grid">'+contextCard('Eligible Year 6 pupils',Number.isFinite(cohort)?cohort:'—')+contextCard('Disadvantaged pupils',percent(disadv))+contextCard('English as additional language',percent(eal))+contextCard('SEN support',percent(sen))+contextCard('Education, health & care plan',percent(ehcp))+contextCard('Whole school pupils',Number.isFinite(ctx.wholeSchoolPupils)?ctx.wholeSchoolPupils:'—')+'</div><p class="context-note">'+(Number.isFinite(cohort)?'In this cohort, one pupil represents approximately '+(100/cohort).toFixed(1)+' percentage points.':'Cohort size has not yet been published in the imported data.')+' Pupil characteristics are context, not adjusted school scores or judgements about children.</p>'+(ctx.sourceUrl?'<a href="'+escapeHTML(ctx.sourceUrl)+'" target="_blank" rel="noopener">Official cohort source ↗</a>':'<small>Official cohort backfill pending or unavailable.</small>')+'</section><section class="detail-panel"><h3>How results have changed</h3><p>Combined expected standard across available years. Small cohorts can cause larger swings.</p>'+sparkline(s)+'<p class="context-note">Direction uses a ±5 percentage-point visual threshold; it is not a statistical significance test.</p>'+cohortTrend(s)+historyChart(s)+'<p class="context-note">'+escapeHTML(rankingText||'No comparable school-group ranking available for this year.')+'</p></section></div><div class="subheading">Results by subject</div><div class="subject-grid">'+subjects+'</div><details class="explain"><summary>How to interpret these results and sources</summary><p>Percentages show the proportion of eligible Year 6 pupils meeting the standard, not an individual pupil’s test mark. Expected reading/maths means scaled score 100+; higher means 110+. Writing is teacher-assessed. Combined scores require all three subjects. Compare like-for-like years and consider cohort size, deprivation, EAL and SEN alongside outcomes; none of these alone determines school quality. DfE suppression codes and unavailable fields are not zeros.</p>'+sources.map(url=>'<p><a href="'+escapeHTML(url)+'" target="_blank" rel="noopener">View published source ↗</a></p>').join('')+'</details></article>';
const select=$('#year-picker');if(select)select.onchange=next=>{selectedYear=next.target.value;detail(s)};}
function render(){
 const year=$('#primaryYear')?.value||'2024/25';
 const sort=$('#primarySort')?.value||'distance';
 const q=$('#search').value.toLowerCase().trim();
 const matches=schools.filter(s=>(s.name+' '+s.area+' '+s.urn).toLowerCase().includes(q));
 const score=(s,key)=>record(s).years?.[year]?.[key];
 matches.sort((a,b)=>{
  if(sort==='name')return a.name.localeCompare(b.name);
  if(sort==='distance'){
   const da=Number.isFinite(a.distanceMiles)?a.distanceMiles:Infinity;
   const db=Number.isFinite(b.distanceMiles)?b.distanceMiles:Infinity;
   return da-db||a.name.localeCompare(b.name);
  }
  const key=sort==='expected'?'combinedExpected':sort==='higher'?'combinedHigher':'eligibleYear6';
  const av=key==='eligibleYear6'?schoolContext(a,year).eligibleYear6:score(a,key);
  const bv=key==='eligibleYear6'?schoolContext(b,year).eligibleYear6:score(b,key);
  return (Number.isFinite(bv)?bv:-Infinity)-(Number.isFinite(av)?av:-Infinity)||a.name.localeCompare(b.name);
 });
 const covered=schools.filter(s=>Number.isFinite(record(s).years?.[year]?.combinedExpected)).length;
 $('#status').textContent=matches.length+' of '+schools.length+' tracked primary schools · '+covered+' with published combined results · showing '+year+' only';
 $('#rows').innerHTML=matches.map(s=>{
  const value=record(s).years?.[year]||{},ctx=schoolContext(s,year);
  const delta=difference(value.combinedExpected,'combinedExpected',year);
  const schoolId=String(s.urn||s.id);
  const canCompare=years(s).length>0;
  const isChecked=window.OpenDayPrimaryCompare?.isSelected(schoolId)||false;
  const dist=Number.isFinite(s.distanceMiles)?s.distanceMiles.toFixed(2)+' mi':'—';
  const verify=String(value.verification||'').toLowerCase().includes('pending')?'<small class="verification-note">Verification pending</small>':'';
  return '<tr><td class="choose-cell"><input type="checkbox" data-compare="'+escapeHTML(schoolId)+'" aria-label="Compare '+escapeHTML(s.name)+'" '+(isChecked?'checked ':'')+(canCompare?'':'disabled title="No KS2 data available"')+'></td><td><button data-id="'+escapeHTML(s.id)+'">'+escapeHTML(s.name)+'</button>'+verify+'</td><td>'+escapeHTML(s.area||'—')+'</td><td>'+escapeHTML(dist)+'</td><td>'+escapeHTML(year)+'</td><td><b>'+percent(value.combinedExpected)+'</b><small class="'+(delta!==null&&delta<0?'negative':'positive')+'">'+escapeHTML(deltaText(value.combinedExpected,'combinedExpected',year))+'</small></td><td><b>'+percent(value.combinedHigher)+'</b></td><td>'+escapeHTML(Number.isFinite(ctx.eligibleYear6)?ctx.eligibleYear6:'—')+'</td><td>'+sparkline(s,'combinedExpected',true)+'</td></tr>';
 }).join('');
 $('#rows').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
  const s=schools.find(x=>x.id===btn.dataset.id);
  if(!s)return;
  selectedYear=year;
  window.history.replaceState(null,'','?school='+encodeURIComponent(s.name));
  detail(s);
  $('#detail').scrollIntoView({block:'start',behavior:'smooth'});
 });
 $('#rows').querySelectorAll('input[data-compare]').forEach(input=>input.addEventListener('change',()=>{
  window.OpenDayPrimaryCompare?.toggle(input.dataset.compare,input.checked);
 }));
}
$('#primaryYear')?.addEventListener('change',render);
$('#primarySort')?.addEventListener('change',render);
Promise.all([fetch('data/primary-schools.json').then(r=>{if(!r.ok)throw Error('School list unavailable');return r.json()}),fetch('data/primary-performance.json').then(r=>{if(!r.ok)throw Error('KS2 results unavailable');return r.json()}),fetch('data/primary-cohort-context.json').then(r=>r.ok?r.json():{schools:{}}).catch(()=>({schools:{}}))]).then(([catalog,results,cohorts])=>{const catalogue=catalog.schools||[],seen=new Set();schools=catalogue.filter(s=>{const key=String(s.urn||s.id);if(seen.has(key))return false;seen.add(key);return true});schoolResults=results.schools||{};context=cohorts.schools||{};const coverage=Object.values(schoolResults).filter(r=>Number.isFinite(r.years?.['2025/26']?.combinedExpected)).length;const status=$('#ks2ImportStatus');if(status)status.textContent=coverage?coverage+' schools have 2025/26 combined results.':'2025/26 import not yet available; historical years retained.';window.OpenDayPrimaryData={schools,schoolResults,context,national:NATIONAL};if(typeof document.dispatchEvent==='function')document.dispatchEvent(new Event('openday-primary-loaded'));if(query){const entry=catalogue.find(x=>x.name.toLowerCase()===query.toLowerCase()||x.id===query||String(x.urn)===query);const s=entry&&schools.find(x=>String(x.urn||x.id)===String(entry.urn||entry.id));if(s){$('#search').value=s.name;render();detail(s);return}}render()}).catch(error=>{$('#status').textContent='Unable to load school data: '+error.message});const search=$('#search');const clear=$('#clearSearch');function resetSearch(){if(!search.value)return;search.value='';render();}search.addEventListener('focus',resetSearch);search.addEventListener('input',render);clear.addEventListener('click',()=>{resetSearch();search.focus();});
})();