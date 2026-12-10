"""Notify IndexNow only after canonical production pages match the committed release."""
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://lejardindeden-alsace.fr"
HOST = "lejardindeden-alsace.fr"
KEY = "a4c9e732bd1f4868a26e5c9017fb83d2"
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
urls = [e.text for e in ET.fromstring(sitemap).findall("s:url/s:loc", NS)]
assert urls and len(set(urls)) == len(urls)
def path_for(url):
    u = urlsplit(url)
    assert u.scheme == "https" and u.netloc == HOST and not u.query and not u.fragment
    assert u.path == "/" or re.fullmatch(r"/(?:[a-z0-9-]+/)*[a-z0-9-]+\.html", u.path), url
    return "index.html" if u.path == "/" else u.path[1:]
paths = {u: path_for(u) for u in urls}
assert (ROOT / (KEY + ".txt")).read_text().strip() == KEY
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tokens = []
        self.canon = []
        self.noindex = False
        self.skip_script = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "link" and a.get("rel") == "canonical": self.canon.append(a.get("href"))
        if tag == "meta" and a.get("name", "").lower() == "robots" and "noindex" in a.get("content", "").lower(): self.noindex = True
        if tag == "script" and a.get("type") != "application/ld+json": self.skip_script = True
        if not self.skip_script:
            self.tokens.append(("start", tag, sorted(attrs)))
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)
    def handle_endtag(self, tag):
        if tag == "script" and self.skip_script:
            self.skip_script = False
            return
        if not self.skip_script: self.tokens.append(("end", tag))
    def handle_data(self, data):
        if not self.skip_script and data.strip():
            self.tokens.append(("text", " ".join(data.split())))
def parse(html):
    p = Page()
    p.feed(html)
    p.close()
    return p
local = {}
for url, path in paths.items():
    p = parse((ROOT / path).read_text(encoding="utf-8"))
    assert p.canon == [url] and not p.noindex, url
    local[url] = p.tokens
if "--dry-run" in sys.argv:
    print(f"Dry run: {len(urls)} canonical pages and local key validated; no network submission.")
    sys.exit(0)
assert os.environ.get("GITHUB_ACTIONS") == "true"
assert os.environ.get("GITHUB_REF") == "refs/heads/main"
assert os.environ.get("GITHUB_REPOSITORY") == "sebbiry/lejardindeden-alsace"
event = os.environ.get("GITHUB_EVENT_NAME")
assert event in ("push", "workflow_dispatch")
changed = list(urls)
if event == "push":
    before = os.environ.get("BEFORE_SHA", "")
    assert re.fullmatch(r"[a-f0-9]{40}", before) and before != "0"*40, "Use manual submission for initial branch."
    diff = subprocess.check_output(["git", "diff", "--name-only", before, "HEAD"], cwd=ROOT, text=True).splitlines()
    # CSS/assets changes may affect multiple pages, but do not imply changed SEO text.
    changed = [u for u in urls if paths[u] in diff]
    if KEY+".txt" in diff: changed = list(urls)
if not changed:
    print("No changed sitemap HTML pages; no submission.")
    sys.exit(0)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs): return None
def get(url):
    req = urllib.request.Request(url, headers={"User-Agent":"JardinEden-SEO-Verification/1.0", "Cache-Control":"no-cache"})
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=15) as res:
        assert res.status == 200 and "noindex" not in res.headers.get("X-Robots-Tag", "").lower(), url
        return res.read().decode("utf-8")
def verify_page(url):
    p = parse(get(url))
    assert p.canon == [url] and not p.noindex and p.tokens == local[url], "Live content differs: "+url
def verify():
    assert get(ORIGIN+"/"+KEY+".txt").strip() == KEY, "Public key missing"
    live = [e.text for e in ET.fromstring(get(ORIGIN+"/sitemap.xml")).findall("s:url/s:loc", NS)]
    assert live == urls, "Production sitemap differs"
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(verify_page, urls))
for attempt in range(10):
    try:
        verify()
        break
    except Exception as exc:
        print(f"Production verification {attempt+1}/10: {exc}", flush=True)
        if attempt == 9: raise
        time.sleep(25)
body = json.dumps({"host":HOST,"key":KEY,"keyLocation":ORIGIN+"/"+KEY+".txt","urlList":changed}).encode()
req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, headers={"Content-Type":"application/json; charset=utf-8"}, method="POST")
with urllib.request.urlopen(req, timeout=20) as res:
    assert res.status in (200, 202), res.status
    print(f"IndexNow accepted {len(changed)} URLs (HTTP {res.status}).")
