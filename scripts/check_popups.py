# 팝업·행사 매장이 생존율에 주는 영향을 본다.
import runpy, sys, io, contextlib, collections, re, os
with contextlib.redirect_stdout(io.TextIOWrapper(io.BytesIO(), encoding="utf-8")):
    sys.argv = ["", "general_restaurants_v2"]
    g = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'analyze_license.py'))
sys.stdout.reconfigure(encoding='utf-8')
rows, surv, last = g['rows'], g['surv'], g['last']
C = collections.Counter
EVENT = '백화점|호텔|벡스코|BEXCO|아울렛|아웃렛|마트|행사장|해수욕장|공원'
def short(r, d): return bool(r['c']) and (r['c'] - r['o']).days < d
def is_event(r): return bool(re.search(EVENT, r['LOTNO_ADDR'] or ''))
print('개업연도 | 전체수 | 120일 안 폐업 | 그중 백화점·행사 주소')
for y in range(2017, 2026):
    a = [r for r in rows if r['o'].year == y]; s = [r for r in a if short(r, 120)]
    print(y, len(a), len(s), sum(map(is_event, s)))
F = [r for r in rows if not short(r, 120) and not is_event(r)]
print('\n120일 미만 + 백화점·행사 주소를 뺀 생존율 (1년, 3년)')
for y in range(2017, 2026):
    a = [r for r in F if r['o'].year == y]; print(y, surv(a, 1), surv(a, 3) if y < 2024 else '')
print('\n빼고 난 뒤 개업·폐업')
op, cl = C(r['o'].year for r in F), C(r['c'].year for r in F if r['c'])
for y in range(2019, 2027): print(y, op[y], cl[y], op[y] - cl[y])
base = [r for r in F if 2020 <= r['o'].year <= 2022]
d = collections.defaultdict(list)
for r in base: d[(r['GU'], r['dong'])].append(r)
print('\n동별 3년 생존율(200건 이상) 낮은 순', sorted((surv(v, 3)[0], len(v), k) for k, v in d.items() if len(v) >= 200)[:12])
print('부산 전체 3년', surv(base, 3))
