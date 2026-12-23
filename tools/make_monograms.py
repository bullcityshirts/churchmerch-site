"""Turns fonts into the letter shapes used by the mockneck monogram preview -> site/monograms.js
Each letter is [path, x0, y0, x1, y1] with y pointing down. Circle letters are pre-bent (left/center/right)."""
import json, math, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
R = pathlib.Path(__file__).resolve().parent
AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

def contours(font, ch, n=8, line=1):
    gs = font.getGlyphSet(); pen = DecomposingRecordingPen(gs); gs[font.getBestCmap()[ord(ch)]].draw(pen)
    out, cur, p = [], [], (0, 0)
    def seg(f, k):
        for i in range(1, k + 1): cur.append(f(i / k))
    for op, a in pen.value:
        if op == "moveTo": cur = [a[0]]; p = a[0]
        elif op == "lineTo":
            q = a[0]; s = p; seg(lambda t: (s[0]+(q[0]-s[0])*t, s[1]+(q[1]-s[1])*t), line); p = q
        elif op == "qCurveTo":
            pts = list(a)
            for i in range(len(pts) - 1):
                c = pts[i]; e = pts[-1] if i == len(pts) - 2 else ((c[0]+pts[i+1][0])/2, (c[1]+pts[i+1][1])/2); s = p
                seg(lambda t: tuple((1-t)**2*s[k]+2*t*(1-t)*c[k]+t*t*e[k] for k in (0, 1)), n); p = e
        elif op == "curveTo":
            c, d, e = a; s = p
            seg(lambda t: tuple((1-t)**3*s[k]+3*t*(1-t)**2*c[k]+3*t*t*(1-t)*d[k]+t**3*e[k] for k in (0, 1)), n); p = e
        elif op in ("closePath", "endPath"):
            q = cur[0]; s = p
            if s != q: seg(lambda t: (s[0]+(q[0]-s[0])*t, s[1]+(q[1]-s[1])*t), line)
            out.append(cur); cur = []
    return out

def pack(cs):
    xs = [x for c in cs for x, _ in c]; ys = [y for c in cs for _, y in c]
    d = "".join("M" + "L".join(f"{round(x)} {round(y)}" for x, y in c) + "Z" for c in cs)
    return [d, round(min(xs)), round(min(ys)), round(max(xs)), round(max(ys))]

data = {}
for key, f in [("script", "great-vibes-latin-400-normal"), ("varsity", "graduate-latin-400-normal"), ("classic", "playfair-display-latin-700-normal")]:
    font = TTFont(R / "fonts" / (f + ".woff")); k = 500 / font["head"].unitsPerEm
    data[key] = {ch: pack([[(x*k, -y*k) for x, y in c] for c in contours(font, ch, 5)]) for ch in AZ}
font = TTFont(R / "fonts" / "oswald-latin-700-normal.woff")
SEG = {"l": (-.95, -.355), "c": (-.315, .315), "r": (.355, .95)}
data["circle"] = {}
for pos, (a, b) in SEG.items():
    data["circle"][pos] = {}
    for ch in AZ:
        cs = contours(font, ch, 5, 10); _, x0, y0, x1, y1 = pack(cs)
        lo, hi = a, b
        if ch == "I": m, w = (a+b)/2, .11; lo, hi = m-w, m+w          # don't stretch the I into a slab
        def bend(p):
            x = lo + (hi-lo)*(p[0]-x0)/(x1-x0); v = 1 - 2*(p[1]-y0)/(y1-y0)
            return (500*x, 500*v*math.sqrt(1-x*x))
        data["circle"][pos][ch] = pack([[bend(p) for p in c] for c in cs])
(R.parent / "site" / "monograms.js").write_text("window.MONO=" + json.dumps(data, separators=(",", ":")) + ";\n")
