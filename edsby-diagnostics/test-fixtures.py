import json, pathlib, tempfile, hashlib
from playwright.sync_api import sync_playwright
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
schema=json.loads((P/'diagnostics.schema.json').read_text())
secret='PRIVATE_SENTINEL_92741'
base='http://127.0.0.1:8765/edsby-synthetic-fixture'
fixture=f"""<!doctype html><html lang=en><meta charset=utf-8><main data-labs-fixture-native="1" data-page="home"><div data-labs-native-item><article data-labs-feed-item>{secret}</article><button id="native">{secret}</button><a href="#{secret}">link</a><div data-labs-loading hidden>loading</div><div id="scroll" style="height:40px;overflow:auto"><div style="height:150px">scroll</div></div></div><div data-labs-extension data-labs-native-item><button id="ext">extension</button><article data-labs-feed-item>injected</article></div><input type=hidden value="{secret}"></main></html>"""
with sync_playwright() as p:
 b=p.chromium.launch()
 assert b.version=='159.0.8154.6',b.version
 ctx=b.new_context(accept_downloads=True,viewport={'width':390,'height':700})
 req=[]
 def route(r):
  req.append(r.request.url)
  if r.request.url==base: r.fulfill(status=200,content_type='text/html',body=fixture)
  elif r.request.url=='http://127.0.0.1:8765/edsby-synthetic-fixture?login': r.fulfill(status=200,content_type='text/html',body=fixture.replace('<main','<input type=password value="'+secret+'"><main',1))
  else: r.abort()
 ctx.route('**/*',route)
 page=ctx.new_page()
 # F1 authentication and non-target host hold. No actual provider traffic.
 page.goto(base+'?login');page.add_script_tag(content=src)
 assert page.locator('[data-labs-diagnostics]').count()==0
 page.goto(base);page.add_script_tag(content=src)
 # Closed shadow root: keyboard/coordinate testing via browser accessibility and screenshots.
 # Playwright cannot pierce a closed root; use host rectangle and keyboard tab traversal.
 assert page.locator('[data-labs-diagnostics]').count()==1
 # Access native browser accessibility via CDP, and trusted clicks by AX-derived bounds.
 cdp=ctx.new_cdp_session(page)
 def click_button(name):
  nodes=cdp.send('Accessibility.getFullAXTree')['nodes']
  n=next(n for n in nodes if n.get('role',{}).get('value')=='button' and n.get('name',{}).get('value')==name)
  assert n.get('backendDOMNodeId')
  box=cdp.send('DOM.getBoxModel',{'backendNodeId':n['backendDOMNodeId']})['model']['content']
  page.mouse.click(sum(box[::2])/4,sum(box[1::2])/4)
 def export():
  with page.expect_download() as d:click_button('Export JSON')
  return json.loads(pathlib.Path(d.value.path()).read_text())
 assert export()['events']==[]
 click_button('Start')
 page.locator('#native').click()
 page.locator('#ext').click()
 for typ in ['child-activity','classroom','school-news']:
  page.locator('main').evaluate('(e,t)=>e.setAttribute("data-page",t)',typ)
  page.wait_for_timeout(180)
 page.locator('[data-labs-loading]').evaluate('e=>e.hidden=false')
 page.wait_for_timeout(180)
 click_button('Snapshot')
 click_button('Pause')
 data=export()
 assert secret not in json.dumps(data)
 assert set(data)==set(schema['required'])
 assert len([e for e in data['events'] if e['type']=='click'])==1
 assert {e['page'] for e in data['events']} >= {'home','child-activity','classroom','school-news'}
 assert any(e['type']=='structure' and e['metrics']=={'visibleItems':1,'buttons':1,'loading':True} for e in data['events'])
 assert len([e for e in data['events'] if e['type']=='transition'])==3
 assert export()==data
 # Verify closed-root controls remain in viewport, semantic names and 48px targets.
 for name in ['Start','Pause','Snapshot','Export JSON','Clear']:
  n=next(n for n in cdp.send('Accessibility.getFullAXTree')['nodes'] if n.get('name',{}).get('value')==name and n.get('role',{}).get('value')=='button')
  box=cdp.send('DOM.getBoxModel',{'backendNodeId':n['backendDOMNodeId']})['model']['border']
  assert max(box[1::2])-min(box[1::2])>=48
  assert min(box[::2])>=0 and max(box[::2])<=390
 click_button('Clear');assert export()['events']==[]
 click_button('Start')
 # F7 bounded stress via repeated trusted snapshot action.
 for _ in range(2010):click_button('Snapshot')
 data=export()
 assert len(data['events'])==2000 and data['droppedEvents']>0
 assert len(json.dumps(data).encode())<1048576 and secret not in json.dumps(data)
 for e in data['events']:
  assert set(e)=={'seq','elapsedMs','type','page','metrics'}
  assert e['type'] in ['start','pause','transition','structure','click','scroll','error']
  assert set(e['metrics']) <= {'visibleItems','buttons','loading','kind','from','code'}
 assert set(req)=={base,base+'?login'},req
 b.close()
print('F1-F7 synthetic browser tests passed; SHA256',hashlib.sha256(src.encode()).hexdigest())
