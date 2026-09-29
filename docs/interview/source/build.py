# Builds the Ciao Berto business-data questionnaire (EN + SQ) as print-ready HTML.
# Source of content: docs/business-data-interview.md. Rendered to PDF by print.cjs (Chromium).
import html, os, sys

OUT = os.path.dirname(os.path.abspath(__file__))

def B(en, sq):
    return {"en": en, "sq": sq}

UI = {
    "title": B("Ciao Berto — Business Data Questionnaire", "Ciao Berto — Pyetësor për të dhënat e biznesit"),
    "subtitle": B("Products, prices and offers", "Produktet, çmimet dhe ofertat"),
    "answer": B("ANSWER", "PËRGJIGJA"),
    "source": B("SOURCE", "BURIMI"),
    "date": B("DATE", "DATA"),
    "confidence": B("CONFIDENCE", "SIGURIA"),
    "notes": B("NOTES", "SHËNIME"),
    "conf_values": B(["HIGH", "MEDIUM", "LOW", "UNKNOWN"], ["E LARTË", "MESATARE", "E ULËT", "E PANJOHUR"]),
    "offer": B("Offer", "Oferta"),
    "thanks": B("Thank you! Please return the completed questionnaire and the documents to:",
                "Faleminderit! Ju lutemi ktheni pyetësorin e plotësuar dhe dokumentet te:"),
    "footer": B("Ciao Berto · Business data questionnaire · Page", "Ciao Berto · Pyetësor i të dhënave të biznesit · Faqe"),
}

INTRO = B(
    """
<h2>Before you start</h2>
<p><b>Why we ask.</b> We are preparing a new internal system for Ciao Berto. Before we build it, we must
know exactly how Ciao Berto works today: how products are named, how prices are decided, how offers are
made. We do not want to guess. Your answers decide how the system works.</p>
<p><b>Who should answer.</b> The person responsible for products and prices. Other people (sales,
warehouse, kitchen production, export, management) can help — write their names under NOTES.</p>
<p><b>How to answer.</b></p>
<ul>
<li>Answer in Albanian or English — whichever is easier.</li>
<li>Short answers are fine. Examples are very welcome.</li>
<li><b>Do not guess.</b> If nobody knows, tick UNKNOWN. An honest “unknown” is more useful than a guess.</li>
<li>If the answer is “it depends”, write on what it depends.</li>
<li>Examples from the catalogs are only examples — they may be wrong. Please correct us.</li>
<li>Real offers and calculations may contain client names and phone numbers. You may hide them; we do not need them.</li>
</ul>
<p><b>Every question has an answer box:</b> ANSWER · SOURCE (where the answer comes from: your own knowledge,
a price list, an Excel file, a person…) · DATE · CONFIDENCE · NOTES.</p>
<table class="grid"><tr><th>Confidence</th><th>Meaning</th></tr>
<tr><td>HIGH</td><td>I am sure; it is written in an official document or it is how we always work.</td></tr>
<tr><td>MEDIUM</td><td>Usually true, but there are exceptions.</td></tr>
<tr><td>LOW</td><td>I think so, but I am not sure.</td></tr>
<tr><td>UNKNOWN</td><td>Nobody knows / not decided.</td></tr></table>
<h3>Respondent</h3>
<table class="grid fill"><tr><td class="lbl">Name and role</td><td></td></tr>
<tr><td class="lbl">Other people consulted</td><td></td></tr>
<tr><td class="lbl">Date(s) of the interview</td><td></td></tr>
<tr><td class="lbl">Interviewer</td><td></td></tr></table>
""",
    """
<h2>Para se të filloni</h2>
<p><b>Pse po pyesim.</b> Po përgatisim një sistem të ri të brendshëm për Ciao Berto. Para se ta ndërtojmë,
duhet të dimë saktësisht si punon Ciao Berto sot: si emërtohen produktet, si vendosen çmimet, si bëhen
ofertat. Nuk duam të hamendësojmë. Përgjigjet tuaja vendosin si do të funksionojë sistemi.</p>
<p><b>Kush duhet të përgjigjet.</b> Personi përgjegjës për produktet dhe çmimet. Mund të ndihmojnë edhe të
tjerë (shitja, magazina, prodhimi i kuzhinave, eksporti, menaxhmenti) — shkruani emrat e tyre te SHËNIME.</p>
<p><b>Si të përgjigjeni.</b></p>
<ul>
<li>Përgjigjuni në shqip ose në anglisht — si ju vjen më lehtë.</li>
<li>Përgjigjet e shkurtra janë në rregull. Shembujt janë shumë të mirëpritur.</li>
<li><b>Mos hamendësoni.</b> Nëse askush nuk e di, shënoni E PANJOHUR. Një “e panjohur” e sinqertë vlen më shumë se një hamendje.</li>
<li>Nëse përgjigja është “varet”, shkruani nga çfarë varet.</li>
<li>Shembujt nga katalogët janë vetëm shembuj — mund të jenë të gabuar. Ju lutemi na korrigjoni.</li>
<li>Ofertat dhe llogaritjet reale mund të përmbajnë emra dhe numra telefoni të klientëve. Mund t’i fshihni; nuk na duhen.</li>
</ul>
<p><b>Çdo pyetje ka një kuti përgjigjeje:</b> PËRGJIGJA · BURIMI (nga vjen përgjigja: njohuria juaj, një listë
çmimesh, një skedar Excel, një person…) · DATA · SIGURIA · SHËNIME.</p>
<table class="grid"><tr><th>Siguria</th><th>Kuptimi</th></tr>
<tr><td>E LARTË</td><td>Jam i sigurt; është shkruar në një dokument zyrtar ose kështu punojmë gjithmonë.</td></tr>
<tr><td>MESATARE</td><td>Zakonisht e vërtetë, por ka përjashtime.</td></tr>
<tr><td>E ULËT</td><td>Mendoj se po, por nuk jam i sigurt.</td></tr>
<tr><td>E PANJOHUR</td><td>Askush nuk e di / nuk është vendosur.</td></tr></table>
<h3>Personi që përgjigjet</h3>
<table class="grid fill"><tr><td class="lbl">Emri dhe roli</td><td></td></tr>
<tr><td class="lbl">Personat e tjerë të konsultuar</td><td></td></tr>
<tr><td class="lbl">Data (datat) e intervistës</td><td></td></tr>
<tr><td class="lbl">Intervistuesi</td><td></td></tr></table>
""",
)

