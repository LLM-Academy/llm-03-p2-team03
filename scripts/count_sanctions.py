import json, os, re, sys, collections
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
r = json.load(open(os.path.join(ROOT, 'raw', 'busan_sanctions_I2630.json'), encoding='utf-8'))
C = collections.Counter
def gu(a):
    p = a.split(); return p[1] if len(p) > 1 else '?'
CLOSED = '멸실|철거|휴업|폐업|폐쇄신고|영업소 ?폐쇄$|사업자 ?등록.*(말소|폐)|임대차|임차'
def kind(x):
    t = x.get('VILTCN', '')
    for name, pat in [('가게 정리(철거·멸실·휴업·폐업)', CLOSED), ('청소년 관련', '청소년'), ('유흥접객', '유흥접객|접객행위|접객원'),
                      ('성매매·도박 등', '성매매|도박|음란'), ('소비·유통기한', '소비기한|유통기한'), ('위생·이물', '위생|이물|청결|곰팡|벌레|재사용|재보관'),
                      ('위생교육·건강진단', '위생교육|건강진단'), ('신고·시설 기준 위반', '신고|시설|영업장|면적|객실|영업허가')]:
        if re.search(pat, t): return name
    return '그 밖'
print('부산', len(r), '중복키 제외', len({x.get('DSPSDTLS_SEQ') for x in r}))
for k in ('DSPS_DCSNDT', 'LAST_UPDT_DTM', 'PUBLIC_DT'):
    v = sorted(x.get(k, '') for x in r if x.get(k)); print(k, v[:1], v[-1:])
print('연도', sorted(C(x.get('DSPS_DCSNDT', '')[:4] for x in r).items()))
print('구', C(gu(x.get('ADDR', '')) for x in r).most_common())
print('업종', C(x.get('INDUTY_CD_NM') for x in r).most_common())
print('처분', C(x.get('DSPS_TYPECD_NM') for x in r).most_common())
print('분류', C(kind(x) for x in r).most_common())
real = [x for x in r if not kind(x).startswith('가게 정리')]
print('가게 정리 제외', len(real), C(kind(x) for x in real).most_common())
print('처분', C(x.get('DSPS_TYPECD_NM') for x in real).most_common()); print('업종', C(x.get('INDUTY_CD_NM') for x in real).most_common())
for x in real: print('  ', kind(x), '|', x.get('INDUTY_CD_NM'), '|', x.get('DSPS_TYPECD_NM'), '|', ' '.join(x.get('VILTCN', '').split())[:80])
