#!/usr/bin/env python3
"""MonoMint 동시완주 3개 데이터 묶기·검증 (1221-72). 표준 라이브러리만.
  build-queens  <노션줄.txt> <daily.json> <출력.json>
  build-mildang <노션줄.txt> <출력.json>
  build-base    <출력 boards.json>
  queens  <puzzles.json>     mildang <puzzles.json>     base <boards.json>     orbit <game.js>
exit 0 = PASS · 1 = FAIL(규칙 위반) · 2 = 입력 오류(파일·JSON·인자)"""
import sys, json, re, hashlib, datetime

EXPECT_SHA = {  # 노션 원본에서 묶은 정본의 내용 해시(앞 16자). 데이터를 바꾸면 같은 PR에서 갱신
    'queens': '4338633197cd8ff0', 'mildang': 'f1a5ab3cd136e6d2', 'base': 'e81a4c556fc9f947'}
FAILS = []
def fail(game, pid, check, msg): FAILS.append('FAIL %s %s %s: %s' % (game, pid, check, msg))
def die(msg): print('INPUT ' + msg); sys.exit(2)
def load_json(path):
    try:
        with open(path, encoding='utf-8') as f: return json.load(f)
    except FileNotFoundError: die('파일 없음: ' + path)
    except json.JSONDecodeError as e: die('JSON 오류: %s (%s)' % (path, e))
def read_lines(path):
    try: raw = open(path, encoding='utf-8').read().splitlines()
    except FileNotFoundError: die('파일 없음: ' + path)
    out = []
    for i, l in enumerate(raw, 1):
        l = l.strip().rstrip(',')
        if not l.startswith('{"id"'): continue
        try: out.append(json.loads(l))
        except json.JSONDecodeError as e: die('%s %d번째 줄 JSON 오류 (%s)' % (path, i, e))
    return out
def canon(obj): return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
def sha(obj): return hashlib.sha256(canon(obj).encode('utf-8')).hexdigest()[:16]
def write(obj, path):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n')
D0 = datetime.date(2026, 12, 22)
def dates30(): return [(D0 + datetime.timedelta(days=i)).isoformat() for i in range(30)]

# ---------- 킹받는 퀸 ----------
LET = 'ABCDEFGH'
Q_KEYS = {'id', 'v', 'size', 'regions', 'solution', 'grade', 'steps', 'hints'}
Q_SIZE_BY_DOW = {0: 5, 1: 6, 2: 7, 3: 6, 4: 7, 5: 8, 6: 8}  # 월..일, 첫날만 5
def q_solve(reg, limit=2):
    n = len(reg); sols = []; col = [False]*n; used = set(); pos = []
    def rec(r):
        if len(sols) >= limit: return
        if r == n: sols.append(pos[:]); return
        for c in range(n):
            if col[c] or reg[r][c] in used or (pos and abs(pos[-1]-c) <= 1): continue
            col[c] = True; used.add(reg[r][c]); pos.append(c); rec(r+1)
            col[c] = False; used.discard(reg[r][c]); pos.pop()
    rec(0); return sols
def q_contig(reg):
    n = len(reg)
    for L in set(''.join(reg)):
        cells = [(r, c) for r in range(n) for c in range(n) if reg[r][c] == L]
        st = [cells[0]]; vis = {cells[0]}
        while st:
            r, c = st.pop()
            for a, b in ((r+1, c), (r-1, c), (r, c+1), (r, c-1)):
                if 0 <= a < n and 0 <= b < n and (a, b) not in vis and reg[a][b] == L: vis.add((a, b)); st.append((a, b))
        if len(vis) != len(cells): return False
    return True
def q_norm(reg):
    m = {}
    for row in reg:
        for ch in row:
            if ch not in m: m[ch] = LET[len(m)]
    return [''.join(m[ch] for ch in row) for row in reg]
def q_symkey(reg):
    g = [list(r) for r in reg]; out = []
    rot = lambda m: [list(x) for x in zip(*m[::-1])]
    for _ in range(4):
        g = rot(g); out += [g, [r[::-1] for r in g]]
    return min('|'.join(q_norm([''.join(r) for r in x])) for x in out)
def q_hint_replay(p):
    n = p['size']; reg = p['regions']; queens = set(); cand = {(r, c) for r in range(n) for c in range(n)}
    sol = {(r, p['solution'][r]) for r in range(n)}
    for i, h in enumerate(p['hints']):
        if not (isinstance(h, list) and len(h) == 3 and h[0] in ('R1', 'R2', 'R3') and h[1] in ('place', 'cross')):
            return '힌트 %d 형식(["R1|R2|R3","place|cross",[[r,c],..]])' % (i+1)
        cells = [tuple(x) for x in h[2]]
        if not cells or any(not (0 <= r < n and 0 <= c < n) for r, c in cells): return '힌트 %d 칸이 판 밖' % (i+1)
        if any(x not in cand for x in cells): return '힌트 %d 이미 지워진 칸을 가리킴' % (i+1)
        if h[1] == 'place':
            if len(cells) != 1 or cells[0] not in sol: return '힌트 %d 놓기 칸이 해와 다름' % (i+1)
            r, c = cells[0]; queens.add((r, c))
            cand = {x for x in cand if not (x[0] == r or x[1] == c or reg[x[0]][x[1]] == reg[r][c] or max(abs(x[0]-r), abs(x[1]-c)) <= 1)}
        else:
            if set(cells) & sol: return '힌트 %d 지우기 칸에 해가 들어 있음' % (i+1)
            cand -= set(cells)
    if queens != sol: return '힌트를 끝까지 따라도 해가 완성되지 않음'
    return None
