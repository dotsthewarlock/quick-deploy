import json,pathlib,hashlib,zipfile,io,tempfile
from playwright.sync_api import sync_playwright,expect
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
schema=json.loads((P/'diagnostics.schema.json').read_text())
origin='https://publicboard.edsby.com'
home=origin+'/p/BaseParent/900001'
child=origin+'/p/BaseParentChild/900002'
place=origin+'/p/Place/900003'
login=origin+'/p/BasePublic/'
unknown=origin+'/outside/900004'
course=origin+'/p/Course/900007'
safe=origin+'/p/CourseSafe/900008'
messages=origin+'/p/Messages/900006'
extra={origin+'/p/School/900010':'school',origin+'/p/District/900011':'district',origin+'/p/Calendar/900012':'calendar',origin+'/p/Search/900013':'search',origin+'/p/Unexpected/900014':'other'}
auth_extra=origin+'/p/BasePublic/900015'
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
  if r.request.resource_type=='document' and r.request.url in {home,child,place,login,unknown,course,safe,messages,auth_extra,*extra}:
   body=fixture if r.request.url!=login else fixture.replace('<main','<input type=password><main',1)
   r.fulfill(status=200,content_type='text/html',body=body)
  else:r.abort()
 ctx.route('**/*',route)
 page=ctx.new_page()
 page.set_default_timeout(8000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 panel=page.locator('[data-labs-diagnostics]')
 def open_fixture(url,edit=None,diagnostics=True):
  page.goto(url)
  if edit:page.evaluate(edit)
  page.add_script_tag(content=src)
  assert panel.count()==1
  assert panel.get_by_role('button',name='Diagnostics',exact=True).get_attribute('aria-expanded')=='false'
  if diagnostics:panel.get_by_role('button',name='Diagnostics',exact=True).click()
 def click(name):panel.get_by_role('button',name=name,exact=True).click()
 def download(name):
  with page.expect_download() as d:click(name)
  return pathlib.Path(d.value.path()).read_bytes()
 def export():return json.loads(download('Export JSON'))
 def ready():return json.loads(download('Readiness JSON'))
 def wait_recording():
  page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('REC=ON')",timeout=4000)
 def wait_reason(reason):
  page.wait_for_function("""reason=>document.querySelector('[aria-label="Compact diagnostic summary"]').textContent.includes(' '+reason+' ROUTE=')""",arg=reason,timeout=4000)
 def blocked(reason):
  wait_reason(reason)
  expect(panel.get_by_role('button',name='Export JSON',exact=True)).to_be_disabled(timeout=4000)
  r=ready()
  assert r['reason']==reason and r['recording']=='OFF',r
  assert panel.get_by_role('button',name='Export JSON',exact=True).is_disabled()
  assert all(x not in json.dumps(r) for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 def suspended():
  wait_reason('SUSPENDED')
  r=ready()
  assert r['reason']=='SUSPENDED' and r['recording']=='OFF' and r['eventCount']>0,r
  for name in ['Copy JSON','Export JSON','Export ZIP']:
   expect(panel.get_by_role('button',name=name,exact=True)).to_be_enabled(timeout=4000)
  expect(panel.get_by_role('button',name='Snapshot',exact=True)).to_be_disabled(timeout=4000)
 open_fixture(login);blocked('AUTH_WAIT');assert ready()['eventCount']==0
 pathlib.Path('edsby-visual').mkdir(exist_ok=True)
 page.set_viewport_size({'width':1280,'height':900})
 page.screenshot(path='edsby-visual/lifecycle-login-1280.png')
 # Desktop SPA login: incomplete context cannot activate before all guards return.
 page.evaluate("""()=>{history.pushState(null,'','/p/BaseParent/900001');document.querySelector('input[type=password]').remove();document.querySelector('#profile').remove()}""")
 blocked('STARTUP')
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 wait_recording()
 assert ready()['reason']=='RECORDING' and export()['events'][0]['page']=='home'
 assert all(e['page']=='home' for e in export()['events'])
 page.set_viewport_size({'width':390,'height':700})
 open_fixture(unknown);blocked('STARTUP')
 open_fixture(auth_extra);blocked('AUTH_WAIT')
 for url,kind in extra.items():
  open_fixture(url);assert ready()['recording']=='ON' and export()['events'][-1]['page']==kind
  page.evaluate("document.querySelector('#parent').remove()")
  page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
  suspended()
 open_fixture(child,"document.querySelector('#profile').remove()")
 blocked('STARTUP')
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 wait_recording()
 assert ready()['recording']=='ON' and len(export()['events'])>=2
 open_fixture(home)
 assert ready()['recording']=='ON' and export()['mode']=='aggressive'
 for path,kind in [('/p/BaseParentChild/900002','child-activity'),('/p/Place/900003','place'),('/p/BaseParent/900001','home')]:
  page.evaluate('(p)=>history.pushState(null,"",p)',path)
  page.wait_for_function("kind=>[...document.querySelectorAll('[data-labs-diagnostics] [role=status]')].some(n=>n.textContent.startsWith('aggressive | '+kind+' | Ready |'))",arg=kind,timeout=4000)
  assert export()['events'][-1]['page']==kind
 retained=export();before=retained['events']
 page.evaluate("document.querySelector('#profile').remove()")
 suspended()
 # A valid heartbeat immediately before guard loss is permitted; no events
 # may be appended after the observed suspension.
 retained=export()
 assert retained['events'][:len(before)]==before
 assert ready()['eventCount']==len(retained['events'])
 click('Copy JSON');assert json.loads(page.evaluate('navigator.clipboard.readText()'))==retained
 with zipfile.ZipFile(io.BytesIO(download('Export ZIP'))) as z:
  assert json.loads(z.read('diagnostics.json'))==retained and json.loads(z.read('schema.json'))==schema
  assert all(x.encode() not in z.read(name) for name in z.namelist() for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 page.screenshot(path='edsby-visual/lifecycle-suspended-390.png')
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 wait_recording()
 assert ready()['recording']=='ON' and export()['events'][:len(retained['events'])]==retained['events']
 # Unknown in-page route retains short sanitized buffer; no recording until recovery.
 page.evaluate('history.pushState(null,"","/outside/900004")')
 suspended()
 n=ready()['eventCount'];page.wait_for_timeout(600);assert ready()['eventCount']==n
 page.evaluate('history.pushState(null,"","/p/BaseParent/900001")')
 wait_recording();assert ready()['recording']=='ON'
 # Mobile native structural variants, not source HTML.
 mobile="""document.querySelector('#profile').remove();document.querySelector('#messages').remove();document.querySelector('nav').insertAdjacentHTML('beforeend','<div class="UserSidebar-wrap-controls"><div class="xds-controls-sidebar-wrap-controls-logout" role="button"></div></div><div class="xds-MasterMobileControls-tabBar"><div class="MasterMobileControls-messages" role="navigation" aria-label="Messages"></div></div>')"""
 open_fixture(child,mobile)
 assert ready()['recording']=='ON'
 page.evaluate("document.querySelector('.UserSidebar-wrap-controls').remove()")
 suspended()
 open_fixture(child,mobile.replace('xds-controls-sidebar-wrap-controls-logout" role="button"','xds-controls-sidebar-wrap-controls-profile" role="link" aria-label="Profile"'))
 assert ready()['recording']=='ON'
 # Child-only mobile Home variant: no parent anchor; native Home and Messages
 # must share a bar and the existing native account corroboration must survive.
 mobile_home=mobile.replace('<div class="MasterMobileControls-messages"', '<div class="MasterMobileControls-home" role="navigation" aria-label="Home"></div><div class="MasterMobileControls-messages"')
 no_parent=";document.querySelector('#parent').remove()"
 # Mobile SPA login, using the accepted native child-only navigation variant.
 open_fixture(login);blocked('AUTH_WAIT')
 page.evaluate("""()=>{history.pushState(null,'','/p/BaseParentChild/900002');document.querySelector('input[type=password]').remove()}""")
 page.evaluate(mobile_home+no_parent)
 wait_recording()
 assert ready()['recording']=='ON' and ready()['guards']['parent']=='OK'
 assert all(e['page']=='child-activity' for e in export()['events'])
 open_fixture(child,mobile_home+no_parent)
 assert ready()['recording']=='ON' and ready()['guards']['parent']=='OK'
 assert export()['events']
 # Missing Home, mismatched role, and split navigation bars fail closed.
 for variant in [mobile,mobile_home.replace('aria-label="Home"','aria-label="Other"'),mobile_home.replace('role="navigation" aria-label="Home"','role="button" aria-label="Home"'),mobile_home.replace('aria-label="Home"></div><div class="MasterMobileControls-messages"','aria-label="Home"></div></div><div class="xds-MasterMobileControls-tabBar"><div class="MasterMobileControls-messages"')]:
  open_fixture(child,variant+no_parent);blocked('STARTUP');assert ready()['guards']['parent']=='NO'
 open_fixture(child,mobile_home+no_parent)
 page.evaluate("document.querySelector('.MasterMobileControls-home').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 suspended()
 page.evaluate("document.querySelector('.xds-MasterMobileControls-tabBar').insertAdjacentHTML('afterbegin','<div class=MasterMobileControls-home role=navigation aria-label=Home></div>')")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('REC=ON')",timeout=4000)
 assert any(e['type']=='recovery' and e['metrics']['guardMask']&32 for e in export()['events'])
 page.evaluate("document.querySelector('.UserSidebar-wrap-controls').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 suspended()
 open_fixture(child,mobile_home+no_parent)
 page.evaluate("document.querySelector('.MasterMobileControls-messages').remove()")
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('SUSPENDED')",timeout=4000)
 suspended()
 open_fixture(child,mobile_home+no_parent)
 page.evaluate('document.body.append(Object.assign(document.createElement("input"),{type:"password"}))')
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('AUTH_LOCKED')",timeout=4000)
 blocked('AUTH_LOCKED');assert ready()['eventCount']==0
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
 page.reload();page.add_script_tag(content=src);click('Diagnostics')
 assert ready()['reason']=='MODE_OFF' and export()['events']==[]
 assert page.evaluate('Object.keys(localStorage)')==['labs.edsby.pilot.mode']
 # Even an established session in Off mode must terminal-lock on explicit logout.
 page.evaluate("history.pushState(null,'','/p/BasePublic/')")
 blocked('AUTH_LOCKED')
 page.evaluate("history.pushState(null,'','/p/BaseParentChild/900002')")
 blocked('AUTH_LOCKED')
 assert ready()['eventCount']==0
 open_fixture(child)
 assert ready()['reason']=='MODE_OFF'
 click('Normal');assert ready()['recording']=='ON'
 click('Aggressive');data=export()
 click('Copy JSON');assert json.loads(page.evaluate('navigator.clipboard.readText()'))==data
 with zipfile.ZipFile(io.BytesIO(download('Export ZIP'))) as z:
  assert z.testzip() is None and json.loads(z.read('diagnostics.json'))==data
  assert json.loads(z.read('schema.json'))==schema
  assert all(x.encode() not in z.read(name) for name in z.namelist() for x in [secret,'900001','900002','900003','900005','900006','/p/','publicboard.edsby.com'])
 # Actual login signal clears and locks even after controls return.
 page.evaluate('document.body.append(Object.assign(document.createElement("input"),{type:"password"}))')
 blocked('AUTH_LOCKED');assert ready()['eventCount']==0
 page.screenshot(path='edsby-visual/lifecycle-locked-390.png')
 page.evaluate('document.querySelector("input[type=password]").remove()')
 blocked('AUTH_LOCKED')
 # Persistent uncertainty clears old buffer; valid context can begin a fresh sequence.
 open_fixture(home)
 page.evaluate("document.querySelector('#profile').remove()")
 suspended()
 page.wait_for_function("document.querySelector('[aria-label=\"Compact diagnostic summary\"]').textContent.includes('REC=OFF N=0 ')",timeout=12000)
 blocked('SUSPENSION_EXPIRED');assert ready()['eventCount']==0
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 wait_recording();assert ready()['recording']=='ON'
 # Additional route categories retain all existing corroborating guards.
 for url,kind in [(course,'course'),(safe,'course-safe'),(messages,'messages')]:
  open_fixture(url)
  assert ready()['recording']=='ON' and export()['events'][-1]['page']==kind
  page.evaluate("document.querySelector('#parent').remove()")
  suspended()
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
 assert d['schemaVersion']==4 and any(e['type']=='heartbeat' for e in d['events']),d
 for e in d['events']:
  expected=next(x['then']['properties']['metrics']['required'] for x in schema['properties']['events']['items']['allOf'] if x['if']['properties']['type']['const']==e['type'])
  assert set(e['metrics'])==set(expected),e
 # Observe no growth or heartbeat during Off or unsupported contexts.
 click('Off');d=export();page.locator('#older').click();page.wait_for_timeout(5500);assert export()==d
 click('Aggressive')
 page.evaluate("document.querySelector('#profile').remove()")
 suspended()
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 wait_recording()
 assert any(e['type']=='recovery' and e['metrics']['guardMask']&8 for e in export()['events'])
 assert all(x not in json.dumps(export()) for x in [secret,'900001','900002','900005','900006','/p/','synthetic.pdf','publicboard.edsby.com'])
 # Synthetic, user-imported activity only.
 open_fixture(child,"document.querySelector('main').insertAdjacentHTML('beforeend','<button id=older aria-label=\"Show Older Posts\">Older</button>')",diagnostics=False)
 reader=panel.get_by_role('region',name='Activity reader')
 advanced=reader.locator('[data-activity-advanced]')
 assert not advanced.evaluate('e=>e.open')
 advanced.locator('summary').click()
 reader.get_by_role('button',name='Find older posts').click()
 assert page.evaluate("document.activeElement.id")== 'older'
 assert not reader.is_visible()
 click('Activity')
 assert reader.is_visible() and panel.get_by_label('Compact diagnostic summary').is_visible()
 assert 'Capture loaded activity' in reader.inner_text()
 first={'id':'sample-post-1','childRefs':[{'id':'child-a','label':'Child A','sourceUrl':child}],'publishedAt':'2026-12-01T10:00:00Z','capturedAt':'2026-12-09T12:00:00Z','author':'Teacher A','category':'Classroom','text':'Synthetic older activity','references':[{'kind':'photo','label':'Sample photo','url':'https://example.invalid/sample.jpg'},{'kind':'form','label':'Unresolved form','url':None}],'reviewedAt':None,'revision':1}
 second={**first,'id':'sample-post-2','childRefs':[{'id':'child-b','label':'Child B','sourceUrl':origin+'/p/BaseParentChild/900099'}],'publishedAt':'2026-12-02T10:00:00Z','text':'Synthetic recent activity','references':[]}
 def import_records(rs):
  data={'schemaVersion':1,'kind':'edsby-activity','exportedAt':'2026-12-09T12:00:00Z','records':rs}
  # Chromium's native path-backed file chooser preserves trusted change events.
  # In-memory Playwright payloads can dispatch synthetic/untrusted events.
  page.evaluate("""()=>{
   window.fixtureFileTrusted=null;window.fixtureImportFinished=false;
   const input=document.querySelector('[aria-label="Import activity JSON file"]');
   input.addEventListener('change',e=>{window.fixtureFileTrusted=e.isTrusted},{once:true,capture:true});
   const observer=new MutationObserver(()=>{window.fixtureImportFinished=true;observer.disconnect()});
   observer.observe(document.querySelector('[aria-label="Activity status"]'),{childList:true,characterData:true,subtree:true});
  }""")
  with tempfile.TemporaryDirectory() as tmp:
   sample=pathlib.Path(tmp)/'sample.json'
   sample.write_text(json.dumps(data),encoding='utf-8')
   with page.expect_file_chooser(timeout=5000) as chooser:
    reader.get_by_role('button',name='Import JSON',exact=True).click()
   chooser.value.set_files(str(sample))
   assert page.evaluate('window.fixtureFileTrusted') is True,'File change must be trusted'
   page.wait_for_function('window.fixtureImportFinished===true',timeout=5000)
  print('Trusted file import:',reader.get_by_label('Activity status').inner_text())
 def posts():return reader.locator('[data-activity-post]')
 import_records([first,second])
 page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===2")
 assert 'Synthetic recent activity' in posts().first.inner_text()
 assert '2 of 2 posts' in reader.get_by_label('Activity status').inner_text()
 for label in ['Child','Category','Review status','Search posts','From date','To date','Memory expiry']:
  assert reader.get_by_label(label,exact=True).count()==1,label
 reader.get_by_label('Child',exact=True).select_option('child-a')
 assert posts().count()==1 and 'older activity' in posts().first.inner_text()
 reader.get_by_label('Child',exact=True).select_option('')
 posts().first.locator('summary').click()
 posts().first.get_by_role('button',name='Mark reviewed').click()
 reader.get_by_label('Review status').select_option('reviewed')
 assert posts().count()==1
 reader.get_by_label('Review status').select_option('')
 import_records([{**first,'childRefs':second['childRefs']}])
 page.wait_for_function("document.querySelectorAll('[data-activity-post]')[1].textContent.includes('Child B')")
 assert posts().count()==2
 import_records([{**second,'capturedAt':'2026-12-09T13:00:00Z','text':'Synthetic revised recent activity'}])
 page.wait_for_function("document.querySelector('[data-activity-post]').textContent.includes('revised recent activity')")
 assert 'New' in posts().first.inner_text()
 activity=json.loads(download('Export activity JSON'))
 assert activity['schemaVersion']==1 and len(activity['records'])==2
 assert len(activity['records'][0]['childRefs'])==2 and activity['records'][1]['revision']==2
 # Reject unsafe links and conflicting identities without destroying the model.
 import_records([{**second,'references':[{'kind':'photo','label':'bad','url':'javascript:alert(1)'}]}])
 page.wait_for_function("document.querySelector('[aria-label=\"Activity status\"]').textContent.includes('Import rejected')")
 assert json.loads(download('Export activity JSON'))['records']==activity['records']
 import_records([{**second,'publishedAt':'2026-12-03T10:00:00Z'}])
 page.wait_for_function("document.querySelector('[aria-label=\"Activity status\"]').textContent.includes('Import rejected')")
 assert posts().count()==2
 reader.get_by_label('Search posts').fill('older');assert posts().count()==1
 reader.get_by_label('Search posts').fill('')
 reader.get_by_label('From date').fill('2026-12-02');assert posts().count()==1
 reader.get_by_label('From date').fill('')
 reader.get_by_label('Category').select_option('Classroom');assert posts().count()==2
 reader.get_by_label('Category').select_option('')
 advanced.locator('summary').click()
 assert not advanced.evaluate('e=>e.open')
 pathlib.Path('edsby-visual').mkdir(exist_ok=True)
 for width,height in [(390,700),(1280,900)]:
  page.set_viewport_size({'width':width,'height':height})
  rect=panel.bounding_box();assert rect and rect['x']>=0 and rect['x']+rect['width']<=width+1,rect
  assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  body=panel.locator('[data-labs-companion-body]')
  header=panel.locator('[data-labs-companion-header]')
  compact=panel.get_by_label('Compact diagnostic summary')
  page.evaluate('()=>document.activeElement.blur()')
  body.evaluate('e=>e.scrollTop=0')
  def check_shell():
   shell=panel.bounding_box()
   for item in [header,compact]:
    box=item.bounding_box()
    assert box and box['y']>=shell['y']-1 and box['y']+box['height']<=shell['y']+shell['height']+1,(shell,box)
  check_shell()
  first_box=posts().first.bounding_box();body_box=body.bounding_box()
  assert first_box and body_box and first_box['y']<body_box['y']+body_box['height'],(first_box,body_box)
  page.screenshot(path=f'edsby-visual/activity-{width}.png')
  advanced.locator('summary').click()
  body.evaluate('e=>e.scrollTop=e.scrollHeight')
  check_shell()
  page.screenshot(path=f'edsby-visual/activity-{width}-scrolled.png')
  body.evaluate('e=>e.scrollTop=0')
  advanced.locator('summary').click()
  body.evaluate('e=>e.scrollTop=0')
 page.set_viewport_size({'width':390,'height':700})
 # Diagnostics stay free of imported content and references.
 click('Diagnostics');assert secret not in json.dumps(export())
 assert all(v not in json.dumps(export()) for v in ['Synthetic older activity','Child A','sample-post-1','example.invalid','900099'])
 click('Diagnostics')
 # Guard loss clears the activity model. Recovery does not restore private records.
 page.evaluate("document.querySelector('#profile').remove()")
 page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===0")
 assert reader.get_by_role('button',name='Export activity JSON').is_disabled()
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_function("document.querySelector('[aria-label=\"Activity status\"]').textContent.includes('Import a local')")
 import_records(activity['records']);page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===2")
 assert json.loads(download('Export activity JSON'))['records']==activity['records']
 reader.get_by_role('button',name='Purge activity').click();assert posts().count()==0
 import_records(activity['records']);page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===2")
 if not advanced.evaluate('e=>e.open'):advanced.locator('summary').click()
 reader.get_by_label('Memory expiry').select_option('1')
 # Advance only the fixture's wall-clock reading, keeping the native polling timer.
 page.evaluate('()=>{const now=Date.now;Date.now=()=>now()+3601000}')
 page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===0")
 assert reader.get_by_role('button',name='Export activity JSON').is_disabled()
 assert page.evaluate('Object.keys(localStorage)')==['labs.edsby.pilot.mode']
 # Explicit auth loss purges actual imported activity as well as diagnostics.
 import_records(activity['records']);page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===2")
 page.evaluate("history.pushState(null,'','/p/BasePublic/')")
 page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===0")
 assert reader.get_by_role('button',name='Export activity JSON').is_disabled()
 click('Diagnostics');blocked('AUTH_LOCKED')
 page.evaluate("history.pushState(null,'','/p/BaseParentChild/900002')")
 blocked('AUTH_LOCKED')
 assert ready()['eventCount']==0
 assert panel.get_by_role('button',name='Import JSON',include_hidden=True,exact=True).is_disabled()
 assert not errors,errors
 assert all(t=='document' and u in {home,child,place,login,unknown,course,safe,messages,auth_extra,*extra} for u,t in requests),requests
 b.close()
print('v0.2.6 activity reader and guarded diagnostics PASS; SHA256',hashlib.sha256(src.encode()).hexdigest())
