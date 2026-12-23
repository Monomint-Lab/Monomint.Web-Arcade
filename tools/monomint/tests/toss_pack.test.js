'use strict';
/* 토스 zip 골격 검증 — node --test tools/monomint/tests/toss_pack.test.js
   실제 빌드 결과(01)와, 일부러 망가뜨린 묶음을 검사기가 잡는지 본다. 묶기 검사는 itch_pack.py 그대로. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '../../..');
const tool = path.join(root, 'tools/toss_pack.py');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-toss-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const run = (...args) => spawnSync('python3', args, { encoding: 'utf8' });
const READ = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\n' +
  'print(json.dumps({n:z.read(n).decode("utf-8","replace") for n in z.namelist()}))';
function unzip(file) {
  const r = spawnSync('python3', ['-c', READ, file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

const out = path.join(tmp, 'orbit-merge-toss.zip');
const built = run(tool, '01', '--out', out);

test('01 빌드: 종료 0, zip 생성, 루트에 index.html', () => {
  assert.equal(built.status, 0, built.stderr);
  const files = unzip(out);
  assert.ok('index.html' in files, 'index.html at zip root');
  assert.ok('assets/brand.css' in files, 'shared asset copied');
});

test('01 zip: 광고·분석 태그와 사이트 복귀 링크가 없다', () => {
  const files = unzip(out);
  const bad = /googletagmanager|googlesyndication|google-adsense-account|gtag\s*\(|\.\.\/\.\.\/assets\//;
  for (const [name, text] of Object.entries(files)) {
    if (/\.(html|webmanifest)$/.test(name)) assert.doesNotMatch(text, bad, name);
  }
});

test('토스 목록에 없는 게임은 거절 (종료 2)', () => {
  const r = run(tool, '02', '--out-dir', tmp);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not in the Toss list/);
});

test('19·20 빌드: 종료 0, 루트 index.html, 광고·분석·허브 링크 없음', () => {
  const r = run(tool, '19', '20', '--out-dir', tmp);
  assert.equal(r.status, 0, r.stderr);
  const bad = /googletagmanager|googlesyndication|google-adsense-account|gtag\s*\(|\.\.\/\.\.\/assets\/|\.\.\/\.\.\/(?:["'#?])/;
  for (const zip of ['queenraged-toss.zip', 'pushover-toss.zip']) {
    const files = unzip(path.join(tmp, zip));
    assert.ok('index.html' in files, zip + ': index.html at root');
    for (const [name, text] of Object.entries(files)) {
      if (/\.(html|webmanifest)$/.test(name)) assert.doesNotMatch(text, bad, zip + ' ' + name);
    }
  }
});

test('01·19·20 zip JS: GA ID·gtag 0건, 문법 정상', () => {
  const r = run(tool, '--out-dir', tmp);
  assert.equal(r.status, 0, r.stderr);
  for (const zip of ['orbit-merge-toss.zip', 'queenraged-toss.zip', 'pushover-toss.zip']) {
    const scripts = Object.entries(unzip(path.join(tmp, zip))).filter(([name]) => name.endsWith('.js'));
    assert.ok(scripts.some(([name]) => name === 'game.js'), zip + ': game.js packed');
    for (const [name, text] of scripts) {
      assert.doesNotMatch(text, /G-[A-Z0-9]{8,}|gtag/, zip + ' ' + name);
      const file = path.join(tmp, 'check.js');
      fs.writeFileSync(file, text);
      const c = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(c.status, 0, zip + ' ' + name + '\n' + c.stderr);
    }
  }
});

test('--verify: JS에 gtag 호출이나 GA ID가 남은 zip은 1', () => {
  const files = unzip(out);
  const py = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\n' +
    'for n,t in json.load(sys.stdin).items(): z.writestr(n,t)\nz.close()';
  for (const left of [';window.gtag("event", "x");', '// G-TEST123456']) {
    const zip = path.join(tmp, 'left.zip');
    const input = JSON.stringify({ ...files, 'game.js': files['game.js'] + '\n' + left });
    assert.equal(spawnSync('python3', ['-c', py, zip], { input, encoding: 'utf8' }).status, 0);
    const r = run(tool, '--verify', zip);
    assert.equal(r.status, 1, left);
    assert.match(r.stderr, /game\.js: analytics left in the copy/);
  }
});

test('--verify: 정상 zip은 0, 깨진 zip 경로는 2', () => {
  assert.equal(run(tool, '--verify', out).status, 0);
  const bogus = path.join(tmp, 'bogus.zip');
  fs.writeFileSync(bogus, 'not a zip');
  assert.equal(run(tool, '--verify', bogus).status, 2);
});

test('--verify: 광고 태그를 심은 zip은 1', () => {
  const files = unzip(out);
  const hacked = path.join(tmp, 'hacked.zip');
  const py = 'import json,sys,zipfile\nd=json.load(sys.stdin)\n' +
    'z=zipfile.ZipFile(sys.argv[1],"w")\n' +
    'for n,t in d.items(): z.writestr(n,t)\n' +
    'z.writestr("index.html", d["index.html"]+"<script>gtag(\'config\',\'G-X\')</script>")\nz.close()';
  const w = spawnSync('python3', ['-c', py, hacked], { input: JSON.stringify(files), encoding: 'utf8' });
  assert.equal(w.status, 0, w.stderr);
  assert.equal(run(tool, '--verify', hacked).status, 1);
});

test('1223-13: 토스 zip에 웹 주소·광고 안내·시험 광고가 없고 약관·방침이 들어 있다', () => {
  assert.equal(run(tool, '--out-dir', tmp).status, 0);
  for (const zip of ['orbit-merge-toss.zip', 'queenraged-toss.zip', 'pushover-toss.zip']) {
    const files = unzip(path.join(tmp, zip));
    assert.ok('terms.html' in files && 'privacy.html' in files, zip + ': legal pages');
    assert.match(files['guide.html'], /href="privacy\.html"/);
    for (const [name, text] of Object.entries(files)) {
      assert.doesNotMatch(text, /monomint-lab\.github\.io|adtest|사이트 공통 광고/, zip + ' ' + name);
    }
  }
});

test('1223-13: --verify는 웹 주소가 남은 토스 zip을 1로 거절', () => {
  const files = unzip(out);
  const zip = path.join(tmp, 'url.zip');
  const py = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\n' +
    'for n,t in json.load(sys.stdin).items(): z.writestr(n,t)\nz.close()';
  const input = JSON.stringify({ ...files, 'game.js': files['game.js'] + '\n// https://monomint-lab.github.io/x' });
  assert.equal(spawnSync('python3', ['-c', py, zip], { input, encoding: 'utf8' }).status, 0);
  assert.equal(run(tool, '--verify', zip).status, 1);
});
