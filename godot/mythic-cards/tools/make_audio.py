"""소리는 모두 이 스크립트가 계산해서 만든다(외부 음원 없음). python3 tools/make_audio.py"""
import numpy as np, wave, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'audio'); SR = 32000
rng = np.random.default_rng(16)
def t(d): return np.arange(int(SR * d)) / SR
def env(x, a=.005, k=5.0):
    n = len(x); e = np.exp(-k * np.arange(n) / n); m = max(1, int(a * SR)); e[:m] *= np.linspace(0, 1, m); e[-200:] *= np.linspace(1, 0, 200); return x * e
def sine(f, d, vib=0): x = t(d); return np.sin(2 * np.pi * f * x + vib * np.sin(2 * np.pi * 5 * x))
def bell(f, d, k=5): return env(sine(f, d) + .5 * sine(f * 2.01, d) * np.exp(-6 * t(d)) + .25 * sine(f * 3.9, d) * np.exp(-12 * t(d)), .003, k)
def noise(d, lo, hi):
    n = int(SR * d); s = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    s *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) * 1 / (1 + (f / hi) ** 4); x = np.fft.irfft(s, n); return x / np.abs(x).max()
def sweep(f0, f1, d): x = t(d); f = f0 * (f1 / f0) ** (x / d); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def mix(*p):
    n = max(int(o * SR) + len(x) for o, x, g in p); y = np.zeros(n)
    for o, x, g in p: i = int(o * SR); y[i:i + len(x)] += x * g
    return y
def verb(x, d=1.2, g=.25):
    ir = env(noise(d, 300, 5000), .001, 6); n = len(x) + len(ir); y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n); y /= max(np.abs(y).max(), 1e-9); o = np.zeros(n); o[:len(x)] = x; return o + y * g * np.abs(x).max()
def save(name, x, peak=.8):
    x = x / np.abs(x).max() * peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
save('hover', env(sine(1500, .04), .002, 6), .18)
save('click', mix((0, env(sine(620, .07), .002, 7), 1), (0, env(noise(.03, 1500, 6000), .001, 8), .4)), .4)
save('back', mix((0, env(sine(420, .09), .002, 7), 1), (0, env(noise(.03, 800, 3000), .001, 8), .4)), .4)
save('flip', env(noise(.16, 900, 7000), .03, 4), .45)
save('deal', env(noise(.11, 700, 4000), .01, 5), .4)
save('tear', mix((0, env(noise(.55, 1500, 9000) * (1 + .8 * np.sign(np.sin(2 * np.pi * 38 * t(.55)))), .05, 2), 1), (.42, env(sine(80, .3), .002, 6), 1)), .7)
save('charge', env(sweep(120, 700, 1.1) * .5 + noise(1.1, 300, 3000) * np.linspace(0, 1, int(1.1 * SR)) * .5, .4, 0.2), .45)
save('coin', mix((0, bell(1568, .3, 7), 1), (.06, bell(2093, .4, 7), 1)), .4)
for i, ch in enumerate([[72], [72, 76], [72, 76, 79], [67, 72, 76, 79], [67, 72, 76, 79, 84], [60, 67, 72, 76, 79, 84, 88]]):
    save('rar%d' % i, verb(mix(*[(j * .055, bell(hz(m), .5 + i * .28, 4), 1) for j, m in enumerate(ch)]), .6 + i * .3, .2 + i * .06), .3 + i * .09)
save('hit', mix((0, env(sweep(190, 55, .22), .001, 5), 1), (0, env(noise(.13, 500, 5000), .001, 7), .8)), .75)
save('crit', mix((0, env(sweep(240, 40, .4), .001, 5), 1), (0, env(noise(.3, 300, 7000), .001, 7), .9), (.03, bell(520, .4, 7), .25)), .9)
save('skill', verb(mix((0, env(sweep(300, 1200, .35), .05, 2), .5), (0, env(noise(.4, 1000, 8000), .15, 2), .4), (.28, bell(988, .5), .5)), .8, .3), .5)
save('heal', verb(mix(*[(i * .07, bell(hz(m), .5), 1) for i, m in enumerate([76, 79, 83, 88])]), .8, .3), .4)
save('buff', mix((0, env(sweep(220, 660, .3), .03, 3), 1), (.12, bell(880, .3), .5)), .4)
save('ko', mix((0, env(sweep(300, 35, .6), .001, 4), 1), (0, env(noise(.6, 100, 2500), .001, 5), .8)), .85)
save('chip', bell(1318, .12, 6), .35); save('mult', mix((0, bell(740, .2, 6), 1), (0, env(sine(185, .16), .002, 6), .8)), .45)
save('win', verb(mix(*[(o, bell(hz(m), 1.1, 4), g) for o, m, g in [(0, 67, 1), (.12, 72, 1), (.24, 76, 1), (.4, 79, 1), (.4, 84, .9), (.4, 60, 1), (.75, 88, .8)]]), 1.6, .35), .7)
save('lose', verb(mix(*[(o, bell(hz(m), 1.2, 3), 1) for o, m in [(0, 67), (.25, 63), (.5, 60), (.85, 55)]]), 1.6, .35), .5)
save('step', mix((0, env(sine(330, .12), .002, 6), 1), (.08, env(sine(440, .16), .002, 6), 1)), .4)

def loop(name, bars, bpm, chords, scale, bass, drums, peak, dens, seed):
    r = np.random.default_rng(seed); beat = 60 / bpm; L = int(bars * 4 * beat * SR); y = np.zeros(L)
    def put(at, x, g):
        i = int(at * SR) % L; idx = (np.arange(len(x)) + i) % L; np.add.at(y, idx, x * g)   # tail wraps, so the loop is seamless
    for b in range(bars):
        ch = chords[b % len(chords)]; d = 4 * beat + 1.5; x = t(d); fade = np.minimum(1, x / 1.2) * np.minimum(1, (d - x) / 1.5)
        for m in ch:
            for det in (-.06, .05): put(b * 4 * beat, (np.sin(2 * np.pi * hz(m + det) * x) + .3 * np.sin(4 * np.pi * hz(m + det) * x + np.sin(.7 * x))) * fade, .05)
        for q in bass: put((b * 4 + q) * beat, env(sine(hz(ch[0] - 12), .9) + .3 * sine(hz(ch[0]), .9), .01, 3), .2)
        for s in range(8):
            if r.random() < dens: put((b * 4 + s * .5) * beat, verb(bell(hz(r.choice(scale) + (12 if r.random() < .3 else 0)), 1.4, 5), 1.4, .5), .085 * (1.2 if s % 4 == 0 else .8))
        if drums:
            for q in (0, 1.5, 2, 3.5): put((b * 4 + q) * beat, env(sweep(120, 45, .28), .001, 5), .3)
            for q in (1, 3): put((b * 4 + q) * beat, env(noise(.18, 400, 3500), .001, 7), .1)
            for s in range(8): put((b * 4 + s * .5) * beat, env(noise(.05, 5000, 11000), .001, 7), .035)
    save(name, y, peak)
A = [57, 60, 64, 67, 69, 72, 74, 76]
loop('music_hub', 8, 66, [[45, 52, 57, 60, 64], [41, 48, 53, 57, 64], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]], [69, 72, 74, 76, 79], [0], False, .5, .42, 3)
loop('music_duel', 16, 104, [[45, 52, 57, 60], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [45, 52, 57, 60], [48, 55, 60, 64], [41, 48, 53, 57], [40, 47, 52, 56]], [69, 71, 72, 76, 77, 81], [0, 1.5, 2, 3], True, .5, .35, 9)
