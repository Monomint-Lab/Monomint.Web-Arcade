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
// 약관·방침의 [빈칸은 대표 결정 전까지 빌드를 막는다(1223 검사). 골격 테스트는 빈칸만 채운 사본으로 빌드한다.
// 실제 파일은 건드리지 않는다. 빈칸 검사 자체는 아래 '빈칸' 테스트가 실제 도구로 본다.
const LEGAL_LIVE = path.join(root, 'tools/toss-legal');
const LEGAL_FILLED = path.join(tmp, 'legal-filled');
fs.mkdirSync(LEGAL_FILLED);
for (const f of ['terms.html', 'privacy.html']) {
  const text = fs.readFileSync(path.join(LEGAL_LIVE, f), 'utf8');
  fs.writeFileSync(path.join(LEGAL_FILLED, f), text.replace(/\[빈칸[^\]]*\]/g, '테스트값'));
}
const WRAP = path.join(tmp, 'wrap.py');
fs.writeFileSync(WRAP, 'import sys\nsys.path.insert(0, ' + JSON.stringify(path.join(root, 'tools')) + ')\n' +
  'import toss_pack\ntoss_pack.LEGAL_DIR = ' + JSON.stringify(LEGAL_FILLED) + '\nsys.exit(toss_pack.main(sys.argv[1:]))\n');
const build = (...args) => run(WRAP, ...args);
const READ = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\n' +
  'print(json.dumps({n:z.read(n).decode("utf-8","replace") for n in z.namelist()}))';
function unzip(file) {
  const r = spawnSync('python3', ['-c', READ, file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

const out = path.join(tmp, 'orbit-merge-toss.zip');
const built = build('01', '--out', out);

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
  const r = build('19', '20', '--out-dir', tmp);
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
  const r = build('--out-dir', tmp);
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
  assert.equal(build('--out-dir', tmp).status, 0);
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

test('1223-14: 약관·방침에 [빈칸이 남으면 실제 도구는 3게임 모두 종료 1, zip을 쓰지 않는다', () => {
  // 운영 주체·문의처·시행일을 채운 뒤에도 검사가 살아 있는지 보려고, 빈칸 문구를 되돌린 사본으로 실제 도구를 돌린다.
  const BLANK_LINE = '운영 주체: [빈칸 — 대표 결정]<br>문의처: [빈칸 — 대표 결정]<br>시행일: [빈칸 — 출시일]</p>';
  const blankDir = path.join(tmp, 'legal-blank');
  fs.mkdirSync(blankDir);
  for (const f of ['terms.html', 'privacy.html']) {
    const text = fs.readFileSync(path.join(LEGAL_LIVE, f), 'utf8');
    fs.writeFileSync(path.join(blankDir, f), text.replace(/운영 주체: [^<]*<br>문의처: [^<]*<br>시행일: [^<]*<\/p>/, BLANK_LINE));
  }
  const blankWrap = path.join(tmp, 'wrap-blank.py');
  fs.writeFileSync(blankWrap, 'import sys\nsys.path.insert(0, ' + JSON.stringify(path.join(root, 'tools')) + ')\n' +
    'import toss_pack\ntoss_pack.LEGAL_DIR = ' + JSON.stringify(blankDir) + '\nsys.exit(toss_pack.main(sys.argv[1:]))\n');
  const dir = path.join(tmp, 'blank-real');
  const r = run(blankWrap, '01', '19', '20', '--out-dir', dir);
  assert.equal(r.status, 1, r.stderr);
  const lines = r.stderr.split('\n').filter((l) => /blank\(s\) \[빈칸/.test(l));
  assert.equal(lines.length, 6, r.stderr);  // 3게임 × (terms.html + privacy.html)
  for (const game of ['01', '19', '20']) assert.match(r.stderr, new RegExp('^FAIL ' + game + ' ', 'm'));
  assert.equal(fs.existsSync(dir), false, 'no zip folder is written when a check fails');
});

test('1223-14: --verify는 약관에 [빈칸이 남은 zip을 1로 거절', () => {
  const files = unzip(out);
  const zip = path.join(tmp, 'blank.zip');
  const py = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\n' +
    'for n,t in json.load(sys.stdin).items(): z.writestr(n,t)\nz.close()';
  const input = JSON.stringify({ ...files, 'terms.html': files['terms.html'] + '<p>[빈칸 — 대표 결정]</p>' });
  assert.equal(spawnSync('python3', ['-c', py, zip], { input, encoding: 'utf8' }).status, 0);
  const r = run(tool, '--verify', zip);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /terms\.html: 1 blank\(s\)/);
});

test('1223-21: 별수없다 토스 zip의 게임 글과 가이드에 광고 말이 없고, 가이드는 「광고가 없어요」', () => {
  const files = unzip(out);
  for (const name of ['index.html', 'i18n.js', 'guide.html']) {
    assert.doesNotMatch(files[name], /광고 보고|광고를 보고|Watch an ad|광고 시청/, name);
  }
  assert.match(files['guide.html'], /이 버전에는 광고가 없어요/);
});

test('1223-21: --verify는 광고 말이 남은 별수없다 토스 zip을 1로 거절', () => {
  const files = unzip(out);
  const dir = fs.mkdtempSync(path.join(tmp, 'ad-'));
  const zip = path.join(dir, 'orbit-merge-toss.zip');
  const py = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"w")\n' +
    'for n,t in json.load(sys.stdin).items(): z.writestr(n,t)\nz.close()';
  const input = JSON.stringify({ ...files, 'i18n.js': files['i18n.js'] + "\n// '광고 보고 폭탄'" });
  assert.equal(spawnSync('python3', ['-c', py, zip], { input, encoding: 'utf8' }).status, 0);
  assert.equal(run(tool, '--verify', zip).status, 1);
});
