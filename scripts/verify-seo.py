"""Check static sitemap and live route behavior without modifying production."""
import json
import re
import sys
import urllib.request
import urllib.error
import concurrent.futures
import xml.etree.ElementTree as ET
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://lejardindeden-alsace.fr"
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
urls = [e.text for e in ET.parse(ROOT / "sitemap.xml").findall("s:url/s:loc", NS)]
assert urls and len(set(urls)) == len(urls), "Empty or duplicate sitemap"
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canon = []
        self.h1 = 0
        self.json = []
        self.in_json = False
        self.data = ""
        self.noindex = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "h1": self.h1 += 1
        if tag == "link" and a.get("rel") == "canonical": self.canon.append(a.get("href"))
        if tag == "meta" and a.get("name", "").lower() == "robots" and "noindex" in a.get("content", "").lower(): self.noindex = True
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_json = True
            self.data = ""
    def handle_data(self, data):
        if self.in_json: self.data += data
    def handle_endtag(self, tag):
        if tag == "script" and self.in_json:
            self.json.append(json.loads(self.data))
            self.in_json = False
for url in urls:
    u = urlsplit(url)
    assert u.scheme == "https" and u.netloc == urlsplit(ORIGIN).netloc and not u.query and not u.fragment, url
    name = u.path.strip("/")
    path = ROOT / ("index.html" if not name else name if name.endswith(".html") else name + ".html")
    p = Page()
    p.feed(path.read_text(encoding="utf-8"))
    assert p.canon == [url], (path, p.canon, url)
    assert p.h1 == 1 and not p.noindex, (path, p.h1, p.noindex)
print(f"Static verification: {len(urls)} sitemap pages, matching canonicals, one H1, valid JSON-LD if present.")
if "--live" not in sys.argv:
    sys.exit(0)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
def check(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "JardinEden-SEO-Verification/1.0", "Cache-Control":"no-cache"})
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=12) as res:
            p = Page()
            p.feed(res.read(1000000).decode("utf-8", errors="replace"))
            return (url, res.status, "", p.canon, p.h1, res.headers.get("X-Robots-Tag", ""))
    except urllib.error.HTTPError as e:
        return (url, e.code, e.headers.get("Location", ""), [], 0, "")
    except Exception as e:
        return (url, "ERROR", str(e), [], 0, "")
targets = sorted({v for u in urls for v in ([u] if u == ORIGIN+"/" else [u.removesuffix(".html"), u.removesuffix(".html")+".html"])})
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(check, targets))
print("URL | HTTP | Location | Canonical | H1 | X-Robots-Tag")
for row in results:
    print(" | ".join(map(str,row)))
summary = Path(__import__("os").environ.get("GITHUB_STEP_SUMMARY", "/tmp/jardin-seo-summary.md"))
with summary.open("a", encoding="utf-8") as out:
    out.write("## Live route diagnosis (read only)\n\n| URL | HTTP | Redirect | Canonical | H1 | Robots |\n|---|---|---|---|---|---|\n")
    for row in results:
        out.write("| " + " | ".join(str(x).replace("|","/").replace("\n"," ") for x in row) + " |\n")
# Report-only live step: current production is deliberately unchanged.
