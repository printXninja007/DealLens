
'use strict';
const $=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q));
const paths={
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bell:'M5 10a7 7 0 0 1 14 0c0 6 2 6 2 7H3c0-1 2-1 2-7M10 21h4',
  star:'M12 2l3.2 6.6 7.3 1-5.3 5.2 1.3 7.2-6.5-3.4L5.5 22l1.3-7.2L1.5 9.6l7.3-1Z',
  database:'M4 6c0-5 16-5 16 0S4 11 4 6v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0',
  upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',down:'M6 9l6 6 6-6',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  filter:'M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zM12 15h4v4h-4z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
  code:'M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
  up:'M4 17l6-6 4 4 7-9m-7 0h7v7',fall:'M4 7l6 6 4-4 7 9m-7 0h7v-7',
  layers:'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  net:'M3 8h17l-5-5m6 13H4l5 5',x:'M6 6l12 12M18 6 6 18',sort:'M8 20V4L4 8m12-4v16l4-4'
};
const icon=(key,w=18)=>`<svg width="${w}" height="${w}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const escapeHTML=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=(v,k=0)=>v.toLocaleString('en-IN',{minimumFractionDigits:k,maximumFractionDigits:k});
const money=(v,k=2)=>(v<0?'−':'')+'₹'+(Math.abs(v)>0&&Math.abs(v)<10**(-k)?'<'+(10**(-k)).toFixed(k):fmt(Math.abs(v),k))+' Cr';
const day=(d,year=true)=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:year?'numeric':undefined,timeZone:'UTC'});
const {value,totals}=DealData, sample=DealData.demo();
function get(key,fallback){try{return JSON.parse(localStorage.getItem('dl.'+key))??fallback}catch{return fallback}}
function save(key,val){try{localStorage.setItem('dl.'+key,JSON.stringify(val));return true}catch{return false}}
let imported=get('rows',[]),demo=!imported.length||get('demo',false),view='overview',unit='value',page=1,sort='d',dir=-1;
let filtered=[],series=[],start='',end='',min=0,max=Infinity,exact='',watch,rule;
const source=()=>demo?sample:imported,scope=key=>(demo?'demo.':'user.')+key;
function prefs(){
  watch=new Set(get(scope('watch'),[]));rule=get(scope('rule'),{min:150,match:'',side:'',watch:false});
}
prefs();
let toastTimer;
function notify(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500)}
function has(r,q){return [r.symbol,r.name,r.client].join(' ').toLowerCase().includes(q.trim().toLowerCase())}
function matches(r){return value(r)>=rule.min&&(!rule.side||r.s===rule.side)&&has(r,rule.match)&&(!rule.watch||watch.has(r.symbol))}
function reset(){for(const id of ['type','side','query','market'])$(id).value='';exact=start=end='';min=0;max=Infinity;page=1}
function show(which){view=which;reset();render()}
function toggle(symbol){
  if(watch.has(symbol))watch.delete(symbol);else watch.add(symbol);
  const saved=save(scope('watch'),[...watch]);
  notify((watch.has(symbol)?'Added to':'Removed from')+' watchlist'+(saved?'':' for this session'));render();
}
function group(rows,key){
  const map=new Map();
  for(const r of rows){let k=r[key];if(!map.has(k))map.set(k,[]);map.get(k).push(r)}
  return [...map].map(([k,a])=>({k,...totals(a)}));
}
function spark(vals,c,i){
  if(vals.length<2)return '';
  let lo=Math.min(...vals),hi=Math.max(...vals),points=vals.map((v,j)=>[100*j/(vals.length-1),35-30*(v-lo)/(hi-lo||1)]);
  let path='M'+points.join(' L');
  return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="s${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".18"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${path}V40H0Z" fill="url(#s${i})"/><path d="${path}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}
function metrics(){
  const a=totals(filtered),bulk=filtered.filter(r=>r.t==='Bulk').length;
  const data=[
    ['Disclosures','layers',fmt(a.rows),bulk+' bulk · '+(a.rows-bulk)+' block','#674ae4','#efecff','rows'],
    ['Buy value','up',money(a.buy),a.b+' buy rows','#08a684','#e0f8ef','buy'],
    ['Sell value','fall',money(a.sell),(a.rows-a.b)+' sell rows','#ec566d','#ffebee','sell'],
    ['Net value','net',money(a.net),'Buys less sells','#3877e7','#e9f1ff','net']
  ];
  $('metrics').innerHTML=data.map(([label,key,v,h,c,bg,k],i)=>`<article class="metric" style="--c:${c};--bg:${bg}"><div class="row"><i>${icon(key,17)}</i>${label}</div><strong>${v}</strong><small>${h}</small>${spark(series.map(d=>d[k]),c,i)}</article>`).join('');
}
const blank='<div class="empty">No matching disclosures</div>';
function chart(){
  const el=$('plot'), w=el.clientWidth,h=el.clientHeight;
  const count=unit==='rows';
  $('unitText').textContent=count?'Disclosures':'Value in ₹ Cr';
  all('[data-unit]').forEach(b=>b.classList.toggle('active',b.dataset.unit===unit));
  if(!series.length){el.innerHTML=blank;return}
  const data=series.map(r=>[count?r.b:r.buy,count?r.rows-r.b:r.sell]);
  const hi=data.reduce((m,p)=>Math.max(m,...p),0);
  const step=10**Math.floor(Math.log10(hi/4||1)),tick=Math.max(count?1:0,Math.ceil(hi/4/step)*step);
  const left=Math.max(34,12+String(+(tick*4).toPrecision(5)).length*7),right=w-24,bottom=h-26;
  const x=i=>data.length===1?(right+left)/2:left+i*(right-left)/(data.length-1),y=v=>bottom-(bottom-9)*v/(tick*4||1);
  let a='';
  for(let j=0;j<=4;j++){
    let v=j*tick;
    a+=`<path d="M${left} ${y(v)}H${right}" stroke="#e4e7ef" stroke-dasharray="4 4"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${+v.toPrecision(5)}</text>`;
  }
  const interval=Math.ceil(62*(data.length-1)/(right-left))||1;
  const labels=Math.ceil((data.length-1)/interval)+1;
  for(let j=0;j<labels;j++){
    const i=Math.min(j*interval,data.length-1);
    if(j===labels-2 && right-x(i)<60 && j>0)continue;
    a+=`<text x="${x(i)}" y="${h-4}" text-anchor="middle">${day(series[i].k,false)}</text>`;
  }
  ['#08a889','#ef6377'].forEach((color,k)=>{
    let line='M'+data.map((p,i)=>x(i)+','+y(p[k])).join(' L');
    a+=`<defs><linearGradient id="g${k}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${color}" stop-opacity=".18"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs><path d="${line}V${bottom}H${x(0)}Z" fill="url(#g${k})"/><path d="${line}" stroke="${color}" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
    if(data.length<32)data.forEach((p,i)=>a+=`<circle cx="${x(i)}" cy="${y(p[k])}" r="3.5" fill="${color}" stroke="white" stroke-width="1.5"/>`);
  });
  el.innerHTML=`<svg width="100%" height="100%" fill="#68738b" font-size="12" role="img" aria-label="Buy and sell disclosures by reported date">${a}<line id="marker" y1="6" y2="${bottom}" stroke="#606881" opacity="0" stroke-dasharray="4 4"/></svg><div class="tip" hidden></div>`;
  const tip=el.lastChild;
  el.onpointermove=e=>{
    if(!series.length)return;
    let i=Math.max(0,Math.min(data.length-1,Math.round((e.clientX-el.getBoundingClientRect().left-left)*(data.length-1)/(right-left))));
    const f=v=>count?v:money(v);
    tip.innerHTML=`<b>${day(series[i].k)}</b><br>Buy &nbsp; ${f(data[i][0])}<br>Sell &nbsp; ${f(data[i][1])}`;
    tip.hidden=false;tip.style.left=Math.max(0,x(i)+(x(i)>w/2?-tip.offsetWidth-12:12))+'px';
    const marker=$('marker');marker.setAttribute('x1',x(i));marker.setAttribute('x2',x(i));marker.setAttribute('opacity','.6');
  };
  el.onpointerleave=()=>{tip.hidden=true;$('marker')?.setAttribute('opacity','0')};
}
function leaders(){
  const k=$('rank').value,top=group(filtered,'symbol').filter(a=>a[k]>0).sort((a,b)=>b[k]-a[k]).slice(0,5);
  $('leaders').innerHTML=top.map((r,i)=>{
    const [c,bg]=[['#395cbc','#e8efff'],['#8554c6','#f2eaff'],['#067970','#ddf6f4'],['#b66906','#fff0d9'],['#bd436b','#fde8f1']][i];
    const b=k==='rows'?r.b:k==='sell'?0:r.buy,s=k==='rows'?r.rows-r.b:k==='buy'?0:r.sell;
    return `<button class="leader" title="Filter by ${escapeHTML(r.k)}"><span class="badge" style="--c:${c};--bg:${bg}">${escapeHTML(r.k.slice(0,2))}</span><b>${escapeHTML(r.k)}</b><span class="track"><span style="width:${100*b/top[0][k]}%"></span><span style="width:${100*s/top[0][k]}%"></span></span><em>${k==='rows'?r.rows:money(r[k])}</em></button>`;
  }).join('')||blank;
  all('.leader').forEach((btn,i)=>btn.onclick=()=>{exact=top[i].k;page=1;render();$('deals').scrollIntoView({behavior:'smooth'})});
}


