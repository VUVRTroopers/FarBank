#!/usr/bin/env python3
"""Pixelify Sans with a clearer 2, 5 and 7, for FarBank.

Pixelify Sans draws its digits like a seven-segment display: its 2 is a mirrored 5, and its 5 is
almost exactly its S, so at small sizes 2, 5, S and 8 run together. Its 7 is its 1 drawn wider, hook
and all, and passes for one. This redraws those three on the font's own pixel grid, at both ends of
its weight axis (Regular 400 and Bold 700):

  2: the usual hooked top, then a stepped diagonal (drawn like the font's own z) down to a flat,
     square-cornered base.
  5: a flat top with square corners, a straight back down to a square corner at the waist, and
     the round lower bowl of the 3.
  7: a flat top with no hook, and a stepped diagonal down from its right end to an upright foot in
     the middle.

It also takes back the kerning before a 1. The font tucks a 1 in under most letters, so far that in
the name of a cell, such as j1 or a1, the two run together. And it gives the j a dot, like the i's:
without one it is all hook.

Every other glyph, the spacing and the rest of the kerning stay as they are.

    pip install fonttools brotli
    python3 tools/redraw-digits.py pixelify-sans-latin-wght-normal.woff2 fonts/pixelify-sans-latin.woff2

The source is the Latin subset of the variable font, as Google Fonts and @fontsource-variable/pixelify-sans
(5.3.1) serve it. Pixelify Sans is under the SIL Open Font License 1.1: see fonts/OFL.txt.
"""
import copy
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables.TupleVariation import TupleVariation

# Where the strokes fall, as (Regular, Bold), read off the font's own 2, 3, S, 7 and z.
X = dict(
    L=(60, 61),      # left edge
    Ln=(151, 149),   # inside edge of a rounded corner's notch, on the left
    Li=(161, 188),   # inner edge of a left upright
    Ri=(423, 414),   # inner edge of a right upright
    Rn=(433, 453),   # inside edge of a rounded corner's notch, on the right
    R=(525, 542),    # right edge
    s1L=(151, 149), s1R=(251, 276),   # the steps of a diagonal, as in z
    s2L=(241, 237), s2R=(343, 365),
    s3L=(333, 326), s3R=(433, 453),
)
Y = dict(
    B=(-12, -11),    # baseline overshoot
    Bn=(78, 74),     # top of a rounded bottom corner's notch
    Bi=(88, 125),    # top of the bottom bar
    t1=(179, 211),   # top of the lower-left hook (and of the first step)
    s2B=(169, 160), s2T=(270, 297),
    s3B=(260, 246), s3T=(359, 381),
    Mb=(260, 246),   # waist bar: bottom
    Mn=(270, 297),   # its rounded joint into the bowl below
    Rb=(350, 331),   # bottom of the upper right upright
    Mt=(359, 381),   # waist bar: top
    t5=(440, 416),   # bottom of the upper-left hook
    Ti=(530, 501),   # underside of the top bar
    Tn=(540, 552),   # bottom of a rounded top corner's notch
    T=(631, 638),    # top
)

# Each outline as one clockwise path of (x, y) names; the same points at both weights.
TWO = [
    ('L', 'B'), ('L', 'Bi'), ('s1L', 'Bi'), ('s1L', 't1'), ('s2L', 't1'), ('s2L', 's2T'), ('s3L', 's2T'),
    ('s3L', 's3T'), ('Ri', 's3T'), ('Ri', 'Ti'), ('Li', 'Ti'), ('Li', 't5'), ('L', 't5'), ('L', 'Tn'),
    ('Ln', 'Tn'), ('Ln', 'T'), ('Rn', 'T'), ('Rn', 'Tn'), ('R', 'Tn'), ('R', 'Rb'), ('s3R', 'Rb'),
    ('s3R', 's3B'), ('s2R', 's3B'), ('s2R', 's2B'), ('s1R', 's2B'), ('s1R', 'Bi'), ('R', 'Bi'), ('R', 'B'),
]
FIVE = [
    ('Ln', 'B'), ('Ln', 'Bn'), ('L', 'Bn'), ('L', 't1'), ('Li', 't1'), ('Li', 'Bi'), ('Ri', 'Bi'),
    ('Ri', 'Mb'), ('L', 'Mb'), ('L', 'T'), ('R', 'T'), ('R', 'Ti'), ('Li', 'Ti'), ('Li', 'Mt'),
    ('Rn', 'Mt'), ('Rn', 'Mn'), ('R', 'Mn'), ('R', 'Bn'), ('Rn', 'Bn'), ('Rn', 'B'),
]
SEVEN = [
    ('s2L', 'B'), ('s2L', 's2T'), ('s3L', 's2T'), ('s3L', 's3T'), ('Ri', 's3T'), ('Ri', 'Ti'), ('L', 'Ti'),
    ('L', 'T'), ('R', 'T'), ('R', 'Rb'), ('s3R', 'Rb'), ('s3R', 's3B'), ('s2R', 's3B'), ('s2R', 'B'),
]
# The j as it is, and its dot: (Regular, Bold) points as they are.
JAY = [
    ((151, 149), (-13, -12)), ((151, 149), (78, 74)), ((60, 61), (78, 74)), ((60, 61), (179, 211)),
    ((161, 188), (179, 211)), ((161, 188), (88, 125)), ((333, 326), (88, 125)), ((333, 326), (450, 467)),
    ((434, 454), (450, 467)), ((434, 454), (78, 74)), ((343, 365), (78, 74)), ((343, 365), (-13, -12)),
]
DOT = [((333, 326), (530, 501)), ((333, 326), (631, 638)), ((434, 454), (631, 638)), ((434, 454), (530, 501))]
CLOSEST = -20        # the most a 1 may be drawn in towards the letter or digit before it


