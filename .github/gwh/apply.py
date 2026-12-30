"""Stage a single trusted broker envelope. Suppress untrusted stdout, HTML and model output."""
import datetime as dt
import hashlib, html, json, mimetypes, os, re, shutil, subprocess, sys
from pathlib import Path
import urllib.request
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET

ROOT=Path.cwd()
HUB="https://gamewikihub.com"
SITES={"project-zomboid":"projectzomboid.com","rimworld":"ludeon.com","dwarf-fortress":"www.bay12games.com",
       "kenshi":"steamcommunity.com","caves-of-qud":"steamcommunity.com","mewgenics":"steamcommunity.com",
       "foxhole":"www.foxholegame.com","starsector":"fractalsoftworks.com","vintage-story":"www.vintagestory.at"}
WIKIS=dict(zip(SITES,["pzwiki.net","rimworldwiki.com","dwarffortresswiki.org","kenshi.fandom.com",
                      "wiki.cavesofqud.com","mewgenics.wiki.gg","foxhole.wiki.gg","starsector.wiki.gg",
                      "wiki.vintagestory.at"]))
STEAM={"kenshi":"233860","caves-of-qud":"333640","mewgenics":"686060"}
NEWS_FILES={"editorial/news.json","index.html","news/index.html","news/feed.xml","news/headlines.json","main.xml","sitemap.xml"}

class Hold(Exception): pass

def need(ok,reason):
    if not ok:raise Hold(reason)

def command(*args):
    result=subprocess.run(args,capture_output=True,timeout=150)
    need(result.returncode==0,"command failed: "+("git" if args[0]=="git" else args[1]))
    return result.stdout.decode("utf8").replace("\r\n","\n")

def git(*args):
    return command("git",*args)

def read(name):
    file=Path(name)
    need(file.resolve()==ROOT/file and file.is_file(),"unsafe or missing file")
    return file.read_bytes().decode("utf8").replace("\r\n","\n")

def digest(text):
    return hashlib.sha256(text.encode("utf8")).hexdigest()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def fetch(url):
    req=urllib.request.Request(url,headers={"User-Agent":"GameWikiHub-Release/1.0","Cache-Control":"no-cache"})
    with urllib.request.build_opener(NoRedirect).open(req,timeout=15) as res:
        need(res.status==200 and res.geturl()==url,"unexpected redirect")
        need(not re.search(r'noindex|\bnone\b',','.join(res.headers.get_all("X-Robots-Tag",[])),re.I),"robots header")
        raw=res.read(4_000_001)
        need(len(raw)<=4_000_000,"response too large")
        return raw.decode("utf8").replace("\r\n","\n")

def canonical(body,url):
    canon=re.findall(r"""<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)""",body,re.I)
    need(canon==[url] and not re.search(r'<meta\b[^>]*noindex',body,re.I),"noncanonical or noindex")

def site_for(job):
    if job["kind"]=="news":return HUB,"gamewikihub-home","main"
    need(job["kind"]=="guide","unknown job")
    for game in SITES:
        origin="https://"+('colony' if game=='rimworld' else game)+".gamewikihub.com"
        if re.fullmatch(re.escape(origin)+r"/(?:[a-z0-9-]+/)+",job["url"]):
            return origin,game+"-wiki","master"
    raise Hold("unsafe wiki URL")

def guard(job):
    origin,repo,branch=site_for(job)
    need(os.environ.get("GITHUB_REPOSITORY")=="guo1340/"+repo,"repository mismatch")
    need(os.environ.get("GITHUB_REF")=="refs/heads/"+branch and git("branch","--show-current").strip()==branch,
         "branch mismatch")
    need(not git("status","--porcelain","--untracked-files=all"),"checkout not clean")
    return origin

def changes():
    return set(git("diff","--name-only","HEAD").splitlines())|set(git("ls-files","--others","--exclude-standard").splitlines())

def source_url(site,url,news):
    u=urlsplit(url)
    allowed={SITES[site]} if news else {WIKIS[site]}
    if not news:
        if site=="kenshi":allowed.add("kenshi.wiki")
        if site in ("foxhole","project-zomboid","rimworld","vintage-story"):allowed.add(SITES[site])
    need(u.scheme=="https" and u.netloc in allowed and u.path.startswith("/") and
         not re.search(r'[\s<>"\\\x00-\x1f]',url) and len(url)<=700,"untrusted source")
    if news and site in STEAM:
        need(re.fullmatch("/games/"+STEAM[site]+"/announcements/detail/[0-9]+/?",u.path),"wrong game")
    if news and site=="dwarf-fortress":
        need(u.path=="/dwarves/" and re.fullmatch(r"\d{4}-\d\d-\d\d",u.fragment),"missing Bay 12 date")

