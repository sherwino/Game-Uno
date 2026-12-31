#!/usr/bin/env python3
"""Bakes full animation sheets from the single-pose 2017 sprites.

Rex, Shade and Bun were only ever drawn standing still, and the Dev only walks.
This cuts each original into parts (head, torso, glove, shoe...), re-poses them
on a small skeleton with limbs drawn in the sprite's own palette, and writes one
sheet per hero. It also redraws the smooth bee, dragon and explosion art on a
coarse pixel grid so everything matches the Metal Slug style backdrop.

    python3 tools/build_sprites.py        # needs Pillow; output is committed
"""
import json, math, os
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs')
SRC, OUT = os.path.join(ROOT, 'original', 'img'), os.path.join(ROOT, 'remastered', 'img')
CW, CH, CX, GY = 124, 112, 52, 100     # cell size, foot anchor
COLS = 12
R = Image.NEAREST


def load(name):
    im = Image.open(os.path.join(SRC, name)).convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            px[x, y] = (r, g, b, 255) if a >= 128 else (0, 0, 0, 0)
    return im


def poly(im, pts):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    o = Image.new('RGBA', im.size)
    o.paste(im, (0, 0), Image.composite(im.split()[3], Image.new('L', im.size, 0), m))
    return o


def rect(im, x1, y1, x2, y2): return poly(im, [(x1, y1), (x2, y1), (x2, y2), (x1, y2)])


def epx(im):
    """Scale2x: doubles pixel art without blurring, so rotations stay crisp."""
    w, h = im.size; s = im.load(); o = Image.new('RGBA', (w * 2, h * 2)); d = o.load()
    g = lambda x, y: s[x, y] if 0 <= x < w and 0 <= y < h else (0, 0, 0, 0)
    for y in range(h):
        for x in range(w):
            p, a, b, c, e = s[x, y], g(x, y - 1), g(x + 1, y), g(x - 1, y), g(x, y + 1)
            d[2 * x, 2 * y] = a if c == a and c != e and a != b else p
            d[2 * x + 1, 2 * y] = b if a == b and a != c and b != e else p
            d[2 * x, 2 * y + 1] = c if e == c and e != b and c != a else p
            d[2 * x + 1, 2 * y + 1] = e if b == e and b != a and e != c else p
    return o


class Part:
    def __init__(self, im, pivot, sy=1.0): self.big, self.p = epx(epx(im)), pivot

    def draw(self, dst, x, y, deg=0, flip=False, sx=1, sy=1):
        """Paste with `pivot` landing on (x, y), rotated clockwise-positive-forward."""
        a = math.radians(deg); c, s = math.cos(a), math.sin(a); d, b = dst.load(), self.big.load(); W, H = self.big.size
        px, py = self.p; rng = 70
        for Y in range(max(0, int(y) - rng), min(dst.height, int(y) + rng)):
            for X in range(max(0, int(x) - rng), min(dst.width, int(x) + rng)):
                u, v = X + .5 - x, Y + .5 - y
                p, q = (c * u + s * v) / sx, (-s * u + c * v) / sy
                if flip: p = -p
                i, j = int(math.floor((p + px + .5) * 4)), int(math.floor((q + py + .5) * 4))
                if 0 <= i < W and 0 <= j < H and b[i, j][3]: d[X, Y] = b[i, j]


def tip(x, y, deg, n): a = math.radians(deg); return x + math.sin(a) * n, y + math.cos(a) * n


def limb(dst, pts, w0, w1, pal, sleeve=None):
    """A tapered two-segment limb: outline, base, a lit edge and a shaded edge."""
    out, base, lit, dark = pal; d = dst.load()
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    for Y in range(max(0, int(min(ys)) - 8), min(dst.height, int(max(ys)) + 9)):
        for X in range(max(0, int(min(xs)) - 8), min(dst.width, int(max(xs)) + 9)):
            best = None
            for k in range(2):
                (x1, y1), (x2, y2) = pts[k], pts[k + 1]; vx, vy = x2 - x1, y2 - y1; L = vx * vx + vy * vy or 1e-6
                t = max(0, min(1, ((X + .5 - x1) * vx + (Y + .5 - y1) * vy) / L)); ox, oy = X + .5 - x1 - vx * t, Y + .5 - y1 - vy * t
                q = (k + t) / 2; r = (w0 + (w1 - w0) * q) / 2; e = math.hypot(ox, oy) - r
                if best is None or e < best[0]: best = (e, ox * .5 + oy * -.86 if abs(vx) > abs(vy) else ox, q, r)
            e, side, q, r = best
            if e <= 0:
                p = sleeve[1:] if sleeve and q < sleeve[0] else (base, lit, dark)
                d[X, Y] = p[1] if side > r * .3 else p[2] if side < -r * .45 else p[0]
            elif e <= 1: d[X, Y] = out


