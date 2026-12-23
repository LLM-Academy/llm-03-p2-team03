# 국세청 100대 생활업종 '커피음료점' 시도별 비교 (매년 9월)
# 원본: https://www.data.go.kr/data/15061118/fileData.do (과거 데이터 포함) → raw/nts100_YYYY09.csv
import csv, collections, pathlib, sys
sys.stdout.reconfigure(encoding='utf-8')
RAW = pathlib.Path(__file__).resolve().parent.parent / 'raw'
# 이름이 바뀌거나 합쳐진 시도를 2026년 이름으로 맞춤
RENAME = {'강원도': '강원특별자치도', '전라북도': '전북특별자치도',
          '광주광역시': '전남광주통합특별시', '전라남도': '전남광주통합특별시'}

def load(year):
    path = RAW / f'nts100_{year}09.csv'
    for enc in ('utf-8-sig', 'cp949'):
        try:
            rows = list(csv.reader(open(path, encoding=enc)))
            break
        except UnicodeDecodeError:
            pass
    total = collections.Counter()
    for r in rows[1:]:
        if r[0] == '커피음료점':
            n = int(r[3].strip().replace(',', '') or 0)
            total[RENAME.get(r[1], r[1])] += n
            total['전국'] += n
    return total

years = range(2021, 2027)
data = {y: load(y) for y in years}
pct = lambda a, b: (b - a) / a * 100
print('시도', *years, '2025→2026', '2023→2026', sep='\t')
for k in sorted(data[2026], key=lambda k: pct(data[2023][k], data[2026][k])):
    print(k, *[data[y][k] for y in years],
          f'{pct(data[2025][k], data[2026][k]):+.1f}%',
          f'{pct(data[2023][k], data[2026][k]):+.1f}%', sep='\t')
