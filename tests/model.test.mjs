import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {afterWalk,localDate,activeService,serviceEpoch,matchingStops,feedState,scheduled,withLive,departures,activeAlerts,safeLink} from '../web/model.mjs';
const index=JSON.parse(readFileSync(new URL('../web/data/index.json',import.meta.url))),service={start:'2026-01-01',end:'2026-12-31',days:[0,1,1,1,1,1,0],exceptions:{'2026-11-25':2,'2026-11-28':1}};
test('calendar exceptions override weekdays and bounds',()=>{assert.equal(activeService(service,'2026-11-25'),false);assert.equal(activeService(service,'2026-11-28'),true);assert.equal(activeService(service,'2026-11-29'),false);assert.equal(activeService(service,'2027-01-04'),false)});
test('Atlantic service time uses seasonal UTC offset and >24 hour times',()=>{assert.equal(new Date(serviceEpoch('2026-11-25')).toISOString(),'2026-11-25T04:00:00.000Z');assert.equal(new Date(serviceEpoch('2026-07-25')).toISOString(),'2026-07-25T03:00:00.000Z');assert.equal(localDate(serviceEpoch('2026-11-25')+25*3600000),'2026-11-26')});
test('all actual passenger stops and routes are searchable, plus expanded captures',()=>{assert.ok(index.stops.length>2000);assert.ok(index.routes.length>=81);assert.equal(matchingStops(index,'8330')[0].id,'8330');const expanded={...index,stops:[...index.stops,{id:'new-X',code:'new-X',name:'New road',routes:['new-route']}]};assert.equal(matchingStops(expanded,'new road','new-route')[0].id,'new-X')});
const now=Date.parse('2026-11-25T17:00:00Z'),row={trip:'t',route:'1',date:'2026-11-25',sequence:3,scheduled:now+600000,time:now+600000,kind:'scheduled'};
function update(stop={id:'s',sequence:3,relationship:0,departure:{time:now/1000+900,delay:null},arrival:{time:null,delay:null}}){return {data:{timestamp:now/1000,entities:[{trip:{id:'t',date:'20261125',relationship:0},timestamp:now/1000,delay:null,stops:[stop]}]}}}
test('fresh prediction takes precedence while stale feed cannot masquerade as live',()=>{const live=update();assert.equal(withLive([row],'s',live,now)[0].time,now+900000);assert.equal(withLive([row],'s',live,now+181000)[0].kind,'scheduled');assert.equal(feedState({data:{timestamp:now/1000,entities:[]}},now),'empty');assert.equal(feedState(null,now),'unavailable')});
test('cancelled, skipped, no-data, wrong service date and negative delay stay distinct',()=>{let u=update();u.data.entities[0].trip.relationship=3;assert.equal(withLive([row],'s',u,now)[0].kind,'cancelled');u=update({id:'s',relationship:1});assert.equal(withLive([row],'s',u,now)[0].kind,'skipped');u=update({id:'s',relationship:2});assert.equal(withLive([row],'s',u,now)[0].kind,'scheduled');u=update();u.data.entities[0].trip.date='20261124';assert.equal(withLive([row],'s',u,now)[0].kind,'scheduled');u=update({id:'',sequence:3,relationship:0,departure:{time:null,delay:-120}});assert.equal(withLive([row],'s',u,now)[0].time,row.scheduled-120000)});
test('pickup restrictions and previous service-day trips after midnight',()=>{const i={start:'2026-11-24',through:'2026-11-29',trips:[['t','1','s','Destination']],services:{s:{start:'2026-11-24',end:'2026-11-29',days:[1,1,1,1,1,1,1],exceptions:{}}}};assert.equal(scheduled(i,[[0,90000,3,1]],'2026-11-25').length,0);const r=departures(i,[[0,90000,3,0]],'s','2026-11-25','',null,Date.parse('2026-11-25T04:30:00Z'));assert.equal(r[0].date,'2026-11-24');assert.equal(r[0].time,Date.parse('2026-11-25T05:00:00Z'))});
test('alerts respect active periods and selected stop, unsafe source links refused',()=>{const r={data:{entities:[{id:'a',periods:[{start:now/1000-1,end:now/1000+20}],targets:[{route:'1',stop:'s'}]},{id:'b',periods:[{start:0,end:1}],targets:[]}]}};assert.equal(activeAlerts(r,'s',['1'],now).length,1);assert.equal(activeAlerts(r,'other',['1'],now).length,0);assert.equal(safeLink('javascript:alert(1)'),null)});

