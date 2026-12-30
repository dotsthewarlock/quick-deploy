from playwright.sync_api import sync_playwright
import json,datetime,sys
ids=json.load(open('tests/identities.json'))
assert len(ids)==10
base='http://127.0.0.1:8134/'
api='https://ski-outlook-lifts-preview.dotsthewarlock.workers.dev/'
now=1798390800000
errors=[]
seen=[]
snowURL='https://ski-outlook-reports.dotsthewarlock.workers.dev/brighton/snow'
def route(r):
 u=r.request.url
 if u.startswith(base):return r.continue_()
 seen.append(u)
 if u==snowURL:
  if state=='no-snow':return r.abort()
  return r.fulfill(headers={'Access-Control-Allow-Origin':'*'},json=dict(id='brighton',kind='snow',checked=now,time=now-3600000,values=dict(base=38,snow24=0,snow48=0,snow7=0),surface='Wet Snow'))
 if u.startswith(('https://ensemble-api.open-meteo.com/','https://api.open-meteo.com/')):
  names=['temperature_2m','relative_humidity_2m','snowfall','rain','wind_gusts_10m','visibility']
  hourly={'time':[now//1000+i*3600 for i in range(-175,100)]}
  for suffix in (['']+['_member%02d'%i for i in range(1,12)] if 'ensemble-api' in u else ['']):
   for key,value in zip(names,[-5,75,0.2,0,12,12000]): hourly[key+suffix]=[value]*275
  return r.fulfill(headers={'Access-Control-Allow-Origin':'*'},json={'hourly':hourly,'hourly_units':dict(zip(names,['°C','%','cm','mm','km/h','m']))})
 k=u.removeprefix(api).split('?')[0]
 if k not in ids:return r.abort()
 if state=='missing':return r.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'},body='{}')
 t=now-86400000 if state=='stale' else now
 if k=='brighton' and state.startswith('pilot'):
  early=state=='pilot-early'
  if state=='pilot-stale':t-=3*3600000
  return r.fulfill(headers={'Access-Control-Allow-Origin':'*'},json=dict(resort=k,checked=now,liftTime=t,trailTime=t,context=dict(groomed=4),totals=dict(lifts=dict(open=0 if early else 3,total=12),trails=dict(open=0 if early else 4,total=25)),
   lifts=[dict(id=i,name=n,status='Scheduled' if early else 'Open',start='09:00',end='21:00') for i,n in ids[k]['lifts']],
   trails=[dict(id=i,name=n,status='Closed' if early else 'Open',level='Blue' if i in [3293,3294] else 'TerrainPark') for i,n in ids[k]['trails']]))
 ops=dict(status='Open',start='13:00' if state=='early' else '08:00',end='16:00')
 r.fulfill(headers={'Access-Control-Allow-Origin':'*'},json=dict(resort=k,checked=t,liftTime=t,trailTime=t,operations=ops,context={'groomed':7,'snowmaking':2},schedules=[dict(resort=k,date='2026-12-28',checked=t,confirmed=True,operations=dict(status='Closed'))] if state=='closure' else [],lifts=[dict(id=i,name=n,**ops) for i,n in ids[k]['lifts']],trails=[dict(id=i,name=n,status='Open',level='Green') for i,n in ids[k]['trails']]))
with sync_playwright() as p:
 b=p.chromium.launch()
 print('Chromium',b.version)
 assert b.version=='159.0.8154.6'
 page=b.new_page(is_mobile=True,has_touch=True,color_scheme='dark',service_workers='block')
 page.set_default_timeout(5000)
 page.clock.set_fixed_time(datetime.datetime.fromtimestamp(now/1000,datetime.timezone.utc))
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/*',route)
 if sys.argv[1:] and sys.argv[1:]!=['--brighton-only']:raise ValueError('Unknown smoke scope')
 if sys.argv[1:]==['--brighton-only']:
  page.set_viewport_size(dict(width=360,height=780))
  for state,hour in [('pilot-early',6),('pilot',17)]:
   now=int(datetime.datetime(2026,12,29,hour,44,tzinfo=datetime.timezone.utc).timestamp()*1000)
   page.clock.set_fixed_time(datetime.datetime.fromtimestamp(now/1000,datetime.timezone.utc))
   query='tab=lifts'
   page.goto(base+'preview/?resort=brighton&levels=green,blue&'+query,wait_until='networkidle')
   stats=page.locator('#stats').inner_text()
   print('Brighton',state,stats.replace('\\n',' '),page.locator('#overview').inner_text())
   assert not errors,errors
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && getComputedStyle(document.body).backgroundColor==='rgb(16, 20, 25)'")
   assert '-5°C' in stats,stats
   if state=='pilot':
    assert '9 closed' in page.locator('#overview').inner_text()
    assert 'Chair 2' in page.locator('#pick').inner_text()
    assert 'Live' in stats
   else:
    overview=page.locator('#overview').inner_text()
    assert '3 scheduled' in overview and '9 closed' in overview and 'presumed' not in overview,overview
    basis=page.locator('#basis').inner_text()
    print('Schedule-first',basis)
    assert 'Estimate' in stats and '–' not in stats and page.locator('#pick').is_hidden(),stats
    assert 'Lifts high' in basis and 'Terrain low' in basis and 'Chair 2' in basis,basis
    def toggle(level):
     page.locator('#filters button').filter(has_text=level).first.click()
     return page.locator('#stats strong').inner_text()
    assert 'Carpet 10' not in basis
    assert page.locator('#filters button').count()==5
    assert page.evaluate("new Set([...document.querySelectorAll('#filters button')].map(b=>b.offsetTop)).size===1 && [...document.querySelectorAll('#filters button')].every(b=>b.scrollWidth<=b.clientWidth)")
    toggle('Carpet')
    toggle('Blue')
    score=toggle('Green')
    assert score.isdigit() and 'Carpet 10' in page.locator('#basis').inner_text()
    assert 'levels=carpet&' in page.url,page.url
    page.reload(wait_until='networkidle')
    assert page.locator('#filters [aria-pressed=true]').all_inner_texts()==['Carpet']
    page.locator('#trips').click()
    page.locator('#new').click()
    page.locator('#label').fill('Carpet test')
    page.locator('#save').click()
    toggle('Green')
    toggle('Carpet')
    assert 'Carpet 10' not in page.locator('#basis').inner_text()
    page.locator('#trips').click()
    page.locator('.record button').filter(has_text='Carpet test').first.click()
    assert page.locator('#filters [aria-pressed=true]').all_inner_texts()==['Carpet']
    assert page.locator('#stats strong').inner_text()==score
    print('PASS 360px Carpet selector, URL reload and saved trip',score)
  page.goto(base+'preview/?resort=brighton&levels=green,blue&tab=weather&dates=2027-02-13,2027-02-20,2027-02-27',wait_until='networkidle')
  for i,index in enumerate(['81','71','69']):
   chip=page.locator('#days button').nth(i)
   chip.click()
   assert 'Cond '+index in chip.inner_text()
   assert page.locator('#stats strong').inner_text()==index
   assert 'Conditions outlook only' in page.locator('#overview').inner_text()
   assert 'Low confidence' in page.locator('#basis').inner_text()
   assert not page.locator('#conditions').inner_text()
   assert 'Reported base' not in page.locator('#list').inner_text()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.get_by_role('button',name='Lifts',exact=True).or_(page.get_by_role('tab',name='Lifts',exact=True)).first.click()
  assert 'No confirmed lift schedule' in page.locator('#list').inner_text()
  assert not errors,errors
  print('PASS 360px February 13/20/27 conditions and future lift presentation')
  b.close()
  sys.exit(0)
 state='fresh'
 def layout():
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && getComputedStyle(document.body).backgroundColor==='rgb(16, 20, 25)'"),(k,page.evaluate("[innerWidth,document.documentElement.scrollWidth,getComputedStyle(document.body).backgroundColor]"))
 for w in (320,360,412):
  page.set_viewport_size(dict(width=w,height=780))
  for k in ids:
   seen.clear()
   page.goto(base+'preview/?resort='+k+'&tab=lifts&levels=green,blue',wait_until='networkidle')
   assert not errors,errors
   assert (snowURL in seen)==(k=='brighton')
   assert any(('past_days=7' if k=='brighton' else 'past_days=4') in u for u in seen if u.startswith('https://api.open-meteo.com/')),(k,seen)
   if k!='brighton':
    assert 'confidence' not in page.locator('#basis').inner_text()
    assert 'Skiability' not in page.locator('#stats').inner_text()
   s=page.locator('#list details summary').first
   s.wait_for()
   layout()
   assert s.bounding_box()['height']>=48 and s.inner_text().strip()
   s.tap()
   assert page.locator('details[open]').count()
   layout()
   f=page.locator('#filters button').first
   a=f.get_attribute('aria-pressed')
   assert a=='true',(w,k,a)
   f.tap()
   assert a!=f.get_attribute('aria-pressed')
   assert page.locator('#pick').is_hidden(),(w,k,page.locator('#pick').text_content())
   layout()
   page.screenshot(path='/tmp/view.png')
   assert len(open('/tmp/view.png','rb').read())>5000
  print('PASS dark lift details filters layout',w,len(ids))
 page.locator('#resort').tap()
 page.locator('[data-key=stowe]').tap()
 page.wait_for_load_state('networkidle')
 assert 'resort=stowe' in page.url
 for state in ('stale','missing','fresh'):
  page.goto(base+'preview/?resort=stowe&tab=lifts',wait_until='networkidle')
  layout()
  print(state,page.locator('#notice').inner_text(),page.locator('#list').inner_text()[:90])
  if state!='fresh':assert page.locator('#pick').is_hidden()
 for state in ('early','fresh'):
  page.goto(base+'preview/?resort=stowe&levels=green&tab=lifts',wait_until='networkidle')
  pick=page.locator('#pick')
  print(state,pick.inner_text(),page.locator('#basis').inner_text())
  assert pick.inner_text().startswith('Scheduled' if state=='early' else 'Open now')
  assert 'Green' in page.locator('#basis').inner_text()
  pick.tap()
  assert page.locator('#list details[open]').count()==1
  assert ('Scheduled out' if state=='early' else 'Out') in page.locator('#list details[open]').inner_text()
  page.get_by_role('tab',name='Trails').tap()
  if state=='early':assert 'Before opening' in page.locator('#list').inner_text()
  layout()
 for w in (320,360,412):
  page.set_viewport_size(dict(width=w,height=780))
  for state,expected in [('fresh','80% terrain influence'),('closure','Confirmed mountain closure'),('stale','No reliable terrain estimate')]:
   page.goto(base+'preview/?resort=stowe&levels=green&tab=weather&dates=2026-12-28',wait_until='networkidle')
   basis=page.locator('#basis').inner_text()
   print('Outlook',w,state,basis)
   assert expected in basis,basis
   assert page.locator('#pick').is_hidden()
   if state=='fresh':
    assert 'Estimated' in page.locator('#stats').inner_text()
    assert 'Groomed' in page.locator('#conditions').inner_text()
   if state=='stale':assert not page.locator('#conditions').inner_text()
   layout()
 for w in (320,360,412):
  page.set_viewport_size(dict(width=w,height=780))
  for state in ('pilot','pilot-stale','no-snow'):
   page.goto(base+'preview/?resort=brighton&levels=green,blue&tab=lifts',wait_until='networkidle')
   basis=page.locator('#basis').inner_text()
   layout()
   if state=='pilot':
    assert '0 green' in basis and '2 blue' in basis and 'Low confidence' in basis,basis
    assert 'Chair 2' in page.locator('#pick').inner_text()
    assert 'Skiability' in page.locator('#stats').inner_text()
    page.get_by_role('tab',name='Weather').tap()
    assert '38 cm' in page.locator('#list').inner_text()
    assert '168 h' in page.locator('#list').inner_text()
    layout()
   elif state=='pilot-stale':
    assert 'Limited evidence' in basis and page.locator('#pick').is_hidden(),basis
   else:assert 'snow report unavailable' in basis,basis
   print('Brighton',w,state,basis)
 assert not errors,errors
 b.close()
