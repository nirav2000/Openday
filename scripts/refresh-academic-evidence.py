#!/usr/bin/env python3
"""December 2026 DfE refresh: URN and academic-year exact joins."""
import csv,io,json,math,urllib.request
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]/'data'
SOURCES={'primary':'https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/90c0ae40-af01-4e9e-b967-a0731bf945af','cohort':'https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/0a16186a-8efb-4de8-8172-2c837ee315a9','ks4':'https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/bf138f04-daa2-4759-b950-937a17a4c675','info':'https://explore-education-statistics.service.gov.uk/data-catalogue/data-set/561b00c2-5263-4517-abe9-2c6f8feb1f87','alevel':'https://explore-education-statistics.service.gov.uk/find-statistics/16-to-19-performance/2025-26'}
Y='202526'
D='2025/26'
def read(p): return json.loads((ROOT/p).read_text())
def save(p,d,compact=False): (ROOT/p).write_text(json.dumps(d,ensure_ascii=False,indent=None if compact else 2,separators=(',',':') if compact else None)+'\n')
def rows(key,required):
    req=urllib.request.Request(SOURCES[key]+'/csv',headers={'User-Agent':'OpenDay academic refresh/1.0'})
    with urllib.request.urlopen(req,timeout=240) as r:
        reader=csv.DictReader(io.TextIOWrapper(r,encoding='utf-8-sig',newline=''))
        missing=set(required)-set(reader.fieldnames or [])
        if missing: raise RuntimeError(f'{key}: missing columns {missing}')
        yield from reader
def num(v):
    try:
        n=float(v)
        return int(n) if math.isfinite(n) and n.is_integer() else n if math.isfinite(n) else None
    except (TypeError,ValueError): return None
def values(row,mapping):
    out={dst:num(row.get(src)) for src,dst in mapping.items()}
    codes={dst:row[src] for src,dst in mapping.items() if out[dst] is None and row.get(src)}
    if codes: out['codes']=codes
    for k,v in out.items():
        if k.endswith(('Percent','Plus','Expected','Higher')) and v is not None and not 0<=v<=100:
            raise ValueError(f'Invalid percentage {k} {v}')
    return out
