#!/bin/bash
# =============================================================================
# check-work.sh — 착수 전 중복 확인 (미션 F)
# -----------------------------------------------------------------------------
# 저장소 6곳의 열린 PR(번호·제목·브랜치·충돌)과 최근 24시간 커밋 수를
# 저장소당 1줄로 보여 줍니다. 보여 주기만 하고 PR을 닫거나 머지하지 않습니다.
# AI 토큰을 쓰지 않습니다(gh CLI 조회만).
#
#   scripts/check-work.sh            # 6곳 요약 (8줄)
#   scripts/check-work.sh 퇴직금     # 제목·브랜치에 '퇴직금'이 든 PR·커밋을 ★로 표시
#
# 항상 exit 0 — 조회 실패한 저장소는 그 줄에 '조회 실패'로 적고 다음으로 넘어갑니다.
# macOS 기본 bash 3.2에서 동작합니다.
# =============================================================================
set -u

ORG="${CHECK_WORK_ORG:-Monomint-Lab}"
REPOS="${CHECK_WORK_REPOS:-Monomint.Web-Arcade Monomint.Services Monomint.StudyQuest Monomint.Global Monomint.MintDungeon monomint-lab.github.io}"
KEYWORD="${1:-}"
WIDTH="${CHECK_WORK_WIDTH:-160}"

if ! command -v gh >/dev/null 2>&1; then
  echo "check-work: gh CLI가 없습니다 (brew install gh && gh auth login)"
  exit 0
fi

# 24시간 전 (macOS date -v, GNU date -d 둘 다 지원)
SINCE=$(date -u -v-24H '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null || date -u -d '24 hours ago' '+%Y-%m-%dT%H:%M:%SZ')

echo "착수 전 중복 확인 · $(date '+%m-%d %H:%M') · 열린 PR / 24시간 커밋${KEYWORD:+ · 키워드 '$KEYWORD'}"

total_pr=0
hits=0
for repo in $REPOS; do
  prs=$(gh pr list -R "$ORG/$repo" --state open --limit 30 \
        --json number,title,headRefName,mergeable,baseRefName \
        --jq '.[] | "#\(.number) \(.title) [\(.headRefName)\(if .baseRefName != "main" then "→" + .baseRefName else "" end)]\(if .mergeable == "CONFLICTING" then " ⚠충돌" else "" end)"' 2>/dev/null)
  if [ $? -ne 0 ]; then
    printf '%-24s 조회 실패(권한·네트워크)\n' "$repo"
    continue
  fi
  commits=$(gh api "repos/$ORG/$repo/commits?since=$SINCE&per_page=100" \
            --jq '.[] | .commit.message | split("\n")[0]' 2>/dev/null)
  n_commit=0
  [ -n "$commits" ] && n_commit=$(printf '%s\n' "$commits" | wc -l | tr -d ' ')

  n_pr=0
  [ -n "$prs" ] && n_pr=$(printf '%s\n' "$prs" | wc -l | tr -d ' ')
  total_pr=$((total_pr + n_pr))

  mark=""
  if [ -n "$KEYWORD" ]; then
    m_pr=$(printf '%s\n' "$prs" | grep -i -c -F -- "$KEYWORD")
    m_cm=$(printf '%s\n' "$commits" | grep -i -c -F -- "$KEYWORD")
    if [ "$m_pr" -gt 0 ] || [ "$m_cm" -gt 0 ]; then
      mark="★겹침후보(PR ${m_pr}·커밋 ${m_cm}) "
      hits=$((hits + 1))
      # 키워드가 맞는 PR을 앞으로
      prs=$( (printf '%s\n' "$prs" | grep -i -F -- "$KEYWORD"; printf '%s\n' "$prs" | grep -v -i -F -- "$KEYWORD") )
    fi
  fi

  pr_text="-"
  [ -n "$prs" ] && pr_text=$(printf '%s\n' "$prs" | sed '/^$/d' | paste -s -d '|' - | sed 's/|/ · /g')
  line=$(printf '%-24s %sPR %s · 24h 커밋 %s · %s' "$repo" "$mark" "$n_pr" "$n_commit" "$pr_text")
  # 한 줄 길이 제한(글자 기준)
  printf '%s\n' "$line" | python3 -c "import sys;w=int(sys.argv[1]);s=sys.stdin.read().rstrip('\n');print(s if len(s)<=w else s[:w-1]+'…')" "$WIDTH" 2>/dev/null || printf '%s\n' "$line"
done

if [ -n "$KEYWORD" ]; then
  echo "합계 열린 PR ${total_pr}건 · 키워드 겹침 저장소 ${hits}곳 — ★ 있으면 그 PR에 요구사항으로 더하고 새로 시작하지 않습니다."
else
  echo "합계 열린 PR ${total_pr}건 — 같은 일을 하는 PR이 보이면 새로 시작하지 않고 그 PR(또는 지시함 카드)에 더합니다."
fi
exit 0