def check_queens(path):
    d = load_json(path); G = 'queens'
    for k, want in (('version', 'queens-pack-1.0.0'), ('v', 1)):
        if d.get(k) != want: fail(G, '-', 'S1', '%s가 %r여야 함 (지금 %r)' % (k, want, d.get(k)))
    P = d.get('puzzles'); DL = d.get('daily')
    if not isinstance(P, list) or not isinstance(DL, list): fail(G, '-', 'S1', 'puzzles·daily 배열 없음'); return d
    if len(P) != 60: fail(G, '-', 'C1', '퍼즐 60판이어야 함 (지금 %d)' % len(P))
    ids = {}; keys = {}
    for p in P:
        pid = p.get('id', '?')
        if set(p) != Q_KEYS: fail(G, pid, 'S2', '필드가 %s여야 함' % sorted(Q_KEYS)); continue
        m = re.fullmatch(r'q([5-8])-(\d{4})', pid)
        if not m or int(m.group(1)) != p['size']: fail(G, pid, 'S2', 'id 형식 q{5~8}-NNNN·size 일치'); continue
        if pid in ids: fail(G, pid, 'C2', 'id 중복')
        ids[pid] = p; n = p['size']; reg = p['regions']
        if p['v'] != 1: fail(G, pid, 'S2', 'v는 1')
        if not (isinstance(reg, list) and len(reg) == n and all(isinstance(r, str) and len(r) == n for r in reg)): fail(G, pid, 'S3', 'regions는 %d×%d 글자' % (n, n)); continue
        if set(''.join(reg)) != set(LET[:n]): fail(G, pid, 'S3', '구역 글자는 %s 정확히 %d개' % (LET[:n], n)); continue
        if not q_contig(reg): fail(G, pid, 'S3', '구역이 이어져 있지 않음')
        sol = p['solution']
        if sorted(sol) != list(range(n)) or len({reg[r][sol[r]] for r in range(n)}) != n or any(abs(sol[r]-sol[r+1]) <= 1 for r in range(n-1)):
            fail(G, pid, 'S4', '해가 줄·칸·구역·이웃 규칙을 어김'); continue
        s = q_solve(reg)
        if s != [sol]: fail(G, pid, 'U1', '해가 %d개 (1개여야 함)' % len(s))
        if p['grade'] not in ('easy', 'mid', 'hard3'): fail(G, pid, 'S5', 'grade는 easy|mid|hard3')
        if p['steps'] != len(p['hints']): fail(G, pid, 'H1', 'steps(%s)와 힌트 수(%d)가 다름' % (p['steps'], len(p['hints'])))
        e = q_hint_replay(p)
        if e: fail(G, pid, 'H2', e)
        k = q_symkey(reg)
        if k in keys: fail(G, pid, 'C3', '%s와 돌리거나 뒤집으면 같은 판' % keys[k])
        keys[k] = pid
    for n in (5, 6, 7, 8):
        c = sum(1 for p in P if p.get('size') == n)
        if c != 15: fail(G, '-', 'C1', '%d×%d는 15판이어야 함 (지금 %d)' % (n, n, c))
    days = dates30()
    if [x.get('date') for x in DL] != days: fail(G, '-', 'D1', '데일리는 2026-12-22부터 30일 연속·날짜 중복 없음')
    seen = set()
    for i, x in enumerate(DL):
        if set(x) != {'date', 'id'}: fail(G, x.get('date', i), 'D2', 'daily 줄은 {date,id}만'); continue
        if x['id'] not in ids: fail(G, x['date'], 'D2', '없는 퍼즐 %s' % x['id']); continue
        if x['id'] in seen: fail(G, x['date'], 'D3', '퍼즐 %s를 두 번 씀' % x['id'])
        seen.add(x['id'])
        dow = datetime.date.fromisoformat(x['date']).weekday()
        want = 5 if i == 0 else Q_SIZE_BY_DOW[dow]
        if ids[x['id']]['size'] != want: fail(G, x['date'], 'D4', '요일 크기 %d×%d여야 함 (지금 %d)' % (want, want, ids[x['id']]['size']))
    return d

