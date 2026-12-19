"""Desktop Firefox smoke test. Only loopback fixtures, a fresh profile and Marionette."""
import json
import os
from pathlib import Path
import base64
import socket
import subprocess
import tempfile
import threading
import time
import zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'extension/manifest.json').read_text())
package = root / 'dist' / ('ChatNavigator-' + manifest['version'] + '.zip')


def receive():
    size = b''
    while True:
        b = stream.read(1)
        if not b:
            raise EOFError()
        if b == b':':
            break
        size += b
    return json.loads(stream.read(int(size)))


def call(name, **args):
    data = json.dumps([0, 1, name, args]).encode()
    sock.sendall(str(len(data)).encode() + b':' + data)
    _, _, error, result = receive()
    if error:
        raise RuntimeError(error)
    return result.get('value', result) if isinstance(result,dict) else result


def js(script, *args):
    return call("WebDriver:ExecuteScript", script=script, args=args,
                newSandbox=True, sandbox="default", line=1, filename="smoke")


def until(script, timeout=6):
    end = time.monotonic()+timeout
    while time.monotonic()<end:
        value = js(script)
        if value:
            return value
        time.sleep(.08)
    raise AssertionError(script)


def test(tmp):
    if not __debug__:
        raise RuntimeError("Smoke tests require Python assertions enabled")
    caps = call('WebDriver:NewSession', capabilities={'alwaysMatch':{}})
    print('Firefox', caps['capabilities']['browserVersion'], flush=True)
    ext_id = manifest["browser_specific_settings"]["gecko"]["id"]
    assert call("Addon:Install", path=str(package), temporary=True)==ext_id
    print('Production ZIP installed', flush=True)
    call("Addon:Uninstall", id=ext_id)
    # Test copy only. Bind a real adapter to localhost and open its shadow for assertions.
    fixture_package = tmp / 'smoke.zip'
    manifest["content_scripts"][0]["matches"]=["http://127.0.0.1/*"]
    with zipfile.ZipFile(package) as src, zipfile.ZipFile(fixture_package,'w') as dest:
        for name in src.namelist():
            data=src.read(name)
            if name=='manifest.json':
                data=json.dumps(manifest).encode()
            if name=='common.js':
                data+=b'\nCN.site=location.pathname.split("/")[2]; if(CN.site==="saved")CN.site="chatgpt.com";'
            if name=='panel.js':
                data=data.replace(b'"closed"',b'"open"')
            if name=='content.js':
                # Test-only trigger for popup commands. No website bridge ships.
                data+=b'''
                document.documentElement.dataset.fixturePrivate=String(browser.extension.inIncognitoContext);
                document.addEventListener("fixture-opt-in",async()=>{
                    await browser.runtime.sendMessage({type:"retention",days:1});
                    document.documentElement.dataset.ready="yes";
                });
                document.addEventListener("fixture-clear",async()=>{
                    await browser.runtime.sendMessage({type:"clear"});
                    document.documentElement.dataset.cleared="yes";
                });
                document.addEventListener("fixture-count",async()=>{
                    const info=await browser.runtime.sendMessage({type:"status"});
                    document.documentElement.dataset.count=info.count;
                });'''
            dest.writestr(name,data)
    assert call("Addon:Install",path=str(fixture_package),temporary=True,allowPrivateBrowsing=True)==ext_id
    web = tmp / 'www'
    web.mkdir()
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(web)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    fixtures={
        "gemini.google.com":('<user-query>','</user-query>','model-response'),
        "perplexity.ai":('<h1 class="group/query">','</h1>','div class="prose"'),
        "claude.ai":('<div data-testid="user-message">','</div>','div data-testid="ai-message"'),
        "grok.com":('<div class="user-message">','</div>','div class="assistant-message"'),
        "chatgpt.com":('<article data-message-author-role="user">','</article>','div data-message-author-role="assistant"')
    }
    prefix='const s=document.getElementById("chatnavigator-outline")?.shadowRoot;'
    for site,(opening,closing,answer) in fixtures.items():
        folder=web/'c'/site
        folder.mkdir(parents=True)
        (folder/'index.html').write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src &apos;none&apos;; style-src-elem &apos;none&apos;"><main style="height:420px;overflow:auto">'+''.join(
            f'<section data-message-id="turn{i}" style="height:220px">{opening}Test {i}{closing}<{answer}>Result {i}</{answer.split()[0]}></section>'
            for i in range(30))+'</main>')
        call('WebDriver:Navigate',url=f'http://127.0.0.1:{server.server_port}/c/{site}/')
        until(prefix+'return s?.querySelector("output")?.textContent==="30 / 30"')
        assert js(prefix+'return getComputedStyle(s.querySelector("section")).position')=="fixed"
        if site=="chatgpt.com" and os.getenv("SCREENSHOT"):
            Path(os.environ["SCREENSHOT"]).write_bytes(base64.b64decode(call("WebDriver:TakeScreenshot",full=False)))
        assert js(prefix+'return s.querySelectorAll(".entry").length')<30
        js(prefix+'''const q=s.querySelector("input");q.value="REsult 29";q.dispatchEvent(new Event("input"));''')
        until(prefix+'return s.querySelector("output").textContent==="1 / 30"')
        js(prefix+'s.querySelector(".jump").click()')
        until(prefix+'return s.querySelector(".status").textContent==="Prompt located"')
        assert js('return document.querySelector("main").scrollTop')>5000
        # Select a neighboring prompt while the outer document is scrollable.
        # Neither the page nor the conversation should jump up to the start.
        js(prefix+'''const main=document.querySelector("main");
            document.body.style.cssText="padding:180px 0 1200px";
            window.scrollTo(0,150);
            const rect=main.children[15].firstElementChild.getBoundingClientRect();
            const center=main.scrollTop + rect.top - main.getBoundingClientRect().top
                - (main.clientHeight-rect.height)/2;
            main.dataset.center=center;
            main.scrollTop=Math.round(center)-100;
            const q=s.querySelector("input");q.value="Result 15";q.dispatchEvent(new Event("input"));''')
        until(prefix+'return s.querySelector(".jump").textContent.includes("Test 15")')
        js(prefix+'''const main=document.querySelector("main");
            main.dataset.low=main.scrollTop;
            main.addEventListener("scroll",()=>{main.dataset.low=Math.min(+main.dataset.low,main.scrollTop)});
            s.querySelector(".jump").click();''')
        until(prefix+'return s.querySelector(".status").textContent==="Prompt located"')
        assert js('''const main=document.querySelector("main");
            const center=Math.round(+main.dataset.center);
            return scrollY===150 && +main.dataset.low===center-100 &&
                Math.abs(main.scrollTop-center)<=1''')
        js('document.body.style.cssText="";window.scrollTo(0,0)')
        print(site,'search, nested and adjacent jumps OK',flush=True)
    js(prefix+'''const q=s.querySelector("input");q.value="";q.dispatchEvent(new Event("input"));
        q.focus();q.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true}));''')
    until(prefix+'return s.activeElement?.className==="jump"')
    js('document.querySelector("main section div").firstChild.appendData(" streamed")')
    time.sleep(.35)
    assert js(prefix+'return s.activeElement?.className')=="jump"
    print("Keyboard navigation and focus during streaming OK")
    js(prefix+'s.querySelector("footer button").click()')
    time.sleep(.25)
    js('window.dispatchEvent(new Event("wheel"))')
    until(prefix+'return s.querySelector(".status").textContent.includes("Stopped")')
    js('history.pushState({},"","/c/new");document.querySelector("main").replaceChildren()')
    until(prefix+'return s.querySelector("output").textContent==="0 / 0"')
    print("Interruption and SPA cleanup OK")
    # Recycle a small window of keyed turns. Repeat prompt text across the window.
    js('''const main=document.querySelector("main");
        const pool=document.createElement("div");
        pool.style.cssText="position:relative;height:2400px";
        main.replaceChildren(pool);
        main.scrollTop=0;
        function render(){
          let first=Math.max(0,Math.floor(main.scrollTop/120)-1);
          pool.replaceChildren();
          for(let i=first;i<Math.min(20,first+7);i++){
            const a=document.createElement("article");a.dataset.turnKey="k"+i;
            a.style.cssText="position:absolute;top:"+i*120+"px";
            a.dataset.messageAuthorRole="user";a.textContent="Repeated "+(i%2);
            pool.append(a);
          }
        }
        main.onscroll=render;render();''')
    until(prefix+'return s.querySelector("output").textContent==="7 / 7"')
    # Move the window down and back without scanning. The next unmounted
    # prompt below the window has been indexed but has no scan offset.
    for pos,count in [(600,11),(960,14),(600,14)]:
        js('document.querySelector("main").scrollTop=arguments[0]',pos)
        until(prefix+f'return s.querySelector("output").textContent==="{count} / {count}"')
        time.sleep(.32)
    js(prefix+'s.querySelector(".list").scrollTop=9999;')
    until(prefix+'''return !!s.querySelector('[data-pos="11"]')''')
    js(prefix+'''const main=document.querySelector("main");
        main.dataset.min=main.scrollTop;
        main.addEventListener("scroll",()=>{main.dataset.min=Math.min(+main.dataset.min,main.scrollTop)});
        s.querySelector('[data-pos="11"] .jump').click();''')
    until(prefix+'return s.querySelector(".status").textContent==="Prompt located"',10)
    low=js('return +document.querySelector("main").dataset.min')
    print("Downward virtual jump from 600, lowest offset",low,flush=True)
    assert low>=600
    assert js('return document.querySelector("main").scrollTop')>900
    js('document.querySelector("main").scrollTop=0')
    time.sleep(.4)
    js(prefix+'s.querySelector("footer button").click()')
    until(prefix+'return s.querySelector("output").textContent==="20 / 20" && s.querySelector("footer button").textContent==="Scan chat"',12)
    until('return document.querySelector("main").scrollTop===0')
    js(prefix+'s.querySelector(".list").scrollTop=9999;')
    until(prefix+'return !!s.querySelector(\'[data-pos="19"]\')')
    js(prefix+'s.querySelector(\'[data-pos="19"] .jump\').click()')
    until(prefix+'return s.querySelector(".status").textContent==="Prompt located"',10)
    assert js('return document.querySelector("main").scrollTop')>1600
    print('Virtual scan, restoration and remount OK')
    js(prefix+'s.querySelector("header button").click();s.querySelector(".colors button:nth-child(2)").click()')
    until(prefix+'return s.querySelector("section").style.getPropertyValue("--accent")==="#2365CA"')
    js(prefix+'s.querySelector("header button").click();s.querySelector("header button:last-child").click()')
    until(prefix+'return s.querySelector(".pill button")?.hidden===false')
    js(prefix+'s.querySelector(".pill button").click()')
    until(prefix+'return s.querySelector("section").getBoundingClientRect().width>240')
    print("Panel preferences, collapse and expand OK")
    js('''const nav=document.createElement("nav");
        nav.dataset.accountId="account-test";nav.dataset.testid="user-menu";
        const link=document.createElement("a");link.href=location.href;nav.append(link);
        document.body.append(nav);''')
    time.sleep(.3)
    # Account switches quarantine the outgoing DOM until new nodes mount.
    until(prefix+'return s.querySelector("output").textContent==="0 / 0"')
    js('document.querySelector("main").onscroll()')
    until(prefix+'return !!s.querySelector(".entry")')
    js('document.dispatchEvent(new Event("fixture-opt-in"))')
    until('return document.documentElement.dataset.ready==="yes"')
    until('document.dispatchEvent(new Event("fixture-count"));return document.documentElement.dataset.count==="1"')
    # A second normal tab and a private window see the same synthetic identity.
    # The site state is fully present before the extension mounts.
    private_fixture=web/'c'/'saved'
    private_fixture.mkdir()
    (private_fixture/'index.html').write_text(
        '<!doctype html><header data-testid="user-menu" data-account-id="test-user"></header>'
        '<nav><a href="/c/saved/">saved</a></nav>'
        '<main><article data-message-id="one" data-user-message-bubble>fixture prompt</article></main>')
    original=call("WebDriver:GetWindowHandle")
    saved_url=f'http://127.0.0.1:{server.server_port}/c/saved/'
    def check_count(expected):
        js('delete document.documentElement.dataset.count;document.dispatchEvent(new Event("fixture-count"))')
        until('return document.documentElement.dataset.count==="'+str(expected)+'"')
    for private in (True,False):
        other=call("WebDriver:NewWindow",type="window" if private else "tab",private=private,focus=True)
        call("WebDriver:SwitchToWindow",handle=other["handle"])
        call("WebDriver:Navigate",url=saved_url)
        until(prefix+'return s?.querySelector("output")?.textContent==="1 / 1"')
        assert js("return document.documentElement.dataset.fixturePrivate") == str(private).lower()
        time.sleep(1.8)
        check_count(1 if private else 2)
        call("WebDriver:Navigate",url="about:blank")
        call("WebDriver:CloseWindow")
        call("WebDriver:SwitchToWindow",handle=original)
    check_count(2)
    print("Separate normal tab saved, private window did not persist OK")
    js('document.dispatchEvent(new Event("fixture-clear"))')
    until('return document.documentElement.dataset.cleared==="yes"')
    time.sleep(1.6)
    until('document.dispatchEvent(new Event("fixture-count"));return document.documentElement.dataset.count==="0"')
    print("Opt-in cache and cross-context clear OK")
    js(prefix+'s.querySelector("footer button").click()')
    until(prefix+'return s.querySelector("footer button").textContent==="Cancel"')
    js('history.pushState({},"","/c/replaced");document.querySelector("main").replaceChildren()')
    until(prefix+'return s.querySelector("output").textContent==="0 / 0" && s.querySelector("footer button").textContent==="Scan chat"')
    print("Route switch during active scan OK")
    call("Addon:Uninstall", id=ext_id)
    until(prefix+'return !s || getComputedStyle(s.querySelector("section")).display==="none"')
    print("Extension unload hides stale UI OK")
    assert call("Addon:Install",path=str(fixture_package),temporary=True)==ext_id
    call('WebDriver:Navigate',url=saved_url)
    until(prefix+'return s?.querySelector("output")?.textContent==="1 / 1"')
    call("WebDriver:Refresh")
    until(prefix+'return s?.querySelector("output")?.textContent==="1 / 1"')
    assert js('return document.querySelectorAll("#chatnavigator-outline").length')==1
    call("Addon:Uninstall",id=ext_id)
    print("Reinstall and tab reload OK")
    server.shutdown()


with tempfile.TemporaryDirectory() as directory:
    temp=Path(directory)
    profile=temp/'profile'
    profile.mkdir()
    with socket.socket() as port_picker:
        port_picker.bind(('127.0.0.1',0))
        port=port_picker.getsockname()[1]
    (profile/'user.js').write_text(f'user_pref("marionette.port", {port});\n'
        'user_pref("browser.shell.checkDefaultBrowser", false);\n'
        'user_pref("browser.startup.page", 0);\n')
    proc=subprocess.Popen([os.environ.get("FIREFOX","firefox"),'-headless','-no-remote',
        '-profile',str(profile),'-marionette','about:blank'],env={**os.environ,"HOME":directory,"MOZ_HEADLESS":"1"})
    try:
        for _ in range(150):
            try:
                sock=socket.create_connection(('127.0.0.1',port),timeout=45)
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError('Marionette did not start')
        stream=sock.makefile("rb")
        assert receive()['marionetteProtocol']==3
        test(temp)
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)
