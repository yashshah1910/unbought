"""Writes the Unbought demo film: index.html plus one scene per beat in compositions/.

Run `python3 build.py`, then `npx hyperframes check` and `npx hyperframes render`.
The footage in assets/clips is the unpacked extension in Chromium, driven by a script
against the local server (demo shop, devnet receipt, mainnet dry run) and a live Allbirds
product page (recorded 15 Dec 2026). It is not committed.
"""

import html
from pathlib import Path

ROOT = Path(__file__).parent
W, H = 1920, 1080

INK = '#141925'
INK_2 = '#1D2433'
PAPER = '#F6F4EE'
DIM = '#9AA3B5'
TAG = '#FFD83D'
TAG_DEEP = '#F2C200'
GAIN = '#4CC38A'
LOSS = '#F0785F'

FONT_FACE = """
    @font-face { font-family: 'Archivo'; src: url('assets/fonts/archivo-latin.woff2') format('woff2');
      font-weight: 100 900; font-stretch: 62% 125%;
      unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212; }
    @font-face { font-family: 'Archivo'; src: url('assets/fonts/archivo-latin-ext.woff2') format('woff2');
      font-weight: 100 900; font-stretch: 62% 125%; unicode-range: U+0100-02BA, U+20A0-20AB, U+20AD-20C4; }
"""

# The browser window: footage is 1920x1002 (a 1280x668 page at 1.5x).
WIN_W = 1560
WIN_H = round(WIN_W * 1002 / 1920)  # 814
BAR = 40
WIN_X = (W - WIN_W) // 2
WIN_Y = H - WIN_H - BAR - 26
K = WIN_W / 1280  # page CSS px -> film px

COMMON_CSS = f"""
    #root {{ position: absolute; inset: 0; font-family: 'Archivo', sans-serif; color: {PAPER}; }}
    .head {{ position: absolute; left: {WIN_X}px; top: 34px; width: {WIN_W}px; height: {WIN_Y - 34 - 18}px;
      display: flex; align-items: flex-end; justify-content: space-between; gap: 60px; }}
    .hl {{ display: flex; flex-direction: column; gap: 6px; }}
    .kicker {{ font-size: 25px; font-weight: 700; color: {TAG}; letter-spacing: 0.01em; }}
    .title {{ font-size: 70px; font-weight: 850; font-stretch: 68%; line-height: 0.95; letter-spacing: -0.005em; }}
    .title .w {{ display: inline-block; margin-right: 0.2em; }}
    .caps {{ position: relative; width: 640px; height: 92px; }}
    .cap {{ position: absolute; left: 0; right: 0; bottom: 4px; font-size: 27px; line-height: 1.32; color: {DIM}; }}
    .cap b {{ color: {PAPER}; font-weight: 650; }}
    .win {{ position: absolute; left: {WIN_X}px; top: {WIN_Y}px; width: {WIN_W}px; height: {WIN_H + BAR}px;
      border-radius: 16px; overflow: hidden; background: #fff;
      box-shadow: 0 0 0 1px rgba(255,255,255,0.08), 0 40px 110px rgba(0, 0, 0, 0.55); }}
    .bar {{ position: absolute; left: 0; right: 0; top: 0; height: {BAR}px; background: #E9EAEE;
      display: flex; align-items: center; padding: 0 18px; }}
    .url {{ margin: 0 auto; width: 620px; height: 26px; border-radius: 13px; background: #fff;
      font-size: 15px; color: #4A5266; display: flex; align-items: center; justify-content: center; }}
    .ext {{ position: absolute; right: 16px; top: 9px; width: 22px; height: 22px; }}
    .view {{ position: absolute; left: 0; top: {BAR}px; width: {WIN_W}px; height: {WIN_H}px; overflow: hidden; }}
    .cam {{ position: absolute; inset: 0; transform-origin: 0 0; }}
    .cam video {{ position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: cover; }}
    .note {{ position: absolute; display: flex; align-items: center; }}
    .note .t {{ background: {TAG}; color: #1D2433; font-weight: 750; font-size: 27px; padding: 11px 22px 11px 40px;
      border-radius: 10px 14px 14px 10px; white-space: nowrap; position: relative;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.35); }}
    .note .t::before {{ content: ''; position: absolute; left: 14px; top: 50%; width: 12px; height: 12px;
      margin-top: -6px; border-radius: 50%; border: 3px solid #1D2433; box-sizing: border-box; background: #fff; }}
"""


