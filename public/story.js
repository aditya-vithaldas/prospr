// One guided conversation. All shop data and decisions stay in this tab.
const main = document.querySelector('main');
const $ = id => document.getElementById(id);
const photos = {sun:'/media/folder-sample-catalog/images/tee-01.jpg',pine:'/media/folder-sample-catalog/images/tee-09.jpg'};
const opening = 'I want to grow weekly sales from $800 to $1,000 and keep a 30% margin. Here’s where you can pick up my products.';
let timer;
function compose() {
  clearInterval(timer);
  $('back').hidden = true;
  main.innerHTML = `<div class="by">You · Selerate Studio</div>
    <div class="composer"><div class="prompt" id="prompt"></div>
    <div class="row"><span class="chip"><img src="logo.svg" alt="">Selerate Studio · Etsy + eBay</span>
    <button id="send" style="margin-left:auto;background:#2456d9;color:white">Send ↑</button></div></div>
    <div class="mini">Connected catalogue &nbsp; · &nbsp; Read access only</div>`;
  let n = 1;
  $('prompt').textContent = opening[0];
  timer = setInterval(()=>{
    $('prompt').textContent = opening.slice(0,++n);
    if(n>=opening.length) clearInterval(timer);
  },45);
  $('send').onclick = ()=>{clearInterval(timer); go(1);};
}
$('reset').onclick = compose;
compose();
const photo = (key,large=false) => `<img class="${large?'large':''}" src="${photos[key]}" alt="${key==='sun'?'White mountain sunrise tee':'Forest green pine tee'}">`;
const panel = content => '<div class="panel">'+content+'</div>';
const row = (key,title,body,large=false)=>`<div class="row">${photo(key,large)}<div><b>${title}</b><p>${body}</p></div></div>`;
const note = text => '<div class="note">'+text+'</div>';
const safe = value => {
  const el=document.createElement('span');
  el.textContent=value;
  return el.innerHTML;
};
let step=0;
let first='Mountain Sunrise Tee';
let second='Forest Green Tree Shirt';
let guide=false;
function go(index) {
  clearInterval(timer);
  step=index;
  if(!index){
    first='Mountain Sunrise Tee';
    second='Forest Green Tree Shirt';
    guide=false;
    compose();
    return;
  }
  $('back').hidden=false;
  const show=(reply,agent,title,body,action)=>{
    main.innerHTML=(reply?'<div class="reply">'+reply+'</div>':'')+
      '<div class="by">Prospr &nbsp; / &nbsp; '+agent+'</div><h1>'+title+'</h1>'+body+
      '<div class="actions"><button id="next">'+action+'</button></div>';
    $('next').onclick=()=>go(step+1);
    window.scrollTo(0,0);
  };
  switch(index){
    case 1:
      show('Weekly goal · $1,000 in sales · 30% minimum margin','Monday · Etsy + eBay',
        'I have your products. Two takes on the same hike.',
        panel(row('sun','First Light','Mountain sunrise on white · 12 in stock',true)+row('pine','Pine','Tiny tree on forest green · 18 in stock',true))+
        '<p>30 adult tees at $40 each. You need 25 sales to hit your goal. Let me check what buyers are looking for.</p>','Check both shops');
      break;
    case 2:
      show('What are people looking for?','Investigating · Last 7 days','I found two searches your shop couldn’t answer.',
        panel('<div class="row"><div><b>Catalogue</b><p>Compared photos, titles, tags and sizes</p></div><strong>30 tees</strong></div><div class="row"><div><b>Etsy · Searches with no matches</b><p>“mountain sunrise tee” · 24 searches<br>“forest green tree shirt” · 16 searches</p></div><strong>40 searches</strong></div><div class="row"><div><b>eBay · Buyer messages</b><p>Requests for a size you don’t stock</p></div><strong>6 buyers</strong></div>')+
        '<p>Start with the designs you already have. I’ve held off on ad spend.</p>','Show me the first search');
      break;
    case 3:
      show('Why didn’t they find it?','Etsy · 24 searches · No matches','“mountain sunrise tee”',
        panel(row('sun','Listed as “First Light”','Your drawing shows the sunrise. Your tags say “outdoors”, “hiking” and “graphic shirt”. Neither “mountain” nor “sunrise” appears.',true))+
        note('Keep the design. Put the words shoppers use in the title.'),'Show the second search');
      break;
    case 4:
      show('And the pine design?','Etsy · 16 searches · No matches','“forest green tree shirt”',
        panel(row('pine','Listed as “Shirt”','Colour · Missing<br>Motif · Missing<br>Sizes · Adult S–2XL',true))+
        note('The photo shows the little pine. The listing gives shoppers no way to filter by colour or motif.'),'Prepare both edits');
      break;
    case 5:
      show('Let me keep the name of my drawing.','Etsy only · Awaiting approval','What would you like to call them?',
        panel(`<div class="row">${photo('sun')}<div><label>First Light →<input id="sun" maxlength="100" required aria-label="Sunrise listing title"></label><button class="mini" id="keep">+ Keep “First Light”</button></div></div>
        <div class="row">${photo('pine')}<div><label>Shirt →<input id="pine" maxlength="100" required aria-label="Pine listing title"></label><small>Colour → Forest green · Motif → Pine tree</small></div></div>`)+
        '<p class="mini" id="status">No changes yet. Prices, sizes and eBay stay as they are.</p>','Approve both Etsy edits');
      $('sun').value=first;
      $('pine').value=second;
      $('keep').onclick=()=>{
        if(!$('sun').value.includes('First Light')) $('sun').value=$('sun').value.slice(0,86)+' | First Light';
        $('sun').focus();
      };
      $('next').onclick=()=>{
        const a=$('sun').value.trim(), b=$('pine').value.trim();
        if(!a||!b){$('status').textContent='Enter both titles before approving.';return;}
        first=a; second=b; go(6);
      };
      break;
    case 6: {
      const match=(words,text)=>words.every(w=>text.toLowerCase().includes(w));
      const sun=match(['mountain','sunrise','tee'],first);
      const pine=match(['shirt'],second);
      show('Approved for Etsy only.','Applied · Sample shop','I ran the same searches again.',
        panel(row('sun',safe(first),'“mountain sunrise tee” · '+(sun?'1 preview match':'No exact match'))+
        row('pine',safe(second),'“forest green tree shirt” · '+(pine?'1 preview match':'No exact match')))+
        '<p>These are catalogue preview results. Actual traffic and orders are still to come.</p>','What’s happening on eBay?');
      break;
    }
    case 7:
      show('Show me the buyer messages.','eBay · 6 buyers','They want the pine tee in youth sizes.',
        panel(row('pine','“Do you make this for kids?”','18 adult tees · No youth stock',true))+
        note('An adult small won’t solve this. I’ll leave the sizes alone and price a separate youth version.'),'Check costs before we make anything');
      break;
    case 8:
      show('Get me a cost estimate first.','Monday evening · Monitoring on','I’ll keep tracking this and check in every day.',
        panel('<b>Watch</b><p>Visits, orders, stock and margin against your $1,000 goal.</p><b>Prepare</b><p>A youth tee estimate and any listing changes worth considering.</p><b>Ask first</b><p>Only you can approve a listing change or new production.</p>'),'Tuesday evening →');
      break;
    case 9:
      show('','Tuesday · Daily check-in','More visits. Still three orders.',
        panel('<div class="row"><div>Comparable day</div><b>120 visits · 3 orders · 2.5%</b></div><div class="row"><div>Tuesday</div><b>180 visits · 3 orders · 1.7%</b></div>')+
        note('Two Sunrise tees and one Pine sold. <b>$120 of $1,000</b> at a 35% margin.')+
        '<p>I’m seeing the same question about fit. I’ve checked the measurements in your notes.</p>','Show the sizing questions');
      break;
    case 10:
      show('What’s confusing buyers?','Etsy · From your product notes','“How wide is the medium?”',
        panel('<b>Proposed adult size guide · Both designs</b><p>Chest width, measured flat from seam to seam.</p><div class="row"><b>S · 18″</b><b>M · 20″</b><b>L · 22″</b><b>XL · 24″</b><b>2XL · 26″</b></div>')+
        '<p>After your decision, I’ll monitor repeat questions and the share of visits that turn into orders.</p>','Approve adult size guide');
      selectChoice('Hold for now');
      break;
    case 11:
      show(guide?'Size guide approved and applied to both Etsy listings.':'Size guide still in draft.','Wednesday · Daily check-in','Five orders from 200 visits.',
        note('Conversion is back to 2.5%. It’s too early to say why.')+
        panel(row('sun','3 Sunrise sold · 7 left','$120 today')+row('pine','2 Pine sold · 15 left','$80 today'))+
        '<p><b>$320 of $1,000 · 35% margin.</b> $680 left over five days. The youth tee estimate just came in.</p>','Review youth tee estimate');
      break;
    case 12:
      show('Can we make it at a 30% margin?','Youth Pine · Estimate only','We’re a dollar over your limit.',
        panel(row('pine','Proposed price · $30','Production and fees · $22<br>Estimated margin · $8 / $30 = 26.7%',true))+
        note('At $21 all in, you’d keep $9. That’s your 30% minimum. No youth listing has been created.'),'Request a quote at $21 or less');
      break;
    case 13:
      show('Get a better quote. Don’t place an order.','Thursday · Next check-in scheduled','Back to your sketchbook.',
        panel(row('sun','First Light','Watching search matches and fit questions.')+row('pine','Pine','Watching for a youth quote at $21 or less. No production approved.'))+
        '<p>You decide which trends to follow and what to draw next. I’ll bring you the next decision.</p>','Replay the story');
      $('next').onclick=()=>go(0);
  }
}
function selectChoice(label){
  const hold=document.createElement('button');
  hold.textContent=label;
  $('next').after(hold);
  hold.onclick=()=>{guide=false;go(11);};
  $('next').onclick=()=>{guide=true;go(11);};
}
$('back').onclick=()=>go(step-1);
$('reset').onclick=()=>go(0);
