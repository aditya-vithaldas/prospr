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
function artboard(id,label,second){
  const pic=k=>'<img class="print" src="'+art[k]+'" alt="'+k+' graphic tee">';
  return '<aside class="art '+id+(second?' stack':'')+'">'+pic(id)+(second?pic(second):'')+'<div class="stamp">'+label+'</div></aside>';
}
function show(kicker,title,body,visual,actions=[],tail=''){
  main.innerHTML='<section class="copy"><div class="by">'+kicker+'</div><h1>'+title+'</h1>'+body+'<div class="actions"></div>'+tail+'</section>'+visual;
  for(const [text,fn,page] of actions){
    const button=document.createElement('button');
    button.textContent=text;
    button.onclick=fn;
    if(page)button.dataset.page=page;
    main.querySelector('.actions').append(button);
  }
}
function details(label,html){
  return '<details><summary>'+label+'</summary><div class="scroll">'+html+'</div></details>';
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
  const [id,before,after,tag]=group[0];
  show('Etsy · Sample 1 of '+count,'“'+before+'” becomes', '<p><b>'+after+'</b></p><p>+ Tag “'+tag+'”</p>',
    artboard(id,'Titles & tags only'),
    [['Approve '+count+' edits →',()=>first?move('approved',{approved:58}):move('feed',{extra:43})],
    [first?'Return to plan':'Decide later',()=>move(first?'plan':'feed')]],
    details('Inspect all '+count+' edits','<table><tr><th>ID</th><th>Before</th><th>Proposed title</th><th>Tag</th></tr>'+rows+'</table>'));
}
const stock=[['First Light · M',9,3],['Pine · L',10,2],['Breakers · XL',8,2],['First Light · L',18,3],['Pine · M',16,2],['Breakers · M',10,1]];
const ideas=['Alpine sunrise','Quiet pine','Coastal wave'];
function render(){
  clearInterval(timer);
  window.scrollTo(0,0);
  el('back').hidden=!past.length;
  const {page,approved,extra,brief,stock:prepared}=state;
  switch(page){
    case 'start': {
      show('You · Selerate Studio','<span id="prompt" class="prompt" style="font-size:1em"></span>','<span class="source">Etsy + eBay · 240 listings attached</span>',artboard('sunrise','Your catalogue','pine'),[['Send goal ↑',()=>move('plan')]]);
      main.querySelector('.actions button').id='send';
      let n=1;
      el('prompt').textContent=goal[0];
      timer=setInterval(()=>{
        el('prompt').textContent=goal.slice(0,++n);
        if(n>=goal.length)clearInterval(timer);
      },42);
      break;
    }
    case 'plan':
      show('$40,000 → $50,000 · 30% margin floor','58 listings are hard to find.',
        '<p>Match titles and tags to shopper searches.</p><span class="metric">+$2,400–$3,200 estimated</span>',
        artboard('sunrise','Potential lift · 6–8%','wave'),
        [['Review 58 edits →',()=>move('first')],['Monitor only',()=>move('feed')]],
        details('Other opportunities','<p>32 pricing or availability gaps · 3–5%<br>12 requested variants · 4–6%<br>24 missing fit details · 2–4%</p>Estimates use last quarter’s revenue. Groups overlap.'));
      break;
    case 'first':batch(58);break;
    case 'approved':
      show('Etsy · Titles and tags only','58 edits approved.','<p>I’ll track sales and margin daily.</p>',artboard('pine','Queued ✓'),[['Return at mid-quarter →',()=>move('feed')]]);
      break;
    case 'feed':{
      const items=[
        ['more','Review 43',extra,'43 more search fixes.','Similar gaps in your titles and tags.'],
        ['ideas','Explore ideas',brief,'Oversized tees are trending.','Three of your designs could work in a new cut.'],
        ['stock','Review stock',prepared,'Six variants are running low.','Less than 12 days of stock left.']
      ];
      const next=items.find(r=>!r[2]);
      const tail='<div class="links">'+items.filter(r=>r!==next).map(([k,t,done])=>'<button data-page="'+k+'" '+(done?'disabled':'')+'>'+(done?({more:'43 queued',ideas:brief,stock:'111 units drafted'})[k]+' ✓':t+' ↗')+'</button>').join('')+'</div>';
      const pace='<aside class="art progress"><span>Mid-quarter · Sales up 8% vs last quarter to date</span><b>$21,600</b><span>of $50,000 · 35% margin</span><div class="track"><div></div></div><strong>$3,400 behind pace</strong></aside>';
      show(approved?'36 of 58 applied · 22 queued':'Monitoring · 58 edits on hold',next?next[3]:'You’re all set.',
        '<p>'+(next?next[4]:'No purchase orders sent.')+'</p>',
        next && next[0]==='ideas'?artboard('pine','eBay searches ↑ 50%'):next && next[0]==='stock'?artboard('wave','Stock alert'):pace,
        next?[[next[1]+' →',()=>move(next[0]),next[0]]]:[['See tomorrow’s watchlist →',()=>move('end')]],tail);
      main.querySelectorAll('.links button').forEach(b=>b.onclick=()=>move(b.dataset.page));
      break;
    }
    case 'more':batch(43);break;
    case 'ideas':
      show('eBay · 80 → 120 searches in a week','Quiet pine. Oversized fit.',
        '<p>At $40, keep costs under $28 for a 30% margin.</p>',artboard('pine','New cut · Sample art'),
        [['Prepare sourcing brief →',()=>move('feed',{brief:main.querySelector('input:checked').value})],['Decide later',()=>move('feed')]],
        details('Compare designs','<div class="choices">'+ideas.map((v,i)=>'<label><input type="radio" name="choice" value="'+v+'" '+(i===1?'checked':'')+'>'+v+'</label>').join('')+'</div>'));
      main.querySelectorAll('input').forEach((r,i)=>r.onchange=()=>{
        main.querySelector('h1').textContent=r.value+'. Oversized fit.';
        main.querySelector('aside').outerHTML=artboard(designs[i][0],'New cut · Sample art');
      });
      break;
    case 'stock':
      show('Six variants · 14 days of cover','Top up by 111 shirts?',
        '<p>71 left. You’re selling 13 a day.</p>',artboard('wave','Draft only','sunrise'),
        [['Prepare restock draft →',()=>move('feed',{stock:true})],['Decide later',()=>move('feed')]],
        details('See quantities','<table><tr><th>Variant</th><th>Left</th><th>Sales/day</th><th>Days left</th><th>Top up</th></tr>'+stock.map(([name,q,s])=>'<tr><td>'+name+'</td><td>'+q+'</td><td>'+s+'</td><td>'+q/s+'</td><td>+'+(14*s-q)+'</td></tr>').join('')+'</table>'));
      break;
    case 'end':
      show('Tomorrow · Prospr','You design. I’ll keep watch.',
        '<p>I’ll flag margin risks, stock gaps and new searches.</p>',artboard(designs[ideas.indexOf(brief)][0],brief+' · Brief ready'),[['Replay',restart]]);
  }
}
el('back').onclick=()=>{state=past.pop();render();};
el('reset').onclick=restart;
restart();
