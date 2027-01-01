'use strict';
/* 포털 zip(01·19·20·21) 패키징 검증 — node --test tools/monomint/tests/itch_pack.test.js
   앞부분은 실제 빌드 결과, 뒷부분은 일부러 망가뜨린 묶음을 검사기가 잡는지 확인한다. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '../../..');
const tool = path.join(root, 'tools/itch_pack.py');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-itch-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const run = (...args) => spawnSync('python3', args, { encoding: 'utf8' });
const GAMES = [
  ['01-orbit-merge', 'orbit-merge-itch.zip'],
  ['19-queenraged', 'queenraged-itch.zip'],
  ['20-pushover', 'pushover-itch.zip'],
  ['21-cat-box', 'cat-box-itch.zip']
];
const READ = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\n' +
  'print(json.dumps({n:z.read(n).decode("utf-8","replace") for n in z.namelist()}))';
function unzip(file) {
  const r = spawnSync('python3', ['-c', READ, file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
/* zip 사본은 GA만 뺀다: 주석, gtag 줄, 그 자리에 남는 빈 try를 빼면 원본 코드와 같아야 한다.
   21처럼 한 줄 안에 든 `if (window.gtag) { window.gtag(...); }`는 그 조각만 빼고 견준다. */
const codeWithoutGa = text => text.replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/if \(window\.gtag\) \{\s*window\.gtag\([^;]*\);\s*\}/g, '').split('\n').map(l => l.trim())
  .filter(l => l && !/gtag/.test(l) && !/^try \{\s*\} catch \(\w+\) \{\s*\}$/.test(l));
const built = run(tool, '--out-dir', tmp);

test('인자 없이 돌리면 4종 zip이 모두 나온다', () => {
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(fs.readdirSync(tmp).filter(n => n.endsWith('.zip')).sort(), GAMES.map(g => g[1]).sort());
});

/* 앱 폴더의 모든 파일(하위 폴더 포함 — v2.2.0부터 19의 img/ 그림 자산)을 zip 안 상대경로로 */
const appFiles = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  if (e.name.startsWith('.') || ['BRIEF.md', 'CHANGELOG.md', 'HANDOFF.md'].includes(e.name)) return [];   // notes, never packed
  const rel = base ? base + '/' + e.name : e.name;
  return e.isDirectory() ? appFiles(path.join(dir, e.name), rel) : [rel];
});

for (const [dir, zip] of GAMES) {
  test(dir + ': 앱 파일 누락 0, 스크립트 순서와 데이터가 원본과 같다', () => {
    const files = unzip(path.join(tmp, zip));
    const app = path.join(root, 'apps', dir);
    for (const n of appFiles(app)) {
      assert.ok(n in files, n + ' 없음');
      if (!/\.(js|css|json)$/.test(n)) { assert.ok(files[n].length > 200, n + ' 빈 파일'); continue; }   /* html·webmanifest는 zip 사본에서 고치고, 그림(webp)은 들어 있는지만 본다 */
      const source = fs.readFileSync(path.join(app, n), 'utf8');
      if (/\.js$/.test(n) && /gtag|G-[A-Z0-9]{8,}/.test(source)) assert.deepEqual(codeWithoutGa(files[n]), codeWithoutGa(source), n);
      else assert.equal(files[n], source, n);
    }
    const scripts = html => [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map(m => m[1].replace('../../', ''))
      .filter(s => !/^https:|mm-cross/.test(s));
    assert.deepEqual(scripts(files['index.html']), scripts(fs.readFileSync(path.join(app, 'index.html'), 'utf8')));
  });

  test(dir + ': 밖으로 나가는 링크·광고·분석 태그가 없고 게임↔가이드는 이어진다', () => {
    const files = unzip(path.join(tmp, zip));
    for (const page of ['index.html', 'guide.html']) {
      assert.doesNotMatch(files[page], /<a\b[^>]*href="(?:https?:|\.\.?\/)/, page);
      assert.doesNotMatch(files[page], /googletagmanager|adsbygoogle|mm-cross|\.\.\//, page);
    }
    assert.match(files['index.html'], /href="guide\.html"/);
    assert.match(files['guide.html'], /href="index\.html"/);
  });
}

/* [이름, 나와야 할 문구, 바꿀 파일, 바꾸기(null이면 파일 삭제)] */
const BROKEN = [
  ['외부 CDN 스크립트', 'external reference https://cdn.example.com/a.js', 'index.html', s => s + '<script src="https://cdn.example.com/a.js"></script>'],
  ['프로토콜 없는 외부 주소', 'external reference //cdn.example.com/a.css', 'style.css', s => s + '@import "//cdn.example.com/a.css";'],
  ['절대경로', 'absolute path /assets/x.png', 'index.html', s => s + '<img src="/assets/x.png">'],
  ['zip 밖 상대경로', 'missing file ../../assets/x.js', 'index.html', s => s + '<script src="../../assets/x.js"></script>'],
  ['폴더 주소 링크', 'missing file ./', 'guide.html', s => s + '<a href="./">x</a>'],
  ['CSS 그림 없음', 'missing file bg.webp', 'style.css', s => s + '.x{background:url(bg.webp)}'],
  ['데이터 파일 빠짐', 'game.js: missing file puzzles.json', 'puzzles.json', null],
  ['엔진 빠짐', 'index.html: missing file engine.js', 'engine.js', null],
  ['스크립트의 외부 서버', 'external host api.example.com', 'game.js', s => s + ';fetch(base + "https://api.example.com/x")'],
  ['광고 태그 남음', 'tracker or ad tag adsbygoogle', 'index.html', s => s + '<ins class="adsbygoogle"></ins>'],
  ['깨진 JSON', 'broken JSON', 'puzzles.json', s => s.slice(0, -5)],
  ['실행 파일 없음', 'index.html is not at the zip root', 'index.html', null]
];
const WRITE = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\n' +
  'for n,t in json.load(sys.stdin).items(): z.writestr(n,t)\nz.close()';
for (const [name, want, file, change] of BROKEN) {
  test('고장 표본: ' + name, () => {
    const files = unzip(path.join(tmp, 'queenraged-itch.zip'));
    if (change) files[file] = change(files[file]); else delete files[file];
    const out = path.join(tmp, 'broken.zip');
    assert.equal(spawnSync('python3', ['-c', WRITE, out], { input: JSON.stringify(files) }).status, 0);
    const r = run(tool, '--verify', out);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.ok(r.stderr.includes(want), r.stderr);
  });
}

test('--verify는 멀쩡한 zip을 통과시키고, 잘못된 인자는 2로 끝난다', () => {
  const r = run(tool, '--verify', ...GAMES.map(g => path.join(tmp, g[1])));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(run(tool, '99').status, 2);
  assert.equal(run(tool, '--out', path.join(tmp, 'x.zip')).status, 2);
  assert.equal(run(tool, '--verify', path.join(tmp, 'none.zip')).status, 2);
});
