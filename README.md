# GameWikiHub

The public hub is a static website with prebuilt editorial pages. See [the daily publishing procedure](editorial/WORKFLOW.md) for the reporting rules and source list.

## Build and preview

Run these commands from this repository. No third-party packages are required.

~~~powershell
node editorial/build.mjs
python editorial/verify.py
python -m http.server 6189 --bind 127.0.0.1
~~~

Open [the local news archive](http://127.0.0.1:6189/news/). The production host also serves extensionless URLs for root HTML files. Python's simple local server needs the .html extension for those pages.

## Editing

- Edit editorial/news.json for future news. The launch archive is in editorial/history.json.
- The generator produces the news directory, RSS feed, homepage news block and root sitemaps. Do not hand-edit generated content.
- The nine game homepages link to their own archive filters. Their optional js/hub-news.js reads the same public news/headlines.json.
- The hub homepage is the only route that initializes ads. Asset exclusions live in .assetsignore and the public headline feed's CORS rule lives in _headers.
- Run python editorial/verify.py --pending for new daily batches on top of the checked-in archive.