# ---- poses: angles in degrees, 0 = straight down, 90 = forward, 180 = up ----
def P(arm, far, leg, fleg, lean=0, head=0, **k): return dict(arm=arm, far=far, leg=leg, fleg=fleg, lean=lean, head=head, **k)


def runner(n=8):
    o = []
    for i in range(n):
        f = i / n * math.tau; s, c = math.sin(f), math.cos(f)
        leg = lambda s, c: (8 + 50 * s, 8 + 50 * s - 14 - 78 * max(0, c))
        o.append(P((-52 * s, -52 * s + 78), (52 * s, 52 * s + 78), leg(s, c), leg(-s, -c), 15, -6, up=3 * abs(c) ** 2))
    return o


STAND, BRACE, LUNGE, SQUAT = ((-13, -16), (22, 2)), ((-20, -34), (38, 0)), ((-42, -46), (56, 2)), ((84, -46), (46, -76))
HUMAN = {
    'idle': [P((-14, 34), (24, 74), *STAND, 2, 0, sink=s) for s in (0, 0, 1, 1)],
    'run': runner(),
    'jump': [P((128, 158), (-48, 8), (72, -26), (10, -58), 6, -4, air=1), P((112, 140), (-60, 0), (60, -40), (0, -66), 4, -2, air=1)],
    'fall': [P((118, 150), (-118, -146), (36, -8), (-12, -48), -4, 4, air=1), P((128, 164), (-128, -160), (42, -2), (-6, -54), -4, 4, air=1)],
    'land': [P((-40, 20), (40, 90), *SQUAT, 22, -8)],
    'crouch': [P((20, 96), (40, 112), *SQUAT, 18, -10, sink=s) for s in (0, 1)],
    'wind': [P((-74, 40), (56, 118), *BRACE, -10, 6)],
    'punch': [P((-74, 40), (56, 118), *BRACE, -10, 6), P((90, 90), (-44, 50), *LUNGE, 17, -10, reach=1.4), P((88, 90), (-44, 50), *LUNGE, 15, -8, reach=1.25), P((58, 112), (20, 90), *BRACE, 6, -4)],
    'punch2': [P((30, 118), (-60, 50), *BRACE, 2, 0), P((-40, 60), (92, 92), *LUNGE, 20, -12, freach=1.5), P((-40, 60), (90, 90), *LUNGE, 17, -10, freach=1.3), P((10, 90), (50, 110), *BRACE, 6, -4)],
    'kick': [P((-50, 30), (50, 110), (96, -20), (-6, -12), -8, 6), P((-76, -20), (34, 100), (104, 100), (-10, -14), -30, 20, lreach=1.25), P((-76, -20), (34, 100), (98, 96), (-10, -14), -26, 18, lreach=1.2), P((-20, 50), (40, 100), (62, -30), (-8, -14), -6, 4)],
    'heavy': [P((-26, 50), (50, 116), *SQUAT, 26, -12), P((110, 164), (-30, 40), (-24, -30), (44, 0), 4, 0, reach=1.2), P((172, 178), (-46, 10), (-16, -24), (30, -10), -13, 12, reach=1.4, up=5), P((168, 176), (-46, 10), (-14, -26), (34, -8), -13, 12, reach=1.3, up=3), P((120, 160), (-20, 40), *BRACE, -4, 4)],
    'air': [P((-60, 0), (60, 110), (90, 0), (30, -80), -4, 0, air=1), P((-80, -40), (40, 100), (82, 84), (48, -70), -24, 18, air=1, lreach=1.25), P((-80, -40), (40, 100), (78, 80), (48, -70), -22, 16, air=1, lreach=1.2)],
    'low': [P((-60, 40), (50, 118), *SQUAT, 8, 0), P((92, 92), (-40, 40), *SQUAT, 30, -20, reach=1.4), P((88, 100), (-30, 50), *SQUAT, 26, -16, reach=1.2)],
    'pound': [P((150, 172), (-150, -172), (4, 0), (-4, -2), 0, 0, air=1), P((158, 178), (-158, -178), (4, 0), (-4, -2), 0, 0, air=1)],
    'shoot': [P((96, 92), (-20, 66), *BRACE, 6, -2, reach=1.2), P((74, 104), (-10, 70), *BRACE, 3, 0)],
    'runshoot': [dict(p, arm=(94, 90), reach=1.15) for p in runner()],
    'airshoot': [P((94, 92), (-50, 10), (66, -30), (10, -58), 6, -4, air=1, reach=1.2)],
    'lowshoot': [P((92, 92), (10, 90), *SQUAT, 16, -8, reach=1.2)],
    'hurt': [P((96, 132), (60, 116), (30, 6), (-22, -44), -32, -14), P((84, 120), (50, 104), (26, 0), (-18, -40), -26, -10)],
    'slide': [P((-100, -70), (70, 130), (92, 90), (62, -30), -52, 34), P((-104, -76), (74, 136), (94, 91), (66, -26), -54, 34)],
    'ko': [P((130, 150), (-160, -140), (80, 40), (40, -10), -62, -20, air=1), P((150, 120), (-140, -170), (100, 60), (60, 20), -84, -20, air=1)],
    'lie': [P((-150, -170), (100, 80), (94, 90), (84, 60), -84, 0)],
    'win': [P((168, 176), (-34, 60), *STAND, -4, 6), P((164, 180), (-34, 60), *STAND, -4, 6, sink=1)],
}
ORDER = list(HUMAN)