# ---------- 밀당 ----------
DV = {'N': (-1, 0), 'S': (1, 0), 'W': (0, -1), 'E': (0, 1)}; DIRS = ['N', 'E', 'S', 'W']
M_KEYS = {'id', 'v', 'size', 'board', 'units', 'goal', 'turns', 'par', 'solution', 'hintPath', 'difficulty'}
class St:
    def __init__(s, u, hp, fail=False): s.u = u; s.hp = hp; s.fail = fail
    def copy(s): return St(dict(s.u), dict(s.hp), s.fail)
    def key(s): return (tuple(sorted(s.u.items())), tuple(sorted(s.hp.items())), s.fail)
def m_init(p): return St({x['id']: (x['r'], x['c']) for x in p['units']}, {x['id']: x.get('hp', 1) for x in p['units']})
def m_at(s, r, c):
    for k, v in s.u.items():
        if v == (r, c): return k
def m_cell(p, r, c): return p['board'][r][c]
def m_in(r, c): return 0 <= r < 5 and 0 <= c < 5
def m_ally(k): return k.startswith('a')
def m_dmg(s, k):
    if m_ally(k): s.fail = True; return
    s.hp[k] -= 1
    if s.hp[k] <= 0: del s.u[k]; del s.hp[k]
def m_fall(s, k):
    if m_ally(k): s.fail = True; del s.u[k]; return
    del s.u[k]; del s.hp[k]
def m_scan(p, s, r, c, d, maxd):
    dr, dc = DV[d]
    for i in range(1, maxd+1):
        rr, cc = r+dr*i, c+dc*i
        if not m_in(rr, cc) or m_cell(p, rr, cc) == 'X': return None
        k = m_at(s, rr, cc)
        if k: return k, i
def m_actions(p, s):
    acts = []
    for a in sorted(k for k in s.u if m_ally(k)):
        r, c = s.u[a]
        for d in DIRS:
            h = m_scan(p, s, r, c, d, 1)
            if h: acts.append((a, 'push', h[0], d))
            h = m_scan(p, s, r, c, d, 4)
            if h and h[1] >= 2: acts.append((a, 'pull', h[0], d))
            h = m_scan(p, s, r, c, d, 3)
            if h: acts.append((a, 'swap', h[0], d))
    acts.append(('-', 'wait', '-', '-')); return acts
def m_apply(p, s, act):
    s = s.copy(); a, t, k, d = act
    if t == 'wait': return s
    dr, dc = DV[d]; tr, tc = s.u[k]
    if t == 'push':
        nr, nc = tr+dr, tc+dc
        if not m_in(nr, nc) or m_cell(p, nr, nc) == 'X': m_dmg(s, k)
        else:
            o = m_at(s, nr, nc)
            if o: m_dmg(s, k); m_dmg(s, o)
            elif m_cell(p, nr, nc) == 'O': m_fall(s, k)
            else: s.u[k] = (nr, nc)
    elif t == 'pull':
        nr, nc = tr-dr, tc-dc
        if m_cell(p, nr, nc) == 'O': m_fall(s, k)
        else: s.u[k] = (nr, nc)
    else:
        ar = s.u[a]; s.u[a] = (tr, tc); s.u[k] = ar
    return s
def m_tele(p, s, e):
    ad = next(x for x in p['units'] if x['id'] == e)['atk']; r, c = s.u[e]; dr, dc = DV[ad['dir']]
    for i in range(1, (1 if ad['type'] == 'melee' else 4)+1):
        rr, cc = r+dr*i, c+dc*i
        if not m_in(rr, cc) or m_cell(p, rr, cc) == 'X': break
        k = m_at(s, rr, cc)
        if k: return k
def m_left(s): return any(not m_ally(k) for k in s.u)
def m_turn(p, s, act):
    s = m_apply(p, s, act)
    if s.fail: return s, 'lose'
    if p['goal'] == 'clear' and not m_left(s): return s, 'win'
    s = s.copy()
    for e in sorted(x['id'] for x in p['units'] if not m_ally(x['id'])):
        if e not in s.u: continue
        hit = m_tele(p, s, e)
        if hit: m_dmg(s, hit)
        if not m_left(s): break
    if s.fail: return s, 'lose'
    if p['goal'] == 'clear' and not m_left(s): return s, 'win'
    return s, None
def m_best(p, s, left):
    best = None
    for act in m_actions(p, s):
        s2, res = m_turn(p, s, act)
        if res == 'lose': continue
        if res == 'win' or (left == 1 and p['goal'] == 'survive'): m = 1
        elif left == 1: continue
        else:
            sub = m_best(p, s2, left-1)
            if sub is None: continue
            m = sub+1
        best = m if best is None else min(best, m)
    return best
def m_tuple(x):
    if x.get('a') == 'wait': return ('-', 'wait', '-', '-') if set(x) == {'u', 'a'} and x['u'] == '-' else None
    if set(x) != {'u', 'a', 't', 'd'} or x['a'] not in ('push', 'pull', 'swap') or x['d'] not in DIRS: return None
    return (x['u'], x['a'], x['t'], x['d'])
