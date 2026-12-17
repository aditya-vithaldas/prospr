import json
def chart(sizes):
    base={"XS":(17,26),"S":(18,27),"M":(20,28),"L":(22,29),"XL":(24,30),"2XL":(26,31),"3XL":(28,32)}
    return {"unit":"in","rows":[{"size":s,"chest":base[s][0],"length":base[s][1]} for s in sizes if s in base]}
def jchart(waists):
    return {"unit":"in","rows":[{"size":f"{w}x32","waist":w,"inseam":32} for w in waists]}
TEE_TAGS=["graphic tee","unisex t-shirt","cotton tshirt","gift for him","gift for her","casual wear","streetwear","summer shirt","soft tee","crew neck","everyday tee","minimalist tee","printed shirt"]
items=[]
def tee(i,**kw):
    d=dict(id=f"tee-{i:02d}",productType="t-shirt",currency="USD",brand="Selerate Studio",department="unisex",
           sizes=["S","M","L","XL","2XL"],material="100% combed ring-spun cotton",weight="4.2 oz",fit="Unisex regular fit",
           care="Machine wash cold inside out, tumble dry low, do not iron on print",printMethod="screen print",
           madeBy="me",licensed=True,graphic=True,stock=40,cost=9.5)
    d.update(kw); d["images"]=[f"images/{d['id']}.jpg"]
    if "sizeChart" not in d and d.get("sizes"): d["sizeChart"]=chart(d["sizes"])
    for k,v in list(d.items()):
        if v is None: del d[k]
    items.append(d)
def jeans(i,**kw):
    d=dict(id=f"jeans-{i:02d}",productType="jeans",currency="USD",brand="Selerate Denim",department="mens",
           sizes=["28","30","32","34","36"],material="98% cotton, 2% elastane, 12 oz denim",weight="12 oz",
           care="Wash cold inside out with like colours, hang dry",madeBy="production_partner",licensed=True,graphic=False,
           processingDays=3,cost=24)
    d.update(kw); d["images"]=[f"images/{d['id']}.jpg"]
    if "sizeChart" not in d and d.get("sizes"): d["sizeChart"]=jchart([int(s) for s in d["sizes"] if s.isdigit()])
    for k,v in list(d.items()):
        if v is None: del d[k]
    items.append(d)

# ---------- T-SHIRTS (18) ----------
tee(1,title="Mountain Sunrise Graphic T-Shirt, Unisex Hiking Tee, Soft Cotton Outdoor Shirt",
    description="A soft, breathable tee printed with a retro mountain sunrise in warm orange and teal. Screen printed by hand in small batches, so the ink stays crisp wash after wash.",
    colors=["White"],price=28,tags=TEE_TAGS[:6]+["hiking shirt","mountain tee","outdoor gift","nature lover","camping shirt","adventure tee","retro sunset"],
    imagePrompt="a white crew-neck t-shirt with a retro mountain sunrise graphic in orange and teal, laid flat",plantedFlaws=[])
tee(2,title="Minimalist Black Essential T-Shirt, Unisex Heavyweight Crew Neck Tee",graphic=False,
    description="Our everyday heavyweight tee. A clean, structured crew neck that holds its shape, with a slightly boxy cut.",
    colors=["Black"],price=24,weight="6.1 oz",tags=["black tshirt","blank tee","heavyweight tee","basic tshirt","plain t-shirt","crew neck","unisex shirt","everyday tee","minimalist","boxy tee","wardrobe basic","gift for him","layering tee"],
    imagePrompt="a plain black heavyweight crew-neck t-shirt, no print, laid flat",plantedFlaws=[])
tee(3,title="🔥🔥 BEST SHIRT EVER!!! SUPER SOFT 🔥🔥",
    description="best shirt. buy now!!",colors=["Red"],price=22,
    tags=TEE_TAGS,imagePrompt="a bright red t-shirt with a bold white flame graphic on the chest",
    plantedFlaws=["emoji and all caps in title","title missing 'T-Shirt' and any searchable keywords","thin description"])
