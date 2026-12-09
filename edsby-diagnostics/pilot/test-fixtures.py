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
unknown=origin+'/p/Unsupported/900004'
course=origin+'/p/Course/900007'
safe=origin+'/p/CourseSafe/900008'
messages=origin+'/p/Messages/900006'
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
  if r.request.resource_type=='document' and r.request.url in {home,child,place,login,unknown,course,safe,messages}:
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
  r=ready()
  assert r['reason']==reason and r['recording']=='OFF',r
  assert panel.get_by_role('button',name='Export JSON',exact=True).is_disabled()
  assert all(x not in json.dumps(r) for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 open_fixture(login);blocked('AUTH_WAIT');assert ready()['eventCount']==0
 open_fixture(unknown);blocked('STARTUP')
 open_fixture(child,"document.querySelector('#profile').remove()")
 blocked('STARTUP')
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_timeout(600)
 assert ready()['recording']=='ON' and len(export()['events'])>=2
 open_fixture(home)
 assert ready()['recording']=='ON' and export()['mode']=='aggressive'
 for path,kind in [('/p/BaseParentChild/900002','child-activity'),('/p/Place/900003','place'),('/p/BaseParent/900001','home')]:
  page.evaluate('(p)=>history.pushState(null,"",p)',path);page.wait_for_timeout(350)
  assert export()['events'][-1]['page']==kind
 before=export()['events']
 page.evaluate("document.querySelector('#profile').remove()")
 page.wait_for_timeout(350);blocked('SUSPENDED')
 assert ready()['eventCount']==len(before)
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_timeout(600)
 assert ready()['recording']=='ON' and export()['events'][:len(before)]==before
 # Unknown in-page route retains short buffer; no recording or export until recovery.
 page.evaluate('history.pushState(null,"","/p/Unsupported/900004")')
 page.wait_for_timeout(350);blocked('SUSPENDED')
 n=ready()['eventCount'];page.wait_for_timeout(600);assert ready()['eventCount']==n
 page.evaluate('history.pushState(null,"","/p/BaseParent/900001")')
 page.wait_for_timeout(350);assert ready()['recording']=='ON'
 # Mobile native structural variants, not source HTML.
 mobile="""document.querySelector('#profile').remove();document.querySelector('#messages').remove();document.querySelector('nav').insertAdjacentHTML('beforeend','<div class="UserSidebar-wrap-controls"><div class="xds-controls-sidebar-wrap-controls-logout" role="button"></div></div><div class="xds-MasterMobileControls-tabBar"><div class="MasterMobileControls-messages" role="navigation" aria-label="Messages"></div></div>')"""
 open_fixture(child,mobile)
 assert ready()['recording']=='ON'
 page.evaluate("document.querySelector('.UserSidebar-wrap-controls').remove()")
 page.wait_for_timeout(350);blocked('SUSPENDED')
 open_fixture(child,mobile.replace('xds-controls-sidebar-wrap-controls-logout" role="button"','xds-controls-sidebar-wrap-controls-profile" role="link" aria-label="Profile"'))
 assert ready()['recording']=='ON'
 # Child-only mobile Home variant: no parent anchor; native Home and Messages
 # must share a bar and the existing native account corroboration must survive.
 mobile_home=mobile.replace('<div class="MasterMobileControls-messages"', '<div class="MasterMobileControls-home" role="navigation" aria-label="Home"></div><div class="MasterMobileControls-messages"')
 no_parent=";document.querySelector('#parent').remove()"
 open_fixture(child,mobile_home+no_parent)
 assert ready()['recording']=='ON' and ready()['guards']['parent']=='OK'
 assert export()['events']
 # Missing Home, mismatched role, and split navigation bars fail closed.
 for variant in [mobile,mobile_home.replace('aria-label="Home"','aria-label="Other"'),mobile_home.replace('role="navigation" aria-label="Home"','role="button" aria-label="Home"'),mobile_home.replace('aria-label="Home"></div><div class="MasterMobileControls-messages"','aria-label="Home"></div></div><div class="xds-MasterMobileControls-tabBar"><div class="MasterMobileControls-messages"')]:
  open_fixture(child,variant+no_parent);blocked('STARTUP');assert ready()['guards']['parent']=='NO'
 open_fixture(child,mobile_home+no_parent)
 page.evaluate("document.querySelector('.MasterMobileControls-home').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 blocked('SUSPENDED')
 page.evaluate("document.querySelector('.xds-MasterMobileControls-tabBar').insertAdjacentHTML('afterbegin','<div class=MasterMobileControls-home role=navigation aria-label=Home></div>')")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('REC=ON')",timeout=4000)
 assert any(e['type']=='recovery' and e['metrics']['guardMask']&32 for e in export()['events'])
 page.evaluate("document.querySelector('.UserSidebar-wrap-controls').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 blocked('SUSPENDED')
 open_fixture(child,mobile_home+no_parent)
 page.evaluate("document.querySelector('.MasterMobileControls-messages').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 blocked('SUSPENDED')
 open_fixture(child,mobile_home+no_parent)
 page.evaluate('document.body.append(Object.assign(document.createElement("input"),{type:"password"}))')
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('AUTH_WAIT')",timeout=4000)
 blocked('AUTH_WAIT');assert ready()['eventCount']==0
 # Other routes keep the exact existing parent-anchor requirement.
 for url in [place,course,safe,messages]:
  open_fixture(url,mobile_home+no_parent);blocked('STARTUP');assert ready()['guards']['parent']=='NO'
 # Preference only, remains Off after reload and navigation.
 # Isolate from the preceding deliberately rejected non-child context.
 open_fixture(child)
 assert ready()['recording']=='ON'
 click('Off');data=export()
 page.evaluate('history.pushState(null,"","/p/Place/900003")');page.wait_for_timeout(600)
 assert export()==data
 page.reload();page.add_script_tag(content=src)
 assert ready()['reason']=='MODE_OFF' and export()['events']==[]
 assert page.evaluate('Object.keys(localStorage)')==['labs.edsby.pilot.mode']
 click('Normal');assert ready()['recording']=='ON'
 click('Aggressive');data=export()
 click('Copy JSON');assert json.loads(page.evaluate('navigator.clipboard.readText()'))==data
 with zipfile.ZipFile(io.BytesIO(download('Export ZIP'))) as z:
  assert z.testzip() is None and json.loads(z.read('diagnostics.json'))==data
  assert json.loads(z.read('schema.json'))==schema
  assert all(x.encode() not in z.read(name) for name in z.namelist() for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 # Actual login signal clears and locks even after controls return.
 page.evaluate('document.body.append(Object.assign(document.createElement("input"),{type:"password"}))')
 page.wait_for_timeout(350);blocked('AUTH_WAIT');assert ready()['eventCount']==0
 page.evaluate('document.querySelector("input[type=password]").remove()')
 page.wait_for_timeout(600);blocked('AUTH_WAIT')
 # Persistent uncertainty clears old buffer; valid context can begin a fresh sequence.
 open_fixture(home)
 page.evaluate("document.querySelector('#profile').remove()")
 page.wait_for_timeout(10800);blocked('SUSPENDED');assert ready()['eventCount']==0
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_timeout(1300);assert ready()['recording']=='ON'
 # Additional route categories retain all existing corroborating guards.
 for url,kind in [(course,'course'),(safe,'course-safe'),(messages,'messages')]:
  open_fixture(url)
  assert ready()['recording']=='ON' and export()['events'][-1]['page']==kind
  page.evaluate("document.querySelector('#parent').remove()")
  page.wait_for_timeout(350);blocked('SUSPENDED')
 # Compact view, real user click, structural-only growth and heartbeat.
 open_fixture(child,"document.querySelector('main').insertAdjacentHTML('beforeend','<button id=older aria-label=\"Show Older Posts\">Older</button><a href=/synthetic.pdf>Document</a>')")
 page.locator('#older').evaluate("e=>e.addEventListener('click',()=>setTimeout(()=>{for(let i=0;i<3;i++)document.querySelector('main').append(document.createElement('img'))},100))")
 page.locator('#older').evaluate('e=>e.click()')
 page.wait_for_timeout(200)
 assert not any(e['type']=='action' for e in export()['events'])
 page.locator('#older').click()
 # Wait for the actual settled result, not a fixed wall-clock sleep.
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('LAST=OLDER_SETTLED')",timeout=6000)
 d=export()
 assert any(e['type']=='action' and e['metrics']['code']=='older-posts' for e in d['events']),d
 g=[e['metrics'] for e in d['events'] if e['type']=='growth']
 assert g and g[-1]['imageAfter']-g[-1]['imageBefore']==3 and g[-1]['result']=='settled',g
 click('Diagnostics')
 compact=panel.get_by_label('Compact diagnostic summary')
 assert compact.is_visible() and 'EDSBY_COMPACT_BEGIN' in compact.inner_text()
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('IMG=6') && document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('DOC=1')",timeout=7000)
 # Counts may already be available from growth observation; require a distinct heartbeat.
 page.wait_for_function("document.querySelector('[aria-label=\"Recent sanitized diagnostics\"]').textContent.includes(' HB CHILD ')",timeout=8000)
 click('Diagnostics')
 d=export()
 assert d['schemaVersion']==3 and any(e['type']=='heartbeat' for e in d['events']),d
 for e in d['events']:
  expected=next(x['then']['properties']['metrics']['required'] for x in schema['properties']['events']['items']['allOf'] if x['if']['properties']['type']['const']==e['type'])
  assert set(e['metrics'])==set(expected),e
 # Observe no growth or heartbeat during Off or unsupported contexts.
 click('Off');d=export();page.locator('#older').click();page.wait_for_timeout(5500);assert export()==d
 click('Aggressive')
 page.evaluate("document.querySelector('#profile').remove()")
 page.wait_for_timeout(400);blocked('SUSPENDED')
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_timeout(600)
 assert any(e['type']=='recovery' and e['metrics']['guardMask']&8 for e in export()['events'])
 assert all(x not in json.dumps(export()) for x in [secret,'900001','900002','900005','900006','/p/','synthetic.pdf','publicboard.edsby.com'])
 assert not errors,errors
 assert all(t=='document' and u in {home,child,place,login,unknown,course,safe,messages} for u,t in requests),requests
 b.close()
print('v0.1.4.5 instrumentation, expanded route guards, compact summary and affected regressions PASS; SHA256',hashlib.sha256(src.encode()).hexdigest())
