// Clever AI · Hypothesis 2 — shared engine: tracking, signup form, in-browser pre-send scanner.
{
const C = Object.assign({endpoint:'',leadEndpoint:'',posthogKey:'',posthogHost:'https://us.i.posthog.com',calendarUrl:'',debug:true}, window.CG_CONFIG||{});
const V = document.body.dataset.variant || 'hub';
const S = {
  get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- attribution ----------
const qs = new URLSearchParams(location.search);
const attr = S.get('cg_attr',{});
['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ref'].forEach(k=>{const v=qs.get(k);if(v)attr[k]=v.slice(0,120)});
S.set('cg_attr',attr);
let sid = S.get('cg_sid',null);
if(!sid){sid=Math.random().toString(36).slice(2,10);S.set('cg_sid',sid)}

// ---------- tracking ----------
const phQ = [];
if(C.posthogKey){
  const s=document.createElement('script');
  s.async=true;s.src=C.posthogHost.replace('.i.posthog','-assets.i.posthog')+'/static/array.js';
  s.onload=()=>{try{posthog.init(C.posthogKey,{api_host:C.posthogHost,persistence:'localStorage'});phQ.splice(0).forEach(([e,p])=>posthog.capture(e,p))}catch(x){}};
  document.head.appendChild(s);
}
function track(ev,props={}){
  const e={ev,variant:V,ts:new Date().toISOString(),sid,...attr,...props};
  const log=S.get('cg_log',[]);log.push(e);S.set('cg_log',log.slice(-800));
  if(window.posthog&&posthog.capture)posthog.capture(ev,e);else if(C.posthogKey)phQ.push([ev,e]);
  if(C.endpoint){try{navigator.sendBeacon(C.endpoint,JSON.stringify(e))}catch(x){}}
  if(C.debug)console.debug('[cg]',ev,e);
  document.dispatchEvent(new CustomEvent('cg:track',{detail:e}));
}
if(V!=='hub'){
  track('page_view',{path:location.pathname,referrer:(document.referrer.split('/')[2]||'')});
  const marks=[25,50,75,100],hit=new Set();
  addEventListener('scroll',()=>{
    const h=document.documentElement,p=Math.round((h.scrollTop+innerHeight)/h.scrollHeight*100);
    marks.forEach(m=>{if(p>=m&&!hit.has(m)){hit.add(m);track('scroll',{depth:m})}});
  },{passive:true});
  setTimeout(()=>track('engaged',{seconds:30}),30000);
  setTimeout(()=>track('engaged',{seconds:90}),90000);
  const io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting){track('section_view',{section:x.target.dataset.sec});io.unobserve(x.target)}}),{threshold:.4});
  document.querySelectorAll('[data-sec]').forEach(el=>io.observe(el));
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-cta]');if(el)track('cta_click',{cta:el.dataset.cta})});

// ---------- signup form ----------
const FREE=['gmail.com','googlemail.com','yahoo.com','hotmail.com','outlook.com','live.com','icloud.com','me.com','aol.com','proton.me','protonmail.com','gmx.com','gmx.de','mail.ru','yandex.ru','yandex.com','zoho.com','hey.com'];
const DISP=['mailinator.com','guerrillamail.com','10minutemail.com','tempmail.com','temp-mail.org','yopmail.com','trashmail.com','sharklasers.com','getnada.com','dispostable.com'];
document.querySelectorAll('form[data-cg-form]').forEach(f=>{
  let started=false;
  f.addEventListener('input',()=>{if(!started){started=true;track('form_start')}});
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    const d=Object.fromEntries(new FormData(f));
    const err=f.querySelector('.f-err');
    const email=(d.email||'').trim().toLowerCase(),dom=email.split('@')[1]||'';
    if(!/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email)){err.textContent='Enter a valid work email.';return}
    if(FREE.includes(dom)||DISP.includes(dom)){err.textContent='Please use your work email: this beta is for teams at companies with 100+ people.';track('form_reject',{reason:'personal_email'});return}
    if(!d.size){err.textContent='Pick your company size.';return}
    err.textContent='';
    const qualified=d.size!=='1-99';
    const lead={...d,email,domain:dom,qualified,variant:V,...attr,sid,ts:new Date().toISOString(),demo:S.get('cg_demo_'+V,null)};
    track('signup',{domain:dom,size:d.size,role:d.role||'',volume:d.volume||'',qualified});
    const leads=S.get('cg_leads',[]);leads.push(lead);S.set('cg_leads',leads.slice(-200));
    const btn=f.querySelector('button[type=submit]');if(btn){btn.disabled=true;btn.textContent='Sending…'}
    if(C.leadEndpoint){try{await fetch(C.leadEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(lead)})}catch(x){}}
    const ok=document.createElement('div');ok.className='f-ok';
    ok.innerHTML=qualified
      ? `<h3>You're on the design-partner list.</h3><p>We'll reply from a real person within one business day and run your first batch with you on a call.</p>`+
        (C.calendarUrl?`<a class="btn acc" data-cta="book_call" href="${esc(C.calendarUrl)}" target="_blank" rel="noopener">Pick a 15-minute slot now</a>`:'')
      : `<h3>Thanks — noted.</h3><p>This beta is focused on teams at companies with 100+ people. We'll email you when self-serve opens.</p>`;
    if(!C.leadEndpoint){const n=document.createElement('p');n.className='f-note';n.textContent='Preview mode: no lead endpoint is configured, so this signup was saved in this browser only.';ok.appendChild(n)}
    f.replaceWith(ok);
  });
});

