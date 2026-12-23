# .env 의 키로 민원·식중독 API가 열리는지 확인한다. 키는 출력하지 않는다.
import os, sys, urllib.request, urllib.parse, urllib.error
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
F, D = env['FOODSAFETY_KEY'].strip(), env['DATA_GO_KR_KEY'].strip()
def get(u, n=900):
    try:
        t = urllib.request.urlopen(u, timeout=90).read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        t = f'HTTP {e.code} ' + e.read().decode('utf-8', 'replace')[:200]
    except Exception as e:
        t = str(e)
    print(t.replace(D, '***').replace(F, '***')[:n])
B='https://apis.data.go.kr/1741000/general_restaurants_v2/info_v2?serviceKey='+urllib.parse.quote(D,safe='%')
for extra in ['&pageNo=1&numOfRows=1&returnType=json', '&pageNo=1&numOfRows=1&returnType=json&'+urllib.parse.urlencode({'cond[ROAD_NM_ADDR::LIKE]':'부산광역시'})]:
    get(B+extra, 2500)