def m_replay(p, seq):
    s = m_init(p); res = None; snaps = []
    for i, x in enumerate(seq):
        a = m_tuple(x)
        if a is None: return '%d번째 수 형식' % (i+1)
        if a not in m_actions(p, s): return '%d번째 수 %s는 그 판에서 둘 수 없음' % (i+1, '/'.join(a))
        before = s.key(); snaps.append(s.copy()); s, res = m_turn(p, s, a)
        if snaps[-1].key() != before: return '%d번째 수가 되돌리기 저장본을 바꿈' % (i+1)
        if res == 'lose': return '%d번째 수에서 짐' % (i+1)
        if res == 'win': break
    if p['goal'] == 'clear' and res != 'win': return '적을 다 없애지 못함'
    if p['goal'] == 'survive' and (res is not None or len(seq) != p['turns']): return '%d턴 버티기를 채우지 못함' % p['turns']
    if len(seq) > p['turns']: return '턴 수(%d)를 넘김' % p['turns']
    return None
def m_form(p):
    b = p['board']
    if p['size'] != 5 or len(b) != 5 or any(not isinstance(r, str) or len(r) != 5 or set(r)-set('.OX') for r in b): return 'board는 5줄 × 5칸(. O X)'
    A = [u for u in p['units'] if u['id'][:1] == 'a']; E = [u for u in p['units'] if u['id'][:1] == 'e']
    if not (1 <= len(A) <= 2 and 1 <= len(E) <= 3 and len(A)+len(E) == len(p['units'])): return '아군 1~2·적 1~3'
    pos = set()
    for u in p['units']:
        if not (0 <= u['r'] < 5 and 0 <= u['c'] < 5) or b[u['r']][u['c']] != '.' or (u['r'], u['c']) in pos: return '%s 자리가 판 밖·구멍·바위·겹침' % u['id']
        pos.add((u['r'], u['c']))
        if u['id'][0] == 'a' and set(u) != {'id', 'r', 'c'}: return '%s 아군 필드는 id·r·c' % u['id']
        if u['id'][0] == 'e' and not (set(u) == {'id', 'r', 'c', 'hp', 'atk'} and u['hp'] in (1, 2) and u['atk'].get('type') in ('melee', 'line') and u['atk'].get('dir') in DIRS): return '%s 적 필드(hp 1~2·atk melee|line·dir N/E/S/W)' % u['id']
    return None
def check_mildang(path):
    d = load_json(path); G = 'mildang'
    for k, want in (('version', 'mildang-pack-1.0.0'), ('v', 1)):
        if d.get(k) != want: fail(G, '-', 'S1', '%s가 %r여야 함 (지금 %r)' % (k, want, d.get(k)))
    P = d.get('puzzles'); DL = d.get('daily')
    if not isinstance(P, list) or not isinstance(DL, list): fail(G, '-', 'S1', 'puzzles·daily 배열 없음'); return d
    if len(P) != 30: fail(G, '-', 'C1', '퍼즐 30판이어야 함 (지금 %d)' % len(P))
    ids = {}; boards = {}
    for p in P:
        pid = p.get('id', '?')
        if set(p) != M_KEYS: fail(G, pid, 'S2', '필드가 %s여야 함 (date는 daily로 옮김)' % sorted(M_KEYS)); continue
        if not re.fullmatch(r'p5-\d{4}', pid): fail(G, pid, 'S2', 'id 형식 p5-NNNN'); continue
        if pid in ids: fail(G, pid, 'C2', 'id 중복')
        ids[pid] = p
        if p['v'] != 1: fail(G, pid, 'S2', 'v는 1')
        e = m_form(p)
        if e: fail(G, pid, 'S3', e); continue
        if p['goal'] not in ('clear', 'survive') or p['difficulty'] not in ('easy', 'normal', 'hard') or p['turns'] not in (1, 2, 3):
            fail(G, pid, 'S4', 'goal clear|survive · difficulty easy|normal|hard · turns 1~3'); continue
        if {'easy': 1, 'normal': 2, 'hard': 3}[p['difficulty']] != p['turns']: fail(G, pid, 'S4', 'difficulty와 turns가 맞지 않음')
        if p['par'] != len(p['solution']) or p['par'] > p['turns']: fail(G, pid, 'S5', 'par는 기준 해 길이이고 turns 이하')
        e = m_replay(p, p['solution'])
        if e: fail(G, pid, 'R1', '기준 해: ' + e)
        e = m_replay(p, p['hintPath'])
        if e: fail(G, pid, 'R2', '힌트 경로: ' + e)
        b = m_best(p, m_init(p), p['turns'])
        if p['goal'] == 'clear' and b != p['par']: fail(G, pid, 'R3', '가장 짧은 해 %s턴 ≠ par %d' % (b, p['par']))
        s = m_init(p); w = None
        for _ in range(p['turns']):
            s, w = m_turn(p, s, ('-', 'wait', '-', '-'))
            if w: break
        if w == 'win' or (w is None and p['goal'] == 'survive'): fail(G, pid, 'R4', '기다리기만 해도 이김')
        k = canon([p['board'], sorted(map(canon, p['units'])), p['goal'], p['turns']])
        if k in boards: fail(G, pid, 'C3', '%s와 같은 판' % boards[k])
        boards[k] = pid
    days = dates30(); cyc = ['easy', 'normal', 'hard']
    if [x.get('date') for x in DL] != days: fail(G, '-', 'D1', '데일리는 2026-12-22부터 30일 연속·날짜 중복 없음')
    seen = set()
    for i, x in enumerate(DL):
        if set(x) != {'date', 'id'}: fail(G, x.get('date', i), 'D2', 'daily 줄은 {date,id}만'); continue
        if x['id'] not in ids: fail(G, x['date'], 'D2', '없는 퍼즐 %s' % x['id']); continue
        if x['id'] in seen: fail(G, x['date'], 'D3', '퍼즐 %s를 두 번 씀' % x['id'])
        seen.add(x['id'])
        if ids[x['id']]['difficulty'] != cyc[i % 3]: fail(G, x['date'], 'D4', '난이도 순환 %s여야 함' % cyc[i % 3])
    if DL and DL[0].get('id') != 'p5-0001': fail(G, DL[0].get('date'), 'D5', '첫날은 온보딩 판 p5-0001')
    return d

