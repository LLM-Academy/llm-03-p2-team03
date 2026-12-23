# 휴게음식점 전체와 '커피숍'만 따로, 개업·폐업과 3년 생존율을 센다.
import json, os, sys, re, datetime, collections
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = json.load(open(os.path.join(ROOT, 'raw', 'busan_rest_cafes_v2.json'), encoding='utf-8'))
C = collections.Counter
def date(s):
    try: return datetime.date.fromisoformat((s or '')[:10])
    except ValueError: return None
for r in rows:
    r['o'], r['c'] = date(r['LCPMT_YMD']), date(r['CLSBIZ_YMD'])
    m = re.match(r'\S+\s+\S+\s+(\S+?(?:동\d*가?|읍|면|리|\d가|로\d가))(?=\s|$)', r['LOTNO_ADDR'] or '')
    r['dong'] = m.group(1) if m else None
last = max(r['o'] for r in rows if r['o'])
EVENT = '백화점|호텔|벡스코|BEXCO|아울렛|아웃렛|마트|행사장|해수욕장|공원'
print('전체', len(rows), '고유', len({r['MNG_NO'] for r in rows}), '최근 인허가', last, C(r['SALS_STTS_NM'] for r in rows).most_common())
print('폐업인데 폐업일 없음', sum('폐업' in r['SALS_STTS_NM'] and not r['c'] for r in rows), '인허가일 없음', sum(not r['o'] for r in rows))
rows = [r for r in rows if r['o']]
print('업태', C(r['BZSTAT_SE_NM'] for r in rows).most_common(15))
def surv(g, years=3):
    ok = [r for r in g if (last - r['o']).days >= 365 * years and ('폐업' not in r['SALS_STTS_NM'] or r['c'])]
    if not ok: return None, 0
    return round(100 * sum(1 for r in ok if not r['c'] or (r['c'] - r['o']).days >= 365 * years) / len(ok), 1), len(ok)
def filt(g): return [r for r in g if not (r['c'] and (r['c'] - r['o']).days < 120) and not re.search(EVENT, r['LOTNO_ADDR'] or '')]
def report(name, g):
    F = filt(g); day = C(r['c'] for r in g if r['c'] and r['c'].year >= 2017)
    print(f'\n=== {name} {len(g)}건 (짧은 매장 뺀 {len(F)}) 영업중', sum('영업' in r['SALS_STTS_NM'] for r in g))
    print('연도 개업 폐업 차이 | 짧은매장뺀 차이 | 하루30건이상 날 뺀 차이')
    for y in range(2019, last.year + 1):
        o = sum(r['o'].year == y for r in g); c = sum(bool(r['c']) and r['c'].year == y for r in g)
        fo = sum(r['o'].year == y for r in F); fc = sum(bool(r['c']) and r['c'].year == y for r in F)
        bc = sum(bool(r['c']) and r['c'].year == y and day[r['c']] < 30 for r in g)
        print(y, o, c, o - c, '|', fo - fc, '|', o - bc)
    print('3년 생존율(전체, 뺀 값)', [(y, surv([r for r in g if r['o'].year == y])[0], surv([r for r in F if r['o'].year == y])[0]) for y in range(2017, last.year - 2)])
cafe = [r for r in rows if r['BZSTAT_SE_NM'] == '커피숍']
report('휴게음식점 전체', rows)
report('커피숍', cafe)
base = [r for r in filt(cafe) if 2020 <= r['o'].year <= 2022]
print('\n커피숍 2020~22 개업 3년 생존율, 부산', surv(base))
for key in ('GU', 'dong'):
    d = collections.defaultdict(list)
    for r in base:
        if r[key]: d[(r['GU'], r[key])].append(r)
    L = sorted((surv(v)[0], surv(v)[1], k[0] if key == 'GU' else ' '.join(k)) for k, v in d.items() if len(v) >= 100)
    print(key, '100건 이상, 낮은 순', L)
jp = [r for r in cafe if '전포동' in (r['LOTNO_ADDR'] or '')]
print('\n전포동 커피숍', len(jp), '영업중', sum('영업' in r['SALS_STTS_NM'] for r in jp), '뺀 값 3년', surv(filt([r for r in jp if 2020 <= r['o'].year <= 2022])))
print('연도 (개업, 폐업, 3년생존 전체)', [(y, sum(r['o'].year == y for r in jp), sum(bool(r['c']) and r['c'].year == y for r in jp), surv([r for r in jp if r['o'].year == y])[0]) for y in range(2017, last.year + 1)])
d = collections.defaultdict(list)
for r in base:
    if r['dong']: d[(r['GU'], r['dong'])].append(r)
L = sorted((surv(v)[0], surv(v)[1], ' '.join(k)) for k, v in d.items() if len(v) >= 50)
print('\n동 순위(50건 이상): 동 수', len(L), '낮은 6곳', L[:6])
ex = [r for r in base if '전포동' not in (r['LOTNO_ADDR'] or '')]
print('전포동 뺀 부산', surv(ex))
