"""Require exact public rollout, with bounded retries for propagation."""
import sys,time,re
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode=True
from apply import guard,git,read,fetch,canonical,need,cli,NEWS_FILES,digest

# Known public Cloudflare challenge and beacon fingerprints from the accuracy
# workflow. Only normalize ephemeral IDs in the exact injected script pair.
TAGS={"fb1176432fc11a9c302660a6adf38aa4aa81a03714b490ea8876efc221147953",
      "07c6a9acaef4b988053ac6815739c63769819f3b04075c4529271c6e7638daee"}

def matches(local,live):
    if local==live:return True
    prefix,closing,tail=local.rpartition("</body>")
    if not closing or not prefix or not live.startswith(prefix) or not live.endswith(closing+tail):return False
    inserted=live[len(prefix):-len(closing+tail)]
    tags=re.findall(r'<script(?: [^>]*)?>.*?</script>',inserted,re.S)
    if len(tags)!=2 or inserted not in (tags[0]+'\n'+tags[1],tags[0]+tags[1]+'\n'):return False
    hashes=set()
    count=0
    for tag in tags:
        m=re.search(r"window\.__CF\$cv\$params=\{r:'([a-f0-9]{16})',t:'[0-9A-Za-z+/]{14}=='\}",tag)
        if m:
            if tag.count(m[1])!=2 or '?ray='+m[1] not in tag:return False
            tag=tag.replace(m[0],'window.__CF$cv$params={}').replace(m[1],'<ID>')
            count+=1
        hashes.add(digest(tag))
    return hashes==TAGS and count==1

def verify(job):
    origin=guard(job)
    revision=sys.argv[2] if len(sys.argv)>2 else "HEAD"
    need(re.fullmatch("HEAD|[0-9a-f]{40}",revision) and git("rev-parse",revision)==git("rev-parse","HEAD"),"revision mismatch")
    files=set(git("diff-tree","--no-commit-id","--name-only","-r","HEAD^","HEAD").splitlines())
    if job["kind"]=="news":
        target="news/"+job["item"]["slug"]+"/index.html"
        need(target in files and "editorial/news.json" in files,"missing news release")
        need(all(f in NEWS_FILES or re.fullmatch("news/[a-z0-9-]+/index.html",f) for f in files),"unexpected file")
        files.discard("editorial/news.json")
        files.update({"main.xml","sitemap.xml","news/index.html","news/headlines.json","news/feed.xml","index.html","js/news.js","css/news.css"})
    else:
        target=job["url"][len(origin)+1:]+"index.html"
        need(target in files and len(files)==2 and any(re.fullmatch("js/data/[a-zA-Z0-9-]+.js",f) for f in files),"missing guide release")
        files.update({"sitemap.xml","js/app.js","js/data.js"})
    def check(name):
        url=origin+"/"+name.removesuffix("index.html")
        try:
            body=fetch(url)
            if name.endswith(".html"):canonical(body,url)
            return matches(read(name),body) if name.endswith('.html') else body==read(name)
        except Exception:
            return False
    pending=sorted(files)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for delay in (0,10,20,35,50,60,70):
            time.sleep(delay)
            pending=[name for name,ok in zip(pending,pool.map(check,pending)) if not ok]
            if not pending:break
    need(not pending,"public rollout incomplete")
    print("Public revision confirmed across",len(files),"files")

if __name__=="__main__":cli(verify)
