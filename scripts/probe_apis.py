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
for s in ('SinmungoService/getSinmungo', 'CallCenterService/getCallCenter', 'IntgCvlcptService/getIntgCvlcpt', 'CounselService/getCounsel'):
    print('==', s); get(f'https://apis.data.go.kr/6260000/{s}?serviceKey={urllib.parse.quote(D, safe="%")}&pageNo=1&numOfRows=3')
print('== I2848'); get(f'http://openapi.foodsafetykorea.go.kr/api/{F}/I2848/json/1/5')