# The whole film runs at 1.5x: footage is pre-sped (assets/clips/*.mp4 are 1.5x), and every
# time below is written in recording seconds and divided by SPEED.
SPEED = 1.5


def fast(x):
    return round(x / SPEED, 2)


def compress(text):
    """Scale every timeline position, duration and stagger, and data-start/duration, by 1/SPEED."""
    import re
    text = re.sub(r'(duration|stagger): ([0-9.]+)', lambda m: f'{m.group(1)}: {fast(float(m.group(2)))}', text)
    text = re.sub(r'\}, ([0-9.]+)\);', lambda m: f'}}, {fast(float(m.group(1)))});', text)
    text = re.sub(r'data-(start|duration)="([0-9.]+)"', lambda m: f'data-{m.group(1)}="{fast(float(m.group(2)))}"', text)
    return text


def esc(s):
    return html.escape(s, quote=False)


def words(s, cls='w'):
    return ''.join(f'<span class="{cls}">{esc(w)}</span>' for w in s.split())


def scene_file(sid, dur, body, script, extra_css=''):
    return f"""<template>
  <style>
{FONT_FACE}
{COMMON_CSS}
{extra_css}
  </style>
  <div id="root" data-composition-id="{sid}" data-width="{W}" data-height="{H}">
{body}
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
{script}
    window.__timelines["{sid}"] = tl;
  </script>
</template>
"""


def page_pt(x, y):
    """A point on the page (CSS px of the 1280x668 page) in film coordinates, before any zoom."""
    return WIN_X + x * K, WIN_Y + BAR + y * K


