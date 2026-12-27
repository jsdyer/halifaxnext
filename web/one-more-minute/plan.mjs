import {activeService, addDay, localDate, serviceEpoch, ZONE} from '../model.mjs';

const minute = 60000;
const wall = new Intl.DateTimeFormat('en-GB', {timeZone:ZONE,hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
export const clock = epoch => wall.format(epoch).replace(/:00$/,'');
export const hhmm = epoch => wall.format(epoch).slice(0,5);
export const halifaxDay = localDate;
export const nextMinute = (now=Date.now()) => Math.ceil(now/minute)*minute;

export function wallTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const [h,m] = time.split(':').map(Number);
  const base=serviceEpoch(date)+(h*60+m)*minute;
  // A repeated local time means the earlier occurrence. Never invent a spring-gap minute.
  return [base-60*minute,base,base+60*minute].find(t => localDate(t)===date && hhmm(t)===time) ?? NaN;
}

export function departures(net, bucket, options) {
  const {origin, from, to, start, walk, transfer} = options;
  if (!Number.isFinite(start)) throw Error('Enter an existing Halifax date and time.');
  const date=localDate(start);
  if (date<net.start || date>net.through) throw Error('This date is outside the saved timetable. Choose another day.');
  if (!net.stops[origin]?.[2]?.includes(from) || !net.sailings.some(s=>s[0]===from && s[1]===to))
    throw Error('Choose a listed stop and crossing.');
  if (![walk,transfer].every(n=>Number.isInteger(n) && n>=0 && n<=net.maxWalk))
    throw Error('Use whole minutes from 0 to '+net.maxWalk+'.');
  if (bucket?.edition!==net.sha256 || !Array.isArray(bucket?.stops?.[origin]))
    throw Error('The stop times and timetable differ. Reload for a consistent edition.');
  const end=start+net.horizon*minute;
  const buses=[], boats=[];
  // GTFS supports service times up to 47:59:59. Include earlier dates even
  // when a DST change makes two consecutive dates less than 48 hours long.
  for(let day=addDay(date,-2);day<=localDate(end);day=addDay(day,1)){
    if(day<net.start || day>net.through) continue;
    const zero=serviceEpoch(day);
    const runs=new Set(Object.keys(net.services).filter(k=>activeService(net.services[k],day)));
    for(const [index,sec,seq,pickup] of bucket.stops[origin]){
      const row=net.bus[index], depart=zero+sec*1000;
      if(pickup || !row || !runs.has(row[2]) || depart<start || depart>end) continue;
      for(const [bay,pier,last,arrival] of row[3]){
        if(seq<last && pier===from && origin!==bay && sec<=arrival)
          buses.push({id:row[0], route:row[1], depart, arrival:zero+arrival*1000, bay, day});
      }
    }
    for(const [pier,landing,seconds,arrival,id,service,route] of net.sailings){
      const depart=zero+seconds*1000;
      if(pier===from && landing===to && runs.has(service) && depart>=start && depart<=end)
        boats.push({id,route,depart,arrival:zero+arrival*1000,day});
    }
  }
  buses.sort((a,b)=>a.depart-b.depart || a.arrival-b.arrival);
  boats.sort((a,b)=>a.arrival-b.arrival || a.depart-b.depart);
  return {buses, boats, end};
}

// Keep the earliest arrival across *all* usable buses, including a later
// express. On ties favour the larger transfer margin then the earlier bus.
export function compare({buses,boats,end}, {start,walk,transfer}) {
  const legs=buses.map(bus=>({bus,boat:boats.find(b=>b.depart>=bus.arrival+transfer*minute)}))
    .filter(r=>r.boat).sort((a,b)=>a.boat.arrival-b.boat.arrival || a.bus.arrival-b.bus.arrival || a.bus.depart-b.bus.depart);
  const rows=Array.from({length:31},(_,i)=>{
    const leave=start+i*minute, ready=leave+walk*minute;
    const pick=legs.find(r=>r.bus.depart>=ready);
    const slower=legs.find(r=>r.bus.depart>=ready+2*minute);
    return {leave,ready,pick,slower};
  });
  const first=rows[0].pick;
  const safe=first ? rows.findLastIndex(r=>r.slower?.boat.arrival===first.boat.arrival) : -1;
  const change=first ? rows.findIndex(r=>r.pick?.boat.arrival!==first.boat.arrival) : -1;
  return {rows,first,safe,change,end};
}

export function plan(net, bucket, options) {
  const trips=departures(net,bucket,options);
  return compare(trips,options);
}

export function firstWeekday(net, now=Date.now()){
  const today=localDate(now);
  let anchor = today>=net.start && today<=net.through ? today : net.start;
  for(let n=0;n<7;n++){
    const date = addDay(anchor,n);
    if(date>net.through) break;
    const day = new Date(date+'T12:00Z').getUTCDay();
    if(day>0 && day<6) return date;
  }
  return anchor;
}
