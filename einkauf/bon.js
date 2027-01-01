/* Liest Kassenbons direkt auf dem Gerät: Foto -> Text (Tesseract) -> Positionen. Kein Server, keine Kosten. */
const Bon=(()=>{
  const norm=s=>String(s).toUpperCase().replace(/Ä/g,'A').replace(/Ö/g,'O').replace(/Ü/g,'U').replace(/ß|ẞ/g,'SS').replace(/0/g,'O').replace(/[1|!]/g,'I').replace(/[^A-Z2-9]/g,'');
  function dist(a,b){if(Math.abs(a.length-b.length)>6)return 99;let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]}
  const near=(a,b)=>{const n=Math.max(a.length,b.length);return n?1-dist(a,b)/n:0};
  /* Warengruppen nach Stichwort, die erste passende Zeile gewinnt */
  const WORDS=[
    ['Tier',/KATZE|HUND|WHISKAS|FELIX|PEDIGREE|SHEBA/],['Baby & Kind',/WINDEL|PAMPERS|HIPP|BABY|ALETE/],
    ['Tiefkühl',/\bTK\b|PIZZA|POMMES|TIEFK|SPEISEEIS|\bEIS\b|IGLO|STIELEIS/],
    ['Alkohol',/BIER|PILS|WEIN|SEKT|VODKA|WHISK|\bGIN\b|RUM\b|APEROL|RADLER|PROSECCO/],
    ['Süßes & Snacks',/SCHOK|CHIPS|KEKS|HARIBO|MILKA|RIEGEL|GUMMI|BONBON|NUTELLA|ERDNUSS|KINDER|FLIPS|PRINGLES|SALZST|POPCORN|WAFFEL|KUCHEN|LAKRITZ/],
    ['Haushalt',/SPUL|SPÜL|WASCHM|MULLB|MÜLLB|ALUF|BACKPAP|KUCHENR|KÜCHENR|KUCHENT|REINIG|SCHWAMM|BATTERIE|FRISCHHALT|WEICHSP|KERZE|TRAGETASCHE|TUTE|TÜTE/],
    ['Drogerie',/SHAMP|DUSCH|ZAHN|SEIFE|DEO|TOILETTENP|\bTOPA\b|TASCHENT|CREME\b|NIVEA|RASIER|WATTE|TAMPON|BINDEN/],
    ['Getränke',/WASSER|COLA|SAFT|FANTA|SPRITE|LIMO|EISTEE|KAFFEE|\bTEE\b|ENERGY|RED BULL|SCHORLE|SIRUP|ESPRESSO/],
    ['Fleisch & Fisch',/FLEISCH|HACK|HAHN|HÄHN|HAEHN|HUHN|PUTE|RIND|SCHWEIN|WURST|SALAMI|SCHINKEN|LACHS|FISCH|STEAK|SCHNITZEL|SPECK|BACON|GARNELE|GEFLUGEL|GEFLÜGEL|FILET/],
    ['Milch & Käse',/MILCH|BUTTER|KERRYG|KASE|KÄSE|KAESE|JOGH|JOGU|QUARK|SAHNE|GOUDA|MOZZ|FETA|SKYR|FRISCHK|EIER|SCHMAND|CREME FR|PARMES|MARGARINE|EMMENT|PUDDING/],
    ['Brot & Backwaren',/BROT|BROTCH|BRÖTCH|TOAST|BAGUETTE|BREZE|CROISS|SEMMEL|WRAP|CIABATTA/],
    ['Vorrat',/NUDEL|PASTA|SPAGH|REIS|MEHL|ZUCKER|SALZ|\bOL\b|ÖL|PASSATA|SAUCE|KETCHUP|MAYO|SENF|MUSLI|MÜSLI|HAFER|LINSEN|BOHNEN|DOSE|KONFIT|HONIG|ESSIG|GEWURZ|GEWÜRZ|BRUHE|BRÜHE|THUNF/],
    ['Obst & Gemüse',/TOMATE|RISPEN|GURKE|BANANE|APFEL|ÄPFEL|PAPRIKA|ZWIEB|KARTOFF|SALAT|MOHR|MÖHR|KAROTT|ZITRONE|ORANGE|TRAUBE|BEERE|AVOCADO|BROKK|ZUCCHINI|PILZ|CHAMPIG|KNOBL|INGWER|MANGO|BIRNE|SPINAT|LAUCH|MELONE|KIWI|KOHL|MANDARINE|OBST|GEMUSE|GEMÜSE/]];
  const cat=n=>{const u=n.toUpperCase();return(WORDS.find(([,r])=>r.test(u))||['Sonstiges'])[0]};
  const SHOPS=[['REWE',/REWE/],['Lidl',/L[I1]DL/],['Aldi',/ALD[I1]/],['Edeka',/EDEKA|E\s?CENTER/],['Kaufland',/KAUFLAND/],['Penny',/PENNY/],['dm',/DM[- ]DROGERIE|\bDM\b.*MARKT/],['Rossmann',/ROSSMANN/]];
  /* Betrag am Zeilenende; dahinter dürfen Steuerkennzeichen und bis zu zwei kurze Störzeichen stehen, auch angeklebt ("1,998" = 1,99 B) */
  const PRICE=/(-\s?)?(?<![\d.,])(\d{1,4})\s?[.,]\s?(\d\s?\d)(?:\s?(-)(?!\S)|[8BA&3](?![\d.,]))?\s*(?:€|EUR)?(?:[\s.,:;|_'’)\]*&%]*[A-Za-z0-9ÄÖÜäöü*&%]{1,3}){0,3}[\s.,:;|_'’)\]*&%-]*$/;
  /* typische Lesefehler in Zahlen: @,25  o,20  e,25 */
  const fixnum=l=>l.replace(/(^|[\s\-–—])[@oOeQ]\s?[,.][,.‚]?\s?(?=\d)/g,'$10,').replace(/,‚/g,',').replace(/[–—]\s?(?=\d+[.,]\d)/g,'-');
  const val=m=>(m[1]||m[4]?-1:1)*(+m[2]*100+ +m[3].replace(/\s/g,''));
  const dec=s=>parseFloat(s.replace(/\s/g,'').replace(',','.'));
  const nice=s=>s.toLowerCase().replace(/(^|[\s\-\/.&])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()).replace(/\b(Tk|Bio|H-milch)\b/gi,w=>({tk:'TK',bio:'Bio','h-milch':'H-Milch'})[w.toLowerCase()]);
  const skip=/ZWISCHENSUMME|STEUER|MWST|NETTO\b.*BRUTTO|\bUID\b|\bTEL\b|KUNDENBELEG|KARTE|GEGEBEN|R[ÜU]CKGELD|WECHSELGELD|PAYBACK|PUNKTE|BONUS|KASSE\b|BEDIEN|FILIALE|STRASSE|HANDEINGABE|POSTEN|UHR\b/;
  const end=/^(?:\W|\b\w{1,2}\s){0,5}(S[UÜ]MME|GESAMT|ZU\s?ZAHLEN|TOTAL|ENDBETRAG|BETRAG|SU[MN][MN]E)/;
  const rab=/RABATT|PREISVORTEIL|COUPON|NACHLASS|ERSPARNIS|AKTION|LIDL PLUS|GUTSCHEIN|REDUZIERT|VORTEIL/;
  const pf=/PFAND|LEERGUT|^(?:\W|\w{1,2}\s)*(?:MEHRWEG|EINWEG)/;
  const QTY=/(\d{1,3}(?:\s?[.,]\s?\d{1,3})?)\s*(KG|STK|ST|STCK|STÜCK)?\.?\s*[x×*X]\s*(\d{1,4}\s?[.,]\s?\d{2})/i;
  /* Überlappung zweier Fotos desselben Bons entfernen */
  function join(pages){
    return pages.reduce((a,b)=>{let cut=0;for(let k=Math.min(25,a.length,b.length);k>1&&!cut;k--){const x=a.slice(-k),y=b.slice(0,k);if(x.reduce((s,l,i)=>s+near(norm(l),norm(y[i])),0)/k>.72)cut=k}return a.concat(b.slice(cut))})
  }
  /* mem: gelernte Zuordnungen [{raw,name,cat}], stores: eigene Läden, today: JJJJ-MM-TT */
  function parse(pages,{mem=[],stores=[],today}){
    const L=join(pages.map(p=>p.map(l=>fixnum(l.trim())).filter(l=>l.length>1))),U=L.map(l=>l.toUpperCase());
    let store='';const top=U.slice(0,10).join('\n'),all=U.join('\n');
    for(const t of[top,all]){if(store)break;store=(SHOPS.find(([,r])=>r.test(t))||[''])[0]||(t===top&&/NETTO/.test(t)?'Netto':'')||stores.find(s=>s.length>3&&norm(t).includes(norm(s)))||''}
    let date=null;for(const l of L){const m=l.match(/(\d{2})[.,]\s?(\d{2})[.,]\s?(20\d{2}|\d{2})(?!\d)/);if(!m)continue;const y=m[3].length===2?'20'+m[3]:m[3],d=y+'-'+m[2]+'-'+m[1];if(+m[2]>0&&+m[2]<13&&+m[1]>0&&+m[1]<32&&d<=today&&+y>=+today.slice(0,4)-3){date=d;break}}
    const items=[];let sum=null,wait=null;
    for(let n=0;n<L.length;n++){
      const l=L[n],u=U[n];
      if(end.test(u)){let m=l.match(PRICE);if(!m&&L[n+1])m=L[n+1].match(/^\D{0,6}\d{1,4}\s?[.,]\s?\d{2}\D*$/)&&L[n+1].match(PRICE);if(m){sum=val(m);break}if(items.length)break;continue}
      if(skip.test(u)&&!pf.test(u))continue;
      const q=l.match(QTY),m=l.match(PRICE);
      /* reine Mengenzeile: gehört zum Artikel davor oder danach, der rechnerisch passt */
      if(q&&norm(l.slice(0,q.index)).length<3&&!(m&&m.index>q.index+q[0].length-1&&norm(l.slice(q.index+q[0].length,m.index).replace(/EUR|KG|\/|STK/gi,'')).length>2)){
        const Q={q:dec(q[1]),kg:/KG/i.test(l)||/[.,]\s?\d{3}/.test(q[1]),t:Math.round(dec(q[1])*dec(q[3])*100)},p=items.at(-1);
        if(p&&!p.fix&&Math.abs(p.price-Q.t)<=2){p.qty=Q.q;p.unit=Q.kg?'kg':'Stück';p.fix=true}else wait=Q;continue
      }
      if(!m)continue;
      const c=val(m);let name=l.slice(0,m.index);
      if(pf.test(u)){
        /* Pfand als eigene Position; Anzahl aus dem aufgedruckten Einzelpfand, z. B. "PFAND 0,25 EURO 0,50" = 2 Stück */
        const e=name.match(/(\d)\s?[.,]\s?(\d{2})(?!\d)/),one=e?+e[1]*100+ +e[2]:0,k=one?Math.abs(c)/one:0,ok=Number.isInteger(k)&&k>0&&k<200;
        if(c)items.push({name:c<0?'Pfandrückgabe':'Pfand',cat:'Pfand',qty:ok?k:1,unit:'Stück',price:c,fix:ok});continue
      }
      if(rab.test(u)||c<0){const p=items.findLast(i=>i.cat!=='Pfand'),d=-Math.abs(c);if(p&&p.price+d>=0)p.price+=d;else if(c)items.push({name:'Rabatt',cat:'Sonstiges',qty:1,unit:'Stück',price:d,fix:true});continue}
      let qty=1,unit='Stück',fix=false;
      if(q&&q.index>2){const t=dec(q[1])*dec(q[3])*100;if(Math.abs(t-c)<=2){qty=dec(q[1]);if(/KG/i.test(q[0]))unit='kg';name=l.slice(0,q.index);fix=true}}
      else{const r=name.match(/(\d{1,3}[.,]\d{2})\s*[x×*X]\s*(\d{1,2})\s*$/);if(r&&Math.abs(dec(r[1])*100*+r[2]-c)<=2){qty=+r[2];name=name.slice(0,r.index);fix=true}}
      if(!fix){const r=name.match(/^\s*(\d{1,2})\s?[xX×]\s+(?=\p{L})/u);if(r){qty=+r[1];name=name.slice(r[0].length);fix=true}}
      if(wait){if(Math.abs(wait.t-c)<=2){qty=wait.q;unit=wait.kg?'kg':'Stück';fix=true}wait=null}
      name=name.replace(/^[\s\W\d]*(?=\p{L})/u,'').replace(/^\p{L}\s+(?=\p{L}{3})/u,'').replace(/[\s\-–—=:;.,_|~*'"]+$/,'').replace(/\s{2,}/g,' ').trim();
      if((name.match(/\p{L}/gu)||[]).length<2)continue;
      const raw=norm(name);let hit=null,best=.8;for(const x of mem){const s=x.raw===raw?1:near(x.raw,raw);if(s>best){best=s;hit=x}}
      items.push({name:hit?hit.name:nice(name),cat:hit?hit.cat:cat(name),qty:qty>0?qty:1,unit,price:c,raw,fix})
    }
    return{store,date,sum,items:items.map(({fix,...i})=>i)}
  }
  /* Schatten und Grauschleier entfernen: jeder Punkt relativ zur Helligkeit seiner Umgebung */
  async function clean(file,{crop=true,soft=false,width=1400}={}){
    const b=await createImageBitmap(file,{imageOrientation:'from-image'}),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});
    /* Bon im Bild finden: hellste zusammenhängende Spalte je Zeile, grob gerastert */
    let P=null;
    if(crop){
      const gw=100,gh=Math.max(20,Math.round(b.height/b.width*gw)),k=4;c.width=gw*k;c.height=gh*k;x.drawImage(b,0,0,c.width,c.height);
      const d=x.getImageData(0,0,c.width,c.height).data,g=new Uint8Array(gw*gh);
      for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++){const o=(y*c.width+i)*4,v=d[o]*.3+d[o+1]*.59+d[o+2]*.11,n=(y>>2)*gw+(i>>2);if(v>g[n])g[n]=v}
      const H=new Float64Array(256);for(const v of g)H[v]++;let T=0,best=0,sA=0,wA=0,all=0;H.forEach((n,v)=>all+=n*v);let lo=0,hi=0;
      for(let t=0;t<256;t++){wA+=H[t];sA+=t*H[t];const wB=g.length-wA;if(!wA||!wB)continue;const a=sA/wA,e=(all-sA)/wB,q=wA*wB*(a-e)**2;if(q>best){best=q;T=t;lo=a;hi=e}}
      if(hi-lo>35){
        const row=[];for(let y=0;y<gh;y++){let r=null,a=-1,gap=0;for(let i=0;i<=gw;i++){const on=i<gw&&g[y*gw+i]>T;if(on){if(a<0)a=i;gap=0}else if(a>=0&&(++gap>3||i===gw)){const e=i-gap+1;if(!r||e-a>r[1]-r[0])r=[a,e];a=-1;gap=0}}row.push(r)}
        const wd=row.map(r=>r?r[1]-r[0]:0),m=[...wd].sort((a,e)=>a-e)[Math.floor(gh*.7)],ok=row.map((r,y)=>wd[y]>m*.7?r:null),y0=ok.findIndex(Boolean),y1=ok.findLastIndex(Boolean);
        if(m>15&&y1-y0>8){const xs=ok.filter(Boolean);P={ok,gw,gh,y0,y1,x0:Math.min(...xs.map(r=>r[0])),x1:Math.max(...xs.map(r=>r[1]))}}
      }
    }
    const u=b.width/100,v=P?b.height/P.gh:0,sx=P?P.x0*u:0,sy=P?P.y0*v:0,sw=P?(P.x1-P.x0)*u:b.width,sh=P?(P.y1+1-P.y0)*v:b.height;
    const k=Math.min(width/sw,Math.sqrt(9e6/(sw*sh)),3),w=Math.round(sw*k),h=Math.round(sh*k);
    c.width=w;c.height=h;x.imageSmoothingQuality='high';x.drawImage(b,sx,sy,sw,sh,0,0,w,h);b.close();
    const im=x.getImageData(0,0,w,h),d=im.data,W=w+1,I=new Float64Array(W*(h+1)),g=new Uint8Array(w*h);
    for(let y=0;y<h;y++){let s=0;for(let i=0;i<w;i++){const o=(y*w+i)*4,v=d[o]*.3+d[o+1]*.59+d[o+2]*.11;g[y*w+i]=v;s+=v;I[(y+1)*W+i+1]=I[y*W+i+1]+s}}
    const box=(y,i,r)=>{const a=Math.max(0,y-r),e=Math.min(h,y+r+1),l=Math.max(0,i-r),t=Math.min(w,i+r+1);return(I[e*W+t]-I[a*W+t]-I[e*W+l]+I[a*W+l])/((e-a)*(t-l))};
    const r=Math.round(w/28),gain=soft?330:560;
    for(let y=0;y<h;y++){
      const q=P&&P.ok[Math.min(P.gh-1,Math.floor((sy+y/k)/v))],L=q?((q[0]+1.5)*u-sx)*k:P?w:0,E=q?((q[1]-1.5)*u-sx)*k:P?0:w;
      for(let i=0;i<w;i++){const o=(y*w+i)*4,z=i<L||i>E?255:Math.max(0,Math.min(255,((soft?box(y,i,2):g[y*w+i])/(box(y,i,r)||1)-(soft?.42:.5))*gain));d[o]=d[o+1]=d[o+2]=z;d[o+3]=255}
    }
    x.putImageData(im,0,0);return c
  }
  /* Punktzahl: stimmt die Summe, ist das Ergebnis sicher richtig gelesen */
  const gap=d=>d.sum==null?Infinity:Math.abs(d.sum-d.items.reduce((a,i)=>a+i.price,0));
  const score=d=>(d.items.length&&gap(d)===0?1000:0)+d.items.length*2+(d.sum!=null?10:0)+(d.store?4:0)+(d.conf||0)/5+(d.date?1:0);
  let W=null,onp=()=>{};
  const lib=()=>window.Tesseract?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';s.onload=ok;s.onerror=()=>{s.remove();no({code:'offline'})};document.head.append(s)});
  async function read(files,opts,progress){
    onp=progress;await lib();
    if(!W){W=(async()=>{const w=await Tesseract.createWorker('deu',1,{logger:m=>onp(m)});await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',user_defined_dpi:'220'});return w})();W.catch(()=>{W=null})}
    const w=await W,t0=Date.now();let best=null;
    /* Passt die Summe nicht, mit anderer Bildaufbereitung noch einmal lesen und das beste Ergebnis nehmen */
    for(const[t,cfg]of[{},{soft:true},{crop:false}].entries()){
      const pages=[];let conf=100;
      for(let i=0;i<files.length;i++){onp({status:'foto',n:i+1,of:files.length,try:t});const{data}=await w.recognize(await clean(files[i],cfg),{rotateAuto:true});pages.push(data.text.split('\n'));conf=Math.min(conf,data.confidence)}
      const d={...parse(pages,opts),text:pages,pass:t,conf};if(!best||score(d)>score(best))best=d;if(score(best)>=1000||Date.now()-t0>12000*files.length)break
    }
    /* lieber um ein neues Foto bitten als Kauderwelsch eintragen */
    if(best.conf<35||(best.sum==null&&!best.store&&!best.date))best.items=[];
    return best
  }
  return{read,parse,norm,clean}
})();
if(typeof module!=='undefined')module.exports=Bon;