def shot_scene(sid, kicker, title, url, clips, caps, notes=(), cams=(), enter=False, leave=False, share=None):
    """clips: (name, duration, media_start). caps: (html, start). notes: (text, start, dur, x, y, side)
    with x, y in film px. cams: (start, dur, scale, page_x, page_y): zoom so page point sits at the same
    spot, scale 1 returns. All times are recording seconds; they are divided by SPEED here."""
    clips = [(n, fast(d), fast(ms)) for n, d, ms in clips]
    caps = [(c, fast(t)) for c, t in caps]
    notes = [(t, fast(st), fast(d), x, y, side) for t, st, d, x, y, side in notes]
    cams = [(fast(st), fast(d), sc, px, py) for st, d, sc, px, py in cams]
    share = (fast(share[0]), fast(share[1])) if share else None
    dur = round(sum(c[1] for c in clips) + 0.4, 2)
    vids, t = [], 0.0
    for name, d, ms in clips:
        vids.append(
            f'          <video id="{sid}-v-{name}" class="clip" src="assets/clips/{name}.mp4" data-start="{t:.2f}" '
            f'data-duration="{d}" data-media-start="{ms}" data-track-index="1" muted playsinline></video>'
        )
        t += d
    vids[-1] = vids[-1].replace(f'data-duration="{clips[-1][1]}"', f'data-duration="{round(clips[-1][1] + 0.4, 2)}"')
    cap_html = '\n'.join(f'          <div class="cap" id="{sid}-cap{i}">{c}</div>' for i, (c, _) in enumerate(caps))
    note_html, js = [], ''
    for i, (text, start, d, x, y, side) in enumerate(notes):
        style = f'left: {x}px; top: {y - 28}px' if side == 'r' else f'right: {W - x}px; top: {y - 28}px'
        note_html.append(
            f'    <div id="{sid}-n{i}" class="clip note" data-start="{start}" data-duration="{d}" data-track-index="3" '
            f'style="{style}"><div class="t">{esc(text)}</div></div>'
        )
        dx = -24 if side == 'r' else 24
        js += f"""    tl.fromTo("#{sid}-n{i} .t", {{ opacity: 0, x: {dx}, rotation: -4, filter: "blur(6px)" }}, {{ opacity: 1, x: 0, rotation: 0, filter: "blur(0px)", duration: 0.5, ease: "back.out(1.6)" }}, {start + 0.02});
    tl.to("#{sid}-n{i} .t", {{ opacity: 0, filter: "blur(6px)", duration: 0.18, ease: "power3.in" }}, {start + d - 0.22});
"""
    # Captions: each replaces the last.
    for i, (_, start) in enumerate(caps):
        js += f"""    tl.fromTo("#{sid}-cap{i}", {{ opacity: 0, y: 14, filter: "blur(6px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.45, ease: "expo.out" }}, {start});
"""
        end = caps[i + 1][1] - 0.25 if i + 1 < len(caps) else dur - 0.45
        js += f"""    tl.to("#{sid}-cap{i}", {{ opacity: 0, y: -10, filter: "blur(6px)", duration: 0.22, ease: "power3.in" }}, {end});
"""
    # Camera: zoom keeping a page point fixed in the frame.
    for start, d, scale, px, py in cams:
        fx, fy = px * K, py * K  # inside .view
        tx, ty = fx - fx * scale, fy - fy * scale
        js += f"""    tl.to("#{sid}-cam", {{ scale: {scale}, x: {tx:.1f}, y: {ty:.1f}, duration: {d}, ease: "power3.inOut" }}, {start});
"""
    js = f"""    tl.fromTo("#{sid}-kicker", {{ opacity: 0, filter: "blur(8px)" }}, {{ opacity: 1, filter: "blur(0px)", duration: 0.25, ease: "power4.out" }}, 0.1);
    tl.fromTo("#{sid}-title .w", {{ opacity: 0, y: 18, filter: "blur(6px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.35, ease: "expo.out", stagger: 0.06 }}, 0.2);
    tl.to("#{sid}-head .hl", {{ opacity: 0, filter: "blur(8px)", duration: 0.22, ease: "power3.in" }}, {dur - 0.4});
""" + js
    share_html = ''
    if share:
        st, sd = share
        share_html = (f'    <div id="{sid}-share" class="clip" data-start="{st}" data-duration="{sd}" data-track-index="4" '
                      f'style="position:absolute; left:{(W - 960) // 2}px; top:{WIN_Y + 120}px; width:960px; height:504px; '
                      f'border-radius:10px; overflow:hidden; box-shadow:0 40px 120px rgba(0,0,0,0.6)">'
                      f'<img src="assets/clips/share.png" alt="" style="width:100%; height:100%; display:block" /></div>')
        js += f"""    tl.fromTo("#{sid}-share", {{ opacity: 0, y: 60, rotation: -5, scale: 0.9 }}, {{ opacity: 1, y: 0, rotation: -2, scale: 1, duration: 0.7, ease: "back.out(1.4)" }}, {st + 0.02});
"""
    if enter:
        js += f"""    tl.fromTo("#{sid}-win", {{ y: 120, opacity: 0, filter: "blur(10px)" }}, {{ y: 0, opacity: 1, filter: "blur(0px)", duration: 0.9, ease: "expo.out" }}, 0);
"""
    if leave:
        js += f"""    tl.to("#{sid}-win", {{ y: 80, opacity: 0, filter: "blur(10px)", duration: 0.4, ease: "power3.in" }}, {dur - 0.45});
"""
    body = f"""    <div id="{sid}-layer" class="clip" data-start="0" data-duration="{dur}" data-track-index="0" style="position:absolute; inset:0">
      <div class="head" id="{sid}-head">
        <div class="hl">
          <div class="kicker" id="{sid}-kicker">{esc(kicker)}</div>
          <div class="title" id="{sid}-title">{words(title)}</div>
        </div>
        <div class="caps">
{cap_html}
        </div>
      </div>
    </div>
    <div class="win" id="{sid}-win">
      <div class="bar"><div class="url" data-layout-ignore>{esc(url)}</div><img class="ext" src="assets/fonts/icon128.png" alt="" /></div>
      <div class="view"><div class="cam" id="{sid}-cam">
{chr(10).join(vids)}
      </div></div>
    </div>
{chr(10).join(note_html)}
{share_html}"""
    return sid, dur, scene_file(sid, dur, body, js)


