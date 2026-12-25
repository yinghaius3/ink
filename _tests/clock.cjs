const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const file=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
const js=file.split('<script type="text/javascript">')[1].split('</script>')[0].replace('schedule();setSize();','window.tick=tick;schedule();setSize();');
const epoch=Date.parse('2026-12-24T04:00:00Z');
const step=10800000, minute=60000, store={};
function freshBrowser(t,mode='ok',mem={},open='ok'){
 const nodes={},timers=[],api={t,mode,open,domestic:0,foreign:0,waiting:[]};
 for(const [,key] of file.matchAll(/\bid="([^"]+)"/g))nodes[key]={firstChild:null,style:{},appendChild(n){this.firstChild=n},offsetWidth:550,offsetHeight:213};
 class TestDate extends Date{constructor(...args){super(...args.length?args:[api.t])}}
 function req(){
  this.open=(m,url)=>{this.china=url.startsWith('https://uapis.cn/api/');assert(m==='GET');const u=new URL(url);
   if(this.china){api.domestic++;assert.equal(u.searchParams.get('city'),'上海');assert.equal(u.searchParams.get('forecast'),'true');assert.equal([...u.searchParams.keys()].length,2);}
   else {api.foreign++;assert.equal(u.hostname,'api.open-meteo.com');}};
  this.abort=()=>{api.abort=true};
  this.send=()=>{
   const d=api.t+28800000,stamp=new Date(d).toISOString(),days=Array.from({length:7},(_,i)=>new Date(d+i*86400000).toISOString().slice(0,10));
   const sender=this.china?api.mode:api.open;
   let data={current:{time:stamp.slice(0,16),temperature_2m:api.temp??8.8,weather_code:51},daily:{time:days,temperature_2m_min:[6,2,-4,-5,-1],temperature_2m_max:[9,9,2,4,9],weather_code:[51,51,3,0,2]}};
   if(this.china){data={city:'上海',report_time:stamp.slice(0,19).replace('T',' '),temperature:2.2,weather:'暴雨',forecast:days.map((date,i)=>({date,temp_min:[4,'0',-1,0,3,5,7][i],temp_max:[9,9,2,4,10,12,15][i],weather_day:['小雨','多云','多云','晴','晴','晴','阴'][i]}))};
    if(sender==='missing')data.forecast.pop(),data.forecast.pop(),data.forecast.pop();
    if(sender==='badtemp')data.forecast[2].temp_min=null;
    if(sender==='badrange')data.forecast[2].temp_min=20;
    if(sender==='badsky')data.forecast[2].weather_day='unknown';
    if(sender==='city')data.city='重庆';
    if(sender==='stale')data.report_time='2026-12-21 12:32:00';
    if(sender==='date')data.forecast[4].date=days[2];
    if(sender==='extreme')data.forecast[3].weather_day='雷阵雨';
    if(sender==='throw')throw Error('unsupported');}
   const ready=this.onreadystatechange;const respond=()=>{this.responseText=sender==='html'?'<html>ERR</html>':JSON.stringify(data);this.status=sender==='limit'?429:200;this.readyState=4;ready()};
   if(sender==='defer'||sender==='timeout'){api.waiting.push(respond);return;}
   if(sender==='net'){this.onerror();return;}
   respond();
  }
 }
 const env={Date:TestDate,document:{getElementById(n){return nodes[n]},createTextNode(s){return {nodeValue:s}}},innerHeight:670,innerWidth:600,XMLHttpRequest:req,
   localStorage:mem?{getItem(k){return mem[k]||null},setItem(k,v){mem[k]=v}}:undefined,
   setTimeout(f,ms){timers.push({f,ms,at:api.t+ms});return timers.length-1},clearTimeout(i){if(timers[i])timers[i].clear=true;}};
 env.navigator={onLine:true};env.window=env;vm.runInNewContext(js,env);
 return Object.assign(api,{env,nodes,timers,get:k=>nodes[k].firstChild?.nodeValue,click:k=>nodes[k].onclick(),tick(dt){this.t+=dt;env.tick()},timeout(){timers.filter(t=>!t.clear&&t.ms===15000).pop().f()}})
}
function verify(b,cn){
 assert.equal(b.get('current'),'9°');assert.equal(b.get('sky'),'毛毛雨');assert.equal(b.get('range'),cn?'今日 4~9°':'今日 6~9°');assert.equal(b.get('t2'),cn?'-1~2°':'-4~2°');assert.equal(b.get('t3'),cn?'0~4°':'-5~4°');assert.equal(b.get('status').includes('UAPI'),cn);
}
let b=freshBrowser(epoch,'ok',store);verify(b,true);
let cached=freshBrowser(epoch+minute,'net',store);verify(cached,true);assert.equal(cached.domestic,0);
for(let k=0;k<10;k++){b.click('live');b.tick(60000);}assert.equal(b.domestic,1);
b.mode='net';b.tick(170*minute);verify(b,false);assert.equal(b.domestic,2);
b.mode='ok';b.tick(step);verify(b,true);assert.equal(b.domestic,3);
for(const m of ['missing','badtemp','badrange','badsky','city','date','stale','net','limit','throw','html'])verify(freshBrowser(epoch,m,null),false);
b=freshBrowser(epoch,'timeout',null);b.timeout();b.waiting[0]();verify(b,false);assert(b.abort);
b=freshBrowser(epoch,'defer',null);verify(b,false);b.waiting.shift()();verify(b,true);
b=freshBrowser(epoch,'ok',null,'defer');b.waiting.shift()();verify(b,true);
b=freshBrowser(epoch,'extreme',null);assert.equal(b.get('c3'),'雷阵雨');
b=freshBrowser(Date.parse('2026-12-31T15:59:00Z'),'defer');b.mode='net';b.tick(minute);b.waiting[0]();verify(b,false);assert.equal(b.get('date'),'1月1日');assert.equal(b.get('w1'),'明天');
b=freshBrowser(Date.parse('2026-12-31T15:59:00Z'));b.tick(minute);verify(b,true);assert.equal(b.get('date'),'1月1日');assert.equal(b.get('w2'),'周日');
for (const m of ['net','ok','limit']){
 b=freshBrowser(epoch,m);for(let i=1;i<24*31*4;i++)b.tick(15*minute);
 if(m==='ok')assert.equal(b.domestic,248);else assert(b.domestic>248&&b.domestic<=248*5);assert.equal(b.foreign,1488);console.log('31-day simulation',m,b.domestic,'UAPI attempts,',b.foreign,'current conditions');
}
console.log('PASS domestic/fallback, current independent, daily validation, local cache, timeouts, late arrival, requests both orders, year rollover & recovery');
// Simulate real timeouts, not just direct tick() calls. No network access.
assert.doesNotMatch(js,/\blocation\s*[.=]|document\.write|\.reload\s*\(/);
assert.doesNotMatch(file,/http-equiv=["']refresh/i);
function advance(b,minutes){
 const end=b.t+minutes*minute;
 for(;;){
  const task=b.timers.filter(x=>!x.clear&&x.at<=end).sort((a,c)=>a.at-c.at)[0];
  if(!task)break;
  assert(task.at>b.t);b.t=task.at;task.clear=true;task.f();
 }
 b.t=end;
 assert(b.timers.filter(x=>!x.clear).length<=3);
}
const noon=epoch+200;
b=freshBrowser(noon);
advance(b,29);assert.equal(b.foreign,1);
b.open='net';advance(b,1);
assert.equal(b.get('current'),'9°');assert.match(b.get('status'),/旧实况/);
b.temp=14;b.open='ok';advance(b,1);
assert.equal(b.get('current'),'14°');assert.doesNotMatch(b.get('status'),/旧实况/);
b.click('change');b.click('hp');assert.equal(b.get('hour'),'13');
b.click('reset');b.click('done');assert.equal(b.get('hour'),'12');
console.log('PASS short outage and retry, calibration');
const midnight=Date.parse('2026-12-31T15:59:00.200Z');
const memory={}; b=freshBrowser(midnight,'ok',memory);
b.open=b.mode='net';advance(b,1);
for(const [k,v] of Object.entries({date:'1月1日',week:'星期五',hour:'00',minute:'00',current:'9°',range:'今日 0~9°',t1:'-1~2°',w2:'周日',t4:'--'}))assert.equal(b.get(k),v,k);
assert.match(b.get('status'),/12\/31 23:59 旧实况/);
advance(b,9*60);
assert.equal(b.get('hour'),'09');assert.equal(b.get('current'),'9°');assert(b.foreign<120);
const cold=freshBrowser(b.t,'net',memory,'net');
assert.equal(cold.get('current'),'9°');assert.equal(cold.get('range'),'今日 0~9°');
b.open=b.mode='ok';b.temp=16;advance(b,5);
assert.equal(b.get('current'),'16°');assert.match(b.get('status'),/UAPI/);
console.log('PASS 9h failure over midnight/new year, dated cache, unattended recovery');
b=freshBrowser(noon,'net',null,'timeout');advance(b,1);
const late=b.waiting[0];b.temp=11;b.open='ok';advance(b,2);
assert(b.abort);late();assert.equal(b.get('current'),'11°');
for(const failure of ['html','limit','net']){
 b.open=failure;b.click('live');assert.equal(b.get('current'),'11°');
}
b=freshBrowser(noon,'ok',null,'net');assert.equal(b.get('current'),'--°');assert.equal(b.get('range'),'今日 4~9°');
b.open='ok';b.env.ononline();verify(b,true);
b=freshBrowser(noon,'net',null,'net');assert.equal(b.nodes.fail.style.display,'block');
b.open=b.mode='ok';advance(b,1);verify(b,true);
console.log('PASS independent feeds, no storage, timeout, late reply and invalid responses');
b=freshBrowser(noon);b.env.navigator.onLine=false;
advance(b,6*1440);assert.equal(b.foreign,1);assert.equal(b.domestic,1);
assert.equal(b.get('date'),'12月30日');assert.equal(b.get('range'),'今日 --');assert.equal(b.get('t1'),'--');
b.env.navigator.onLine=true;b.temp=13;advance(b,1);assert.equal(b.get('current'),'13°');
for(let n=0;n<50;n++){b.env.onfocus();b.env.onpageshow();}
assert.equal(b.foreign,2);assert.equal(b.timers.filter(x=>!x.clear).length,1);
console.log('PASS six days offline, recovery without online event, no timer accumulation');
for(const mode of ['dark','light','classic']){
 const mem={},start=Date.parse('2026-12-31T15:59:00Z');
 let clock=freshBrowser(start,'ok',mem);
 assert.equal(clock.nodes.dial.className,'');
 clock.click('dial');clock.click(mode);
 assert.equal(clock.nodes[mode].className,'chosen');
 assert.equal(mem['ink.clock.style'],undefined);
 clock.click('done');
 clock=freshBrowser(start,'ok',mem);
 const calls=[clock.foreign,clock.domestic];clock.env.navigator.onLine=false;
 advance(clock,1+1/60); // Allow the 200 ms minute-boundary guard.
 assert.equal(clock.get('hour'),'00');assert.equal(clock.get('minute'),'00');
 assert.equal(clock.get('date'),'1月1日');
 assert.equal(clock.nodes.dial.className,mode==='classic'?'':'flip '+mode);
 clock.click('change');clock.click('mp');clock.click('done');
 assert.equal(clock.get('minute'),'01');assert.equal(mem['ink.clock.style'],JSON.stringify(mode));
 assert.deepEqual([clock.foreign,clock.domestic],calls);
}
const restricted=freshBrowser(noon,'ok',null);
restricted.click('dial');restricted.click('dark');restricted.click('done');
assert.equal(restricted.nodes.dial.className,'flip dark');
assert.equal(freshBrowser(noon,'ok',{'ink.clock.style':'"invalid"'}).nodes.dial.className,'');
console.log('PASS clock styles, offline New Year, persistence, calibration, no storage and invalid settings');