tee(4,title="Coffee First Funny Graphic T-Shirt, Coffee Lover Gift Tee",
    description="For anyone who can't talk before the first cup. Hand-lettered 'Coffee First' design on a soft heather tee.",
    colors=["Heather Grey"],price=26,material=None,weight=None,
    tags=TEE_TAGS[:5]+["coffee shirt","coffee lover","funny tee","barista gift","morning person","caffeine tee","mom gift","dad gift"],
    imagePrompt="a heather grey t-shirt with hand-lettered 'COFFEE FIRST' text and a small coffee cup illustration",
    plantedFlaws=["material missing","weight missing"])
tee(5,title="Vintage Wave Surf T-Shirt, Beach Graphic Tee",
    description="A faded Japanese-style wave print on a garment-dyed tee with a lived-in feel.",
    colors=["Midnight Ocean Dream"],price=30,sizeChart=None,
    tags=TEE_TAGS[:6]+["surf shirt","beach tee","wave print","ocean lover","japanese wave","vacation shirt","summer gift"],
    imagePrompt="a navy blue t-shirt with a faded japanese-style great wave print",
    plantedFlaws=["no size chart","fancy colour name instead of plain colour (navy)"])
tee(6,title="Cute Cat Astronaut T-Shirt, Space Cat Kids Tee",department="kids",sizes=["2T","3T","4T","5T"],sizeChart={"unit":"in","rows":[{"size":"2T","chest":12,"length":15},{"size":"3T","chest":13,"length":16},{"size":"4T","chest":14,"length":17},{"size":"5T","chest":15,"length":18}]},
    description="A cartoon cat floating in space in a tiny astronaut suit. Kid-safe water-based inks, tagless collar.",
    colors=["Light Blue"],price=20,printMethod="DTG",care=None,
    tags=["cat tee","kids shirt","space","cute"],
    imagePrompt="a light blue toddler t-shirt with a cute cartoon cat in an astronaut suit floating among stars",
    plantedFlaws=["care instructions missing","only 4 tags (needs 13)"])
tee(7,title="Mickey Mouse Classic Retro T-Shirt, Vintage Cartoon Tee",licensed=False,
    description="Classic cartoon mouse in retro style.",colors=["White"],price=25,
    tags=TEE_TAGS[:7]+["cartoon tee","retro cartoon","vintage tee","90s shirt","throwback tee"],
    imagePrompt="a white t-shirt with a generic retro 1930s rubber-hose style cartoon character graphic, original design",
    plantedFlaws=["unlicensed artwork: uses a trademarked character name (licensed=false)","only 12 tags"])
tee(8,title="Wildflower Botanical T-Shirt, Floral Graphic Tee for Women",department="womens",fit="Women's relaxed fit",
    description="Hand-drawn wildflowers in sage and blush. Printed on an ultra-soft tri-blend tee.",
    colors=["Cream"],price=12,cost=11.5,material="50% polyester, 25% cotton, 25% rayon tri-blend",
    tags=TEE_TAGS[:5]+["floral tee","wildflower shirt","botanical tee","cottagecore","garden lover","plant lady","boho shirt","women's tee"],
    imagePrompt="a cream women's t-shirt with a hand-drawn wildflower bouquet in sage green and blush pink",
    plantedFlaws=["price below cost after marketplace fees (price 12, cost 11.50)"])
tee(9,title="Shirt",description="Shirt with print.",colors=["Green"],price=24,fit=None,printMethod=None,
    tags=["shirt","tee","green"],
    imagePrompt="a forest green t-shirt with a small white pine tree graphic on the left chest",
    plantedFlaws=["one-word title with no keywords","thin description","fit missing","print method missing","only 3 tags"])
tee(10,title="Retro Gaming Controller T-Shirt, Gamer Gift Tee",printMethod="DTF",
    description="Pixel-art game controller in neon colours. Bright full-colour DTF print.",
    colors=["Black"],price=27,
    tags=TEE_TAGS[:6]+["gamer shirt","video game tee","retro gaming","pixel art shirt","geek gift","nerd tee","arcade shirt for gamers and collectors"],
    imagePrompt="a black t-shirt with a neon pixel-art retro game controller graphic",
    plantedFlaws=["a tag over 20 characters"])