def tag_mark(size):
    """The Unbought price tag, drawn: a yellow tag with its string hole."""
    return (f'<svg width="{size}" height="{size * 0.62:.0f}" viewBox="0 0 100 62"><path d="M2 31 L22 3 H96 a2 2 0 0 1 2 2 V57 '
            f'a2 2 0 0 1 -2 2 H22 Z" fill="{TAG}"/><circle cx="24" cy="31" r="6" fill="{INK}"/></svg>')


def intro():
    sid, dur = 'intro', 11.4
    css = f"""
    .q {{ position: absolute; left: 0; right: 0; text-align: center; font-weight: 800; font-stretch: 75%; letter-spacing: -0.01em; }}
    .q .w {{ display: inline-block; margin-right: 0.24em; }}
    .q1 {{ top: 330px; font-size: 76px; }}
    .q1 .n {{ color: {TAG}; }}
    .q2 {{ top: 470px; font-size: 52px; color: {DIM}; font-weight: 600; font-stretch: 90%; }}
    .stage {{ position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }}
    .mark {{ display: flex; align-items: center; gap: 34px; }}
    .word {{ font-size: 250px; font-weight: 880; font-stretch: 64%; line-height: 0.9; letter-spacing: -0.01em; }}
    .word span {{ display: inline-block; }}
    .line {{ margin-top: 36px; font-size: 44px; font-weight: 500; color: {DIM}; text-align: center; }}
    .line b {{ color: {PAPER}; font-weight: 700; }}
"""
    body = f"""    <div id="intro-a" class="clip" data-start="0" data-duration="5.6" data-track-index="0" style="position:absolute; inset:0">
      <div class="q q1" id="intro-q1">{words("It's 11 pm. There's a")} <span class="w n">$249</span> {words("watch in your cart.")}</div>
      <div class="q q2" id="intro-q2">{words("And January is No-Buy month.")}</div>
    </div>
    <div id="intro-b" class="clip" data-start="5.6" data-duration="5.8" data-track-index="0" style="position:absolute; inset:0">
      <div class="stage">
        <div class="mark" id="intro-mark"><div id="intro-tag">{tag_mark(210)}</div><div class="word">{''.join(f'<span>{c}</span>' for c in 'Unbought')}</div></div>
        <div class="line" id="intro-line"><b>Every price tag has two futures.</b> Unbought shows you the other one.</div>
      </div>
    </div>"""
    js = """
    tl.fromTo("#intro-q1 .w", { opacity: 0, y: 16, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.3, ease: "expo.out", stagger: 0.09 }, 0.3);
    tl.fromTo("#intro-q1 .n", { scale: 1 }, { scale: 1.08, duration: 0.25, ease: "power2.out", yoyo: true, repeat: 1 }, 1.4);
    tl.fromTo("#intro-q2 .w", { opacity: 0, filter: "blur(6px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.25, ease: "power4.out", stagger: 0.08 }, 2.6);
    tl.to("#intro-a > *", { opacity: 0, filter: "blur(10px)", duration: 0.25, ease: "power3.in" }, 5.3);
    tl.fromTo("#intro-tag", { x: 260, rotation: -28, opacity: 0, transformOrigin: "20% 50%" }, { x: 0, rotation: 0, opacity: 1, duration: 0.9, ease: "elastic.out(1, 0.55)" }, 5.7);
    tl.fromTo("#intro-mark .word span", { opacity: 0, y: 50, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "expo.out", stagger: 0.05 }, 5.9);
    tl.fromTo("#intro-line", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.35, ease: "power4.out" }, 6.9);
    tl.fromTo("#intro-mark", { scale: 1 }, { scale: 1.035, duration: 5.4, ease: "none" }, 5.9);
    tl.to("#intro-b .stage", { opacity: 0, filter: "blur(10px)", duration: 0.25, ease: "power3.in" }, 11.1);
"""
    return sid, fast(dur), scene_file(sid, fast(dur), compress(body), compress(js), css)