def fit(im, air):
    """Stand the finished pose on the ground line (or hang it just above)."""
    b = im.getbbox(); o = Image.new('RGBA', (CW, CH)); o.paste(im, (0, GY - b[3] - air)); return o


def human(rig, p):
    im = Image.new('RGBA', (CW, CH * 2)); T, L = rig['torso_len'], rig['leg']; A = rig['arm']
    hx, hy = CX - 2, 90 + p.get('sink', 0); lean = p['lean']; a = math.radians(lean)
    at = lambda dx, dy: (hx + dx * math.cos(a) - dy * math.sin(a), hy + dx * math.sin(a) + dy * math.cos(a))
    def leg(off, ang, k, near):
        x, y = hx + off, hy - p.get('sink', 0); m = tip(x, y, ang[0], L * k); f = tip(*m, ang[1], L * k); pal = rig['leg_pal'] if near else rig['leg_far']
        limb(im, [(x, y), m, f], *rig['leg_w'], pal); rig['foot'].draw(im, *f, max(-70, min(80, -(ang[1] - 4) * .8 if abs(ang[1]) > 25 else 0)))
    def arm(off, ang, k, near):
        x, y = at(off, -T + rig['shoulder']); m = tip(x, y, ang[0] , A * k); h = tip(*m, ang[1], A * k)
        limb(im, [(x, y), m, h], *rig['arm_w'], rig['arm_pal'] if near else rig['arm_far'], rig.get('sleeve')); rig['hand'].draw(im, *tip(*h, ang[1], 1), 90 - ang[1] if ang[1] < 60 or ang[1] > 120 else 0)
    if rig.get('tail'): rig['tail'].draw(im, *at(*rig['tail_at']), lean * .5)
    arm(rig['far_x'], p['far'], p.get('freach', 1), False) if p.get('freach', 1) == 1 else None
    leg(2.5, p['fleg'], 1, False)
    leg(-2.5, p['leg'], p.get('lreach', 1), True)
    rig['torso'].draw(im, hx, hy, lean); raised = p['arm'][0] > 105
    if raised: arm(rig['near_x'], p['arm'], p.get('reach', 1), True)
    rig['head'].draw(im, *at(rig['neck_x'], -T + 1), lean * .45 + p['head'])
    if p.get('freach', 1) != 1: arm(rig['far_x'], p['far'], p['freach'], False)
    if not raised: arm(rig['near_x'], p['arm'], p.get('reach', 1), True)
    return fit(im, 10 if p.get('air') else p.get('up', 0) and round(p['up']))