tee(11,title="Dog Mom Embroidered T-Shirt, Paw Print Tee",department="womens",printMethod="embroidery",
    description="Subtle 'dog mom' script and paw embroidered on the chest. A small, classy gift for dog lovers.",
    colors=["Dusty Pink"],price=32,
    tags=TEE_TAGS[:5]+["dog mom","dog lover gift","paw print","embroidered tee","pet mom","dog mama","puppy shirt","mothers day"],
    imagePrompt="a dusty pink t-shirt with a small embroidered 'dog mom' script and paw print on the left chest",
    plantedFlaws=[])
tee(12,title="Abstract Line Art Face T-Shirt, Minimalist Art Tee",
    description="Single-line drawing of a face, printed in black on white.",
    colors=["White"],price=26,sizes=None,
    tags=TEE_TAGS[:6]+["line art","abstract face","minimalist art","art tee","modern art shirt","one line drawing","aesthetic tee"],
    imagePrompt="a white t-shirt with a minimalist single continuous line drawing of a face in black",
    plantedFlaws=["sizes missing","no size chart"])
tee(13,title="Taco Tuesday Funny T-Shirt, Mexican Food Lover Tee",
    description="Because every day could be Taco Tuesday. Bright cartoon taco print.",
    colors=["Sunshine Lemon Zest"],price=23,
    tags=TEE_TAGS[:6]+["taco shirt","funny food tee","taco lover","foodie gift","mexican food","taco tuesday","party shirt"],
    imagePrompt="a bright yellow t-shirt with a smiling cartoon taco and the words 'TACO TUESDAY'",
    plantedFlaws=["fancy colour name instead of plain colour (yellow)"])
tee(14,title="Bitcoin to the Moon Crypto T-Shirt",
    description="Rocket to the moon design for crypto fans.",colors=["Black"],price=25,weight=None,care=None,
    tags=["crypto","bitcoin","moon","rocket","hodl"],
    imagePrompt="a black t-shirt with a cartoon rocket flying to the moon with a gold coin graphic",
    plantedFlaws=["weight missing","care missing","only 5 tags"])
tee(15,title="Hand Painted Tie Dye T-Shirt, Spiral Rainbow Tee",printMethod=None,graphic=False,
    description="Every shirt is tie-dyed by hand, so no two are exactly alike. Reactive dyes that won't fade.",
    colors=["Multicolor"],price=34,
    tags=TEE_TAGS[:6]+["tie dye","rainbow shirt","spiral tie dye","hippie tee","festival shirt","hand dyed","pride shirt"],
    imagePrompt="a hand-dyed rainbow spiral tie-dye t-shirt laid flat",
    plantedFlaws=[])
tee(16,title="Running Club Athletic Tee",material="100% polyester moisture-wicking",
    description="Lightweight performance tee with a vintage 'Running Club' print. Dries fast.",
    colors=["Royal Blue"],price=29,productType="jeans",
    tags=TEE_TAGS[:6]+["running shirt","athletic tee","gym shirt","marathon gift","runner gift","workout tee","sports shirt"],
    imagePrompt="a royal blue athletic performance t-shirt with a vintage 'RUNNING CLUB' varsity print",
    plantedFlaws=["wrong category: productType is 'jeans' for a t-shirt","title missing 'T-Shirt'"])
tee(17,title="Book Lover Stack of Books T-Shirt, Reading Teacher Gift Tee",
    description="A cozy stack of books with a sleeping cat on top. For readers, librarians and teachers.",
    colors=["Sage"],price=26,madeBy="reseller",stock=0,
    tags=TEE_TAGS[:6]+["book lover","reading shirt","librarian gift","teacher tee","bookworm","book club","cat and books"],
    imagePrompt="a sage green t-shirt with an illustration of a stack of books with a sleeping cat on top",
    plantedFlaws=["out of stock (stock 0)","made by a reseller, which handmade marketplaces like Etsy restrict"])
