import json,pathlib,hashlib,zipfile,io
from playwright.sync_api import sync_playwright
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
schema=json.loads((P/'diagnostics.schema.json').read_text())
secret='PRIVATE_SENTINEL_92741'
base='http://127.0.0.1:8765/edsby-synthetic-fixture'
fixture=f'''<!doctype html><html lang=en><meta charset=utf-8><main data-labs-fixture-native="1" data-page="home"><div data-labs-native-item><article data-labs-feed-item>{secret}</article><button id="native">{secret}</button><button disabled>disabled</button><a href="#{secret}">link</a><div data-labs-loading hidden>loading</div><div id="scroll" style="height:40px;overflow:auto"><div style="height:150px">scroll</div></div></div><div data-labs-extension data-labs-native-item><button id="ext">extension</button><article data-labs-feed-item>injected</article></div><input type=hidden value="{secret}"></main></html>'''
with sync_playwright() as p:
 b=p.chromium.launch()
 assert b.version=='159.0.8154.6',b.version
 ctx=b.new_context(accept_downloads=True,viewport={'width':390,'height':700})
 ctx.grant_permissions(['clipboard-read','clipboard-write'],origin='http://127.0.0.1:8765')
 req=[]
 origin='http://127.0.0.1:8765'
 home=origin+'/p/BaseParent/10001'
 noauth=origin+'/p/BaseParent/10002'
 route_fixture=fixture.replace('data-labs-fixture-native="1"','data-labs-session="parent"')
 def route(r):
  req.append(r.request.url)
  if r.request.url in {base,base+'?pilot'}:r.fulfill(status=200,content_type='text/html',body=fixture)
  elif r.request.url==base+'?login':r.fulfill(status=200,content_type='text/html',body=fixture.replace('<main','<input type=password value="'+secret+'"><main',1))
  elif r.request.url==home:r.fulfill(status=200,content_type='text/html',body=route_fixture)
  elif r.request.url==noauth:r.fulfill(status=200,content_type='text/html',body=route_fixture.replace('data-labs-session="parent"','data-labs-session="unknown"'))
  else:r.abort()
 ctx.route('**/*',route)
 page=ctx.new_page()
 page.goto(base+'?login');page.add_script_tag(content=src)
 assert page.locator('[data-labs-diagnostics]').count()==1
 login_panel=page.locator('[data-labs-diagnostics]')
 assert 'AUTH WAIT' in login_panel.inner_text() and 'REC OFF' in login_panel.inner_text()
 assert login_panel.get_by_role('button',name='Aggressive').count()==0
 assert login_panel.get_by_role('button',name='Export JSON',exact=True).count()==0
 with page.expect_download() as d:login_panel.get_by_role('button',name='Readiness JSON').click()
 login_ready=json.loads(pathlib.Path(d.value.path()).read_text())
 assert login_ready=={'schemaVersion':1,'scriptVersion':'0.1.4','boot':'OK','scope':'SYN','permission':'HOLD','auth':'WAIT','reason':'AUTH_WAIT','recording':'OFF','eventCount':0,'lastEventAgeMs':None,'heartbeatMs':0}
 assert secret not in json.dumps(login_ready)
 page.goto(base);page.add_script_tag(content=src)
 panel=page.locator('[data-labs-diagnostics]')
 def click(name):panel.get_by_role('button',name=name,exact=True).click()
 def download(name):
  with page.expect_download() as d:click(name)
  return pathlib.Path(d.value.path()).read_bytes()
 def export():return json.loads(download('Export JSON'))
 assert panel.get_by_role('button',name='Aggressive').get_attribute('aria-pressed')=='true'
 assert len(export()['events'])>=2
 r1=json.loads(download('Readiness JSON'))
 assert r1['recording']=='ON' and r1['reason']=='RECORDING' and r1['eventCount']>=2
 page.wait_for_timeout(1100)
 r2=json.loads(download('Readiness JSON'))
 assert r2['heartbeatMs']>r1['heartbeatMs'] and r2['lastEventAgeMs']>r1['lastEventAgeMs'] and r2['eventCount']==r1['eventCount']
 click('Diagnostics');assert not panel.locator('pre').is_visible()
 click('Diagnostics');assert panel.locator('pre').is_visible()
 page.locator('#native').click();page.locator('#ext').click()
 for typ in ['child-activity','classroom','school-news']:
  page.locator('main').evaluate('(e,t)=>e.setAttribute("data-page",t)',typ)
  page.wait_for_timeout(180)
 page.locator('[data-labs-loading]').evaluate('e=>e.hidden=false');page.wait_for_timeout(180)
 click('Snapshot');click('Off')
 data=export()
 assert data['mode']=='off' and len([e for e in data['events'] if e['type']=='click'])==1
 assert {e['page'] for e in data['events']} >= {'home','child-activity','classroom','school-news'}
 assert any(e['type']=='structure' and e['metrics']['visibleItems']==1 and e['metrics']['buttons']==2 and e['metrics']['disabledButtons']==1 and e['metrics']['loading'] for e in data['events'])
 assert len([e for e in data['events'] if e['type']=='transition'])==3
 page.locator('#native').click();page.locator('main').evaluate('e=>e.setAttribute("data-page","home")');page.wait_for_timeout(1200)
 assert export()==data
 click('Copy JSON');page.wait_for_timeout(200);assert json.loads(page.evaluate('navigator.clipboard.readText()'))==data
 raw=download('Export ZIP')
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  assert z.testzip() is None and set(z.namelist())=={'diagnostics.json','summary.txt','environment.json','schema.json'}
  assert json.loads(z.read('diagnostics.json'))==data and json.loads(z.read('schema.json'))==schema
  assert json.loads(z.read('environment.json'))['snapshotId']==data['snapshotId']
  summary=z.read('summary.txt').decode()
  assert data['snapshotId'] in summary and 'V=0.1.4 MODE=OFF' in summary
  assert ' NAV ACT ' in summary and ' CLK HOME ' in summary and ' STR NEWS ' in summary
  assert 'child-activity' not in summary and 'visibleItems' not in summary
  assert all(secret.encode() not in z.read(n) for n in z.namelist())
 assert secret not in json.dumps(data) and secret not in panel.locator('pre').inner_text()
 assert 'EDSBY_DIAGNOSTICS_BEGIN' in panel.locator('pre').inner_text() and 'EDSBY_DIAGNOSTICS_END' in panel.locator('pre').inner_text()
 assert panel.locator('pre').evaluate('e=>e.clientHeight<=96&&e.scrollHeight>=e.clientHeight')
 click('Normal');page.locator('#native').click();page.wait_for_timeout(180)
 assert export()['events'][-1]['metrics']['kind']=='other'
 click('Aggressive');click('Clear')
 # Focused micro-viewport regression; unchanged 5000-event eviction engine accepted in run 48340624531.
 for _ in range(120):click('Snapshot')
 click('Off');data=export()
 assert len(data['events'])==120 and data['droppedEvents']==0 and len(json.dumps(data).encode())<2097152
 off_ready=json.loads(download('Readiness JSON'))
 assert off_ready['reason']=='MODE_OFF' and off_ready['recording']=='OFF' and off_ready['eventCount']==120
 assert len(panel.locator('pre').inner_text().encode())<=12288
 assert len(panel.locator('pre').inner_text().splitlines())<=103
 assert set(data)==set(schema['required'])
 for e in data['events']:
  assert set(e)=={'seq','elapsedMs','type','page','metrics'}
  allowed=next(x['then']['properties']['metrics'] for x in schema['properties']['events']['items']['allOf'] if x['if']['properties']['type']['const']==e['type'])
  assert set(e['metrics'])==set(allowed['required'])
 for name in ['Diagnostics','Aggressive','Normal','Off','Snapshot','Clear','Copy JSON','Export JSON','Export ZIP']:
  box=panel.get_by_role('button',name=name,exact=True).bounding_box()
  assert box['height']>=48 and box['x']>=0 and box['x']+box['width']<=390
 page.reload();page.add_script_tag(content=src)
 assert panel.get_by_role('button',name='Off').get_attribute('aria-pressed')=='true' and export()['events']==[]
 click('Aggressive');page.locator('body').evaluate('e=>{let i=document.createElement("input");i.type="password";i.value="PRIVATE_SENTINEL_92741";e.append(i)}')
 assert 'AUTH WAIT' in panel.inner_text() and panel.get_by_role('button',name='Aggressive').count()==0
 assert json.loads(download('Readiness JSON'))['eventCount']==0
 # Session opt-in simulation uses invented fixture only, never a provider URL.
 page.goto(base+'?pilot');page.add_script_tag(content=src)
 assert panel.get_by_role('button',name='Aggressive').is_disabled()
 assert export()['events']==[]
 assert json.loads(download('Readiness JSON'))['reason']=='OPT_IN'
 page.locator('#native').click();assert export()['events']==[]
 click('Enable session')
 assert panel.get_by_role('button',name='Aggressive').get_attribute('aria-pressed')=='true'
 assert len(export()['events'])>=2
 page.reload();page.add_script_tag(content=src)
 assert export()['events']==[] and panel.get_by_role('button',name='Aggressive').is_disabled()
 click('Enable session')
 page.locator('main').evaluate('e=>e.setAttribute("data-page","unrecognized")')
 assert 'AUTH UNKNOWN' in panel.inner_text() and panel.get_by_role('button',name='Aggressive').count()==0
 assert json.loads(download('Readiness JSON'))['eventCount']==0
 # Exact-byte route/timing fixture. No native attribution or provider requests.
 page.goto(noauth);page.add_script_tag(content=src)
 assert 'AUTH UNKNOWN' in panel.inner_text() and json.loads(download('Readiness JSON'))['eventCount']==0
 page.goto(home);page.add_script_tag(content=src)
 assert panel.get_by_role('button',name='Aggressive').is_disabled() and export()['events']==[]
 click('Enable session')
 assert panel.get_by_role('button',name='Aggressive').get_attribute('aria-pressed')=='true'
 assert {e['type'] for e in export()['events']}=={'mode','timing'}
 for path,kind in [('/p/BaseParentChild/20001','child-activity'),('/p/Place/30001','place'),('/p/BaseParent/10001','home')]:
  page.evaluate('(p)=>history.pushState(null,"",p)',path);page.wait_for_timeout(350)
  assert export()['events'][-1]['page']==kind
 page.locator('#native').click();page.locator('#ext').click()
 data=export()
 assert len([e for e in data['events'] if e['type']=='transition'])==3
 assert {e['type'] for e in data['events']} <= {'mode','timing','transition'}
 assert all(x not in json.dumps(data) for x in [secret,'10001','20001','30001','BaseParent','/p/'])
 click('Normal')
 page.evaluate('history.pushState(null,"","/p/BaseParentChild/20002")')
 page.wait_for_timeout(1250)
 assert export()['events'][-1]['page']=='child-activity'
 click('Off');data=export();page.evaluate('history.pushState(null,"","/p/Place/30002")');page.wait_for_timeout(1100)
 assert export()==data
 click('Copy JSON');page.wait_for_timeout(200);assert json.loads(page.evaluate('navigator.clipboard.readText()'))==data
 with zipfile.ZipFile(io.BytesIO(download('Export ZIP'))) as z:
  assert z.testzip() is None and json.loads(z.read('diagnostics.json'))==data
  assert json.loads(z.read('schema.json'))==schema
  assert 'NAV CHILD' in z.read('summary.txt').decode()
  assert all(secret.encode() not in z.read(n) for n in z.namelist())
 click('Aggressive')
 page.locator('main').evaluate('e=>e.setAttribute("data-labs-session","unknown")')
 assert 'AUTH UNKNOWN' in panel.inner_text() and json.loads(download('Readiness JSON'))['eventCount']==0
 page.goto(home);page.add_script_tag(content=src);click('Enable session')
 page.evaluate('history.pushState(null,"","/p/BasePublic/")');page.wait_for_timeout(350)
 assert 'AUTH WAIT' in panel.inner_text() and json.loads(download('Readiness JSON'))['eventCount']==0
 page.goto(home);page.add_script_tag(content=src);click('Enable session')
 page.evaluate('history.pushState(null,"","/p/Course/40001")');page.wait_for_timeout(350)
 assert 'AUTH UNKNOWN' in panel.inner_text() and json.loads(download('Readiness JSON'))['eventCount']==0
 assert set(req)=={base,base+'?login',base+'?pilot',home,noauth},req
 b.close()
print('R36-R44 synthetic route/timing contract and affected regressions PASS; SHA256',hashlib.sha256(src.encode()).hexdigest())