def news(job):
    n=job["item"]
    keys="game slug event published kind title summary impact action source sourceName guide guideLabel".split()
    need(set(n)==set(keys) and all(isinstance(v,str) and 0<len(v)<=900 and v==v.strip() and
         not re.search(r'[<>\x00-\x1f]',v) for v in n.values()),"unsafe article")
    game=n["game"]
    today=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    need(game in SITES and n["kind"]=="Update" and n["published"]==today.isoformat() and
         dt.timedelta()<=today-dt.date.fromisoformat(n["event"])<=dt.timedelta(days=4),"wrong game or date")
    need(re.fullmatch(game+"-"+n["event"]+"-[a-f0-9]{12}",n["slug"]),"bad slug")
    need(re.fullmatch(r"/(?:[a-z0-9-]+/)+",n["guide"]),"bad guide path")
    source_url(game,n["source"],True)
    guide="https://"+('colony' if game=='rimworld' else game)+".gamewikihub.com"+n["guide"]
    canonical(fetch(guide),guide)
    file=Path("editorial/news.json")
    rows=json.loads(read(file))
    previous=rows+json.loads(read("editorial/history.json"))
    for old in previous:
        need(n["source"] not in (old["source"],old.get("additionalSource")) and
             (old["game"],old["event"])!=(game,n["event"]) and old["title"].casefold()!=n["title"].casefold(),
             "possible duplicate")
    file.write_bytes((json.dumps(rows+[n],ensure_ascii=False,indent=2)+"\n").encode())
    command("node","editorial/build.mjs")
    command(sys.executable,"editorial/verify.py","--pending")
    target="news/"+n["slug"]+"/index.html"
    need(not git("ls-files","--",target),"existing route")
    files=changes()
    allowed=NEWS_FILES|{"news/"+old["slug"]+"/index.html" for old in previous}|{target}
    need({target,"editorial/news.json","news/index.html","news/feed.xml","sitemap.xml","main.xml"}<=files<=allowed,
         "unexpected news output")
    for f in files-NEWS_FILES-{target}:
        section=r'<section class="more">.*?</section>'
        need(re.sub(section,"",read(f),flags=re.S)==re.sub(section,"",git("show","HEAD:"+f),flags=re.S),
             "changed an archived story")
    zone=r'<!-- news:start -->.*?<!-- news:end -->'
    need(re.sub(zone,"",read("index.html"),flags=re.S)==re.sub(zone,"",git("show","HEAD:index.html"),flags=re.S),
         "changed homepage outside news")
    return files,target,n["title"]

def guide(job):
    url=job["url"]
    game='rimworld' if urlsplit(url).hostname=='colony.gamewikihub.com' else urlsplit(url).hostname.split('.')[0]
    source_url(game,job["source"],False)
    need(24<=len(job["quote"])<=400,"missing evidence")
    source=job["source"]
    need(re.fullmatch(r"https://[a-z0-9.-]+/[a-zA-Z0-9_./-]+",source) and ".." not in source and len(source)<=220,"unsafe citation")
    evidence=re.sub(r"<(script|style|nav|footer|aside|noscript|template|form)\b[^>]*>.*?</\1>", " ",fetch(source),flags=re.S|re.I)
    evidence=" ".join(html.unescape(re.sub(r"<[^>]*>"," ",evidence)).split())
    need(job["quote"] in evidence,"source quote unavailable")
    target=urlsplit(url).path.lstrip("/")+"index.html"
    need(url in {x.text for x in ET.fromstring(read("sitemap.xml")).findall(".//{*}loc")},"not in sitemap")
    old=read(target)
    need(digest(old)==job["sha256"],"page hash mismatch")
    before,after=job["before"],job["after"]
    need(before!=after and all(re.fullmatch(r"[A-Za-z][A-Za-z ',.?!-]{32,279}",s) for s in (before,after)),
         "not plain editorial prose")
    pattern=r"(<p(?:\s[^>]*)?>)"+re.escape(before)+r"(</p>)"
    citation=""
    if not re.search(r"""<a\b[^>]*\shref=["']"""+re.escape(source)+r"""(?:#[^"']*)?["']""",old,re.I):
        need(game in ("rimworld","dwarf-fortress","vintage-story","caves-of-qud","starsector"),"manual citation required")
        citation=' <a href="'+source+'" rel="noopener noreferrer">Source</a>'
    expected,num=re.subn(pattern,lambda m:m[1]+after+citation+m[2],old)
    need(num==1 and old.count(before)==1,"not a unique paragraph")
    matches=[]
    for file in Path("js/data").glob("*.js"):
        if file.name in ("search-index.js","core.js"):continue
        data=read(file)
        if before in data:
            need(data.count(before)==1,"ambiguous source")
            matches.append((file,data))
    need(len(matches)==1,"no unique source")
    file,data=matches[0]
    strings=re.finditer(r'"(?:[^"\\]|\\.)*"',data)
    need(any(before in json.loads(m[0]) for m in strings if before in m[0]),"not a data literal")
    if citation:
        need(file.name=="pages.js" and "<p>"+before+"</p>" in data,"not HTML body")
    replacement=json.dumps(after+citation,ensure_ascii=False)[1:-1]
    file.write_bytes(data.replace(before,replacement).encode())
    command("node","build.js")
    need(read(target)==expected,"rendered delta differs from the proposed paragraph")
    files={target,file.as_posix()}
    need(changes()==files,"unexpected generated changes")
    return files,target,after