test('DELETED trips are removed from the passenger board',()=>{const i={start:'2026-11-25',through:'2026-11-25',trips:[['t','1','s','Destination']],services:{s:{start:'2026-11-25',end:'2026-11-25',days:[1,1,1,1,1,1,1],exceptions:{}}}};const u=update();u.data.entities[0].trip.relationship=7;assert.equal(departures(i,[[0,14*3600,3,0]],'s','2026-11-25','',u,now).length,0)});
test('fresh full feed retains an earlier cancellation or deletion announcement',()=>{const u=update();u.data.entities[0].timestamp=now/1000-600;u.data.entities[0].trip.relationship=3;assert.equal(withLive([row],'s',u,now)[0].kind,'cancelled');u.data.entities[0].trip.relationship=7;assert.equal(withLive([row],'s',u,now)[0].kind,'deleted')});
test('undated absolute prediction is assigned to only the nearest service instance',()=>{const u=update();u.data.entities[0].trip.date='';const rows=[{...row,date:'2026-11-24',scheduled:row.scheduled-86400000},{...row},{...row,date:'2026-11-26',scheduled:row.scheduled+86400000}];const applied=withLive(rows,'s',u,now);assert.equal(applied.filter(r=>r.kind==='live').length,1);assert.equal(applied[1].kind,'live')});
test('an early live departure already in the past is not retained until timetable time',()=>{const i={start:'2026-11-25',through:'2026-11-25',trips:[['t','1','s','Destination']],services:{s:{start:'2026-11-25',end:'2026-11-25',days:[1,1,1,1,1,1,1],exceptions:{}}}};const u=update();u.data.entities[0].stops[0].departure.time=now/1000-120;assert.equal(departures(i,[[0,13*3600+120,3,0]],'s','2026-11-25','',u,now).length,0)});

test('a ferry trip ending at a terminal cannot board there even when its source pickup flag is zero', () => {
  const sample = {trips:[['inbound','FerW','work','FERRY TO WOODSIDE'],['outbound','FerW','work','FERRY TO HALIFAX']],
    services:{work:service}, ferry_final_sequences:{inbound:5,outbound:9}};
  const rows = [[0,36000,5,0],[1,36300,3,0]];
  assert.deepEqual(scheduled(sample,rows,'2026-11-26').map(r => r.trip), ['outbound']);
});

test('walking cutoff includes equal times, skips unusable trips and groups last trips by route and service day',()=>{
  const sample=(time,kind='scheduled',date='2026-11-25')=>({...row,kind,date,time:now+time});
  const prev=sample(60100,'live','2026-11-24');
  const onTime=sample(420000), later=sample(500000,'live');
  const list=[sample(-100),prev,sample(419999),onTime,sample(430000,'cancelled'),sample(450000,'skipped'),sample(460000,'deleted'),later,sample(600000)];
  const walk=afterWalk(list,7,now);
  assert.equal(walk.ready,now+420000);
  assert.deepEqual(walk.options,[onTime,later]);
  assert.deepEqual(walk.conflicts,[prev]);
  assert.deepEqual(afterWalk([],0,now).options,[]);
  assert.throws(()=>afterWalk(list,1.5,now));
  assert.throws(()=>afterWalk(list,-2,now));
});
test('a fresh delay may make a departure eligible and aging out restores the scheduled conflict',()=>{
  const updated=update();
  const usable=afterWalk(withLive([row],'s',updated,now),12,now);
  assert.equal(usable.options[0].kind,'live');
  const later=now+181000;
  const stale=afterWalk(withLive([row],'s',updated,later),12,later);
  assert.deepEqual(stale.options,[]);
  assert.equal(stale.conflicts[0].kind,'scheduled');
});

test('terminal arrivals do not board, while earlier loop calls and a new trip at the bay do', () => {
  const sample = {
    trips:[['loop','1','work','Bridge'],['onward','1','work','Mumford'],['ferry','FerW','work','Woodside']],
    services:{work:service}, final_sequences:[10,8,2]
  };
  const rows = [[0,22020,10,0],[0,21780,3,0],[1,22100,1,0],[1,22150,2,1],[2,22200,2,0]];
  const result = scheduled(sample,rows,'2026-11-26');
  assert.deepEqual(result.map(r => [r.trip, r.sequence]), [['loop',3],['onward',1]]);
});

test('Receipt handoff requires the same edition, pickup and service day',async()=>{
  const {timetableLink}=await import('../web/model.mjs');
  const epoch=Date.parse('2026-12-16T23:41:37-04:00');
  const stop={id:'6107',code:'6789'};
  const trip={scheduled:epoch,date:'2026-12-16',route:'9B',time:epoch+30000};
  const coverage={sha256:'edition',stops:{'halifax:6107':{code:'6789',days:{[trip.date]:{'9B':[epoch/1000,'A & B']}}}}};
  const link=timetableLink(coverage,'edition',stop,trip);
  assert.equal(link,'https://coolcode.ca/transitreceipt/?agency=halifax&line=9B&stop=halifax%3A6107&to=A+%26+B&date=2026-12-16&after=23%3A41#bus-guide');
  for(const bad of [{scheduled:epoch+1000},{route:'9A'},{date:'2026-12-15'}])
    assert.equal(timetableLink(coverage,'edition',stop,{...trip,...bad}),null);
  assert.equal(timetableLink(coverage,'old',stop,trip),null);
  assert.equal(timetableLink(coverage,'edition',{...stop,code:'6107'},trip),null);
  assert.equal(timetableLink(null,'edition',stop,trip),null);
});