# Each section: title, intro html, list of items. Item = ("q", id, text, size) or ("html", text)
SECTIONS = [
  dict(
    title=B("1. Products", "1. Produktet"),
    intro=B(
"""<p>In the catalogs we saw some codes (kodi) printed for more than one product. Examples:</p>
<table class="grid"><tr><th>Printed code</th><th>Where we saw it</th></tr>
<tr><td>023</td><td>door CLASSIC (390€) and door CLASSIC 2 (490€)</td></tr>
<tr><td>1100</td><td>door INFINITE (430€) and door EXCLUSIVE (540€)</td></tr>
<tr><td>050</td><td>door CASA (470€) and door CASA L (520€)</td></tr>
<tr><td>4661</td><td>corner sofa MARTA (325x295x90) and corner sofa CRAFT (325x350x90)</td></tr>
<tr><td>9187</td><td>corner sofa PETRA and corner sofa HUDSON (both 290x290)</td></tr>
<tr><td>0049, 00049, 049</td><td>door MONDRIAN 0049 (580€); price tag of door SIMPLE 00049 (€520); 049 in the price list</td></tr></table>
<p>We also saw the same name used for different things: two different beds called <b>TOWER</b>; <b>ADORE</b> is a
kitchen and a chair; <b>RIGA</b> is a door and a chair.</p>""",
"""<p>Në katalogë pamë disa kode (kodi) të shtypura për më shumë se një produkt. Shembuj:</p>
<table class="grid"><tr><th>Kodi i shtypur</th><th>Ku e pamë</th></tr>
<tr><td>023</td><td>dera CLASSIC (390€) dhe dera CLASSIC 2 (490€)</td></tr>
<tr><td>1100</td><td>dera INFINITE (430€) dhe dera EXCLUSIVE (540€)</td></tr>
<tr><td>050</td><td>dera CASA (470€) dhe dera CASA L (520€)</td></tr>
<tr><td>4661</td><td>këndi MARTA (325x295x90) dhe këndi CRAFT (325x350x90)</td></tr>
<tr><td>9187</td><td>këndi PETRA dhe këndi HUDSON (të dy 290x290)</td></tr>
<tr><td>0049, 00049, 049</td><td>dera MONDRIAN 0049 (580€); etiketa e çmimit e derës SIMPLE 00049 (€520); 049 në listën e çmimeve</td></tr></table>
<p>Pamë gjithashtu të njëjtin emër për gjëra të ndryshme: dy shtretër të ndryshëm me emrin <b>TOWER</b>;
<b>ADORE</b> është edhe kuzhinë edhe karrige; <b>RIGA</b> është edhe derë edhe karrige.</p>"""),
    items=[
      ("q","1.1",B("When two products have the same printed code (for example 023 for CLASSIC and CLASSIC 2), are they different products for Ciao Berto? Is the double code a mistake, or intentional?",
                   "Kur dy produkte kanë të njëjtin kod të shtypur (p.sh. 023 për CLASSIC dhe CLASSIC 2), a janë produkte të ndryshme për Ciao Berto? A është kodi i dyfishtë gabim apo i qëllimshëm?"),1),
      ("q","1.2",B("Are 0049, 00049 and 049 the same door or different doors? Do the zeros at the start of a code matter?",
                   "A janë 0049, 00049 dhe 049 e njëjta derë apo dyer të ndryshme? A kanë rëndësi zerot në fillim të kodit?"),1),
      ("q","1.3",B("When two products have the same name (for example the two beds called TOWER), are they different products?",
                   "Kur dy produkte kanë të njëjtin emër (p.sh. dy shtretërit TOWER), a janë produkte të ndryshme?"),1),
      ("q","1.4",B("Can a product exist without a code? (For example, chairs, bedrooms and kitchens in the catalogs have no printed code.) If yes, how do you refer to them today?",
                   "A mund të ekzistojë një produkt pa kod? (P.sh. karriget, dhomat e gjumit dhe kuzhinat në katalogë nuk kanë kod të shtypur.) Nëse po, si i identifikoni sot?"),1),
      ("q","1.5",B("Can a product receive a new code later? If yes, when does this happen, and what happens to the old code?",
                   "A mund të marrë një produkt kod të ri më vonë? Nëse po, kur ndodh kjo dhe çfarë ndodh me kodin e vjetër?"),1),
      ("q","1.6",B("Can an old code be used again for a different, new product?",
                   "A mund të përdoret përsëri një kod i vjetër për një produkt tjetër, të ri?"),1),
      ("q","1.7",B("When the catalog code is not clear, how does the company know exactly which product is meant? (Supplier code? Photo? Name + size? A number in an Excel file or accounting program?)",
                   "Kur kodi i katalogut nuk është i qartë, si e di kompania saktësisht për cilin produkt bëhet fjalë? (Kodi i furnitorit? Fotoja? Emri + madhësia? Një numër në Excel ose në programin e kontabilitetit?)"),1),
      ("q","1.8",B("Who creates new product codes, and is there a list of all codes?",
                   "Kush i krijon kodet e reja të produkteve dhe a ka një listë të të gjitha kodeve?"),1),
    ]),
  dict(
    title=B("2. Choices for the same product (variants and options)", "2. Zgjedhjet për të njëjtin produkt (variantet dhe opsionet)"),
    intro=B("<p>We want to know which choices are “the same product with a different choice” and which choices make “a different product”.</p>",
            "<p>Duam të dimë cilat zgjedhje janë “i njëjti produkt me një zgjedhje tjetër” dhe cilat zgjedhje krijojnë “një produkt tjetër”.</p>"),
    items=[
      ("html",B("""<h3>2A. Sofas and corner sofas</h3><ul>
<li><b>ASTANA</b> set 4+3+1: 4-seat 30288, 3-seat 30289, armchair 30290. The set itself has no code.</li>
<li><b>DENVER</b>: 3-seat “with stamp” 9224 and 3-seat “without stamp” 9222 have different codes.</li>
<li><b>PETRA</b> corner 9187, 290x290. The info sheet shows modules of 115, 80, 25 (arm) and 175 cm. It says fabric,
plush and microfiber are possible, eco-leather is not. Soft, medium or hard seat. Legs in wood (walnut or oak colour);
the sheet also shows metal chrome and black.</li></ul>""",
"""<h3>2A. Divanët dhe këndet</h3><ul>
<li>Seti <b>ASTANA</b> 4+3+1: 4-vendëshe 30288, 3-vendëshe 30289, kolltuk 30290. Vetë seti nuk ka kod.</li>
<li><b>DENVER</b>: 3-vendëshja “with stamp” 9224 dhe 3-vendëshja “without stamp” 9222 kanë kode të ndryshme.</li>
<li>Këndi <b>PETRA</b> 9187, 290x290. Fleta informative tregon module 115, 80, 25 (anësore) dhe 175 cm. Thuhet se
realizohet në shtof, plish dhe mikrofibër, por jo në eko-lëkurë. Ulëse e butë, mesatare ose e fortë. Këmbë druri
(ngjyrë arre ose bungu); fleta tregon edhe metal krom dhe të zi.</li></ul>""")),
      ("q","2A.1",B("Is fabric a choice for the same sofa, or is each fabric a different product?",
                    "A është shtofi një zgjedhje për të njëjtin divan, apo çdo shtof është produkt tjetër?"),1),
      ("q","2A.2",B("Does the fabric change the price? If yes: is there a price for each fabric, or fabric groups (for example group A, B, C)?",
                    "A e ndryshon shtofi çmimin? Nëse po: a ka çmim për çdo shtof, apo grupe shtofash (p.sh. grupi A, B, C)?"),1),
      ("q","2A.3",B("Does changing the fabric give the sofa a new code?",
                    "A merr divani kod të ri kur ndryshohet shtofi?"),1),
      ("q","2A.4",B("Do legs, seat softness (soft/medium/hard) or other choices change the price or the code?",
                    "A e ndryshojnë çmimin ose kodin këmbët, fortësia e ulëses (e butë/mesatare/e fortë) ose zgjedhje të tjera?"),1),
      ("q","2A.5",B("Different sizes of the same sofa model (for example 3-seat and 4-seat): are they different products, or the same product in a different size?",
                    "Madhësitë e ndryshme të të njëjtit model divani (p.sh. 3-vendëshe dhe 4-vendëshe): a janë produkte të ndryshme apo i njëjti produkt në madhësi tjetër?"),1),
      ("q","2A.6",B("Is a corner sofa sold as one product, or as a combination of modules?",
                    "A shitet një kënd si një produkt i vetëm apo si kombinim modulesh?"),1),
      ("q","2A.7",B("Can a client buy individual modules (for example one extra 80 cm module)?",
                    "A mund të blejë klienti module të veçanta (p.sh. një modul shtesë 80 cm)?"),1),
      ("q","2A.8",B("If yes: does each module have its own price? Can the client combine modules freely, or only in fixed combinations? Can the corner be left or right?",
                    "Nëse po: a ka çdo modul çmimin e vet? A mund t’i kombinojë klienti modulet lirshëm, apo vetëm në kombinime të caktuara? A mund të jetë këndi majtas ose djathtas?"),1),
      ("q","2A.9",B("For sets like 3+3+1: is there a set price, or is the price the sum of the pieces? Can the client buy only one piece of the set?",
                    "Për setet si 3+3+1: a ka çmim për setin, apo çmimi është shuma e pjesëve? A mund të blejë klienti vetëm një pjesë të setit?"),1),
      ("q","2A.10",B("“With stamp” and “without stamp” (DENVER): are they different products, or one product with a choice?",
                     "“With stamp” dhe “without stamp” (DENVER): a janë produkte të ndryshme apo një produkt me zgjedhje?"),1),
      ("html",B("""<h3>2B. Beds and bedrooms</h3><p><b>UMBRA</b> and <b>BERTO</b> bedrooms show night stand, bed, dresser and wardrobe with sizes.
On the UMBRA photo we saw “2611€”, but we do not know what this price includes. The wardrobe <b>DOLLAP SUITE</b> 20093
(290x235x60) has its own price tag of €1125.</p>""",
"""<h3>2B. Shtretërit dhe dhomat e gjumit</h3><p>Dhomat <b>UMBRA</b> dhe <b>BERTO</b> tregojnë komodinë, shtrat, komodë dhe dollap me dimensione.
Në foton e UMBRA pamë “2611€”, por nuk e dimë çfarë përfshin ky çmim. Dollapi <b>DOLLAP SUITE</b> 20093 (290x235x60) ka
etiketën e vet të çmimit €1125.</p>""")),
      ("q","2B.1",B("What does “2611€” on the UMBRA page include — only the bed, or the whole bedroom?",
                    "Çfarë përfshin “2611€” në faqen e UMBRA — vetëm shtratin apo gjithë dhomën?"),1),
      ("q","2B.2",B("Is a bedroom sold as one complete set, as separate pieces, or both?",
                    "A shitet dhoma e gjumit si set i plotë, si pjesë të veçanta, apo të dyja?"),1),
      ("q","2B.3",B("Is the bed itself sold as one product, or as several parts (frame, headboard, storage, mattress)?",
                    "A shitet vetë shtrati si një produkt, apo si disa pjesë (korniza, koka e shtratit, hapësira për ruajtje, dysheku)?"),1),
      ("q","2B.4",B("Is the mattress a choice for the bed, or a separate product? (For example Magniflex.)",
                    "A është dysheku zgjedhje për shtratin apo produkt i veçantë? (P.sh. Magniflex.)"),1),
      ("q","2B.5",B("Are headboard, finish, fabric or colour choices for the same bed?",
                    "A janë koka e shtratit, përfundimi, shtofi ose ngjyra zgjedhje për të njëjtin shtrat?"),1),
      ("q","2B.6",B("Does each of these choices change the price? Which ones?",
                    "A e ndryshon çmimin secila nga këto zgjedhje? Cilat?"),1),
      ("q","2B.7",B("Bed sizes (for example 160x200 or 180x200): same product with a different size, or different products? Different prices?",
                    "Madhësitë e shtratit (p.sh. 160x200 ose 180x200): i njëjti produkt me madhësi tjetër apo produkte të ndryshme? Çmime të ndryshme?"),1),
      ("html",B("""<h3>2C. Doors</h3><p>Price tag <b>SIMPLE</b> 00049: colour antracid with relief, MDF + glass, German hinges and handles, 90x250, €520.
<b>BETA</b> 060: white, MDF, 90x200, €290. <b>CRAFT</b> 016: oak veneer, 90x200, €480. In the catalog each door code is shown in one
finish only. Some doors have two leaves (for example MARINERO 0043).</p>""",
"""<h3>2C. Dyert</h3><p>Etiketa e çmimit <b>SIMPLE</b> 00049: ngjyrë antracid me reliev, MDF + xham, bagllamë dhe dorëza gjermane, 90x250, €520.
<b>BETA</b> 060: e bardhë, MDF, 90x200, €290. <b>CRAFT</b> 016: furnir bungu, 90x200, €480. Në katalog çdo kod dere shfaqet vetëm në
një përfundim. Disa dyer kanë dy krahë (p.sh. MARINERO 0043).</p>""")),
      ("q","2C.1",B("Is the finish/colour a choice for the same door, or is each finish a different door with its own code?",
                    "A është përfundimi/ngjyra zgjedhje për të njëjtën derë, apo çdo përfundim është derë tjetër me kodin e vet?"),1),
      ("q","2C.2",B("Does the finish/colour change the price?",
                    "A e ndryshon çmimin përfundimi/ngjyra?"),1),
      ("q","2C.3",B("Is glass a separate choice? Does it change the price?",
                    "A është xhami zgjedhje e veçantë? A e ndryshon çmimin?"),1),
      ("q","2C.4",B("Are handles and hinges included in the door price, or sold separately? Can the client choose other handles?",
                    "A përfshihen dorëzat dhe bagllamët në çmimin e derës, apo shiten veçmas? A mund të zgjedhë klienti dorëza të tjera?"),1),
      ("q","2C.5",B("Are door sizes fixed (for example only 90x200 / 90x250), or made to the client’s measurements? Does the size change the price? How?",
                    "A janë madhësitë e dyerve fikse (p.sh. vetëm 90x200 / 90x250), apo bëhen sipas matjeve të klientit? A e ndryshon madhësia çmimin? Si?"),1),
      ("q","2C.6",B("Does the door price include the frame, trims and installation?",
                    "A përfshin çmimi i derës kasën, pervazet dhe montimin?"),1),
      ("q","2C.7",B("Opening direction (left/right), lock type, double doors: are these choices, different products, or extra charges?",
                    "Drejtimi i hapjes (majtas/djathtas), lloji i bravës, dyert me dy krahë: a janë zgjedhje, produkte të ndryshme apo pagesa shtesë?"),1),
    ]),
  dict(
    title=B("3. Kitchens — most important section", "3. Kuzhinat — seksioni më i rëndësishëm"),
    intro=B("<p>The kitchen catalog shows models (ADORE, WALLNUT…) with colours (ICRO), marble (Santamargherita), mechanisms (Blum) and appliances (Franke), but no prices, no sizes and no codes. We need to understand <b>how a kitchen price is made today</b>, step by step.</p>",
            "<p>Katalogu i kuzhinave tregon modele (ADORE, WALLNUT…) me ngjyra (ICRO), mermer (Santamargherita), mekanizma (Blum) dhe pajisje (Franke), por pa çmime, pa madhësi dhe pa kode. Duhet të kuptojmë <b>si bëhet sot çmimi i një kuzhine</b>, hap pas hapi.</p>"),
    items=[
      ("q","3.1",B("How is a kitchen priced today? Tick everything that is used, and explain:<br>☐ per linear metre &nbsp; ☐ per module / per cabinet &nbsp; ☐ per square metre (m²) &nbsp; ☐ as a complete project (one total price) &nbsp; ☐ other: ________",
                   "Si bëhet sot çmimi i një kuzhine? Shënoni gjithçka që përdoret dhe shpjegoni:<br>☐ për metër linear &nbsp; ☐ për modul / për dollap &nbsp; ☐ për metër katror (m²) &nbsp; ☐ si projekt i plotë (një çmim total) &nbsp; ☐ tjetër: ________"),2),
      ("q","3.2",B("Is the method the same for a normal showroom client and for large projects (for example the export project with kitchen types A–F)?",
                   "A është metoda e njëjtë për një klient të zakonshëm në sallon dhe për projekte të mëdha (p.sh. projekti i eksportit me llojet e kuzhinave A–F)?"),1),
      ("q","3.3",B("Are appliances (oven, hob, sink — for example Franke) added separately to the price?",
                   "A shtohen veçmas në çmim pajisjet (furra, pllaka e gatimit, lavamani — p.sh. Franke)?"),1),
      ("q","3.4",B("Is the worktop (marble / quartz) added separately? How is it priced (per metre, per m², per piece)?",
                   "A shtohet veçmas pllaka e punës (mermer / kuarc)? Si llogaritet (për metër, për m², për copë)?"),1),
      ("q","3.5",B("Are Blum mechanisms (drawers, hinges, lifts) included in the base price or added separately?",
                   "A përfshihen mekanizmat Blum (sirtarë, menteshë, ngritës) në çmimin bazë apo shtohen veçmas?"),1),
      ("q","3.6",B("Are finishes/colours included in the base price? Do different finishes (for example lacquer, veneer, HPL) change the price? How much, or how is it calculated?",
                   "A përfshihen përfundimet/ngjyrat në çmimin bazë? A e ndryshojnë çmimin përfundimet e ndryshme (p.sh. llak, furnir, HPL)? Sa, ose si llogaritet?"),1),
      ("q","3.7",B("Are installation, transport and measuring charged separately, or included?",
                   "A paguhen veçmas montimi, transporti dhe matja, apo janë të përfshira?"),1),
      ("q","3.8",B("Who calculates the final kitchen price? Who checks it?",
                   "Kush e llogarit çmimin përfundimtar të kuzhinës? Kush e kontrollon?"),1),
      ("q","3.9",B("Which document or program is the official source for kitchen prices (Excel, a design program, a supplier price list, a person)?",
                   "Cili dokument ose program është burimi zyrtar për çmimet e kuzhinave (Excel, program projektimi, lista e çmimeve e furnitorit, një person)?"),1),
      ("q","3.10",B("<b>Real example (very important).</b> Please give us <b>one real kitchen sold recently</b> and the <b>complete calculation</b>, from the first number to the final price for the client: the drawing or list of modules/cabinets and sizes; every price used and where it came from; appliances, worktop, mechanisms, finishes; installation, transport, measuring; discounts; VAT (TVSH); final price on the offer. (Client name and phone can be hidden — attach the documents.)",
                    "<b>Shembull real (shumë i rëndësishëm).</b> Ju lutemi na jepni <b>një kuzhinë reale të shitur së fundmi</b> dhe <b>llogaritjen e plotë</b>, nga numri i parë deri te çmimi përfundimtar për klientin: vizatimi ose lista e moduleve/dollapëve dhe madhësitë; çdo çmim i përdorur dhe nga erdhi; pajisjet, pllaka e punës, mekanizmat, përfundimet; montimi, transporti, matja; zbritjet; TVSH; çmimi përfundimtar në ofertë. (Emri dhe telefoni i klientit mund të fshihen — bashkëngjitni dokumentet.)"),3),
    ]),
  dict(
    title=B("4. Sofas, beds, tables, chairs — where do the prices come from?", "4. Divanët, shtretërit, tavolinat, karriget — nga vijnë çmimet?"),
    intro=B("<p>In the catalogs we received, sofas, beds, dining tables, coffee tables and armchairs have <b>no printed prices</b>. Chairs have prices (for example ADORE CHAIR 188 €) but no codes. The dining table ASOS shows top materials MDF, QUARTZ and LAMINAM.</p><p>Answer the questions below <b>for each category</b> — write the category in front of each answer if the answers differ: Sofas / Beds &amp; bedrooms / Dining tables / Coffee tables / Chairs / Armchairs / TV units / Wardrobes / Kids bedrooms.</p>",
            "<p>Në katalogët që morëm, divanët, shtretërit, tavolinat e ngrënies, tavolinat e sallonit dhe kolltukët <b>nuk kanë çmime të shtypura</b>. Karriget kanë çmime (p.sh. ADORE CHAIR 188 €), por pa kode. Tavolina e ngrënies ASOS tregon materialet e pllakës MDF, QUARTZ dhe LAMINAM.</p><p>Përgjigjuni pyetjeve më poshtë <b>për çdo kategori</b> — shkruani kategorinë para përgjigjes nëse përgjigjet ndryshojnë: Divanë / Shtretër &amp; dhoma gjumi / Tavolina ngrënieje / Tavolina salloni / Karrige / Kolltukë / Njësi TV / Dollapë / Dhoma fëmijësh.</p>"),
    items=[
      ("q","4.1",B("Where does the salesperson find the current price?","Ku e gjen shitësi çmimin aktual?"),2),
      ("q","4.2",B("Is there another price list that we have not received?","A ka ndonjë listë tjetër çmimesh që nuk e kemi marrë?"),1),
      ("q","4.3",B("Is the price calculated (for example cost × something), or fixed?","A llogaritet çmimi (p.sh. kosto × diçka), apo është fiks?"),1),
      ("q","4.4",B("Is there an internal Excel file, program or accounting system with prices?","A ka një skedar të brendshëm Excel, program apo sistem kontabiliteti me çmime?"),1),
      ("q","4.5",B("Does the supplier/producer give the price?","A e jep çmimin furnitori/prodhuesi?"),1),
      ("q","4.6",B("Does the price depend on fabric, material, size, module or colour? Which ones, per category? (For example: does the ASOS table cost more with QUARTZ than with MDF?)",
                   "A varet çmimi nga shtofi, materiali, madhësia, moduli ose ngjyra? Cilat, për çdo kategori? (P.sh. a kushton tavolina ASOS më shumë me QUARTZ sesa me MDF?)"),2),
      ("q","4.7",B("Who is allowed to change prices?","Kush ka të drejtë të ndryshojë çmimet?"),1),
      ("q","4.8",B("How often are prices updated? When prices change, how do salespeople find out?","Sa shpesh përditësohen çmimet? Kur ndryshojnë çmimet, si mësojnë shitësit?"),1),
      ("html",B("""<p class="q"><span class="qid">4.9</span> <b>Real examples.</b> For each category, please give one real recent sale: product, choices (fabric, size, material…), price, and where the price came from.</p>
<table class="grid fill tall"><tr><th>Category</th><th>Product</th><th>Choices</th><th>Price</th><th>Price source</th><th>Date</th></tr>
<tr><td>Sofa</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Corner sofa</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Bed / bedroom</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Dining table</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Coffee table</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Chair</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Armchair</td><td></td><td></td><td></td><td></td><td></td></tr></table>""",
"""<p class="q"><span class="qid">4.9</span> <b>Shembuj realë.</b> Për çdo kategori, ju lutemi jepni një shitje reale të fundit: produkti, zgjedhjet (shtofi, madhësia, materiali…), çmimi dhe nga erdhi çmimi.</p>
<table class="grid fill tall"><tr><th>Kategoria</th><th>Produkti</th><th>Zgjedhjet</th><th>Çmimi</th><th>Burimi i çmimit</th><th>Data</th></tr>
<tr><td>Divan</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Kënd</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Shtrat / dhomë gjumi</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Tavolinë ngrënieje</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Tavolinë salloni</td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>Karrige</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td>Kolltuk</td><td></td><td></td><td></td><td></td><td></td></tr></table>""")),
    ]),
  dict(
    title=B("5. Local and export prices", "5. Çmimet vendore dhe për eksport"),
    intro=B("""<p>We compared the door price list “with prices” (local) and the door price list “for export”. For six doors we saw this:</p>
<table class="grid"><tr><th>Door</th><th>Code</th><th>Local price</th><th>Export price</th><th>Local ÷ 1.18</th></tr>
<tr><td>RIGA</td><td>1010</td><td>440 €</td><td>373 €</td><td>372.88</td></tr>
<tr><td>INFINITE</td><td>1100</td><td>430 €</td><td>364 €</td><td>364.41</td></tr>
<tr><td>LYSANDRE</td><td>1115</td><td>490 €</td><td>415 €</td><td>415.25</td></tr>
<tr><td>ENIGMA</td><td>Modeli A</td><td>660 €</td><td>559 €</td><td>559.32</td></tr>
<tr><td>ASPEN</td><td>021</td><td>590 €</td><td>500 €</td><td>500.00</td></tr>
<tr><td>CLASSIC</td><td>023</td><td>390 €</td><td>331 €</td><td>330.51</td></tr></table>
<p>It <b>looks like</b> the export price is about the local price without 18% VAT (TVSH). <b>We do not assume this is the rule.</b>
We also saw some export prices that may be typing errors (for example one export file shows “70 €” where the other export
file shows “707 €”, and one export price is empty). Please check.</p>""",
"""<p>Krahasuam listën e çmimeve të dyerve “me çmime” (vendore) me listën “për eksport”. Për gjashtë dyer pamë këtë:</p>
<table class="grid"><tr><th>Dera</th><th>Kodi</th><th>Çmimi vendor</th><th>Çmimi për eksport</th><th>Vendor ÷ 1,18</th></tr>
<tr><td>RIGA</td><td>1010</td><td>440 €</td><td>373 €</td><td>372,88</td></tr>
<tr><td>INFINITE</td><td>1100</td><td>430 €</td><td>364 €</td><td>364,41</td></tr>
<tr><td>LYSANDRE</td><td>1115</td><td>490 €</td><td>415 €</td><td>415,25</td></tr>
<tr><td>ENIGMA</td><td>Modeli A</td><td>660 €</td><td>559 €</td><td>559,32</td></tr>
<tr><td>ASPEN</td><td>021</td><td>590 €</td><td>500 €</td><td>500,00</td></tr>
<tr><td>CLASSIC</td><td>023</td><td>390 €</td><td>331 €</td><td>330,51</td></tr></table>
<p><b>Duket sikur</b> çmimi i eksportit është afërsisht çmimi vendor pa 18% TVSH. <b>Nuk e marrim si rregull.</b>
Pamë gjithashtu disa çmime eksporti që mund të jenë gabime shkrimi (p.sh. një skedar eksporti tregon “70 €” ku skedari
tjetër tregon “707 €”, dhe një çmim eksporti mungon). Ju lutemi kontrolloni.</p>"""),
    items=[
      ("q","5.1",B("Is the export price officially the price <b>without VAT (TVSH)</b>?","A është çmimi i eksportit zyrtarisht çmimi <b>pa TVSH</b>?"),1),
      ("q","5.2",B("Is 18% VAT always the only reason for the difference between local and export price?","A është 18% TVSH gjithmonë e vetmja arsye e dallimit mes çmimit vendor dhe atij për eksport?"),1),
      ("q","5.3",B("Are there other export discounts or extra costs (transport, packing, customs)?","A ka zbritje të tjera për eksport apo kosto shtesë (transport, paketim, doganë)?"),1),
      ("q","5.4",B("Are export prices typed by hand, or calculated from local prices?","A shkruhen me dorë çmimet e eksportit, apo llogariten nga çmimet vendore?"),1),
      ("q","5.5",B("When the local list and the export list do not match, which one is correct? Which document is the official one?","Kur lista vendore dhe ajo për eksport nuk përputhen, cila është e sakta? Cili dokument është zyrtar?"),1),
      ("q","5.6",B("Do local showroom prices include VAT (TVSH)? Which VAT rate(s) apply?","A e përfshijnë TVSH-në çmimet vendore të sallonit? Cila normë (norma) e TVSH-së zbatohet?"),1),
      ("q","5.7",B("Do export prices work differently for large projects (special prices per project, negotiated prices, prices with cents like 2,360.40 €)?","A funksionojnë ndryshe çmimet e eksportit për projekte të mëdha (çmime të veçanta për projekt, çmime të negociuara, çmime me cent si 2.360,40 €)?"),1),
      ("q","5.8",B("Are export offers always in euro (€)? Are delivery terms (for example EXW, FOB, DAP) used?","A janë ofertat e eksportit gjithmonë në euro (€)? A përdoren kushtet e dorëzimit (p.sh. EXW, FOB, DAP)?"),1),
    ]),
  dict(
    title=B("6. Stock", "6. Stoku (magazina)"),
    intro=B("",""),
    items=[
      ("q","6.1",B("Which products are actually kept in stock (ready in the warehouse or showroom)?","Cilat produkte mbahen realisht në stok (gati në magazinë ose në sallon)?"),1),
      ("q","6.2",B("Which products are made only after the client orders (made to order)?","Cilat produkte prodhohen vetëm pasi klienti porosit (me porosi)?"),1),
      ("q","6.3",B("Are sofa modules kept in stock one by one, or only complete sofas?","A mbahen në stok modulet e divanëve një nga një, apo vetëm divanë të plotë?"),1),
      ("q","6.4",B("Are doors kept in stock? Which ones, which sizes?","A mbahen dyer në stok? Cilat, në cilat madhësi?"),1),
      ("q","6.5",B("Are kitchens ever in stock, or always produced for each order?","A janë ndonjëherë kuzhinat në stok, apo prodhohen gjithmonë për çdo porosi?"),1),
      ("q","6.6",B("Are showroom display pieces sold? Are they counted as stock?","A shiten pjesët e ekspozuara në sallon? A llogariten si stok?"),1),
      ("q","6.7",B("When a client accepts an offer, what does the company consider “reserved” (e.g. the item is put aside, production starts, the supplier order is placed, the deposit is paid)?","Kur klienti pranon një ofertë, çfarë konsiderohet “e rezervuar” në kompani (p.sh. artikulli lihet mënjanë, fillon prodhimi, bëhet porosia te furnitori, paguhet kapari)?"),1),
      ("q","6.8",B("Can the same physical item be promised to two clients at the same time? What happens then?","A mund t’u premtohet i njëjti artikull fizik dy klientëve njëkohësisht? Çfarë ndodh atëherë?"),1),
      ("q","6.9",B("Who manages stock today, and how (paper, Excel, program)? How many locations (showroom, warehouse, other)?","Kush e menaxhon stokun sot dhe si (letër, Excel, program)? Sa vendndodhje ka (sallon, magazinë, tjetër)?"),1),
    ]),
  dict(
    title=B("7. Offers", "7. Ofertat"),
    intro=B("""<p>Please give us <b>2–3 real recent offers</b> (client name and phone can be hidden):</p>
<ol><li>a normal showroom/client offer</li><li>an export offer</li><li>a large project offer (if available)</li></ol>
<p>We saw one offer numbered <b>REG - 7515 - 4</b> (export project, kitchen types A–F, total quantity 593).</p>""",
"""<p>Ju lutemi na jepni <b>2–3 oferta reale të fundit</b> (emri dhe telefoni i klientit mund të fshihen):</p>
<ol><li>një ofertë e zakonshme për klient në sallon</li><li>një ofertë eksporti</li><li>një ofertë për projekt të madh (nëse ka)</li></ol>
<p>Pamë një ofertë me numër <b>REG - 7515 - 4</b> (projekt eksporti, llojet e kuzhinave A–F, sasia totale 593).</p>"""),
    items=[
      ("q","7.0",B("What does the offer number REG - 7515 - 4 mean? (What is “REG”, “7515”, “4”?) Should the new system continue this numbering?",
                   "Çfarë do të thotë numri i ofertës REG - 7515 - 4? (Çfarë është “REG”, “7515”, “4”?) A duhet sistemi i ri ta vazhdojë këtë numërim?"),1),
      ("html",B("<p class='hint'>Questions 7.1–7.10: answer <b>for each offer</b> — every answer box has space for Offer 1, 2 and 3.</p>",
                "<p class='hint'>Pyetjet 7.1–7.10: përgjigjuni <b>për secilën ofertë</b> — çdo kuti përgjigjeje ka hapësirë për Ofertën 1, 2 dhe 3.</p>")),
      ("o","7.1",B("How was the price calculated?","Si u llogarit çmimi?"),0),
      ("o","7.2",B("Which price list or document was used for the prices?","Cila listë çmimesh ose cili dokument u përdor për çmimet?"),0),
      ("o","7.3",B("Which discounts were given? Who allowed them? Is there a maximum discount a salesperson can give alone?","Cilat zbritje u dhanë? Kush i lejoi? A ka një zbritje maksimale që shitësi mund ta japë vetë?"),0),
      ("o","7.4",B("How was VAT (TVSH) handled?","Si u trajtua TVSH-ja?"),0),
      ("o","7.5",B("Which services were included (transport, measuring, installation, assembly, other)? Were they charged separately? How are they priced?","Cilat shërbime u përfshinë (transport, matje, montim, instalim, tjetër)? A u paguan veçmas? Si llogariten?"),0),
      ("o","7.6",B("What information must appear on the final offer document (company data, bank account, tax number, payment terms, delivery date, production time, validity, signatures, product photos…)?","Çfarë informacioni duhet të shfaqet në dokumentin përfundimtar të ofertës (të dhënat e kompanisë, llogaria bankare, numri fiskal, kushtet e pagesës, data e dorëzimit, koha e prodhimit, vlefshmëria, nënshkrimet, fotot e produkteve…)?"),0),
      ("o","7.7",B("Who approved this offer before it was sent to the client?","Kush e miratoi këtë ofertë para se t’i dërgohej klientit?"),0),
      ("o","7.8",B("What happens when the client asks for a change?","Çfarë ndodh kur klienti kërkon një ndryshim?"),0),
      ("o","7.9",B("Does the changed offer get a new version number? Is the old version kept?","A merr oferta e ndryshuar një numër të ri versioni? A ruhet versioni i vjetër?"),0),
      ("o","7.10",B("How long is an offer valid? What happens after that?","Sa kohë është e vlefshme një ofertë? Çfarë ndodh pas kësaj?"),0),
    ]),
]

