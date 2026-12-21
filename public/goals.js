// Isolated, deterministic store simulation. No writes or marketplace credentials.
const select = selector => document.querySelector(selector);
const money = x => '$' + x.toLocaleString('en-US');
const steps = ['Weekly goal','Connect','Store audit','Listing fix','Demand','Printify','MCP audit','Tuesday','Wednesday','Next steps'];
let state;
const historyStack = [];
function restart() {
  state = {step:0, goal:1000, floor:30, fixed:false, launched:false, guide:false, price:false};
  historyStack.length = 0;
  render();
}
function advance(patch = {}) {
  historyStack.push(state);
  state = {...state, ...patch, step:state.step + 1};
  render();
}
function item(id,title,info) {
  const src = id === 'sage' ? 'sage-mountain.svg' : '/media/folder-sample-catalog/images/' + id + '.jpg';
  return '<div class="item"><img alt="" src="'+src+'"><div><b>'+title+'</b><p>'+info+'</p></div></div>';
}
const note = text => '<div class="output">'+text+'</div>';
function render() {
  const {step,goal,floor,fixed,launched,guide,price} = state;
  const total = launched ? 31 : 30;
  const passing = 10 + Number(fixed) + Number(launched) + Number(price);
  const revenue = step >= 8 ? 320 : step === 7 ? 120 : 0;
  const nextPrice = Math.max(28, Math.ceil(19 / (1 - floor/100)));
  const margin = (100*(1-19/nextPrice)).toFixed(1);
  const remaining = goal - revenue;
  const day = step < 7 ? 'Monday' : step === 7 ? 'Tuesday' : 'Wednesday';
  select('nav').innerHTML = steps.map((s,i)=>'<p class="'+(i===step?'active':'')+'">'+(i<step?'✓ ':'')+s+'</p>').join('');
  const advice = [
    'Last week you made $800. A $1,000 week would mean 25% growth. Choose your target and minimum margin after production and fees.',
    'You control the connection. Reading these sample listings gives me no permission to edit them.',
    'First, fix discovery. Hold off on ads for loss-making products. Then look for searches with no matches.',
    'I can propose changes. Only the listing you approve will change.',
    'A search gap suggests an idea. You decide whether the sketch belongs in your collection.',
    'Publishing is limited to Etsy. Your eBay and Amazon listings stay as they are.',
    'I’ll keep tracking this and check in every day.',
    'I’ll track conversion and repeat sizing questions. I won’t change the listing without your approval.',
    'Sales improved. Two days of data can’t tell us why. I’m still watching margin and conversion.',
    'Tomorrow I’ll check '+(price?'whether the Wildflower Tee still sells at its new price':'the unresolved price issue')+' and how often shoppers ask about fit.'
  ];
  select('aside').innerHTML = '<div><small>Weekly revenue</small><strong>'+money(revenue)+' / '+money(goal)+'</strong><progress value="'+revenue+'" max="'+goal+'"></progress><p>Margin floor · '+floor+'%'+(revenue?' <br>Week to date · 35%':'')+'</p>'+
    (step>=2?'<hr><p>'+total+' products · '+passing+' pass<br>'+(total-passing)+' need attention</p>':'')+'</div><div><small>Your sales partner</small>'+advice[step]+'</div>';
  const screen = (title,body,button,action=()=>advance(),skip='')=>{
    select('section').innerHTML = '<article><small>'+day+' &nbsp; / &nbsp; '+(step===7||step===8?'Daily check-in':steps[step])+'</small><h1>'+title+'</h1>'+body+
      '<div class="line">'+(button?'<button class="primary" id="next">'+button+'</button>':'')+(skip?'<button id="skip">'+skip+'</button>':'')+'</div></article>'+(step?'<button id="back">← Back and undo</button>':'');
    if(button) select('#next').onclick = action;
    if(skip) select('#skip').onclick = ()=>advance();
    if(step) select('#back').onclick = ()=>{state=historyStack.pop(); render();};
  };
  switch(step) {
    case 0:
      screen('What would make this a good week?',`<img class="hero" src="illustrations-soft/hero.png" alt=""><p>One shop. Thirty products. Set the goal you want Prospr to work towards.</p>
      <form class="line"><label>Weekly sales ($)<input required type="number" id="target" min="801" max="10000" value="${goal}"></label>
      <label>Minimum margin (%)<input required type="number" id="floor" min="10" max="35" value="${floor}"></label></form>
      <p>Sample week · 7 days starting Tuesday. Set a margin floor of 10–35%.</p>`,'Set my goal',()=>{
        if(select('form').reportValidity()) advance({goal:select('#target').valueAsNumber,floor:select('#floor').valueAsNumber});
      }); break;
    case 1:
      screen('Connect your sample shop','<img class="hero" src="illustrations-soft/folder.png" alt=""><p>Sources include a web page, a local folder or Etsy. This walkthrough uses a sample Etsy shop.</p>'+note('Selerate Studio · 30 tees and jeans<br>Read-only access for the audit.'),'Connect demo Etsy and audit'); break;
    case 2:
      screen('20 of 30 listings need attention','<p>Checked against store principles and Etsy, eBay and Amazon listing rules. To close the '+money(goal-800)+' gap, start with what shoppers can find and what you keep.</p>'+
        item('jeans-02','Straight jeans · Wrong category','Filed under T-shirts. Shoppers filtering for jeans could miss these.')+
        item('tee-08','Wildflower Tee · Price check T16','$18 − $17 production − $2 fees = $1 loss. Hold ads.')+
        item('tee-07','Artwork · Rights check T3','Licence missing from the file. Leave for seller review.')+
        '<p>Start with the Flame Tee. Its title and tags can be fixed from your product notes.</p>','Review proposed fix'); break;
    case 3:
      screen('A clearer listing for the Flame Tee', item('tee-03','Before · 4 tags','🔥🔥 BEST SHIRT EVER!!! SUPER SOFT 🔥🔥')+
        note('<b>Flame Graphic Tee · Unisex Cotton Crew Neck</b><br>100% combed cotton. Wash cold inside out. Tumble dry low.')+
        '<details><summary>Review 13 proposed tags</summary>flame tee, graphic tee, unisex t-shirt, cotton tshirt, casual wear, streetwear, summer shirt, soft tee, crew neck, everyday tee, printed shirt, flame print, cotton top</details><p>Title T1 · Fabric T6 · Care T8 · Search T14</p>',
        'Approve listing fix',()=>advance({fixed:true}),'Leave unchanged'); break;
    case 4:
      screen('What are shoppers missing?','<p>'+passing+' listings pass. '+(total-passing)+' need attention.</p>'+item('jeans-01','Best seller · Indigo Jeans','People already buy this style.')+note('Etsy search · “sage green mountain tee”<br><b>0 matching products in your shop</b>')+'<p>Try your existing mountain sketch on a sage green tee. Previewing a draft won’t publish it.</p>','Prepare a Printify draft'); break;
    case 5:
      screen('Sage Mountain Tee','<img class="hero" src="sage-mountain.svg" alt="Sage Mountain Tee"><p>Printify preview · S to 2XL<br>Made to order · $32</p>'+note('Etsy only · Draft ready for your approval')+'<p>In this sample week the tee receives an order only if published.</p>','Approve Etsy publication',()=>advance({launched:true}),'Keep draft'); break;
    case 6:
      screen('Same store, another client','<p>Claude Desktop · Simulated MCP session</p>'+note('“Check my store again.”<br>→ review_all<br><b>'+total+' products · '+passing+' pass · '+(total-passing)+' need attention</b>')+'<p>No changes applied. Daily check-ins are ready.</p>','See Tuesday’s check-in'); break;
    case 7:
      screen('More visits. Still three orders.',note('Comparable day · 120 visits / 3 orders · 2.5%<br>Tuesday · 180 visits / 3 orders · 1.7%')+
        item(launched?'sage':'tee-03',launched?'Sage Mountain Tee · $32':'Flame Tee order · $32',launched?'Review Printify fulfilment.':'Pack in studio.')+
        item('jeans-01','Indigo Jeans · $48','Ship from studio. Another order adds $40.')+
        '<p>Buyers keep asking how these jeans fit. I’ve drafted a guide from your measurements.</p>'+note('Indigo Jeans · Size 32<br>Waist 32 in · Inseam 31 in · Slim fit'),
        'Approve size guide',()=>advance({guide:true}),'Keep for review'); break;
    case 8:
      screen('Five orders on Wednesday', '<p>Size guide '+(guide?'approved':'pending')+'. Today’s 200 visits generated 5 orders, or 2.5%. That’s $200 more.</p>'+note(money(remaining)+' left · '+money(Math.ceil(remaining/5))+' per day over the next 5 days')+
        item('tee-08','Wildflower Tee · $18 → '+money(nextPrice),'At $19 in costs and fees, the proposed price gives a '+margin+'% margin, above your '+floor+'% floor.')+
        '<p>Check demand tomorrow before deciding whether to increase ad spend.</p>','Approve new price',()=>advance({price:true}),'Hold price'); break;
    case 9:
      screen('Tomorrow’s check-in is ready',note('Weekly sales · $320 of '+money(goal)+'<br>Week-to-date margin · 35%')+
        '<p>Flame Tee · '+(fixed?'Updated':'Pending')+'<br>Sage Mountain Tee · '+(launched?'Published to sample Etsy':'Draft')+'<br>Size guide · '+(guide?'Added':'Pending')+'<br>Wildflower Tee · '+(price?money(nextPrice):'$18 unchanged')+'</p><p>Artwork rights still need your judgment. No advertising or real store changes were made.</p>','Replay demo',restart);
  }
}
select('#restart').onclick = restart;
restart();
