import os, sys, re, json, urllib.request, urllib.parse, collections
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
D = env['DATA_GO_KR_KEY'].strip()
try:
    t = urllib.request.urlopen('https://apis.data.go.kr/6260000/SinmungoService/getSinmungo?serviceKey=' + urllib.parse.quote(D, safe='%') + '&pageNo=1&numOfRows=100', timeout=90).read().decode('utf-8')
except Exception as e:
    sys.exit(str(e).replace(D, '***'))
rows = [dict(re.findall(r'<(\w+)>([^<]*)</\1>', m)) for m in re.findall(r'<item>(.*?)</item>', t, re.S)]
json.dump(rows, open(os.path.join(ROOT, 'raw', 'busan_sinmungo.json'), 'w', encoding='utf-8'))
print(len(rows), list(rows[0]))
y = collections.defaultdict(collections.Counter)
for r in rows:
    for k, v in r.items():
        if k.endswith('Cnt') and not k.startswith('prcs'):
            y[r['rcptYr']][k] += int(v or 0)
    y[r['rcptYr']]['months'] += 1
for k in sorted(y): print(k, dict(y[k]))
