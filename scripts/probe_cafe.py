# 일반음식점·휴게음식점 인허가 API가 .env 키로 열리는지 확인한다. 키는 출력하지 않는다.
import os, sys, re, html, urllib.request, urllib.parse, urllib.error
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
D = env['DATA_GO_KR_KEY'].strip()
def web(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90).read().decode('utf-8', 'replace')
C=D
q=urllib.parse.urlencode({'pageNo':1,'numOfRows':1,'returnType':'json','cond[OPN_ATMY_GRP_CD::EQ]':'3250000'})
try:
    r=web(f'https://apis.data.go.kr/1741000/rest_cafes_v2/info_v2?serviceKey={urllib.parse.quote(C,safe="%")}&{q}')
except urllib.error.HTTPError as e:
    r=f'HTTP {e.code} '+e.read().decode('utf-8','replace')[:300]
r=re.sub(r'"(TELNO|BPLC_NM)":"[^"]*"',r'"\1":"-"',r.replace(C,'***').replace(D,'***'))
m=re.search(r'"totalCount":(\d+)',r); print('중구 휴게음식점 총건수:', m.group(1)) if m else print(r[:400])
