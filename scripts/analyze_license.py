# 부산 인허가 기록의 연도별 개업·폐업, 개업 연도별 생존율을 센다. 사용법: python scripts/analyze_license.py general_restaurants_v2
import os, sys, json, re, datetime, collections
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = json.load(open(os.path.join(ROOT, 'raw', f'busan_{sys.argv[1]}.json'), encoding='utf-8'))
C = collections.Counter
def date(s):
    try: return datetime.date.fromisoformat((s or '')[:10])
    except ValueError: return None
for r in rows:
    r['o'], r['c'] = date(r['LCPMT_YMD']), date(r['CLSBIZ_YMD'])
    m = re.match(r'\S+\s+\S+\s+(\S+?(?:동\d*가?|읍|면|리|\d가|로\d가))(?=\s|$)', r['LOTNO_ADDR'] or '')
    r['dong'] = m.group(1) if m else None
last = max(r['o'] for r in rows if r['o'])
print('전체', len(rows), '가장 최근 인허가일', last)
print('상태', C(r['SALS_STTS_NM'] for r in rows).most_common())
print('인허가일 없음', sum(not r['o'] for r in rows), '폐업인데 폐업일 없음', sum('폐업' in (r['SALS_STTS_NM'] or '') and not r['c'] for r in rows),
      '영업인데 폐업일 있음', sum('영업' in (r['SALS_STTS_NM'] or '') and bool(r['c']) for r in rows), '폐업일<인허가일', sum(bool(r['o'] and r['c'] and r['c'] < r['o']) for r in rows), '동 못 읽음', sum(not r['dong'] for r in rows))
op, cl = C(r['o'].year for r in rows if r['o']), C(r['c'].year for r in rows if r['c'])
print('\n연도 개업 폐업 차이')
for y in range(2017, last.year + 1): print(y, op[y], cl[y], op[y] - cl[y])
print('\n같은 기간(1/1~%02d/%02d) 비교' % (last.month, last.day))
for y in range(2021, last.year + 1):
    lim = (last.month, last.day)
    a = sum(1 for r in rows if r['o'] and r['o'].year == y and (r['o'].month, r['o'].day) <= lim)
    b = sum(1 for r in rows if r['c'] and r['c'].year == y and (r['c'].month, r['c'].day) <= lim)
    print(y, a, b, a - b)
print('폐업일이 몰린 날(2023~)', C(r['c'] for r in rows if r['c'] and r['c'].year >= 2023).most_common(6))
def surv(group, years):
    ok = [r for r in group if r['o'] and (last - r['o']).days >= 365 * years and ('폐업' not in r['SALS_STTS_NM'] or r['c'])]
    if not ok: return None, 0
    alive = sum(1 for r in ok if not r['c'] or (r['c'] - r['o']).days >= 365 * years)
    return round(100 * alive / len(ok), 1), len(ok)
print('\n개업연도별 생존율 % (1년, 3년) (대상 수)')
for y in range(2017, last.year):
    g = [r for r in rows if r['o'] and r['o'].year == y]
    print(y, surv(g, 1), surv(g, 3))
base = [r for r in rows if r['o'] and 2020 <= r['o'].year <= 2022]
for label, key, n in (('구', 'GU', 16), ('업태', 'BZSTAT_SE_NM', 40)):
    g = collections.defaultdict(list)
    for r in base: g[r[key]].append(r)
    print(f'\n2020~2022 개업의 3년 생존율 - {label} (300건 이상)')
    for k, v in sorted(g.items(), key=lambda x: surv(x[1], 3)[0] or 0):
        if len(v) >= 300: print(' ', k, *surv(v, 3))
d = collections.defaultdict(list)
for r in base:
    if r['dong']: d[(r['GU'], r['dong'])].append(r)
L = sorted(((surv(v, 3)[0], len(v), k) for k, v in d.items() if len(v) >= 300))
print('\n동(300건 이상) 3년 생존율 낮은 10곳', L[:10]); print('높은 5곳', L[-5:]); print('동 수', len(L))
rec = collections.defaultdict(lambda: [0, 0])
for r in rows:
    if r['o'] and r['o'] >= last - datetime.timedelta(days=365): rec[(r['GU'], r['dong'])][0] += 1
    if r['c'] and r['c'] > last - datetime.timedelta(days=365): rec[(r['GU'], r['dong'])][1] += 1
print('최근 1년 개업+폐업 많은 10동 (개업, 폐업)', sorted(rec.items(), key=lambda x: -sum(x[1]))[:10])
