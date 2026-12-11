"""Hosted-only Testing Lab integration using synthetic intercepted documents."""
import io,json,pathlib,zipfile
from playwright.sync_api import sync_playwright,expect
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
lab=(P/'testing-lab.js').read_text()
assert '// BEGIN EMBEDDED TESTING LAB\n'+lab+'// END EMBEDDED TESTING LAB' in src
origin='https://publicboard.edsby.com'
child=origin+'/p/BaseParentChild/900002'
other=origin+'/p/BaseParentChild/900099'
home=origin+'/p/BaseParent/900001'
private='SYNTHETIC_PRIVATE_TEST_SENTINEL'
def post(i):
 return f'<div class="xds-FeedItemComponent-component xds-feeds-feedItem xds-feeds-feedItem-threadRoot ParentStudentActivity-body-messages-item" data-nid="{i}" data-thread="{i+1000}"><div class="FeedItemComponent-itembody-content"><time class="FeedItemComponent-itembody-content-header-details-date" datetime="2026-12-01T10:00:00Z">date</time><div class="xds-FeedItemComponent-contents"><div class="feedItemBody"><div class="InspectMarkdownField-mdbody"><p>{private}</p></div></div></div></div></div>'
html=f'''<!doctype html><html lang=en><meta charset=utf-8><body class="body-BaseParentChild"><nav><a id="parent" href="/p/BaseParent/900001">Home</a><a id="profile" href="/p/Profile/900005">Profile</a><a href="/p/Messages/900006">Messages</a><a href="/p/Course/900007">Class</a><button aria-label="Notifications">Notifications</button></nav><main class="xdl-root BaseChild BaseParentChild"><div class="BaseParentChildSelector"><div class="BaseParentChildSelector-child-selected"><div class="IconAndContentBox-icon"><div class="IconAndContentBox-icon-initials profpic-initials" aria-hidden="true">QA</div></div></div></div><section class="ParentStudentActivity"><div id="feed" class="ParentStudentActivity-body-messages">{post(101)}</div><button id="older" aria-label="Show Older Posts">Older</button></section></main></body></html>'''
with sync_playwright() as p:
 b=p.chromium.launch();assert b.version=='159.0.8154.6',b.version
 ctx=b.new_context(accept_downloads=True,viewport={'width':1280,'height':900},service_workers='block')
 requests=[]
 def intercept(r):
  requests.append((r.request.url,r.request.resource_type))
  if r.request.resource_type=='document' and r.request.url in {child,other,home}:r.fulfill(status=200,content_type='text/html',body=html)
  else:r.abort()
 ctx.route('**/*',intercept)
 page=ctx.new_page();page.set_default_timeout(8000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 panel=page.locator('[data-labs-diagnostics]')
 testing=panel.get_by_role('region',name='Testing Lab')
 progress=testing.get_by_label('Testing progress')
 task=testing.get_by_label('Current test action')
 def click(name):panel.get_by_role('button',name=name,exact=True).click()
 def wait_progress(text):expect(progress).to_contain_text(text,timeout=10000)
 def open_page(url=child):
  page.goto(url);page.add_script_tag(content=src);click('Testing')
  expect(testing).to_be_visible();expect(testing.get_by_role('button',name='Scan current page')).to_be_enabled()
 def start(suite,profile='quick'):
  testing.get_by_text('Targeted tests',exact=True).click()
  testing.get_by_label('Test profile').select_option(profile)
  testing.get_by_label('Test suite').select_option(suite)
  click('Start test')
 def evidence():
  with page.expect_download() as d:click('Export test ZIP')
  raw=pathlib.Path(d.value.path()).read_bytes();assert len(raw)<=2097152
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   assert z.testzip() is None
   assert set(z.namelist())=={'manifest.json','diagnostics.json','tests.json','discovery.json','anomalies.json','requests.json','structures.json','coverage.json','observations.json','observed-actions.json','summary.txt'}
   for name in z.namelist():
    assert all(x.encode() not in z.read(name) for x in [private,'900002','900099','900001','900005','900006','900007','native:101:1101','/p/','publicboard.edsby.com','QA'])
   return {n:json.loads(z.read(n)) for n in z.namelist() if n.endswith('.json')}
 def step_ready(fragment):expect(task).to_contain_text(fragment,timeout=10000)
 def reopen_testing():click('Testing');expect(testing).to_be_visible()
 pathlib.Path('edsby-visual').mkdir(exist_ok=True)
 # Passive scan: immediate, no guided countdown, deduplicated explicit scans.
 open_page();click('Scan current page');wait_progress('Scan complete')
 z=evidence();assert z['manifest.json']['mode']=='scan' and z['manifest.json']['completed']==0
 assert len(z['observations.json'])==1 and z['observed-actions.json']==[] and z['structures.json']==[]
 assert z['coverage.json']['child-activity']['status']=='OBSERVED' and z['coverage.json']['feed']['status']=='OBSERVED'
 assert z['coverage.json']['capture']['status']=='NOT_VISITED' and z['coverage.json']['home']['status']=='NOT_VISITED'
 click('Scan current page');z=evidence()
 assert len(z['observations.json'])==1 and z['observations.json'][0]['occurrences']==2
 page.screenshot(path='edsby-visual/testing-scan-desktop.png')
 # Exploration preserves scan evidence and starts only on trusted explicit action.
 click('Start exploration');wait_progress('Exploring')
 page.evaluate("history.pushState(null,'','/p/Calendar/900010?targetDate=SECRET_CALENDAR_823')")
 expect(testing.get_by_label('Discovery coverage')).to_contain_text('2 unique snapshots')
 z=evidence();assert z['coverage.json']['calendar']['status']=='OBSERVED' and z['observed-actions.json']==[]
 assert all('SECRET_CALENDAR_823' not in json.dumps(v) and '900010' not in json.dumps(v) for v in z.values())
 # Return to same context: one structural row, increased occurrence count.
 page.evaluate("history.pushState(null,'','/p/BaseParentChild/900002')")
 page.wait_for_function("document.querySelector('[aria-label=\"Discovery coverage\"]').textContent.includes('2 unique snapshots')")
 # Make trusted manual actions produce native changes in this synthetic page only.
 page.evaluate("""()=>{document.querySelector('#parent').addEventListener('click',e=>{e.preventDefault();history.pushState(null,'','/p/BaseParent/900001')});document.querySelector('[aria-label="Notifications"]').addEventListener('click',()=>{const m=document.createElement('div');m.setAttribute('role','menu');m.textContent='SYNTHETIC_PRIVATE_TEST_SENTINEL';document.querySelector('nav').append(m)})}""")
 page.locator('#parent').click();expect(progress).to_contain_text('1 actions',timeout=4000)
 z=evidence();assert z['coverage.json']['home']['status']=='VERIFIED' and z['observed-actions.json'][0]['reason']=='recognized-route-change'
 page.locator('nav button[aria-label="Notifications"]').click();expect(progress).to_contain_text('2 actions',timeout=4000)
 z=evidence();assert z['coverage.json']['notifications']['status']=='VERIFIED'
 # Untrusted route transition remains structural-only; manual older-post growth settles.
 page.evaluate("history.pushState(null,'','/p/BaseParentChild/900002')")
 page.evaluate("(html)=>document.querySelector('#older').addEventListener('click',()=>document.querySelector('#feed').insertAdjacentHTML('beforeend',html))",post(103))
 page.locator('#older').click();expect(progress).to_contain_text('3 actions',timeout=4500)
 z=evidence();assert z['coverage.json']['feed-expansion']['status']=='VERIFIED'
 assert z['observed-actions.json'][-1]['metrics']['detectionMs']>=2000
 # Trusted capture result during passive exploration, no private activity in evidence.
 click('Activity');panel.locator('[data-activity-native] summary').click();click('Preview loaded posts')
 panel.get_by_label('Select post 1',exact=True).check();click('Capture selected')
 reopen_testing();expect(progress).to_contain_text('5 actions',timeout=4000)
 z=evidence();assert z['coverage.json']['preview']['status']=='VERIFIED' and z['coverage.json']['capture']['status']=='VERIFIED'
 assert z['observed-actions.json'][-1]['metrics']['added']==1 and z['structures.json']==[]
 # Manual pause and guard loss do not record new observations.
 click('Pause test');wait_progress('Paused')
 z=evidence();count=len(z['observations.json'])
 page.evaluate("history.pushState(null,'','/p/Timetable/900011')")
 page.wait_for_timeout(650);z=evidence();assert len(z['observations.json'])==count
 click('Resume test');wait_progress('Exploring');expect(testing.get_by_label('Discovery coverage')).not_to_contain_text(str(count)+' unique snapshots',timeout=4000)
 page.set_viewport_size({'width':390,'height':700})
 page.screenshot(path='edsby-visual/testing-explore-mobile.png')
 page.evaluate("document.querySelector('#profile').remove()");wait_progress('Paused: context')
 z=evidence();assert z['coverage.json']['capture']['status']=='VERIFIED'
 page.evaluate("history.pushState(null,'','/p/BasePublic/')")
 wait_progress('Idle');expect(testing.get_by_role('button',name='Export test ZIP')).to_be_disabled()
 # Scan/explore -> targeted tests retains existing evidence and reserved attempts.
 page.set_viewport_size({'width':1280,'height':900});open_page();click('Scan current page');wait_progress('Scan complete')
 testing.get_by_text('Targeted tests',exact=True).click();testing.get_by_label('Test suite').select_option('Lifecycle')
 click('Start test');wait_progress('1/2');click('Skip test');wait_progress('Complete')
 z=evidence();assert len(z['observations.json'])==1 and z['manifest.json']['completed']==2
 # Comprehensive starts with passive readiness then route action; user skip is explicit.
 open_page();start('Comprehensive')
 wait_progress('1/9');step_ready('Home')
 page.evaluate("history.pushState(null,'','/p/BaseParent/900001')")
 wait_progress('2/9');step_ready('class')
 page.evaluate("history.pushState(null,'','/p/Course/900007')")
 wait_progress('3/9');step_ready('notifications')
 click('Done / assess');wait_progress('4/9')
 click('Pause test');wait_progress('Paused');click('Resume test');step_ready('Messages')
 click('Skip test');wait_progress('5/9');click('Stop test')
 z=evidence();assert z['manifest.json']['completed']==5
 assert [r['outcome'] for r in z['tests.json']]==['PASS','PASS','PASS','NEEDS_EVIDENCE','SKIPPED']
 assert z['tests.json'][0]['elapsedMs']<1000 and z['tests.json'][0]['timing']['settlementMs'] is None
 assert all('actionToDetectionMs' in r['timing'] for r in z['tests.json'])
 assert len(z['discovery.json'])==5 and len(z['anomalies.json'])==2
 page.screenshot(path='edsby-visual/testing-desktop.png')
 click('Clear test evidence');wait_progress('Idle')
 # Missing control auto-advances; retry keeps original outcome and uses chosen deadline.
 open_page();start('Navigation','extended');step_ready('Home')
 page.evaluate("history.pushState(null,'','/p/BaseParent/900001')")
 wait_progress('1/8');step_ready('school')
 wait_progress('2/8')
 click('Stop test');z=evidence()
 assert z['tests.json'][1]['outcome']=='CONTROL_NOT_FOUND',z
 assert 5000<=z['tests.json'][1]['timing']['waitMs']<=6500
 assert any(x['test']=='school' and x['step']==2 for x in z['requests.json'])
 testing.get_by_text('Retry settings',exact=True).click()
 testing.get_by_label('Retry observation deadline').select_option('6000')
 testing.get_by_label('Retry action window').select_option('10000')
 click('Retry unresolved');step_ready('school')
 page.evaluate("history.pushState(null,'','/p/School/900008')")
 wait_progress('Complete');z=evidence()
 assert z['tests.json'][-1]['attempt']==2 and z['tests.json'][-1]['outcome']=='PASS'
 assert z['tests.json'][-1]['timing']['deadlineMs']==6000 and z['manifest.json']['retryAttempts']==1
 # Explicit structure: fixed allowlisted names only; hostile names and values omitted.
 page.evaluate("""()=>{const x=document.createElement('div');x.className='SYNTHETIC_PRIVATE_TEST_SENTINEL';x.id='SECRET_NODE_823';x.setAttribute('aria-label','SECRET_LABEL_823');x.setAttribute('role','SECRET_ROLE_823');x.setAttribute('data-private','SECRET_ATTR_823');x.textContent='SECRET_TEXT_823';document.querySelector('nav').append(x)}""")
 assert z['structures.json']==[]
 testing.get_by_text('Structural evidence',exact=True).click()
 testing.get_by_label('Structure scope').select_option('navigation');click('Capture structure')
 z=evidence();assert len(z['structures.json'])==1 and z['structures.json'][0]['nodes']
 assert all('SECRET_' not in json.dumps(v) for v in z.values())
 assert any(x['unknownClasses']>0 for x in z['structures.json'][0]['nodes'])
 # Categorical Timetable and same-route calendar/query changes, no identifiers exported.
 open_page();start('Navigation','extended')
 page.evaluate("history.pushState(null,'','/p/BaseParent/900001')")
 wait_progress('1/8');click('Skip test');wait_progress('2/8');click('Skip test');wait_progress('3/8')
 page.evaluate("history.pushState(null,'','/p/Calendar/900010')")
 wait_progress('4/8');step_ready('calendar date')
 page.evaluate("history.pushState(null,'','/p/Calendar/900010?targetDate=SECRET_CALENDAR_823')")
 wait_progress('5/8');step_ready('Timetable')
 page.evaluate("history.pushState(null,'','/p/Timetable/900011')")
 wait_progress('6/8');click('Stop test');z=evidence()
 assert z['tests.json'][4]['outcome']=='PARTIAL' and z['tests.json'][5]['outcome']=='PASS'
 assert z['discovery.json'][4]['before']['context']!=z['discovery.json'][4]['after']['context']
 assert any(e['page']=='timetable' for e in z['diagnostics.json']['events'])
 assert all('SECRET_CALENDAR_823' not in json.dumps(v) and '900011' not in json.dumps(v) for v in z.values())
 # Feed growth only after trusted user interaction; expansion ceiling is guidance, not native click interception.
 open_page();page.evaluate("(html)=>document.querySelector('#older').addEventListener('click',()=>document.querySelector('#feed').insertAdjacentHTML('beforeend',html))",post(102))
 start('Feed');step_ready('Show Older Posts')
 page.locator('#older').evaluate('e=>e.click()') # untrusted must not advance
 expect(progress).to_contain_text('0/3')
 page.locator('#older').click();wait_progress('Complete')
 z=evidence();assert [r['outcome'] for r in z['tests.json']]==['PASS','PASS','SKIPPED'],z['tests.json']
 assert z['discovery.json'][0]['after']['counts']['posts']>z['discovery.json'][0]['before']['counts']['posts']
 # Capture outcomes and deduplication use existing trusted reader actions.
 open_page();start('Capture');step_ready('preview loaded posts')
 click('Activity');panel.locator('[data-activity-native] summary').click();click('Preview loaded posts')
 reopen_testing();wait_progress('1/3');step_ready('capture one')
 click('Activity');panel.get_by_label('Select post 1',exact=True).check();click('Capture selected')
 reopen_testing();wait_progress('2/3');step_ready('recapture')
 click('Activity');click('Preview loaded posts');panel.get_by_label('Select post 1',exact=True).check();click('Capture selected')
 reopen_testing();wait_progress('Complete');z=evidence();assert [r['outcome'] for r in z['tests.json']]==['PASS','PASS','PASS'],z['tests.json']
 assert z['tests.json'][0]['metrics']['eligible']==1
 assert z['tests.json'][1]['metrics']['added']==1
 assert z['tests.json'][2]['metrics']['duplicates']==1 and z['tests.json'][2]['metrics']['records']==1
 # Responsive view, pause/alert and suspension; retained test ZIP cannot include activity.
 open_page();start('Responsive');step_ready('Resize')
 page.set_viewport_size({'width':390,'height':700});wait_progress('2/3');step_ready('reload ends')
 page.evaluate("document.querySelector('main').insertAdjacentHTML('beforeend','<div id=alert role=alert>private alert</div>')")
 wait_progress('Paused: alert');expect(testing.get_by_role('button',name='Done / assess')).to_be_disabled()
 page.evaluate("document.querySelector('#alert').remove()");step_ready('reload ends');wait_progress('2/3')
 page.screenshot(path='edsby-visual/testing-mobile.png')
 page.evaluate("document.querySelector('#profile').remove()");wait_progress('Paused: context')
 z=evidence();assert len(z['tests.json'])==2
 assert [x['outcome'] for x in z['tests.json']]==['PASS','PASS'],z['tests.json']
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 step_ready('reload ends')
 page.evaluate("history.pushState(null,'','/p/BasePublic/')")
 wait_progress('Idle');expect(testing.get_by_role('button',name='Export test ZIP')).to_be_disabled()
 page.evaluate("history.pushState(null,'','/p/BaseParentChild/900002')")
 expect(testing.get_by_role('button',name='Scan current page')).to_be_disabled()
 # Full document reload purges evidence. Time limit uses fixture clock offset only.
 open_page();start('Notifications');step_ready('notifications')
 page.evaluate("()=>{const original=performance.now.bind(performance);performance.now=()=>original()+301000}")
 wait_progress('Time limit');z=evidence();assert z['manifest.json']['status']=='Time limit'
 assert not errors,errors
 assert all(t=='document' and u in {child,other,home} for u,t in requests),requests
 b.close()
print('v0.2.7 Passive Discovery scan, exploration, coverage, privacy, cumulative evidence and guided regression PASS')
