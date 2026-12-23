# 일반음식점·휴게음식점 인허가 API가 .env 키로 열리는지 확인한다. 키는 출력하지 않는다.
import os, sys, re, html, urllib.request, urllib.parse, urllib.error
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
D = env['DATA_GO_KR_KEY'].strip()
def web(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90).read().decode('utf-8', 'replace')
ids = {'15154916': None}
t = web('https://www.data.go.kr/tcs/dss/selectDataSetList.do?perPage=20&keyword=' + urllib.parse.quote('행정안전부 휴게음식점'))
for i, x in re.findall(r'href="/data/(\d+)/openapi\.do[^"]*"[^>]*>(.*?)</a>', t, re.S):
    if '휴게음식점' in re.sub(r'\s|<[^>]+>', '', x): ids[i] = None
for i in ids:
    md = web(f'https://www.data.go.kr/data/{i}/openapi.do?format=md')
    base = re.search(r'https://apis\.data\.go\.kr/1741000/\w+', md)
    if not base: print(i, '주소 못 찾음'); continue
    base = base.group(0)
    path = 'info_v2' if base.endswith('_v2') else 'info'
    q = urllib.parse.urlencode({'pageNo': 1, 'numOfRows': 2, 'returnType': 'json', 'cond[ROAD_NM_ADDR::LIKE]': '부산광역시'})
    print('##', i, md.split('\n')[0], base, path)
    try:
        r = web(f'{base}/{path}?serviceKey={urllib.parse.quote(D, safe="%")}&{q}')
    except urllib.error.HTTPError as e:
        r = f'HTTP {e.code} ' + e.read().decode('utf-8', 'replace')[:300]
    r = r.replace(D, '***')
    r = re.sub(r'"TELNO":"[^"]*"', '"TELNO":"-"', r)
    print(r[:1800])
