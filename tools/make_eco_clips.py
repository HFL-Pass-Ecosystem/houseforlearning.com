#!/usr/bin/env python3
"""Makes a 7-second vertical clip (1080x1920, mp4), a small poster (jpg) and a square card (png) for every free knowledge
article in tools/eco_articles_data.py. Clips go to site/assets/clips/. Square cards go to the folder given as the first argument
(default: ./social-cards). Needs ffmpeg and Pillow. Text only, no outside images; the logo is the one already on the site."""
import os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from eco_articles_data import A

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SITE = os.path.join(ROOT, 'site')
OUT = os.path.join(SITE, 'assets', 'clips')
CARDS = sys.argv[1] if len(sys.argv) > 1 else 'social-cards'
os.makedirs(OUT, exist_ok=True); os.makedirs(CARDS, exist_ok=True)
W, H, FPS, SEC = 1080, 1920, 24, 7
INK, ACC, CREAM, GOLD = (20, 34, 46), (11, 102, 170), (250, 246, 236), (242, 169, 0)
F = lambda n, s: ImageFont.truetype(n, s)
SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
SANS = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
LOGO = Image.open(os.path.join(SITE, 'assets/brand/hfl-vertical-dark-800w.png')).convert('RGBA')
TITLES = {}
import json
for k in json.load(open(os.path.join(ROOT, 'data/ecosystem/catalog.public.json'), encoding='utf-8'))['knowledge']:
    TITLES[k['id']] = k


def wrap(d, text, font, width):
    out, line = [], ''
    for w in text.split():
        t = (line + ' ' + w).strip()
        if d.textlength(t, font=font) <= width: line = t
        else: out.append(line); line = w
    out.append(line)
    return out


def layer(lines_spec, w=W, h=H):
    """lines_spec: list of (text, font, fill, gap_after). Returns a transparent layer with centred text block, vertically centred."""
    d0 = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    rows = []
    for text, font, fill, gap in lines_spec:
        for ln in wrap(d0, text, font, w - 160):
            rows.append((ln, font, fill, font.size * 1.22))
        rows.append(('', font, fill, gap))
    total = sum(r[3] for r in rows)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    y = (h - total) / 2
    for ln, font, fill, adv in rows:
        if ln: d.text(((w - d.textlength(ln, font=font)) / 2, y), ln, font=font, fill=fill)
        y += adv
    return im


def pill(text):
    f = F(SANS, 40); d0 = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    tw = d0.textlength(text, font=f)
    im = Image.new('RGBA', (int(tw + 70), 84), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, im.width - 1, 83), radius=42, fill=GOLD)
    d.text((35, 18), text, font=f, fill=INK)
    return im


def base():
    im = Image.new('RGBA', (W, H), INK + (255,)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 14), fill=ACC)
    lg = LOGO.copy(); lg.thumbnail((220, 300)); im.alpha_composite(lg, (W // 2 - lg.width // 2, 90))
    return im


def scenes(id_):
    a = A[id_]
    s1 = layer([(a['lead'], F(SERIF, 102), CREAM + (255,), 40)])
    p = pill('FREE KNOWLEDGE'); s1.alpha_composite(p, (W // 2 - p.width // 2, 430))
    s2 = layer([('Remember', F(SANS, 52), GOLD + (255,), 36), (a['takeaway'], F(SERIF, 112), CREAM + (255,), 40)])
    s3 = layer([('Read it free', F(SERIF, 110), CREAM + (255,), 30), ('houseforlearning.com', F(SANS, 58), GOLD + (255,), 30),
                ('Sign in free for more', F(SANS, 46), (200, 214, 226, 255), 10)])
    return [s1, s2, s3]


def ease(t): t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3


def frame(bg, sc, t):
    # scene boundaries: 0-2.6, 2.6-5.2, 5.2-7
    i = 0 if t < 2.6 else 1 if t < 5.2 else 2
    t0 = (0, 2.6, 5.2)[i]; t1 = (2.6, 5.2, 7.0)[i]
    k = ease((t - t0) / 0.5); out = 1 - ease((t - (t1 - 0.3)) / 0.3) if i < 2 else 1
    im = bg.copy(); L = sc[i]
    a = L.getchannel('A').point(lambda v: int(v * k * out)); L = L.copy(); L.putalpha(a)
    im.alpha_composite(L, (0, int((1 - k) * 50)))
    d = ImageDraw.Draw(im); d.rectangle((0, H - 16, int(W * t / SEC), H), fill=GOLD)
    return im


def card(id_):
    a = A[id_]; S = 1080
    im = Image.new('RGBA', (S, S), INK + (255,)); d = ImageDraw.Draw(im); d.rectangle((0, 0, S, 14), fill=ACC)
    lg = LOGO.copy(); lg.thumbnail((150, 200)); im.alpha_composite(lg, (60, 50))
    t = layer([(a['lead'], F(SERIF, 70), CREAM + (255,), 30), (a['takeaway'], F(SANS, 44), GOLD + (255,), 0)], S, S); im.alpha_composite(t)
    d.text((60, S - 90), 'Free to read at houseforlearning.com', font=F(SANS, 38), fill=(200, 214, 226))
    return im.convert('RGB')


bg = base()
for id_ in A:
    f = id_.lower(); sc = scenes(id_)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
           '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', os.path.join(OUT, f + '.mp4')]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for n in range(FPS * SEC):
        pr.stdin.write(frame(bg, sc, n / FPS).convert('RGB').tobytes())
    pr.stdin.close(); pr.wait()
    frame(bg, sc, 1.9).convert('RGB').resize((540, 960)).save(os.path.join(OUT, f + '.jpg'), quality=80)
    card(id_).save(os.path.join(CARDS, f + '-square.png'))
    print('made', id_, flush=True)
