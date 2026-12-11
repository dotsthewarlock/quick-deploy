"""Hosted synthetic native-adapter acceptance. Never accesses a real Edsby page."""
import hashlib,json,pathlib
from playwright.sync_api import sync_playwright
P=pathlib.Path(__file__).parent
src=(P/'edsby-diagnostics.user.js').read_text()
adapter=(P/'native-adapter.js').read_text()
assert '// BEGIN EMBEDDED NATIVE ADAPTER\n'+adapter+' // END EMBEDDED NATIVE ADAPTER' in src
origin='https://publicboard.edsby.com'
child_a=origin+'/p/BaseParentChild/900002'
child_b=origin+'/p/BaseParentChild/900099'
home=origin+'/p/BaseParent/900001'
root_classes='xds-feeds-feedItem xds-FeedItemComponent-component xds-feeds-feedItem-threadRoot ParentStudentActivity-body-messages-item'
date1='2026-12-01T10:00:00Z'
date2='2026-12-02T11:00:00Z'
def post(nid,thread,text,dt=date1,tag='div',extra='',body_extra='',header_date=None,body=True):
 dateattr=f' datetime="{dt}"' if tag=='time' else ''
 dateheader='' if tag=='time' and header_date is None else f'<time class="FeedItemComponent-itembody-content-header-details-date" datetime="{header_date or dt}">date</time>'
 md=f'<div class="xds-FeedItemComponent-contents"><div class="feedItemBody"><div class="InspectMarkdownField-mdbody">{text}{body_extra}</div></div></div>' if body else ''
 return f'<{tag} class="{root_classes}" data-nid="{nid}" data-thread="{thread}"{dateattr} {extra}><div class="FeedItemComponent-itembody-content"><header>HEADER_SENTINEL{dateheader}</header>{md}<footer class="FeedItemComponent-postfooter">REPLY_SENTINEL</footer></div></{tag}>'
first=post(101,201,'<p>Shared synthetic <strong>classroom</strong> update</p><p>Second line</p>',body_extra='<span hidden>HIDDEN_SENTINEL</span><span aria-hidden="true">ARIA_SENTINEL</span><span style="display:none">CSS_SENTINEL</span><button>CONTROL_SENTINEL</button><div class="FeedItemContent-fileWrapper"><a href="https://example.invalid/test.pdf">ATTACHMENT_SENTINEL</a></div><div class="xds-feeds-feedItem">NESTED_REPLY_SENTINEL</div>')
unselected=post(102,202,'<p id="unselected">UNSELECTED_SENTINEL</p>',dt=date2,tag='time')
invalid_date=post(103,203,'INVALID_DATE_SENTINEL',dt='2026-02-30T10:00:00Z')
conflicting_date=post(104,204,'CONFLICT_DATE_SENTINEL',tag='time',header_date=date2)
hidden=post(105,205,'HIDDEN_POST_SENTINEL',extra='hidden')
missing=post(106,206,'',body=False)
bad_id=post('invalid',207,'INVALID_ID_SENTINEL')
feed_a=first+unselected+invalid_date+conflicting_date+hidden+missing+bad_id
feed_b=post(101,201,'<p>Shared synthetic <strong>classroom</strong> update</p><p>Second line</p>')+post(108,208,'<p>Second child recent activity</p>',dt=date2,tag='time')
def badges(which):
 return '<div class="BaseParentChildSelector"><div class="IconAndContentBox"><div class="IconAndContentBox-icon"><div class="IconAndContentBox-icon-initials profpic-initials" aria-hidden="true">ZZ</div></div></div><div class="BaseParentChildSelector-child-selected IconAndContentBox"><div class="IconAndContentBox-icon"><div class="IconAndContentBox-icon-initials profpic-initials" aria-hidden="true">'+which+'</div></div></div></div>'
