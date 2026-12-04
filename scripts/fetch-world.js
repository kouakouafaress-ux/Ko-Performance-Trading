// Holt marktrelevante Weltnews + Trump-Posts und schreibt world.json (läuft in GitHub Actions)
const fs=require('fs');
const FEEDS=[
  {src:'Trump (Truth Social)',k:'trump',url:'https://trumpstruth.org/feed',all:true},
  {src:'FXStreet',k:'fx',url:'https://www.fxstreet.com/rss/news',all:true},
  {src:'CNBC',k:'cnbc',url:'https://www.cnbc.com/id/100003114/device/rss/rss.html'},
  {src:'CNBC Economy',k:'cnbc',url:'https://www.cnbc.com/id/20910258/device/rss/rss.html',all:true},
  {src:'BBC Business',k:'bbc',url:'https://feeds.bbci.co.uk/news/business/rss.xml'},
  {src:'Al Jazeera',k:'geo',url:'https://www.aljazeera.com/xml/rss/all.xml'}
];
const TAGS={
  fed:/\b(Fed|FOMC|Powell|Warsh|Hassett|interest rates?|rate (cut|hike|decision)|Federal Reserve|ECB|Lagarde|BoE|Bank of England|BoJ|Bank of Japan|central bank|inflation|CPI|PPI|payrolls|jobs report|unemployment)\b/i,
  trade:/\b(tariffs?|trade (war|deal|talks)|sanctions?|export (ban|controls)|import dut(y|ies)|customs)\b/i,
  geo:/\b(war|missiles?|attacks?|invasion|ceasefire|Iran|Israel|Gaza|Russia|Putin|Ukraine|Taiwan|North Korea|nuclear|military|troops|airstrikes?|NATO|Venezuela|Strait of Hormuz)\b/i,
  gold:/\b(gold|XAU|silver|precious metals?|oil|crude|OPEC|Brent|WTI)\b/i,
  fx:/\b(dollar|USD|euro|EUR|yen|JPY|pound|sterling|GBP|forex|currenc(y|ies)|treasur(y|ies)|yields?|bonds?|DXY)\b/i,
  crypto:/\b(bitcoin|BTC|crypto(currenc(y|ies))?|ether(eum)?|stablecoins?|Binance|Coinbase|Tether)\b/i,
  macro:/\b(stocks?|S&P|Nasdaq|Dow|recession|default|shutdown|debt ceiling|GDP|stimulus|China|Xi Jinping|crash|sell-?off)\b/i
};
// Nur Meldungen mit echter Marktwucht (kein Analysten-Ausblick, keine Kurs-Prognosen)
const STRONG=/\b(tariffs?|sanctions?|declares? war|invasion|invades?|missiles?|nuclear|airstrikes?|strikes? on|attack(s|ed)? on|emergency|rate (cut|hike)s?|(cuts|hikes|raises|lowers) (interest )?rates|holds rates|surprise|Powell|fire[sd] |resign(s|ed)?|default(s|ed)?|shutdown|OPEC\+? (cut|agree|decid)|ceasefire|blockade|crash(es|ed)?|plunge[sd]?|plummet|tumble[sd]?|sell-?off|panic|collapse[sd]?|bankrupt(cy)?|bank run|bailout|hack(ed|ers?)?|stolen|liquidat(ed|ions?)|record (high|low)s?|halt(s|ed)? trading|circuit breaker|executive order)\b/i;
const NOISE=/\b(Price Forecast|Forecast:|Forex Today|outlook|analysts? (say|see|expect)|- (UOB|ING|Nomura|Commerzbank|MUFG|Rabobank|Scotiabank|BBH|Danske|SocGen|OCBC|TD)|winners and losers|how to|what to know|explainer|podcast|watch:)\b/i;
const GEO_HOT=/(missiles?|invasion|nuclear|blockade|Hormuz|oil|gas|tankers?|sanctions?|airstrikes?|strikes? on|declares? war|mobiliz|ceasefire|OPEC|Red Sea|Taiwan|Iran|Russia|China)/i;
const strip=s=>(s||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#0?39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)).replace(/\s+/g,' ').trim();
const tag=(x,t)=>{const m=x.match(new RegExp('<'+t+'[^>]*>([^]*?)</'+t+'>'));return m?m[1]:'';};
(async()=>{
  const out=[],now=Date.now();
  for(const f of FEEDS){
    try{
      const r=await fetch(f.url,{headers:{'User-Agent':'Mozilla/5.0 (news-bot)'}});if(!r.ok)throw new Error(r.status);
      const xml=await r.text();
      for(const it of xml.split(/<item[\s>]/).slice(1)){
        let title=strip(tag(it,'title')),text=strip(tag(it,'description')).slice(0,400),link=strip(tag(it,'link'))||strip(tag(it,'guid'));
        const ts=Date.parse(strip(tag(it,'pubDate'))||strip(tag(it,'dc:date')))||now;
        if(now-ts>72*3600e3)continue;
        if(f.k==='trump'){text=text.replace(/View image|View video/g,'').trim();if(!text||text.length<15)continue;title=text.length>160?text.slice(0,157)+'…':text;}
        const hay=title+' '+text,tags=Object.keys(TAGS).filter(k=>TAGS[k].test(hay));
        if(!f.all&&!tags.length)continue;
        if(f.k==='geo'&&!GEO_HOT.test(hay))continue; // Weltgeschehen nur mit möglichem Marktbezug
        let imp=tags.length?'medium':'low';
        if((f.k==='trump'&&tags.length)||(STRONG.test(hay)&&tags.some(t=>['fed','trade','gold'].includes(t)))||(tags.includes('geo')&&GEO_HOT.test(hay)&&STRONG.test(hay)))imp='high';
        if(f.k==='trump'&&!(tags.some(t=>['fed','trade','fx','gold','crypto','macro'].includes(t))||(tags.includes('geo')&&STRONG.test(hay))))continue;           // Trump nur mit Wirtschafts-/Marktbezug
        if(f.k!=='trump'&&(!STRONG.test(title)||NOISE.test(title)||/ahead of/i.test(title)||!tags.length))continue; // nur echte Marktbeweger
        if(tags.includes('crypto'))imp='high';
        out.push({src:f.src,k:f.k,title,text:f.k==='trump'?'':text,link,ts,tags,imp});
      }
    }catch(e){console.error('Feed-Fehler',f.src,e.message);}
  }
  // Gleiches Thema aus mehreren Quellen nur einmal (Wort-Überschneidung der Überschriften)
  const words=t=>new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>3));
  const sim=(a,b)=>{let n=0;a.forEach(w=>{if(b.has(w))n++;});return n/Math.max(1,Math.min(a.size,b.size));};
  const list=[];
  out.sort((a,b)=>(b.imp==='high')-(a.imp==='high')||b.ts-a.ts).forEach(n=>{const w=words(n.title);if(list.some(m=>sim(w,m._w)>=0.5))return;n._w=w;list.push(n);});
  list.forEach(n=>delete n._w);list.sort((a,b)=>b.ts-a.ts);list.splice(120);
  if(list.length<1){console.error('Zu wenige News, nichts geschrieben');process.exit(0);}
  fs.writeFileSync('world.json',JSON.stringify({updated:now,items:list}));
  console.log('world.json:',list.length,'Meldungen,',list.filter(n=>n.imp==='high').length,'wichtig');
})();