DOCS = B(
  ["Current price lists (all categories)","Supplier / producer price lists","Export price lists","Internal Excel pricing files",
   "Kitchen calculation sheets","Recent offers (showroom, export, project)","Product catalogs (all editions)","Stock lists",
   "Supplier / product data (codes, materials, sizes)","Any internal product database or program used today",
   "Fabric / material / colour cards with price groups","Magniflex (mattress) price lists"],
  ["Listat aktuale të çmimeve (të gjitha kategoritë)","Listat e çmimeve të furnitorëve / prodhuesve","Listat e çmimeve për eksport",
   "Skedarë të brendshëm Excel për çmimet","Fletë llogaritjeje për kuzhinat","Oferta të fundit (sallon, eksport, projekt)",
   "Katalogë produktesh (të gjitha versionet)","Lista stoku","Të dhëna të furnitorëve / produkteve (kode, materiale, madhësi)",
   "Çdo bazë të dhënash ose program i brendshëm që përdoret sot","Kartela shtofash / materialesh / ngjyrash me grupe çmimesh",
   "Listat e çmimeve Magniflex (dyshekë)"])

SEC8 = B(
  ("8. Documents we need","<p>Please give us these documents where they exist. For each one, fill the row. <b>Current</b> = used today. <b>Historical</b> = old, not used anymore.</p>",
   ["#","Document","Given? (yes / no / does not exist)","File name","Document date","Department / person responsible","Current or historical"]),
  ("8. Dokumentet që na duhen","<p>Ju lutemi na jepni këto dokumente nëse ekzistojnë. Për secilin, plotësoni rreshtin. <b>Aktual</b> = përdoret sot. <b>Historik</b> = i vjetër, nuk përdoret më.</p>",
   ["#","Dokumenti","Dhënë? (po / jo / nuk ekziston)","Emri i skedarit","Data e dokumentit","Departamenti / personi përgjegjës","Aktual apo historik"]))

