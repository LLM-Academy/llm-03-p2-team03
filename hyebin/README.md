# AWS 배포 (hyebin)

뭐해먹장 앱을 AWS Amplify에 올리는 방법입니다. 앱 소스는 여기에 복사하지 않고 [`yujin/mvp`](../yujin/mvp)를 그대로 씁니다.

- AWS 주소: https://main.d20hq063xsunvz.amplifyapp.com/mobile/ (2026-12-31부터, 링크를 아는 누구나 볼 수 있음)
- Amplify 앱: `mwohae-meokjang`, 시드니 리전(`ap-southeast-2`)
- Vercel 주소(https://mwohae-meokjang.vercel.app)는 그대로 있습니다. 두 곳은 서로 자동으로 맞춰지지 않습니다.

## 올리는 방법

`main`에 올려도 AWS에는 자동으로 반영되지 않습니다. 팀 승인을 받은 뒤, 앱이 있는 AWS 계정으로 CloudShell을 열고 실행합니다.

```bash
curl -sSfO https://raw.githubusercontent.com/LLM-Academy/llm-03-p2-team03/main/hyebin/deploy-aws.sh
bash deploy-aws.sh --check   # 올릴 파일만 확인
bash deploy-aws.sh           # y를 누르면 배포
```

[`deploy-aws.sh`](deploy-aws.sh)는 최신 `main`의 `yujin/mvp`를 받아 올립니다. `.bat`와 문서 파일은 빼고, 사진 출처 문서는 함께 올립니다.

## 알아둘 점

- 이용 통계는 Vercel과 같은 Supabase 서버를 씁니다.
- 사용자가 저장한 설정과 기록은 주소별로 브라우저에 남아서, Vercel 주소의 기록이 AWS 주소로 옮겨지지 않습니다.
- 저장량과 접속량에 따라 요금이 나올 수 있습니다. `[확인 필요: 예상 요금]`
