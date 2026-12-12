import pathlib, threading, http.server, functools, json, re, time
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path.cwd()
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/move-planner/"
out=pathlib.Path("/tmp/move-v021");out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch()
    assert browser.version=="159.0.8154.6",browser.version
    ctx=browser.new_context(viewport={"width":360,"height":800},accept_downloads=True)
    page=ctx.new_page(); page.set_default_timeout(7000); errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:d.accept("Synthetic deferral") if d.type=="prompt" else d.accept())
    page.goto(url)
    expect(page.locator("#today h1")).to_be_visible()
    assert page.locator("main section").count()==5
    expect(page.get_by_text("135 min transfers",exact=True)).to_be_visible()
    def go(section):
        page.locator(f'a[href="#{section}"]').last.click()
        expect(page.locator("html")).not_to_have_class(re.compile("nav-motion"),timeout=3000)
        expect(page.locator(f'a[href="#{section}"]').last).to_have_attribute("aria-current","location")
        expect(page.locator(f"#{section}-title")).to_be_in_viewport()
    page.evaluate("window.samples=[];window.addEventListener('scroll',()=>samples.push(scrollY),{passive:true})")
    go("settings")
    assert page.evaluate("new Set(samples).size")>2,"Expected intermediate scroll positions"
    go("team");go("settings");page.go_back()
    expect(page.locator("#team-title")).to_be_in_viewport()
    expect(page.locator('a[href="#team"]')).to_have_attribute("aria-current","location")
    page.go_forward();expect(page.locator("#settings-title")).to_be_in_viewport()
    expect(page.locator('.settings-link')).to_have_attribute("aria-current","location")
    page.emulate_media(reduced_motion="reduce")
    go("today")
    assert page.evaluate("getComputedStyle(document.documentElement).scrollBehavior")=="auto"
    for width in [360,412,768,1280]:
        page.set_viewport_size({"width":width,"height":900})
        for section in ["today","team","tasks","later","settings"]:
            go(section)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,section)
            page.screenshot(path=str(out/f"{width}-{section}.png"))
    go("today")
    go("team")
    go("settings")
    page.go_back()
    expect(page.locator("#team-title")).to_be_in_viewport()
    page.go_forward()
    expect(page.locator("#settings-title")).to_be_in_viewport()
    page.get_by_label("Meeting minutes").fill("60")
    page.get_by_role("button",name="Apply session settings").click()
    expect(page.get_by_role("button",name="Apply session settings")).to_be_focused()
    expect(page.locator("#notice")).to_contain_text("Session settings updated")
    expect(page.get_by_text("120 min transfers",exact=True)).to_be_attached()
    go("tasks")
    expect(page.get_by_role("checkbox",name="Pack small items",exact=True)).to_be_disabled()
    page.emulate_media(reduced_motion="no-preference")
    row=page.locator('[data-task="setup"]')
    row.locator("summary").click()
    expect(row.locator("details")).to_have_attribute("open","")
    deadline=time.monotonic()+2
    while not page.evaluate("document.getAnimations().every(a=>a.playState!=='running')"):
        assert time.monotonic()<deadline,"Disclosure animation did not settle"
        time.sleep(.05)
    status=row.locator("select");status.focus()
    offset=row.evaluate("(e)=>e.getBoundingClientRect().top")
    status.select_option("done")
    expect(status).to_be_focused()
    expect(row.locator("details")).to_have_attribute("open","")
    assert abs(row.evaluate("(e)=>e.getBoundingClientRect().top")-offset)<5
    expect(page.get_by_role("progressbar",name="Session progress")).to_have_attribute("aria-valuenow","1")
    for title in ["Pack small items","Empty next cabinet","Transfer cabinet safely"]:
        page.get_by_role("checkbox",name=title,exact=True).check()
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_attached()
    page.reload()
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_attached()
    page.get_by_role("checkbox",name="Prepare boxes and clear route",exact=True).uncheck()
    expect(page.get_by_text("Shared work first",exact=True)).to_be_attached()
    go("settings")
    with page.expect_download() as d: page.get_by_role("button",name="Export JSON backup").click()
    ws=json.loads(pathlib.Path(d.value.path()).read_bytes())
    assert ws["schemaVersion"]==1
    f=page.locator("input[type=file]")
    f.set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b"{"})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.locator("#notice")).to_contain_text("Import rejected:",timeout=5000)
    assert json.loads(page.evaluate("localStorage.getItem('quick-deploy.move-planner.workspace.v1')"))==ws
    ws["planTitle"]="<img src=x onerror=alert(1)>"
    f.set_input_files({"name":"synthetic.json","mimeType":"application/json","buffer":json.dumps(ws).encode()})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.locator("#today h1")).to_have_text(ws["planTitle"])
    assert page.locator("img").count()==0
    page.evaluate("localStorage.setItem('synthetic-other-app','keep')")
    page.get_by_role("button",name="Reset to generic example").click()
    assert page.evaluate("localStorage.getItem('synthetic-other-app')")=="keep"
    assert page.evaluate("localStorage.getItem('quick-deploy.move-planner.workspace.v1')") is None
    page.evaluate("localStorage.setItem('quick-deploy.move-planner.workspace.v1','{')")
    page.reload()
    expect(page.locator("#version-label")).to_contain_text("Storage warning")
    go("settings")
    expect(page.locator("#settings-warning")).to_be_visible()
    page.get_by_role("checkbox",name="Prepare boxes and clear route",exact=True).check()
    assert page.evaluate("localStorage.getItem('quick-deploy.move-planner.workspace.v1')")=="{"
    go("settings")
    page.get_by_role("button",name="Reset to generic example").click()
    expect(page.locator("#version-label")).to_contain_text("V0.2.1")
    assert page.evaluate("localStorage.getItem('quick-deploy.move-planner.workspace.v1')") is None
    page.emulate_media(reduced_motion="reduce")
    page.get_by_label("Theme",exact=True).select_option("dark")
    go("today")
    page.screenshot(path=str(out/"dark.png"))
    assert page.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")==0
    # Expanded synthetic product-family fixture; unrelated to any private workspace.
    go("settings")
    with page.expect_download() as d: page.get_by_role("button",name="Export JSON backup").click()
    fixture=json.loads(pathlib.Path(d.value.path()).read_bytes())
    for i,title in enumerate(["Tall BESTA cabinet A","Tall BESTA cabinet B","Tall BILLY bookcase","MOSSLANDA picture ledge","Chest freezer","Shoe cabinet","Desk","Laundry shelf"]):
        fixture["tasks"].append(dict(id=f"synthetic_{i}",title=title,module="M2",partyIds=["m"],status="todo",priority="P1",dependsOn=[],releaseRequired=False,destination="rental"))
    fixture["tasks"].append(dict(id="surplus_demo",title="Review low cabinet and gateleg table",module="M5",partyIds=["m"],status="todo",priority="P3",dependsOn=[],releaseRequired=False))
    page.locator("input[type=file]").set_input_files({"name":"families.json","mimeType":"application/json","buffer":json.dumps(fixture).encode()})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.get_by_text("Tall cabinets · BESTÅ-style × 2",exact=True)).to_be_attached()
    assert page.locator(".inventory svg").count()>=9
    for width in [360,1280]:
        page.set_viewport_size({"width":width,"height":900})
        page.locator(".inventory-grid").first.scroll_into_view_if_needed()
        page.screenshot(path=str(out/f"inventory-{width}.png"))
    page.get_by_label("Theme",exact=True).select_option("light")
    page.locator(".inventory-grid").first.scroll_into_view_if_needed()
    page.screenshot(path=str(out/"inventory-light.png"))
    print("PASS expanded furniture family fixture",flush=True)
    print("PASS motion, reduced motion, focus, disclosure, scroll context, persistent warning and settings selection",flush=True)
    assert not errors,errors
    print("PASS hosted responsive, history, checklist, readiness, budget, persistence, import rejection, injection, reset and theme",flush=True)
    browser.close()