SEC9 = B("""<h2>9. Answer rules (summary)</h2><ul>
<li>Every question uses the answer box: ANSWER / SOURCE / DATE / CONFIDENCE / NOTES.</li>
<li>Confidence: HIGH, MEDIUM, LOW, UNKNOWN — no other values.</li>
<li><b>No assumptions.</b> If nobody knows, tick UNKNOWN.</li>
<li>If the answer comes from a document, write the file name under SOURCE.</li>
<li>If two people give different answers, write both under NOTES.</li></ul>""",
"""<h2>9. Rregullat e përgjigjeve (përmbledhje)</h2><ul>
<li>Çdo pyetje përdor kutinë e përgjigjes: PËRGJIGJA / BURIMI / DATA / SIGURIA / SHËNIME.</li>
<li>Siguria: E LARTË, MESATARE, E ULËT, E PANJOHUR — asnjë vlerë tjetër.</li>
<li><b>Pa hamendje.</b> Nëse askush nuk e di, shënoni E PANJOHUR.</li>
<li>Nëse përgjigja vjen nga një dokument, shkruani emrin e skedarit te BURIMI.</li>
<li>Nëse dy persona japin përgjigje të ndryshme, shkruani të dyja te SHËNIME.</li></ul>""")

SEC10 = B(
  ("10. For the BertoOS team (filled in after the interview)",
   "<p>Only answers with confidence HIGH (or MEDIUM confirmed by a document) go into A and B. Everything else stays in C.</p>",
   [("A. Confirmed business rules",["#","Rule","From question","Source","Confidence"]),
    ("B. Confirmed data sources",["#","Source (document / system / person)","Authoritative for","Date","Responsible","Current?"]),
    ("C. Remaining UNKNOWNs",["#","Question","Why still unknown","Who can answer","Next step"]),
    ("D. Database blockers",["Blocker","Answered by questions","Open / closed","Summary of answer"]),
    ("E. Questions requiring a management decision",["#","Question","Options mentioned","Decision maker","Decision","Date"]),
    ("F. Documents we still need",["#","Document","Why we need it","Responsible person","Expected date"])],
   [("A1 — same product with a choice vs. different product; corner modules","1.1–1.8, 2A–2C"),
    ("A2 — how kitchens are priced","3.1–3.10"),("A3 — where prices come from (sofas, beds, tables, armchairs)","4.1–4.9"),
    ("B2 — meaning of repeated codes","1.1, 1.2"),("B3 — local vs export prices and VAT","5.1–5.7"),
    ("B5 — stock behaviour","6.1–6.9"),("B6 — documents not yet received","8"),("B7 — offer number format","7.0")]),
  ("10. Për ekipin e BertoOS (plotësohet pas intervistës)",
   "<p>Vetëm përgjigjet me siguri E LARTË (ose MESATARE të konfirmuara me dokument) hyjnë te A dhe B. Të gjitha të tjerat mbeten te C.</p>",
   [("A. Rregulla biznesi të konfirmuara",["#","Rregulla","Nga pyetja","Burimi","Siguria"]),
    ("B. Burime të dhënash të konfirmuara",["#","Burimi (dokument / sistem / person)","Zyrtar për","Data","Përgjegjësi","Aktual?"]),
    ("C. Të panjohura që mbeten",["#","Pyetja","Pse mbetet e panjohur","Kush mund të përgjigjet","Hapi tjetër"]),
    ("D. Pengesat për bazën e të dhënave",["Pengesa","Përgjigjet te pyetjet","E hapur / e mbyllur","Përmbledhje e përgjigjes"]),
    ("E. Pyetje që kërkojnë vendim të menaxhmentit",["#","Pyetja","Opsionet e përmendura","Kush vendos","Vendimi","Data"]),
    ("F. Dokumente që na duhen ende",["#","Dokumenti","Pse na duhet","Personi përgjegjës","Data e pritur"])],
   [("A1 — i njëjti produkt me zgjedhje apo produkt tjetër; modulet e këndeve","1.1–1.8, 2A–2C"),
    ("A2 — si llogariten çmimet e kuzhinave","3.1–3.10"),("A3 — nga vijnë çmimet (divanë, shtretër, tavolina, kolltukë)","4.1–4.9"),
    ("B2 — kuptimi i kodeve të përsëritura","1.1, 1.2"),("B3 — çmimet vendore dhe për eksport, TVSH","5.1–5.7"),
    ("B5 — sjellja e stokut","6.1–6.9"),("B6 — dokumentet që ende nuk janë marrë","8"),("B7 — formati i numrit të ofertës","7.0")]))

