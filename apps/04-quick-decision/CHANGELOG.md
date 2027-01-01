# 1초 결정기 CHANGELOG

## v1.5.4 (2027-01-01) — 숨김 마무리: AdSense 코드 제거(포털·사이트맵 제외·noindex는 2026-12-21 v1.5.3)

- Carpe.diem 님 승인(2027-01-01 「숨겨」, 서비스 가치 점검 13종 정리)에 따라 숨김 처리를 마무리했습니다. 2026-12-21 v1.5.3에서 포털 카드 1장과 `sitemap.xml` 주소 5개를 빼고 `index.html`·`guide.html`·프리셋 랜딩 3장에 `noindex`를 넣었고, 이번에는 남아 있던 AdSense 코드(소유 확인 메타 `google-adsense-account`, 가이드의 `adsbygoogle.js`)를 5장 모두에서 뺐습니다.
- 파일과 주소(`apps/04-quick-decision/`, `guide.html`, 프리셋 랜딩 3장)는 그대로 두어 옛 링크로 계속 열립니다. GA4·도구 동작·저장 키(`quickdecision.v1`)·주소는 그대로입니다.
- pill · `?v=` · `softwareVersion` · `presets.js` `version` · 랜딩 3장(재생성) · `QA.md` §4 · `tools/qa.py` `PAGES`를 1.5.4로 올렸습니다.