ENDPOINTS = [
    ('"Put away 1, 3 or 5 years ago", priced in your own currency', '/coins/{id}/market_chart?vs_currency={ccy}&days=1825'),
    ('Currencies CoinGecko has no history for, converted', '/exchange_rates'),
    ('The real Solana token for each jar: XAUt0, SPYx, cbBTC', '/rwas/{id}?tokens=true'),
    ('Fair-price check: the Jupiter quote vs CoinGecko', '/simple/price + /onchain/simple/networks/solana/token_price/{mint}'),
    ('Token decimals for that maths', '/onchain/networks/solana/tokens/{mint}'),
    ('What your jar is worth today', '/simple/price?ids=...&vs_currencies={ccy}'),
]


def coingecko():
    sid, dur = 'coingecko', 12.0
    css = f"""
    .h {{ position: absolute; left: 150px; top: 110px; width: 1620px; }}
    .h .kicker {{ margin-bottom: 14px; }}
    .h .title {{ font-size: 104px; }}
    .sub {{ margin-top: 20px; font-size: 31px; color: {DIM}; max-width: 1400px; line-height: 1.35; }}
    .grid {{ position: absolute; left: 150px; top: 480px; width: 1620px; display: grid;
      grid-template-columns: 1fr 1fr; column-gap: 36px; row-gap: 20px; }}
    .card {{ background: {INK_2}; border-radius: 14px; padding: 20px 26px; border-left: 6px solid {TAG}; }}
    .card .f {{ font-size: 28px; font-weight: 650; color: {PAPER}; }}
    .card .e {{ margin-top: 8px; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 20px; color: {TAG}; }}
"""
    cards = '\n'.join(
        f'        <div class="card"><div class="f">{esc(f)}</div><div class="e">GET {esc(e)}</div></div>'
        for f, e in ENDPOINTS
    )
    body = f"""    <div id="cg-layer" class="clip" data-start="0" data-duration="{dur}" data-track-index="0" style="position:absolute; inset:0">
      <div class="h">
        <div class="kicker" id="cg-kicker">CoinGecko API</div>
        <div class="title" id="cg-title">{words("Every number on screen is CoinGecko's")}</div>
        <div class="sub" id="cg-sub">History comes in the shopper's own currency (USD, NGN, INR, BRL and more), so a falling currency shows up in the numbers. The key stays in the local server, never in the browser.</div>
      </div>
      <div class="grid" id="cg-grid">
{cards}
      </div>
    </div>"""
    js = """
    tl.fromTo("#cg-kicker", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.2, ease: "power4.out" }, 0.15);
    tl.fromTo("#cg-title .w", { opacity: 0, y: 16, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.3, ease: "expo.out", stagger: 0.06 }, 0.3);
    tl.fromTo("#cg-sub", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.3, ease: "power4.out" }, 1.1);
    tl.fromTo("#cg-grid .card", { opacity: 0, y: 24, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "expo.out", stagger: 0.55 }, 2.0);
    tl.fromTo("#cg-grid", { scale: 1 }, { scale: 1.02, transformOrigin: "50% 0%", duration: 9.8, ease: "none" }, 2.0);
    tl.to("#cg-layer > *", { opacity: 0, filter: "blur(10px)", duration: 0.25, ease: "power3.in" }, 11.7);
"""
    return sid, fast(dur), scene_file(sid, fast(dur), compress(body), compress(js), css)


SOLANA = [
    ('A receipt for every skip', 'An SPL Memo, signed by your wallet: the jar, the amount and a salted hash. Never what the item was.'),
    ('Jupiter Swap API v2', 'On mainnet the swap and the receipt are one v0 transaction: they land together or not at all.'),
    ('Fair before you sign', 'The quote is checked against CoinGecko first. Over 2.5% and Unbought flags it.'),
    ('A relay that only forwards its own', 'The server refuses any transaction it didn\'t build, or that the owner didn\'t sign.'),
    ('Phantom, Solflare, Backpack', 'Or a built-in devnet test wallet, with an optional fee sponsor so a brand-new wallet can sign.'),
    ('The jar lives on chain too', 'Your skips can be rebuilt from the wallet\'s unbought:v1 memos.'),
]


