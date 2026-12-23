/* 21 고양이 상자 11~20단계: 해답 검증.
   node tools/catbox_verify.js          engine.js의 ok 목록 전부를 다시 풀어 본다 (실패하면 exit 1)
   node tools/catbox_verify.js --write  통과한 연습 번호를 골라 ok 목록을 새로 쓴다 */
'use strict';
var fs = require('fs'), path = require('path');
var file = path.join(__dirname, '../apps/21-cat-box/engine.js');
var E = require(file);
var write = process.argv.indexOf('--write') >= 0, COUNT = 20, bad = 0;

/* 해답이 상자를 빈칸·겹침 없이 채우고, 각 자리가 바구니 모양(돌리기 허용 시 회전 포함)과 같아야 통과 */
function verify(st, n) {
  var P = E.make(st.id, E.practice(st.id, n).seed);
  var sol = E.solve(st.id, P, P.map(function () { return null; }));
  if (!sol) { return false; }
  var same = sol.every(function (c, i) {
    var want = String(E.norm(c)), s = P[i].shape;
    for (var k = 0; k < (st.rotate ? 4 : 1); k++) { if (String(s) === want) { return true; } s = E.rot(s); }
    return false;
  });
  var g = E.occupancy(st.W, st.H, sol), cells = sol.reduce(function (a, c) { return a + c.length; }, 0);
  return same && g.indexOf(-1) < 0 && cells === st.W * st.H;
}

var src = fs.readFileSync(file, 'utf8');
E.STAGES.filter(function (st) { return st.ok; }).forEach(function (st) {
  var pass = [], n, fail = 0;
  if (write) {
    st.ok = [];
    for (n = 0; pass.length < COUNT && n < 500; n++) { if (verify(st, n)) { pass.push(n); } else { fail++; } }
    src = src.replace(new RegExp('(\\{ id: ' + st.id + ',[^\\n]*ok: )\\[[^\\]]*\\]'), '$1[' + pass.join(', ') + ']');
  } else {
    /* ok 목록의 번호로 실제 출제되는 판(practice(id, i))을 푼다 */
    for (n = 0; n < st.ok.length; n++) { if (verify(st, n)) { pass.push(n); } else { fail++; } }
  }
  if (pass.length < COUNT || (!write && fail)) { bad++; }
  console.log('stage ' + st.id + ' ' + st.W + 'x' + st.H + ' pass ' + pass.length + ' skipped/fail ' + fail);
});
if (write) { fs.writeFileSync(file, src); }
process.exit(bad ? 1 : 0);
