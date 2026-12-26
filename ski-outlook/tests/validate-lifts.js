// Offline audit. No UI imports, HTTP requests or persisted operational state.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const root = path.join(__dirname, '../data');
const schema = read(path.join(root, 'lift-schema.json'));
const levels = schema.properties.routes.items.properties.level.enum;
const resorts = {stowe:'stowe', brighton:'mt-brighton', tremblant:'tremblant', boyne:'boyne-mountain'};
const key = s => s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
function unique(items, label) {
  assert.equal(new Set(items).size, items.length, 'Duplicate ' + label);
}

// Explicit aliases only. Reject conflicting IDs and labels, even with a known ID.
function reconcile(lifts, rows) {
  const names = new Map(), ids = new Map();
  for (const l of lifts) {
    for (const label of [l.name, ...l.aliases]) {
      assert(!names.has(key(label)), 'Ambiguous name ' + label);
      names.set(key(label), l.id);
    }
    if (l.sourceId != null) {
      assert(!ids.has(l.sourceId), 'Duplicate provider ID');
      ids.set(l.sourceId, l.id);
    }
  }
  const found = new Set(), unknown = [], conflicts = [];
  for (const {name,id} of rows) {
    const match = names.get(key(name));
    if (!match) { unknown.push(name); continue; }
    if ((id != null && ids.size && ids.get(id) !== match) || found.has(match)) {
      conflicts.push(name);
      continue;
    }
    found.add(match);
  }
  return {unknown,conflicts,missing:lifts.filter(l=>!found.has(l.id)).map(l=>l.id)};
}

