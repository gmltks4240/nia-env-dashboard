# 회의록

파일 이름은 `YYYY-MM-DD.md`. 회의 중에 적고, 끝나면 바로 커밋합니다.
나중에 몰아서 쓰면 정확하지도 않고 과정 기록으로서도 가치가 떨어집니다.

`_template.md` 를 복사해서 쓰세요.

## 인쇄용 PDF

발표나 제출에 쓸 일이 있으면 같은 이름의 `.html` 을 조판 원본으로 두고
브라우저로 PDF 를 뽑습니다. 모든 회의록에 만들 필요는 없습니다.

```bash
google-chrome --headless --no-pdf-header-footer \
  --print-to-pdf=docs/meetings/YYYY-MM-DD.pdf \
  docs/meetings/YYYY-MM-DD.html
```

한글은 `Noto Sans CJK KR` 로 조판됩니다. `.md` 가 기록의 원본이고
`.html`·`.pdf` 는 보여주기 위한 사본입니다. 내용이 갈리면 `.md` 가 맞습니다.

## 단톡방 기록

대면 회의 밖에서 단톡방으로 오간 논의는 [`kakao/`](kakao/README.md) 에 날짜별로 정리해 둡니다.