# ---------- 별수없다 ----------
ORBIT = [  # (이름, 확정값, 근거)
    ('MAX_LEVEL', 6), ('FEVER_MS', 7000), ('FEVER_PER_MERGE', 0.10), ('HOLD_CHARGES', 3),
    ('MAX_FULL_COLS', 2), ('RISE_BASE', 10), ('RISE_MIN', 8), ('RESCUE_MIX', 0.25),
    ('RESCUE_W', [0.66, 0.30, 0.04, 0.00]),
    ('CURVE', [[0, [.64, .32, .04, 0]], [800, [.53, .31, .12, .04]], [2000, [.45, .31, .16, .08]],
               [4000, [.37, .30, .21, .12]], [7000, [.31, .28, .24, .17]], [11000, [.26, .26, .26, .22]]]),
    ('boost', {'bomb': 1, 'swap': 2, 'revive': 1}), ('BOMB_N', 3)]
def num(s): return json.loads(re.sub(r'(?<![\d.])\.(\d)', r'0.\1', s))
def check_orbit(path):
    try: src = open(path, encoding='utf-8').read()
    except FileNotFoundError: die('파일 없음: ' + path)
    G = 'orbit'; got = {}
    for name, _ in ORBIT[:9]:
        m = re.search(r'var %s = ([^;]+);' % name, src)
        if m: got[name] = num(m.group(1).strip())
    m = re.search(r'var CURVE = \[(.*?)\];', src, re.S)
    if m: got['CURVE'] = [[int(a), num('[' + w + ']')] for a, w in re.findall(r'at:\s*(\d+),\s*w:\s*\[([^\]]*)\]', m.group(1))]
    m = re.search(r'S\.boost = \{\s*bomb:\s*(\d+),\s*swap:\s*(\d+),\s*revive:\s*(\d+)\s*\}', src)
    if m: got['boost'] = {'bomb': int(m.group(1)), 'swap': int(m.group(2)), 'revive': int(m.group(3))}
    m = re.search(r"kind === 'bomb'[\s\S]{0,200}?clearTop\(\s*\w+,\s*(\d+)\s*\)", src)
    if m: got['BOMB_N'] = int(m.group(1))
    for name, want in ORBIT:
        if name not in got: fail(G, '-', 'K0', '%s를 코드에서 찾지 못함' % name); continue
        g = got[name]
        same = (abs(g - want) < 1e-9) if isinstance(want, float) else (g == want)
        if not same: fail(G, '-', 'K1', '%s = %s (확정값 %s)' % (name, canon(g), canon(want)))
    if not re.search(r'function offerRescue\(\)[\s\S]{0,120}S\.dailyRun', src): fail(G, '-', 'K2', '오늘의 판에서 도구를 막는 줄이 없음')
    if re.search(r'S\.boost\.swap = 0;', src): fail(G, '-', 'K4', '바꾸기를 한 번 쓰면 0으로 만듦 (S.boost.swap -= 1 이어야 2회가 됨)')
    if not re.search(r'fullNow > fullBefore && offerRescue\(\)', src): fail(G, '-', 'K3', '도구는 열이 새로 가득 찼을 때만 켜져야 함')

# ---------- 밀당 기본 판(6×6·5턴·생존) — 엔진은 1221-60 sim6 규칙 그대로 ----------
B_N, B_TURNS, B_ALLY_HP = 6, 5, 2
B_KEYS = {'id', 'v', 'size', 'turns', 'goal', 'board', 'units'}
class BS:
    def __init__(s, b, u, hp, atk): s.b = b; s.u = u; s.hp = hp; s.atk = atk; s.guard = set()
    def copy(s):
        t = BS(s.b, dict(s.u), dict(s.hp), dict(s.atk)); t.guard = set(s.guard); return t