def shade_rig():
    s = load('hero/shade1.png'); k, v = (0, 0, 0, 255), (90, 0, 192, 255)
    pants = (k, (38, 38, 42, 255), (78, 76, 92, 255), (22, 22, 24, 255))
    return dict(head=Part(rect(s, 8, 0, 33, 26), (20, 26)), torso=Part(poly(s, [(14, 27), (27, 27), (27, 41), (18, 41), (17, 34), (14, 33)]), (21, 41)), torso_len=14,
        hand=Part(rect(s, 4, 32, 11, 39), (8, 36)), foot=Part(rect(s, 20, 52, 28, 59), (23, 53)), shoulder=6, near_x=-5, far_x=4, neck_x=-1,
        arm=6.4, leg=7.4, arm_w=(5, 4), leg_w=(6, 5), arm_pal=(k, v, (132, 48, 232, 255), (62, 0, 133, 255)), arm_far=(k, (62, 0, 133, 255), v, (44, 0, 96, 255)), leg_pal=pants, leg_far=(k, (26, 26, 29, 255), (49, 49, 54, 255), (14, 14, 16, 255)))


def bun_rig():
    s = load('hero/bun1.png'); k = (62, 41, 19, 255)
    return dict(head=Part(rect(s, 2, 0, 28, 32), (18, 31)), torso=Part(poly(s, [(13, 33), (26, 33), (28, 37), (25, 41), (25, 50), (14, 50), (15, 42), (12, 38)]), (19, 50)), torso_len=18,
        hand=Part(rect(s, 4, 48, 12, 57), (8, 52)), foot=Part(rect(s, 6, 65, 17, 72), (11, 66)), tail=Part(rect(s, 16, 53, 22, 60), (19, 54)), tail_at=(-7, -3),
        shoulder=7, near_x=-6, far_x=5, neck_x=-1, arm=8.4, leg=9.4, arm_w=(5, 4), leg_w=(6, 5),
        arm_pal=(k, (209, 77, 2, 255), (235, 104, 7, 255), (164, 63, 2, 255)), arm_far=(k, (164, 63, 2, 255), (209, 77, 2, 255), (102, 46, 9, 255)),
        leg_pal=(k, (209, 77, 2, 255), (235, 104, 7, 255), (164, 63, 2, 255)), leg_far=(k, (164, 63, 2, 255), (209, 77, 2, 255), (102, 46, 9, 255)))


def dev_rig():
    s = load('character.png').crop((0, 0, 28, 60)); k = (0, 0, 0, 255); shirt, lit, dk = (74, 108, 136, 255), (98, 134, 162, 255), (46, 78, 102, 255)
    px = s.load()
    for y in range(16, 31):          # paint the arm out of the torso so it can move
        for x in range(8, 16):
            r, g, b, a = px[x, y]
            if a and (r + g + b < 60 or r > b + 20): px[x, y] = shirt if x > 9 else dk
    skin = (168, 153, 117, 255); h = Image.new('RGBA', (7, 7)); d = ImageDraw.Draw(h); d.ellipse((0, 0, 6, 6), fill=k); d.ellipse((1, 1, 5, 5), fill=skin); h.putpixel((4, 2), (196, 182, 146, 255))
    return dict(head=Part(rect(s, 7, 0, 20, 14), (13, 14)), torso=Part(poly(s, [(7, 15), (17, 15), (18, 38), (7, 38)]), (12, 38)), torso_len=23, hand=Part(h, (3, 3)), foot=Part(rect(s, 15, 53, 27, 58), (18, 54)),
        shoulder=5, near_x=-2, far_x=2, neck_x=1, arm=8.6, leg=8.6, arm_w=(5, 4), leg_w=(8, 6), arm_pal=(k, skin, (196, 182, 146, 255), (130, 116, 84, 255)), arm_far=(k, (130, 116, 84, 255), skin, (104, 92, 66, 255)), sleeve=(.42, shirt, lit, dk),
        leg_pal=(k, (8, 68, 88, 255), (22, 98, 122, 255), (4, 46, 62, 255)), leg_far=(k, (4, 50, 66, 255), (8, 68, 88, 255), (2, 34, 46, 255)))