function audit(d) {
  const {lifts,trails,joins,routes,provider} = d;
  const byId = new Map(lifts.map(l=>[l.id,l]));
  assert.equal(lifts.length, provider.reportedTotal, 'Inventory size');
  assert.equal(byId.size,lifts.length,'Duplicate lift');
  const result = reconcile(lifts,provider.observed.map(name=>({name})));
  assert.deepEqual(result.unknown,[]);
  assert.deepEqual(result.conflicts,[]);
  assert.deepEqual(result.missing,lifts.filter(l=>l.match==='map').map(l=>l.id),'Provider mismatch');
  unique(Object.values(trails).map(t=>key(t.name)), 'trail name');
  const used = new Set();
  for (const t of Object.values(trails)) {
    assert(Object.hasOwn(d.sources,t.source),'Unknown trail source');
    assert(t.level===null || levels.includes(t.level),'Unknown difficulty');
  }
  for (const l of lifts) {
    assert.deepEqual(Object.keys(l).sort(),[...schema.$defs.lift.required].sort());
    assert.equal(l.match==='crosswalk',l.sourceId!==null,'Unreconciled provider ID');
    if (l.sourceId!==null) assert(Number.isSafeInteger(l.sourceId) && l.sourceId>0);
    assert(schema.$defs.lift.properties.type.enum.includes(l.type),'Unknown lift type');
    if (l.spec) assert(new URL(l.spec).pathname.includes('/ski-resort/'+resorts[d.resort]+'/ski-lifts/'),'Wrong resort');
    if (l.rideSec!==null) assert(l.spec && Number.isInteger(l.rideSec) && l.rideSec>0,'Unsupported duration');
    if (l.verticalM!==null && l.lengthM!==null) assert(l.verticalM<=l.lengthM);
    for (const dir of ['incoming','outgoing']) {
      if (l.role==='transport') assert.equal(l[dir].length,0,'Transport ski edge');
      unique(l[dir].map(e=>e.trail),l.id+' '+dir);
      for (const e of l[dir]) {
        assert(Object.hasOwn(trails,e.trail),'Dangling edge');
        assert(['verified','inferred'].includes(e.confidence));
        used.add(e.trail);
      }
    }
  }
  const pair = (a,b)=>a+'>'+b;
  const links = new Map(joins.map(j=>[pair(j.start,j.end),j.confidence]));
  assert.equal(links.size,joins.length,'Duplicate junction');
  for (const j of joins) assert(j.start!==j.end && Object.hasOwn(trails,j.start) && Object.hasOwn(trails,j.end),'Invalid junction');
  const seen = new Set();
  unique(routes.map(r=>[r.start,...r.path,r.end].join('>')),'route');
  for (const r of routes) {
    const seq = r.path;
    assert(seq.length,'Empty route');
    unique(seq,'segment');
    assert(byId.has(r.start) && byId.has(r.end),'Missing endpoint');
    const evidence = [byId.get(r.start).outgoing.find(e=>e.trail===seq[0])?.confidence,
      byId.get(r.end).incoming.find(e=>e.trail===seq.at(-1))?.confidence];
    let hardest = -1;
    for (const [i,id] of seq.entries()) {
      const grade = levels.indexOf(trails[id]?.level);
      assert(grade>=0,'Missing segment or difficulty');
      used.add(id);
      hardest = Math.max(hardest,grade);
      if (i) {
        const join = pair(seq[i-1],id);
        evidence.push(links.get(join));
        seen.add(join);
      }
    }
    assert(evidence.every(x=>x==='verified'||x==='inferred'),'Disconnected path');
    if (r.confidence==='verified') assert(evidence.every(x=>x==='verified'),'Unverified path');
    assert.equal(r.level,levels[hardest],'Route difficulty');
  }
  assert.equal(seen.size,links.size,'Unused junction');
  assert.equal(used.size,Object.keys(trails).length,'Orphan trail');
  const ski = lifts.filter(l=>l.role==='ski');
  const verified = routes.filter(r=>r.confidence==='verified');
  const loops = verified.filter(r=>r.start===r.end);
  const missing = dir => ski.filter(l=>!l[dir].some(e=>e.confidence==='verified')).map(l=>l.id);
  return {resort:d.resort,lifts:lifts.length,labels:provider.observed.length,ids:lifts.filter(l=>l.sourceId!=null).length,
    times:lifts.filter(l=>l.rideSec!==null).length,trails:used.size,ski:ski.length,
    in:ski.length-missing('incoming').length,out:ski.length-missing('outgoing').length,
    both:ski.length-new Set([...missing('incoming'),...missing('outgoing')]).size,
    loopLifts:new Set(loops.map(r=>r.start)).size,loops:loops.length,transfers:verified.length-loops.length,
    inferred:routes.length-verified.length};
}
const data = Object.keys(resorts).map(id=>{
  const d = read(path.join(root,'lifts',id+'.json'));
  assert.equal(d.resort,id);
  return d;
});
console.table(data.map(audit));
function reject(i,mutate,pattern) {
  const d=structuredClone(data[i]);
  mutate(d);
  assert.throws(()=>audit(d),pattern);
}
reject(0,d=>d.lifts[1].sourceId=d.lifts[0].sourceId,/Duplicate provider/);
reject(0,d=>d.lifts[1].outgoing.push(d.lifts[1].outgoing[0]),/Duplicate/);
reject(0,d=>d.lifts[1].outgoing[0].trail='missing',/Dangling/);
reject(2,d=>d.joins.shift(),/Disconnected/);
reject(2,d=>d.trails['nansen-haut'].level='Black',/difficulty/);
reject(0,d=>d.routes.at(-1).confidence='verified',/Unverified/);
reject(1,d=>d.lifts[1].spec='https://www.skiresort.info/ski-resort/mt-baker/ski-lifts/l90279/',/Wrong resort/);
assert.deepEqual(reconcile(data[0].lifts,[{id:3977,name:'Sunrise Lift'}]).conflicts,['Sunrise Lift']);
assert.deepEqual(reconcile(data[1].lifts,[{name:'Carpet 6'}]).unknown,['Carpet 6']);
if (process.argv.length>2) {
  const [resort,file]=process.argv.slice(2);
  const d=data.find(x=>x.resort===resort);
  assert(d && file,'Expected resort and local JSON array of {name,id?}');
  const report=reconcile(d.lifts,read(file));
  console.log(report);
  if (Object.values(report).some(list=>list.length)) process.exitCode=1;
}