// ---------- CSV + scanner engine ----------
function parseCSV(t){
  const first=t.split(/\r?\n/)[0]||'';
  const dl=[',',';','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[];let r=[],f='',q=false;
  for(let i=0;i<t.length;i++){
    const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;
    else if(c===dl){r.push(f);f=''}
    else if(c==='\n'){r.push(f);rows.push(r);r=[];f=''}
    else if(c!=='\r')f+=c;
  }
  if(f||r.length){r.push(f);rows.push(r)}
  return rows.filter(x=>x.some(v=>v.trim()));
}
function detectCols(h){
  const l=h.map(x=>String(x).toLowerCase().trim());
  const f=(...res)=>{for(const re of res){const i=l.findIndex(x=>re.test(x));if(i>-1)return i}return -1};
  return{
    email:f(/^e-?mail$/,/e-?mail/),phone:f(/phone|mobile|tel/),
    name:f(/^(full.?)?name$/,/first/,/name/),title:f(/^(job.?)?title$/,/position|job/),
    company:f(/company|account|organi[sz]ation/),
    verified:f(/verif/,/last.?(seen|checked|updated)/,/title.?(date|updated|changed)/),
    status:f(/opt.?out|unsub|dnc|consent/,/status/)
  };
}
const ROLE=/^(info|sales|admin|support|hello|contact|team|office|marketing|noreply|no-reply|billing|hr|jobs|careers)@/;
const DEF_RULES={dupes:'block',role:'review',free:'review',phone:'review',stale:'review',staleDays:90};
function scan(table,suppText,rules){
  const R=Object.assign({},DEF_RULES,rules||{});
  const [h,...body]=table;const c=detectCols(h);
  const sup=new Set(),supDom=new Set(),supPh=new Set();
  (suppText||'').split(/[\n,;]+/).forEach(t=>{
    t=t.trim().toLowerCase();if(!t)return;
    if(t.includes('@')&&!t.startsWith('@'))sup.add(t);
    else if(!/[a-z]/.test(t)){const d=t.replace(/\D/g,'');if(d.length>=7)supPh.add(d.slice(-10))}
    else supDom.add(t.replace(/^@/,''));
  });
  const seen=new Map(),now=Date.now();
  const rows=body.map((r,i)=>{
    const g=k=>c[k]>-1?String(r[c[k]]??'').trim():'';
    const em=g('email').toLowerCase(),ph=g('phone'),dom=em.split('@')[1]||'',why=[];
    const add=(sev,label)=>{if(sev&&sev!=='off')why.push({sev,label})};
    if(!em&&!ph)add('block','No email or phone');
    if(em){
      if(!/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(em))add('block','Invalid email');
      else{
        if(sup.has(em))add('block','On internal DNC list');
        else if(supDom.has(dom))add('block','Domain suppressed');
        if(DISP.includes(dom))add('block','Disposable domain');
        if(ROLE.test(em))add(R.role,'Role inbox');
        if(FREE.includes(dom))add(R.free,'Personal address');
        if(seen.has(em))add(R.dupes,'Duplicate of row '+seen.get(em));else seen.set(em,i+2);
      }
    }
    if(ph){const d=ph.replace(/\D/g,'');if(supPh.has(d.slice(-10)))add('block','Phone on DNC list');if(d.length<10||d.length>15)add(R.phone,'Malformed phone')}
    const st=g('status');
    if(/opt.?out|unsub|dnc|stop|do.?not|revoked/i.test(st))add('block','Opted out');
    const v=g('verified');
    if(v){const t=Date.parse(v);if(!isNaN(t)){const days=Math.round((now-t)/864e5);if(days>R.staleDays)add(R.stale,'Title unverified '+days+'d')}}
    const status=why.some(w=>w.sev==='block')?'block':why.some(w=>w.sev==='review')?'review':'pass';
    return{i:i+2,name:g('name'),company:g('company'),title:g('title'),email:em,phone:ph,status,why,raw:r};
  });
  const n={pass:0,review:0,block:0};rows.forEach(o=>n[o.status]++);
  return{rows,n,header:h,cols:c};
}

// Synthetic sample batch — fictional people and companies, dates relative to today.
function ymd(daysAgo){const t=new Date();t.setDate(t.getDate()-daysAgo);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')}
function sampleTable(){
  const R=[
    ['Priya Raman','VP Revenue Operations','Northpeak Logistics','priya.raman@northpeaklogistics.com','+1 415 555 0134',12,'active'],
    ['Marcus Oduya','Director of Sales','Corvid Analytics','m.oduya@corvidanalytics.com','+1 312 555 0110',20,'active'],
    ['Elena Brandt','Head of Procurement','Halvorsen Freight','elena.brandt@halvorsenfreight.com','+1 646 555 0172',214,'active'],
    ['Tom Whitaker','IT Manager','Pinecrest Homes','info@pinecresthomes.com','+1 512 555 0199',30,'active'],
    ['Dana Whitfield','COO','Meridian Supply Co','dana.whitfield@@meridiansupply.com','+1 303 555 0121',8,'active'],
    ['Sofia Lindqvist','VP Marketing','Arcwell Systems','sofia@arcwellsystems.com','+1 206 555 0163',41,'opted out'],
    ['Raj Patel','Sales Ops Manager','Tessaract Health','raj.patel@tessaracthealth.com','+1 617 555 0148',15,'active'],
    ['Raj Patel','Sales Ops Manager','Tessaract Health','raj.patel@tessaracthealth.com','+1 617 555 0148',15,'active'],
    ['Grace Kim','Director, Field Ops','Lumen Grid Energy','grace.kim@lumengridenergy.com','+1 713 555 0137',22,'active'],
    ['Leo Marchetti','Procurement Lead','Lumen Grid Energy','leo.m@lumengridenergy.com','+1 713 555 0152',19,'active'],
    ['Hannah Cole','CFO','Oakhurst Capital','hannah.cole.cfo@gmail.com','+1 917 555 0180',35,'active'],
    ['Victor Nunez','Head of Growth','Brightline Dental Group','victor@mailinator.com','+1 480 555 0115',5,'active'],
    ['Amara Osei','RevOps Lead','Northpeak Logistics','amara.osei@northpeaklogistics.com','555-01',27,'active'],
    ['Jonas Weber','VP Sales EMEA','Halvorsen Freight','jonas.weber@halvorsenfreight.com','+49 30 5550 1188',301,'active'],
    ['Chloe Martin','Marketing Director','Pinecrest Homes','chloe.martin@pinecresthomes.com','+1 312 555 0187',44,'active'],
    ['Ben Adler','Head of Partnerships','Corvid Analytics','ben.adler@corvidanalytics.com','+1 312 555 0126',9,'active'],
    ['Isabel Duarte','VP Operations','Meridian Supply Co','isabel.duarte@meridiansupply.com','+1 303 555 0144',133,'active'],
    ['Kwame Mensah','Director of IT','Tessaract Health','kwame.mensah@tessaracthealth.com','+1 617 555 0191',18,'unsubscribed'],
    ['Olivia Grant','Chief Revenue Officer','Arcwell Systems','olivia.grant@arcwellsystems.com','+1 206 555 0170',11,'active'],
    ['Noah Fischer','Sales Engineer','Brightline Dental Group','sales@brightlinedental.com','+1 480 555 0102',26,'active'],
    ['Mia Rossi','Head of Customer Success','Oakhurst Capital','mia.rossi@oakhurstcapital.com','+1 917 555 0158',97,'active'],
    ['Ethan Brooks','VP Engineering','Northpeak Logistics','ethan.brooks@northpeaklogistics.com','+1 415 555 0177',6,'active'],
    ['Lucia Herrera','Procurement Manager','Halvorsen Freight','lucia.herrera@halvorsenfreight.com','',14,'active'],
    ['Sam Taylor','Director, Sales Ops','Arcwell Systems','sam.taylor@arcwellsystems.com','+1 206 555 0109',3,'active'],
    ['Aisha Rahman','VP Finance','Meridian Supply Co','aisha.rahman@meridiansupply.com','+1 303 555 0166',189,'active'],
    ['Daniel Ross','Head of RevOps','Corvid Analytics','daniel.ross@corvidanalytics.com','+1 312 555 0138',24,'active'],
    ['Yuki Tanaka','Regional Sales Director','Tessaract Health','yuki.tanaka@tessaracthealth.com','+1 617 555 0129',33,'active'],
    ['Peter Novak','Operations Lead','Pinecrest Homes','peter.novak@pinecresthomes.com','+1 512 555 0145',16,'active'],
    ['Fatima Zahra','VP Customer Experience','Brightline Dental Group','fatima.zahra@brightlinedental.com','+1 480 555 0193',58,'active'],
    ['Owen Price','Director of Purchasing','Oakhurst Capital','owen.price@oakhurstcapital.com','+1 917 555 0117',21,'active']
  ];
  return [['name','title','company','email','phone','title_verified','status'],...R.map(r=>[r[0],r[1],r[2],r[3],r[4],ymd(r[5]),r[6]])];
}
const SAMPLE_DNC='m.oduya@corvidanalytics.com\n+1 312 555 0187\nlumengridenergy.com';

let scId=0;
function mountScanner(el,opts={}){
  const id='sc'+(++scId);
  const st={table:sampleTable(),src:'sample-auto',label:'Synthetic sample batch',dnc:SAMPLE_DNC,rules:opts.rules||{},filter:'all',res:null,ran:new Set(),max:opts.max||200};
  el.classList.add('sc');
  el.innerHTML=`
  <div class="sc-top">
    <div class="sc-src"><span class="sc-k">Batch</span> <b id="${id}-lbl"></b></div>
    <div class="sc-act">
      <button type="button" class="btn sm" data-a="sample">Sample batch</button>
      <label class="btn sm" for="${id}-file">Upload your CSV</label>
      <input type="file" id="${id}-file" accept=".csv,text/csv,text/plain" hidden>
      <button type="button" class="btn sm" data-a="dnc" aria-expanded="false" aria-controls="${id}-dncw">DNC list</button>
    </div>
  </div>
  <div class="sc-dnc" id="${id}-dncw" hidden>
    <label for="${id}-dnc">Internal DNC / STOP list: emails, phone numbers or whole domains, one per line</label>
    <textarea id="${id}-dnc" rows="4" spellcheck="false"></textarea>
  </div>
  <div class="sc-sum">
    <div class="sc-n pass"><b id="${id}-np">0</b><span>clear to send</span></div>
    <div class="sc-n review"><b id="${id}-nr">0</b><span>held for review</span></div>
    <div class="sc-n block"><b id="${id}-nb">0</b><span>blocked</span></div>
    <div class="sc-bar" aria-hidden="true"><i class="pass"></i><i class="review"></i><i class="block"></i></div>
  </div>
  <div class="sc-tabs" role="tablist">
    ${['all','block','review','pass'].map(k=>`<button type="button" role="tab" data-f="${k}" aria-selected="${k==='all'}">${{all:'All',block:'Blocked',review:'Review',pass:'Clear'}[k]}</button>`).join('')}
  </div>
  <div class="sc-list" id="${id}-list" aria-live="polite"></div>
  <div class="sc-foot">
    <span>Runs in your browser. Your file never leaves this page.</span>
    <button type="button" class="btn sm acc" data-a="copy">Copy clean list</button>
  </div>`;
  const $=s=>el.querySelector(s);
  const dncT=$('#'+id+'-dnc');dncT.value=st.dnc;
  function draw(animate){
    const r=st.res,tot=r.rows.length||1;
    $('#'+id+'-lbl').textContent=st.label+' · '+r.rows.length+' contacts';
    $('#'+id+'-np').textContent=r.n.pass;$('#'+id+'-nr').textContent=r.n.review;$('#'+id+'-nb').textContent=r.n.block;
    const bars=el.querySelectorAll('.sc-bar i');['pass','review','block'].forEach((k,j)=>bars[j].style.width=(r.n[k]/tot*100)+'%');
    const list=r.rows.filter(x=>st.filter==='all'||x.status===st.filter);
    const shown=list.slice(0,st.max);
    $('#'+id+'-list').innerHTML=shown.map((x,j)=>`
      <div class="sc-row ${x.status}${animate?' in':''}" style="--d:${Math.min(j,40)*28}ms">
        <span class="sc-st">${{pass:'Clear',review:'Review',block:'Blocked'}[x.status]}</span>
        <span class="sc-who"><b>${esc(x.name||'—')}</b><small>${esc([x.title,x.company].filter(Boolean).join(' · '))}</small></span>
        <span class="sc-em">${esc(x.email||x.phone||'—')}</span>
        <span class="sc-why">${x.why.map(w=>`<em class="${w.sev}">${esc(w.label)}</em>`).join('')}</span>
      </div>`).join('')+(list.length>st.max?`<p class="sc-more">Showing ${st.max} of ${list.length}.</p>`:'')+(list.length?'':`<p class="sc-more">Nothing in this group.</p>`);
  }
  function run(animate=true){
    st.res=scan(st.table,dncT.value,st.rules);
    draw(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
    const key=st.src+':'+st.res.rows.length;
    if(!st.ran.has(key)&&opts.track!==false&&st.src!=='sample-auto'){st.ran.add(key);
      track('demo_run',{source:st.src,rows:st.res.rows.length,blocked:st.res.n.block,review:st.res.n.review});
      S.set('cg_demo_'+V,{source:st.src,rows:st.res.rows.length,blocked:st.res.n.block,review:st.res.n.review});
    }
    opts.onResult&&opts.onResult(st.res);
    return st.res;
  }
  el.addEventListener('click',e=>{
    const a=e.target.closest('[data-a]');const f=e.target.closest('[data-f]');
    if(f){st.filter=f.dataset.f;el.querySelectorAll('[data-f]').forEach(b=>b.setAttribute('aria-selected',b===f));draw(false);track('demo_filter',{filter:st.filter});return}
    if(!a)return;
    if(a.dataset.a==='sample'){st.table=sampleTable();st.src='sample';st.label='Synthetic sample batch';run()}
    if(a.dataset.a==='dnc'){const w=$('#'+id+'-dncw');w.hidden=!w.hidden;a.setAttribute('aria-expanded',!w.hidden);if(!w.hidden)dncT.focus()}
    if(a.dataset.a==='copy'){
      const r=st.res,q=v=>/[",;\n]/.test(v)?'"'+String(v).replace(/"/g,'""')+'"':v;
      const csv=[r.header,...r.rows.filter(x=>x.status==='pass').map(x=>x.raw)].map(row=>row.map(q).join(',')).join('\n');
      const done=t=>{a.textContent=t;setTimeout(()=>a.textContent='Copy clean list',1800)};
      try{navigator.clipboard.writeText(csv).then(()=>done('Copied '+r.n.pass+' rows'),()=>done('Copy blocked by browser'))}catch(x){done('Copy blocked by browser')}
      track('demo_copy',{rows:r.n.pass});
    }
  });
  let tm;dncT.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(()=>{run(false);track('demo_dnc_edit')},350)});
  $('#'+id+'-file').addEventListener('change',e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>8e6){$('#'+id+'-lbl').textContent='File too large: keep it under 8 MB';return}
    const rd=new FileReader();
    rd.onload=()=>{const t=parseCSV(String(rd.result));
      if(t.length<2){$('#'+id+'-lbl').textContent='Could not read rows from that file';track('demo_upload_fail');return}
      st.table=t.slice(0,20001);st.src='upload';st.label=file.name;st.filter='all';
      el.querySelectorAll('[data-f]').forEach(b=>b.setAttribute('aria-selected',b.dataset.f==='all'));
      run();};
    rd.readAsText(file);e.target.value='';
  });
  return{run,setRules(r){st.rules=r;return run(false)},state:st};
}

window.CG={track,attr,variant:V,config:C,S,esc,scan,parseCSV,sampleTable,mountScanner,SAMPLE_DNC};
document.querySelectorAll('[data-scanner]').forEach(el=>{const s=mountScanner(el);s.run(false)});
}
