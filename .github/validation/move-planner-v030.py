import pathlib,threading,http.server,functools,json
from playwright.sync_api import sync_playwright,expect
out=pathlib.Path("/tmp/move-v030");out.mkdir(exist_ok=True)
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(pathlib.Path.cwd())))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/move-planner/"
key="quick-deploy.move-planner.workspace.v1"
frozen="quick-deploy.move-planner-v021.workspace.v1"
with sync_playwright() as p:
    b=p.chromium.launch();assert b.version=="159.0.8154.6"
    ctx=b.new_context(viewport={"width":360,"height":900},timezone_id="Europe/London",reduced_motion="reduce",accept_downloads=True)
    page=ctx.new_page();page.set_default_timeout(6000);errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:d.accept("Synthetic deferral") if d.type=="prompt" else d.accept())
    page.goto(url)
    def view(id):
        expect(page.locator(f"#{id}")).to_be_visible()
        assert page.locator("main section:visible").count()==1
        expect(page.locator(f'.nav a[href="#{id}"],.settings-link[href="#{id}"]')).to_have_attribute("aria-current","location")
    def go(id):
        page.locator(f'.nav a[href="#{id}"],.settings-link[href="#{id}"]').click()
        view(id)
    view("overview")
    expect(page.get_by_text("195 min transfers",exact=True)).to_be_visible()
    expect(page.get_by_text("12:00 PM – 5:00 PM EST · Work session",exact=True)).to_be_visible()
    for width in [360,1280]:
        page.set_viewport_size({"width":width,"height":900})
        for id in ["overview","plan","execute","inventory","roadmap","settings"]:
            go(id)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,id)
            page.screenshot(path=str(out/f"{width}-{id}.png"))
    page.set_viewport_size({"width":390,"height":844})
    go("plan");go("execute");page.go_back();view("plan");page.go_forward();view("execute")
    page.goto(url+"#inventory");view("inventory")
    page.goto(url+"#tasks");view("execute")
    page.get_by_label("Participant",exact=True).select_option("a")
    expect(page.locator("#execute").get_by_role("checkbox",name="Property consultation",exact=True)).to_be_visible()
    assert page.locator('#execute [data-task="execute:setup"]').count()==0
    page.get_by_label("Participant",exact=True).select_option("p")
    expect(page.locator("#execute").get_by_role("checkbox",name="Prepare boxes and clear route",exact=True)).to_be_visible()
    page.locator("#execute").get_by_text("Waiting on prerequisites",exact=False).first.click()
    expect(page.locator("#execute").get_by_role("checkbox",name="Pack small items",exact=True)).to_be_disabled()
    page.locator("#execute").get_by_role("checkbox",name="Prepare boxes and clear route",exact=True).click()
    expect(page.locator('#execute [data-task="execute:setup"] input[type=checkbox]')).to_be_checked()
    assert next(t for t in json.loads(page.evaluate("(k)=>localStorage.getItem(k)",key))["tasks"] if t["id"]=="setup")["status"]=="done"
    expect(page.locator("#execute").get_by_role("checkbox",name="Pack small items",exact=True)).to_be_enabled()
    expect(page.get_by_label("Participant",exact=True)).to_have_value("p")
    page.locator("#execute").get_by_role("checkbox",name="Pack small items",exact=True).click()
    expect(page.locator('#execute [data-task="execute:pack"] input[type=checkbox]')).to_be_checked()
    assert next(t for t in json.loads(page.evaluate("(k)=>localStorage.getItem(k)",key))["tasks"] if t["id"]=="pack")["status"]=="done"
    page.locator("#execute").get_by_role("checkbox",name="Empty next cabinet",exact=True).click()
    expect(page.locator('#execute [data-task="execute:empty"] input[type=checkbox]')).to_be_checked()
    assert next(t for t in json.loads(page.evaluate("(k)=>localStorage.getItem(k)",key))["tasks"] if t["id"]=="empty")["status"]=="done"
    go("inventory")
    expect(page.locator("#inventory").get_by_role("checkbox",name="Pack small items",exact=True)).to_be_checked()
    page.locator("#inventory").get_by_role("checkbox",name="Transfer cabinet safely",exact=True).check()
    go("overview")
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_visible()
    page.reload();view("overview")
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_visible()
    go("execute");page.get_by_label("Participant",exact=True).select_option("")
    page.locator("#execute").get_by_text("Completed ·",exact=False).click()
    page.locator("#execute").get_by_role("checkbox",name="Prepare boxes and clear route",exact=True).click()
    expect(page.locator('#execute [data-task="execute:setup"] input[type=checkbox]')).not_to_be_checked()
    assert next(t for t in json.loads(page.evaluate("(k)=>localStorage.getItem(k)",key))["tasks"] if t["id"]=="setup")["status"]=="todo"
    go("overview")
    expect(page.get_by_text("Shared work first",exact=True)).to_be_visible()
    go("settings")
    with page.expect_download() as d:page.get_by_role("button",name="Export JSON backup").click()
    ws=json.loads(pathlib.Path(d.value.path()).read_bytes())
    assert ws["schemaVersion"]==1
    old=json.dumps(ws)
    page.locator("input[type=file]").set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b"{"})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.locator("#notice")).to_contain_text("Import rejected:")
    assert json.loads(page.evaluate("(k)=>localStorage.getItem(k)",key))==ws
    ws["session"].update(start=540,end=780,agentWindowStart=570,agentWindowEnd=660)
    ws["planTitle"]="<img src=x onerror=alert(1)>"
    ws["tasks"].append(dict(id="synthetic_furniture",title="Tall BILLY bookcase",module="M2",partyIds=["m"],status="todo",priority="P1",dependsOn=[],releaseRequired=False,destination="rental"))
    page.locator("input[type=file]").set_input_files({"name":"valid.json","mimeType":"application/json","buffer":json.dumps(ws).encode()})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.locator("#overview h1")).to_have_text(ws["planTitle"])
    assert page.locator("img").count()==0
    go("overview");expect(page.get_by_text("135 min transfers",exact=True)).to_be_visible()
    go("inventory");expect(page.get_by_text("Tall bookcase · BILLY-style",exact=True)).to_be_visible()
    page.evaluate("(k)=>localStorage.setItem(k,'preserved')",frozen)
    go("settings");page.get_by_role("button",name="Reset to generic example").click()
    go("overview");expect(page.get_by_text("195 min transfers",exact=True)).to_be_visible()
    assert page.evaluate("(k)=>localStorage.getItem(k)",frozen)=="preserved"
    go("settings");page.get_by_label("Theme",exact=True).select_option("dark")
    go("execute");page.screenshot(path=str(out/"dark-execute.png"))
    assert not errors,errors
    print("PASS independent compartments, native history, participant filters, dependency gates, shared state, EST defaults, legacy import, storage isolation, responsive visual evidence")
    b.close()