fixture=lambda feed: f'<!doctype html><html lang="en"><meta charset=utf-8><body class="body-BaseParentChild"><nav><a id="parent" href="/p/BaseParent/900001">Parent</a><a id="profile" href="/p/Profile/900005">Profile</a><a id="messages" href="/p/Messages/900006">Messages</a></nav><main class="xdl-root BaseChild BaseParentChild"><div id="child-selector">{badges("QA" if feed==feed_a else "QB")}</div><section class="ParentStudentActivity"><div id="feed" class="ParentStudentActivity-body-messages">{feed}</div></section></main></body></html>'
with sync_playwright() as p:
 b=p.chromium.launch()
 assert b.version=='159.0.8154.6',b.version
 ctx=b.new_context(accept_downloads=True,viewport={'width':900,'height':850},service_workers='block')
 requests=[]
 def intercept(r):
  requests.append((r.request.url,r.request.resource_type))
  if r.request.resource_type=='document' and r.request.url in {child_a,child_b,home}:
   r.fulfill(status=200,content_type='text/html',body=fixture(feed_a if r.request.url==child_a else feed_b if r.request.url==child_b else ''))
  else:r.abort()
 ctx.route('**/*',intercept)
 page=ctx.new_page();page.set_default_timeout(8000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 panel=page.locator('[data-labs-diagnostics]')
 def click(name):panel.get_by_role('button',name=name,exact=True).click()
 def download(name):
  with page.expect_download() as d:click(name)
  return json.loads(pathlib.Path(d.value.path()).read_bytes())
 def activity():return download('Export activity JSON')['records']
 def open_page(url,source):
  page.goto(url);page.add_script_tag(content=source)
  assert panel.count()==1
 def wait_navigation(url):
  # The production heartbeat may reconcile on its second tick; wait on its actual state.
  page.wait_for_function("""home=>{
   const panel=document.querySelector('[data-activity-native]');
   const status=panel.querySelector('[aria-label="Native capture status"]');
   const capture=[...panel.querySelectorAll('button')].find(n=>n.textContent==='Capture selected');
   return panel.hidden===home && !panel.open && capture.disabled
      && panel.querySelector('[aria-label="Child initials"]').value===''
      && status.textContent.startsWith('Native page changed');
  }""",arg=url==home,timeout=4000)
 def wait_selection_cleared():
  page.wait_for_function("""()=>{
   const panel=document.querySelector('[data-activity-native]');
   const capture=[...panel.querySelectorAll('button')].find(n=>n.textContent==='Capture selected');
   return capture.disabled && !panel.querySelector('.native-choices input');
  }""",timeout=4000)
 def move(url,feed):
  # Synthetic SPA navigation only; no provider requests.
  changed=page.url!=url
  pending=panel.locator('[data-activity-native] .native-choices input').count()>0
  page.evaluate("""({url,feed,badge})=>{history.pushState(null,'',url);document.querySelector('#feed').innerHTML=feed;document.querySelector('#child-selector').innerHTML=badge}""",{'url':url,'feed':feed,'badge':badges('QA' if url==child_a else 'QB')})
  if changed:wait_navigation(url)
  elif pending:wait_selection_cleared()
 def status(expected):
  page.wait_for_function("(s)=>document.querySelector('[aria-label=\"Native capture status\"]').textContent.startsWith(s)",arg=expected,timeout=4000)
 def preview(expected):
  capture_panel=panel.locator('[data-activity-native]')
  if not capture_panel.evaluate('e=>e.open'):capture_panel.locator('summary').click()
  click('Preview loaded posts');status(expected)
 def capture(expected,indices):
  for i in indices:panel.get_by_label('Select post '+str(i),exact=True).check()
  click('Capture selected');status(expected)
 def read_diag():
  click('Diagnostics')
  d=download('Export JSON')
  click('Diagnostics')
  return d
 # Exercise the exact installable candidate in intercepted synthetic documents.
 open_page(child_a,src)
 assert panel.get_by_role('button',name='Export activity JSON').is_disabled()
 assert panel.locator('[data-activity-post]').count()==0
 assert 'UNSELECTED_SENTINEL' not in panel.inner_text()
 assert not panel.locator('[data-activity-native]').evaluate('e=>e.open')
 panel.locator('[data-activity-native] summary').click()
 # Missing badge and empty label must reject; manual initials are an explicit fallback.
 page.evaluate("document.querySelector('#child-selector').replaceChildren()")
 click('Preview loaded posts');status('Preview rejected')
 assert panel.get_by_role('button',name='Capture selected',include_hidden=True).is_disabled()
 panel.get_by_label('Child initials').fill('QA')
 preview('Eligible 2; skipped 5')
 click('Cancel selection')
 page.evaluate("(html)=>document.querySelector('#child-selector').innerHTML=html",badges('QA'))
 panel.get_by_label('Child initials').fill('')

 page.evaluate("""()=>{
  window.unselectedReads=0;
  const text=document.querySelector('#unselected').firstChild;
  const getter=Object.getOwnPropertyDescriptor(Node.prototype,'nodeValue').get;
  Object.defineProperty(text,'nodeValue',{get(){window.unselectedReads++;return getter.call(this)}});
 }""")
 panel.get_by_role('button',name='Preview loaded posts').evaluate('e=>e.click()')
 assert panel.get_by_label('Native capture status').inner_text()=='Confirm initials, then preview'
 preview('Eligible 2; skipped 5')
 assert panel.get_by_label('Child initials').input_value()=='QA'
 assert page.evaluate('window.unselectedReads')==0
 assert 'UNSELECTED_SENTINEL' not in panel.inner_text()
 click('Locate post 1')
 assert page.evaluate("document.activeElement.getAttribute('data-nid')")=='101'
 assert page.evaluate('window.unselectedReads')==0
 click('Activity')
 capture('Captured 1',[1])
 assert page.evaluate('window.unselectedReads')==0
 records=activity();assert len(records)==1
 expected='Shared synthetic classroom update\n\nSecond line'
 assert records[0]['text']==expected,records
 assert records[0]['id']=='native:101:201' and records[0]['publishedAt']=='2026-12-01T10:00:00.000Z'
 assert records[0]['references']==[] and records[0]['author']==''
 assert records[0]['childRefs'][0]['id']=='native-child:900002' and records[0]['childRefs'][0]['label']=='QA'
 assert all(x not in json.dumps(records) for x in ['HEADER_SENTINEL','REPLY_SENTINEL','HIDDEN_SENTINEL','ARIA_SENTINEL','CSS_SENTINEL','CONTROL_SENTINEL','ATTACHMENT_SENTINEL','UNSELECTED_SENTINEL','example.invalid'])
 panel.locator('[data-activity-post] summary').click()
 click('Mark reviewed')
 reviewed=activity()[0]['reviewedAt'];assert reviewed
 # No selected body read until a trusted capture; duplicate capture preserves review.
 preview('Eligible 2; skipped 5')
 panel.get_by_label('Select post 1',exact=True).check()
 panel.get_by_role('button',name='Capture selected').evaluate('e=>e.click()')
 assert len(activity())==1
 click('Capture selected');status('Captured 1')
 assert activity()[0]['reviewedAt']==reviewed
 # Capture from the second child within the same document; shared record merges.
 # Route changes with old feed nodes still present must fail closed.
 page.evaluate("(url)=>history.pushState(null,'',url)",child_b)
 wait_navigation(child_b)
 preview('Preview rejected')
 move(child_b,feed_b);preview('Eligible 2; skipped 0');capture('Captured 2',[1,2])
 records=activity()
 assert len(records)==2 and len(records[0]['childRefs'])==2 and records[0]['reviewedAt']==reviewed
 assert [x['label'] for x in records[0]['childRefs']]==['QA','QB']
 assert records[1]['id']=='native:108:208' and records[1]['publishedAt']=='2026-12-02T11:00:00.000Z'
 assert records[1]['text']=='Second child recent activity'
 assert 'Second child recent activity' in panel.locator('[data-activity-post]').first.inner_text()
 pathlib.Path('edsby-visual').mkdir(exist_ok=True)
 page.screenshot(path='edsby-visual/native-reader-900.png')
 preview('Eligible 2; skipped 0')
 page.set_viewport_size({'width':390,'height':700})
 page.screenshot(path='edsby-visual/native-selection-390.png')
 click('Cancel selection')
 page.set_viewport_size({'width':900,'height':850})
 # Known initials are reused without a badge; mismatched native initials fail closed.
 page.evaluate("document.querySelector('#child-selector').replaceChildren()")
 panel.get_by_label('Child initials').fill('')
 preview('Eligible 2; skipped 0')
 assert panel.get_by_label('Child initials').input_value()=='QB'
 click('Cancel selection')
 page.evaluate("(html)=>document.querySelector('#child-selector').innerHTML=html",badges('QC'))
 preview('Preview rejected: existing child label conflicts')
 assert activity()==records
 # Same source ID and date, new content: revision and review reset.
 move(child_b,post(101,201,'<p>Edited classroom update</p>')+post(108,208,'<p>Second child recent activity</p>',dt=date2,tag='time'))
 preview('Eligible 2; skipped 0');capture('Captured 1',[1])
 records=activity();assert records[0]['revision']==2 and records[0]['reviewedAt'] is None
 assert records[0]['text']=='Edited classroom update' and len(records[0]['childRefs'])==2
 # Ambiguous native IDs across children and duplicate roots fail before capture.
 move(child_b,post(101,999,'conflicting identity'))
 preview('Preview rejected');assert activity()==records
 move(child_b,feed_b+post(108,208,'duplicate root',dt=date2))
 preview('Preview rejected');assert activity()==records
 # Changed date for an existing ID is rejected atomically by the shared model.
 move(child_b,post(101,201,'conflicting date',dt=date2))
 preview('Eligible 1; skipped 0');capture('Capture rejected',[1]);assert activity()==records
 # Stale selection on route change or replaced DOM is rejected, without reading the new body.
 move(child_b,feed_b);preview('Eligible 2; skipped 0')
 panel.get_by_label('Select post 1',exact=True).check()
 move(child_a,feed_a)
 assert panel.get_by_role('button',name='Capture selected',include_hidden=True).is_disabled();assert activity()==records
 preview('Eligible 2; skipped 5')
 panel.get_by_label('Select post 1',exact=True).check()
 move(child_a,feed_a)
 assert panel.get_by_role('button',name='Capture selected',include_hidden=True).is_disabled()
 assert activity()==records
 # A bounded batch must not partially commit when selected text is invalid.
 move(child_a,post(301,401,'valid new')+post(302,402,'x'*16001))
 preview('Eligible 2; skipped 0');capture('Capture rejected',[1,2]);assert activity()==records
 # Loaded-root limit and selection limit.
 move(child_a,''.join(post(1000+i,2000+i,'sample') for i in range(101)))
 preview('Preview rejected');assert activity()==records
 move(child_a,''.join(post(1000+i,2000+i,'sample') for i in range(21)))
 preview('Eligible 21; skipped 0')
 panel.locator('[data-activity-native] input[type=checkbox]').evaluate_all('es=>es.forEach(e=>e.checked=true)')
 panel.get_by_role('button',name='Capture selected').evaluate('e=>e.disabled=false')
 click('Capture selected');status('Capture rejected');assert activity()==records
 # Non-child scope and private diagnostic separation.
 move(home,'')
 panel.locator('[data-activity-native]').wait_for(state='hidden',timeout=2500)
 assert panel.get_by_role('button',name='Capture selected',include_hidden=True).is_disabled()
 d=read_diag();assert all(x not in json.dumps(d) for x in ['native:101:201','Edited classroom','QA','QB','900099','example.invalid'])
 move(child_a,feed_a);preview('Eligible 2; skipped 5')
 panel.get_by_label('Select post 1',exact=True).check()
 page.evaluate("document.querySelector('#profile').remove()")
 page.wait_for_function("document.querySelectorAll('[data-activity-post]').length===0")
 assert panel.get_by_role('button',name='Capture selected',include_hidden=True).is_disabled()
 assert panel.get_by_role('button',name='Export activity JSON').is_disabled()
 page.evaluate("document.querySelector('nav').insertAdjacentHTML('beforeend','<a id=profile href=/p/Profile/900005>Profile</a>')")
 page.wait_for_function("document.querySelector('[aria-label=\"Activity status\"]').textContent.includes('Import a local')")
 assert panel.locator('[data-activity-post]').count()==0
 preview('Eligible 2; skipped 5');capture('Captured 1',[1])
 click('Purge activity');assert panel.locator('[data-activity-post]').count()==0
 assert page.evaluate('Object.keys(localStorage)')==['labs.edsby.pilot.mode'] or page.evaluate('Object.keys(localStorage)')==[]
 # A full document navigation clears the memory-only model; no silent persistence.
 open_page(child_b,src)
 assert panel.locator('[data-activity-post]').count()==0
 assert panel.get_by_role('button',name='Export activity JSON').is_disabled()
 assert not errors,errors
 assert all(t=='document' and u in {child_a,child_b,home} for u,t in requests),requests
 b.close()
print('v0.2.7 selected dashboard initials, existing capture and merge synthetic integration PASS; actual native acceptance pending')
print('Candidate SHA256',hashlib.sha256(src.encode()).hexdigest())
print('Adapter SHA256',hashlib.sha256(adapter.encode()).hexdigest())
