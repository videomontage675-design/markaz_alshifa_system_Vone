# أدوات مشتركة لصفحات فصول موقع التوثيق: القالب، والشريط الجانبي، والمخططات، والجداول.
import re, io, os

# مجلد الموقع: docs/site/ (أب هذا المجلد).
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace("\\", "/") + "/"
# الفصول المكتوبة: رقم الفصل ← اسم الملف. يُحدَّث مع كل فصل جديد.
WRITTEN = {1: "01-discovery.html", 2: "02-requirements.html", 3: "03-design.html", 4: "04-implementation.html", 5: "05-testing.html", 6: "06-operations.html", 7: "07-status.html", 8: "08-appendices.html"}

ICONS = {
 "i-arrow": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
 "i-lock": '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
 "i-phone": '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
 "i-database": '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
 "i-users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
}

def sprite(path):
    s = open(path, encoding="utf-8").read()
    sp = re.search(r'<svg width="0".*?</svg>', s, re.S).group(0)
    for k, v in ICONS.items():
        if f'id="{k}"' not in sp:
            sp = sp.replace("</svg>", f'  <symbol id="{k}" viewBox="0 0 24 24">{v}</symbol>\n</svg>')
    return sp

def arrow(label=""):
    em = f"<em>{label}</em>" if label else ""
    return f'<span class="arrow" aria-hidden="true"><svg class="icon"><use href="#i-arrow"/></svg>{em}</span>'

def flow(nodes, labels=None):
    out = []
    for i, (cls, b, sp) in enumerate(nodes):
        if i: out.append(arrow(labels[i - 1] if labels else ""))
        span = f"<span>{sp}</span>" if sp else ""
        out.append(f'<div class="node {cls}"><b>{b}</b>{span}</div>')
    return '<div class="flow">' + "".join(out) + "</div>"

def table(head, rows, cls=""):
    h = "".join(f"<th>{x}</th>" for x in head)
    # نطاق تاريخ مثل «13 – 14 ديسمبر» لا يُكسر سطره، وإلا انقلب ترتيب الرقمين في العربية.
    # وكذلك خلية فيها يوم وشهر فقط مثل «15 December».
    nw = lambda c: f'<span class="nw">{c}</span>' if isinstance(c, str) and re.fullmatch(r"\d{1,2} [^\s<]+", c) else re.sub(r"(\d+\s?–\s?\d+(?: [^\s<]+)?)", r'<span class="nw">\1</span>', c) if isinstance(c, str) and "<" not in c else c
    # معرّف قصير مثل ASR-14 أو ق-03 يبقى في سطر واحد.
    idc = lambda c: f'<span class="nw">{c}</span>' if isinstance(c, str) and "<" not in c and len(c) <= 8 and re.fullmatch(r"[^\s]{1,4} ?[^\s]{0,2}-\w{1,3}", c) else nw(c)
    b = "".join("<tr>" + "".join(f"<td>{idc(c)}</td>" for c in r) + "</tr>" for r in rows)
    return f'<div class="table-wrap"><table class="{(" ".join(["data", cls])).strip()}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>'

def fig(body, num, cap):
    word, n = num.rsplit(" ", 1)
    return f'<figure class="dia">{body}<figcaption><b>{word} <bdi dir="ltr">{n}</bdi></b>{cap}</figcaption></figure>'

def note(kind, text):
    icon = {"info": "i-info", "warn": "i-alert", "risk": "i-alert"}[kind]
    return f'<div class="note {kind}"><svg class="icon"><use href="#{icon}"/></svg><p style="margin:0">{text}</p></div>'

B = lambda cls, t: f'<span class="badge {cls}">{t}</span>'
T = lambda t: f'<span class="tag">{t}</span>'

