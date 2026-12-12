import pathlib,threading,http.server,functools,json
from playwright.sync_api import sync_playwright,expect
out=pathlib.Path("/tmp/frozen-qa");out.mkdir(exist_ok=True)
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(pathlib.Path.cwd())))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
active="quick-deploy.move-planner.workspace.v1";frozen="quick-deploy.move-planner-v021.workspace.v1"
with sync_playwright() as p:
    b=p.chromium.launch();assert b.version=="159.0.8154.6"
    ctx=b.new_context(viewport={"width":390,"height":844},timezone_id="Europe/London",reduced_motion="reduce",accept_downloads=True)
    page=ctx.new_page();errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("dialog",lambda d:d.accept())
    page.goto(url+"move-planner/")
    page.get_by_role("checkbox",name="Prepare boxes and clear route",exact=True).check()
    old=page.evaluate("(k)=>localStorage.getItem(k)",active)
    assert old
    page.evaluate("(k)=>localStorage.setItem(k+'.preferences','dark')",active)
    page.goto(url+"move-planner-v021/")
    expect(page.locator("#version-label")).to_have_text("Frozen V0.2.1 · EST")
    expect(page.get_by_text("12:00 PM – 5:00 PM EST · Work session",exact=True)).to_be_visible()
    expect(page.get_by_text("195 min transfers",exact=True)).to_be_visible()
    expect(page.get_by_text("1:00 PM–3:00 PM flexible",exact=True)).to_be_visible()
    expect(page.locator("#today")).to_contain_text("1:30 PM")
    expect(page.get_by_role("checkbox",name="Prepare boxes and clear route",exact=True)).not_to_be_checked()
    assert page.evaluate("(k)=>localStorage.getItem(k)",frozen) is None
    assert page.evaluate("document.documentElement.dataset.theme")=="system"
    for width in [360,1280]:
        page.set_viewport_size({"width":width,"height":900})
        for section in ["today","tasks","settings"]:
            page.locator(f'a[href="#{section}"]').last.click()
            expect(page.locator(f"#{section}-title")).to_be_in_viewport()
            expect(page.locator(f'a[href="#{section}"]').last).to_have_attribute("aria-current","location")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.screenshot(path=str(out/f"{width}-{section}.png"))
    expect(page.get_by_label("Start",exact=True)).to_have_value("12:00")
    expect(page.get_by_label("Finish",exact=True)).to_have_value("17:00")
    page.get_by_label("Theme",exact=True).select_option("light")
    page.locator('a[href="#tasks"]').click()
    for name in ["Prepare boxes and clear route","Pack small items","Empty next cabinet","Transfer cabinet safely"]:
        page.get_by_role("checkbox",name=name,exact=True).check()
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_attached()
    page.reload();expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_attached()
    assert page.evaluate("(k)=>localStorage.getItem(k)",active)==old
    assert page.evaluate("(k)=>localStorage.getItem(k+'.preferences')",active)=="dark"
    assert page.evaluate("(k)=>localStorage.getItem(k+'.preferences')",frozen)=="light"
    page.locator('a[href="#settings"]').click()
    with page.expect_download() as d: page.get_by_role("button",name="Export JSON backup").click()
    assert d.value.suggested_filename=="move-planner-v021-workspace.json"
    raw=pathlib.Path(d.value.path()).read_bytes()
    assert json.loads(raw)["schemaVersion"]==1
    page.get_by_role("button",name="Reset to generic example").click()
    expect(page.get_by_text("195 min transfers",exact=True)).to_be_attached()
    assert page.evaluate("(k)=>localStorage.getItem(k)",frozen) is None
    assert page.evaluate("(k)=>localStorage.getItem(k)",active)==old
    page.locator("input[type=file]").set_input_files({"name":"synthetic.json","mimeType":"application/json","buffer":raw})
    page.get_by_role("button",name="Validate and import").click()
    expect(page.get_by_text("Ready to finish shared work",exact=True)).to_be_attached()
    page.goto(url+"move-planner/")
    expect(page.get_by_text("135 min transfers",exact=True)).to_be_visible()
    expect(page.get_by_role("checkbox",name="Pack small items",exact=True)).not_to_be_checked()
    assert not errors,errors
    print("PASS fixed EST schedule across device timezone, navigation, responsive layouts, independent workspace and preferences, reset, JSON roundtrip, preserved active workspace",flush=True)
    b.close()