def b_in(r, c): return 0 <= r < B_N and 0 <= c < B_N
def b_at(s, r, c):
    for k, v in s.u.items():
        if v == (r, c): return k
def b_dmg(s, k):
    if m_ally(k) and k in s.guard: s.guard.discard(k); return
    s.hp[k] -= 1
    if s.hp[k] <= 0: del s.u[k]; del s.hp[k]; s.atk.pop(k, None)
def b_fall(s, k): del s.u[k]; del s.hp[k]; s.atk.pop(k, None)
def b_scan(s, r, c, d, mx):
    dr, dc = DV[d]
    for i in range(1, mx + 1):
        rr, cc = r + dr * i, c + dc * i
        if not b_in(rr, cc) or s.b[rr][cc] == 'X': return None
        k = b_at(s, rr, cc)
        if k: return k, i
def b_push(s, k, d, steps):
    dr, dc = DV[d]
    for _ in range(steps):
        if k not in s.u: return
        tr, tc = s.u[k]; nr, nc = tr + dr, tc + dc
        if not b_in(nr, nc) or s.b[nr][nc] == 'X': b_dmg(s, k); return
        o = b_at(s, nr, nc)
        if o: b_dmg(s, k); b_dmg(s, o); return
        if s.b[nr][nc] == 'O': b_fall(s, k); return
        s.u[k] = (nr, nc)
def b_actions(s):  # 핵심 행동만(밀기·당기기·바꾸기·기다리기). 스킬은 검사하지 않음
    acts = []
    for a in sorted(k for k in s.u if m_ally(k)):
        r, c = s.u[a]
        for d in DIRS:
            h = b_scan(s, r, c, d, 1)
            if h: acts.append((a, 'push', h[0], d))
            h = b_scan(s, r, c, d, 4)
            if h and h[1] >= 2: acts.append((a, 'pull', h[0], d))
            h = b_scan(s, r, c, d, 3)
            if h: acts.append((a, 'swap', h[0], d))
    acts.append(('-', 'wait', '-', '-'))
    return acts
def b_apply(s, act):
    s = s.copy(); a, t, k, d = act
    if t == 'wait': return s
    if t == 'push': b_push(s, k, d, 1); return s
    dr, dc = DV[d]; tr, tc = s.u[k]
    if t == 'pull':
        nr, nc = tr - dr, tc - dc
        if s.b[nr][nc] == 'O': b_fall(s, k)
        else: s.u[k] = (nr, nc)
    else: ar = s.u[a]; s.u[a] = (tr, tc); s.u[k] = ar
    return s
def b_tele(s, e):
    d, typ = s.atk[e]; r, c = s.u[e]; dr, dc = DV[d]
    for i in range(1, (1 if typ == 'melee' else 4) + 1):
        rr, cc = r + dr * i, c + dc * i
        if not b_in(rr, cc) or s.b[rr][cc] == 'X': break
        k = b_at(s, rr, cc)
        if k: return k
def b_near(s, e):
    r, c = s.u[e]; al = [v for k, v in s.u.items() if m_ally(k)]
    return min(al, key=lambda v: abs(v[0] - r) + abs(v[1] - c)) if al else None
def b_face(s, e):
    t = b_near(s, e)
    if not t: return
    r, c = s.u[e]; dr, dc = t[0] - r, t[1] - c
    s.atk[e] = (('S' if dr > 0 else 'N') if abs(dr) >= abs(dc) else ('E' if dc > 0 else 'W'), s.atk[e][1])
def b_enemy(s):
    s = s.copy()
    for e in sorted(k for k in list(s.u) if not m_ally(k)):
        if e in s.u:
            h = b_tele(s, e)
            if h: b_dmg(s, h)
    for e in sorted(k for k in list(s.u) if not m_ally(k)):
        if e not in s.u: continue
        if s.atk[e][1] == 'melee':
            t = b_near(s, e)
            if t:
                r, c = s.u[e]; best = None
                for d in DIRS:
                    nr, nc = r + DV[d][0], c + DV[d][1]
                    if b_in(nr, nc) and s.b[nr][nc] == '.' and not b_at(s, nr, nc):
                        dist = abs(t[0] - nr) + abs(t[1] - nc)
                        if dist >= 1 and (best is None or dist < best[0]): best = (dist, (nr, nc))
                if best and best[0] < abs(t[0] - r) + abs(t[1] - c): s.u[e] = best[1]
        b_face(s, e)
    s.guard = set(); return s
def b_alive(s): return any(m_ally(k) for k in s.u)
def b_score(s):
    if not b_alive(s): return -1e9
    ahp = sum(v for k, v in s.hp.items() if m_ally(k)); ehp = sum(v for k, v in s.hp.items() if not m_ally(k))
    th = sum(1 for e in s.u if not m_ally(e) and (lambda h: h and m_ally(h))(b_tele(s, e)))
    return ahp * 100 - ehp * 10 - th * 60
