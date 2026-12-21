// Fixed illustrative data. No requests to marketplace or agent APIs.
const main = document.querySelector('main');
const el = id => document.getElementById(id);
const art = {
  sunrise:'/media/folder-sample-catalog/images/tee-01.jpg',
  pine:'/media/folder-sample-catalog/images/tee-09.jpg',
  wave:'/media/folder-sample-catalog/images/tee-05.jpg'
};
const designs = [
  ['sunrise','First Light','Mountain Sunrise Tee | First Light','mountain sunrise'],
  ['pine','Shirt','Forest Green Tree Shirt','pine tree'],
  ['wave','Breakers','Ocean Wave Tee | Breakers','ocean wave']
];
const goal='I want to grow revenue by 25% this quarter without compromising margins.';
let state, timer;
const past=[];
function restart(){
  past.length=0;
  state={page:'start',approved:0,extra:0,brief:'',stock:false};
  render();
}
function move(page,patch={}){
  past.push(state);
  state={...state,page,...patch};
  render();
}
function show(kicker,title,body,actions=[]){
  main.innerHTML='<div class="by">'+kicker+'</div><h1 class="heroTitle">'+title+'</h1>'+body;
  const bar=document.createElement('div');
  bar.className='actions';
  for(const [text,fn] of actions){
    const button=document.createElement('button');
    button.textContent=text;
    button.onclick=fn;
    bar.append(button);
  }
  main.append(bar);
}
const panel = s => '<div class="panel">'+s+'</div>';
const note = s => '<div class="note">'+s+'</div>';
const faces = '<div class="portraits">'+Object.values(art).map(src=>'<img alt="" src="'+src+'">').join('')+'</div>';
function samples(group){
  return group.slice(0,2).map(([id,before,after,tag])=>
    `<div class="listing"><img src="${art[id]}" alt=""><div><small>${before} →</small><b>${after}</b><small>Add tag · ${tag}</small></div></div>`).join('');
}
function batch(count){
  const first=count===58;
  const start=first?1:59;
  const group=first?designs:[
    ['wave','Breakers','Ocean Wave Tee | Breakers','ocean wave'],
    ['sunrise','Trail Series','Mountain Sunrise T-Shirt | Trail Series','mountain graphic'],
    ['pine','Woodland','Pine Tree T-Shirt | Woodland','forest tee']
  ];
  const rows=Array.from({length:count},(_,i)=>{
    const [,before,after,tag]=group[i%group.length];
    return '<tr><td>#'+(start+i)+'</td><td>'+before+'</td><td>'+after+'</td><td>'+tag+'</td></tr>';
  }).join('');
  show('Prospr · Etsy only · Sample variants',count+' listings, one decision.',
    panel(samples(group))+
    '<details><summary>Inspect all '+count+' variant edits</summary><div class="scroll"><table><tr><th>ID</th><th>Before</th><th>Proposed title</th><th>Tag</th></tr>'+rows+'</table></div></details>'+
    note('Titles and tags only. No price changes, ad spend or purchase orders.'),
    [['Approve '+count+' edits',()=>first?move('approved',{approved:58}):move('feed',{extra:43})],
     [first?'Return to plan':'Decide later',()=>move(first?'plan':'feed')]]);
}
function entry(title,detail,action,page,done){
  return `<div class="entry"><div><b>${title}</b><small>${detail}</small></div><button data-page="${page}" ${done?'disabled':''}>${action}</button></div>`;
}
const stock=[['First Light · M',9,3],['Pine · L',10,2],['Breakers · XL',8,2],['First Light · L',18,3],['Pine · M',16,2],['Breakers · M',10,1]];
function render(){
  clearInterval(timer);
  window.scrollTo(0,0);
  el('back').hidden=!past.length;
  const {page,approved,extra,brief,stock:prepared}=state;
  switch(page){
    case 'start': {
      main.innerHTML='<div class="by">You · Selerate Studio</div><div class="composer"><div id="prompt" class="prompt"></div><div class="row">'+faces+'<span class="source">Etsy + eBay · 240 listings</span><button class="send" id="send">Send ↑</button></div></div><p class="mini">Last quarter · $40,000 revenue &nbsp; / &nbsp; 30% margin after costs and fees</p>';
      let n=1;
      el('prompt').textContent=goal[0];
      timer=setInterval(()=>{
        el('prompt').textContent=goal.slice(0,++n);
        if(n>=goal.length)clearInterval(timer);
      },48);
      el('send').onclick=()=>move('plan');
      break;
    }
    case 'plan':{
      const data=[[58,'Search visibility','Missing terms in titles and tags','6–8%'],[32,'Pricing and availability','Price gaps and unavailable sizes','3–5%'],[12,'High-demand variants','New requests for existing designs','4–6%'],[24,'Conversion','Missing measurements and fit details','2–4%']];
      show('Prospr · 240 listings checked','$10,000 to close. Start with search.',
        '<p>$40,000 last quarter → <b>$50,000 target</b> · Keep margin at or above 30%</p>'+
        panel('<small>Listings &nbsp; / &nbsp; Opportunity &nbsp; / &nbsp; Estimated revenue lift</small>'+data.map(([n,t,d,l])=>`<div class="opportunity"><b>${n}</b><div>${t}<small>${d}</small></div><strong>+${l}</strong></div>`).join(''))+
        '<div class="mini">Illustrative estimates vs last quarter. Groups overlap. Don’t add the ranges.</div>'+
        note('Search alone could add $2,400–$3,200 without buying stock or cutting prices.'),
        [['Review 58 edits',()=>move('first')],['Monitor only',()=>move('feed')]]);
      break;
    }
    case 'first':batch(58);break;
    case 'approved':
      show('Prospr · Monday','58 edits approved for Etsy.',
        panel('<b>Queued for publication</b><p>I’ll apply the titles and tags in batches, then watch search traffic, orders and margin.</p><small>Pricing, new variants and paid promotion stay on hold.</small>')+
        note('I’ll keep tracking this and check in every day.'),[['Return at mid-quarter →',()=>move('feed')]]);
      break;
    case 'feed':{
      const ready=extra && brief && prepared;
      show('Prospr · Mid-quarter check-in',ready?'Your next moves are ready.':'Revenue is up 8%. You’re behind pace.',
        panel('<div class="row"><div><b>$21,600 of $50,000</b></div><strong class="good">35% margin</strong></div><div class="track"><div></div></div><small>$20,000 at this point last quarter · $25,000 pace · $3,400 gap</small>')+
        '<div class="mini">'+(approved?'36 of 58 edits applied · 22 queued':'Monitoring only · Original 58 edits on hold')+' · Sales reflect all activity.</div>'+
        entry(extra?'43 additional edits approved':'43 more listings could be easier to find',extra?'Queued separately for Etsy.':'Similar title and tag gaps across three designs.',extra?'Queued':'Review 43','more',extra)+
        entry(brief?'Sourcing brief · '+brief:'Oversized tees are picking up',brief?'Saved for cost review. No order placed.':'Three design directions based on eBay searches.',brief?'Brief ready':'Explore ideas','ideas',brief)+
        entry(prepared?'Restock draft · '+stock.reduce((sum,[,q,s])=>sum+14*s-q,0)+' units':'Six bestsellers have under 12 days left',prepared?'Waiting for your review. Nothing sent.':'Check quantities before stock runs low.',prepared?'Draft ready':'Review stock','stock',prepared),
        ready?[['See tomorrow’s watchlist',()=>move('end')]]:[]);
      main.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>move(b.dataset.page));
      break;
    }
    case 'more':batch(43);break;
    case 'ideas':
      show('Prospr · Sourcing signal · eBay','Which idea should I cost first?',
        '<p>Searches for oversized graphic tees rose from <b>80 to 120</b> over two comparable weeks. Your current shirts are regular fit.</p>'+
        '<div class="ideas">'+designs.map(([id],i)=>`<label><img alt="" src="${art[id]}"><input type="radio" name="choice" value="${['Alpine sunrise','Quiet pine','Coastal wave'][i]}" ${i===0?'checked':''}><span>${['Alpine sunrise','Quiet pine','Coastal wave'][i]}</span></label>`).join('')+'</div>'+
        note('New oversized cut · $40 target price · $28 maximum total cost to protect 30% margin.'),
        [['Prepare sourcing brief',()=>move('feed',{brief:main.querySelector('input:checked').value})],['Decide later',()=>move('feed')]]);
      break;
    case 'stock':
      show('Prospr · Inventory forecast','Six variants could run out soon.',
        panel('<table><tr><th>Variant</th><th>Left</th><th>Sales/day</th><th>Days left</th><th>Top up</th></tr>'+stock.map(([name,q,s])=>`<tr><td>${name}</td><td>${q}</td><td>${s}</td><td>${q/s}</td><td>+${14*s-q}</td></tr>`).join('')+'</table>')+
        '<p>Draft a 14-day supply at current sales rates. No purchase will be sent.</p>',
        [['Prepare restock draft',()=>move('feed',{stock:true})],['Decide later',()=>move('feed')]]);
      break;
    case 'end':
      show('Prospr · Next check-in tomorrow','You pick the next design. I’ll keep watch.',
        panel('<div class="row">'+faces+'<div><b>'+brief+' · Oversized fit</b><p>Brief ready. I’ll flag costs above $28.</p></div></div>')+
        note('I’ll check the remaining edits, margin and stock. Your replenishment draft is waiting. No purchase orders have been sent.'),[['Replay',restart]]);
  }
}
el('back').onclick=()=>{state=past.pop();render();};
el('reset').onclick=restart;
restart();
