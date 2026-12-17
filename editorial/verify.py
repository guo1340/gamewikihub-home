"""Run from any folder. Use --pending before staging daily additions to the news archive."""
from pathlib import Path
import datetime as dt
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat()
def read(file):
    return (ROOT / file).read_text(encoding="utf8")
def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, encoding="utf8")
def require(ok, msg):
    if not ok:
        raise SystemExit(msg)
def key(item):
    return item["slug"]
subprocess.run(["node","editorial/build.mjs","--check"], cwd=ROOT,check=True)
stories = json.loads(read('editorial/news.json')) + json.loads(read('editorial/history.json'))
paths = set()
for item in stories:
    route = 'news/' + key(item) + '/'
    link = "https://gamewikihub.com/" + route
    paths.add(link)
    doc=read(route+'index.html')
    ld=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',doc).group(1))
    require(ld['mainEntityOfPage']==link and ld['datePublished']==item['published'] and ld['citation'][0]==item['source'],link)
    require(ld["articleBody"].strip() and doc.count('<h1>')==1 and '/'+route in read("news/index.html"),link)
    if item["kind"] in ("Deal","Sale"):
        require(item["game"]=="steam","Keep store events in the Steam archive")
    if '#' in item['guide']:
        guide,anchor=item["guide"].split('#')
        game=ROOT.parent / (item['game']+'-wiki')
        if game.exists():
            target=game/guide.strip('/')/'index.html'
            require('id="'+anchor+'"' in target.read_text(encoding="utf8"), "Missing guide anchor "+item['guide'])
sitemap={n.text for n in ET.fromstring(read('sitemap.xml')).findall('.//{*}loc')}
require(paths <= sitemap and "https://gamewikihub.com/news/" in sitemap, "Sitemap missing news URLs")
require(set(p.parent.name for p in (ROOT/'news').glob("*/index.html"))==set(map(key,stories)),"Untracked article directory")
rss=ET.fromstring(read("news/feed.xml")).findall("./channel/item")
require(len(rss)==min(40,len(stories)) and all(r.findtext("link") in paths for r in rss),"Bad RSS")
headlines=json.loads(read("news/headlines.json"))
require(len(headlines)==10 and all(h['link'] in paths for h in headlines.values()),"Missing game headline")
if '--pending' in sys.argv:
    require(git("branch","--show-current").strip()=="main","Expected hub main branch")
    original={key(s):s for s in json.loads(git("show","HEAD:editorial/news.json"))}
    current={key(s):s for s in json.loads(read("editorial/news.json"))}
    require(original.items() <= current.items(),"Daily news runs only append. Review a correction separately.")
    new=current.keys()-original.keys()
    require(1<=len(new)<=3,"Expected 1 to 3 new stories")
    sources={s['source'] for s in stories if key(s) not in new}
    for slug in new:
        item=current[slug]
        require(item["published"]==today and not item.get("modified"),"Invalid publication date "+slug)
        require(item["source"] not in sources,"Source already covered "+slug)
        sources.add(item["source"])
        if item["kind"]=="Deal":
            require(dt.datetime.fromisoformat(item["ends"])>dt.datetime.now(dt.timezone.utc),"Deal has ended")
    allowed={"editorial/news.json","index.html","news/index.html","news/headlines.json","news/feed.xml","main.xml","sitemap.xml"}
    allowed.update("news/"+key(s)+"/index.html" for s in stories)
    changed=set(git("diff","--name-only","HEAD").splitlines())|set(git("ls-files","--others","--exclude-standard").splitlines())
    require(changed<=allowed,"Unexpected files "+str(changed-allowed))
    print("Today's additions",sorted(new))
print("Verified article metadata, internal links, archive, feed, sitemap and headlines.")
