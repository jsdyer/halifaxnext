#!/usr/bin/env node
// Local monochrome sign. Reading a checked build keeps the panel offline.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {clock, firstWeekday, halifaxDay, nextMinute, plan, wallTime} from '../web/one-more-minute/plan.mjs';

const digits = ['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
const letters = {
  A:'25755',B:'65656',C:'74447',D:'65556',E:'74647',F:'74644',G:'74557',H:'55755',I:'72227',
  J:'11156',K:'55655',L:'44447',M:'57755',N:'57775',O:'75557',P:'75744',Q:'75571',R:'75655',
  S:'74717',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',':':'02020',
  '-':'00700',' ':'00000','>':'42124'
};

export function panel({day,at,start,by,arrival,from,to,board,boat,route,stop}) {
  const width=400,height=300;
  const pixels=Buffer.alloc(width*height/8);
  function put(x,y){pixels[y*50+(x>>3)]|=1<<(7-(x&7))}
  function line(label,y,max) {
    const scale=Math.min(max,Math.floor(384/(label.length*4-1)));
    const left=Math.floor((width-(label.length*4-1)*scale)/2);
    [...label].forEach((char,i)=>{
      [...(digits[char]||letters[char]||'00000')].forEach((row,b)=>{
        for(let a=0;a<3;a++)if(Number(row)&(4>>a))
          for(let j=0;j<scale;j++)for(let k=0;k<scale;k++)
            put(left+(i*4+a)*scale+j,y+b*scale+k);
      });
    });
  }
  line(day+' '+at+'  SCHEDULE',8,4);
  line(from+' > '+to,37,5);
  line(start ? (by?'LEAVE BY':'NO CUSHION'):'NO CONNECTION',75,6);
  line(by||'--:--',116,13);
  line(start?'BUS '+route+' '+board:'CHECK NEXT TRIP',195,5);
  line(start?'SAIL '+boat+'  LAND '+arrival:'OR CHECK DATE',233,4);
  line('HALIFAX TIME  STOP '+stop,269,4);
  return Buffer.concat([Buffer.from('P4\n400 300\n'),pixels]);
}

export async function run(values) {
  const dir=resolve(values.dir||fileURLToPath(new URL('../dist',import.meta.url)));
  const read=async f=>JSON.parse(await readFile(resolve(dir,f),'utf8'));
  const net=await read('one-more-minute/network.json');
  const sample=net.examples[0], origin=values.stop||sample.origin;
  const from=values.from||sample.from,to=values.to||sample.to;
  const walk=Number(values.walk??sample.walk),transfer=Number(values.transfer??net.piers[from]?.transfer);
  if(!Number.isInteger(net.stops[origin]?.[1]))throw Error('Unknown stop in the local build.');
  const start=values.time ? wallTime(values.date||firstWeekday(net),values.time) : nextMinute();
  if(values.date&&!values.time)throw Error('Supply --time with --date.');
  const bucket=await read('data/stops-'+net.stops[origin][1]+'.json');
  const {first,safe,rows}=plan(net,bucket,{origin,from,to,start,walk,transfer});
  const stamp=t=>t?clock(t)+(halifaxDay(t)!==halifaxDay(start)?' NEXT':''):null;
  // Show a bus the traveller can still board at the displayed leave-by time.
  const leg=safe>=0 ? rows[safe].slower : first;
  const sign={
    day:halifaxDay(start),at:clock(start),start:!!first,stop:origin,
    by:safe!==-1?stamp(rows[safe].leave):null,
    from:net.piers[from].name.toUpperCase(),to:net.piers[to].name.toUpperCase(),
    board:stamp(leg?.bus.depart),route:leg?.bus.route,
    boat:stamp(leg?.boat.depart),arrival:stamp(leg?.boat.arrival),retrieved:net.retrieved
  };
  return values.json ? JSON.stringify(sign)+'\n' : panel(sign);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const opts=Object.fromEntries(['dir','stop','from','to','walk','transfer','date','time'].map(k=>[k,{type:'string'}]));
  try{
    const {values}=parseArgs({options:{...opts,json:{type:'boolean'}}});
    process.stdout.write(await run(values));
  }catch(err){
    console.error('No sign generated.',err.message);
    process.exitCode=1;
  }
}