CSS = """
@page { size: A4; margin: 16mm 15mm 18mm 15mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10pt; color: #1f1c19; line-height: 1.4; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
.brand { font-family: "Century Gothic", "Segoe UI", sans-serif; font-size: 22pt; letter-spacing: .02em; }
.brand .c { color: #a8834e; } .brand .b { font-weight: 700; }
.cover h1 { font-family: "Century Gothic", "Segoe UI", sans-serif; font-weight: 400; font-size: 26pt; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 6mm; }
.cover .sub { font-size: 13pt; color: #7a7166; letter-spacing: .2em; text-transform: uppercase; }
.cover .box { border: 1px solid #e2d9cc; padding: 6mm; font-size: 10pt; }
h2 { font-family: "Century Gothic", "Segoe UI", sans-serif; font-weight: 400; font-size: 14pt; letter-spacing: .1em; text-transform: uppercase;
     border-bottom: 1.5px solid #a8834e; padding-bottom: 2mm; margin: 0 0 4mm; }
h2.sec { page-break-before: always; }
h3 { font-size: 11pt; margin: 5mm 0 2mm; color: #8a6a3c; }
p, ul, ol { margin: 0 0 3mm; } ul, ol { padding-left: 6mm; }
table.grid { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 9pt; page-break-inside: avoid; }
table.grid th, table.grid td { border: 1px solid #cfc5b7; padding: 1.5mm 2mm; text-align: left; vertical-align: top; }
table.grid th { background: #f1ece4; font-weight: 600; }
table.fill td { height: 9mm; } table.fill td:empty { background: #fbf7f0; }
.cb { display:inline-block; width:3.4mm; height:3.4mm; border:1px solid #9c8f7d; background:#f6f0e6; vertical-align:-0.5mm; margin-right:1mm; } table.fill td.lbl { width: 55mm; background: #faf8f4; }
table.tall td { height: 11mm; }
.qbox { border: 1px solid #cfc5b7; border-left: 3px solid #a8834e; padding: 2.5mm 3mm 3mm; margin: 0 0 4mm; page-break-inside: avoid; }
.q { margin: 0 0 2mm; } .qid { display: inline-block; min-width: 11mm; font-weight: 700; color: #8a6a3c; }
.lab { font-size: 7.5pt; letter-spacing: .12em; color: #7a7166; font-weight: 600; }
.ans { border: 1px solid #d9cfc1; background: #fdfbf7; margin: 1mm 0 2mm; }
.row { display: flex; gap: 4mm; align-items: flex-end; margin-top: 1.5mm; }
.row .f { flex: 1; border-bottom: 1px solid #b9ae9e; height: 6mm; background: #fcf9f3; }
.row .f.s { flex: 0 0 32mm; }
.conf span { margin-right: 4mm; font-size: 8.5pt; }
.offer { display: flex; gap: 2mm; } .offer > div { flex: 1; }
.hint { background: #f7f4ef; padding: 2mm 3mm; border-left: 3px solid #a8834e; }
.thanks { margin-top: 8mm; border: 1px solid #a8834e; padding: 5mm; }
"""

