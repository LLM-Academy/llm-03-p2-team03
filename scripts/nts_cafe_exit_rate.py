# 커피음료점 2024년 '추정 이탈률' 시도별 = (2023.12 수 + 2024 신규 - 2024.12 수) / 2023.12 수
# 수: https://www.data.go.kr/data/15061118/fileData.do → raw/nts100_YYYY12.csv
# 신규: 국세통계포털 9-8-25 '100대 생활밀접업종 신규 사업자 현황Ⅰ(지역, 업종)' 2024년, 2026-12-23 화면에서 옮김
import csv, collections, pathlib, sys
sys.stdout.reconfigure(encoding='utf-8')
RAW = pathlib.Path(__file__).resolve().parent.parent / 'raw'
NEW = dict(서울=3808, 인천=1119, 경기=4891, 강원=763, 대전=693, 충북=740, 충남=853, 세종=141, 광주=714,
           전북=843, 전남=821, 대구=1007, 경북=1304, 부산=1197, 울산=432, 경남=1298, 제주=458)
LONG = dict(서울='서울', 인천='인천', 경기='경기', 강원='강원', 대전='대전', 세종='세종', 광주='광주', 대구='대구',
            부산='부산', 울산='울산', 제주='제주', 충청북도='충북', 충청남도='충남', 전라북도='전북', 전북='전북',
            전라남도='전남', 경상북도='경북', 경상남도='경남')

def stock(ym):
    b = (RAW / f'nts100_{ym}.csv').read_bytes()
    try:
        s = b.decode('utf-8-sig')
    except UnicodeDecodeError:
        s = b.decode('cp949')
    c = collections.Counter()
    for r in list(csv.reader(s.splitlines()))[1:]:
        if r[0] == '커피음료점':
            key = next(v for k, v in LONG.items() if r[1].startswith(k))
            c[key] += int(r[3].strip().replace(',', '') or 0)
    return c

a, b = stock('202312'), stock('202412')
assert sum(NEW.values()) == 21082 and set(a) == set(b) == set(NEW)
for d in (a, b, NEW):
    d['전국'] = sum(d.values())
print('지역', '2023.12', '신규', '2024.12', '추정이탈', '이탈률', '개업률', sep='\t')
for k in sorted(NEW, key=lambda k: -(a[k] + NEW[k] - b[k]) / a[k]):
    out = a[k] + NEW[k] - b[k]
    print(k, a[k], NEW[k], b[k], out, f'{out / a[k] * 100:.1f}%', f'{NEW[k] / a[k] * 100:.1f}%', sep='\t')
