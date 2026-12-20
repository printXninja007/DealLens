'use strict';
// Browser and Node share the same input contract. Dates are calendar dates, never local timestamps.
const DealData = (() => {
  const fields = ['Date','Exchange','Type','Symbol','Security','Client','Side','Quantity','Price'];
  const aliases = [
    ['date','dealdate','tradedate','transactiondate','dealdateandtime'],
    ['exchange','market'],['type','dealtype','category'],
    ['symbol','scripcode','securitycode','securityid','scripid','ticker','stockcode'],
    ['security','securityname','scripname','company','companyname','nameofsecurity','nameofthesecurity'],
    ['client','clientname','nameofclient','investor','investorname'],
    ['side','buysell','buyorsell','transactiontype','bs','buysellbss','buysellbuysell','buysellindicatorbs','buyorsellbs','buysellbs','deal','buysellindicator'],
    ['quantity','qty','quantitytraded','tradedquantity','qtytraded','quantitytradednos','quantitytradedshares','noofshares','shares','quantityofshares','quantityofsharestraded'],
    ['price','tradeprice','tradedprice','pricepershare','priceinrs','rate','priceweightedavgprice','tradepricewghtavgprice','tradepriceweightedavgprice','tradepriceweightedaverageprice','weightedaverageprice','dealprice','pricers','tradepricers','priceinr','priceweightedaverageprice','pricewghtavgprice','tradepricewghtavgpriceinrs','tradepricewghtavgpricers','tradepriceweightedavgpricers','tradepriceweightedaveragepricers','tradepriceweightedavgpriceinrs','priceweightedavgpricers','priceweightedaveragepricers','weightedaveragepricers','tradepricewgtavgprice','priceweightedavgpriceinrs','wavgprice']
  ];
  function iso(raw){
    let [a,b,c,...extra]=raw.trim().split(/[-./ ]+/);
    if(!a||!b||!c||extra.length)return '';
    if(a.length!==4)[a,c]=[c,a];
    if(!/^\d{4}$/.test(a)||!/^\d{1,2}$/.test(c))return '';
    if(/^[a-z]{3,}$/i.test(b))b='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(b.toLowerCase().slice(0,3))+1;
    if(!/^\d{1,2}$/.test(b))return '';
    let d=new Date(Date.UTC(+a,b-1,+c));
    return d.getUTCFullYear()===+a&&d.getUTCMonth()===b-1&&d.getUTCDate()===+c?d.toISOString().slice(0,10):'';
  }
  function parse(raw){
    const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const sep=text.split('\n',1)[0].includes('\t')?'\t':',';
    const out=[];let row=[],s='',quoted=false;
    for(let i=0;i<=text.length;i++){
      const c=text[i]??'\n';
      if(c==='"'){
        if(quoted&&text[i+1]==='"'){s+='"';i++}
        else quoted=!quoted;
      }else if(!quoted&&(c===sep||c==='\n')){
        row.push(s.trim());s='';
        if(c==='\n'){if(row.some(Boolean))out.push(row);row=[]}
      }else s+=c;
    }
    if(quoted)throw Error('Unclosed quotation in CSV.');
    return out;
  }
  function read(text,market='',type=''){
    const source=parse(text);
    const header=(source.shift()||[]).map(s=>s.toLowerCase().replace(/[^a-z0-9]/g,''));
    const index=aliases.map(keys=>header.findIndex(h=>keys.includes(h)));
    // Some reports call the buy/sell direction "Deal Type".
    if(index[6]<0&&index[2]>=0&&source.every(r=>/^(b|s|buy|sell)$/i.test(r[index[2]]))){
      index[6]=index[2];index[2]=-1;
    }
    const missing=fields.filter((_,i)=>index[i]<0&&![1,2,3,4].includes(i));
    if(index[3]<0&&index[4]<0)missing.push('Symbol or Security');
    if(missing.length)throw Error('Missing columns: '+missing.join(', ')+'. See the template.');
    if(!source.length)throw Error('No disclosures in this file.');
    return source.map((row,i)=>{
      const [dt,ex,kind,code,name,client,side,q,p]=index.map(j=>(row[j]||'').replace(/^'(?=[=+@-])/,'').replace(/\s+/g,' '));
      const d=iso(dt),m=(ex||market).toUpperCase(),t=({bulk:'Bulk',block:'Block'})[(kind||type).toLowerCase().replace(/\s*deals?$/,'')];
      const symbol=(code||name).toUpperCase(),s=({buy:'Buy',b:'Buy',sell:'Sell',s:'Sell'})[side.toLowerCase()];
      const num=x=>/^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(x)?Number(x.replaceAll(',','')):NaN;
      const qty=num(q),price=num(p.replace(/^₹\s*/,''));
      const bad=row.length!==header.length?'column count':!d?'date':!['NSE','BSE'].includes(m)?'exchange':!['Bulk','Block'].includes(t)?'deal type':!symbol?'security':!client?'client':!['Buy','Sell'].includes(s)?'side':!(qty>0&&Number.isSafeInteger(qty))?'quantity':!(price>0&&Number.isFinite(price*qty))?'price':'';
      if(bad)throw Error('Record '+(i+1)+': check '+bad+'. No changes made.');
      return {d,m,t,symbol,name:name||symbol,client,s,qty,price};
    });
  }
  // Preserve repeated identical rows within a report. Overlapping reports keep the maximum multiplicity.
  function merge(base,extra){
    const copies=new Map(),merged=base.slice();
    const key=r=>JSON.stringify([r.d,r.m,r.t,r.symbol,r.client.toUpperCase(),r.s,r.qty,r.price]);
    for(const row of base){let k=key(row);copies.set(k,(copies.get(k)||0)+1)}
    for(const row of extra){let k=key(row);if(copies.get(k))copies.set(k,copies.get(k)-1);else merged.push(row)}
    return merged;
  }
  function csv(rows){
    const quote=v=>'"'+String(v).replace(/^(?=[=+@-])/,"'").replaceAll('"','""')+'"';
    return [fields.join(','),...rows.map(r=>[r.d,r.m,r.t,r.symbol,r.name,r.client,r.s,r.qty,r.price].map(quote).join(','))].join('\r\n');
  }
  const value=r=>r.qty*r.price/1e7;
  function totals(rows){
    let buy=0,sell=0,b=0;
    for(const row of rows)if(row.s==='Buy'){buy+=value(row);b++}else sell+=value(row);
    return {buy,sell,b,rows:rows.length,gross:buy+sell,net:buy-sell};
  }
  function demo(){
    const companies=[['HDFCBANK','HDFC Bank',963],['RELIANCE','Reliance Industries',1430],['INFY','Infosys',1535],['TATAMOTORS','Tata Motors',711],['ICICIBANK','ICICI Bank',1232],['BEL','Bharat Electronics',355],['NTPC','NTPC',370],['NMDC','NMDC',75],['SUNPHARMA','Sun Pharma',1660],['WAAREEENER','Waaree Energies',2784],['AXISBANK','Axis Bank',1073],['MARICO','Marico',674],['ITC','ITC',426],['TATASTEEL','Tata Steel',146],['SBIN','State Bank of India',864]];
    const clients=['Bluecrest Horizon Fund','Verdant Hill Capital','Aster Grove Investments','Cedarline Asset Management','Summit Arc India Fund','Indigo Trail Partners','Greywood Equity Fund','Maple Shore Securities','Pinebridge Vale Trust','Westbay Opportunities','Nova Elm Advisors','Riverpine Capital'];
    let seed=736,rows=[];const random=()=>((seed=seed*16807%2147483647)/2147483647);
    const buys=[190,350,280,498,390,540,716,443,576,362,503,742,566,642,881];
    const sells=[100,229,180,305,174,380,281,320,413,223,284,456,351,388,467];
    let i=0;
    for(let day=0;day<21;day++){
      let date=new Date(Date.UTC(2026,10,30+day));
      if([0,6].includes(date.getUTCDay()))continue;
      let d=date.toISOString().slice(0,10);
      for(let s of ['Buy','Sell']){
        let n=Math.floor(4+random()*6),weights=Array.from({length:n},()=>.1+random()**2),total=weights.reduce((a,b)=>a+b);
        for(let j=0;j<n;j++){
          const at=Math.floor(random()**1.6*companies.length);
          let [symbol,name,base]=companies[at],price=+(base*(.96+.08*random())).toFixed(2);
          let size=(s==='Buy'?buys:sells)[i]*weights[j]/total;
          const qty=Math.round(size*1e7/price/100)*100;
          rows.push({d,m:random()>.35?'NSE':'BSE',t:size>38&&random()>.32?'Block':'Bulk',symbol,name,client:clients[Math.floor(random()*clients.length)],s,qty,price});
        }
      }
      i++;
    }
    return rows;
  }
  return {read,merge,csv,value,totals,demo,iso};
})();
if(typeof module!=='undefined')module.exports=DealData;