def esc(s): return s

def answer_box(lang, qid, text, size, offers=False):
    L = lambda k: UI[k][lang]
    conf = "".join(f"<span><i class='cb'></i>{v}</span>" for v in L("conf_values"))
    if offers:
        ans = "<div class='offer'>" + "".join(
            f"<div><div class='lab'>{L('offer')} {n}</div><div class='ans' style='height:20mm'></div></div>" for n in (1,2,3)) + "</div>"
    else:
        h = {1: 20, 2: 33, 3: 80}[size]
        ans = f"<div class='lab'>{L('answer')}</div><div class='ans' style='height:{h}mm'></div>"
    return f"""<div class="qbox"><p class="q"><span class="qid">{qid}</span> {text}</p>{ans}
<div class="row"><span class="lab">{L('source')}</span><div class="f"></div><span class="lab">{L('date')}</span><div class="f s"></div></div>
<div class="row conf"><span class="lab">{L('confidence')}</span>&nbsp;{conf}</div>
<div class="row"><span class="lab">{L('notes')}</span><div class="f"></div></div></div>"""

def build(lang):
    parts = [f"""<div class="cover"><div class="brand"><span class="c">ciao</span><span class="b">berto</span></div>
<div><h1>{UI['title'][lang].split(' — ')[1]}</h1><div class="sub">{UI['subtitle'][lang]}</div></div>
<div class="box">{ 'Version for: ____________________ &nbsp;&nbsp; Date sent: ____________ &nbsp;&nbsp; Return by: ____________' if lang=='en' else 'Për: ____________________ &nbsp;&nbsp; Data e dërgimit: ____________ &nbsp;&nbsp; Kthejeni deri më: ____________'}</div></div>""",
             INTRO[lang]]
    for s in SECTIONS:
        parts.append(f"<h2 class='sec'>{s['title'][lang]}</h2>{s['intro'][lang]}")
        for it in s["items"]:
            if it[0] == "html": parts.append(it[1][lang])
            else: parts.append(answer_box(lang, it[1], it[2][lang], it[3], offers=(it[0] == "o")))
    t, intro, cols = SEC8[lang]
    rows = "".join(f"<tr><td>8.{i+1}</td><td>{d}</td>" + "<td></td>"*5 + "</tr>" for i, d in enumerate(DOCS[lang]))
    parts.append(f"<h2 class='sec'>{t}</h2>{intro}<table class='grid fill'><tr>{''.join(f'<th>{c}</th>' for c in cols)}</tr>{rows}</table>")
    parts.append(SEC9[lang])
    parts.append(f"<div class='thanks'><b>{UI['thanks'][lang]}</b><br><br>______________________________________________</div>")
    t, intro, tables, blockers = SEC10[lang]
    parts.append(f"<h2 class='sec'>{t}</h2>{intro}")
    for name, cols in tables:
        if name.startswith("D."):
            body = "".join(f"<tr><td>{b}</td><td>{q}</td><td></td><td></td></tr>" for b, q in blockers)
        else:
            body = ("<tr>" + "<td></td>"*len(cols) + "</tr>") * 4
        parts.append(f"<h3>{name}</h3><table class='grid fill'><tr>{''.join(f'<th>{c}</th>' for c in cols)}</tr>{body}</table>")
    title = UI["title"][lang]
    return f"<!doctype html><html lang='{lang}'><head><meta charset='utf-8'><title>{title}</title><style>{CSS}</style></head><body>{''.join(parts)}</body></html>"