tee(18,title="NYC Skyline Graphic T-Shirt, New York City Souvenir Tee",
    description="A crisp line illustration of the Manhattan skyline.",colors=["Ash"],price=24,
    tags=TEE_TAGS[:6]+["nyc shirt","new york tee","city skyline","manhattan","travel shirt","souvenir tee","big apple"],
    imagePrompt="a light ash grey t-shirt with a black line-art illustration of the New York City skyline",
    plantedFlaws=[])

# ---------- JEANS (12) ----------
JT=["mens jeans","slim jeans","stretch denim","blue jeans","denim pants","everyday jeans","work jeans","casual pants","five pocket jeans","dark wash","gift for him","denim","jeans"]
jeans(1,title="Men's Slim Fit Stretch Jeans, Dark Indigo Wash, 5-Pocket Denim",fit="Slim fit, mid rise",
    description="Our best-selling slim jean in a deep indigo with just enough stretch to move. Clean finish, no distressing.",
    colors=["Dark Indigo"],price=68,tags=JT,
    imagePrompt="men's slim fit dark indigo stretch jeans, folded neatly showing the front pockets",plantedFlaws=[])
jeans(2,title="Women's High Rise Straight Leg Jeans, Light Wash Vintage Denim",department="womens",fit="High rise, straight leg",
    sizes=["24","25","26","27","28","29","30"],description="A 90s-inspired straight leg with a high waist and a soft light-blue vintage wash.",
    colors=["Light Blue"],price=72,material="100% cotton rigid denim",
    tags=["womens jeans","high rise jeans","straight leg","vintage denim","90s jeans","light wash","mom jeans","rigid denim","denim pants","everyday jeans","gift for her","denim","jeans"],
    imagePrompt="women's high rise straight leg light wash vintage jeans laid flat",plantedFlaws=[])
jeans(3,title="JEANS!!! 👖 CHEAP 👖",description="jeans",colors=["Blue"],price=35,fit=None,
    tags=["jeans","cheap"],imagePrompt="classic medium blue denim jeans laid flat",
    plantedFlaws=["emoji and all caps in title","no fit, rise or leg shape in title","thin description","fit missing","only 2 tags"])
jeans(4,title="Black Skinny Jeans for Men, Super Stretch",fit="Skinny fit, low rise",
    description="Jet black skinny jean with super stretch.",colors=["Black"],price=55,material=None,
    tags=JT[:10]+["black jeans","skinny jeans","rocker jeans"],
    imagePrompt="men's black skinny stretch jeans laid flat",
    plantedFlaws=["material missing"])
jeans(5,title="Distressed Boyfriend Jeans, Women's Ripped Relaxed Fit Denim",department="womens",fit="Relaxed boyfriend fit",
    sizes=["24","26","28","30"],description="Relaxed fit with ripped knees and rolled cuffs. Broken-in feel from day one.",
    colors=["Medium Blue"],price=64,sizeChart=None,
    tags=["boyfriend jeans","ripped jeans","distressed denim","womens jeans","relaxed fit","rolled cuff","casual jeans","denim pants","gift for her","medium wash","street style","jeans","denim"],
    imagePrompt="women's distressed boyfriend jeans with ripped knees and rolled cuffs, medium blue wash",
    plantedFlaws=["no size chart"])
jeans(6,title="Selvedge Raw Denim Jeans, Japanese 14oz Straight Fit",fit="Straight fit, mid rise",weight="14 oz",
    material="100% cotton Japanese selvedge denim",care="Avoid washing for the first 6 months; wash cold inside out, hang dry",
    description="Unwashed, unsanforized Japanese selvedge that fades to your life. Chain-stitched hems and copper rivets.",
    colors=["Raw Indigo"],price=165,cost=70,madeBy="me",
    tags=["selvedge denim","raw denim","japanese denim","mens jeans","straight fit","heritage jeans","indigo","unsanforized","workwear","raw jeans","premium jeans","denim head gift","jeans"],
    imagePrompt="raw indigo japanese selvedge denim jeans with the selvedge cuff turned up showing the red line",
    plantedFlaws=[])