def b_greedy(s):  # 동점이면 목록 앞쪽(아군 id → 방향 N,E,S,W → push,pull,swap → wait)
    best = None
    for a in b_actions(s):
        v = b_score(b_enemy(b_apply(s, a)))
        if best is None or v > best[0]: best = (v, a)
    return best[1]
def b_play(s, bot):
    for _ in range(B_TURNS):
        s = b_enemy(b_apply(s, bot(s)))
        if not b_alive(s) or not any(not m_ally(k) for k in s.u): break
    return s
def b_state(p):
    u = {x['id']: (x['r'], x['c']) for x in p['units']}; hp = {x['id']: x['hp'] for x in p['units']}
    atk = {x['id']: (x['atk']['dir'], 'melee' if x['atk']['type'] == 'melee' else 'ranged') for x in p['units'] if not m_ally(x['id'])}
    return BS(p['board'], u, hp, atk)
def b_form(p):
    e = []
    B = p.get('board')
    if not (isinstance(B, list) and len(B) == 6 and all(isinstance(r, str) and len(r) == 6 and set(r) <= set('.OX') for r in B)):
        return ['board는 6글자 줄 6개(. O X)']
    nx = sum(r.count('X') for r in B); no = sum(r.count('O') for r in B)
    if not 2 <= nx <= 4: e.append('바위 X %d개(2~4)' % nx)
    if not 1 <= no <= 3: e.append('구멍 O %d개(1~3)' % no)
    U = p.get('units') if isinstance(p.get('units'), list) else []
    A = [x for x in U if str(x.get('id', '')).startswith('a')]; E = [x for x in U if str(x.get('id', '')).startswith('e')]
    if len(A) + len(E) != len(U): e.append('유닛 id는 a0.. 또는 e0..')
    if not 1 <= len(A) <= 2: e.append('아군 %d기(1~2)' % len(A))
    if not 4 <= len(E) <= 5: e.append('적 %d기(4~5)' % len(E))
    pos = set()
    for x in U:
        if not (isinstance(x.get('r'), int) and isinstance(x.get('c'), int) and b_in(x['r'], x['c'])): e.append('%s 칸 밖' % x.get('id')); continue
        if B[x['r']][x['c']] != '.': e.append('%s가 바위·구멍 위' % x['id'])
        if (x['r'], x['c']) in pos: e.append('%s 겹침' % x['id'])
        pos.add((x['r'], x['c']))
    for x in A:
        if set(x) != {'id', 'r', 'c', 'hp'} or x.get('hp') != B_ALLY_HP: e.append('아군 %s는 id·r·c·hp(=2)만' % x.get('id'))
    for x in E:
        a = x.get('atk')
        if set(x) != {'id', 'r', 'c', 'hp', 'atk'} or x.get('hp') not in (1, 2) or not isinstance(a, dict) or set(a) != {'type', 'dir'} or a['type'] not in ('melee', 'line') or a['dir'] not in DV:
            e.append('적 %s는 id·r·c·hp(1~2)·atk{type melee|line, dir N/E/S/W} (데일리 판과 같은 꼴)' % x.get('id'))
    if not e:
        s = b_state(p)
        for x in E:
            want = s.atk[x['id']][0]; b_face(s, x['id'])
            if s.atk[x['id']][0] != want: e.append('적 %s 첫 방향은 가장 가까운 아군 쪽(%s)' % (x['id'], s.atk[x['id']][0]))
    return e
def b_key(p): return canon([p['board'], sorted((x['id'], x['r'], x['c']) for x in p['units'])])
def check_base(path):
    d = load_json(path); G = 'base'
    if not isinstance(d, dict) or d.get('version') != 'pushover-base-1.0.0' or d.get('v') != 1 or not isinstance(d.get('boards'), list):
        fail(G, '-', 'S1', 'version=pushover-base-1.0.0, v=1, boards=[] 여야 함'); return d
    ids, keys = set(), set()
    for p in d['boards']:
        pid = p.get('id', '?') if isinstance(p, dict) else '?'
        if not isinstance(p, dict) or set(p) != B_KEYS or not re.fullmatch(r'b6-\d{4}', str(pid)):
            fail(G, pid, 'S2', '키는 %s, id는 b6-0000 꼴' % ','.join(sorted(B_KEYS))); continue
        if p['v'] != 1 or p['size'] != 6 or p['turns'] != 5 or p['goal'] != 'survive': fail(G, pid, 'S4', 'v=1·size=6·turns=5·goal=survive'); continue
        er = b_form(p)
        for x in er: fail(G, pid, 'S3', x)
        if er: continue
        if pid in ids: fail(G, pid, 'C2', 'id 중복')
        ids.add(pid)
        k = b_key(p)
        if k in keys: fail(G, pid, 'C3', '같은 판이 이미 있음')
        keys.add(k)
        if not b_alive(b_play(b_state(p), b_greedy)): fail(G, pid, 'R1', '핵심 행동만 쓰는 기준 봇이 5턴을 못 버팀(너무 어려움)')
        s = b_play(b_state(p), lambda s: ('-', 'wait', '-', '-'))
        if b_alive(s) and sum(v for kk, v in s.hp.items() if m_ally(kk)) == B_ALLY_HP * sum(1 for x in p['units'] if m_ally(x['id'])):
            fail(G, pid, 'R4', '5턴 내내 기다리기만 해도 피해 0(너무 쉬움)')
    n1 = sum(1 for p in d['boards'] if isinstance(p, dict) and sum(1 for x in p.get('units', []) if str(x.get('id', '')).startswith('a')) == 1)
    if len(d['boards']) != 60 or n1 != 30: fail(G, '-', 'C1', '판 60개(아군 1기 30·2기 30)여야 함: %d개·1기 %d' % (len(d['boards']), n1))
    return d