# Rex fights with his head, so he gets his own skeleton: neck, jaw, tail and stubby legs.
def rex_poses():
    def Q(leg, fleg, lean=0, ext=0, head=0, jaw=0, tail=0, arm=0, **k): return dict(leg=leg, fleg=fleg, lean=lean, ext=ext, head=head, jaw=jaw, tail=tail, arm=arm, **k)
    st, br, lu, sq = ((-6, 6), (34, 20)), ((-26, -14), (44, 14)), ((-44, -30), (60, 14)), ((62, -48), (74, -20)); run = []
    for i in range(8):
        f = i / 8 * math.tau; s, c = math.sin(f), math.cos(f); leg = lambda s, c: (12 + 42 * s, 12 + 42 * s - 10 - 60 * max(0, c))
        run.append(Q(leg(s, c), leg(-s, -c), 7 + 2 * c, 1, -4 + 3 * s, 4, 14 * math.sin(f * 2), 24 * s, up=3 * c * c))
    return {
        'idle': [Q(*st, 0, 0, 0, 0, t, a, sink=s) for s, t, a in ((0, 0, 0), (0, 5, 4), (1, 8, 8), (1, 3, 4))], 'run': run,
        'jump': [Q((50, -30), (70, -10), -12, 1, -6, 14, -26, 60, air=1), Q((40, -40), (64, -16), -8, 1, -4, 8, -20, 50, air=1)], 'fall': [Q((14, -10), (44, 10), 8, 0, 6, 10, 26, 70, air=1), Q((18, -6), (48, 14), 8, 0, 6, 10, 32, 80, air=1)],
        'land': [Q(*sq, 14, 0, 6, 0, 16, 30)], 'crouch': [Q(*sq, 20, 2, 6, 0, 6, 20, sink=s) for s in (0, 1)], 'wind': [Q(*br, -14, -4, -10, 6, -14, 10)],
        'punch': [Q(*br, -14, -4, -10, 10, -14, 10), Q(*lu, 16, 11, 4, 40, 20, 40), Q(*lu, 18, 13, 8, 4, 22, 40), Q(*br, 6, 3, 0, 0, 8, 20)],
        'punch2': [Q(*br, -8, -3, -16, 20, -8, 60), Q(*lu, 20, 10, 16, 40, 24, 80), Q(*lu, 22, 12, 18, 0, 26, 80), Q(*br, 6, 3, 0, 0, 8, 20)],
        'kick': [Q(*br, -10, -4, 0, 4, 30, 10), Q(*br, 14, -2, 10, 18, 0, 30, spin=1, whip=30), Q(*br, 12, -2, 10, 18, 0, 30, spin=1, whip=16), Q(*br, 0, 0, 0, 4, -14, 10)],
        'heavy': [Q(*sq, 26, 3, 20, 0, 20, 20), Q(*lu, -6, 6, -20, 6, 10, 50), Q((-20, -10), (40, 10), -26, 9, -34, 10, -10, 90, up=5), Q((-20, -10), (40, 10), -24, 8, -30, 10, -10, 90, up=3), Q(*br, -6, 2, -6, 2, 0, 30)],
        'air': [Q((50, -20), (70, 0), -10, -2, -8, 20, -16, 60, air=1), Q((30, -40), (50, -20), 24, 11, 12, 42, 30, 80, air=1), Q((30, -40), (50, -20), 26, 12, 14, 4, 30, 80, air=1)],
        'low': [Q(*sq, 8, -2, 0, 14, 0, 20), Q(*sq, 30, 12, 4, 36, 14, 40), Q(*sq, 30, 12, 6, 4, 14, 40)], 'pound': [Q((8, 0), (20, 6), -6, 0, 10, 20, -40, 110, air=1), Q((8, 0), (20, 6), -4, 0, 12, 24, -46, 120, air=1)],
        'shoot': [Q(*br, 4, 6, -4, 34, 6, 30), Q(*br, -2, 1, -6, 18, 0, 20)], 'runshoot': [dict(q, ext=6, jaw=32) for q in run], 'airshoot': [Q((50, -30), (70, -10), -4, 6, -2, 34, -26, 60, air=1)], 'lowshoot': [Q(*sq, 18, 8, 2, 34, 6, 30)],
        'hurt': [Q((26, 0), (-10, -30), -28, -2, -22, 26, 30, 90), Q((22, 0), (-6, -26), -22, -1, -18, 18, 24, 80)], 'slide': [Q((86, 70), (92, 88), 34, 6, -16, 6, -16, 60), Q((88, 72), (94, 90), 35, 6, -16, 6, -10, 60)],
        'ko': [Q((60, 20), (90, 50), -70, 0, -20, 30, 40, 110, air=1), Q((80, 40), (110, 70), -96, 0, -20, 30, 60, 130, air=1)], 'lie': [Q((84, 70), (100, 90), -88, 0, 6, 10, 10, 30)],
        'win': [Q(*st, -16, 2, -26, 36, -10, 70), Q(*st, -18, 3, -30, 40, -4, 80)],
    }