jeans(7,title="Pants",description="Blue pants, good quality.",colors=["Blue"],price=50,productType="t-shirt",
    tags=["pants","blue"],imagePrompt="relaxed fit medium blue denim jeans, front view laid flat",
    plantedFlaws=["wrong category: productType is 't-shirt' for jeans","one-word title, doesn't say jeans","only 2 tags"])
jeans(8,title="Kids Pull-On Jeans with Elastic Waist, Toddler Denim",department="kids",sizes=["2T","3T","4T","5T"],sizeChart=None,
    fit="Pull-on relaxed fit",description="Soft stretch denim with a comfy elastic waistband. Easy on, easy off.",
    colors=["Medium Blue"],price=28,cost=10,care=None,
    tags=["kids jeans","toddler jeans","pull on jeans","elastic waist","kids denim","boys jeans","girls jeans","toddler pants","soft denim","play clothes","back to school","kids clothing","jeans"],
    imagePrompt="toddler pull-on jeans with elastic waistband, medium blue, laid flat",
    plantedFlaws=["care missing","no size chart for kids sizes"])
jeans(9,title="Wide Leg Jeans Women High Waisted Baggy Denim Pants Y2K Style Trendy Fashion Streetwear Loose Fit Palazzo Flare Jeans For Women Teen Girls",
    department="womens",fit="Wide leg, high rise",sizes=["24","26","28","30","32"],
    description="Wide leg, high waist, all the Y2K vibes.",colors=["Ice Blue"],price=58,
    tags=["wide leg jeans","y2k jeans","baggy jeans","high waisted","womens jeans","streetwear","loose fit","palazzo jeans","flare jeans","teen fashion","trendy denim","light wash","jeans"],
    imagePrompt="women's high waisted wide leg baggy jeans in a very light ice blue wash",
    plantedFlaws=["keyword-stuffed title over 140 characters"])
jeans(10,title="Carpenter Work Jeans, Men's Relaxed Fit Utility Denim",fit="Relaxed fit",
    description="Heavy-duty carpenter jean with hammer loop and tool pockets.",colors=["Stonewash Blue"],price=24,cost=24,
    tags=JT[:9]+["carpenter jeans","utility pants","workwear","hammer loop"],
    imagePrompt="men's relaxed fit carpenter work jeans with hammer loop and tool pockets, stonewash blue",
    plantedFlaws=["price equals cost, so it loses money after fees"])
jeans(11,title="Levi's 501 Original Fit Jeans",brand="Levi's",licensed=False,madeBy="reseller",fit="Original straight fit",
    description="Classic 501 button fly.",colors=["Medium Stonewash"],price=45,
    tags=["levis","501","button fly","jeans"],
    imagePrompt="classic medium stonewash straight leg button-fly jeans laid flat, no logos",
    plantedFlaws=["uses another brand's trademark (licensed=false, resold)","only 4 tags"])
jeans(12,title="Bootcut Jeans, Women's Mid Rise Stretch Denim, Dark Wash",department="womens",fit="Mid rise bootcut",
    sizes=["24","26","28","30","32"],description="A flattering bootcut that balances boots and heels, in a forgiving stretch dark wash.",
    colors=["Dark Blue"],price=62,
    tags=["bootcut jeans","womens jeans","mid rise","stretch denim","dark wash","flare","western jeans","boot cut","denim pants","gift for her","everyday jeans","jeans","denim"],
    imagePrompt="women's mid rise bootcut stretch jeans in dark blue wash laid flat",plantedFlaws=[])

assert len(items)==30
cat={"store":"Selerate Studio (sample)","generatedAt":"2026-12-17","note":"Sample catalog for demos. plantedFlaws lists defects deliberately added for the checker; remove that field to simulate real data.","products":items}
json.dump(items,open("/tmp/cat/catalog.json","w"),indent=2)
print(sum(1 for i in items if i["plantedFlaws"]),"flawed;", sum(1 for i in items if not i["plantedFlaws"]),"clean")