def local_path(url):
    path=urlsplit(url).path.lstrip("/")
    if not path or path.endswith("/"):path+="index.html"
    for f in (Path(path),Path(path+".html"),Path(path)/"index.html"):
        if f.is_file() and f.resolve()==ROOT/f and not any(p.startswith(".") for p in f.parts):
            return f
    return None

def links(origin,files):
    for name in files:
        if not name.endswith("index.html"):continue
        url=origin+"/"+name.removesuffix("index.html")
        doc=read(name)
        canonical(doc,url)
        for href in re.findall(r"""<a\s[^>]*?\bhref=["']([^"']+)""",doc,re.I):
            resolved=urljoin(url,html.unescape(href))
            if urlsplit(resolved).netloc==urlsplit(origin).netloc:
                need(local_path(resolved),"internal link has no target")

def browser(origin,target,text,job):
    from playwright.sync_api import sync_playwright,expect
    exe=os.getenv("PLAYWRIGHT_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    url=origin+"/"+target.removesuffix("index.html")
    def local(route):
        request=route.request.url
        if urlsplit(request).netloc!=urlsplit(origin).netloc:return route.abort()
        file=local_path(request)
        if not file:return route.abort()
        mime=mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
        return route.fulfill(status=200,body=file.read_bytes(),content_type=mime)
    with sync_playwright() as pw:
        chrome=pw.chromium.launch(executable_path=exe,headless=True)
        for width,js in [(390,True),(1360,True),(320,False)]:
            page=chrome.new_page(viewport={"width":width,"height":900},java_script_enabled=js,service_workers="block")
            page.set_default_timeout(6000)
            page.route("**/*",local)
            errors=[]
            page.on("pageerror",lambda e:errors.append(True))
            page.goto(url,wait_until="load")
            expect(page.locator("h1")).to_have_count(1)
            expect(page.locator("main")).to_contain_text(text)
            need(page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),"layout overflow")
            if job["kind"]=="news":
                page.goto(HUB+"/news/")
                if js:
                    game=job["item"]["game"]
                    page.locator('[data-filter="'+game+'"]').click()
                    expect(page.locator('.dispatch:visible:not([data-game="'+game+'"])')).to_have_count(0)
                expect(page.locator("#story-"+job["item"]["slug"])).to_be_visible()
            need(not errors,"page exception")
            page.close()
        chrome.close()

def stage(job):
    origin=guard(job)
    files,target,text=news(job) if job["kind"]=="news" else guide(job)
    links(origin,files)
    browser(origin,target,text,job)
    need(changes()==files,"unexpected modifications")
    git("add","--",*sorted(files))
    git("diff","--cached","--check")
    need(set(git("diff","--cached","--name-only").splitlines())==files,"incomplete staging")
    if job["kind"]=="news":command(sys.executable,"editorial/verify.py","--pending")
    need(not git("diff","--name-only"),"unstaged changes")
    print("Validated and staged",len(files),"files")

def cli(handler):
    try:
        handler(json.loads(Path(sys.argv[1]).read_bytes()))
    except Hold as exc:
        sys.exit("Release held: "+str(exc))
    except Exception as exc:
        sys.exit("Release held at "+type(exc).__name__)

if __name__=="__main__":cli(stage)