(()=>{'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=Number.isFinite,fmt=v=>finite(v)?v.toFixed(1):'—';
let tracked=[],all=[],national=false,nationalRequest=null;
const ids=['referenceSchool','similarYear','similarMetric','similarGroup','similarScope','similarAdmissions','similarArea','similarJourney','similarBoys'];
function row(s,y){return s?.years?.[y]||{}}
function group(s,y,k){const r=row(s,y);if(k==='total')return r.total||{};const [topic,label]=k.split('|');return r.groups?.[topic]?.[label]||{}}
function disadvantage(s,y){const g=Object.entries(row(s,y).groups||{}).find(([k])=>/disadvantage/i.test(k))?.[1]||{};return [g.Disadvantaged||{},g['Not known to be disadvantaged']||{}]}
function policy(s,y){if(s.type==='part-selective')return 'Partially selective (OpenDay catalogue)';return row(s,y).intake?.admissions||s.type||'Unclassified'}
function type(s,y){if(s.type==='part-selective')return 'partial';const p=policy(s,y).toLowerCase();if(p.includes('part')&&p.includes('select'))return 'partial';if(p.includes('non-selective')||p.includes('non selective')||p==='state')return 'nonselective';return p==='grammar'||p.includes('selective')?'selective':'unknown'}
function updateGroups(){const prev=$('#similarGroup').value,s=all.find(x=>x.urn===$('#referenceSchool').value),y=$('#similarYear').value,opts=[['total','All pupils']];for(const [t,g] of Object.entries(row(s,y).groups||{}))for(const l of Object.keys(g))if(l!=='Total')opts.push([t+'|'+l,t+': '+l]);$('#similarGroup').innerHTML=opts.map(([k,l])=>'<option value="'+esc(k)+'">'+esc(l)+'</option>').join('');if(opts.some(x=>x[0]===prev))$('#similarGroup').value=prev}
function render(){const y=$('#similarYear').value,k=$('#similarMetric').value,g=$('#similarGroup').value,ref=all.find(s=>s.urn===$('#referenceSchool').value);if(!ref)return;
const target=group(ref,y,g),base=target[k],[d,nd]=disadvantage(ref,y),suffix=k.startsWith('englishMaths')?'%':'';
$('#similarReference').innerHTML='<h2>'+esc(ref.name)+'</h2><p><b>'+esc($('#similarMetric').selectedOptions[0].textContent)+': '+fmt(base)+(finite(base)?suffix:'')+'</b> · '+esc(y.slice(0,4)+'/'+y.slice(4))+' · '+esc($('#similarGroup').selectedOptions[0].textContent)+'</p><p>Disadvantaged A8: '+fmt(d.attainment8)+' · Other pupils A8: '+fmt(nd.attainment8)+' · 2024 P8: '+fmt(row(ref,'202324').total?.progress8)+'</p>';
if(!finite(base)){$('#similarCount').textContent='No published reference result for this year, measure and group.';$('#similarRows').innerHTML='';return}
if($('#similarScope').value==='national'&&!national){$('#similarCount').textContent='Loading the national index…';$('#similarRows').innerHTML='';return}
const scope=$('#similarScope').value==='national'?all:tracked,a=$('#similarAdmissions').value,q=$('#similarArea').value.trim().toLowerCase(),j=$('#similarJourney').value,b=$('#similarBoys').checked;
const matches=scope.filter(s=>s.urn!==ref.urn&&finite(group(s,y,g)[k])&&(!q||[s.area,s.name].some(v=>String(v||'').toLowerCase().includes(q)))&&(a==='all'||type(s,y)===a)&&(j==='all'||finite(s.journey)&&s.journey<=Number(j))&&(!b||/^(boys|mixed)$/i.test(row(s,y).intake?.gender||s.gender||''))).map(s=>({s,delta:group(s,y,g)[k]-base})).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.s.name.localeCompare(b.s.name));
$('#similarCount').textContent=matches.length+' schools with published outcomes. Showing up to 50 closest.';
$('#similarRows').innerHTML=matches.slice(0,50).map(({s,delta})=>{const r=row(s,y),v=group(s,y,g),[dis,non]=disadvantage(s,y),gap=finite(dis.attainment8)&&finite(non.attainment8)?non.attainment8-dis.attainment8:null,link=s.eventId?'performance.html#school='+encodeURIComponent(s.eventId):'https://get-information-schools.service.gov.uk/Establishments/Establishment/Details/'+encodeURIComponent(s.urn);return '<tr><td><a href="'+esc(link)+'">'+esc(s.name)+'</a><small>'+esc(s.area)+'</small></td><td>'+fmt(v[k])+suffix+'</td><td>'+(delta>0?'+':'')+fmt(delta)+'</td><td>'+(finite(v.pupils)?v.pupils:'—')+'</td><td>'+fmt(r.total?.attainment8)+'</td><td>'+fmt(dis.attainment8)+'</td><td>'+fmt(non.attainment8)+'</td><td>'+fmt(gap)+'</td><td>'+fmt(row(s,'202324').total?.progress8)+'</td><td>'+esc(policy(s,y))+'</td><td>'+(finite(s.journey)?s.journey+' min':'Unverified')+'</td></tr>'}).join('')
}
function loadNational(){
 if(national)return Promise.resolve();
 if(nationalRequest)return nationalRequest;
 $('#similarStatus').textContent='Loading the national DfE index…';
 nationalRequest=fetch('data/academic-comparators.json').then(r=>{if(!r.ok)throw Error('National index unavailable');return r.json()}).then(n=>{
   if(!n.coverage2026||!Array.isArray(n.schools))throw Error('National index incomplete');
   const byUrn=new Map(n.schools.map(s=>[String(s.urn),s]));
   tracked.forEach(s=>{const official=byUrn.get(s.urn);byUrn.set(s.urn,{...official,...s,years:{...s.years,...official?.years}})});
   all=[...byUrn.values()];national=true;
   $('#similarStatus').textContent='DfE comparison index: '+n.coverage2026+' schools with 2026 results. National admissions categories may include partially selective schools.';
 }).catch(e=>{
   $('#similarScope').value='tracked';$('#similarStatus').textContent='National index could not load: '+e.message+'. Tracked comparison remains available.';
 }).finally(()=>{nationalRequest=null;render()});
 return nationalRequest;
}
Promise.all([fetch('data/performance.json').then(r=>{if(!r.ok)throw Error('Tracked data unavailable');return r.json()}),fetch('data/schools.json').then(r=>r.ok?r.json():{schools:[]}).catch(()=>({schools:[]}))]).then(([p,c])=>{
 const catalog=new Map((c.schools||[]).filter(s=>s.urn).map(s=>[String(s.urn),s]));
 tracked=(p.schools||[]).filter(s=>s.type!=='independent'&&s.urn).map(s=>{
  const urn=String(s.urn),years={};
  for(const [y,total] of Object.entries(s.gcse||{}))years[y]={total,groups:s.ks4Breakdowns?.[y]?.groups||{},intake:s.ks4Breakdowns?.[y]?.intake||{}};
  return {urn,name:s.name,area:s.area,journey:s.journey,eventId:s.eventIds?.[0],gender:catalog.get(urn)?.gender,type:s.type,years};
 });
 all=[...tracked];
 $('#similarStatus').textContent='Tracked-school data ready. Choose national scope to load the full DfE index.';
 $('#referenceSchool').innerHTML=tracked.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(s=>'<option value="'+esc(s.urn)+'">'+esc(s.name)+'</option>').join('');
 const preferred=new URLSearchParams(location.search).get('urn')||'140862';
 if(tracked.some(s=>s.urn===preferred))$('#referenceSchool').value=preferred;
 updateGroups();render();
 for(const id of ids)$('#'+id).addEventListener(id==='similarArea'?'input':'change',()=>{
  if(id==='similarYear'||id==='referenceSchool')updateGroups();
  if(id==='similarScope'&&$('#similarScope').value==='national'&&!national)loadNational();
  render();
 });
}).catch(e=>{$('#similarStatus').textContent='Unable to load data: '+e.message});
})();