# ---------------------------------------------------------------- departments
DOC_IDS = {  # document checklist rows (8.x) relevant to each department
  "products": [2, 7, 9, 10, 11], "kitchens": [5, 6], "pricing": [1, 4, 6, 12],
  "export": [3, 6], "stock": [8],
}
DEPTS = [
  ("products", B("Products and catalog", "Produktet dhe katalogu"), ["1.", "2."]),
  ("kitchens", B("Kitchens", "Kuzhinat"), ["3."]),
  ("pricing", B("Pricing and sales", "Çmimet dhe shitja"), ["4.", "7."]),
  ("export", B("Export", "Eksporti"), ["5."]),
  ("stock", B("Warehouse and stock", "Magazina dhe stoku"), ["6."]),
]
FOR = B("Department", "Departamenti")

def build_dept(lang, key, name, prefixes):
    parts = [f"""<div class="cover"><div class="brand"><span class="c">ciao</span><span class="b">berto</span></div>
<div><h1>{UI['title'][lang].split(' — ')[1]}</h1><div class="sub">{FOR[lang]}: {name[lang]}</div></div>
<div class="box">{ 'Date sent: ____________ &nbsp;&nbsp; Please return by: ____________ &nbsp;&nbsp; to: ______________________' if lang=='en' else 'Data e dërgimit: ____________ &nbsp;&nbsp; Ju lutemi kthejeni deri më: ____________ &nbsp;&nbsp; te: ______________________'}</div>
<div class="box">{ 'You can type your answers directly into this PDF (open it with Adobe Acrobat Reader or a browser), save it, and send it back by email. Printing and handwriting also works.' if lang=='en' else 'Mund t’i shkruani përgjigjet direkt në këtë PDF (hapeni me Adobe Acrobat Reader ose me shfletues), ruajeni dhe dërgojeni përsëri me email. Mund edhe ta printoni dhe ta plotësoni me dorë.'}</div></div>""",
             INTRO[lang]]
    for sec in SECTIONS:
        if not any(sec["title"][lang].startswith(pfx) for pfx in prefixes):
            continue
        parts.append(f"<h2 class='sec'>{sec['title'][lang]}</h2>{sec['intro'][lang]}")
        for it in sec["items"]:
            if it[0] == "html": parts.append(it[1][lang])
            else: parts.append(answer_box(lang, it[1], it[2][lang], it[3], offers=(it[0] == "o")))
    t, intro, cols = SEC8[lang]
    rows = "".join(f"<tr><td>8.{i}</td><td>{DOCS[lang][i-1]}</td>" + "<td></td>"*5 + "</tr>" for i in DOC_IDS[key])
    parts.append(f"<h2 class='sec'>{t}</h2>{intro}<table class='grid fill'><tr>{''.join(f'<th>{c}</th>' for c in cols)}</tr>{rows}</table>")
    parts.append(SEC9[lang])
    parts.append(f"<div class='thanks'><b>{UI['thanks'][lang]}</b><br><br>______________________________________________</div>")
    html_doc = f"<!doctype html><html lang='{lang}'><head><meta charset='utf-8'><title>{UI['title'][lang]} — {name[lang]}</title><style>{CSS}</style></head><body>{''.join(parts)}</body></html>"
    return html_doc.replace("☐ ", "<i class='cb'></i>")

for lang in ("en", "sq"):
    with open(os.path.join(OUT, f"questionnaire-{lang}.html"), "w", encoding="utf-8") as f:
        f.write(build(lang).replace("☐ ", "<i class='cb'></i>"))
    for key, name, prefixes in DEPTS:
        with open(os.path.join(OUT, f"dept-{key}-{lang}.html"), "w", encoding="utf-8") as f:
            f.write(build_dept(lang, key, name, prefixes))
print("html ok")