def rex_rig():
    s = load('hero/rex1.png'); k, b, lit, dk = (41, 11, 0, 255), (91, 68, 38, 255), (127, 106, 59, 255), (68, 38, 29, 255); px = s.load()
    arm = rect(s, 28, 27, 36, 40)
    head = poly(s, [(24, 0), (49, 0), (60, 12), (60, 27), (45, 27), (37, 25), (31, 24), (29, 18), (29, 9)])
    jaw = poly(s, [(43, 24), (56, 24), (55, 27), (45, 27)]); hp = head.load()
    upper = head.copy(); up = upper.load()
    for y in range(25, 28):
        for x in range(44, 60):
            if up[x, y][3]: up[x, y] = k if y == 25 else (0, 0, 0, 0)
    body = poly(s, [(29, 20), (44, 22), (48, 29), (48, 38), (44, 46), (30, 50), (22, 48), (19, 44), (19, 34), (26, 25)]); bp = body.load()
    for y in range(27, 41):          # fill where the arm was
        for x in range(28, 37):
            if bp[x, y][3] and arm.getpixel((x, y))[3]: bp[x, y] = b if x < 35 else dk
    return dict(upper=Part(upper, (35, 21)), head=Part(head, (35, 21)), body=Part(body, (30, 45)), tail=Part(poly(s, [(0, 40), (20, 33), (22, 44), (18, 46), (0, 49)]), (21, 39)), arm=Part(arm, (32, 29)),
        foot=Part(poly(s, [(27, 59), (38, 59), (38, 63), (27, 63)]), (31, 60)), pal=(k, b, lit, dk))


def rex(rig, p):
    im = Image.new('RGBA', (CW, CH * 2)); hx, hy = CX - 4, 90 + p.get('sink', 0); a = math.radians(p['lean']); flip = -1 if p.get('spin') else 1
    at = lambda dx, dy: (hx + dx * math.cos(a) - dy * math.sin(a), hy + dx * math.sin(a) + dy * math.cos(a)); k, b, lit, dk = rig['pal']
    def leg(off, ang, near):
        x, y = hx + off, hy - p.get('sink', 0) - 2; m = tip(x, y, ang[0], 7); f = tip(*m, ang[1], 7)
        limb(im, [(x, y), m, f], 12 if near else 9, 5, (k, lit, (150, 128, 76, 255), b) if near else (k, b, lit, dk)); rig['foot'].draw(im, *f, -ang[1] * .6 if abs(ang[1]) > 35 else 0)
    whip = p.get('whip')
    if whip is None: rig['tail'].draw(im, *at(-8, -6), p['lean'] * .5 + p['tail'])
    leg(8, p['fleg'], False); rig['body'].draw(im, hx, hy, p['lean'])
    ang = p['lean'] * .5 + p['head']; nx, ny = at(5 + p['ext'], -24 + p['ext'] * .25)
    if p['ext'] > 3: limb(im, [at(3, -20), ((at(3, -20)[0] + nx) / 2, (at(3, -20)[1] + ny) / 2), (nx, ny)], 15, 14, (k, b, lit, dk))
    if p['jaw'] > 8:                 # open wide: gum, teeth, then a swinging lower jaw
        d = ImageDraw.Draw(im); r = lambda dx, dy, g: (nx + dx * math.cos(math.radians(g)) - dy * math.sin(math.radians(g)), ny + dx * math.sin(math.radians(g)) + dy * math.cos(math.radians(g)))
        g = ang + p['jaw'] * .8; h, e, u = r(8, 3, ang), r(21, 5, g), r(22, 3, ang)
        d.polygon([h, u, e], fill=(150, 24, 30, 255)); limb(im, [r(6, 4, ang), r(14, 5, g), e], 6, 4, (k, b, lit, dk))
        rig['upper'].draw(im, nx, ny, ang)
        for i in range(4):
            x, y = r(11 + i * 3, 5, ang); x2, y2 = r(12 + i * 2.6, 2.4, g)
            for X, Y in ((x, y), (x, y + 1), (x2, y2)): im.putpixel((int(X), int(Y)), (255, 250, 226, 255))
    else: rig['head'].draw(im, nx, ny, ang)
    leg(-2, p['leg'], True); rig['arm'].draw(im, *at(3, -16), -p['arm'] * .8 + p['lean'])
    if whip is not None: rig['tail'].draw(im, *at(6, -4), whip - 20, flip=True, sx=1.6, sy=1.25)
    return fit(im, 10 if p.get('air') else round(p.get('up', 0)))