def build_base(out):  # 시드 'b6:<아군수>:<번호>'로 뽑아 R1·R4·C3를 통과한 판만 아군 수별 30개
    import random
    boards = []; keys = set()
    for al in (1, 2):
        i = 0; got = 0
        while got < 30:
            i += 1; rng = random.Random('b6:%d:%d' % (al, i))
            b = [['.'] * 6 for _ in range(6)]
            for _ in range(rng.randint(2, 4)): b[rng.randrange(6)][rng.randrange(6)] = 'X'
            for _ in range(rng.randint(1, 3)): b[rng.randrange(6)][rng.randrange(6)] = 'O'
            free = [(r, c) for r in range(6) for c in range(6) if b[r][c] == '.']; rng.shuffle(free)
            U = [{'id': 'a%d' % j, 'r': 0, 'c': 0, 'hp': B_ALLY_HP} for j in range(al)]
            U += [{'id': 'e%d' % j, 'r': 0, 'c': 0, 'hp': rng.choice([1, 1, 2]), 'atk': {'type': rng.choice(['melee', 'melee', 'line']), 'dir': 'N'}} for j in range(rng.randint(4, 5))]
            for x in U: x['r'], x['c'] = free.pop()
            p = {'id': 'b6-%04d' % (len(boards) + 1), 'v': 1, 'size': 6, 'turns': 5, 'goal': 'survive', 'board': [''.join(r) for r in b], 'units': U}
            s = b_state(p)
            for x in U:
                if x['id'].startswith('e'): b_face(s, x['id']); x['atk']['dir'] = s.atk[x['id']][0]
            if b_form(p) or b_key(p) in keys: continue
            if not b_alive(b_play(b_state(p), b_greedy)): continue
            s = b_play(b_state(p), lambda s: ('-', 'wait', '-', '-'))
            if b_alive(s) and sum(v for k, v in s.hp.items() if m_ally(k)) == B_ALLY_HP * al: continue
            keys.add(b_key(p)); boards.append(p); got += 1
    write({'version': 'pushover-base-1.0.0', 'v': 1, 'boards': boards}, out); print('BUILT %s %d판 sha=%s' % (out, len(boards), sha(load_json(out))))

# ---------- 묶기 ----------
def build_queens(lines, daily, out):
    P = sorted(read_lines(lines), key=lambda p: (p['size'], p['id'])); DL = load_json(daily)
    write({'version': 'queens-pack-1.0.0', 'v': 1, 'puzzles': P, 'daily': DL}, out); print('BUILT %s %d판 sha=%s' % (out, len(P), sha(load_json(out))))
def build_mildang(lines, out):
    P = sorted(read_lines(lines), key=lambda p: p['id'])
    DL = sorted(({'date': p.pop('date', None), 'id': p['id']} for p in P), key=lambda x: str(x['date']))
    write({'version': 'mildang-pack-1.0.0', 'v': 1, 'puzzles': P, 'daily': DL}, out); print('BUILT %s %d판 sha=%s' % (out, len(P), sha(load_json(out))))

def main(a):
    cmds = {'queens': 1, 'mildang': 1, 'base': 1, 'orbit': 1, 'build-queens': 3, 'build-mildang': 2, 'build-base': 1}
    if not a or a[0] not in cmds or len(a)-1 != cmds[a[0]]: die('사용법: ' + __doc__.split('\n')[1].strip() + ' …')
    c = a[0]
    if c == 'build-queens': build_queens(*a[1:]); return 0
    if c == 'build-mildang': build_mildang(*a[1:]); return 0
    if c == 'build-base': build_base(a[1]); return 0
    d = {'queens': check_queens, 'mildang': check_mildang, 'base': check_base, 'orbit': check_orbit}[c](a[1])
    if c in EXPECT_SHA and d is not None and EXPECT_SHA[c] and sha(d) != EXPECT_SHA[c]:
        fail(c, '-', 'X1', '내용 해시 %s ≠ 정본 %s (노션 원본과 다름)' % (sha(d), EXPECT_SHA[c]))
    for f in FAILS: print(f)
    if FAILS: print('RESULT FAIL %s %d건' % (c, len(FAILS))); return 1
    print('RESULT PASS %s%s' % (c, (' sha=' + sha(d)) if c in EXPECT_SHA else '')); return 0
if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
