"""GitHub Actions client. Only an authenticated job on the default branch can get a change."""
import json, os, re, subprocess, sys, urllib.request
from pathlib import Path
from urllib.parse import urlencode

URL="https://gamewikihub-dispatch.guo-peiqing5421.workers.dev/v1/job"
AUD="gamewikihub-publisher-v1"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def request(url,bearer,body=None):
    req=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers={
      "Authorization":"Bearer "+bearer,"Content-Type":"application/json","User-Agent":"GameWikiHub-Publisher/1.0"})
    with urllib.request.build_opener(NoRedirect).open(req,timeout=35) as res:
        if res.status!=200 or res.geturl()!=url: raise ValueError()
        return json.loads(res.read(100_000))

def api(op,**extra):
    endpoint=os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]
    if not endpoint.startswith("https://"): raise ValueError()
    try:
        token=request(endpoint+("&" if "?" in endpoint else "?")+urlencode({"audience":AUD}),
                      os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"])["value"]
    except Exception as exc:
        print("::error::GitHub identity request failed "+type(exc).__name__)
        raise
    return request(URL,token,dict(op=op,**extra))

def main():
    folder=Path(os.environ["RUNNER_TEMP"])
    lease=folder/"gwh.lease"
    if sys.argv[1]=="take":
        data=api("take")
        if "payload" in data:
            if not re.fullmatch("[a-f0-9]{64}",data["id"]):raise ValueError()
            lease.write_text(data["id"])
            (folder/"item.json").write_text(json.dumps(data["payload"]),encoding="utf8")
            result="build"
        else:result="test" if data.get("test") else "idle"
        with open(os.environ["GITHUB_OUTPUT"],"a") as f:print("mode="+result,file=f)
        return
    if sys.argv[1]=="finish":
        if not lease.exists():
            if os.environ["PASSED"]=="success":
                api("ready" if os.environ["GITHUB_EVENT_NAME"]=="push" else "idle")
            return
        sha=subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()
        state="published" if os.environ["PASSED"]=="success" else (
            "uncertain" if (folder/"push-attempt").exists() else "held")
        api("finish",state=state,id=lease.read_text(),sha=sha)
        return
    raise ValueError()
if __name__=="__main__":
    try:main()
    except Exception as exc:
        stage=getattr(exc,"headers",{}).get("X-Check","handshake")
        if not re.fullmatch("[a-zA-Z_]{1,70}",stage):stage="check"
        print("::error::Publisher "+stage+" "+type(exc).__name__+" "+str(getattr(exc,"code","")))
        sys.exit("Publication handshake failed: "+type(exc).__name__+ " "+str(getattr(exc,"code","")))
