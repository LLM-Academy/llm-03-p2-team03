# 일반음식점·휴게음식점 인허가 API가 .env 키로 열리는지 확인한다. 키는 출력하지 않는다.
import os, sys, re, html, urllib.request, urllib.parse, urllib.error
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env'), encoding='utf-8-sig') if '=' in l and not l.startswith('#'))
D = env['DATA_GO_KR_KEY'].strip()
def web(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=90).read().decode('utf-8', 'replace')
B='https://apis.data.go.kr/1741000/general_restaurants_v2/info_v2?serviceKey='+urllib.parse.quote(D,safe="%")
for name, p in [('조건없음',{}), ('도로명 부산',{'cond[ROAD_NM_ADDR::LIKE]':'부산'}), ('지번 부산',{'cond[LOTNO_ADDR::LIKE]':'부산광역시'}), ('기관코드 3250000',{'cond[OPN_ATMY_GRP_CD::EQ]':'3250000'})]:
    try: r=web(B+'&'+urllib.parse.urlencode({'pageNo':1,'numOfRows':1,'returnType':'json',**p}))
    except urllib.error.HTTPError as e: r=f'HTTP {e.code} '+e.read().decode('utf-8','replace')[:300]
    r=re.sub(r'"TELNO":"[^"]*"','"TELNO":"-"',r.replace(D,'***'))
    print('##',name,r[:1800])
