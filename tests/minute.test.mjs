import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clock,compare,departures,plan,wallTime} from '../web/one-more-minute/plan.mjs';
import {panel} from '../sign/sign.mjs';

const start=wallTime('2026-12-28','07:30');
const time=n=>start+60000*n;
const at=(a,b)=>({depart:time(a),arrival:time(b)});
const options={start,walk:5,transfer:6,origin:'s',from:'p',to:'q'};

test('two extra walking minutes protect the landing until 07:33',()=>{
  const {rows,safe,change}=compare({buses:[at(10,24),at(25,39)],boats:[at(30,42),at(45,57)]},options);
  assert.equal(rows.length,31);
  assert.equal(safe,3);
  assert.equal(change,6);
  assert.equal(clock(rows[5].pick.boat.arrival),'08:12');
  assert.equal(rows[5].slower.boat.arrival,time(57));
  assert.equal(rows[6].pick.boat.arrival,time(57));
  assert.equal(rows[21].pick,undefined);
});

test('later express wins, empty and tight transfers have no cushion',()=>{
  const boats=[at(30,42),at(45,57)];
  const {first,safe}=compare({buses:[at(5,25),at(6,24)],boats},options);
  assert.equal(first.bus.depart,time(6));
  assert.equal(safe,-1);
  const miss=compare({buses:[at(5,24.01)],boats:boats.slice(0,1)},options);
  assert.equal(miss.first,undefined);
  assert.equal(miss.change,-1);
});

test('overnight service, pickup and service restrictions, edition and input checks',()=>{
  const net={start:'2026-12-01',through:'2026-12-31',sha256:'edition',maxWalk:120,horizon:240,
    stops:{s:['Name',1,['p']]},sailings:[['p','q',25*3600,25*3600+720,'ferry','service','FerD']],
    bus:{0:['bus','5','service',[['bay','p',2,88800]]]},
    services:{service:{start:'2026-12-01',end:'2026-12-31',days:Array(7).fill(0),exceptions:{'2026-12-28':1}}}};
  const bucket={edition:'edition',stops:{s:[[0,87000,1,0],[0,86800,1,1],[0,87000,3,0]]}};
  const request={...options,start:wallTime('2026-12-29','00:00')};
  assert.equal(departures(net,bucket,request).buses.length,1);
  const {first}=plan(net,bucket,request);
  assert.equal(first.bus.day,'2026-12-28');
  assert.equal(clock(first.boat.arrival),'01:12');
  net.services.service.exceptions['2026-12-28']=2;
  assert.equal(plan(net,bucket,request).first,undefined);
  assert.throws(()=>plan(net,bucket,{...options,walk:1.1}),/whole minutes/);
  assert.throws(()=>plan(net,{...bucket,edition:'wrong'},options),/edition/);
});

test('Halifax spring gap, autumn repeated hour and invalid dates',()=>{
  assert.ok(Number.isNaN(wallTime('2026-03-08','02:30')));
  assert.ok(Number.isNaN(wallTime('2026-02-29','15:30')));
  assert.equal(wallTime('2026-11-01','01:30'),Date.parse('2026-11-01T04:30Z'));
});

test('monochrome sign renders even if no service is available',()=>{
  const file=panel({day:'2026-12-28',at:'23:59',start:false,from:'ALDERNEY',to:'HALIFAX',stop:'7603'});
  assert.equal(file.subarray(0,11).toString(),'P4\n400 300\n');
  assert.equal(file.length,15011);
  assert.ok(file.subarray(11).some(Boolean));
});
