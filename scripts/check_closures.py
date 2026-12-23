# 행정 일괄 폐업의 영향, 같은 기간 비교, 같은 자리 교체를 본다.
import runpy, sys, io, os, contextlib, collections, datetime
sys.argv = ['', 'general_restaurants_v2']
with contextlib.redirect_stdout(io.TextIOWrapper(io.BytesIO(), encoding='utf-8')):
    g = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'check_popups.py'))
sys.stdout.reconfigure(encoding='utf-8')
rows, F, surv, last = g['rows'], g['F'], g['surv'], g['last']
C = collections.Counter; Y = range(2017, 2027)
closed = [r for r in rows if r['c'] and r['c'].year >= 2017]
print('폐업 상세상태', C((r['DTL_SALS_STTS_NM']) for r in closed).most_common())
day = C(r['c'] for r in closed)
med = sorted(day.values())[len(day) // 2]
for th in (30, 50):
    bulk = {d for d, n in day.items() if n >= th}
    op = C(r['o'].year for r in rows); cl = C(r['c'].year for r in closed if r['c'] not in bulk); rm = C(r['c'].year for r in closed if r['c'] in bulk)
    print(f'하루 {th}건 이상인 날 제외 (하루 중앙값 {med}):', [(y, '차이', op[y] - cl[y], '뺀 폐업', rm[y]) for y in Y])
print('짧은 매장+30건 이상 날 제외', [(y, C(r['o'].year for r in F)[y] - sum(1 for r in F if r['c'] and r['c'].year == y and day[r['c']] < 30)) for y in Y])
lim = (8, 23)
def md(d): return (d.month, d.day) <= lim
print('1/1~8/23 개업(짧은 매장 뺌)', [(y, sum(1 for r in F if r['o'].year == y and md(r['o']))) for y in Y])
print('전체 연도 개업·폐업(뺌)', [(y, sum(r['o'].year == y for r in F), sum(bool(r['c']) and r['c'].year == y for r in F)) for y in Y])
print('전체 연도 개업·폐업(원본)', [(y, sum(r['o'].year == y for r in rows), sum(bool(r['c']) and r['c'].year == y for r in rows)) for y in Y])
print('3년 생존율', [(y, surv([r for r in rows if r['o'].year == y], 3)[0], surv([r for r in F if r['o'].year == y], 3)[0]) for y in range(2017, 2024)])
spot = collections.defaultdict(list)
since = datetime.date(last.year - 10, last.month, last.day)
for r in F:
    if r['LOTNO_ADDR'] and r['LCTN_AREA'] and r['o'] >= since:
        spot[(' '.join(r['LOTNO_ADDR'].split()), r['LCTN_AREA'])].append(r)
n3 = {k: v for k, v in spot.items() if len(v) >= 3}
life = sorted((r['c'] - r['o']).days for v in n3.values() for r in v if r['c'])
print('자리(주소+면적) 수', len(spot), '2번 이상', sum(len(v) >= 2 for v in spot.values()), '3번 이상', len(n3), '그 자리 개업 수', sum(map(len, n3.values())), '전체 개업', sum(map(len, spot.values())), '닫은 곳 중앙 영업일수', life[len(life) // 2] if life else None)