def sheet(name, poses, fn):
    cells, index = [], {}
    for n in ORDER:
        index[n] = [len(cells) + i for i in range(len(poses[n]))]; cells += [fn(p) for p in poses[n]]
    rows = math.ceil(len(cells) / COLS); o = Image.new('RGBA', (CW * COLS, CH * rows))
    for i, c in enumerate(cells): o.paste(c, (i % COLS * CW, i // COLS * CH))
    o.quantize(64, method=Image.FASTOCTREE, dither=Image.NONE).save(os.path.join(OUT, name + '.png'), optimize=True)
    print(name, len(cells), 'frames'); return index


def pixelate(im, k, colors):
    """Average onto a coarse grid, harden the edges, limit the palette, add an ink outline."""
    w, h = max(1, round(im.width / k)), max(1, round(im.height / k)); pre = im.convert('RGBa').resize((w, h), Image.BOX).convert('RGBA')
    a = pre.split()[3].point(lambda v: 255 if v > 110 else 0); rgb = pre.convert('RGB').quantize(colors, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    o = rgb.convert('RGBA'); o.putalpha(a); q = o.load(); s = a.load()
    for y in range(h):
        for x in range(w):
            if not s[x, y]: q[x, y] = (0, 0, 0, 0)
    return o


def ink(im, col):
    o = Image.new('RGBA', (im.width + 2, im.height + 2)); o.paste(im, (1, 1)); a = o.split()[3].load(); p = o.load()
    for y in range(o.height):
        for x in range(o.width):
            if not a[x, y] and any(0 <= x + i < o.width and 0 <= y + j < o.height and a[x + i, y + j] for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): p[x, y] = col
    return o


def props():
    strip = Image.new('RGBA', (46 * 6, 36))
    for i in range(6): strip.paste(ink(pixelate(Image.open(f'{SRC}/bee{i + 1}.png').convert('RGBA'), 2, 14), (28, 18, 10, 255)), (i * 46, 0))
    strip.save(f'{OUT}/bee.png', optimize=True)
    x = Image.new('RGBA', (40 * 9, 40))
    for i in range(9):
        e = pixelate(Image.open(f'{SRC}/xplo-{i + 1}.png').convert('RGBA'), 2, 8); x.paste(e, (i * 40 + (40 - e.width) // 2, (40 - e.height) // 2))
    x.save(f'{OUT}/xplo.png', optimize=True)
    # The dragon's mouth was drawn permanently open. Splitting the jaw off lets it bite.
    d = Image.open(f'{SRC}/boss/drag.png').convert('RGBA'); J = [(45, 286), (45, 245), (90, 212), (108, 185), (124, 160), (150, 160), (166, 180), (205, 196), (180, 224), (142, 240), (142, 262), (95, 286)]
    low = poly(d, J); top = d.copy(); m = Image.new('L', d.size, 0); ImageDraw.Draw(m).polygon(J, fill=255); top.paste((0, 0, 0, 0), (0, 0), m)
    for n, im in (('dragon', top), ('jaw', low)): o = ink(pixelate(im, 3, 20), (56, 4, 8, 255)); o.paste((0, 0, 0, 0), (o.width - 2, 0, o.width, o.height)); o.save(f'{OUT}/{n}.png', optimize=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); idx = None
    for n, r in (('shade', shade_rig()), ('bun', bun_rig()), ('dev', dev_rig())): idx = sheet(n, HUMAN, lambda p: human(r, p))
    rr = rex_rig(); rp = rex_poses(); assert set(rp) == set(HUMAN); ri = sheet('rex', rp, lambda p: rex(rr, p)); props()
    with open(os.path.join(ROOT, 'remastered', 'js', 'frames.js'), 'w') as f:
        f.write('// Generated by tools/build_sprites.py\nexport const CELL = ' + json.dumps(dict(w=CW, h=CH, ax=CX, ay=GY, cols=COLS)) + ';\nexport const FRAMES = ' + json.dumps(idx) + ';\nexport const REX_FRAMES = ' + json.dumps(ri) + ';\n')
