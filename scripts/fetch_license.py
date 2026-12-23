# 부산 16개 구·군 인허가 기록을 받는다. 사용법: python scripts/fetch_license.py general_restaurants_v2 info_v2
import os, sys, json, time, math, urllib.request, urllib.parse, urllib.error, collections
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
D = env['DATA_GO_KR_KEY'].strip()
service, op = sys.argv[1], sys.argv[2]
GU = dict(zip(range(3250000, 3400001, 10000), '중구 서구 동구 영도구 부산진구 동래구 남구 북구 해운대구 사하구 금정구 강서구 연제구 수영구 사상구 기장군'.split()))
KEEP = ('MNG_NO', 'OPN_ATMY_GRP_CD', 'LCPMT_YMD', 'CLSBIZ_YMD', 'SALS_STTS_NM', 'DTL_SALS_STTS_NM', 'BZSTAT_SE_NM', 'SNTTN_BZSTAT_NM', 'LCTN_AREA', 'LOTNO_ADDR')
def page(code, n):
    q = urllib.parse.urlencode({'pageNo': n, 'numOfRows': 100, 'returnType': 'json', 'cond[OPN_ATMY_GRP_CD::EQ]': code})
    url = f'https://apis.data.go.kr/1741000/{service}/{op}?serviceKey={urllib.parse.quote(D, safe="%")}&{q}'
    for i in range(4):
        try:
            b = json.loads(urllib.request.urlopen(url, timeout=120).read().decode('utf-8'))['response']['body']
            it = b['items'] and b['items'].get('item') or []
            return int(b['totalCount']), [{k: r.get(k) for k in KEEP} for r in it]
        except Exception as e:
            err = str(e).replace(D, '***'); time.sleep(3 * (i + 1))
    raise RuntimeError(f'{code} {n}쪽 실패: {err}')
allrows, totals = [], {}
part = os.path.join(ROOT, 'raw', f'part_{service}')
os.makedirs(part, exist_ok=True)
with ThreadPoolExecutor(4) as ex:
    for code, name in GU.items():
        f = os.path.join(part, f'{code}.json')
        if os.path.exists(f):
            total, rows = json.load(open(f, encoding='utf-8'))
        else:
            total, rows = page(code, 1)
            for _, more in ex.map(lambda n: page(code, n), range(2, math.ceil(total / 100) + 1)):
                rows += more
            json.dump([total, rows], open(f, 'w', encoding='utf-8'), ensure_ascii=False)
        wrong = sum(1 for r in rows if r['LOTNO_ADDR'] and name not in r['LOTNO_ADDR'])
        totals[name] = (total, len(rows))
        print(name, '총', total, '받음', len(rows), '주소가 다른 구', wrong, flush=True)
        for r in rows: r['GU'] = name
        allrows += rows
json.dump(allrows, open(os.path.join(ROOT, 'raw', f'busan_{service}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('합계', sum(t for t, _ in totals.values()), '받음', len(allrows), '고유 관리번호', len({r['MNG_NO'] for r in allrows}))
