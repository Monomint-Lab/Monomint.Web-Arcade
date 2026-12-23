#!/usr/bin/env python3
"""토스 zip → .ait 묶기 (빌드만, 업로드·배포 없음, 1223-20).

    python3 tools/toss_ait.py 20 --out-dir /tmp/ait     # appName 은 아래 APP_NAME (대표 확정 12-23)
    python3 tools/toss_ait.py 20 --app-name 다른이름     # 덮어쓰기(콘솔 등록 이름과 같아야 함)

순서: tools/toss_pack.py 로 zip을 만들고 검사(통과해야만 계속) → 임시 폴더에 풀어
`dist/` 로 두고 → apps-in-toss.config.ts 를 써서 `npx ait build` (@apps-in-toss/web-framework).
appName 은 콘솔에 등록한 이름과 같아야 하고 등록 뒤 못 바꿉니다. APP_NAME 은 대표님이
12-23에 정한 값입니다(1223-21). `ait deploy`·토큰 등록·콘솔 등록은 하지 않습니다.
필요: node·npm(패키지 설치에 인터넷). 종료 코드 0 OK · 1 빌드 실패 · 2 인자 오류.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIP = {"01": "orbit-merge-toss.zip", "19": "queenraged-toss.zip", "20": "pushover-toss.zip"}
APP_NAME = {"01": "monomint-starstuck", "19": "monomint-queenraged", "20": "monomint-pushover"}  # 대표 확정 12-23
COLOR = {"01": "#ffc93c", "19": "#c93a27", "20": "#c92a5c"}  # 게임별 세계관 주 색(민트 공통색 아님)
CONFIG = """import {{ defineConfig }} from '@apps-in-toss/web-framework/config';
export default defineConfig({{
  appName: '{name}',
  brand: {{ primaryColor: '{color}' }},
  permissions: [],
  navigationBar: {{ withBackButton: true, withHomeButton: true, withTitle: true }},
  webView: {{ bounces: false, pullToRefreshEnabled: false, overScrollMode: 'never' }},
  webBundleDir: 'dist',
}});
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("game", choices=sorted(ZIP))
    ap.add_argument("--app-name", help="콘솔에 등록한 appName (기본: APP_NAME)")
    ap.add_argument("--out-dir", default=os.path.join(os.path.dirname(ROOT), "downloads"))
    ap.add_argument("--sdk", default="@apps-in-toss/web-framework@3", help="npm 패키지 지정자")
    a = ap.parse_args()
    a.app_name = a.app_name or APP_NAME[a.game]
    os.makedirs(a.out_dir, exist_ok=True)
    work = tempfile.mkdtemp(prefix="toss-ait-")
    try:
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "toss_pack.py"), a.game, "--out-dir", work])
        if r.returncode != 0:
            print("FAIL  toss_pack.py 검사 실패, .ait를 만들지 않음")
            return 1
        dist = os.path.join(work, "dist")
        with zipfile.ZipFile(os.path.join(work, ZIP[a.game])) as z:
            z.extractall(dist)
        with open(os.path.join(work, "apps-in-toss.config.ts"), "w", encoding="utf-8") as f:
            f.write(CONFIG.format(name=a.app_name, color=COLOR[a.game]))
        subprocess.run(["npm", "init", "-y"], cwd=work, check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["npm", "pkg", "set", "name=" + a.app_name, "version=1.0.0"], cwd=work, check=True)
        subprocess.run(["npm", "install", "--no-audit", "--no-fund", a.sdk], cwd=work, check=True)
        r = subprocess.run(["npx", "ait", "build"], cwd=work)
        built = os.path.join(work, a.app_name + ".ait")
        if r.returncode != 0 or not os.path.exists(built):
            print("FAIL  ait build")
            return 1
        dest = os.path.join(a.out_dir, a.app_name + ".ait")
        shutil.copy(built, dest)
        print("%s  (%d KB)" % (dest, os.path.getsize(dest) // 1024))
        return 0
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
