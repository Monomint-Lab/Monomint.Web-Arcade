"""수박이 테스트 공통 준비 — 실제 설정 폴더(~/.config/monomint)를 읽거나 쓰지 않는다.

맥미니에는 실제 `.env`(키·텔레그램·AUTOLOOP_* 값)와 `models.json`·응답 캐시가 있다.
`router.load_env()`는 `.env`를 읽으면서 값을 `os.environ`에 넣으므로(setdefault),
한 테스트가 실제 설정을 한 번 읽으면 그 뒤 모든 테스트의 기본값·제공자 체인이 바뀌었다
(설정이 있는 기기에서만 18건 실패). 테스트 패키지가 열릴 때 설정 경로를 빈 임시 폴더로
돌려, 설정이 있든 없든 같은 결과가 나오게 한다. 실제 설정 파일은 건드리지 않는다.
"""
import atexit
import shutil
import tempfile
from pathlib import Path

from tools.monomint import notify, router

_CONFIG = Path(tempfile.mkdtemp(prefix="monomint-test-config-"))
router.CONFIG_DIR = _CONFIG
router.ENV_FILE = _CONFIG / ".env"
router.CACHE_DIR = _CONFIG / "cache"
router.MODELS_FILE = _CONFIG / "models.json"
notify.ENV_FILE = router.ENV_FILE
atexit.register(shutil.rmtree, _CONFIG, True)
