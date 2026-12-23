# 식품안전나라 I2630(식품접객업 행정처분)을 받아 부산만 저장한다. 키는 ../.env 에서 읽고 출력하지 않는다.
import json, os, sys, time, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = {}
for line in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig'):
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k.strip()] = v.strip().strip('"\'')
print('키 있음:', {k: bool(v) for k, v in env.items()})
KEY = env.get('FOODSAFETY_KEY')
if not KEY:
    sys.exit('FOODSAFETY_KEY 비어 있음')

def fetch(a, b):
    url = f'http://openapi.foodsafetykorea.go.kr/api/{KEY}/I2630/json/{a}/{b}'
    try:
        raw = urllib.request.urlopen(url, timeout=120).read().decode('utf-8', 'replace')
        return json.loads(raw)['I2630']
    except Exception as e:
        sys.exit(f'{a}-{b} 실패: ' + str(e).replace(KEY, '***') + ' ' + locals().get('raw', '')[:200].replace(KEY, '***'))

first = fetch(1, 5)
print('응답:', first.get('RESULT'), '전국 총건수:', first.get('total_count'))
total = int(first.get('total_count') or 0)
if '--all' not in sys.argv:
    sys.exit(0)
if total > 250000:
    sys.exit('250회 호출을 넘으므로 중단')
DROP = ('PRSDNT_NM', 'TELNO', 'PRCSCITYPOINT_BSSHNM')  # 대표자명, 전화번호, 업소명
rows, seen_total = [], 0
for a in range(1, total + 1, 1000):
    d = fetch(a, min(a + 999, total))
    got = d.get('row', [])
    seen_total += len(got)
    rows += [{k: v for k, v in r.items() if k not in DROP} for r in got if r.get('ADDR', '').startswith('부산')]
    time.sleep(0.5)
os.makedirs(os.path.join(ROOT, 'raw'), exist_ok=True)
json.dump(rows, open(os.path.join(ROOT, 'raw', 'busan_sanctions_I2630.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('받은 전국 행:', seen_total, '부산:', len(rows))
