import json,pathlib,hashlib,zipfile,io
from playwright.sync_api import sync_playwright
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
schema=json.loads((P/'diagnostics.schema.json').read_text())
origin='https://publicboard.edsby.com'
home=origin+'/p/BaseParent/900001'
child=origin+'/p/BaseParentChild/900002'
place=origin+'/p/Place/900003'
login=origin+'/p/BasePublic/'
unknown=origin+'/p/Course/900004'
secret='SYNTHETIC_PRIVATE_SENTINEL'
fixture=f'''<!doctype html><html lang=en><meta charset=utf-8><nav><a id="parent" href="/p/BaseParent/900001">Parent</a><a id="profile" href="/p/Profile/900005">Profile</a><a id="messages" href="/p/Messages/900006">Messages</a></nav><main><article>{secret}</article><input type=hidden value="{secret}"><button id="native">Native</button></main></html>'''
with sync_playwright() as p:
 b=p.chromium.launch()
 assert b.version=='159.0.8154.6',b.version
 ctx=b.new_context(accept_downloads=True,viewport={'width':390,'height':700},service_workers='block')
 ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
 requests=[]
 def route(r):
  requests.append((r.request.url,r.request.resource_type))
  if r.request.resource_type=='document' and r.request.url in {home,child,place,login,unknown}:
   body=fixture if r.request.url!=login else fixture.replace('<main','<input type=password><main',1)
   r.fulfill(status=200,content_type='text/html',body=body)
  else:r.abort()
 ctx.route('**/*',route)
 page=ctx.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 panel=page.locator('[data-labs-diagnostics]')
 def open_fixture(url,edit=None):
  page.goto(url)
  if edit:page.evaluate(edit)
  page.add_script_tag(content=src)
  assert panel.count()==1
 def click(name):panel.get_by_role('button',name=name,exact=True).click()
 def download(name):
  with page.expect_download() as d:click(name)
  return pathlib.Path(d.value.path()).read_bytes()
 def export():return json.loads(download('Export JSON'))
 def ready():return json.loads(download('Readiness JSON'))
 def blocked(reason):
  assert panel.get_by_role('button',name='Enable session').count()==0
  assert panel.get_by_role('button',name='Export JSON',exact=True).count()==0
  r=ready()
  assert r['reason']==reason and r['recording']=='OFF' and r['eventCount']==0,r
  assert set(r['guards'])=={'body','route','login','profile','messages','parent'}
  assert all(x not in json.dumps(r) for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 open_fixture(login);blocked('AUTH_WAIT')
 open_fixture(unknown);blocked('UNKNOWN')
 for edit in ["document.querySelector('#profile').remove()","document.querySelector('#messages').remove()","document.querySelector('#parent').remove()","document.querySelector('#profile').href='https://example.invalid/p/Profile/900005'","document.querySelector('#profile').href='/p/Profile/invalid'","document.body.append(Object.assign(document.createElement('input'),{type:'password'}))"]:
  open_fixture(child,edit);blocked('AUTH_WAIT' if 'password' in edit else 'UNKNOWN')
 # Startup delayed links, bounded exhaustion, manual recovery and no automatic consent.
 open_fixture(child,"document.querySelector('#profile').remove()")
 r=ready()
 assert r['schemaVersion']==2 and r['guards']=={'body':'OK','route':'CHILD','login':'NO','profile':'NO','messages':'OK','parent':'OK'},r
 assert r['recording']=='OFF' and r['eventCount']==0
 assert panel.get_by_role('button',name='Enable session').count()==0
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 panel.get_by_role('button',name='Enable session').wait_for(timeout=3000)
 assert ready()['reason']=='OPT_IN' and export()['events']==[]
 click('Enable session')
 assert ready()['recording']=='ON'
 page.locator('#profile').evaluate('e=>e.remove()')
 page.wait_for_timeout(350);blocked('UNKNOWN')
 assert panel.get_by_role('button',name='Recheck readiness').count()==0
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_timeout(600)
 assert panel.get_by_role('button',name='Enable session').count()==0
 open_fixture(child,"document.querySelector('#messages').remove()")
 page.wait_for_timeout(10500)
 r=ready()
 assert r['startupChecks']==21 and r['guards']['messages']=='NO' and r['eventCount']==0,r
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=messages href=/p/Messages/900006>Messages</a>')")
 page.wait_for_timeout(600)
 assert panel.get_by_role('button',name='Enable session').count()==0
 panel.get_by_role('button',name='Recheck readiness').evaluate('e=>e.click()')
 assert panel.get_by_role('button',name='Enable session').count()==0
 click('Recheck readiness')
 assert ready()['reason']=='OPT_IN' and export()['events']==[]
 open_fixture(home)
 assert ready()['reason']=='OPT_IN'
 assert export()['events']==[]
 panel.get_by_role('button',name='Enable session').evaluate('e=>e.click()')
 assert ready()['reason']=='OPT_IN' and export()['events']==[]
 click('Enable session')
 assert panel.get_by_role('button',name='Aggressive').get_attribute('aria-pressed')=='true'
 assert ready()['auth']=='CONTEXT_ONLY'
 assert {e['type'] for e in export()['events']}=={'mode','timing'}
 for path,kind in [('/p/BaseParentChild/900002','child-activity'),('/p/Place/900003','place'),('/p/BaseParent/900001','home')]:
  page.evaluate('(p)=>history.pushState(null,"",p)',path)
  page.wait_for_timeout(350)
  assert export()['events'][-1]['page']==kind
 page.locator('#native').click()
 data=export()
 assert len([e for e in data['events'] if e['type']=='transition'])==3
 assert {e['type'] for e in data['events']}<= {'mode','timing','transition'}
 click('Normal')
 page.evaluate('history.pushState(null,"","/p/BaseParentChild/900002")')
 page.wait_for_timeout(1250)
 assert export()['events'][-1]['page']=='child-activity'
 click('Off');data=export()
 page.evaluate('history.pushState(null,"","/p/Place/900003")')
 page.wait_for_timeout(1100)
 assert export()==data
 click('Copy JSON')
 assert json.loads(page.evaluate('navigator.clipboard.readText()'))==data
 with zipfile.ZipFile(io.BytesIO(download('Export ZIP'))) as z:
  assert z.testzip() is None and json.loads(z.read('diagnostics.json'))==data
  assert json.loads(z.read('schema.json'))==schema
  assert 'NAV CHILD' in z.read('summary.txt').decode()
  for name in z.namelist():
   assert all(x.encode() not in z.read(name) for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 for e in data['events']:
  assert e['page'] in schema['properties']['events']['items']['properties']['page']['enum']
  expected=next(x['then']['properties']['metrics']['required'] for x in schema['properties']['events']['items']['allOf'] if x['if']['properties']['type']['const']==e['type'])
  assert set(e['metrics'])==set(expected)
 assert panel.locator('pre').evaluate('e=>e.clientHeight<=96')
 click('Aggressive')
 page.locator('#profile').evaluate('e=>e.remove()')
 page.wait_for_timeout(350);blocked('UNKNOWN')
 open_fixture(child);click('Enable session')
 page.evaluate('history.pushState(null,"","/p/BasePublic/")')
 page.wait_for_timeout(350);blocked('AUTH_WAIT')
 open_fixture(child);click('Enable session')
 page.evaluate('history.pushState(null,"","/p/Course/900004")')
 page.wait_for_timeout(350);blocked('UNKNOWN')
 open_fixture(child);click('Enable session')
 page.evaluate('document.body.append(Object.assign(document.createElement("input"),{type:"password"}))')
 page.wait_for_timeout(350);blocked('AUTH_WAIT')
 open_fixture(place);click('Enable session');click('Clear')
 assert export()['events']==[]
 page.reload();page.add_script_tag(content=src)
 assert ready()['reason']=='OPT_IN' and export()['events']==[]
 assert not errors,errors
 assert all(t=='document' and u in {home,child,place,login,unknown} for u,t in requests),requests
 b.close()
print('v0.1.4.2 bounded startup, manual recheck, guard codes and affected regressions PASS; SHA256',hashlib.sha256(src.encode()).hexdigest())