def points(path, w):
    return [(X.get(x, x)[w], Y.get(y, y)[w]) for x, y in path]


def redraw(font, name, *paths):
    glyf, gvar = font['glyf'], font['gvar']
    # read the old Bold variation while the old outline is still there (its point count decodes it)
    old = [t for t in gvar.variations.get(name, []) if t.axes == {'wght': (0.0, 1.0, 1.0)}]
    if len(old) != 1 or len(old[0].coordinates) != len(glyf[name].coordinates) + 4:
        raise SystemExit(f'{name}: expected one Bold variation covering every point')
    phantom = old[0].coordinates[-4:]
    regular, bold = ([p for path in paths for p in points(path, w)] for w in (0, 1))
    pen = TTGlyphPen(None)
    for path in paths:
        first, *rest = points(path, 0)
        pen.moveTo(first)
        for p in rest:
            pen.lineTo(p)
        pen.closePath()
    glyph = pen.glyph()
    glyph.recalcBounds(glyf)
    glyf[name] = glyph
    # Bold: one delta per point, and the four phantom points' deltas (the advance) as they were.
    deltas = [(b[0] - r[0], b[1] - r[1]) for r, b in zip(regular, bold)] + list(phantom)
    gvar.variations[name] = [TupleVariation({'wght': (0.0, 1.0, 1.0)}, deltas)]
    advance, _ = font['hmtx'][name]
    font['hmtx'][name] = (advance, glyph.xMin)


# No letter or digit pulls the 1 after it in by more than CLOSEST.
def loosen(font, one, before):
    changed = 0
    for lookup in font['GPOS'].table.LookupList.Lookup:
        for st in lookup.SubTable:
            if st.LookupType != 2:
                continue
            if st.Format == 1:
                for left, pairs in zip(st.Coverage.glyphs, st.PairSet):
                    for r in pairs.PairValueRecord:
                        if left in before and r.SecondGlyph == one and r.Value1.XAdvance < CLOSEST:
                            r.Value1.XAdvance = CLOSEST
                            changed += 1
                continue
            # by classes: the 1 shares its with the T, so it gets one of its own. (An upright bar, classed with
            # the H before it, loosens with it.)
            right, left = st.ClassDef2.classDefs, st.ClassDef1.classDefs
            if one not in right:
                continue
            old, new = right[one], st.Class2Count
            right[one] = new
            st.Class2Count += 1
            for i, record in enumerate(st.Class1Record):
                pair = copy.deepcopy(record.Class2Record[old])
                record.Class2Record.append(pair)
                members = {g for g in st.Coverage.glyphs if left.get(g, 0) == i}
                if pair.Value1 and pair.Value1.XAdvance < CLOSEST and members & before:
                    pair.Value1.XAdvance = CLOSEST
                    changed += 1
    if not changed:
        raise SystemExit('expected kerning before the 1')


def main(src, out):
    font = TTFont(src)
    if [a.axisTag for a in font['fvar'].axes] != ['wght']:
        raise SystemExit('expected the variable Pixelify Sans with one weight axis')
    cmap = font.getBestCmap()
    redraw(font, cmap[ord('2')], TWO)
    redraw(font, cmap[ord('5')], FIVE)
    redraw(font, cmap[ord('7')], SEVEN)
    redraw(font, cmap[ord('j')], JAY, DOT)
    loosen(font, cmap[ord('1')], {g for u, g in cmap.items() if chr(u).isalnum()})
    names = font['name']
    for rec in names.names:
        if rec.nameID == 5:
            names.setName(f'{rec.toUnicode()}; FarBank: 2, 5 and 7 redrawn, j dotted, 1 not tucked in', 5, rec.platformID, rec.platEncID, rec.langID)
    font.flavor = 'woff2'
    font.save(out)
    print('wrote', out)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