def solana():
    sid, dur = 'solana', 11.0
    css = f"""
    .h {{ position: absolute; left: 150px; top: 120px; }}
    .h .kicker {{ margin-bottom: 14px; color: {GAIN}; }}
    .h .title {{ font-size: 104px; }}
    .grid {{ position: absolute; left: 150px; top: 380px; width: 1620px; display: grid;
      grid-template-columns: 1fr 1fr 1fr; gap: 28px; }}
    .card {{ background: {INK_2}; border-radius: 16px; padding: 28px 30px; min-height: 250px; }}
    .card .f {{ font-size: 44px; font-weight: 820; font-stretch: 70%; color: {PAPER}; line-height: 1.02; }}
    .card .d {{ margin-top: 14px; font-size: 26px; line-height: 1.4; color: {DIM}; }}
    .card .tick {{ width: 48px; height: 6px; border-radius: 3px; background: {GAIN}; margin-bottom: 20px; }}
"""
    cards = '\n'.join(
        f'        <div class="card"><div class="tick"></div><div class="f">{esc(f)}</div><div class="d">{esc(d)}</div></div>'
        for f, d in SOLANA
    )
    body = f"""    <div id="sol-layer" class="clip" data-start="0" data-duration="{dur}" data-track-index="0" style="position:absolute; inset:0">
      <div class="h">
        <div class="kicker" id="sol-kicker">Solana</div>
        <div class="title" id="sol-title">{words("A skip you can prove")}</div>
      </div>
      <div class="grid" id="sol-grid">
{cards}
      </div>
    </div>"""
    js = """
    tl.fromTo("#sol-kicker", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.2, ease: "power4.out" }, 0.15);
    tl.fromTo("#sol-title .w", { opacity: 0, y: 16, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.3, ease: "expo.out", stagger: 0.06 }, 0.3);
    tl.fromTo("#sol-grid .card", { opacity: 0, y: 30, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.55, ease: "expo.out", stagger: 0.7 }, 1.0);
    tl.fromTo("#sol-grid .tick", { scaleX: 0, transformOrigin: "0 50%" }, { scaleX: 1, duration: 0.4, ease: "expo.out", stagger: 0.7 }, 1.15);
    tl.fromTo("#sol-grid", { scale: 1 }, { scale: 1.02, duration: 9.6, ease: "none" }, 1.0);
    tl.to("#sol-layer > *", { opacity: 0, filter: "blur(10px)", duration: 0.25, ease: "power3.in" }, 10.7);
"""
    return sid, fast(dur), scene_file(sid, fast(dur), compress(body), compress(js), css)


