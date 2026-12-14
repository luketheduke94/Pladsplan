
"use strict";
/* ================= 🧠 QUIZ =================
   En blanding af nyheder, facts og sjove spørgsmål. Sværheden tager udgangspunkt i klassetrinnet:
   niveau 1 = 0.–3. klasse, niveau 2 = 4.–6. klasse, niveau 3 = 7.–10. klasse.
   Hvert spørgsmål: [niveau, "fact"|"fun", spørgsmål, [rigtigt svar, forkert, forkert, forkert], forklaring] */
const QUIZ_BANK = [
  // ---------- niveau 1 · facts ----------
  [
    1,
    "fact",
    "Hvor mange ben har en edderkop?",
    ["8", "6", "10", "4"],
    "Edderkopper har 8 ben – insekter har 6.",
  ],
  [1, "fact", "Hvad hedder Danmarks hovedstad?", ["København", "Aarhus", "Odense", "Aalborg"], ""],
  [
    1,
    "fact",
    "Hvilken farve får man, når man blander blå og gul?",
    ["Grøn", "Lilla", "Orange", "Brun"],
    "",
  ],
  [1, "fact", "Hvor mange dage er der i en uge?", ["7", "5", "6", "8"], ""],
  [
    1,
    "fact",
    "Hvilket dyr er det største i verden?",
    ["Blåhvalen", "Elefanten", "Giraffen", "Hvalhajen"],
    "Blåhvalen kan blive omkring 30 meter lang.",
  ],
  [
    1,
    "fact",
    "Hvad kalder man en ko-unge?",
    ["En kalv", "Et føl", "Et lam", "En hvalp"],
    "Føl er hesteunger, lam er fåreunger og hvalpe er hundeunger.",
  ],
  [
    1,
    "fact",
    "Hvor mange årstider er der?",
    ["4", "2", "3", "6"],
    "Forår, sommer, efterår og vinter.",
  ],
  [1, "fact", "Hvad hedder den planet, vi bor på?", ["Jorden", "Mars", "Månen", "Solen"], ""],
  [1, "fact", "Hvor mange måneder er der i et år?", ["12", "10", "11", "13"], ""],
  [1, "fact", "Hvad bliver vand til, når det fryser?", ["Is", "Damp", "Sne", "Sand"], ""],
  [1, "fact", "Hvor mange sider har en trekant?", ["3", "4", "5", "6"], ""],
  [
    1,
    "fact",
    "Hvilken af disse fugle kan ikke flyve?",
    ["Pingvinen", "Mågen", "Spurven", "Ørnen"],
    "Pingviner bruger vingerne til at svømme med.",
  ],
  [
    1,
    "fact",
    "Hvad hedder H.C. Andersens eventyr om en ælling, som alle synes er grim?",
    ["Den grimme ælling", "Prinsessen på ærten", "Fyrtøjet", "Tommelise"],
    "Ællingen vokser op og bliver en smuk svane.",
  ],
  [
    1,
    "fact",
    "Hvilket dyr har en snabel?",
    ["Elefanten", "Næsehornet", "Flodhesten", "Giraffen"],
    "",
  ],
  [1, "fact", "Hvor mange ben har et insekt?", ["6", "8", "4", "10"], ""],
  [1, "fact", "Hvilke dyr laver honning?", ["Bier", "Myrer", "Hvepse", "Sommerfugle"], ""],
  [1, "fact", "Hvad er 5 + 7?", ["12", "11", "13", "10"], ""],
  [1, "fact", "Hvilken måned kommer efter april?", ["Maj", "Marts", "Juni", "Juli"], ""],
  [
    1,
    "fact",
    "Hvad hedder Danmarks flag?",
    ["Dannebrog", "Union Jack", "Stjernebanneret", "Trikoloren"],
    "Dannebrog er et af verdens ældste flag.",
  ],
  [
    1,
    "fact",
    "Hvilket dansk dyr har pigge og går i vinterhi?",
    ["Pindsvinet", "Egernet", "Ræven", "Haren"],
    "",
  ],
  [
    1,
    "fact",
    "Hvad har planter brug for for at kunne vokse?",
    ["Lys og vand", "Mælk og sukker", "Sand og sten", "Is og salt"],
    "",
  ],
  [1, "fact", "Hvor mange minutter er der i en time?", ["60", "100", "30", "24"], ""],
  [
    1,
    "fact",
    "Hvad hedder Danmarks konge?",
    ["Frederik", "Christian", "Henrik", "Harald"],
    "Kong Frederik 10. blev konge i januar 2024.",
  ],
  [1, "fact", "Hvad betyder 'cat' på dansk?", ["Kat", "Hund", "Ko", "Mus"], ""],
  // ---------- niveau 1 · sjove ----------
  [
    1,
    "fun",
    "Gåde: Hvad kan man fange, men ikke kaste?",
    ["En forkølelse", "En bold", "En fisk", "En frisbee"],
    "",
  ],
  [
    1,
    "fun",
    "Gåde: Hvad har mange tænder, men kan ikke bide?",
    ["En kam", "En haj", "En krokodille", "En hund"],
    "",
  ],
  [
    1,
    "fun",
    "Gåde: Hvad bliver vådere, jo mere det tørrer?",
    ["Et håndklæde", "En svamp", "En regnfrakke", "Et vandglas"],
    "",
  ],
  [
    1,
    "fun",
    "Gåde: Hvad har ben, men kan ikke gå?",
    ["Et bord", "En stol med hjul", "En robot", "En edderkop"],
    "En stol har også ben – men et bord er det klassiske svar.",
  ],
  [
    1,
    "fun",
    "Gåde: Hvad går op, men kommer aldrig ned igen?",
    ["Din alder", "En ballon", "En elevator", "Solen"],
    "",
  ],
  [
    1,
    "fun",
    "Hvilket dyr kan sove stående?",
    ["Hesten", "Hunden", "Katten", "Kaninen"],
    "Heste kan låse benene, så de kan døse stående.",
  ],
  [
    1,
    "fun",
    "Hvor mange hjerter har en blæksprutte?",
    ["3", "1", "2", "8"],
    "En blæksprutte (oktopus) har tre hjerter – og blåt blod!",
  ],
  [
    1,
    "fun",
    "Hvilken farve har en isbjørns hud under pelsen?",
    ["Sort", "Hvid", "Lyserød", "Gul"],
    "Den sorte hud hjælper med at holde på varmen fra solen.",
  ],
  [
    1,
    "fun",
    "Hvilket dyr sover med det ene øje åbent?",
    ["Delfinen", "Giraffen", "Grisen", "Ugen"],
    "Delfiner lader den ene halvdel af hjernen sove ad gangen.",
  ],
  [
    1,
    "fun",
    "Hvilken fugl er Danmarks nationalfugl?",
    ["Knopsvanen", "Storken", "Mågen", "Solsorten"],
    "Knopsvanen blev valgt i 1984 – lige som i H.C. Andersens eventyr.",
  ],
  [
    1,
    "fun",
    "Kan en struds flyve?",
    ["Nej", "Ja", "Kun om natten", "Kun korte stykker"],
    "Strudse kan ikke flyve, men de kan løbe over 60 km/t.",
  ],
  [
    1,
    "fun",
    "Hvilket dyr har den længste tunge i forhold til sin krop?",
    ["Kamæleonen", "Giraffen", "Hunden", "Elefanten"],
    "En kamæleons tunge kan være længere end hele dens krop.",
  ],
  // ---------- niveau 2 · facts ----------
  [
    2,
    "fact",
    "Hvilken planet er den største i vores solsystem?",
    ["Jupiter", "Saturn", "Jorden", "Neptun"],
    "",
  ],
  [
    2,
    "fact",
    "Hvor mange regioner er Danmark delt op i?",
    ["5", "3", "7", "14"],
    "Hovedstaden, Sjælland, Syddanmark, Midtjylland og Nordjylland.",
  ],
  [
    2,
    "fact",
    "Hvem skrev 'Den lille havfrue'?",
    ["H.C. Andersen", "Karen Blixen", "Søren Kierkegaard", "Astrid Lindgren"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilket år blev Danmark besat af Tyskland?",
    ["1940", "1914", "1945", "1939"],
    "Besættelsen begyndte den 9. april 1940 og sluttede den 5. maj 1945.",
  ],
  [
    2,
    "fact",
    "Hvad hedder den proces, hvor planter laver sukker ved hjælp af sollys?",
    ["Fotosyntese", "Fordøjelse", "Fordampning", "Forbrænding"],
    "",
  ],
  [
    2,
    "fact",
    "Ved hvor mange grader koger vand ved havets overflade?",
    ["100 °C", "50 °C", "90 °C", "120 °C"],
    "",
  ],
  [
    2,
    "fact",
    "Hvad hedder Grønlands hovedstad?",
    ["Nuuk", "Tórshavn", "Reykjavik", "Ilulissat"],
    "Tórshavn er Færøernes hovedstad, og Reykjavik er Islands.",
  ],
  [
    2,
    "fact",
    "Hvilket kontinent ligger Egypten i?",
    ["Afrika", "Asien", "Europa", "Sydamerika"],
    "",
  ],
  [2, "fact", "Hvad er 12 × 12?", ["144", "124", "132", "154"], ""],
  [
    2,
    "fact",
    "Hvad kalder man et dyr, der kun spiser planter?",
    ["En planteæder", "Et rovdyr", "En altæder", "En parasit"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilken luftart skal vi have for at kunne leve?",
    ["Ilt", "Kuldioxid", "Helium", "Brint"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilken konge rejste den store Jellingsten?",
    ["Harald Blåtand", "Gorm den Gamle", "Knud den Store", "Svend Tveskæg"],
    "Stenen kaldes Danmarks dåbsattest.",
  ],
  [
    2,
    "fact",
    "Hvor mange spillere har et fodboldhold på banen ad gangen?",
    ["11", "10", "9", "12"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilket sprog taler man i Brasilien?",
    ["Portugisisk", "Spansk", "Brasiliansk", "Fransk"],
    "",
  ],
  [
    2,
    "fact",
    "Hvad hedder verdens højeste bjerg?",
    ["Mount Everest", "K2", "Mont Blanc", "Kilimanjaro"],
    "Mount Everest er ca. 8.849 meter højt.",
  ],
  [
    2,
    "fact",
    "Hvilket organ pumper blodet rundt i kroppen?",
    ["Hjertet", "Lungerne", "Leveren", "Maven"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilket land er det største i verden målt i areal?",
    ["Rusland", "Canada", "Kina", "USA"],
    "",
  ],
  [
    2,
    "fact",
    "Hvilket år fik Danmark sin første grundlov?",
    ["1849", "1660", "1901", "1915"],
    "Grundloven blev underskrevet den 5. juni 1849 – derfor er der grundlovsdag.",
  ],
  [
    2,
    "fact",
    "Hvad betyder 'butterfly' på dansk?",
    ["Sommerfugl", "Smørblomst", "Flue", "Fugl"],
    "",
  ],
  [
    2,
    "fact",
    "Hvor mange knogler har et voksent menneske?",
    ["206", "106", "306", "56"],
    "Babyer har flere – nogle knogler vokser sammen senere.",
  ],
  [
    2,
    "fact",
    "Hvad er den kemiske betegnelse for vand?",
    ["H₂O", "CO₂", "O₂", "NaCl"],
    "To brintatomer og ét iltatom.",
  ],
  [
    2,
    "fact",
    "Hvad er Danmarks længste å?",
    ["Gudenå", "Skjern Å", "Suså", "Ribe Å"],
    "Gudenåen er ca. 160 km lang.",
  ],
  [
    2,
    "fact",
    "Hvilken planet kaldes 'den røde planet'?",
    ["Mars", "Venus", "Jupiter", "Merkur"],
    "",
  ],
  [2, "fact", "Hvad hedder Færøernes hovedstad?", ["Tórshavn", "Nuuk", "Klaksvík", "Bergen"], ""],
  [2, "fact", "Hvad er det engelske ord for 'vindue'?", ["Window", "Wind", "Wall", "Door"], ""],
  // ---------- niveau 2 · sjove ----------
  [
    2,
    "fun",
    "Hvilket dyr har fingeraftryk, der ligner menneskers så meget, at de kan forveksles?",
    ["Koalaen", "Chimpansen", "Hunden", "Pandaen"],
    "",
  ],
  [
    2,
    "fun",
    "Hvad kalder man en flok krager på engelsk?",
    ["A murder", "A party", "A school", "A gang"],
    "'A murder of crows' – en flok fisk hedder til gengæld 'a school'.",
  ],
  [
    2,
    "fun",
    "Hvilket stort dyr kan ikke hoppe?",
    ["Elefanten", "Kænguruen", "Hesten", "Bjørnen"],
    "",
  ],
  [
    2,
    "fun",
    "Hvilken mad kan holde sig i tusindvis af år, hvis den opbevares rigtigt?",
    ["Honning", "Brød", "Ost", "Æbler"],
    "Man har fundet spiselig honning i gamle egyptiske grave.",
  ],
  [
    2,
    "fun",
    "Hvor mange øjne har en bi?",
    ["5", "2", "4", "8"],
    "To store øjne og tre små øjne på toppen af hovedet.",
  ],
  [
    2,
    "fun",
    "Hvilket dyr sover op til omkring 20 timer i døgnet?",
    ["Koalaen", "Hesten", "Giraffen", "Spurven"],
    "",
  ],
  [
    2,
    "fun",
    "Gåde: Jo mere du tager, jo mere efterlader du. Hvad er det?",
    ["Fodspor", "Penge", "Kager", "Billeder"],
    "",
  ],
  [
    2,
    "fun",
    "Hvilket bogstav findes ikke i navnet på nogen af USA's 50 delstater?",
    ["Q", "Z", "X", "J"],
    "Z findes i Arizona, X i Texas og J i New Jersey.",
  ],
  [
    2,
    "fun",
    "Hvilken farve har flamingoer, når de kommer ud af ægget?",
    ["Grå", "Lyserød", "Orange", "Blå"],
    "De bliver lyserøde af farvestofferne i den mad, de spiser.",
  ],
  [
    2,
    "fun",
    "Hvem er en sandwich opkaldt efter?",
    ["En engelsk jarl", "En dansk bager", "En italiensk kok", "En fransk konge"],
    "Jarlen af Sandwich ville kunne spise uden at slippe spillekortene.",
  ],
  [
    2,
    "fun",
    "Hvilket dyr har blåt blod?",
    ["Blæksprutten", "Hunden", "Ørnen", "Frøen"],
    "Blodet indeholder kobber i stedet for jern.",
  ],
  [
    2,
    "fun",
    "Gåde: Hvad har en hals, men intet hoved?",
    ["En flaske", "En slange", "En giraf", "En guitar uden strenge"],
    "",
  ],
  [
    2,
    "fun",
    "Hvilken fugl kan dreje hovedet ca. 270 grader?",
    ["Uglen", "Duen", "Papegøjen", "Strudsen"],
    "",
  ],
  // ---------- niveau 3 · facts ----------
  [
    3,
    "fact",
    "Hvilket år faldt Berlinmuren?",
    ["1989", "1961", "1991", "1979"],
    "Muren blev bygget i 1961 og faldt den 9. november 1989.",
  ],
  [
    3,
    "fact",
    "Hvor mange medlemmer har Folketinget?",
    ["179", "175", "150", "200"],
    "175 vælges i Danmark, 2 på Færøerne og 2 i Grønland.",
  ],
  [
    3,
    "fact",
    "Hvilket grundstof har det kemiske tegn Fe?",
    ["Jern", "Fluor", "Fosfor", "Bly"],
    "Fe kommer af det latinske ord ferrum.",
  ],
  [
    3,
    "fact",
    "Hvem skrev 'Romeo og Julie'?",
    ["William Shakespeare", "Charles Dickens", "H.C. Andersen", "Ludvig Holberg"],
    "",
  ],
  [
    3,
    "fact",
    "Hvad kaldes det, at magten er delt mellem den lovgivende, udøvende og dømmende magt?",
    ["Magtens tredeling", "Parlamentarisme", "Monarki", "Folkeafstemning"],
    "Idéen kommer fra den franske filosof Montesquieu.",
  ],
  [3, "fact", "Hvilket år sluttede Anden Verdenskrig?", ["1945", "1944", "1918", "1949"], ""],
  [
    3,
    "fact",
    "Hvor hurtigt bevæger lyset sig ca.?",
    ["300.000 km i sekundet", "300 km i sekundet", "30.000 km i timen", "3 mio. km i sekundet"],
    "",
  ],
  [
    3,
    "fact",
    "Hvem udviklede relativitetsteorien?",
    ["Albert Einstein", "Isaac Newton", "Niels Bohr", "Galileo Galilei"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilket år blev Danmark medlem af EF (i dag EU)?",
    ["1973", "1957", "1992", "1986"],
    "",
  ],
  [
    3,
    "fact",
    "Hvad er hovedstaden i Australien?",
    ["Canberra", "Sydney", "Melbourne", "Perth"],
    "Mange tror, det er Sydney.",
  ],
  [3, "fact", "Hvad er 2¹⁰?", ["1024", "512", "100", "2048"], ""],
  [
    3,
    "fact",
    "Hvilken del af cellen kaldes 'cellens kraftværk'?",
    ["Mitokondrien", "Cellekernen", "Cellemembranen", "Ribosomet"],
    "",
  ],
  [
    3,
    "fact",
    "Hvem var statsminister, da Danmark blev besat den 9. april 1940?",
    ["Thorvald Stauning", "Erik Scavenius", "Vilhelm Buhl", "Hans Hedtoft"],
    "",
  ],
  [3, "fact", "Hvilket år erklærede USA sig uafhængigt?", ["1776", "1789", "1492", "1865"], ""],
  [
    3,
    "fact",
    "Hvilket land har flest indbyggere i verden?",
    ["Indien", "Kina", "USA", "Indonesien"],
    "Indien overhalede Kina i 2023.",
  ],
  [
    3,
    "fact",
    "Hvad betyder ordet 'demokrati' oprindeligt?",
    ["Folkestyre", "Flertal", "Frihed", "Valg"],
    "Af græsk demos (folk) og kratos (magt/styre).",
  ],
  [
    3,
    "fact",
    "Hvem malede Mona Lisa?",
    ["Leonardo da Vinci", "Michelangelo", "Vincent van Gogh", "Rembrandt"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilket sprog har flest mennesker som modersmål?",
    ["Mandarin-kinesisk", "Engelsk", "Spansk", "Hindi"],
    "Engelsk har dog flest, når man tæller dem med, der har det som andetsprog.",
  ],
  [
    3,
    "fact",
    "Hvor lang tid må der højst gå mellem to folketingsvalg?",
    ["4 år", "3 år", "5 år", "6 år"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilket år fik danske kvinder valgret til Folketinget?",
    ["1915", "1849", "1901", "1945"],
    "",
  ],
  [
    3,
    "fact",
    "What is the past tense of 'go'?",
    ["Went", "Goed", "Gone", "Going"],
    "'Gone' er perfektum participium: I have gone.",
  ],
  [
    3,
    "fact",
    "Hvad kalder man den mindste del af et grundstof, som stadig har stoffets egenskaber?",
    ["Et atom", "Et molekyle", "En celle", "En elektron"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilken valuta bruger man i Sverige?",
    ["Svenske kroner", "Euro", "Svenske mark", "Danske kroner"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilken amerikansk præsident afskaffede slaveriet under borgerkrigen?",
    ["Abraham Lincoln", "George Washington", "Thomas Jefferson", "John F. Kennedy"],
    "",
  ],
  [
    3,
    "fact",
    "Hvilket år blev Danmark luthersk ved reformationen?",
    ["1536", "1660", "1849", "1397"],
    "I 1536 blev Danmark luthersk under Christian 3.",
  ],
  // ---------- niveau 3 · sjove ----------
  [
    3,
    "fun",
    "Hvilken af disse frugter er botanisk set et bær?",
    ["Bananen", "Jordbærret", "Hindbærret", "Kirsebærret"],
    "Jordbær og hindbær er botanisk ikke bær – men bananen er.",
  ],
  [
    3,
    "fun",
    "Hvor mange sekunder er der i et døgn?",
    ["86.400", "36.000", "60.000", "144.000"],
    "24 × 60 × 60 = 86.400.",
  ],
  [
    3,
    "fun",
    "Hvilket land har et flag, der ikke er firkantet?",
    ["Nepal", "Schweiz", "Japan", "Brasilien"],
    "Nepals flag består af to trekanter. Schweiz' flag er kvadratisk – men stadig firkantet.",
  ],
  [
    3,
    "fun",
    "Kleopatra levede tættere i tid på … end på bygningen af den store pyramide i Giza?",
    ["Månelandingen", "Vikingetiden", "Romerrigets fald", "Opfindelsen af bogtrykkerkunsten"],
    "Pyramiden er ca. 4.500 år gammel – Kleopatra levede for ca. 2.050 år siden.",
  ],
  [
    3,
    "fun",
    "Ca. hvor stor en del af en voksens krop er vand?",
    ["60 %", "20 %", "40 %", "90 %"],
    "",
  ],
  [
    3,
    "fun",
    "Gåde: Jeg taler uden mund og hører uden ører. Hvad er jeg?",
    ["Et ekko", "En telefon", "En radio", "Et spøgelse"],
    "",
  ],
  [
    3,
    "fun",
    "Hvilket lille dyr kan overleve ude i rummet?",
    ["Bjørnedyret", "Kakerlakken", "Myren", "Regnormen"],
    "Bjørnedyr er under 1 mm og kan tåle ekstrem kulde, varme og stråling.",
  ],
  [
    3,
    "fun",
    "Universitetet i Oxford er ældre end …?",
    ["Aztekerriget", "Vikingetiden", "Romerriget", "Pyramiderne"],
    "Der blev undervist i Oxford fra omkring 1096 – Tenochtitlan blev grundlagt i 1325.",
  ],
  [
    3,
    "fun",
    "Forskere mener, at det måske regner med diamanter på …?",
    ["Neptun", "Mars", "Månen", "Merkur"],
    "Trykket dybt inde i planeten kan presse kulstof sammen til diamanter.",
  ],
  [
    3,
    "fun",
    "Hvor længe varede den korteste krig, man kender til (England mod Zanzibar i 1896)?",
    ["Ca. 40 minutter", "Ca. 1 dag", "Ca. 1 uge", "Ca. 5 timer"],
    "",
  ],
  [
    3,
    "fun",
    "Ordet karantæne kommer fra italiensk. Hvad betød det?",
    ["40 dage", "Lukket dør", "Syg mand", "Isoleret ø"],
    "Skibe skulle vente 40 dage (quaranta giorni), før de måtte gå i land.",
  ],
  [
    3,
    "fun",
    "Hvilket af disse ord er et palindrom (kan læses ens begge veje)?",
    ["Regninger", "Kajak-tur", "Sommer", "Ananas"],
    "R-E-G-N-I-N-G-E-R – prøv selv baglæns! (Kajak er også et palindrom.)",
  ],
  [
    3,
    "fun",
    "Hvad er 'hippopotomonstrosesquippedaliofobi' angst for?",
    ["Lange ord", "Flodheste", "Monstre", "Store dyr"],
    "Navnet er ret ondt valgt …",
  ],
];

/* ---------- nyhedsspørgsmål: hvilket ord mangler i dagens overskrift? ---------- */
const QUIZ_STOP = new Set(
  "efter mellem mod over under ikke kunne skulle havde været bliver blevet siger sagde skal også hvis eller derfor fordi måske mange flere andre allerede stadig igennem omkring with from that this have will been their about after into over than they more what when which would could there".split(
    " ",
  ),
);
function quizNewsQuestions() {
  const items = (
    NEWS.items && NEWS.items.length ? NEWS.items : (DB.newsCache && DB.newsCache.items) || []
  ).filter((x) => x.t);
  if (items.length < 3) return [];
  const words = (t) =>
    t
      .split(/\s+/)
      .map((w) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ""))
      .filter((w) => w.length >= 5 && !QUIZ_STOP.has(w.toLowerCase()) && !/^\d+$/.test(w));
  const pool = [...new Set(items.flatMap((x) => words(x.t)))];
  const out = [];
  items.forEach((it) => {
    const ws = words(it.t).slice(1); // det første ord giver for let et hint
    if (!ws.length) return;
    const ans = ws.sort((a, b) => b.length - a.length)[0];
    const wrong = shuffle(pool.filter((w) => w.toLowerCase() !== ans.toLowerCase())).slice(0, 3);
    if (wrong.length < 3) return;
    const q = it.t.replace(ans, "_____");
    out.push([
      2,
      "news",
      `Hvilket ord mangler i nyheden? “${q}”`,
      [ans, ...wrong],
      `Hele overskriften: “${it.t}”`,
      it.l,
    ]);
  });
  return out;
}

/* ---------- hold: grupperne fra fanen Grupper dyster mod hinanden ---------- */
// teams = { src: "cur" | indeks i gemte grupper, list: [{ n, m: [elever] }], pts: [], turn, mode: "turn" | "all" }
function quizTeamSources() {
  const G = cls().groups || {};
  const out = [];
  if (G.sets && G.sets.length)
    out.push({ v: "cur", n: "De nuværende grupper", sets: G.sets, names: G.names || [] });
  (G.saved || []).forEach((sv, i) =>
    out.push({ v: String(i), n: "💾 " + sv.name, sets: sv.sets, names: sv.names || [] }),
  );
  return out;
}
function quizSetTeams(v) {
  const C = quizCfg();
  if (!v) {
    C.teams = null;
    return;
  }
  const src = quizTeamSources().find((x) => x.v === v);
  if (!src) return;
  const list = src.sets
    .map((g, gi) => ({ n: gName(src.names, gi), m: g.slice() }))
    .filter((t) => t.m.length);
  C.teams = {
    src: v,
    label: src.n,
    list,
    pts: list.map(() => 0),
    turn: 0,
    mode: (C.teams && C.teams.mode) || "turn",
  };
}
function quizTeamsHtml(big) {
  const T = quizCfg().teams;
  if (!T) return "";
  const max = Math.max(...T.pts);
  return `<div class="qz-teams ${big ? "big" : ""}">${T.list
    .map((t, i) => {
      const turn = T.mode === "turn" && i === T.turn;
      const lead = max > 0 && T.pts[i] === max;
      const mark =
        QZ.shown && T.mode === "all"
          ? `<button class="qz-tp ${QZ.right && QZ.right.has(i) ? "on" : ""}" data-qzright="${i}" title="Gruppen svarede rigtigt">✓</button>`
          : "";
      return `<div class="qz-team ${turn ? "turn" : ""}" style="--tc:${COLORS[(i * 3 + 1) % COLORS.length]}" title="${esc(t.m.join(", "))}">
        ${turn ? `<span class="qz-turn">Jeres tur</span>` : ""}<b>${lead ? "👑 " : ""}${esc(t.n)}</b><span class="qz-pts">${T.pts[i]}</span>${mark}
        ${big ? "" : `<span class="qz-adj"><button data-qzadj="${i}|-1" title="Træk et point fra">−</button><button data-qzadj="${i}|1" title="Giv et point">+</button></span>`}</div>`;
    })
    .join("")}</div>`;
}
// når svaret vises: i tur-tilstand får gruppen, der svarede, automatisk et point for et rigtigt svar
function quizScore() {
  const T = quizCfg().teams;
  if (!T || QZ.scored) return;
  QZ.scored = true;
  QZ.right = new Set();
  if (!QZ.opts) return save(); // åbent spørgsmål: læreren afgør det med ✓/✗
  if (T.mode === "turn" && QZ.pick !== null && QZ.opts[QZ.pick].ok) {
    T.pts[T.turn]++;
    QZ.gain = T.turn;
  }
  save();
}
function quizAdvanceTurn() {
  const T = quizCfg().teams;
  if (T && T.mode === "turn" && QZ.scored) T.turn = (T.turn + 1) % T.list.length;
}

/* ---------- valg og visning ---------- */
const QZ = { q: null, opts: null, pick: null, shown: false, used: new Set() };
function quizCfg() {
  const c = cls();
  if (c.quiz === undefined || c.quiz.grade === undefined) {
    const m =
      (c.name || "").match(/(\d{1,2})\s*\.?\s*(kl|klasse|\.)/i) ||
      (c.name || "").match(/^(\d{1,2})\b/);
    c.quiz = { grade: m && +m[1] <= 10 ? +m[1] : 5, diff: 0, kind: "mix" };
  }
  return c.quiz;
}
const quizLevel = () => {
  const C = quizCfg();
  const base = C.grade <= 3 ? 1 : C.grade <= 6 ? 2 : 3;
  return clamp(base + (+C.diff || 0), 1, 3);
};
function quizNext() {
  const C = quizCfg();
  // lærerens egen quiz (quizbyg.js)
  const z = C.src && typeof myQuiz === "function" ? myQuiz(C.src) : null;
  if (C.src && !z) C.src = "";
  if (z) {
    if (!QZ.my || QZ.my.id !== z.id || QZ.my.n !== z.qs.length) {
      const order = z.qs.map((_, i) => i);
      QZ.my = { id: z.id, n: z.qs.length, order: z.mix ? shuffle(order) : order, i: -1 };
    }
    QZ.my.i++;
    QZ.pick = null;
    QZ.shown = false;
    QZ.scored = false;
    QZ.gain = null;
    QZ.right = null;
    QZ.judged = null;
    if (QZ.my.i >= QZ.my.order.length) {
      QZ.q = null;
      QZ.done = true;
      return;
    }
    QZ.done = false;
    const x = z.qs[QZ.my.order[QZ.my.i]];
    QZ.q = [0, "my", x.q, x.a, x.x || ""];
    QZ.opts = x.a.length > 1 ? shuffle(x.a.map((t, i) => ({ t, ok: i === 0 }))) : null;
    return;
  }
  QZ.my = null;
  QZ.done = false;
  const lvl = quizLevel();
  let kinds = C.kind === "mix" ? ["news", "fact", "fun"] : [C.kind];
  // nyheder kræver internet og er for svære til de mindste
  let news = kinds.includes("news") && lvl >= 2 ? quizNewsQuestions() : [];
  if (!news.length) kinds = kinds.filter((k) => k !== "news");
  if (!kinds.length) kinds = ["fact", "fun"];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  let L = kind === "news" ? news : QUIZ_BANK.filter((q) => q[1] === kind && q[0] === lvl);
  let fresh = L.filter((q) => !QZ.used.has(q[2]));
  if (!fresh.length) {
    L.forEach((q) => QZ.used.delete(q[2]));
    fresh = L;
  }
  const q = fresh[Math.floor(Math.random() * fresh.length)];
  if (!q) return;
  QZ.used.add(q[2]);
  QZ.q = q;
  QZ.opts = shuffle(q[3].map((t, i) => ({ t, ok: i === 0 })));
  QZ.pick = null;
  QZ.shown = false;
  QZ.scored = false;
  QZ.gain = null;
  QZ.right = null;
  if (kind === "news" && C.kind === "news" && !news.length) newsLoad(false);
}
const QUIZ_KIND = { news: "📰 Nyheder", fact: "💡 Facts", fun: "😄 Sjovt" };
function renderQuiz(el, big) {
  const C = quizCfg();
  if (!QZ.q && !QZ.done) quizNext();
  const own = C.src && typeof myQuiz === "function" ? myQuiz(C.src) : null;
  if (!own && C.kind !== "fact" && C.kind !== "fun" && !NEWS.items && !NEWS.busy) newsLoad(false);
  let h = big ? "" : modHead("quiz");
  const mine = typeof myQuizzes === "function" ? myQuizzes() : [];
  if (!big)
    h += `<div class="row small qz-set"><select data-qzsrc title="Vælg en af dine egne quizzer eller de indbyggede spørgsmål">
        <option value="">🎲 Indbyggede spørgsmål</option>
        ${mine.map((z) => `<option value="${esc(z.id)}" ${own && own.id === z.id ? "selected" : ""}>📝 ${esc(z.n)} (${z.qs.length})</option>`).join("")}
        <option value="__new">＋ Lav en ny quiz …</option></select>
        ${own ? `<button class="chip-btn" data-qzb="edit" title="Ret quizzen">✏️ Ret</button><button class="chip-btn" data-qz="restart" title="Start quizzen forfra">↺ Forfra</button>` : `<button class="chip-btn" data-qzb="new" title="Lav din egen quiz">🧠 Quizbygger</button>`}</div>`;
  if (!big && !own)
    h += `<div class="row small qz-set">
      <select data-qzgrade title="Klassetrin">${Array.from({ length: 11 }, (_, g) => `<option value="${g}" ${C.grade === g ? "selected" : ""}>${g}. klasse</option>`).join("")}</select>
      <div class="seg mini">${[
        [-1, "Lettere"],
        [0, "Passende"],
        [1, "Sværere"],
      ]
        .map(
          ([d, n]) =>
            `<button data-qzdiff="${d}" class="${+C.diff === d ? "on" : ""}">${n}</button>`,
        )
        .join("")}</div>
      <div class="seg mini">${[
        ["mix", "Blandet"],
        ["news", "📰"],
        ["fact", "💡"],
        ["fun", "😄"],
      ]
        .map(
          ([k, n]) =>
            `<button data-qzkind="${k}" class="${C.kind === k ? "on" : ""}" title="${k === "mix" ? "Blandet" : QUIZ_KIND[k]}">${n}</button>`,
        )
        .join("")}</div></div>`;
  if (!big)
    h += `<div class="row small qz-set">
        <select data-qzteams title="Lad grupperne fra fanen Grupper dyste mod hinanden">
          <option value="">👥 Ingen hold – hele klassen</option>
          ${quizTeamSources()
            .map(
              (x) =>
                `<option value="${x.v}" ${C.teams && C.teams.src === x.v ? "selected" : ""}>${esc(x.n)} (${x.sets.filter((g) => g.length).length} grupper)</option>`,
            )
            .join("")}
        </select>
        ${
          C.teams
            ? `<div class="seg mini">${[
                ["turn", "Skiftes til at svare"],
                ["all", "Alle svarer"],
              ]
                .map(
                  ([k, n]) =>
                    `<button data-qzmode="${k}" class="${C.teams.mode === k ? "on" : ""}">${n}</button>`,
                )
                .join(
                  "",
                )}</div><button class="chip-btn" data-qz="reset" title="Nulstil pointene">↺ Nulstil</button>`
            : quizTeamSources().length
              ? ""
              : `<span class="muted">Lav grupper under <a href="#" data-go="grupper">Grupper</a> for at dyste i hold.</span>`
        }</div>`;
  h += quizTeamsHtml(big);
  const q = QZ.q;
  if (!q && QZ.done && own) {
    const T0 = C.teams;
    let res = "";
    if (T0) {
      const max = Math.max(...T0.pts);
      const win = T0.list.filter((t, i) => T0.pts[i] === max && max > 0).map((t) => t.n);
      res = win.length ? `<div class="qz-res ok">🏆 ${esc(win.join(" og "))} vandt med ${max} point!</div>` : "";
    }
    el.innerHTML =
      h +
      `<div class="qz ${big ? "big" : ""}"><div class="qz-q">🏁 Quizzen “${esc(own.n)}” er slut</div>${res}<div class="row center qz-ctl"><button class="b fun ${big ? "big" : ""}" data-qz="restart">↺ Start forfra</button></div></div>`;
    return;
  }
  if (!q) {
    el.innerHTML = h + `<p class="empty-s">Ingen spørgsmål fundet.</p>`;
    return;
  }
  const T = C.teams;
  h += `<div class="qz ${big ? "big" : ""}">`;
  const openQ = !QZ.opts;
  if (T && QZ.shown && T.mode === "turn" && openQ)
    h +=
      QZ.judged === null || QZ.judged === undefined
        ? `<div class="qz-res">Svarede ${esc(T.list[T.turn].n)} rigtigt? <button class="b soft" data-qzopen="1">✓ Rigtigt</button> <button class="b soft" data-qzopen="0">✗ Ikke rigtigt</button></div>`
        : `<div class="qz-res ${QZ.judged ? "ok" : "bad"}">${QZ.judged ? `🎉 Rigtigt! ${esc(T.list[T.turn].n)} får et point` : `Ingen point til ${esc(T.list[T.turn].n)} denne gang`}</div>`;
  else if (T && QZ.shown && T.mode === "turn")
    h += `<div class="qz-res ${QZ.gain !== null ? "ok" : "bad"}">${
      QZ.gain !== null
        ? `🎉 Rigtigt! ${esc(T.list[QZ.gain].n)} får et point`
        : QZ.pick === null
          ? `${esc(T.list[T.turn].n)} svarede ikke`
          : `Ikke rigtigt, ${esc(T.list[T.turn].n)} – ingen point denne gang`
    }</div>`;
  if (T && QZ.shown && T.mode === "all")
    h += `<div class="qz-res">Klik ✓ ved de grupper, der svarede rigtigt.</div>`;
  h += `<span class="chip qz-kind">${
    q[1] === "my" && own ? `📝 ${esc(own.n)} · ${QZ.my.i + 1} af ${QZ.my.order.length}` : `${QUIZ_KIND[q[1]]} · ${["", "0.–3. kl.", "4.–6. kl.", "7.–10. kl."][q[0]]}`
  }</span>
    <div class="qz-q">${esc(q[2])}</div>
    ${openQ ? (QZ.shown ? `<div class="qz-ans">${esc(q[3][0])}</div>` : `<div class="qz-ans hide">?</div>`) : ""}
    <div class="qz-opts" ${openQ ? "hidden" : ""}>${(QZ.opts || [])
      .map((o, i) => {
        const cls2 = QZ.shown
          ? o.ok
            ? "ok"
            : QZ.pick === i
              ? "bad"
              : "dim"
          : QZ.pick === i
            ? "picked"
            : "";
        return `<button class="qz-o ${cls2}" data-qzpick="${i}"><b>${"ABCD"[i]}</b>${esc(o.t)}</button>`;
      })
      .join("")}</div>
    ${QZ.shown && (q[4] || q[5]) ? `<p class="qz-x">${esc(q[4] || "")}${q[5] ? ` <a href="${safeUrl(q[5])}" target="_blank" rel="noopener">Læs nyheden</a>` : ""}</p>` : ""}
    <div class="row center qz-ctl">${
      QZ.shown
        ? `<button class="b fun ${big ? "big" : ""}" data-qz="next">${own && QZ.my && QZ.my.i + 1 >= QZ.my.order.length ? "Afslut quizzen 🏁" : "Næste spørgsmål ▶"}</button>`
        : `<button class="b primary ${big ? "big" : ""}" data-qz="show">👀 Vis svaret</button><button class="b soft" data-qz="skip" title="Spring over">⏭</button>`
    }</div></div>`;
  el.innerHTML = h;
}
function quizRedraw() {
  document.querySelectorAll("#wQuiz").forEach((e) => renderQuiz(e, false));
  if (boardOpen() && bdShow.includes("quiz")) renderBoard();
}
document.addEventListener("click", (e) => {
  const p = e.target.closest("[data-qzpick]");
  if (p) {
    if (!QZ.shown) QZ.pick = +p.dataset.qzpick;
    return quizRedraw();
  }
  const d = e.target.closest("[data-qzdiff]");
  if (d) {
    quizCfg().diff = +d.dataset.qzdiff;
    save();
    quizNext();
    return quizRedraw();
  }
  const k = e.target.closest("[data-qzkind]");
  if (k) {
    quizCfg().kind = k.dataset.qzkind;
    save();
    if (k.dataset.qzkind !== "fact" && k.dataset.qzkind !== "fun") newsLoad(false);
    quizNext();
    return quizRedraw();
  }
  const b = e.target.closest("[data-qz]");
  if (!b) return;
  if (b.dataset.qz === "reset") {
    const T = quizCfg().teams;
    if (T && confirm("Nulstil pointene for alle grupper?")) {
      T.pts = T.list.map(() => 0);
      T.turn = 0;
      save();
    }
    return quizRedraw();
  }
  if (b.dataset.qz === "restart") {
    QZ.my = null;
    QZ.done = false;
    const T = quizCfg().teams;
    if (T) {
      T.pts = T.list.map(() => 0);
      T.turn = 0;
      save();
    }
    quizNext();
    return quizRedraw();
  }
  if (b.dataset.qz === "show") {
    QZ.shown = true;
    quizScore();
  } else {
    quizAdvanceTurn();
    quizNext();
  }
  quizRedraw();
});
document.addEventListener("click", (e) => {
  const T = cls().quiz && cls().quiz.teams;
  const m = e.target.closest("[data-qzmode]");
  if (m && T) {
    T.mode = m.dataset.qzmode;
    save();
    return quizRedraw();
  }
  const r = e.target.closest("[data-qzright]");
  if (r && T && QZ.right) {
    const i = +r.dataset.qzright;
    if (QZ.right.has(i)) {
      QZ.right.delete(i);
      T.pts[i]--;
    } else {
      QZ.right.add(i);
      T.pts[i]++;
    }
    save();
    return quizRedraw();
  }
  const op = e.target.closest("[data-qzopen]");
  if (op && T && QZ.shown && (QZ.judged === null || QZ.judged === undefined)) {
    QZ.judged = op.dataset.qzopen === "1";
    if (QZ.judged) {
      T.pts[T.turn]++;
      QZ.gain = T.turn;
    }
    save();
    return quizRedraw();
  }
  const qb = e.target.closest("[data-qzb]");
  if (qb) return quizBuilder(qb.dataset.qzb === "edit" ? { id: quizCfg().src } : {});
  const a = e.target.closest("[data-qzadj]");
  if (a && T) {
    const [i, d] = a.dataset.qzadj.split("|").map(Number);
    T.pts[i] = Math.max(0, T.pts[i] + d);
    save();
    return quizRedraw();
  }
});
document.addEventListener("change", (e) => {
  const sr = e.target.closest("[data-qzsrc]");
  if (sr) {
    if (sr.value === "__new") {
      sr.value = quizCfg().src || "";
      return quizBuilder({});
    }
    return quizUse(sr.value);
  }
  const t = e.target.closest("[data-qzteams]");
  if (t) {
    quizSetTeams(t.value);
    save();
    return quizRedraw();
  }
  const g = e.target.closest("[data-qzgrade]");
  if (!g) return;
  quizCfg().grade = +g.value;
  save();
  quizNext();
  quizRedraw();
});

WIDGETS.quiz = { n: "🧠 Quiz", f: renderQuiz };

