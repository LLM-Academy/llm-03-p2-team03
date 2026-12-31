#!/usr/bin/env bash
# 뭐해먹장 앱(yujin/mvp)을 AWS Amplify에 올린다. AWS CloudShell에서 실행한다.
#   bash deploy-aws.sh --check   올릴 파일만 확인 (배포하지 않음)
#   bash deploy-aws.sh           확인을 받은 뒤 공개 주소에 배포
set -euo pipefail

REPO=https://github.com/LLM-Academy/llm-03-p2-team03
APP_ID=${APP_ID:-d20hq063xsunvz}
BRANCH=main
export AWS_REGION=ap-southeast-2 AWS_PAGER=

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

git clone -q --depth 1 --branch main "$REPO" "$WORK/repo"
cd "$WORK/repo"
echo "올릴 버전: $(git log -1 --format='%h %s')"

# yujin/mvp/.vercelignore와 같은 기준으로 뺀다. 사진 출처 문서는 남긴다.
cd yujin/mvp
zip -qr "$WORK/site.zip" . -x '*.bat' '*.md' '*.zip' .gitignore .vercelignore vercel.json
zip -q "$WORK/site.zip" mobile/photos/CREDITS.md mobile/photos/CREDITS-snack.md
echo "파일 수: $(unzip -Z1 "$WORK/site.zip" | grep -vc '/$')"

if [ "${1:-}" = "--check" ]; then
  unzip -Z1 "$WORK/site.zip" | grep -v '/$'
  exit 0
fi

URL="https://$BRANCH.$APP_ID.amplifyapp.com/mobile/"
read -r -p "$URL 에 공개 배포할까요? (y/N) " answer
[ "$answer" = "y" ] || { echo "배포하지 않았습니다."; exit 0; }

read -r JOB UPLOAD < <(aws amplify create-deployment --app-id "$APP_ID" --branch-name "$BRANCH" \
  --query '[jobId,zipUploadUrl]' --output text)
curl -sSf -o /dev/null -H 'Content-Type: application/zip' -T "$WORK/site.zip" "$UPLOAD"
aws amplify start-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB" >/dev/null

for _ in $(seq 60); do
  STATUS=$(aws amplify get-job --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB" \
    --query job.summary.status --output text)
  case "$STATUS" in
    SUCCEED) echo "배포 완료: $URL"; exit 0 ;;
    FAILED|CANCELLED) echo "배포 실패: $STATUS" >&2; exit 1 ;;
  esac
  sleep 5
done
echo "5분 안에 끝나지 않았습니다. Amplify 콘솔에서 확인하세요." >&2
exit 1
