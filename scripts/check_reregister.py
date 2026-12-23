# 3년 안에 닫은 커피숍이 같은 자리(지번+면적)에서 다시 등록됐는지 본다. 폐업 몰린 날 기준도 다시 센다.
import runpy, sys, io, os, contextlib, collections, datetime, json
here = os.path.dirname(os.path.abspath(__file__))
with contextlib.redirect_stdout(io.TextIOWrapper(io.BytesIO(), encoding='utf-8')):
    g = runpy.run_path(os.path.join(here, 'analyze_cafe.py'))
sys.stdout.reconfigure(encoding='utf-8')
rows, cafe, base, filt, date, last = g['rows'], g['cafe'], g['base'], g['filt'], g['date'], g['last']
gen = json.load(open(os.path.join(g['ROOT'], 'raw', 'busan_general_restaurants_v2.json'), encoding='utf-8'))
for r in gen: r['o'] = date(r['LCPMT_YMD'])
def spot(r): return (' '.join((r['LOTNO_ADDR'] or '').split()), r['LCTN_AREA'])
idx = collections.defaultdict(list)
for src, data in (('일반', gen), ('휴게', rows)):
    for r in data:
        if r['o'] and r['LOTNO_ADDR'] and r['LCTN_AREA']: idx[spot(r)].append((r['o'], src, r['MNG_NO']))
def early(r): return bool(r['c']) and (r['c'] - r['o']).days < 1095
def again(r, days=60):
    return {s for o, s, m in idx.get(spot(r), []) if m != r['MNG_NO'] and abs((o - r['c']).days) <= days} if r['c'] else set()
for name, grp in (('부산', base), ('전포동', [r for r in base if '전포동' in (r['LOTNO_ADDR'] or '')])):
    n = len(grp); dead = [r for r in grp if early(r)]
    a = [again(r) for r in dead]
    gn, any_ = sum('일반' in x for x in a), sum(bool(x) for x in a)
    print(name, '대상', n, '3년 안 폐업', len(dead), '| 같은 자리 ±60일 새 등록:', any_, '그중 일반음식점', gn,
          '| 생존율', round(100*(n-len(dead))/n, 1), '→ 일반음식점 이어짐을 생존', round(100*(n-len(dead)+gn)/n, 1), '→ 모든 새 등록을 생존', round(100*(n-len(dead)+any_)/n, 1))
day = collections.Counter(r['c'] for r in rows if r['c'])
print('휴게 전체 30건 이상 날 뺀 커피숍 차이', [(y, sum(r['o'].year == y for r in cafe) - sum(bool(r['c']) and r['c'].year == y and day[r['c']] < 30 for r in cafe)) for y in range(2021, last.year + 1)])
print('전포동 연도별 개업 수', [(y, sum(r['o'].year == y and '전포동' in (r['LOTNO_ADDR'] or '') for r in cafe)) for y in range(2017, 2024)])
print('커피숍 개업-폐업, 일반음식점으로 이어진 폐업을 뺀 값 (연도, 원래 차이, 이어진 곳, 고친 차이, 휴게30일날까지 뺀 차이)')
for y in range(2021, last.year + 1):
    o = sum(r['o'].year == y for r in cafe)
    cl = [r for r in cafe if r['c'] and r['c'].year == y]
    sw = [r for r in cl if '일반' in again(r)]
    both = [r for r in cl if '일반' not in again(r) and day[r['c']] < 30]
    print(y, o - len(cl), len(sw), o - len(cl) + len(sw), o - len(both))