def page(L, num, body, spr):
    """L: نصوص اللغة. num: رقم الفصل الحالي."""
    p = L["pre"]
    side = [f'<li><a href="index.html"><svg class="icon"><use href="#i-home"/></svg> {L["home"]}</a></li>']
    for i, c in enumerate(L["chapters"], start=1):
        if i == num:
            toc = "".join(f'<li><a href="#s{k+1}"><span class="n">{num}.{k+1}</span>{t}</a></li>' for k, t in enumerate(L["toc"]))
            side.append(f'<li><a href="{WRITTEN[i]}" aria-current="page"><span class="num">{i}</span> {c}</a><ol class="toc">{toc}</ol></li>')
        elif i in WRITTEN:
            side.append(f'<li><a href="{WRITTEN[i]}"><span class="num">{i}</span> {c}</a></li>')
        else:
            side.append(f'<li><span class="soon"><span class="num">{i}</span> {c}</span></li>')
    # الملاحق: الرقم 8 في WRITTEN، وتُرقَّم أقسامها بالحروف (L["tocnums"]).
    if num == 8:
        toc = "".join(f'<li><a href="#s{k+1}"><span class="n">{L["tocnums"][k]}</span>{t}</a></li>' for k, t in enumerate(L["toc"]))
        side.append(f'<li><a href="{WRITTEN[8]}" aria-current="page"><span class="num">—</span> {L["appx"]}</a><ol class="toc">{toc}</ol></li>')
    elif 8 in WRITTEN:
        side.append(f'<li><a href="{WRITTEN[8]}"><span class="num">—</span> {L["appx"]}</a></li>')
    else:
        side.append(f'<li><span class="soon"><span class="num">—</span> {L["appx"]}</span></li>')
    me = WRITTEN[num]
    other = f"../{me}" if L["lang"] == "en" else f"en/{me}"
    olang = "ar" if L["lang"] == "en" else "en"
    oname = "العربية" if L["lang"] == "en" else "English"
    return f'''<!DOCTYPE html>
<html lang="{L["lang"]}" dir="{L["dir"]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{L["title"]}</title>
<link rel="stylesheet" href="{p}../_assets/visual-system/tokens.css">
<link rel="stylesheet" href="{p}assets/site.css">
<link rel="alternate" hreflang="{olang}" href="{other}">
</head>
<body>

{spr}

<header class="topbar">
  <a class="brand" href="index.html">
    <span class="mark"><svg class="icon"><use href="#i-book"/></svg></span>
    {L["brand"]}
  </a>
  <span class="meta">{L["updated"]}</span>
  <a class="lang" href="{other}" hreflang="{olang}" lang="{olang}">{oname}</a>
</header>

<div class="layout">
  <nav class="sidebar" aria-label="{L["navlabel"]}">
    <h2>{L["navh"]}</h2>
    <ol>
      {(chr(10) + "      ").join(side)}
    </ol>
  </nav>

  <main>
    <article class="wrap chapter">

{body}

    </article>
  </main>
</div>
</body>
</html>
'''

def pager(L, num, prev_label, next_label):
    """رابط السابق والتالي. الفصل غير المكتوب يظهر نصاً بلا رابط."""
    prev_href = "index.html" if num == 1 else WRITTEN[num - 1]
    out = [f'<nav class="pager" aria-label="{L["pagerlabel"]}">',
           f'  <a href="{prev_href}"><small>{L["prev"]}</small><b>{prev_label}</b></a>']
    if next_label is None:
        pass
    elif num + 1 in WRITTEN:
        out.append(f'  <a class="next" href="{WRITTEN[num+1]}"><small>{L["next"]}</small><b>{next_label}</b></a>')
    else:
        out.append(f'  <span class="next"><small>{L["next"]} · {L["drafting"]}</small><b>{next_label}</b></span>')
    out.append("</nav>")
    return "\n".join(out)

AR_BASE = dict(lang="ar", dir="rtl", pre="", brand="توثيق نظام متابعة الحلقات", updated="آخر تحديث 25 ديسمبر 2026",
 navlabel="فصول التوثيق", navh="الفصول", home="الرئيسية", appx="الملاحق",
 chapters=["الاستكشاف وفهم السياق","تحليل المتطلبات","التصميم المعماري","التنفيذ","الاختبار والجودة","النشر والتشغيل","الحالة وخارطة الطريق"],
 pagerlabel="التنقل بين الفصول", prev="السابق", next="التالي", drafting="يُكتب")
EN_BASE = dict(lang="en", dir="ltr", pre="../", brand="Halaqat Tracker Documentation", updated="Last updated 25 Dec 2026",
 navlabel="Documentation chapters", navh="Chapters", home="Home", appx="Appendices",
 chapters=["Discovery and context","Requirements analysis","System design","Implementation","Testing and quality","Deployment and operations","Status and roadmap"],
 pagerlabel="Chapter navigation", prev="Previous", next="Next", drafting="drafting")

def write(path, html):
    io.open(path, "w", encoding="utf-8", newline="\n").write(html)
    print("built", path)
