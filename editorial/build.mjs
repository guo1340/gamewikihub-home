import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g,"\n");
const outputs = new Map();
const games = {
  "project-zomboid":"Project Zomboid", "rimworld":"RimWorld", "dwarf-fortress":"Dwarf Fortress",
  "kenshi":"Kenshi", "caves-of-qud":"Caves of Qud", "foxhole":"Foxhole",
  "starsector":"Starsector", "mewgenics":"Mewgenics", "vintage-story":"Vintage Story", "steam":"Steam sales"
};
const origin = "https://gamewikihub.com";
const url = item => "/news/" + item.slug + "/";
const esc = text => String(text).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const pretty = day => new Date(day+"T00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const date = day => `<time datetime="${day}">${pretty(day)}</time>`;
const today = new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Shanghai"});
const news = ["news","history"].flatMap(name=>JSON.parse(read("editorial/"+name+".json")));
const slugs = new Set(), titles = new Set(), summaries = new Set();
function checkDay(d){
  assert(/^\d{4}-\d\d-\d\d$/.test(d) && d <= today && new Date(d).toISOString().startsWith(d), "Invalid or future date "+d);
}
function checkSource(value){
  const u = new URL(value);
  assert(u.protocol==="https:" && !u.username && !u.password && !/[<>\s"]/.test(value), "Bad URL "+value);
}
for(const n of news){
  for (const key of ["event","published","game","slug","title","kind","summary","impact","action","source","sourceName","guide","guideLabel"]){
    assert(typeof n[key]==="string" && n[key].trim(),n.slug+" missing "+key);
  }
  assert(Object.hasOwn(games,n.game) && ["Update","Community","Release","Sale","Deal"].includes(n.kind),n.slug);
  assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n.slug) && !slugs.has(n.slug) && !titles.has(n.title), "Duplicate or invalid story "+n.slug);
  assert(!summaries.has(n.summary) && new Set([n.summary,n.impact,n.action]).size===3,"Repeated story text");
  slugs.add(n.slug); titles.add(n.title); summaries.add(n.summary);
  checkDay(n.event); checkDay(n.published); checkDay(n.modified || n.published);
  assert(n.event<=n.published && (!n.modified || n.modified>=n.published), "Date order "+n.slug);
  checkSource(n.source);
  if(n.additionalSource) checkSource(n.additionalSource);
  assert(/^\/[a-z0-9][a-z0-9/-]*(#[a-z0-9-]+)?$/.test(n.guide), "Invalid guide path "+n.guide);
  const folder = n.game==="steam" ? "." : "../"+n.game+"-wiki";
  const guidePath=path.join(root,folder,n.guide.split("#")[0]);
  if(fs.existsSync(path.join(root,folder))) assert(fs.existsSync(guidePath+".html") || fs.existsSync(path.join(guidePath,"index.html")),"Missing guide "+guidePath);
  if(n.kind==="Sale" || n.kind==="Deal"){
    for (const d of [n.starts,n.ends]) assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(d) && Number.isFinite(Date.parse(d)), "Missing UTC sale dates");
    assert(Date.parse(n.ends)>Date.parse(n.starts));
  }
  if(n.kind==="Deal"){
    assert(new Date(Date.parse(n.checked)).toLocaleDateString("sv-SE",{timeZone:"Asia/Shanghai"})===n.published, "Publish deals only on the day checked");
    assert(n.region && /^[A-Z]{3}$/.test(n.currency) && Number.isFinite(n.price) && n.price>=0 && n.price<n.regular && Number.isFinite(n.regular));
    assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(n.checked) && Date.parse(n.checked)<=Date.now() && Date.parse(n.checked)>=Date.parse(n.starts) && Date.parse(n.checked)<Date.parse(n.ends));
    assert(new URL(n.source).hostname==="store.steampowered.com");
  }
}
news.sort((a,b)=>b.event.localeCompare(a.event) || b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));
const lastEdit = news.map(n=>n.modified||n.published).sort().at(-1);
const header = read("partials/header.html").replace('data-section-link="news"','data-section-link="news" class="active" aria-current="page"');
const footer = read("partials/footer.html");
const feed = '<link rel="alternate" type="application/rss+xml" title="GameWikiHub news" href="/news/feed.xml">';
const org = {"@type":"Organization",name:"GameWikiHub",url:origin+"/"};
function page(title, description, route, body, schema){
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | GameWikiHub</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${origin+route}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${origin+route}">
<meta property="og:type" content="${route==="/news/"?"website":"article"}">
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/css/style.css?v=20261217">
<link rel="stylesheet" href="/css/news.css?v=1">
${feed}
<script type="application/ld+json">${JSON.stringify({"@context":"https://schema.org",...schema}).replaceAll("<","\\u003c")}</script>
<script defer src="/js/news.js?v=1"></script>
</head><body class="press">
${header}
<main>${body}</main>
${footer}</body></html>
`;
}
function guide(n) {
  if (n.game === "steam") return origin + n.guide;
  const [route, fragment] = n.guide.split("#");
  const directory = route.endsWith("/") ? route : route + "/";
  return "https://" + (n.game === "rimworld" ? "colony" : n.game) + ".gamewikihub.com" + directory + (fragment ? "#" + fragment : "");
}
function timing(n){
  if(!["Sale","Deal"].includes(n.kind)) return "";
  const offer=n.kind==="Deal"?`<p>Observed in ${esc(n.region)} on ${esc(n.checked)} at ${esc(n.currency)} ${n.price} (regular ${n.regular}). Check the store for current pricing.</p>`:"";
  return `<div class="sale" data-start="${esc(n.starts)}" data-end="${esc(n.ends)}"><strong>Scheduled sale window</strong> · ${esc(n.starts.slice(0,16).replace("T"," "))} – ${esc(n.ends.slice(0,16).replace("T"," "))} UTC${offer}</div>`;
}
const byline = n=>`<span class="topic">${n.game==="steam"?"Steam":games[n.game]}</span> <span class="story-type">${esc(n.kind)}</span>`;
function story(n){
  const body=`<article class="reading">
<a class="back" href="/news/#${n.game}">← More from ${games[n.game]}</a>
<div class="byline">${byline(n)}</div>
<h1>${esc(n.title)}</h1>
<div class="dates">Event ${date(n.event)} <span>Published ${date(n.published)}</span>${n.modified?` <span>Updated ${date(n.modified)}</span>`:""}</div>
<p class="lead">${esc(n.summary)}</p>
${timing(n)}
<h2>What changes for players</h2><p>${esc(n.impact)}</p>
<h2>${n.kind==="Sale"||n.kind==="Deal"?"Before buying":"What to try"}</h2><p>${esc(n.action)}</p>
<a class="guide-link" href="${esc(guide(n))}">${esc(n.guideLabel)} →</a>
<footer>Source · <a href="${esc(n.source)}">${esc(n.sourceName)} ↗</a>${n.additionalSource?` · <a href="${esc(n.additionalSource)}">Follow-up ↗</a>`:""}<br>
GameWikiHub · <a href="/about#news-policy">Editorial policy</a> · <a href="mailto:contact@gamewikihub.com?subject=${encodeURIComponent("Correction for "+n.slug)}">Report a correction</a></footer>
</article><section class="more"><h2>More game news</h2>${news.filter(x=>x!==n).sort((a,b)=>Number(b.game===n.game)-Number(a.game===n.game)).slice(0,3).map(compact).join("")}</section>`;
  return page(n.title,n.summary,url(n),body,{"@type":"NewsArticle",headline:n.title,description:n.summary,author:org,publisher:org,datePublished:n.published,dateModified:n.modified||n.published,mainEntityOfPage:origin+url(n),citation:[n.source,n.additionalSource].filter(Boolean),articleBody:[n.summary,n.impact,n.action].join("\n\n")});
}
function compact(n){
  return `<a class="short-story" href="${url(n)}"><span>${games[n.game]} · ${date(n.event)}</span><strong>${esc(n.title)}</strong></a>`;
}
function row(n){
  return `<article class="dispatch" data-game="${n.game}" id="story-${n.slug}">
<div class="dateline">${date(n.event)}</div>
<div><div class="byline">${byline(n)}</div><h2><a href="${url(n)}">${esc(n.title)}</a></h2><p>${esc(n.summary)}</p>
<small>Published ${date(n.published)} · <a href="${esc(n.source)}">${esc(n.sourceName)} ↗</a></small></div>
<a class="go" href="${url(n)}" aria-label="Read ${esc(n.title)}">↗</a></article>`;
}
const available = Object.keys(games).filter(game=>news.some(n=>n.game===game));
const content = `<section class="mast">
<div class="flag">GameWikiHub &nbsp; / &nbsp; Field reports</div>
<h1>Game news</h1>
<p>Patch changes, releases and sales, with a practical next step for players.</p>
<a class="rss" href="/news/feed.xml">RSS feed ↗</a>
</section>
<section class="desk" aria-label="Browse the news">
<div class="filter" hidden>
<div class="categories"><a href="#all" data-filter="all">All news</a>${available.map(k=>`<a href="#${k}" data-filter="${k}">${games[k]}</a>`).join("")}</div>
<label class="query">Search news <input id="query" type="search" placeholder="Find a game or topic" autocomplete="off"></label>
</div>
<div class="archive-label"><strong id="count" aria-live="polite">${news.length} stories</strong><span>Sorted by event date · Publication dates shown separately</span></div>
${news.map(row).join("\n")}
<p id="empty" hidden>No stories match. <button type="button">Clear filters</button></p>
</section>
<div class="notice">Independent reporting and analysis · <a href="/about#news-policy">How we cover news and sales</a></div>`;
outputs.set("news/index.html",page("Game news, updates and sales","Follow release notes, practical guides and sale dates for nine strategy and survival games.","/news/",content,
  {"@type":"CollectionPage",name:"Game news",url:origin+"/news/",dateModified:lastEdit,mainEntity:{"@type":"ItemList",itemListElement:news.map((n,i)=>({"@type":"ListItem",position:i+1,name:n.title,url:origin+url(n)}))}}));
for(const n of news) outputs.set(url(n).slice(1)+"index.html",story(n));
const headlines = Object.fromEntries(available.map(key=>{
  const n=news.find(x=>x.game===key);
  return [key,{title:n.title,link:origin+url(n),event:n.event,published:n.published}];
}));
outputs.set("news/headlines.json",JSON.stringify(headlines,null,2)+"\n");
outputs.set("news/feed.xml",`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<title>GameWikiHub news</title><link>${origin}/news/</link><description>Independent updates for strategy and survival players.</description>
<atom:link href="${origin}/news/feed.xml" rel="self" type="application/rss+xml"/>
${[...news].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,40).map(n=>`<item><title>${esc(games[n.game]+" - "+n.title)}</title>
<link>${origin+url(n)}</link><guid>${origin+url(n)}</guid>
<dc:date>${n.published}</dc:date>
<description>${esc("Event "+pretty(n.event)+". "+n.summary+" "+n.impact)}</description></item>`).join("\n")}
</channel></rss>
`);
const home=read("index.html");
const zone=/<!-- news:start -->[\s\S]*?<!-- news:end -->/;
assert(zone.test(home),"Missing homepage news block");
const strip=`<!-- news:start -->
        <section class="news-strip" aria-label="Game news">
          <div class="strip-title"><h2>Latest news</h2><a href="/news/">All stories →</a></div>
          ${news.slice(0,3).map(compact).join("\n          ")}
        </section>
        <!-- news:end -->`;
// Keep navigation in the initial HTML, independent of redirect handling during rendering.
let homepage = home.replace(zone,()=>strip);
for (const part of ["sidebar-left-main", "sidebar-right-featured", "footer"]) {
  const start = `<!-- ${part}:start -->`, end = `<!-- ${part}:end -->`;
  const block = new RegExp(start + ".*?" + end, "gs");
  assert.equal(homepage.match(block)?.length, 1, "Expected one homepage block for " + part);
  homepage = homepage.replace(block, () => [start,read("partials/" + part + ".html").trim(),end].join("\n"));
}
assert(!homepage.includes("data-include="), "Homepage still depends on client-side navigation includes");
outputs.set("index.html",homepage);
// News rebuilds must preserve the dates of later, independently edited pages.
const homeModified = lastEdit > "2026-12-31" ? lastEdit : "2026-12-31";
const basePages = {"":homeModified,"best-survival-games-2026":"2026-12-17","rimworld-vs-dwarf-fortress":"2026-12-17","which-game-should-you-play-first":"2026-12-17","guide-planner":"2026-12-31",about:"2026-12-21",contact:"2026-12-17","privacy-policy":"2026-12-31","news/":lastEdit};
const paths = [...Object.entries(basePages), ...news.map(n=>[url(n).slice(1),n.modified||n.published])];
const sitemap=`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(([p,d])=>`  <url><loc>${origin}/${p}</loc><lastmod>${d}</lastmod></url>`).join("\n")}
</urlset>
`;
outputs.set("sitemap.xml",sitemap);
outputs.set("main.xml",sitemap);
for(const [name,html] of outputs){
  if(name.endsWith(".html")){
    assert(!/Before publishing|Lorem ipsum|>undefined</i.test(html),name);
    for(const [,href] of html.matchAll(/href="(\/[^"]*)"/g)){
      const ref=href.split(/[?#]/)[0];
      const file=ref.slice(1)+(ref.endsWith("/")?"index.html":"");
      if(!outputs.has(file))assert(fs.existsSync(path.join(root,file))||fs.existsSync(path.join(root,file+".html")),name+" missing "+ref);
    }
  }
}
for(const [name,value] of outputs){
  const dest=path.join(root,name);
  if(fs.existsSync(dest) && read(name)===value)continue;
  if(process.argv.includes("--check")) throw Error("Missing or stale output "+name);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,value);
}
console.log("Verified "+news.length+" stories covering "+available.length+" topics. Latest publication or edit "+lastEdit);