def main():
    primary,cohorts,perf=read('primary-performance.json'),read('primary-cohort-context.json'),read('performance.json')
    known={str(s['urn']):s for s in read('primary-schools.json')['schools'] if s.get('urn')}
    subjects={'reading, writing and maths':'combined','reading, writing and maths (combined)':'combined','reading':'reading','writing':'writing','maths':'maths','grammar, punctuation and spelling':'gps','science':'science'}
    updates={}
    for r in rows('primary',('school_urn','time_period','breakdown_topic','breakdown','subject','expected_standard_pupil_percent','higher_standard_pupil_percent')):
        u=r['school_urn']
        if u not in known or r['time_period']!=Y or r['breakdown_topic'] not in ('All pupils','Total') or r['breakdown']!='Total': continue
        s=subjects.get(r['subject'].strip().lower())
        if not s: continue
        entry=updates.setdefault(u,{'sourceUrl':SOURCES['primary'],'sourceId':'DfE-KS2-2025-26-revised','verification':'official','codes':{}})
        for k,v in values(r,{'expected_standard_pupil_percent':s+'Expected','higher_standard_pupil_percent':s+'Higher'}).items():
            if k=='codes': entry['codes'].update(v)
            elif v is not None: entry[k]=v
        for col,suffix in [('average_scaled_score','ScaledScore'),('progress_measure_score','Progress'),('progress_measure_lower_conf_interval','ProgressLower'),('progress_measure_upper_conf_interval','ProgressUpper')]:
            v=num(r.get(col))
            if v is not None: entry[s+suffix]=v
    coverage=sum('combinedExpected' in x for x in updates.values())
    if coverage<100: raise RuntimeError(f'Unexpected KS2 coverage {coverage}')
    for u,rec in updates.items(): primary['schools'].setdefault(u,{'name':known[u]['name'],'years':{}})['years'][D]=rec
    primary.setdefault('meta',{}).update(updated='2026-12-15',latestYear=D,latestCoverage=coverage,sourceUrl=SOURCES['primary'])
    cols={'published_eligible_pupil_number':'eligibleYear6','total_count_pupils':'wholeSchoolPupils','count_pupils_aged_11':'year6OnRoll','eligible_boys_on_school_roll_at_time_of_tests':'eligibleBoys','eligible_girls_on_school_roll_at_time_of_tests':'eligibleGirls','count_key_stage_2_disadvantaged_pupils':'disadvantagedCount','percent_key_stage_2_disadvantaged_pupils':'disadvantagedPercent','count_eligible_pupils_with_eal':'ealCount','percent_eligible_pupils_with_eal':'ealPercent','count_eligible_pupils_with_sen_support':'senSupportCount','percent_eligible_pupils_with_sen_support':'senSupportPercent','count_eligible_pupils_with_ehc_plan':'ehcpCount','percent_eligible_pupils_with_ehc_plan':'ehcpPercent'}
    count=0
    for r in rows('cohort',('school_urn','time_period',*cols)):
        u=r['school_urn']
        if u not in known or r['time_period']!=Y: continue
        rec=values(r,cols);rec.update(sourceUrl=SOURCES['cohort'],sourceYear=D,status='official')
        cohorts['schools'].setdefault(u,{'name':known[u]['name'],'urn':u,'years':{}})['years'][D]=rec
        count+=1
    if count<100: raise RuntimeError(f'Unexpected cohort coverage {count}')
    cohorts.setdefault('sources',{})[D]={'title':'DfE KS2 school information','url':SOURCES['cohort'],'sourceYear':D,'release':'Revised'}
    cohorts.setdefault('meta',{}).setdefault('coverage',{})[D]=count
    cohorts['meta']['updated']=datetime.now(timezone.utc).isoformat()
    # National index with explicit admissions and school type, not inferred from results.
    national={}
    for r in rows('info',('school_urn','school_name','time_period','school_admission_type','sex_policy','establishment_type_group')):
        u,y=r['school_urn'],r['time_period']
        typ,policy=r['establishment_type_group'].lower(),r['school_admission_type'].lower()
        if y not in ('202324','202425','202526') or not u or any(x in typ for x in ('independent','special','alternative','referral','hospital','secure')): continue
        if not any(x in policy for x in ('selective','grammar','comprehensive','modern')): continue
        s=national.setdefault(u,{'urn':u,'name':r['school_name'],'area':r.get('la_name'),'years':{}})
        s['years'][y]={'intake':{'admissions':r['school_admission_type'],'gender':r['sex_policy'],'ks2ScaledScore':num(r.get('ks2_scaledscore_average')),'senPercent':num(r.get('sen_pupil_percent'))}}
    metrics={'pupil_count':'pupils','pupil_percent':'pupilPercent','attainment8_average':'attainment8','progress8_average':'progress8','progress8_lower_95_ci':'progress8Lower','progress8_upper_95_ci':'progress8Upper','engmath_97_percent':'englishMaths7Plus','engmath_95_percent':'englishMaths5Plus','engmath_94_percent':'englishMaths4Plus','gcse_91_percent':'anyGcsePassPercent','sci_triple_entering_percent':'tripleScienceEntry','gcse_entries_average':'averageGcseEntries','attainment8eng_average':'englishA8','attainment8mat_average':'mathsA8','attainment8ebacc_average':'ebaccElementA8','attainment8open_average':'openElementA8'}
    for r in rows('ks4',('school_urn','time_period','breakdown_topic','breakdown','engmath_97_percent','attainment8_average','pupil_count')):
        u,y=r['school_urn'],r['time_period']
        if u not in national or y not in national[u]['years']: continue
        rec=national[u]['years'][y]
        val=values(r,metrics)
        if y in ('202425','202526'):
            for k in ('progress8','progress8Lower','progress8Upper'): val[k]=None
        if all((r.get(k) or 'Total').lower()=='total' for k in ('breakdown_topic','breakdown','sex','disadvantage_status','first_language','prior_attainment','mobility')):
            rec['total']=val
        elif r['breakdown_topic'].lower() in ('disadvantage status','disadvantaged status','prior attainment','first language','sex','mobility','mobility status'):
            rec.setdefault('groups',{}).setdefault(r['breakdown_topic'],{})[r['breakdown']]=val
    national={u:s for u,s in national.items() if any(r.get('total',{}).get('attainment8') is not None for r in s['years'].values())}
    n=sum(s['years'].get(Y,{}).get('total',{}).get('attainment8') is not None for s in national.values())
    if n<2500: raise RuntimeError(f'Unexpected national KS4 coverage {n}')
    m=national.get('140862',{}).get('years',{}).get(Y,{}).get('total',{})
    if m.get('englishMaths7Plus') is None: raise RuntimeError('Michaela 2026 grade 7+ missing')
    for s in perf['schools']:
        ref=national.get(str(s.get('urn')))
        if not ref: continue
        s.setdefault('ks4Breakdowns',{})
        for y,r in ref['years'].items():
            if 'total' not in r: continue
            old=s['gcse'].setdefault(y,{})
            old.update({k:v for k,v in r['total'].items() if k!='codes'})
            old.pop('grade9to7AllGCSE',None)
            s['ks4Breakdowns'][y]={'groups':r.get('groups',{}),'intake':r['intake'],'sourceUrl':SOURCES['ks4']}
        for x in s.get('gcseFiveYearWindow',[]):
            y=x['year'].replace('/','')
            if y in s['gcse']: x['data']=s['gcse'][y]
    perf['methodology'].update(background='DfE KS4 same-year subgroup outcomes, not causal school-effect estimates.',englishMaths7Plus='Both English and maths at grade 7+, available from 2025/26.',alevelNational='National 2026 APS 36.18 (B−). November institution-level files still cover through 2024/25.')
    perf['nationalBenchmarks']={D:{'attainment8':46.2,'englishMaths5Plus':46.3,'alevelAPS':36.18,'alevelAverageGrade':'B−','alevelSource':SOURCES['alevel']}}
    perf['generatedAt']=datetime.now(timezone.utc).isoformat()
    missing_pinned=[s['name'] for s in read('schools.json')['schools'] if s.get('urn') and not any(str(p.get('urn'))==str(s['urn']) for p in perf['schools'])]
    if missing_pinned: raise RuntimeError(f'Unmatched pinned school identities: {missing_pinned}')
    doc={'generatedAt':perf['generatedAt'],'sources':{'performance':SOURCES['ks4'],'information':SOURCES['info']},'coverage2026':n,'scope':'Recognised mainstream state admissions categories with published Attainment 8; not an official league table.','schools':list(national.values())}
    save('primary-performance.json',primary);save('primary-cohort-context.json',cohorts);save('performance.json',perf);save('academic-comparators.json',doc,True)
    print(f'KS2 coverage {coverage}, cohort coverage {count}, KS4 2026 schools {n}, Michaela grade 7+ {m["englishMaths7Plus"]}')
if __name__=='__main__': main()
