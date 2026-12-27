import {clock,firstWeekday,halifaxDay,hhmm,nextMinute,wallTime,plan} from './plan.mjs';

const $=id=>document.getElementById(id);
const text=(id,value)=>{$(id).textContent=value};
const element=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el};
const minute=60000;
const value=id=>$(id).value;
const pair=s=>s.from+'-'+s.to;
const point=s=>s.replace(/\s*\(\d+\)$/,'');
const query=fields=>new URLSearchParams(fields).toString();
const trips=new Map();
let net, options, comparison, ticket=0, kitchen=false, timer;
async function read(path){
  const response=await fetch(path,{credentials:'omit',cache:'no-cache'});
  if(!response.ok)throw Error('The timetable did not load. Check your connection and reload.');
  return response.json();
}
function note(message){
  text('notice',message);$('notice').hidden=!message;
}
function pairs(origin){
  if(!Object.hasOwn(net.stops,origin))return [];
  const choices=net.stops[origin]?.[2]||[];
  return [...new Set(net.sailings.filter(([id])=>choices.includes(id)).map(([from,to])=>from+'-'+to))];
}
function currentStop(){
  const raw=value('origin').trim();
  if(Object.hasOwn(net.stops,raw))return raw;
  return Object.keys(net.stops).find(id=>net.stops[id][0]===raw);
}
function crossing(wanted){
  const available=pairs(currentStop());
  const old=value('pair');
  $('pair').replaceChildren(...available.map(id=>{
    const [a,b]=id.split('-');
    return new Option(net.piers[a].name+' → '+net.piers[b].name,id);
  }));
  if(available.includes(wanted))$('pair').value=wanted;
  if(value('pair')&&old!==value('pair'))$('transfer').value=net.piers[value('pair').split('-')[0]].transfer;
}
function setPlan(item){
  $('origin').value=net.stops[item.origin][0];crossing(pair(item));
  $('day').value=item.date||firstWeekday(net);
  $('time').value=item.time;
  $('walk').value=item.walk;
  $('transfer').value=item.transfer??net.piers[item.from].transfer;
  refresh(false,item.index||0);
}
function stamp(epoch){
  if(!Number.isFinite(epoch))return '—';
  const date=halifaxDay(epoch);
  return clock(epoch)+(date!==halifaxDay(options.start)?' +1':'');
}
function minutes(ms){return Number((ms/minute).toFixed(2))+' min'}
function display(index){
  $('minute').value=index;
  const {rows}=comparison, row=rows[index], leg=row.pick;
  $('previous').disabled=index===0;
  $('next').disabled=index===rows.length-1;
  for(const [i,b] of [...$('steps').children].entries()){
    b.classList.toggle('selected',i===index);
    b.setAttribute('aria-pressed',String(i===index));
  }
  const line='Leave '+stamp(row.leave);
  text('selected',line);$('minute').setAttribute('aria-valuetext',line);
  text('leave',stamp(row.leave));text('line',leg?.bus.route||'');
  text('bus',stamp(leg?.bus.depart));text('bay',stamp(leg?.bus.arrival));
  text('boat',stamp(leg?.boat.depart));text('arrival',stamp(leg?.boat.arrival));
  const {origin,from,to,walk,transfer,start}=options;
  const boarding=(id,trip)=>'../?'+query({stop:id,date:trip?.day||halifaxDay(row.ready),...(trip?{route:trip.route}:{})})+'#board';
  $('busLink').href=boarding(origin,leg?.bus);
  $('boatLink').href=boarding(from,leg?.boat);
  $('window').hidden=from!=='1074'&&to!=='1074';
  $('meet').href='https://coolcode.ca/meetbytime/#'+query({a:origin,b:from,extra:to,place:'stop-'+to,date:halifaxDay(row.ready),time:hhmm(row.ready)});
  text('hint','Meet by Time starts at '+stamp(row.ready)+' with a second person at '+net.piers[from].name+
    '. It compares other routes and meeting places using its own timetable.');
  $('share').href='#'+query({origin,from,to,walk,transfer,date:halifaxDay(start),time:hhmm(start),index});
  if(leg){
    const {bus,boat}=leg;
    const extra=row.slower?.boat;
    const diff=extra?extra.arrival-boat.arrival:0;
    text('stress','Two extra minutes to the bus → '+(!extra?'no connection in this window.':diff?
      'land at '+stamp(extra.arrival)+' ('+minutes(diff)+' later).':'same arrival at '+stamp(boat.arrival)+'.'));
    text('leg','Reach stop '+origin+' at '+stamp(row.ready)+'. Bus '+bus.route+' (trip '+bus.id+') stops at '+net.stops[bus.bay][0]+
      '. Allow '+transfer+' min to board at '+from+'. That leaves '+minutes(boat.depart-bus.arrival-transfer*minute)+
      ' to spare. Ferry trip '+boat.id+' lands at stop '+to+'.');
  }else{
    text('stress','No connection in this window. Try an earlier time or another day.');
    text('leg','Check service at both stops. Some crossings have limited operating hours.');
  }
}
function plot(){
  const {rows,first,change,safe,end}=comparison;
  const {origin,from,to,start}=options;
  const arrive=i=>rows[i]?.pick?.boat.arrival;
  const last=Math.max(...rows.map((_,i)=>arrive(i)||0));
  text('route',point(net.stops[origin][0])+' → '+net.piers[from].name+' → '+net.piers[to].name);
  text('stamp',halifaxDay(start)+' · Halifax time · Scheduled only · Check through '+stamp(end)+
       (halifaxDay(end)>net.through?' · Limited by timetable end':''));
  text('comfortable',safe>=0?stamp(rows[safe].leave):'—');
  text('deadline',safe===30?'STILL GOOD AT':safe>=0?'LEAVE BY':'NO CUSHION');
  text('buffer',!first?'No match over the next 31 choices.':safe<0?'Two extra minutes already risk the '+stamp(arrive(0))+' landing.':
       'Land at '+stamp(arrive(0))+' even if the walk to the bus takes two minutes longer.');
  text('insight',change>=0?stamp(rows[change-1].leave)+' → '+stamp(rows[change].leave)+
    (arrive(change)?' costs '+minutes(arrive(change)-arrive(0)):' loses the last match'):
    first?'All 31 leave times land at '+stamp(arrive(0)):'No sailing reached');
  text('range',first?'Landing times · '+[...new Set(rows.map(r=>stamp(r.pick?.boat.arrival)))].join(' / '):'No scheduled connection in this window');
  text('begin',stamp(rows[0].leave));text('finish',stamp(rows.at(-1).leave));
  $('jump').disabled=change<0;
  $('steps').replaceChildren(...rows.map((row,i)=>{
    const b=element('button',''),bar=element('span','');
    const arrival=arrive(i);
    b.title='Leave '+stamp(row.leave)+(arrival?' · land '+stamp(arrival):' · no connection');
    b.setAttribute('aria-label',b.title);
    b.tabIndex=-1;
    bar.style.height=arrival?24+72*(arrival-arrive(0))/Math.max(1,last-arrive(0))+'%':'8%';
    bar.className=!arrival?'blank':arrival===arrive(0)?'early':'later';
    b.append(bar);b.onclick=()=>display(i);
    return b;
  }));
  $('choices').replaceChildren(...rows.map(row=>{
    const tr=document.createElement('tr');
    [row.leave,row.pick?.bus.depart,row.pick?.boat.depart,row.pick?.boat.arrival,row.slower?.boat.arrival]
      .forEach(t=>tr.append(element('td',stamp(t))));
    return tr;
  }));
}
function changed(){
  ticket++;
  $('result').hidden=true;
  note('Choose Compare times to update this trip.');
}
async function refresh(now=false,index=0){
  const run=++ticket;
  clearTimeout(timer);note('');
  try{
    const origin=currentStop();
    if(!origin||!pairs(origin).length)throw Error('Select a listed stop with a connecting bus.');
    if(!pairs(origin).includes(value('pair')))crossing();
    const [from,to]=value('pair').split('-');
    const start=now?nextMinute():wallTime(value('day'),value('time'));
    const request={start,origin,from,to,walk:$('walk').valueAsNumber,transfer:$('transfer').valueAsNumber};
    if(now){$('day').value=halifaxDay(start);$('time').value=hhmm(start)}
    const key=net.stops[origin][1];
    if(!trips.has(key)){
      note('Checking this stop…');
      trips.set(key,await read('../data/stops-'+key+'.json?v='+net.sha256));
    }
    if(run!==ticket)return;
    comparison=plan(net,trips.get(key),request);
    options=request;
    plot();display(index);
    note('');$('result').hidden=false;
    if(kitchen)timer=setTimeout(()=>refresh(true),Math.max(1500,nextMinute()-Date.now()+150));
  }catch(error){
    if(run!==ticket)return;
    if(kitchen)screenMode(false);
    $('result').hidden=true;
    note(error.message||'Could not open this trip. Please try again.');
  }
}
function screenMode(active){
  kitchen=active;
  document.documentElement.classList.toggle('screen',active);
  $('screenInfo').hidden=!active;
  $('display').setAttribute('aria-pressed',String(active));
  text('display',active?'Exit display':'Kitchen display');
  clearTimeout(timer);
  if(active){
    window.scrollTo(0,0);
    document.documentElement.requestFullscreen?.().catch(()=>{});
    refresh(true);
  }else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
function csv(){
  const format=t=>t===undefined?'':halifaxDay(t)+' '+clock(t);
  const rows=comparison.rows.map(r=>[options.origin,options.from,options.to,options.walk,options.transfer,
    ...[r.leave,r.ready,r.pick?.bus.depart,r.pick?.bus.arrival,r.pick?.boat.depart,r.pick?.boat.arrival,r.slower?.boat.arrival].map(format)]);
  rows.unshift(['Bus stop','Pier','Landing','Walk min','Transfer min','Leave Halifax local','At bus stop','Board bus','Bus bay','Sail','Land','Land if walk +2 min']);
  const url=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='one-more-minute-'+halifaxDay(options.start)+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function start(){
  net=await read('./network.json');
  if(net.schema!==1)throw Error('Unknown schedule format.');
  const stops=Object.entries(net.stops).filter(([id])=>pairs(id).length).sort((a,b)=>a[1][0].localeCompare(b[1][0]));
  for(const [,s] of stops)$('origins').append(new Option(s[0],s[0]));
  $('walk').max=$('transfer').max=net.maxWalk;
  $('day').min=net.start;$('day').max=net.through;
  text('stops',stops.length+' connecting stops · Include boarding time in both walks.');
  text('edition','GTFS edition '+net.edition+' · '+net.start+' to '+net.through+' · Checked '+net.retrieved.replace('T',' ').replace('Z',' UTC')+'.');
  text('horizon',net.horizon+'-minute');
  const examples=net.examples.filter(x=>pairs(x.origin).includes(pair(x)));
  if(!examples.length){
    const [id]=stops[0], [from,to]=pairs(id)[0].split('-');
    examples.push({origin:id,from,to,time:'07:30',walk:5});
  }
  for(const item of examples){
    const btn=element('button',point(net.stops[item.origin][0]));
    btn.type='button';btn.onclick=()=>setPlan(item);
    $('examples').append(btn);
  }
  const small=matchMedia('(max-width:740px)');
  $('edit').open=!small.matches;
  small.addEventListener('change',()=>{$('edit').open=!small.matches});
  $('state').hidden=true;$('app').hidden=false;
  $('settings').onsubmit=e=>{e.preventDefault();refresh()};
  $('origin').onfocus=()=>{if(currentStop())$('origin').select()};
  $('origin').oninput=()=>{crossing(value('pair'));changed()};
  $('pair').onchange=()=>{$('transfer').value=net.piers[value('pair').split('-')[0]].transfer;changed()};
  $('walk').oninput=$('transfer').oninput=$('day').onchange=$('time').onchange=changed;
  $('now').onclick=()=>refresh(true);
  $('minute').oninput=()=>display($('minute').valueAsNumber);
  $('previous').onclick=()=>display($('minute').valueAsNumber-1);
  $('next').onclick=()=>display($('minute').valueAsNumber+1);
  $('jump').onclick=()=>display(comparison.change);
  $('download').onclick=csv;$('display').onclick=()=>screenMode(!kitchen);
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)screenMode(false)});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&kitchen)refresh(true)});
  window.addEventListener('keydown',e=>{if(kitchen&&e.key==='Escape')screenMode(false)});
  function open(){
    const s=Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    if(!s.origin)return setPlan(examples[0]);
    if(!pairs(s.origin).length){
      $('result').hidden=true;$('edit').open=true;
      note('Stop '+s.origin.slice(0,24)+' has no direct connection to a listed ferry bay. Pick an example above.');return;
    }
    const [from,to]=(pairs(s.origin).includes(pair(s))?pair(s):pairs(s.origin)[0]).split('-');
    const validIndex=Number.isInteger(+s.index)&&+s.index>=0&&+s.index<=30;
    setPlan({origin:s.origin,from,to,date:s.date,time:s.time||'07:30',walk:s.walk??5,transfer:s.transfer,index:validIndex?+s.index:0});
  }
  window.addEventListener('hashchange',open);
  open();
}
start().catch(err=>{text('state',err.message||'Timetable unavailable. Reload to try again.');$('state').hidden=false});
