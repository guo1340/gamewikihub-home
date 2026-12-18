"""Require exact public rollout, with bounded retries for propagation."""
import sys,time,re
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode=True
from apply import guard,git,read,fetch,canonical,need,cli,NEWS_FILES,site_for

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
            return body==read(name)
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