def endcard():
    sid, dur = 'endcard', 9.0
    css = f"""
    .stage {{ position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }}
    .mark {{ display: flex; align-items: center; gap: 28px; }}
    .word {{ font-size: 190px; font-weight: 880; font-stretch: 64%; line-height: 0.9; }}
    .word span {{ display: inline-block; }}
    .tagline {{ margin-top: 24px; font-size: 40px; color: {DIM}; }}
    .cta {{ margin-top: 56px; display: flex; flex-direction: column; align-items: center; gap: 16px; }}
    .btn {{ background: {TAG}; color: #1D2433; font-weight: 800; font-size: 40px; padding: 16px 42px; border-radius: 14px; }}
    .repo {{ font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 30px; color: {PAPER}; }}
    .credit {{ position: absolute; bottom: 64px; left: 0; right: 0; text-align: center; font-size: 28px; color: {DIM}; }}
"""
    body = f"""    <div id="end-layer" class="clip" data-start="0" data-duration="{dur}" data-track-index="0" style="position:absolute; inset:0">
      <div class="stage">
        <div class="mark" id="end-mark"><div id="end-tag">{tag_mark(160)}</div><div class="word">{''.join(f'<span>{c}</span>' for c in 'Unbought')}</div></div>
        <div class="tagline" id="end-tagline">Skip it, stack it. Start your No-Buy January.</div>
        <div class="cta" id="end-cta">
          <div class="btn">Load it in Chrome in 3 minutes</div>
          <div class="repo">github.com/yashshah1910/unbought</div>
        </div>
      </div>
      <div class="credit" id="end-credit">Price data by CoinGecko. Receipts on Solana. Not financial advice: you choose the jar.</div>
    </div>"""
    js = """
    tl.fromTo("#end-tag", { x: 200, rotation: -24, opacity: 0, transformOrigin: "20% 50%" }, { x: 0, rotation: 0, opacity: 1, duration: 0.9, ease: "elastic.out(1, 0.55)" }, 0.1);
    tl.fromTo("#end-mark .word span", { opacity: 0, y: 46, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "expo.out", stagger: 0.05 }, 0.25);
    tl.fromTo("#end-tagline", { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 0.3, ease: "power4.out" }, 1.0);
    tl.fromTo("#end-cta", { opacity: 0, y: 20, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "expo.out" }, 1.6);
    tl.fromTo("#end-credit", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power2.out" }, 2.2);
    tl.fromTo("#end-mark", { scale: 1 }, { scale: 1.03, duration: 8.8, ease: "none" }, 0.2);
"""
    return sid, fast(dur), scene_file(sid, fast(dur), compress(body), compress(js), css)


# Page points (CSS px of the 1280x668 page) used for zooms.
TAG_ROWS = (1276, 250)   # the open tag's price and rows; the right edge stays put


