// Krok 1: z exportu Open Food Facts vybere použitelné produkty (platný kód, název, kalorie, živiny).
// node tools/foods-extract.mjs en.openfoodfacts.org.products.csv.gz produkty.tsv
import fs from 'fs'; import zlib from 'zlib';
import { COUNTRY, chainsOf } from './foods-chains.mjs';
const [,,src,dst]=process.argv;
const ean=c=>{c=c.replace(/\D/g,'').replace(/^0+/,'');if(c.length<6||c.length>14)return null;
  if(c.length===14)return null; const code=c.length<=8?c.padStart(8,'0'):c.padStart(13,'0');
  let s=0;const d=[...code].reverse();for(let i=1;i<d.length;i++)s+=+d[i]*(i%2?3:1);return (10-s%10)%10===+d[0]?code:null;};
const part=(a,k,max,d=1)=>{const v=num(a[H[k]]);return v!=null&&v>=0&&v<=max+0.2?+v.toFixed(d):''}; // podrobná živina, nesmysly ven
const st={total:0,badcode:0,noname:0,nokcal:0,nomacro:0,range:0,incons:0,kjfix:0,ok:0};
const cc={};
const out=fs.createWriteStream(dst);
const num=v=>v===''||v===undefined?null:(+v);
let H,rest=null,bad=0;
const clean=s=>(s||'').replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&#0?39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/[\u0000-\u001f\u200b-\u200f\ufeff]/g,' ').replace(/\s+/g,' ').trim();
function line(l){
  const a=l.split('\t');
  if(!H){H={};a.forEach((n,i)=>H[n]=i);return;}
  st.total++;
  if(a.length<100){bad++;return;}
  const code=ean(a[H.code]);if(!code){st.badcode++;return;}
  const name=clean(a[H.product_name]||a[H.abbreviated_product_name]||a[H.generic_name]).slice(0,90);
  if(name.length<2){st.noname++;return;}
  let k=num(a[H['energy-kcal_100g']]);const e=num(a[H.energy_100g]);if(k==null&&e!=null)k=e/4.184;
  if(k==null){st.nokcal++;return;}
  let p=num(a[H.proteins_100g]),c=num(a[H.carbohydrates_100g]),f=num(a[H.fat_100g]);
  if(p==null&&c==null&&f==null||[p,c,f].filter(x=>x==null).length>1){st.nomacro++;return;}
  p??=0;c??=0;f??=0;
  if([p,c,f].some(x=>!(x>=0&&x<=100))||p+c+f>106||!(k>=0)){st.range++;return;}
  const est=4*p+4*c+9*f;
  if(est>25&&k/est>3.5&&k/est<4.8){k/=4.184;st.kjfix++;}
  if(k>930){st.range++;return;}
  const cat=(a[H.categories_en]||'').toLowerCase();
  const alc=/alcohol|beer|wine|spirit|liquor|vodka|whisk|rum|gin|cider/.test(cat), sweet=/sweetener|gum|candies|confection|sugar-free|fib|dietary|sweet/.test(cat);
  if((k>est*1.45+45&&!alc)||(k<est*0.55-25&&!sweet)){st.incons++;return;}
  const q=x=>{const v=num(a[H[x]]);return v>0&&v<20000?+v.toFixed(1):''};
  const ct=(a[H.countries_tags]||'').split(',').map(x=>x.replace(/^en:/,''));for(const x of ct)cc[x]=(cc[x]||0)+1;
  const cs=[...new Set(ct.map(x=>COUNTRY[x]).filter(Boolean))].join(',');
  const ns=(a[H.nutriscore_grade]||'');
  st.ok++;
  out.write([code,name,clean((a[H.brands]||'').split(',')[0]).slice(0,40),q('product_quantity'),q('serving_quantity'),+k.toFixed(0),+p.toFixed(1),+c.toFixed(1),+f.toFixed(1),/^[a-e]$/.test(ns)?ns:'',cs,num(a[H.unique_scans_n])||0,+(num(a[H.completeness])||0).toFixed(2),(a[H.main_category_en]||'').slice(0,40),...(({own,sold})=>[own,sold])(chainsOf(a[H.brands],a[H.stores],cs.split(','),code)),clean(a[H.categories_en]).slice(0,300),
    (/\/(front_[a-z]{2}\.\d+)\.\d+\.jpg$/.exec(a[H.image_url]||'')?.[1]||'').slice(6),part(a,'saturated-fat_100g',f),part(a,'sugars_100g',c),part(a,'fiber_100g',100),part(a,'salt_100g',100,2)].join('\t')+'\n');
}
const s=fs.createReadStream(src,{highWaterMark:1<<20}).pipe(zlib.createGunzip({chunkSize:1<<20}));
for await(const ch of s){
  const b=rest?Buffer.concat([rest,ch]):ch;let i=0,j;
  while((j=b.indexOf(10,i))>=0){line(b.toString('utf8',i,j));i=j+1;}
  rest=i<b.length?Buffer.from(b.subarray(i)):null;
  if(out.writableNeedDrain)await new Promise(r=>out.once('drain',r));
}
if(rest)line(rest.toString('utf8'));
await new Promise(r=>out.end(r));
console.log(st,'shortrows',bad);
console.log(Object.entries(cc).sort((a,b)=>b[1]-a[1]).slice(0,45).map(x=>x.join(':')).join(' '));