const headers=[['Date','d'],['Security','symbol'],['Exchange','m'],['Type','t'],['Client name','client'],['Side','s'],['Quantity','qty'],['Price (₹)','price'],['Value (₹ Cr)','value']];
function table(){
  const pages=Math.max(1,Math.ceil(filtered.length/12));
  page=Math.min(pages,Math.max(1,page));
  const first=12*(page-1),chunk=filtered.slice(first,first+12);
  $('heads').innerHTML='<tr><th></th>'+headers.map(([label,k])=>`<th><button data-sort="${k}">${label}${k===sort?icon(dir===1?'down':'down',14).replace('<svg',dir===1?'<svg style="transform:rotate(180deg)"':'<svg'):icon('sort',12)}</button></th>`).join('')+'</tr>';
  all('[data-sort]').forEach(b=>b.onclick=()=>{let k=b.dataset.sort;dir=k===sort?-dir:['value','qty','price','d'].includes(k)?-1:1;sort=k;page=1;render()});
  $('result').textContent=fmt(filtered.length);
  $('body').innerHTML=chunk.map(r=>`<tr tabindex="0"><td><button class="star ${watch.has(r.symbol)?'on':''}" aria-label="Toggle watchlist for ${escapeHTML(r.symbol)}" aria-pressed="${watch.has(r.symbol)}">${icon('star',17)}</button></td><td>${day(r.d)}</td><td title="${escapeHTML(r.name)}">${escapeHTML(r.symbol)}</td><td>${r.m}</td><td><span class="tag ${r.t}">${r.t}</span></td><td title="${escapeHTML(r.client)}">${escapeHTML(r.client)}</td><td><span class="tag ${r.s}">${r.s}</span></td><td>${fmt(r.qty)}</td><td>${r.price.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:8})}</td><td>${value(r)<.01?'&lt;0.01':fmt(value(r),2)}</td></tr>`).join('')||'<tr><td colspan="10"><div class="empty">No matching disclosures. Change the filters or data source.</div></td></tr>';
  all('tbody tr[tabindex]').forEach((tr,i)=>{
    const r=chunk[i];tr.onclick=()=>detail(r);tr.onkeydown=e=>{if(e.key==='Enter'&&e.target===tr)detail(r)};
    tr.querySelector('button').onclick=e=>{e.stopPropagation();toggle(r.symbol)};
  });
  $('range').textContent=(filtered.length?first+1:0)+'–'+(first+chunk.length)+' of '+fmt(filtered.length);
  $('page').textContent=page+' / '+pages;
  $('prev').disabled=page<=1;$('next').disabled=page>=pages;
}
function render(){
  const src=source(),dates=[...new Set(src.map(r=>r.d))].sort(),from=start||dates[0],to=end||dates.at(-1);
  $('title').textContent={overview:'Bulk & Block Deals',watch:'Watchlist',alerts:'Alerts'}[view];
  $('subtitle').textContent='NSE & BSE  ·  '+(demo?'Simulated disclosures for demonstration':'Imported disclosures stored in this browser');
  $('mode').querySelector('span').textContent=demo?'Demo data':'My data';
  $('dateBtn').querySelector('span').textContent=from===to?day(from):day(from,from.slice(0,4)!==to.slice(0,4))+' – '+day(to);
  all('[data-page]').forEach(b=>b.classList.toggle('active',view===b.dataset.page));
  $('count').textContent=src.filter(matches).length;
  let msg=view==='alerts'?`<div><b>Disclosures of ₹${fmt(rule.min,2)} Cr or more</b><p class="hint">${rule.side||'Both sides'} · ${escapeHTML(rule.match)||'All clients and securities'}${rule.watch?' · Watchlist only':''} · Checked on import and while viewing</p></div><button id="configure">Edit alert</button>`:view==='watch'?`<div><b>${watch.size} saved ${watch.size===1?'security':'securities'}</b><p class="hint">Use the star on any row to add or remove a security.</p></div><button id="back">Browse all deals</button>`:'';
  $('rules').innerHTML=msg?'<article class="bar">'+msg+'</article>':'';
  if($('configure'))$('configure').onclick=alertBox;
  if($('back'))$('back').onclick=()=>show('overview');
  const q=$('query').value,t=$('type').value,m=$('market').value,s=$('side').value;
  filtered=src.filter(r=>r.d>=from&&r.d<=to&&(!t||r.t===t)&&(!s||r.s===s)&&(!m||r.m===m)&&(!exact||r.symbol===exact)&&value(r)>=min&&value(r)<=max&&has(r,q)&&(view!=='alerts'||matches(r))&&(view!=='watch'||watch.has(r.symbol)));
  filtered.sort((a,b)=>{const x=sort==='value'?value(a):a[sort],y=sort==='value'?value(b):b[sort];return dir*(x>y?1:x<y?-1:0)||value(b)-value(a)});
  const description=[exact,min||isFinite(max)?'₹'+min+'–'+(isFinite(max)?max:'∞')+' Cr':''].filter(Boolean).join(' · ');
  $('applied').innerHTML=description||q||s||m||t||start||end?`<button id="clear" class="plain link">${escapeHTML(description)} ${icon('x',14)} Clear filters</button>`:'';
  if($('clear'))$('clear').onclick=()=>{reset();render()};
  $('export').disabled=!filtered.length;
  series=group(filtered,'d').sort((a,b)=>a.k.localeCompare(b.k));
  metrics();chart();leaders();table();
}
const dialog=$('modal');
function box(title,html){
  dialog.innerHTML=`<div class="bar"><h2>${title}</h2><button id="close" class="plain" aria-label="Close">${icon('x',22)}</button></div>${html}<p role="alert" class="error" id="err"></p>`;
  $('close').onclick=()=>dialog.close();dialog.showModal();
}
function detail(r){
  const entries=[['Date',day(r.d)],['Security',r.name],['Symbol / code',r.symbol],['Exchange',r.m],['Client',r.client],['Disclosure',r.t+' · '+r.s],['Quantity',fmt(r.qty)],['Price','₹'+r.price],['Value','₹'+fmt(r.price*r.qty,2)+' ('+money(value(r))+')']];
  box('Disclosure details',`<dl>${entries.map(([k,v])=>`<dt>${k}</dt><dd>${escapeHTML(v)}</dd>`).join('')}</dl><p>${demo?'Simulated disclosure':'Imported CSV'} · Quantity × price</p><button class="primary" id="client">View this client</button><button class="wide" id="security">View this security</button><button class="wide" id="saveStar">${watch.has(r.symbol)?'Remove from':'Add to'} watchlist</button>`);
  $('saveStar').onclick=()=>{dialog.close();toggle(r.symbol)};
  $('client').onclick=()=>{dialog.close();view='overview';reset();$('query').value=r.client;render()};
  $('security').onclick=()=>{dialog.close();view='overview';reset();exact=r.symbol;render()};
}
function alertBox(){
  box('Edit alert',`<form id="form"><label>Minimum value (₹ Cr)<input type="number" step="any" min="0" id="threshold" required value="${rule.min}"></label><label>Client or security contains<input id="term" value="${escapeHTML(rule.match)}" placeholder="Optional name or symbol"></label><div class="row"><label>Side<select id="direction"><option value="">Both sides</option><option>Buy</option><option>Sell</option></select></label><label>Scope<select id="scope"><option value="all">All securities</option><option value="watch">Watchlist only</option></select></label></div><p>This rule flags matching rows in the app. No background emails or push notifications.</p><button class="primary">Save alert</button></form>`);
  $('direction').value=rule.side;$('scope').value=rule.watch?'watch':'all';
  $('form').onsubmit=e=>{e.preventDefault();rule={min:+$('threshold').value,match:$('term').value.trim(),side:$('direction').value,watch:$('scope').value==='watch'};if(!save(scope('rule'),rule))notify('Saved for this session only');dialog.close();show('alerts')};
}
$('dateBtn').onclick=()=>{
  const days=[...new Set(source().map(r=>r.d))].sort();
  box('Date range',`<div class="row"><button id="last">Latest date</button><button id="week">Last 7 days</button><button id="everything">All dates</button></div><form id="form"><div class="row"><label>From<input type="date" id="from" required value="${start||days[0]}"></label><label>To<input type="date" id="to" required value="${end||days.at(-1)}"></label></div><p>Presets use the latest date in this dataset.</p><button class="primary">Apply dates</button></form>`);
  const apply=(a,b)=>{if(a>b){$('err').textContent='Choose a start date before the end date.';return}start=a;end=b;dialog.close();page=1;render()};
  $('form').onsubmit=e=>{e.preventDefault();apply($('from').value,$('to').value)};
  $('everything').onclick=()=>apply('','');$('last').onclick=()=>apply(days.at(-1),days.at(-1));$('week').onclick=()=>apply(new Date(Date.parse(days.at(-1))-6*86400000).toISOString().slice(0,10),days.at(-1));
};
$('more').onclick=()=>{
  box('Filter by value',`<form id="form"><div class="row"><label>Minimum (₹ Cr)<input type="number" id="lo" step="any" min="0" value="${min}"></label><label>Maximum (₹ Cr)<input type="number" id="hi" step="any" min="0" value="${isFinite(max)?max:''}" placeholder="No limit"></label></div><button class="primary">Apply filters</button></form>`);
  $('form').onsubmit=e=>{e.preventDefault();let a=+$('lo').value,b=$('hi').value===''?Infinity:+$('hi').value;if(a>b){$('err').textContent='Check the minimum and maximum.';return}min=a;max=b;dialog.close();page=1;render()};
};
function download(rows,name){
  const blob=new Blob(['\uFEFF',DealData.csv(rows)],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function switchSource(isDemo){demo=isDemo;save('demo',demo);prefs();dialog.close();show('overview')}
$('mode').onclick=()=>{
  box('Data source',`<p>Demo data uses fictional transactions and client names. Imports, watchlists and alerts are stored separately in this browser.</p><button class="wide ${demo?'primary':''}" id="sample">Demo data · ${sample.length} rows</button><button id="own" class="wide ${!demo?'primary':''}">My data · ${imported.length} rows</button><button class="wide" id="add">Import CSV</button>${imported.length?'<button class="wide" id="erase">Clear imported rows</button>':''}`);
  $('sample').onclick=()=>switchSource(true);$('own').disabled=!imported.length;$('own').onclick=()=>switchSource(false);
  $('add').onclick=()=>{dialog.close();$('import').click()};
  if($('erase'))$('erase').onclick=()=>{if(confirm('Clear imported disclosures from this browser?')){if(!save('rows',[])){$('err').textContent='Could not clear local storage.';return}imported=[];switchSource(true)}};
};
$('import').onclick=()=>{
  box('Import disclosures',`<p>Choose an exchange CSV or use the template. If Exchange or Type is missing, choose it below. Columns in the file take priority.</p>
  <div class="row"><a href="https://www.nseindia.com/report-detail/display-bulk-and-block-deals" target="_blank" rel="noopener">NSE reports</a><a href="https://www.bseindia.com/" target="_blank" rel="noopener">BSE India</a><button id="template">${icon('download',16)}Template</button></div>
  <form id="form"><label>CSV file<input type="file" id="file" accept=".csv,.tsv,.txt" required></label>
  <div class="row"><label>Exchange<select id="ex"><option value="">From file</option><option>NSE</option><option>BSE</option></select></label><label>Deal type<select id="kind"><option value="">From file</option><option>Bulk</option><option>Block</option></select></label></div>
  <details><summary>Supported columns and dates</summary><p>Date (DD-MM-YYYY, DD-MMM-YYYY or YYYY-MM-DD), symbol or security code/name, client name, buy/sell, quantity and price in rupees. Use comma-separated UTF-8 text. Quote fields containing commas.</p></details>
  <p>Valid rows merge into My data. Reimporting the same file won’t add duplicate rows. Export a backup before clearing browser data.</p><button class="primary" id="load">Import to my data</button></form>`);
  $('template').onclick=()=>download([{d:'2026-12-01',m:'NSE',t:'Bulk',symbol:'EXAMPLE',name:'Example Ltd',client:'Example Fund',s:'Buy',qty:100000,price:150}],'DealLens-template');
  $('form').onsubmit=async e=>{
    e.preventDefault();const file=$('file').files[0],button=$('load'),err=$('err'),ex=$('ex').value,kind=$('kind').value;
    try{
      button.disabled=true;
      if(file.size>5e6)throw Error('File exceeds 5 MB. Use the Python pipeline for large datasets.');
      const rows=DealData.read(await file.text(),ex,kind);
      if(!dialog.open||!button.isConnected)return;
      const merged=DealData.merge(imported,rows),added=merged.length-imported.length;
      if(!save('rows',merged))throw Error('Browser storage is unavailable or full. Use a smaller file or the Python pipeline.');
      imported=merged;switchSource(false);
      notify(added+' new rows · '+(rows.length-added)+' overlaps · '+merged.slice(-added||merged.length).filter(matches).length+' new alert matches');
    }catch(error){err.textContent=error.message;button.disabled=false}
  };
};
$('guide').onclick=()=>box('Methodology',`<p>Every row represents one disclosed buy or sell. The exchange report supplies the deal type. Clients can include individuals and institutions.</p><p>Row value in crore = shares × price in rupees ÷ 1,00,00,000. Net is disclosed buys less disclosed sells. It does not measure total market flows. Gross adds both sides and can double count a matched trade.</p><p>The activity chart uses reported dates only. Cards, rankings and export use all filtered rows. Securities are grouped by symbol or code. Map exchange identifiers before combining listings.</p><p>Imports match on date, exchange, type, symbol, client, side, quantity and price. Corrected reports with different numbers require a clean reimport.</p><p>${demo?'All displayed trades are simulated.':'Loaded from your CSV files.'} No live feed or investment recommendations.</p>`);
$('export').onclick=()=>download(filtered,'DealLens-'+(demo?'DEMO':'imported')+'-'+view);
$('prev').onclick=()=>{page--;table()};$('next').onclick=()=>{page++;table()};
all('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page));
all('[data-unit]').forEach(b=>b.onclick=()=>{unit=b.dataset.unit;chart()});
for(const id of ['query','market','type','side'])$(id).oninput=()=>{page=1;render()};
$('rank').onchange=leaders;
new ResizeObserver(chart).observe($('plot'));
render();