def build():
    scenes = [intro()]
    scenes.append(shot_scene(
        'liveshop', 'On a real shop', 'The tag swings in at the price',
        'allbirds.com', [('liveshop', 17.5, 0.6)],
        [('A live product page on <b>Allbirds</b>. Unbought reads the price from the page.', 0.4),
         ('What <b>$112</b> would be worth today if you\'d put it away instead.', 4.0),
         ('<b>Same span for every jar</b>, and losses show as losses.', 8.0),
         ('Kept as cash it\'s still $112. In gold: <b>$229</b>.', 14.4)],
        notes=[('Priced from CoinGecko history', 4.4, 2.8, 1060, 610, 'l'),
               ('1 year ago: gold is down 14%', 7.8, 3.2, 1060, 610, 'l'),
               ('5 years ago: gold is up 105%', 14.6, 2.8, 1060, 610, 'l')],
        cams=[(3.9, 1.1, 1.6, *TAG_ROWS), (16.4, 1.0, 1, *TAG_ROWS)],
        enter=True))
    scenes.append(shot_scene(
        'onboarding', 'Setup', 'Three questions. No wallet needed.',
        'Unbought: welcome', [('onboarding', 15.2, 0.3)],
        [('Your <b>currency</b>: prices use that currency\'s own history.', 0.4),
         ('A <b>default jar</b>, then <b>practice</b> or for real. Practice never touches a wallet.', 5.6),
         ('Then shop as you normally would.', 12.0)],
        cams=[(0.2, 1.0, 1.5, 640, 250), (13.6, 1.0, 1, 640, 250)]))
    scenes.append(shot_scene(
        'practice', 'Skip it, stack it', 'Practice: no wallet, no money moves',
        'localhost:8787/demo-shop/product', [('practice', 20.9, 2.0)],
        [('A demo shop: <b>$129</b> earbuds. The tag waits as a small tab, then opens.', 0.4),
         ('Switch between <b>1, 3 and 5 years</b> ago. Same span for every jar.', 7.2),
         ('<b>Skip it, stack it:</b> the earbuds go in your Gold jar at today\'s price.', 14.4)],
        notes=[('Your default jar comes first', 4.6, 2.8, 1060, 610, 'l'),
               ('1y, 3y, 5y: the same span for every jar', 7.8, 6.0, 1060, 486, 'l'),
               ('Added to your Gold jar', 18.0, 3.4, 1314, 960, 'l')],
        cams=[(2.4, 1.0, 1.6, *TAG_ROWS), (14.4, 0.9, 1, *TAG_ROWS)]))
    scenes.append(shot_scene(
        'checkout', 'At checkout', 'It opens by itself on the total',
        'localhost:8787/demo-shop/checkout', [('checkout', 6.7, 0.3)],
        [('On cart and checkout pages, the tag <b>opens on the order total</b>.', 0.4)],
        notes=[('Order total, read from the page', 2.9, 3.8, 1310, 300, 'l')]))
    scenes.append(shot_scene(
        'real', 'For real', 'Checked against CoinGecko, signed on Solana',
        'localhost:8787/stack', [('real', 24.4, 0.4)],
        [('Real mode opens the <b>stack page</b>: put the $249 into Gold.', 0.4),
         ('<b>Fair-price check:</b> the Jupiter quote against CoinGecko. The token is <b>verified by CoinGecko</b>.', 7.4),
         ('The wallet signs a <b>skip receipt on Solana devnet</b>. Confirmed in seconds.', 14.0)],
        notes=[('Checked before you sign', 7.9, 4.6, 900, 759, 'r'),
               ('Onchain receipt, saved to your jar', 20.8, 3.6, 1405, 618, 'r')],
        cams=[(5.6, 1.0, 1.3, 640, 200), (20.0, 0.9, 1, 640, 200)]))
    scenes.append(shot_scene(
        'explorer', 'The receipt', 'On Solana, for anyone to check',
        'explorer.solana.com', [('explorer', 8.5, 0.4)],
        [('The memo holds the jar, the amount and a salted hash. <b>Never</b> what the item was.', 0.4)],
        cams=[(0.6, 1.2, 1.5, 200, 330)]))
    scenes.append(shot_scene(
        'dryrun', 'Mainnet', 'The real swap, simulated',
        'localhost:8787/stack', [('dryrun', 14.0, 0.4)],
        [('On mainnet the receipt rides with a <b>Jupiter v2 swap</b> in one v0 transaction.', 0.4),
         ('<b>Built and simulated, never signed.</b> It fails here only because the test wallet holds no USDC.', 7.6)],
        cams=[(8.0, 1.0, 1.4, 640, 600)]))
    scenes.append(shot_scene(
        'jar', 'The jar', 'Everything you didn\'t buy, and what it\'s worth now',
        'Unbought: your jar', [('jar', 18.4, 0.3)],
        [('Each skip hangs as a tag: <b>the price crossed out, its value today</b>.', 0.4),
         ('A <b>skip streak</b>, a <b>No-Buy January</b> calendar, and a link to each <b>Solana receipt</b>.', 6.4),
         ('A <b>share card</b> that never shows your wallet address.', 13.6)],
        share=(13.8, 4.6),
        leave=True))
    scenes.append(coingecko())
    scenes.append(solana())
    scenes.append(endcard())

    t = 0.0
    hosts = []
    for sid, dur, content in scenes:
        (ROOT / 'compositions' / f'{sid}.html').write_text(content)
        hosts.append(
            f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" '
            f'data-start="{t:.2f}" data-duration="{dur}" data-track-index="0" data-track-kind="graphics" '
            f'data-width="{W}" data-height="{H}"></div>'
        )
        t += dur
    total = round(t, 2)
    index = f"""<!doctype html>
<html lang="en" data-resolution="landscape">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: {W}px; height: {H}px; overflow: hidden; background: {INK}; }}
      #ground {{ position: absolute; inset: 0; background:
        radial-gradient(1100px 650px at 960px 640px, rgba(255, 216, 61, 0.10), rgba(255, 216, 61, 0) 70%),
        {INK}; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{total}" data-width="{W}" data-height="{H}">
      <div id="ground"></div>
{chr(10).join(hosts)}
      <audio id="bed" class="clip" src="assets/bgm/bed.mp3" data-start="0" data-duration="{total}" data-track-index="2"
        data-volume="0.7" data-fade-in="0.6" data-fade-out="3.5"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""
    (ROOT / 'index.html').write_text(index)
    print('scenes', [(s[0], s[1]) for s in scenes], 'total', total)


if __name__ == '__main__':
    build()
