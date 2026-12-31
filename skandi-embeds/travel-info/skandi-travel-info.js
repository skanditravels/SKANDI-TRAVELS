(()=>{
"use strict";
const SOURCE="SKANDI_PUBLIC_TRAVEL_INFO";
const PARENT="SKANDI_WIX_PARENT";
const VERSION="SKANDI-TRAVEL-INFO-V12";
const STAFF_PREVIEW=window.parent!==window&&document.querySelector('meta[name="skandi-inventory-travel-info-preview"][content="true"]')!==null;
const PAGE_SIZE=24;
const BOOTSTRAP_WATCHDOG_MS=20000;
const INITIAL_BRIDGE_WATCHDOG_MS=30000;
const REDUCED=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true;

/* SERVER STATE */
let DATA={
  airlines:[],airports:[],hotels:[],transfers:[],tours:[],activities:[],tickets:[],
  helpCenter:{groups:[],topics:[]},articles:[],travelRequirements:[]
};

/* UI STATE */
const STATE={
  dataState:"idle",
  language:"EN",
  directoryQuery:"",
  lastGuideTabs:new Map(),
  trail:[], returning:false, planIndex:null, dayRequest:null, dayTimer:0, dayOpen:false,
  tripOpen:false,tripState:"idle",tripList:[],tripDetail:null,tripSelection:"",tripRequest:null,tripSerial:0,
  initialSectionApplied:false,
  activeLibrary:"faq",
  browse:"guides",savedGuides:new Set(),collectionLimit:PAGE_SIZE,
  activeJourneyGroup:"",
  activeDetail:null,
  airlineLeg:null,airlineFare:null,
  activeAirlineTab:"before",
  activeAirportTab:"overview",
  activeAirportBoardType:"departures",
  airportJourney:"departures",
  airportLookup:{},
  airportLookupSerial:0,
  airportSecurityTerminal:"",
  airportShowEarlier:false,
  airportContexts:new Map(),
  airportContextPending:new Set(),
  airportContextRequest:null,
  airportFlights:new Map(),
  airportFlightPending:new Set(),
  airportFlightRequest:null,
  airportRequestSerial:0,
  airportFlightRequestSerial:0,
  swedaviaLanguage:"en",
  swedaviaSections:new Map(),
  swedaviaRequestSerial:0,
  swedaviaFilters:{},
  searchIndex:[],
  searchOpen:false,
  searchQuery:"",
  searchCursor:0,
  visibleCount:PAGE_SIZE,
  detailReturnFocus:null,
  homeScrollY:0,
  overlayMode:"",
  overlayReturnFocus:null,
  requirementsPending:false,
  supportPending:false,
  aircraftBundles:new Map(),
  aircraftPending:new Map(),
  aircraftRequestSerial:0,
  weatherCache:new Map(),
  weatherPending:new Set()
};

const $=id=>document.getElementById(id);
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const text=v=>String(v??"").trim();
const lower=v=>text(v).toLowerCase();
const num=v=>Number.isFinite(Number(v))?Number(v):null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const human=v=>text(v).replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const uniq=a=>[...new Set(arr(a).map(text).filter(Boolean))];
const safeInternal=p=>/^\/(?!\/)[^\s]*$/.test(text(p));
const safeExternal=u=>{try{const x=new URL(text(u));return x.protocol==="https:"?x.href:""}catch(_){return""}};
const movement=()=>REDUCED?"auto":"smooth";
const TI_COPY={"Travel Info":{"EN":"Travel Info","SV":"Reseinformation","NO":"Reiseinformasjon","DA":"Rejseinformation","FI":"Matkustustiedot"},"Every step of your journey":{"EN":"Every step of your journey","SV":"Varje steg på din resa","NO":"Hvert steg på reisen","DA":"Hvert trin på din rejse","FI":"Matkasi jokainen vaihe"},"Find answers about your airline, airport, hotel and every stage of your trip.":{"EN":"Find answers about your airline, airport, hotel and every stage of your trip.","SV":"Hitta information om flygbolag, flygplatser, hotell och hela din resa.","NO":"Finn informasjon om flyselskap, flyplasser, hoteller og hele reisen.","DA":"Find information om flyselskaber, lufthavne, hoteller og hele rejsen.","FI":"Löydä tietoa lentoyhtiöistä, lentoasemista, hotelleista ja koko matkastasi."},"Search":{"EN":"Search","SV":"Sök","NO":"Søk","DA":"Søg","FI":"Haku"},"Search by airline, airport or travel question":{"EN":"Search by airline, airport or travel question","SV":"Sök flygbolag, flygplats eller resefråga","NO":"Søk flyselskap, flyplass eller reisespørsmål","DA":"Søg flyselskab, lufthavn eller rejsespørgsmål","FI":"Hae lentoyhtiötä, lentoasemaa tai matkakysymystä"},"Flight status":{"EN":"Flight status","SV":"Flygstatus","NO":"Flystatus","DA":"Flystatus","FI":"Lennon tila"},"Baggage allowance":{"EN":"Baggage allowance","SV":"Bagage","NO":"Bagasje","DA":"Bagage","FI":"Matkatavarat"},"Passport & entry requirements":{"EN":"Passport & entry requirements","SV":"Pass och inresekrav","NO":"Pass og innreisekrav","DA":"Pas og indrejsekrav","FI":"Passi ja maahantulovaatimukset"},"Special assistance":{"EN":"Special assistance","SV":"Särskild assistans","NO":"Spesiell assistanse","DA":"Særlig assistance","FI":"Erityisavustus"},"Travel insurance":{"EN":"Travel insurance","SV":"Reseförsäkring","NO":"Reiseforsikring","DA":"Rejseforsikring","FI":"Matkavakuutus"},"Check-in":{"EN":"Check-in","SV":"Incheckning","NO":"Innsjekking","DA":"Check-in","FI":"Lähtöselvitys"},"My Trips":{"EN":"My Trips","SV":"Mina resor","NO":"Mine reiser","DA":"Mine rejser","FI":"Omat matkat"},"Already booked?":{"EN":"Already booked?","SV":"Har du bokat?","NO":"Har du bestilt?","DA":"Har du booket?","FI":"Oletko jo varannut?"},"View your booking and trip-specific details in My Trips.":{"EN":"View your booking and trip-specific details in My Trips.","SV":"Se din bokning och reseinformation i Mina resor.","NO":"Se bestillingen og reiseinformasjonen i Mine reiser.","DA":"Se din booking og rejseinformation i Mine rejser.","FI":"Katso varauksesi ja matkasi tiedot Omista matkoista."},"Where are you in your trip?":{"EN":"Where are you in your trip?","SV":"Var är du på din resa?","NO":"Hvor er du på reisen?","DA":"Hvor er du på rejsen?","FI":"Missä vaiheessa matkaasi olet?"},"Travel information directory":{"EN":"Travel information directory","SV":"Reseinformation","NO":"Reiseinformasjon","DA":"Rejseinformation","FI":"Matkatietohakemisto"},"Travel help":{"EN":"Travel help","SV":"Resehjälp","NO":"Reisehjelp","DA":"Rejsehjælp","FI":"Matkustusohjeet"},"Airlines":{"EN":"Airlines","SV":"Flygbolag","NO":"Flyselskaper","DA":"Flyselskaber","FI":"Lentoyhtiöt"},"Airports":{"EN":"Airports","SV":"Flygplatser","NO":"Flyplasser","DA":"Lufthavne","FI":"Lentoasemat"},"Hotels":{"EN":"Hotels","SV":"Hotell","NO":"Hoteller","DA":"Hoteller","FI":"Hotellit"},"Transfers":{"EN":"Transfers","SV":"Transfer","NO":"Transport","DA":"Transfer","FI":"Kuljetukset"},"Tours":{"EN":"Tours","SV":"Rundresor","NO":"Turer","DA":"Rundrejser","FI":"Kiertomatkat"},"Activities":{"EN":"Activities","SV":"Aktiviteter","NO":"Aktiviteter","DA":"Aktiviteter","FI":"Aktiviteetit"},"Tickets":{"EN":"Tickets","SV":"Biljetter","NO":"Billetter","DA":"Billetter","FI":"Liput"},"Trip stage":{"EN":"Trip stage","SV":"Resesteg","NO":"Reisetrinn","DA":"Rejsetrin","FI":"Matkan vaihe"},"All stages":{"EN":"All stages","SV":"Alla steg","NO":"Alle trinn","DA":"Alle trin","FI":"Kaikki vaiheet"},"Show more":{"EN":"Show more","SV":"Visa fler","NO":"Vis flere","DA":"Vis flere","FI":"Näytä lisää"},"Need help with your trip?":{"EN":"Need help with your trip?","SV":"Behöver du hjälp med din resa?","NO":"Trenger du hjelp med reisen?","DA":"Har du brug for hjælp til din rejse?","FI":"Tarvitsetko apua matkallasi?"},"Ask Alexandra":{"EN":"Ask Alexandra","SV":"Fråga Alexandra","NO":"Spør Alexandra","DA":"Spørg Alexandra","FI":"Kysy Alexandralta"},"Contact support":{"EN":"Contact support","SV":"Kontakta kundservice","NO":"Kontakt kundeservice","DA":"Kontakt kundeservice","FI":"Ota yhteyttä asiakaspalveluun"},"Back to Travel Info":{"EN":"Back to Travel Info","SV":"Tillbaka till reseinformation","NO":"Tilbake til reiseinformasjon","DA":"Tilbage til rejseinformation","FI":"Takaisin matkustustietoihin"},"Overview":{"EN":"Overview","SV":"Översikt","NO":"Oversikt","DA":"Oversigt","FI":"Yleiskatsaus"},"Baggage":{"EN":"Baggage","SV":"Bagage","NO":"Bagasje","DA":"Bagage","FI":"Matkatavarat"},"At the airport":{"EN":"At the airport","SV":"På flygplatsen","NO":"På flyplassen","DA":"I lufthavnen","FI":"Lentoasemalla"},"On board":{"EN":"On board","SV":"Ombord","NO":"Om bord","DA":"Ombord","FI":"Lennolla"},"Aircraft & Walkaround":{"EN":"Aircraft & Walkaround","SV":"Flygplan och rundtur","NO":"Fly og omvisning","DA":"Fly og rundvisning","FI":"Lentokoneet ja kierros"},"Support & sources":{"EN":"Support & sources","SV":"Kundservice och källor","NO":"Kundeservice og kilder","DA":"Kundeservice og kilder","FI":"Asiakaspalvelu ja lähteet"},"Cabin classes":{"EN":"Cabin classes","SV":"Reseklasser","NO":"Reiseklasser","DA":"Rejseklasser","FI":"Matkustusluokat"},"Cabin":{"EN":"Cabin","SV":"Reseklass","NO":"Reiseklasse","DA":"Rejseklasse","FI":"Matkustusluokka"},"Fare":{"EN":"Fare","SV":"Biljettyp","NO":"Billettype","DA":"Billettype","FI":"Lipputyyppi"},"Under-seat bag":{"EN":"Under-seat bag","SV":"Liten väska","NO":"Liten veske","DA":"Lille taske","FI":"Pieni laukku"},"Cabin bag":{"EN":"Cabin bag","SV":"Handbagage","NO":"Håndbagasje","DA":"Håndbagage","FI":"Käsimatkatavara"},"Checked bag":{"EN":"Checked bag","SV":"Incheckat bagage","NO":"Innsjekket bagasje","DA":"Indchecket bagage","FI":"Ruumamatkatavara"},"Not published":{"EN":"Not published","SV":"Ej publicerat","NO":"Ikke publisert","DA":"Ikke publiceret","FI":"Ei julkaistu"},"Check your allowance in your booking. It can vary by route and fare.":{"EN":"Check your allowance in your booking. It can vary by route and fare.","SV":"Kontrollera bagaget i din bokning. Regler kan variera med rutt och biljettyp.","NO":"Sjekk bagasjen i bestillingen. Reglene kan variere med rute og billettype.","DA":"Kontrollér bagagen i din booking. Regler kan variere efter rute og billettype.","FI":"Tarkista sallittu matkatavaramäärä varauksestasi. Ehdot voivat vaihdella reitin ja lipun mukaan."},"Check-in & bag drop":{"EN":"Check-in & bag drop","SV":"Incheckning och bagageinlämning","NO":"Innsjekking og bagasjelevering","DA":"Check-in og bagageaflevering","FI":"Lähtöselvitys ja matkatavaroiden luovutus"},"Boarding":{"EN":"Boarding","SV":"Ombordstigning","NO":"Ombordstigning","DA":"Boarding","FI":"Koneeseen nousu"},"Airport lounges":{"EN":"Airport lounges","SV":"Flygplatslounger","NO":"Flyplasslounger","DA":"Lufthavnslounger","FI":"Lentoasemien lounget"},"Travel with children":{"EN":"Travel with children","SV":"Resa med barn","NO":"Reise med barn","DA":"Rejse med børn","FI":"Matkustaminen lasten kanssa"},"Meals & drinks":{"EN":"Meals & drinks","SV":"Mat och dryck","NO":"Mat og drikke","DA":"Mad og drikke","FI":"Ateriat ja juomat"},"Fare types":{"EN":"Fare types","SV":"Biljettyper","NO":"Billettyper","DA":"Billettyper","FI":"Lipputyypit"},"Fleet list":{"EN":"Fleet list","SV":"Flygplansflotta","NO":"Flyflåte","DA":"Flyflåde","FI":"Lentokalusto"},"Airline website":{"EN":"Airline website","SV":"Flygbolagets webbplats","NO":"Flyselskapets nettsted","DA":"Flyselskabets hjemmeside","FI":"Lentoyhtiön verkkosivusto"},"Contact airline":{"EN":"Contact airline","SV":"Kontakta flygbolaget","NO":"Kontakt flyselskapet","DA":"Kontakt flyselskabet","FI":"Ota yhteyttä lentoyhtiöön"},"Related guides":{"EN":"Related guides","SV":"Relaterade guider","NO":"Relaterte guider","DA":"Relaterede guider","FI":"Aiheeseen liittyvät oppaat"},"Last reviewed":{"EN":"Last reviewed","SV":"Senast granskad","NO":"Sist gjennomgått","DA":"Senest gennemgået","FI":"Viimeksi tarkistettu"},"Important information":{"EN":"Important information","SV":"Viktig information","NO":"Viktig informasjon","DA":"Vigtig information","FI":"Tärkeitä tietoja"},"Share guide":{"EN":"Share guide","SV":"Dela guide","NO":"Del guide","DA":"Del guide","FI":"Jaa opas"},"Guide link":{"EN":"Guide link","SV":"Guidelänk","NO":"Guidelenke","DA":"Guidelink","FI":"Oppaan linkki"},"Departures":{"EN":"Departures","SV":"Avgångar","NO":"Avganger","DA":"Afgange","FI":"Lähtevät"},"Arrivals":{"EN":"Arrivals","SV":"Ankomster","NO":"Ankomster","DA":"Ankomster","FI":"Saapuvat"},"Find a guide":{"EN":"Find a guide","SV":"Hitta en guide","NO":"Finn en guide","DA":"Find en guide","FI":"Etsi opas"},"No Travel Info matches this search.":{"EN":"No Travel Info matches this search.","SV":"Inga sökträffar.","NO":"Ingen treff.","DA":"Ingen søgeresultater.","FI":"Ei hakutuloksia."},"No information is currently published for this section.":{"EN":"No information is currently published for this section.","SV":"Ingen information är publicerad för detta avsnitt.","NO":"Ingen informasjon er publisert for denne delen.","DA":"Ingen information er publiceret for dette afsnit.","FI":"Tähän osioon ei ole julkaistu tietoja."},"Before departure":{"EN":"Before departure","SV":"Före avgång","NO":"Før avgang","DA":"Før afgang","FI":"Ennen lähtöä"},"Gate closes":{"EN":"Gate closes","SV":"Gate stänger","NO":"Gate stenger","DA":"Gate lukker","FI":"Portti sulkeutuu"},"Gate opens":{"EN":"Gate opens","SV":"Gate öppnar","NO":"Gate åpner","DA":"Gate åbner","FI":"Portti avautuu"}};
Object.assign(TI_COPY,{"Information for my trip":{"EN":"Information for my trip","SV":"Information om min resa","NO":"Informasjon om reisen min","DA":"Information om min rejse","FI":"Oman matkani tiedot"},"Close":{"EN":"Close","SV":"Stäng","NO":"Lukk","DA":"Luk","FI":"Sulje"},"Select a trip":{"EN":"Select a trip","SV":"Välj resa","NO":"Velg reise","DA":"Vælg rejse","FI":"Valitse matka"},"Loading your trip information…":{"EN":"Loading your trip information…","SV":"Hämtar din reseinformation…","NO":"Henter reiseinformasjonen din…","DA":"Henter din rejseinformation…","FI":"Haetaan matkatietojasi…"},"Sign in to view your trip information.":{"EN":"Sign in to view your trip information.","SV":"Logga in för att se din reseinformation.","NO":"Logg inn for å se reiseinformasjonen din.","DA":"Log ind for at se din rejseinformation.","FI":"Kirjaudu sisään nähdäksesi matkatietosi."},"No upcoming or ongoing trips were found.":{"EN":"No upcoming or ongoing trips were found.","SV":"Inga kommande eller pågående resor hittades.","NO":"Ingen kommende eller pågående reiser ble funnet.","DA":"Ingen kommende eller igangværende rejser blev fundet.","FI":"Tulevia tai käynnissä olevia matkoja ei löytynyt."},"Trip information could not be loaded. Try again or open My Trips.":{"EN":"Trip information could not be loaded. Try again or open My Trips.","SV":"Reseinformationen kunde inte hämtas. Försök igen eller öppna Mina resor.","NO":"Reiseinformasjonen kunne ikke lastes. Prøv igjen eller åpne Mine reiser.","DA":"Rejseinformationen kunne ikke hentes. Prøv igen eller åbn Mine rejser.","FI":"Matkatietoja ei voitu ladata. Yritä uudelleen tai avaa Omat matkat."},"Try again":{"EN":"Try again","SV":"Försök igen","NO":"Prøv igjen","DA":"Prøv igen","FI":"Yritä uudelleen"},"Booked flight information":{"EN":"Booked flight information","SV":"Bokade flyguppgifter","NO":"Bestilte flyopplysninger","DA":"Bookede flyoplysninger","FI":"Varatut lentotiedot"},"Your booked baggage":{"EN":"Your booked baggage","SV":"Ditt bokade bagage","NO":"Din bestilte bagasje","DA":"Din bookede bagage","FI":"Varatut matkatavarasi"},"Traveler":{"EN":"Traveler","SV":"Resenär","NO":"Reisende","DA":"Rejsende","FI":"Matkustaja"},"The provider has not returned a confirmed allowance. Check your booking documents.":{"EN":"The provider has not returned a confirmed allowance. Check your booking documents.","SV":"Leverantören har inte bekräftat bagagemängden. Kontrollera dina resehandlingar.","NO":"Leverandøren har ikke bekreftet bagasjemengden. Sjekk reisedokumentene.","DA":"Leverandøren har ikke bekræftet bagagemængden. Kontrollér dine rejsedokumenter.","FI":"Palveluntarjoaja ei ole vahvistanut matkatavaramäärää. Tarkista varausasiakirjasi."},"Confirmed flight details are not available for this booking.":{"EN":"Confirmed flight details are not available for this booking.","SV":"Bekräftade flyguppgifter saknas för denna bokning.","NO":"Bekreftede flyopplysninger er ikke tilgjengelige for bestillingen.","DA":"Bekræftede flyoplysninger er ikke tilgængelige for bookingen.","FI":"Vahvistettuja lentotietoja ei ole saatavilla tälle varaukselle."},"Your accommodation":{"EN":"Your accommodation","SV":"Ditt boende","NO":"Overnattingsstedet ditt","DA":"Din indkvartering","FI":"Majoituksesi"},"Booked services":{"EN":"Booked services","SV":"Bokade tjänster","NO":"Bestilte tjenester","DA":"Bookede ydelser","FI":"Varatut palvelut"},"Check-in date":{"EN":"Check-in date","SV":"Incheckningsdatum","NO":"Innsjekkingsdato","DA":"Indtjekningsdato","FI":"Sisäänkirjautumispäivä"},"Check-out date":{"EN":"Check-out date","SV":"Utcheckningsdatum","NO":"Utsjekkingsdato","DA":"Udtjekningsdato","FI":"Uloskirjautumispäivä"},"Meeting point":{"EN":"Meeting point","SV":"Mötesplats","NO":"Møtested","DA":"Mødested","FI":"Tapaamispaikka"},"Pickup":{"EN":"Pickup","SV":"Upphämtning","NO":"Henting","DA":"Afhentning","FI":"Nouto"},"Drop-off":{"EN":"Drop-off","SV":"Avlämning","NO":"Avlevering","DA":"Afsætning","FI":"Jättöpaikka"},"Terminal":{"EN":"Terminal","SV":"Terminal","NO":"Terminal","DA":"Terminal","FI":"Terminaali"},"View airline guide":{"EN":"View airline guide","SV":"Visa flygbolagsguide","NO":"Vis flyselskapsguide","DA":"Vis flyselskabsguide","FI":"Katso lentoyhtiöopas"},"View airport guide":{"EN":"View airport guide","SV":"Visa flygplatsguide","NO":"Vis flyplassguide","DA":"Vis lufthavnsguide","FI":"Katso lentoasemaopas"},"Retrieved":{"EN":"Retrieved","SV":"Hämtat","NO":"Hentet","DA":"Hentet","FI":"Haettu"},"Flight":{"EN":"Flight","SV":"Flyg","NO":"Fly","DA":"Fly","FI":"Lento"},"Operating airline":{"EN":"Operating airline","SV":"Opererande flygbolag","NO":"Opererende flyselskap","DA":"Opererende flyselskab","FI":"Lennon operoiva yhtiö"}});
Object.assign(TI_COPY,{
  "Airline Information":{EN:"Airline Information",SV:"Flygbolagsinformation",NO:"Flyselskapsinformasjon",DA:"Flyselskabsinformation",FI:"Lentoyhtiötiedot"},
  "Airport Information":{EN:"Airport Information",SV:"Flygplatsinformation",NO:"Flyplassinformasjon",DA:"Lufthavnsinformation",FI:"Lentoasematiedot"},
  "Hotel Information":{EN:"Hotel Information",SV:"Hotellinformation",NO:"Hotellinformasjon",DA:"Hotelinformation",FI:"Hotellitiedot"},
  "Transfer Information":{EN:"Transfer Information",SV:"Transferinformation",NO:"Transportinformasjon",DA:"Transferinformation",FI:"Kuljetustiedot"},
  "Activities & Excursions":{EN:"Activities & Excursions",SV:"Aktiviteter och utflykter",NO:"Aktiviteter og utflukter",DA:"Aktiviteter og udflugter",FI:"Aktiviteetit ja retket"},
  "Tickets & Vouchers":{EN:"Tickets & Vouchers",SV:"Biljetter och värdebevis",NO:"Billetter og verdikuponger",DA:"Billetter og værdibeviser",FI:"Liput ja tositteet"}
});
Object.assign(TI_COPY,{"Prepare for your journey.":{"EN":"Prepare for your journey.","SV":"Förbered dig inför resan.","NO":"Gjør deg klar til reisen.","DA":"Gør dig klar til rejsen.","FI":"Valmistaudu matkaasi."},"What would you like to know?":{"EN":"What would you like to know?","SV":"Vad vill du veta?","NO":"Hva vil du vite?","DA":"Hvad vil du vide?","FI":"Mitä haluaisit tietää?"},"Entry rules":{"EN":"Entry rules","SV":"Inresekrav","NO":"Innreisekrav","DA":"Indrejsekrav","FI":"Maahantulo"},"Already booked? View your travel details.":{"EN":"Already booked? View your travel details.","SV":"Har du bokat? Se dina reseuppgifter.","NO":"Har du bestilt? Se reiseopplysningene dine.","DA":"Har du booket? Se dine rejseoplysninger.","FI":"Oletko jo varannut? Katso matkatietosi."},"Explore travel information":{"EN":"Explore travel information","SV":"Utforska reseinformation","NO":"Utforsk reiseinformasjon","DA":"Find rejseinformation","FI":"Selaa matkatietoja"},"Your journey":{"EN":"Your journey","SV":"Din resa","NO":"Din reise","DA":"Din rejse","FI":"Matkasi"}});
Object.assign(TI_COPY,{
  "Airlines by terminal":{EN:"Airlines by terminal",SV:"Flygbolag per terminal",NO:"Flyselskaper per terminal",DA:"Flyselskaber pr. terminal",FI:"Lentoyhtiöt terminaaleittain"},
  "Terminals may change. Confirm your terminal with your operating airline before departure.":{EN:"Terminals may change. Confirm your terminal with your operating airline before departure.",SV:"Terminaler kan ändras. Kontrollera din terminal med det opererande flygbolaget före avgång.",NO:"Terminaler kan endres. Bekreft terminalen med det opererende flyselskapet før avreise.",DA:"Terminaler kan ændres. Bekræft din terminal hos det opererende flyselskab før afrejse.",FI:"Terminaali voi vaihtua. Tarkista terminaalisi lennon operoivalta lentoyhtiöltä ennen lähtöä."}
});
Object.assign(TI_COPY,{
  "SKANDI Transfer":{EN:"SKANDI Transfer",SV:"SKANDI Transfer",NO:"SKANDI Transfer",DA:"SKANDI Transfer",FI:"SKANDI Transfer"},
  "Explore pre-arranged transfers. Confirm the service, date and exact meeting instructions in your booking.":{EN:"Explore pre-arranged transfers. Confirm the service, date and exact meeting instructions in your booking.",SV:"Utforska förbokningsbara transferalternativ. Bekräfta tjänst, datum och exakta mötesinstruktioner i din bokning.",NO:"Utforsk forhåndsbestilte transportalternativer. Bekreft tjenesten, datoen og de nøyaktige møteinstruksjonene i bestillingen din.",DA:"Se muligheder for forudbestilt transfer. Bekræft tjenesten, datoen og de nøjagtige mødeinstruktioner i din reservation.",FI:"Tutustu ennakkoon järjestettäviin kuljetuksiin. Varmista palvelu, päivämäärä ja tarkat tapaamisohjeet varauksestasi."},
  "Meeting point":{EN:"Meeting point",SV:"Mötesplats",NO:"Møtested",DA:"Mødested",FI:"Tapaamispaikka"},
  "Transfer information is temporarily unavailable.":{EN:"Transfer information is temporarily unavailable.",SV:"Transferinformationen är tillfälligt otillgänglig.",NO:"Transferinformasjon er midlertidig utilgjengelig.",DA:"Transferinformationen er midlertidigt utilgængelig.",FI:"Kuljetustiedot eivät ole tilapäisesti saatavilla."},
  "View transfer guide":{EN:"View transfer guide",SV:"Visa transferinformation",NO:"Se transferinformasjon",DA:"Se transferinformation",FI:"Katso kuljetusohjeet"}
});
Object.assign(TI_COPY,{
  "Search airports by city, name or code":{SV:"Sök flygplats efter stad, namn eller kod",NO:"Søk etter flyplass med by, navn eller kode",DA:"Søg efter lufthavn på by, navn eller kode",FI:"Hae lentoasemaa kaupungin, nimen tai koodin perusteella"},
  "Find my flight":{SV:"Hitta mitt flyg",NO:"Finn flyet mitt",DA:"Find mit fly",FI:"Etsi lentoni"},
  "Departing":{SV:"Avresa",NO:"Avreise",DA:"Afrejse",FI:"Lähtö"},
  "Arriving":{SV:"Ankomst",NO:"Ankomst",DA:"Ankomst",FI:"Saapuminen"},
  "Connecting":{SV:"Anslutning",NO:"Flybytte",DA:"Flyskifte",FI:"Jatkolento"},
  "Inbound flight":{SV:"Ankommande flyg",NO:"Ankommende fly",DA:"Ankommende fly",FI:"Saapuva lento"},
  "Onward flight":{SV:"Anslutande flyg",NO:"Videre fly",DA:"Videre fly",FI:"Jatkolento"},
  "Flight number":{SV:"Flygnummer",NO:"Flynummer",DA:"Flynummer",FI:"Lennon numero"},
  "Date at the airport":{SV:"Lokalt datum på flygplatsen",NO:"Lokal dato på flyplassen",DA:"Lokal dato i lufthavnen",FI:"Lentoaseman paikallinen päivämäärä"},
  "Find flight":{SV:"Sök flyg",NO:"Søk etter fly",DA:"Søg efter fly",FI:"Hae lentoa"},
  "Use My Trips":{SV:"Välj en resa i Mina resor",NO:"Velg en reise i Mine reiser",DA:"Vælg en rejse i Mine rejser",FI:"Valitse matka Omista matkoista"},
  "Use a booked flight":{SV:"Välj ett bokat flyg",NO:"Velg et bestilt fly",DA:"Vælg et booket fly",FI:"Valitse varattu lento"},
  "Select a flight":{SV:"Välj flyg",NO:"Velg fly",DA:"Vælg fly",FI:"Valitse lento"},
  "Enter an airline code and flight number.":{SV:"Ange flygbolagskod och flygnummer.",NO:"Skriv inn flyselskapets kode og flynummer.",DA:"Indtast flyselskabskode og flynummer.",FI:"Anna lentoyhtiön koodi ja lennon numero."},
  "Checking flight information…":{SV:"Hämtar flyginformation…",NO:"Henter flyinformasjon…",DA:"Henter flyoplysninger…",FI:"Haetaan lentotietoja…"},
  "No matching flight in the available feed for this date.":{SV:"Inget matchande flyg i tillgängliga uppgifter för det här datumet.",NO:"Ingen treff i tilgjengelige flydata for denne datoen.",DA:"Intet match i de tilgængelige flydata for denne dato.",FI:"Saatavilla olevissa lentotiedoissa ei ole vastaavaa lentoa tälle päivälle."},
  "Flight lookup is temporarily unavailable.":{SV:"Flygsökningen är tillfälligt otillgänglig.",NO:"Flyoppslaget er midlertidig utilgjengelig.",DA:"Flyopslag er midlertidigt utilgængeligt.",FI:"Lentohaku ei ole juuri nyt saatavilla."},
  "Open flight board":{SV:"Öppna flygtavlan",NO:"Åpne flytavlen",DA:"Åbn flytavlen",FI:"Avaa lentotaulu"},
  "Airport map":{SV:"Flygplatskarta",NO:"Flyplasskart",DA:"Lufthavnskort",FI:"Lentoaseman kartta"},
  "Connecting flights":{SV:"Anslutande flyg",NO:"Videre flyforbindelser",DA:"Tilslutningsfly",FI:"Jatkolennot"},
  "Scheduled time":{SV:"Tid enligt tidtabell",NO:"Planlagt tid",DA:"Planlagt tidspunkt",FI:"Aikataulun mukainen aika"},
  "Estimated time":{SV:"Beräknad tid",NO:"Beregnet tid",DA:"Forventet tidspunkt",FI:"Arvioitu aika"},
  "Actual time":{SV:"Faktisk tid",NO:"Faktisk tid",DA:"Faktisk tidspunkt",FI:"Toteutunut aika"},
  "Operating airline":{SV:"Opererande flygbolag",NO:"Opererende flyselskap",DA:"Opererende flyselskab",FI:"Lennon operoiva lentoyhtiö"},
  "Gate":{SV:"Gate",NO:"Gate",DA:"Gate",FI:"Lähtöportti"},
  "Baggage belt":{SV:"Bagageband",NO:"Bagasjebånd",DA:"Bagagebånd",FI:"Matkatavarahihna"},
  "Check-in desks":{SV:"Incheckningsdiskar",NO:"Innsjekkingsskranker",DA:"Indtjekningsskranker",FI:"Lähtöselvitystiskit"},
  "Status unavailable":{SV:"Status saknas",NO:"Status utilgjengelig",DA:"Status ikke tilgængelig",FI:"Tilatieto ei ole saatavilla"},
  "Checked at":{SV:"Kontrollerat",NO:"Kontrollert",DA:"Slået op",FI:"Tarkistettu"},
  "Source":{SV:"Källa",NO:"Kilde",DA:"Kilde",FI:"Lähde"},
  "Your booked transfer":{SV:"Din bokade transfer",NO:"Din bestilte transport",DA:"Din bookede transfer",FI:"Varaamasi kuljetus"}
});
Object.assign(TI_COPY,{
  "Airline, code or topic":{"SV": "Flygbolag, kod eller ämne", "NO": "Flyselskap, kode eller emne", "DA": "Flyselskab, kode eller emne", "FI": "Lentoyhtiö, koodi tai aihe"},
  "Your flights":{"SV": "Dina flyg", "NO": "Dine flyvninger", "DA": "Dine fly", "FI": "Lentosi"},
  "Your flight":{"SV": "Ditt flyg", "NO": "Flyreisen din", "DA": "Din flyrejse", "FI": "Lentosi"},
  "Baggage & fares":{"SV": "Bagage och biljetter", "NO": "Bagasje og billetter", "DA": "Bagage og billetter", "FI": "Matkatavarat ja liput"},
  "Check-in & airport":{"SV": "Incheckning och flygplats", "NO": "Innsjekking og flyplass", "DA": "Check-in og lufthavn", "FI": "Lähtöselvitys ja lentoasema"},
  "Help":{"SV": "Hjälp", "NO": "Hjelp", "DA": "Hjælp", "FI": "Ohjeet"},
  "Explore cabins":{"SV": "Utforska kabinerna", "NO": "Utforsk kabinene", "DA": "Udforsk kabinerne", "FI": "Tutustu matkustamoihin"},
  "Choose your fare":{"SV": "Välj biljettyp", "NO": "Velg billettype", "DA": "Vælg billettype", "FI": "Valitse lipputyyppi"},
  "All cabins":{"SV": "Alla kabinklasser", "NO": "Alle kabinklasser", "DA": "Alle kabineklasser", "FI": "Kaikki matkustusluokat"},
  "Check your booking":{"SV": "Se din bokning", "NO": "Se bestillingen din", "DA": "Se din bestilling", "FI": "Tarkista varauksesi"},
  "Choose another fare":{"SV": "Välj en annan biljettyp", "NO": "Velg en annen billettype", "DA": "Vælg en anden billettype", "FI": "Valitse toinen lipputyyppi"},
  "Compare fares":{"SV": "Jämför biljettyper", "NO": "Sammenlign billettyper", "DA": "Sammenlign billettyper", "FI": "Vertaa lipputyyppejä"},
  "Fare details":{"SV": "Biljettvillkor", "NO": "Billettvilkår", "DA": "Billetvilkår", "FI": "Lipun ehdot"},
  "No differences in the listed allowances":{"SV": "Samma angivna bagageregler", "NO": "Samme oppgitte bagasjeregler", "DA": "Samme angivne bagageregler", "FI": "Ilmoitetut matkatavararajat ovat samat"},
  "Will my bag fit?":{"SV": "Ryms min väska?", "NO": "Er det plass til bagasjen min?", "DA": "Er der plads til min taske?", "FI": "Onko laukkuni sopivan kokoinen?"},
  "Length":{"SV": "Längd", "NO": "Lengde", "DA": "Længde", "FI": "Pituus"},
  "Width":{"SV": "Bredd", "NO": "Bredde", "DA": "Bredde", "FI": "Leveys"},
  "Height":{"SV": "Höjd", "NO": "Høyde", "DA": "Højde", "FI": "Korkeus"},
  "Weight":{"SV": "Vikt", "NO": "Vekt", "DA": "Vægt", "FI": "Paino"},
  "Above a published limit":{"SV": "Överskrider en angiven gräns", "NO": "Over en oppgitt grense", "DA": "Over en angivet grænse", "FI": "Ylittää ilmoitetun rajan"},
  "Check the remaining limits and exceptions":{"SV": "Kontrollera övriga gränser och undantag", "NO": "Sjekk øvrige grenser og unntak", "DA": "Se øvrige grænser og undtagelser", "FI": "Tarkista muut rajat ja poikkeukset"},
  "Within limits for one bag. Count all bags toward the total.":{"SV": "Inom gränsen för en väska. Räkna ihop vikten för alla väskor.", "NO": "Innenfor grensen for én veske. Legg sammen vekten av all bagasjen.", "DA": "Inden for grænsen for én taske. Læg vægten af al bagagen sammen.", "FI": "Yksi laukku on rajojen sisällä. Laske kaikkien laukkujen paino yhteen."},
  "Within the published limits for one bag":{"SV": "Inom angivna gränser för en väska", "NO": "Innenfor oppgitte grenser for én veske", "DA": "Inden for de angivne grænser for én taske", "FI": "Yksi laukku on ilmoitettujen rajojen sisällä"},
  "Already added":{"SV": "Redan tillagt", "NO": "Allerede lagt til", "DA": "Allerede tilføjet", "FI": "Lisätty jo"},
  "Explore flights":{"SV": "Utforska flyg", "NO": "Utforsk flyreiser", "DA": "Udforsk flyrejser", "FI": "Tutustu lentoihin"},
  "Already booked?":{"SV": "Har du redan bokat?", "NO": "Har du allerede bestilt?", "DA": "Har du allerede bestilt?", "FI": "Oletko jo varannut?"},
  "Ask SKANDI about extra baggage":{"SV": "Fråga SKANDI om extra bagage", "NO": "Spør SKANDI om ekstra bagasje", "DA": "Spørg SKANDI om ekstra bagage", "FI": "Kysy lisämatkatavaroista SKANDIlta"},
  "Your journey":{"SV": "Din resa", "NO": "Reisen din", "DA": "Din rejse", "FI": "Matkasi"},
  "Travel documents":{"SV": "Resehandlingar", "NO": "Reisedokumenter", "DA": "Rejsedokumenter", "FI": "Matkustusasiakirjat"},
  "Travel requirements":{"SV": "Inresekrav", "NO": "Innreisekrav", "DA": "Indrejsekrav", "FI": "Maahantulovaatimukset"},
  "Online check-in":{"SV": "Incheckning online", "NO": "Innsjekking på nett", "DA": "Online check-in", "FI": "Lähtöselvitys verkossa"},
  "Bag drop closes":{"SV": "Bagageinlämningen stänger", "NO": "Bagasjeleveringen stenger", "DA": "Bagageindleveringen lukker", "FI": "Matkatavaroiden luovutus päättyy"},
  "Check your boarding pass":{"SV": "Se ditt boardingkort", "NO": "Se ombordstigningskortet", "DA": "Se dit boardingkort", "FI": "Tarkista maihinnousukorttisi"},
  "Departure":{"SV": "Avgång", "NO": "Avgang", "DA": "Afgang", "FI": "Lähtö"},
  "Arrival":{"SV": "Ankomst", "NO": "Ankomst", "DA": "Ankomst", "FI": "Saapuminen"},
  "Times are local to each airport.":{"SV": "Tiderna anges i lokal tid för varje flygplats.", "NO": "Tidene er lokale for hver flyplass.", "DA": "Tiderne er lokale for hver lufthavn.", "FI": "Ajat ovat lentoasemien paikallista aikaa."},
  "Alliance":{"SV": "Flygallians", "NO": "Flyallianse", "DA": "Flyalliance", "FI": "Lentoyhtiöallianssi"},
  "Loyalty programme":{"SV": "Bonusprogram", "NO": "Bonusprogram", "DA": "Bonusprogram", "FI": "Kanta-asiakasohjelma"},
  "Hubs":{"SV": "Nav", "NO": "Knutepunkter", "DA": "Knudepunkter", "FI": "Liikenteen solmukohdat"},
  "Sources":{"SV": "Källor", "NO": "Kilder", "DA": "Kilder", "FI": "Lähteet"},
  "About the airline":{"SV": "Om flygbolaget", "NO": "Om flyselskapet", "DA": "Om flyselskabet", "FI": "Tietoa lentoyhtiöstä"},
  "Cancellations & delays":{"SV": "Inställda och försenade flyg", "NO": "Innstillinger og forsinkelser", "DA": "Aflysninger og forsinkelser", "FI": "Peruutukset ja viivästykset"},
  "Damaged baggage":{"SV": "Skadat bagage", "NO": "Skadet bagasje", "DA": "Beskadiget bagage", "FI": "Vahingoittuneet matkatavarat"},
  "Delayed or lost baggage":{"SV": "Försenat eller förlorat bagage", "NO": "Forsinket eller tapt bagasje", "DA": "Forsinket eller mistet bagage", "FI": "Viivästyneet tai kadonneet matkatavarat"},
  "Aircraft":{"SV": "Flygplan", "NO": "Fly", "DA": "Fly", "FI": "Lentokone"},
  "Scene":{"SV": "Vy", "NO": "Visning", "DA": "Visning", "FI": "Näkymä"},
  "Cabin preview":{"SV": "Förhandsvisning av kabinen", "NO": "Forhåndsvisning av kabinen", "DA": "Forhåndsvisning af kabinen", "FI": "Matkustamon esikatselu"},
  "Aircraft and cabin layouts can change.":{"SV": "Flygplan och kabinlayout kan ändras.", "NO": "Flytype og kabinoppsett kan endres.", "DA": "Flytype og kabineindretning kan ændres.", "FI": "Konetyyppi ja matkustamon järjestys voivat muuttua."},
  "Compare cabins":{"SV": "Jämför kabiner", "NO": "Sammenlign kabiner", "DA": "Sammenlign kabiner", "FI": "Vertaa matkustamoja"},
  "Seats":{"SV": "Sittplatser", "NO": "Seter", "DA": "Sæder", "FI": "Istumapaikat"},
  "Explore":{"SV": "Utforska", "NO": "Utforsk", "DA": "Udforsk", "FI": "Tutustu"},
  "Seat map":{"SV": "Platskarta", "NO": "Setekart", "DA": "Sædekort", "FI": "Istumapaikkakartta"},
  "Full screen":{"SV": "Helskärm", "NO": "Fullskjerm", "DA": "Fuld skærm", "FI": "Koko näyttö"},
  "Choose a route":{"SV": "Välj flygsträcka", "NO": "Velg flyrute", "DA": "Vælg flyrute", "FI": "Valitse reitti"},
  "Minutes before departure":{"SV": "Minuter före avgång", "NO": "Minutter før avgang", "DA": "Minutter før afgang", "FI": "Minuuttia ennen lähtöä"},
  "Confirm times in your travel documents.":{"SV": "Kontrollera tiderna i dina resehandlingar.", "NO": "Sjekk tidene i reisedokumentene dine.", "DA": "Se tiderne i dine rejsedokumenter.", "FI": "Tarkista ajat matkustusasiakirjoistasi."},
  "Check the operating airline on your ticket.":{"SV": "Se vilket flygbolag som utför flygningen på din biljett.", "NO": "Se hvilket flyselskap som utfører flyvningen på billetten.", "DA": "Se på din billet, hvilket flyselskab der udfører flyvningen.", "FI": "Tarkista lennon operoiva lentoyhtiö lipustasi."}
});
Object.assign(TI_COPY,{
  "Clear filter":{"SV": "Rensa filter", "NO": "Fjern filter", "DA": "Ryd filter", "FI": "Tyhjennä suodatin"},
  "Filter":{"SV": "Filtrera", "NO": "Filtrer", "DA": "Filtrér", "FI": "Suodata"},
  "Full flight board":{"SV": "Hela flygtavlan", "NO": "Hele flytavlen", "DA": "Hele flytavlen", "FI": "Kaikki lennot"},
  "Airport":{"SV": "Flygplats", "NO": "Flyplass", "DA": "Lufthavn", "FI": "Lentoasema"},
  "Airport services":{"SV": "Service på flygplatsen", "NO": "Tjenester på flyplassen", "DA": "Service i lufthavnen", "FI": "Lentoaseman palvelut"},
  "Getting there":{"SV": "Till och från flygplatsen", "NO": "Til og fra flyplassen", "DA": "Til og fra lufthavnen", "FI": "Kulkuyhteydet"},
  "Security":{"SV": "Säkerhetskontroll", "NO": "Sikkerhetskontroll", "DA": "Sikkerhedskontrol", "FI": "Turvatarkastus"},
  "Scheduled departure":{"SV": "Planerad avgång", "NO": "Planlagt avgang", "DA": "Planlagt afgang", "FI": "Aikataulun mukainen lähtö"},
  "days":{"SV": "dagar", "NO": "dager", "DA": "dage", "FI": "päivää"},
  "Travel Day":{"SV": "Resdagen", "NO": "Reisedagen", "DA": "Rejsedagen", "FI": "Matkapäivä"},
  "Return flight":{"SV": "Hemresa", "NO": "Hjemreise", "DA": "Hjemrejse", "FI": "Paluulento"},
  "Dark mode":{"SV": "Mörkt läge", "NO": "Mørk modus", "DA": "Mørk tilstand", "FI": "Tumma tila"},
  "Suggested":{"SV": "Förslag", "NO": "Forslag", "DA": "Forslag", "FI": "Suositus"},
  "Check the airport screens for updates.":{"SV": "Se aktuell information på flygplatsens skärmar.", "NO": "Se oppdateringer på skjermene på flyplassen.", "DA": "Se opdateringer på skærmene i lufthavnen.", "FI": "Tarkista tiedot lentoaseman näytöiltä."},
  "Updated":{"SV": "Uppdaterad", "NO": "Oppdatert", "DA": "Opdateret", "FI": "Päivitetty"},
  "Explore views":{"SV": "Utforska vyerna", "NO": "Utforsk visningene", "DA": "Udforsk visningerne", "FI": "Tutustu näkymiin"},
  "Image unavailable":{"SV": "Bilden är inte tillgänglig", "NO": "Bildet er ikke tilgjengelig", "DA": "Billedet er ikke tilgængeligt", "FI": "Kuva ei ole saatavilla"},
  "Loading image\u2026":{"SV": "Laddar bild…", "NO": "Laster bilde…", "DA": "Indlæser billede…", "FI": "Ladataan kuvaa…"},
  "Points in this scene":{"SV": "Punkter i vyn", "NO": "Punkter i visningen", "DA": "Punkter i visningen", "FI": "Näkymän kohteet"},
  "Previous view":{"SV": "Föregående vy", "NO": "Forrige visning", "DA": "Forrige visning", "FI": "Edellinen näkymä"},
  "Motion on":{"SV": "Rörelse på", "NO": "Bevegelse på", "DA": "Bevægelse til", "FI": "Liike käytössä"},
  "Motion off":{"SV": "Rörelse av", "NO": "Bevegelse av", "DA": "Bevægelse fra", "FI": "Liike pois"},
  "Search Travel Info":{"SV": "Sök reseinformation", "NO": "Søk i reiseinformasjon", "DA": "Søg i rejseinformation", "FI": "Hae matkatietoja"},
  "Travel tools":{"SV": "Reseverktyg", "NO": "Reiseverktøy", "DA": "Rejseværktøjer", "FI": "Matkatyökalut"},
  "Tool":{"SV": "Verktyg", "NO": "Verktøy", "DA": "Værktøj", "FI": "Työkalu"},
  "Your stay":{"SV": "Din vistelse", "NO": "Oppholdet ditt", "DA": "Dit ophold", "FI": "Majoituksesi"},
  "Status":{"SV":"Status","NO":"Status","DA":"Status","FI":"Tila"},
  "Address":{"SV":"Adress","NO":"Adresse","DA":"Adresse","FI":"Osoite"},
  "Board":{"SV":"Måltider","NO":"Måltider","DA":"Måltider","FI":"Ateriat"},
  "Date":{"SV":"Datum","NO":"Dato","DA":"Dato","FI":"Päivämäärä"},
  "Time":{"SV":"Tid","NO":"Tid","DA":"Tid","FI":"Aika"},
  "Your activities":{"SV": "Dina aktiviteter", "NO": "Dine aktiviteter", "DA": "Dine aktiviteter", "FI": "Aktiviteettisi"},
  "After your trip":{"SV": "Efter resan", "NO": "Etter reisen", "DA": "Efter rejsen", "FI": "Matkan jälkeen"},
  "Updated flight information is unavailable.":{"SV": "Uppdaterad flyginformation saknas.", "NO": "Oppdatert flyinformasjon mangler.", "DA": "Opdaterede flyoplysninger mangler.", "FI": "Päivitettyjä lentotietoja ei ole saatavilla."},
  "Loading guides\u2026":{"SV": "Laddar guider…", "NO": "Laster guider…", "DA": "Indlæser guider…", "FI": "Ladataan oppaita…"},
  "No guides are available in this category.":{"SV": "Det finns inga guider i den här kategorin.", "NO": "Det er ingen guider i denne kategorien.", "DA": "Der er ingen guider i denne kategori.", "FI": "Tässä luokassa ei ole oppaita."},
  "guides":{"SV": "guider", "NO": "guider", "DA": "guider", "FI": "opasta"},
  "guide":{"SV": "guide", "NO": "guide", "DA": "guide", "FI": "opas"}
});
Object.assign(TI_COPY,{
  "Opening Walkaround…":{"SV":"Öppnar Walkaround…","NO":"Åpner Walkaround…","DA":"Åbner Walkaround…","FI":"Avataan Walkaround…"},
  "Close Walkaround":{"SV":"Stäng Walkaround","NO":"Lukk Walkaround","DA":"Luk Walkaround","FI":"Sulje Walkaround"},
  "The walkaround could not be loaded.":{"SV":"Det gick inte att läsa in rundturen.","NO":"Kunne ikke laste omvisningen.","DA":"Rundvisningen kunne ikke indlæses.","FI":"Kierrosta ei voitu ladata."},
  "No aircraft walkaround is available for this airline.":{"SV":"Det finns ingen rundtur för det här flygbolaget.","NO":"Ingen omvisning er tilgjengelig for dette flyselskapet.","DA":"Der er ingen rundvisning for dette flyselskab.","FI":"Tälle lentoyhtiölle ei ole saatavilla kierrosta."},
  "Tap the image to hide or show controls.":{"SV":"Tryck på bilden för att dölja eller visa reglagen.","NO":"Trykk på bildet for å skjule eller vise kontrollene.","DA":"Tryk på billedet for at skjule eller vise knapperne.","FI":"Näytä tai piilota säätimet napauttamalla kuvaa."},
  "Try again":{"SV":"Försök igen","NO":"Prøv igjen","DA":"Prøv igen","FI":"Yritä uudelleen"},
  "Cabin map":{"SV": "Kabinkarta", "NO": "Kabinkart", "DA": "Kabinekort", "FI": "Matkustamokartta"},
  "Your cabin":{"SV": "Din kabin", "NO": "Kabinen din", "DA": "Din kabine", "FI": "Oma matkustamosi"},
  "Measure":{"SV": "Mät", "NO": "Mål", "DA": "Mål", "FI": "Mittaa"},
  "Measurements":{"SV": "Mått", "NO": "Mål", "DA": "Mål", "FI": "Mitat"},
  "Inspect":{"SV": "Titta närmare", "NO": "Se nærmere", "DA": "Se nærmere", "FI": "Katso tarkemmin"},
  "Play video":{"SV": "Spela video", "NO": "Spill av video", "DA": "Afspil video", "FI": "Toista video"},
  "Video unavailable":{"SV": "Videon är inte tillgänglig", "NO": "Videoen er ikke tilgjengelig", "DA": "Videoen er ikke tilgængelig", "FI": "Video ei ole saatavilla"},
  "Tilt to look around":{"SV": "Luta enheten för att se dig omkring", "NO": "Vipp enheten for å se deg rundt", "DA": "Vip enheden for at se dig omkring", "FI": "Katsele ympärillesi kallistamalla laitetta"},
  "Drag to look around":{"SV": "Dra för att se dig omkring", "NO": "Dra for å se deg rundt", "DA": "Træk for at se dig omkring", "FI": "Katsele ympärillesi vetämällä"},
  "Close full screen":{"SV": "Avsluta helskärm", "NO": "Avslutt fullskjerm", "DA": "Afslut fuld skærm", "FI": "Poistu koko näytön tilasta"},
  "Reset camera":{"SV": "Återställ vyn", "NO": "Tilbakestill visningen", "DA": "Nulstil visning", "FI": "Palauta näkymä"},
  "Zoom out":{"SV": "Zooma ut", "NO": "Zoom ut", "DA": "Zoom ud", "FI": "Loitonna"},
  "Zoom in":{"SV": "Zooma in", "NO": "Zoom inn", "DA": "Zoom ind", "FI": "Lähennä"},
  "Show guides":{"SV": "Visa måttlinjer", "NO": "Vis målelinjer", "DA": "Vis målelinjer", "FI": "Näytä mittaviivat"},
  "Hide guides":{"SV": "Dölj måttlinjer", "NO": "Skjul målelinjer", "DA": "Skjul målelinjer", "FI": "Piilota mittaviivat"},
  "Replay arrows":{"SV": "Visa pilarna igen", "NO": "Vis pilene på nytt", "DA": "Vis pilene igen", "FI": "Näytä nuolet uudelleen"},
  "Check options in My Trips":{"SV": "Se alternativ i Mina resor", "NO": "Se alternativer i Mine reiser", "DA": "Se muligheder i Mine rejser", "FI": "Katso vaihtoehdot kohdassa Omat matkat"},
  "Cabin images are unavailable for this aircraft.":{"SV": "Det finns inga kabinbilder för det här flygplanet.", "NO": "Det er ingen kabinbilder for dette flyet.", "DA": "Der er ingen kabinebilleder for dette fly.", "FI": "Tästä koneesta ei ole matkustamokuvia."}
});
// Airport navigator. Use the shared dictionary for existing translations.
for(const [EN,SV,NO,DA,FI] of [
  ["Local time","Lokal tid","Lokal tid","Lokal tid","Paikallinen aika"],
  ["Find at this airport","Hitta på flygplatsen","Finn på flyplassen","Find i lufthavnen","Hae lentoasemalta"],
  ["Airline, terminal, service","Flygbolag, terminal, service","Flyselskap, terminal, tjeneste","Flyselskab, terminal, service","Lentoyhtiö, terminaali, palvelu"],
  ["All terminals","Alla terminaler","Alle terminaler","Alle terminaler","Kaikki terminaalit"],
  ["Guide","Guide","Guide","Guide","Opas"],
  ["Services","Service","Tjenester","Service","Palvelut"],
  ["Travel","Resa","Reise","Rejse","Matka"],
  ["Flights","Flyg","Fly","Fly","Lennot"],
  ["Flight Info","Flyginformation","Flyinformasjon","Flyinformation","Lentotiedot"],
  ["Routes","Rutter","Ruter","Ruter","Reitit"],
  ["Website","Webbplats","Nettside","Hjemmeside","Sivusto"],
  ["Contact","Kontakt","Kontakt","Kontakt","Yhteys"],
  ["Map","Karta","Kart","Kort","Kartta"],
  ["Share","Dela","Del","Del","Jaa"],
  ["No information for this terminal.","Ingen information om denna terminal.","Ingen informasjon om denne terminalen.","Ingen oplysninger om denne terminal.","Tästä terminaalista ei ole tietoa."],
  ["No matches. Try another word or terminal.","Inga träffar. Prova ett annat ord eller en annan terminal.","Ingen treff. Prøv et annet ord eller en annen terminal.","Ingen resultater. Prøv et andet ord eller en anden terminal.","Ei osumia. Kokeile toista sanaa tai terminaalia."],
  ["Quick access","Genvägar","Snarveier","Genveje","Pikavalinnat"],
  ["Today","Idag","I dag","I dag","Tänään"],
  ["Tomorrow","Imorgon","I morgen","I morgen","Huomenna"],
  ["Terminals","Terminaler","Terminaler","Terminaler","Terminaalit"],
  ["Terminals & check-in","Terminaler och incheckning","Terminaler og innsjekking","Terminaler og check-in","Terminaalit ja lähtöselvitys"],
  ["Airport services","Flygplatsservice","Flyplasstjenester","Lufthavnsservice","Lentoasemapalvelut"],
  ["Getting there","Resväg","Veibeskrivelse","Transport","Kulkuyhteydet"],
  ["Airport transport","Flygplatstransport","Flyplasstransport","Lufthavnstransport","Lentoasemakuljetukset"],
  ["Getting to and from the airport","Till och från flygplatsen","Til og fra flyplassen","Til og fra lufthavnen","Lentoasemalle ja sieltä pois"],
  ["Security","Säkerhetskontroll","Sikkerhetskontroll","Sikkerhedskontrol","Turvatarkastus"],
  ["Lounges","Lounger","Lounger","Lounger","Lounget"],
  ["Parking","Parkering","Parkering","Parkering","Pysäköinti"],
  ["Food & drink","Mat och dryck","Mat og drikke","Mad og drikke","Ruoka ja juoma"],
  ["Airport hotels","Flygplatshotell","Flyplasshoteller","Lufthavnshoteller","Lentoasemahotellit"],
  ["Shopping","Butiker","Butikker","Butikker","Ostokset"],
  ["Amenities & passenger services","Service för resenärer","Passasjertjenester","Passagerservice","Matkustajapalvelut"],
  ["Lost & found","Hittegods","Hittegods","Hittegods","Löytötavarat"],
  ["About this airport","Om flygplatsen","Om flyplassen","Om lufthavnen","Tietoa lentoasemasta"],
  ["Official website","Officiell webbplats","Offisielt nettsted","Officiel hjemmeside","Virallinen sivusto"],
  ["Contact information","Kontaktuppgifter","Kontaktinformasjon","Kontaktoplysninger","Yhteystiedot"]
])TI_COPY[EN]??={EN,SV,NO,DA,FI};
for(const [EN,SV,NO,DA,FI] of [
  ["Guides","Guider","Guider","Guider","Oppaat"],
  ["Saved","Sparat","Lagret","Gemt","Tallennetut"],
  ["Save","Spara","Lagre","Gem","Tallenna"],
  ["Save guide","Spara guide","Lagre guide","Gem guide","Tallenna opas"],
  ["Remove from saved","Ta bort från sparat","Fjern fra lagrede","Fjern fra gemte","Poista tallennetuista"],
  ["Saved guides","Sparade guider","Lagrede guider","Gemte guider","Tallennetut oppaat"],
  ["Available until you leave Travel Info.","Tillgängliga tills du lämnar Reseinformation.","Tilgjengelige til du forlater Reiseinformasjon.","Tilgængelige, indtil du forlader Rejseinformation.","Käytettävissä, kunnes poistut Matkustustiedoista."],
  ["Open a guide and select Save to keep it here.","Öppna en guide och välj Spara för att spara den här.","Åpne en guide og velg Lagre for å ha den her.","Åbn en guide, og vælg Gem for at gemme den her.","Avaa opas ja valitse Tallenna, niin löydät sen täältä."],
  ["Find a guide","Hitta en guide","Finn en guide","Find en guide","Etsi opas"],
  ["Explore places","Utforska platser","Utforsk steder","Udforsk steder","Tutustu kohteisiin"],
  ["Select a place to look around or an airline to explore its fleet.","Välj en plats att utforska eller ett flygbolag för att se flygplanen.","Velg et sted å utforske eller et flyselskap for å se flyflåten.","Vælg et sted at udforske eller et flyselskab for at se flyflåden.","Valitse kohde tai tutustu lentoyhtiön laivastoon."],
  ["Views vary by airline and aircraft.","Vyerna varierar beroende på flygbolag och flygplan.","Visningene varierer etter flyselskap og flytype.","Visningerne varierer efter flyselskab og flytype.","Näkymät vaihtelevat lentoyhtiön ja konetyypin mukaan."],
  ["Explore aircraft","Utforska flygplan","Utforsk fly","Udforsk fly","Tutustu lentokoneisiin"],
  ["No views available yet.","Inga vyer är tillgängliga än.","Ingen visninger er tilgjengelige ennå.","Der er endnu ingen visninger.","Näkymiä ei ole vielä saatavilla."],
  ["Guide sections","Guidens avsnitt","Deler av guiden","Afsnit i guiden","Oppaan osiot"],
  ["Expand all","Visa alla","Vis alle","Vis alle","Avaa kaikki"],
  ["Collapse all","Dölj alla","Skjul alle","Skjul alle","Sulje kaikki"],
  ["Stay details","Boendeinformation","Om oppholdet","Om opholdet","Majoitustiedot"],
  ["Room types","Rumstyper","Romtyper","Værelsestyper","Huonetyypit"],
  ["Facilities","Faciliteter","Fasiliteter","Faciliteter","Palvelut"],
  ["Meals & board","Måltider och pension","Måltider og pensjon","Måltider og pension","Ateriat ja ruokailut"],
  ["Hotel policies","Hotellregler","Hotellregler","Hotelregler","Hotellin käytännöt"],
  ["Property facts","Hotellfakta","Hotellfakta","Hotelfakta","Hotellitiedot"],
  ["Before you arrive","Före ankomst","Før ankomst","Før ankomst","Ennen saapumista"],
  ["Pickup & drop-off","Hämtning och avlämning","Henting og avlevering","Afhentning og afsætning","Nouto ja määränpää"],
  ["Vehicle & journey details","Fordon och resa","Kjøretøy og reise","Køretøj og rejse","Ajoneuvo ja matka"],
  ["Before pickup","Före hämtning","Før henting","Før afhentning","Ennen noutoa"],
  ["When & where","Tid och plats","Tid og sted","Tid og sted","Aika ja paikka"],
  ["Before you go","Före avresa","Før avreise","Før afrejse","Ennen lähtöä"],
  ["Venue & entry","Plats och entré","Sted og inngang","Sted og adgang","Paikka ja sisäänpääsy"],
  ["Restrictions & access","Begränsningar och tillträde","Begrensninger og adgang","Begrænsninger og adgang","Rajoitukset ja pääsy"],
  ["Ticket & voucher information","Biljetter och värdebevis","Billetter og verdikuponger","Billetter og værdikuponer","Liput ja tositteet"],
  ["Included","Ingår","Inkludert","Inkluderet","Sisältyy"],
  ["Not included","Ingår inte","Ikke inkludert","Ikke inkluderet","Ei sisälly"],
  ["Itinerary","Resplan","Reiseplan","Rejseplan","Matkaohjelma"],
  ["Highlights","Höjdpunkter","Høydepunkter","Højdepunkter","Kohokohdat"],
  ["Overview","Översikt","Oversikt","Oversigt","Yleiskatsaus"],
  ["About","Om","Om","Om","Tietoa"],
  ["Open","Öppna","Åpne","Åbn","Avaa"],
  ["Hi, I’m Alexandra.","Hej, jag heter Alexandra.","Hei, jeg heter Alexandra.","Hej, jeg hedder Alexandra.","Hei, olen Alexandra."],
  ["What can I help you find?","Vad kan jag hjälpa dig att hitta?","Hva kan jeg hjelpe deg med å finne?","Hvad kan jeg hjælpe dig med at finde?","Mitä haluaisit löytää?"],
  ["Alexandra’s suggestions","Alexandras förslag","Alexandras forslag","Alexandras forslag","Alexandran ehdotukset"],
  ["My best matches","Mina bästa träffar","Mine beste treff","Mine bedste resultater","Parhaat osumat"],
  ["Other airports","Övriga flygplatser","Andre flyplasser","Andre lufthavne","Muut lentoasemat"],
  ["Country, city, airport or code","Land, stad, flygplats eller kod","Land, by, flyplass eller kode","Land, by, lufthavn eller kode","Maa, kaupunki, lentoasema tai koodi"],
  ["Answer","Svar","Svar","Svar","Vastaus"]
])TI_COPY[EN]??={EN,SV,NO,DA,FI};
const t=value=>TI_COPY[value]?.[STATE.language]||value;
function normalizeTravelLanguage(value){
  const code=text(value).toUpperCase().split(/[-_]/)[0];
  return code==="NB"||code==="NN"?"NO":(["EN","SV","NO","DA","FI"].includes(code)?code:"EN");
}
function translateTravelShell(){
  document.documentElement.lang=STATE.language==="NO"?"nb":STATE.language.toLowerCase();
  document.querySelectorAll("[data-ti-copy]").forEach(el=>{el.textContent=t(el.dataset.tiCopy)});
  document.querySelectorAll("[data-ti-placeholder]").forEach(el=>{el.placeholder=t(el.dataset.tiPlaceholder)});
  document.querySelectorAll("[data-ti-aria]").forEach(el=>{el.setAttribute("aria-label",t(el.dataset.tiAria))});
}
function setTravelLanguage(value){
  if(!value)return;
  const next=normalizeTravelLanguage(value);
  tiSetSwedaviaLanguage(next.toLowerCase());
  if(next===STATE.language)return;
  stopTravelDay();
  STATE.language=next;
  translateTravelShell();
  renderAll();
  if(STATE.activeDetail)renderDetail(STATE.activeDetail);
  if(STATE.tripOpen)renderTripPanel();
  retryData();
}

const ICONS={
  checkIn:'<svg class="ti-icon" viewBox="0 0 24 24"><path d="M4 4h16v5a3 3 0 0 0 0 6v5H4v-5a3 3 0 0 0 0-6Z"/><path d="m9 12 2 2 4-4"/></svg>',
  bookmark:'<svg class="ti-icon" viewBox="0 0 24 24"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/></svg>',
  panorama:'<svg class="ti-icon" viewBox="0 0 24 24"><path d="M3 5q9 4 18 0v14q-9-4-18 0Z"/><path d="m4 16 5-5 4 4 3-3 4 4"/><circle cx="15" cy="10" r="1"/></svg>',
  search:'<svg class="ti-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.7-3.7"></path></svg>',
  arrow:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg>',
  back:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M19 12H5"></path><path d="m11 18-6-6 6-6"></path></svg>',
  close:'<svg class="ti-icon" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"></path></svg>',
  bag:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><rect x="5" y="7" width="14" height="13" rx="2"></rect><path d="M9 7V5a3 3 0 0 1 6 0v2M9 11v5M15 11v5"></path></svg>',
  dining:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M18 3c-2 2-3 5-3 9h4M19 3v18"></path></svg>',
  passport:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"></rect><circle cx="12" cy="11" r="3"></circle><path d="M9 17h6M12 8v6M9 11h6"></path></svg>',
  pin:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg>',
  aircraft:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M3 11.5 10 9V4.5c0-1.2.9-2.5 2-2.5s2 1.3 2 2.5V9l7 2.5v2L14 13v5l2.5 1.5V21L12 20l-4.5 1v-1.5L10 18v-5l-7 .5Z"></path></svg>',
  help:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M9.8 9a2.4 2.4 0 1 1 3.7 2c-1 .6-1.5 1.1-1.5 2.2"></path><path d="M12 17h.01"></path></svg>',
  message:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M5 18 3 21l5-1h9a4 4 0 0 0 4-4V7a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v7a4 4 0 0 0 2 4Z"></path></svg>',
  spark:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1-4.1-1.4 4.1-1.4L12 3Z"></path><path d="m18 14 .8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8L18 14Z"></path></svg>',
  hotel:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M3 20V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14M17 10h2a2 2 0 0 1 2 2v8M7 8h2M12 8h2M7 12h2M12 12h2M7 16h2M12 16h2M2 20h20"></path></svg>',
  transfer:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 7h13l3 4v6H4Z"></path><path d="M7 7V4h7v3M6 17v2M18 17v2"></path><circle cx="7" cy="17" r="2"></circle><circle cx="17" cy="17" r="2"></circle></svg>',
  tour:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 20V6l5-2 6 2 5-2v14l-5 2-6-2-5 2Z"></path><path d="M9 4v14M15 6v14"></path></svg>',
  ticket:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4Z"></path><path d="M12 7v12"></path></svg>',
  activity:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"></circle><path d="m12 7 1.6 3.4L17 12l-3.4 1.6L12 17l-1.6-3.4L7 12l3.4-1.6L12 7Z"></path></svg>',
  chevron:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"></path></svg>',
  external:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M14 5h5v5M12 12l7-7"></path><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"></path></svg>',
  refresh:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M20 7v5h-5"></path><path d="M18.5 16a8 8 0 1 1 .8-8.4L20 12"></path></svg>',
  weather:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M7 17h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.8A3.2 3.2 0 0 0 7 17Z"></path></svg>'
};
function icon(name,cls=""){const raw=ICONS[name]||ICONS.help;return cls?raw.replace('class="ti-icon','class="ti-icon '+cls):raw}
function hydrateStaticIcons(root=document){root.querySelectorAll?.("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon)})}

function post(type,payload={}){
  if(STAFF_PREVIEW)return;
  try{window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*")}catch(_){ }
}
function announce(message){$("tiLive").textContent=text(message)}
function setStatus(message,retry=false){
  const el=$("tiStatus");el.replaceChildren();const msg=text(message);el.hidden=!msg;if(!msg)return;
  const span=document.createElement("span");span.textContent=msg;el.append(span);
  if(retry){const button=document.createElement("button");button.type="button";button.className="ti-action-chip";button.style.marginLeft="10px";button.innerHTML=`${icon("refresh")} Try again`;button.addEventListener("click",retryData,{once:true});el.append(button)}
}
let bootstrapWatchdog=0;
function clearBootstrapWatchdog(){if(bootstrapWatchdog){clearTimeout(bootstrapWatchdog);bootstrapWatchdog=0}}
function armBootstrapWatchdog(delay=BOOTSTRAP_WATCHDOG_MS){
  clearBootstrapWatchdog();
  bootstrapWatchdog=setTimeout(()=>{
    bootstrapWatchdog=0;
    if(STATE.dataState!=="loading")return;
    STATE.dataState="error";
    const message="Travel information is taking longer than expected. Please try again.";
    setStatus(message,true);renderDirectory();announce(message);
  },delay);
}

const LIBRARIES=[
  {key:"airlines",title:"Airline Information",short:"Airlines",icon:"aircraft"},
  {key:"airports",title:"Airport Information",short:"Airports",icon:"pin"},
];
// Product records are only rendered in the isolated Inventory editor preview.
const PREVIEW_LIBRARIES=[
  {key:"hotels",title:"Hotel Information",short:"Hotels",icon:"hotel"},
  {key:"transfers",title:"Transfer Information",short:"Transfers",icon:"transfer"},
  {key:"tours",title:"Tours",short:"Tours",icon:"tour"},
  {key:"activities",title:"Activities & Excursions",short:"Activities",icon:"activity"},
  {key:"tickets",title:"Tickets & Vouchers",short:"Tickets",icon:"ticket"}
];
function libraryDef(key){return LIBRARIES.find(x=>x.key===key)||(STAFF_PREVIEW&&PREVIEW_LIBRARIES.find(x=>x.key===key))}
function itemsFor(key){
  if(key==="faq")return arr(DATA.helpCenter?.topics);
  if(key==="articles")return arr(DATA.articles);
  if(key==="airlines")return arr(DATA.airlines).filter(item=>!item.displayGroup||item.displayGroup.id===item.id);
  return libraryDef(key)?arr(DATA[key]):[];
}
function itemTitle(x){if(x?._library==="airlines")return airlineName(x);return formatTextValue(x?.displayGroup?.name??x?.name??x?.title??x?.shortName??x?.code??x?.iataCode??x?.iata)||"Untitled"}
function itemSummary(x){return formatTextValue(x?.summary??x?.subtitle??x?.description??x?.excerpt??x?.body??x?.information??x?.city??x?.country??"")}
function itemLogoUrl(x){return safeExternal(text(x?.logo||x?.logoUrl||x?.logoIcon||x?.logoIconUrl||x?.logoLightUrl||x?.logoDarkUrl||""))}
function themedInventoryLogo(x,fallback="",className=""){
  const light=safeExternal(x?.logoLightUrl),dark=safeExternal(x?.logoDarkUrl);
  const neutral=safeExternal(fallback)||itemLogoUrl(x);
  const url=light||neutral||dark;
  if(!url)return "";
  const img=`<img${className?' class="'+esc(className)+'"':""} src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  return dark?`<picture class="ti-themed-logo" data-dark-variant="true"${url===dark?" data-dark-only":""}><source media="(prefers-color-scheme: dark)" srcset="${esc(dark)}">${img}</picture>`:img;
}
function itemHeroUrl(x){return safeExternal(text(x?.heroImage||x?.heroImageUrl||x?.image||x?.image_url||x?.imageUrl||""))}
function itemImage(x){return itemHeroUrl(x)||itemLogoUrl(x)}
function directoryCode(x){return x?.displayGroup?.codes?.join(" / ")||itemCode(x)}
function itemCode(x){return text(x?.iataCode||x?.iata||x?.code||x?.icaoCode||x?.icao||"")}
function airlineBrandHtml(item,placement){
  const group=item.displayGroup;
  const sources=placement==="thumbnail"?group?.thumbnails:group?.logos;
  if(!sources?.length)return "";
  return `<span class="ti-brand-images">${sources.map((source,index)=>{
    const url=safeExternal(source);
    return url?`<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<span>${esc(group.codes[index]||"")}</span>`;
  }).join("")}</span>`;
}
function directoryImageUrl(x){
  return ["airlines","airports"].includes(x._library)?safeExternal(x.logoIcon)||itemLogoUrl(x):safeExternal(x.thumbnail)||safeExternal(x.image)||itemHeroUrl(x);
}
function displayImageUrl(x){return directoryImageUrl(x)||itemImage(x)}
function isLogoMedia(x,url){return Boolean(url&&[itemLogoUrl(x),safeExternal(x.logoIcon)].includes(url))}
function libraryLabel(key){return key==="faq"||key==="articles"?t("Travel help"):t(libraryDef(key)?.short||"Travel Info")}
function searchKey(value){
  return text(value).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[–—_.-]+/g," ").replace(/\s+/g," ").trim();
}
function contentSearchText(x){
  return searchKey([itemTitle(x),directoryCode(x),x?.icaoCode,x?.icao,x?.city,x?.metroCity,x?.country,x?.summary,x?.subtitle,x?.description,x?.excerpt,x?.body,x?.category,x?.destination,x?.tags,x?.meetingPoint,x?.fromLocation,x?.toLocation].flat().join(" "));
}
function normalizeContentItem(item,library){
  const normalized={...item,_library:library};
  const extra=library==="airports"?[airportCountry(item),item.countryCode,item.countryName]:[];
  normalized._search=searchKey([contentSearchText(normalized),...extra].join(" "));
  return normalized;
}
function isSpecialAssistanceContent(x){
  const hay=lower([x?.title,x?.name,x?.slug,x?.category,arr(x?.tags).join(" ")].filter(Boolean).join(" "));
  return /(special assistance|accessib|wheelchair|reduced mobility|mobility assistance|medical assistance|medical equipment|service animal|service dog|guide dog|hidden disabil|disabil|oxygen|cpap)/.test(hay);
}
function publicHelpTopics(){return arr(DATA.helpCenter?.topics).filter(x=>!isSpecialAssistanceContent(x))}
function publicArticles(){return arr(DATA.articles).filter(x=>!isSpecialAssistanceContent(x))}

const TI_TOPIC_SEARCH=[
  {tab:"baggage",label:"Baggage",words:"baggage luggage bag carryon carry-on suitcase bagage bagasje handbagage käsimatkatavara matkatavarat"},
  {tab:"before",label:"Check-in",words:"checkin check-in check in boarding gate lounge incheckning innsjekking ombordstigning lähtöselvitys"},
  {tab:"onboard",label:"On board",words:"wifi wi-fi meal meals cabin seat seats food onboard ombord måltider mat dryck kabin reseklass reiseklasse ateriat istuin"},
  {tab:"aircraft",label:"Aircraft & Walkaround",words:"aircraft fleet walkaround aircrafts flygplan flyflåte flyflåde lentokone"},
  {tab:"support",label:"Support & sources",words:"delay delayed cancellation cancelled lost damage compensation försening inställt forsinkelse aflysning peruutus"}
];
const TRAVEL_TOOLS=[
  {id:"flight-status",title:"Flight status",sub:"Look up a flight or see airport arrivals and departures.",keywords:"flight tracker number arrivals departures delay airport board",icon:"aircraft"},
  {id:"baggage",title:"Baggage allowance",sub:"Compare allowances by airline and fare.",keywords:"bag carry on checked luggage weight suitcase",icon:"bag"},
  {id:"requirements",title:"Passport & entry requirements",sub:"Check passport and entry rules for your journey.",keywords:"visa travel requirements nationality transit immigration documents",icon:"passport"},
  {id:"assistance",title:"Special assistance",sub:"Arrange help with mobility, accessibility or medical needs.",keywords:"accessibility wheelchair oxygen service animal disability",icon:"help"},
  {id:"insurance",title:"Travel insurance",sub:"Read the travel insurance guide.",keywords:"insurance cancellation cover",icon:"ticket"},
  {id:"support",title:"Contact support",sub:"Send an itinerary question to SKANDI Travel Support.",keywords:"contact help booking support kundservice kundeservice asiakaspalvelu",icon:"message"},
  {id:"my-trips",title:"My Trips",sub:"View your own booking",keywords:"booking reservation mina resor mine reiser mine rejser omat matkat",icon:"ticket"},
  {id:"check-in",title:"Check-in",sub:"Find airline check-in guidance",keywords:"incheckning innsjekking lähtöselvitys boarding",icon:"passport"}
];
function buildSearchIndex(){
  const helpers={
    airlines:"airline baggage check in boarding cabin seat food wifi fleet",
    airports:"airport terminal connections check in security lounge transport arrivals departures flight status",
  };
  const index=TRAVEL_TOOLS.map(utility=>({
    kind:"utility",group:"Travel tools",utility,search:searchKey(`${utility.title} ${t(utility.title)} ${utility.sub} ${utility.keywords} ${Object.values(TI_COPY[utility.title]||{}).join(" ")}`)
  }));
  const add=(key,records,group)=>{
    for(const source of records){
      const item=normalizeContentItem(source,key);
      index.push({kind:"content",group,item,search:item._search,categoryWords:helpers[key]||""});
      if(key==="airlines")for(const topic of TI_TOPIC_SEARCH)index.push({kind:"topic",group,item,topic,search:searchKey([itemTitle(item),itemCode(item),item.icaoCode,item.shortName,topic.label,topic.words].join(" "))});
    }
  };
  LIBRARIES.forEach(def=>add(def.key,def.key==="airlines"?arr(DATA.airlines):itemsFor(def.key),def.short));
  add("faq",publicHelpTopics(),"Travel help");
  add("articles",publicArticles(),"Travel help");
  STATE.searchIndex=index;
}

function journeyGroups(){
  const live=arr(DATA.helpCenter?.groups).slice().sort((a,b)=>(Number(a.sortOrder)||0)-(Number(b.sortOrder)||0));
  return live.filter(group=>text(group.id||group.groupId)&&text(group.title));
}
function renderJourneyFilter(){
  const select=$("tiJourneyFilter");
  const groups=journeyGroups();
  // Only the stage rail is shown. Keep the form value synchronized for host integrations.
  $("tiJourneyFilterWrap").hidden=true;
  select.innerHTML='<option value="">'+esc(t("All stages"))+'</option>'+groups.map(group=>{
    const id=text(group.id||group.groupId);
    return `<option value="${esc(id)}">${esc(group.title)}</option>`;
  }).join("");
  if(!groups.some(group=>text(group.id||group.groupId)===STATE.activeJourneyGroup))STATE.activeJourneyGroup="";
  select.value=STATE.activeJourneyGroup;
}
function renderJourneyStages(){
  const host=$("tiJourneyStages"), groups=journeyGroups();
  $("tiJourney").hidden=!groups.length||STATE.activeLibrary!=="faq";
  host.innerHTML=groups.map(group=>{
    const id=text(group.id||group.groupId);
    const active=STATE.activeLibrary==="faq"&&STATE.activeJourneyGroup===id;
    return `<button type="button" data-journey-stage="${esc(id)}" aria-controls="tiDirectoryList" aria-pressed="${active}"><span>${esc(group.title)}</span></button>`;
  }).join("");
}
function filterDefinitions(){
  return [{key:"faq",title:t("Travel help")},...LIBRARIES.map(d=>({key:d.key,title:t(d.short)}))];
}
// Keep only public guide identifiers for the lifetime of this page. Resolve
// against the current localized directory each time, never against trip data.
function keepKey(item){
  const id=text(item?.id||item?.topicId||item?.slug||itemCode(item));
  return id&&item?._library?item._library+":"+id:"";
}
function collectionItems(){
  return STATE.searchIndex.filter(row=>row.kind==="content").map(row=>row.item);
}
function refreshKeep(){
  const button=$("tiKeep"),key=keepKey(STATE.activeDetail);
  const saved=STATE.savedGuides.has(key);
  button.hidden=STAFF_PREVIEW||!key||!collectionItems().some(item=>keepKey(item)===key);
  button.setAttribute("aria-pressed",String(saved));
  button.setAttribute("aria-label",t(saved?"Remove from saved":"Save guide"));
  $("tiKeepLabel").textContent=t(saved?"Saved":"Save");
  const count=$("tiSavedCount");
  count.hidden=!STATE.savedGuides.size;
  count.textContent=String(STATE.savedGuides.size);
}
function setBrowse(mode){
  const changed=STATE.browse!==mode;
  STATE.browse=mode;
  const picker=$("tiDirectorySearch");
  const guides=mode==="guides";
  const target=$(guides?"tiGuideLookup":"tiCollectionTop");
  if(picker.parentElement.parentElement!==target)target.append(picker.parentElement);
  picker.type=guides&&$("tiWorkspace").hidden?"hidden":"search";
  picker.parentElement.hidden=guides&&STATE.activeLibrary==="faq";
  if(guides)configureGuideLookup();
  if(mode!=="guides"){
    picker.placeholder=t("Find a guide");
    picker.setAttribute("aria-label",t("Find a guide"));
  }
  if(changed){
    picker.value=mode==="guides"?STATE.directoryQuery:"";
    STATE.collectionLimit=PAGE_SIZE;
  }
  $("tiBrowseGuides").hidden=mode!=="guides";
  $("tiCollection").hidden=mode==="guides";
  $("tiBrowseModes").querySelectorAll("button").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.browse===mode)));
  if(mode!=="guides")renderCollection();
}
function placeViews(item){
  return arr(item.guideWalk).filter(view=>safeExternal(view?.image));
}
function openPlaceViews(item,trigger){
  openDetail(item,trigger,"overview");
  const tour=$("tiDetailMount").querySelector(".ti-place-tour");
  if(!tour)return;
  tour.open=true;
  tour.querySelector("summary")?.focus({preventScroll:true});
  requestAnimationFrame(()=>{if(tour.isConnected)tour.scrollIntoView({block:"start",behavior:movement()})});
}
function renderCollection(){
  const walk=STATE.browse==="walk",host=$("tiCollectionResults");
  $("tiCollectionHeading").textContent=walk?"Walkaround":t("Saved guides");
  $("tiCollectionNote").textContent=walk?t("Select a place to look around or an airline to explore its fleet."):t("Available until you leave Travel Info.");
  const field=$("tiDirectorySearch"),term=searchKey(field.value);
  const all=collectionItems().filter(item=>walk
    ?item._library==="airlines"||placeViews(item).length
    :STATE.savedGuides.has(keepKey(item)));
  field.parentElement.hidden=!all.length&&!term;
  const words=term.split(" ");
  const rows=all.filter(item=>{
    const value=item._search+" "+searchKey(libraryLabel(item._library));
    return words.every(word=>value.includes(word));
  }).sort((a,b)=>itemTitle(a).localeCompare(itemTitle(b)));
  // Page both groups together, even when there are hundreds of places.
  const visible=[];
  if(walk){
    const places=rows.filter(item=>item._library!=="airlines");
    const airlines=rows.filter(item=>item._library==="airlines");
    for(let i=0;i<Math.max(places.length,airlines.length)&&visible.length<STATE.collectionLimit;i++){
      if(places[i])visible.push(places[i]);
      if(airlines[i]&&visible.length<STATE.collectionLimit)visible.push(airlines[i]);
    }
  }else visible.push(...rows.slice(0,STATE.collectionLimit));
  host.onclick=null;
  if(!visible.length){
    const message=STATE.dataState==="loading"?"Loading guides…":STATE.dataState==="error"?"Guides could not be loaded. Use Try again above.":term?"No Travel Info matches this search.":walk?"No views available yet.":"Open a guide and select Save to keep it here.";
    host.innerHTML=`<p role="status" class="ti-collection-empty">${esc(t(message))}</p>`;
    return;
  }
  const renderCard=(item,index)=>{
    const airline=item._library==="airlines",title=itemTitle(item);
    const art=walk&&!airline?safeExternal(placeViews(item)[0].image):directoryImageUrl(item);
    const description=uniq([libraryLabel(item._library),itemCode(item),item.city]).join(" · ");
    return `<button class="ti-view-card${walk&&!airline?" is-scene":""}" type="button" data-open-view="${index}"${walk&&airline?' data-topic="aircraft"':""}>
      <span class="ti-view-art${isLogoMedia(item,art)?" is-logo":""}">${art?`<img src="${esc(art)}" loading="lazy" referrerpolicy="no-referrer" alt="">`:icon(libraryDef(item._library)?.icon||"help")}</span>
      <span><small>${esc(description)}</small><strong>${esc(title)}</strong></span>${icon(walk?"panorama":"arrow")}</button>`;
  };
  const groups=walk?[["Explore places",false],["Explore aircraft",true]]:[["",null]];
  host.innerHTML=groups.map(([title,air])=>{
    const cards=visible.map((item,i)=>air===null||air===(item._library==="airlines")?renderCard(item,i):"").join("");
    if(!cards)return "";
    return `${title?`<h4>${esc(t(title))}</h4>`:""}${air?`<p>${esc(t("Views vary by airline and aircraft."))}</p>`:""}<div class="ti-view-grid">${cards}</div>`;
  }).join("")+(rows.length>visible.length?`<button type="button" class="ti-btn" data-view-more>${esc(t("Show more"))} (${rows.length-visible.length})</button>`:"");
  host.onclick=event=>{
    if(event.target.closest("[data-view-more]")){
      const first=STATE.collectionLimit;
      STATE.collectionLimit+=PAGE_SIZE;
      renderCollection();
      host.querySelector(`[data-open-view="${first}"]`)?.focus();
      return;
    }
    const btn=event.target.closest("[data-open-view]");
    if(!btn)return;
    const item=visible[Number(btn.dataset.openView)];
    if(!walk)openDetail(item,btn);
    else if(item._library==="airlines")openDetail(item,btn,"aircraft");
    else openPlaceViews(item,btn);
  };
}
function configureGuideLookup(){
  const search=$("tiDirectorySearch");
  const label=STATE.activeLibrary==="airlines"?"Airline, code or topic":STATE.activeLibrary==="airports"?"Country, city, airport or code":"Find a guide";
  search.placeholder=t(label);
  search.setAttribute("aria-label",search.placeholder);
  search.parentElement.hidden=STATE.activeLibrary==="faq";
  search.type=$("tiWorkspace").hidden?"hidden":"search";
}
function showWorkspace(){
  $("tiWorkspace").hidden=false;
  $("tiHome").classList.add("is-browsing");
}
function setLibrary(key,scroll=false,preserveMode=false){
  if(!filterDefinitions().some(item=>item.key===key))return;
  if(!preserveMode)showWorkspace();
  if(!preserveMode&&STATE.browse!=="guides")setBrowse("guides");
  const changed=STATE.activeLibrary!==key;
  STATE.activeLibrary=key;
  if(changed){STATE.activeJourneyGroup="";STATE.visibleCount=PAGE_SIZE;STATE.directoryQuery="";if($("tiDirectorySearch"))$("tiDirectorySearch").value="";}
  if(STATE.browse==="guides")configureGuideLookup();
  $("tiDirectoryHeading").textContent=key==="faq"?t("Travel help"):t(libraryDef(key).title);
  const rail=$("tiFilterTabs");
  rail.querySelectorAll("[data-filter]").forEach(btn=>btn.setAttribute("aria-pressed",btn.dataset.filter===key?"true":"false"));
  const selected=rail.querySelector('[aria-pressed="true"]');
  if(selected&&rail.clientWidth&&rail.scrollWidth>rail.clientWidth){
    const bounds=rail.getBoundingClientRect(),button=selected.getBoundingClientRect();
    if(button.left<bounds.left)rail.scrollLeft+=button.left-bounds.left;
    else if(button.right>bounds.right)rail.scrollLeft+=button.right-bounds.right;
  }
  renderJourneyFilter();
  renderJourneyStages();
  renderDirectory();
  if(scroll){
    $("tiDirectoryHeading").focus({preventScroll:true});
    scrollTravelInfo(0);
  }
}
function renderFilters(){
  $("tiFilterTabs").innerHTML=filterDefinitions().map(d=>`<button type="button" data-filter="${d.key}" aria-controls="tiDirectoryList" aria-pressed="${STATE.activeLibrary===d.key}">${icon(libraryDef(d.key)?.icon||"help")}<span>${esc(d.title)}</span></button>`).join("");
}
function directoryRows(){
  if(STATE.activeLibrary!=="faq"){
    const collator=new Intl.Collator(document.documentElement.lang||"en",{numeric:true,sensitivity:"base"});
    const compare=collator.compare;
    return itemsFor(STATE.activeLibrary).map(item=>normalizeContentItem(item,STATE.activeLibrary))
      .sort((a,b)=>{
        if(STATE.activeLibrary==="airports"){
          const left=airportCountry(a),right=airportCountry(b);
          const country=Number(!left)-Number(!right)||compare(left,right)||left.localeCompare(right);
          if(country)return country;
          const city=compare(airportDirectoryCity(a),airportDirectoryCity(b));
          if(city)return city;
        }
        return compare(itemTitle(a),itemTitle(b))||compare(itemCode(a),itemCode(b));
      });
  }
  const stage=STATE.activeJourneyGroup;
  const byStage=item=>!stage||text(item.groupId||item.group_id)===stage;
  const topics=publicHelpTopics().filter(byStage).map(item=>normalizeContentItem(item,"faq"));
  const articles=publicArticles().filter(byStage).map(item=>normalizeContentItem(item,"articles"));
  return [...topics,...articles].sort((a,b)=>Number(Boolean(b.featured))-Number(Boolean(a.featured))||
    (Number(a.sortOrder)||100)-(Number(b.sortOrder)||100)||itemTitle(a).localeCompare(itemTitle(b)));
}
function airportDirectoryCity(item){
  return text(item.metroCity||item.city);
}
const regionLabels=new Map();
function airportCountry(item){
  const region=text(item.countryName||item.country||item.countryCode);
  const code=region.toUpperCase();
  if(!/^[A-Z]{2}$/.test(code)||!Intl.DisplayNames)return region;
  const locale=document.documentElement.lang||"en";
  if(!regionLabels.has(locale))regionLabels.set(locale,new Intl.DisplayNames([locale],{type:"region",fallback:"none"}));
  return regionLabels.get(locale).of(code)||region;
}
function stationCode(item){
  const codes=[item.iataCode,item.iata,item.code,item.icaoCode,item.icao].map(value=>text(value).toUpperCase());
  return codes.find(value=>/^[A-Z]{3}$/.test(value))||codes.find(value=>/^[A-Z]{4}$/.test(value))||"";
}
function stationCard(item,index,previous){
  const country=airportCountry(item);
  const heading=!previous||airportCountry(previous)!==country
    ?`<h3 class="ti-airport-country">${esc(country||t("Other airports"))}</h3>`:"";
  const name=itemTitle(item),city=airportDirectoryCity(item),code=stationCode(item);
  const logo=themedInventoryLogo(item);
  const map=safeExternal(item.airportMapUrl),flights=/^[A-Z]{3}$/.test(tiAirportIata(item));
  return heading+`<article class="ta-station">
    ${logo?`<span class="ta-watermark" aria-hidden="true">${logo}</span>`:""}
    <button class="ti-guide-result" type="button" data-directory-index="${index}" aria-label="${esc(t("Open"))} ${esc(name)}" aria-describedby="tiStation${index}">
      <span class="ti-guide-result-media ti-airport-directory-code" id="tiStation${index}">${esc(code)||icon("pin")}</span>
      <span class="ti-guide-result-title"><strong>${esc(name)}</strong>${city&&city!==name?`<small class="ti-airport-directory-city">${esc(city)}</small>`:""}</span>
      ${icon("chevron")}
    </button>
    ${flights||map?`<div class="ta-station-actions">
      ${flights?["departures","arrivals"].map(side=>`<button type="button" data-ta-station="${index}" data-ta-side="${side}" aria-label="${esc(name)} · ${esc(t(human(side)))}">${esc(t(human(side)))}</button>`).join(""):""}
      ${map?`<a href="${esc(map)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name)} · ${esc(t("Airport map"))}">${esc(t("Map"))} ${icon("external")}</a>`:""}
    </div>`:""}</article>`;
}
function bindDirectoryArt(host){
  host.querySelectorAll(".ti-operator-art img,.ta-watermark img").forEach(img=>{
    const art=img.closest(".ti-operator-art,.ta-watermark");
    const display=visible=>{
      art.hidden=!visible;
      const fallback=art.parentElement.querySelector(".ti-carrier-fallback");
      if(fallback)fallback.hidden=visible;
    };
    img.addEventListener("error",()=>display(false));
    img.addEventListener("load",()=>display(true));
    if(img.complete&&img.currentSrc&&!img.naturalWidth)display(false);
  });
}
function directoryMeta(item){
  const code=item._library==="airlines"?directoryCode(item):"";
  return uniq([code,item.city,item.country].map(text).filter(Boolean)).join(" · ");
}
// Keep each operating carrier searchable even when Inventory groups their artwork.
function airlineName(x){return text(x.name||x.title||x.shortName||itemCode(x))}
function airlineMembers(x){
  return x.displayGroup?.id?arr(DATA.airlines).filter(a=>a.displayGroup?.id===x.displayGroup.id):[x];
}
function airlineMatches(term){
  const words=term.split(" ");
  const operators=arr(DATA.airlines);
  const codes=x=>[itemCode(x),x.icaoCode,x.icao].map(searchKey).filter(Boolean);
  const topic=TI_TOPIC_SEARCH.find(row=>words.some(w=>w.length>2&&searchKey(row.words+" "+t(row.label)).split(" ").includes(w)));
  const subject=topic?words.filter(w=>!searchKey(topic.words+" "+t(topic.label)).split(" ").includes(w)):words;
  const byCode=operators.filter(a=>codes(a).some(c=>subject.includes(c)));
  const matches=(byCode.length?byCode:operators).flatMap(a=>{
    const name=searchKey(airlineName(a)),short=searchKey(a.shortName);
    const identity=[name,short,...codes(a)].join(" ");
    if(!subject.every(w=>identity.includes(w)))return [];
    const score=!subject.length?0:byCode.length?4:[name,short].includes(subject.join(" "))?3:name.startsWith(subject.join(" "))?2:1;
    return [{...normalizeContentItem(a,"airlines"),topic,score}];
  });
  return matches.sort((a,b)=>b.score-a.score||airlineName(a).localeCompare(airlineName(b)));
}
function flightLegs(){
  const payload=STATE.tripDetail;
  return STATE.tripOpen&&STATE.tripState==="ready"&&payload?.trip?.id===STATE.tripSelection&&payload?.air?.status==="confirmed"?arr(payload.air.segments):[];
}
function legCarrier(leg){return text(leg?.operatingCarrier||leg?.marketingCarrier)}
function legLabel(leg){
  return [[leg.origin,leg.destination].filter(Boolean).join(" → "),text(leg.marketingCarrier)+text(leg.flightNumber),text(leg.departingAt).slice(0,10)].filter(Boolean).join(" · ");
}
function selectedFlight(x){
  const leg=flightLegs()[STATE.airlineLeg];
  return leg&&legCarrier(leg)===itemCode(x)?leg:null;
}
function openAirlineLeg(index,trigger,tab){
  const leg=flightLegs()[index],carrier=legCarrier(leg);
  if(leg&&STATE.planIndex!==index){STATE.planIndex=index;renderTripPanel()}
  const x=carrier&&arr(DATA.airlines).find(a=>itemCode(a)===carrier);
  if(x)openDetail(normalizeContentItem(x,"airlines"),trigger,tab||"overview","departures",index);
}
function renderAirlineDirectory(host,visible,term){
  const booked=flightLegs().map((leg,i)=>({leg,i})).filter(({leg})=>legCarrier(leg)&&visible.some(a=>
    (term?[a]:airlineMembers(a)).some(member=>itemCode(member)===legCarrier(leg))));
  const section=booked.length?`<section class="ti-flight-strip"><strong>${esc(t("Your flights"))}</strong>
    ${booked.map(({leg,i})=>`<button type="button" data-flight-leg="${i}">${esc(legLabel(leg))} ${icon("arrow")}</button>`).join("")}</section>`:"";
  host.innerHTML=section+visible.map((item,i)=>{
    const members=term?[item]:airlineMembers(item);
    return `<article class="ti-airline-choice">${members.map((a,memberIndex)=>{
      const name=airlineName(a),code=itemCode(a);
      const group=a.displayGroup,logos=arr(group?.logos);
      const artwork=logos.length>1?logos[arr(group.codes).indexOf(code)]:logos[0];
      const logo=themedInventoryLogo(a,safeExternal(a.logo||a.logoUrl)||safeExternal(artwork)||itemLogoUrl(a));
      const description=uniq([name,code,item.topic?t(item.topic.label):""]).join(" · ");
      return `<div class="ti-carrier-tile">
        <button type="button" class="ti-carrier" data-directory-index="${i}" data-operator="${esc(a.id)}" data-topic="${item.topic?.tab||"overview"}" aria-label="${esc(t("Open"))} ${esc(name)}" aria-describedby="tiCarrier${i}-${memberIndex}" title="${esc(description)}">
          ${logo?`<span class="ti-operator-art" aria-hidden="true">${logo}</span>`:""}
          <span class="ti-carrier-fallback"${logo?" hidden":""}>${esc(name)}</span>
          <span class="ti-visually-hidden" id="tiCarrier${i}-${memberIndex}">${esc(description)}</span>
        </button>
        <div class="ti-airline-shortcuts">${[["baggage","Baggage","bag"],["before","Check-in","checkIn"],["aircraft","Explore cabins","panorama"]].map(([id,label,glyph])=>`<button type="button" data-operator="${esc(a.id)}" data-topic="${id}" title="${esc(t(label))}" aria-label="${esc(description+" · "+t(label))}">${icon(glyph)}</button>`).join("")}</div></div>`;
    }).join("")}</article>`;
  }).join("");
  bindDirectoryArt(host);
  host.querySelectorAll("[data-operator]").forEach(btn=>btn.onclick=()=>{
    const item=arr(DATA.airlines).find(a=>String(a.id)===btn.dataset.operator);
    if(item)openDetail(normalizeContentItem(item,"airlines"),btn,btn.dataset.topic);
  });
  host.querySelectorAll("[data-flight-leg]").forEach(btn=>btn.onclick=()=>openAirlineLeg(Number(btn.dataset.flightLeg),btn));
}

function renderDirectory(){
  if(STATE.browse!=="guides"&&STATE.dataState!=="ready")renderCollection();
  const reset=$("tiClearFilter");
  reset.hidden=!STATE.directoryQuery;
  reset.textContent=STATE.directoryQuery+" ×";
  reset.setAttribute("aria-label",t("Clear filter")+" "+STATE.directoryQuery);
  const term=searchKey(STATE.directoryQuery);const rows=term&&STATE.activeLibrary==="airlines"?airlineMatches(term):directoryRows().filter(item=>!term||term.split(" ").every(word=>item._search.includes(word))),visible=rows.slice(0,STATE.visibleCount),remaining=rows.length-visible.length;
  const host=$("tiDirectoryList");
  host.dataset.category=STATE.activeLibrary;
  host.classList.toggle("ti-operator-list",STATE.activeLibrary==="airlines");
  $("tiResultCount").textContent=rows.length?`${rows.length} ${t(rows.length===1?"guide":"guides")}`:"";
  $("tiLoadMoreWrap").hidden=!remaining;
  if(remaining)$("tiLoadMore").textContent=t("Show more")+` (${Math.min(PAGE_SIZE,remaining)})`;
  if(rows.length&&STATE.activeLibrary==="airlines")return renderAirlineDirectory(host,visible,term);
  if(!rows.length){
    const guidance=term&&STATE.activeLibrary==="airlines"?t("No Travel Info matches this search."):STATE.dataState==="loading"?"Loading guides…":STATE.dataState==="error"?"Guides could not be loaded. Use Try again above.":STATE.activeJourneyGroup?"No guides are available for this stage. Select All stages to browse every topic.":"No guides are available in this category.";
    host.innerHTML=`<p class="ti-guide-empty">${esc(t(guidance))}</p>`;
    return;
  }
  const airportDirectory=STATE.activeLibrary==="airports";
  host.innerHTML=visible.map((item,i)=>{
    if(airportDirectory)return stationCard(item,i,visible[i-1]);
    const url=directoryImageUrl(item),meta=directoryMeta(item);
    const subtitle=text(item.subtitle||item.excerpt||item.summary||item.body).replace(/\s+/g," ");
    const hint=meta||(!/^[\[{<]/.test(subtitle)?subtitle:"");
    return `<button class="ti-guide-result" type="button" data-directory-index="${i}" aria-label="${esc(t("Open"))} ${esc(itemTitle(item))}"><span class="ti-guide-result-media" aria-hidden="true">${url?`<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:icon("help")}</span><span class="ti-guide-result-title"><strong>${esc(itemTitle(item))}</strong>${hint?`<small>${esc(hint.slice(0,180))}</small>`:""}</span><span aria-hidden="true">${icon("chevron")}</span></button>`;
  }).join("");
  if(airportDirectory)bindDirectoryArt(host);
  host.querySelectorAll("[data-ta-station]").forEach(button=>button.addEventListener("click",()=>{
    openDetail(visible[Number(button.dataset.taStation)],button,"flight-info",button.dataset.taSide);
    $("tiDetailMount").querySelector(".ti-guide-tabs")?.scrollIntoView({behavior:movement(),block:"start"});
  }));
  host.querySelectorAll("[data-directory-index]").forEach(button=>button.addEventListener("click",()=>openDetail(visible[Number(button.dataset.directoryIndex)],button)));
  if(remaining)$("tiLoadMore").textContent=t("Show more")+` (${Math.min(PAGE_SIZE,remaining)})`;
}

// Route specific tasks before falling back to the published full-text index.
const stationTopics=[
  ["departures","Departures","departures departing avgångar avganger afgange lähdöt"],
  ["arrivals","Arrivals","arrival arrivals ankomst ankomster saapuvat saapumiset"],
  ["security","Security","security queues queue säkerhetskontroll säkerhet sikkerhetskontroll sikkerhedskontrol turvatarkastus"],
  ["services","Airport services","shops shopping shop dining services restaurant restaurants mat butiker butikker kaupat palvelut"],
  ["transport","Getting there","transport bus parking train transfer transfers parkering pysäköinti bussi"],
  ["connecting","Connecting flights","connections connection connecting byte vaihtolento mellomlanding mellemlanding"],
  ["overview","Terminal","terminal terminals terminaler terminaali"]
];
function oneEdit(a,b){
  if(a.length<5||Math.abs(a.length-b.length)>1)return false;
  if(a.length>b.length)[a,b]=[b,a];
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function intentResults(term){
  const make=(item,library,topic,extra={})=>({item:normalizeContentItem(item,library),kind:"topic",group:libraryLabel(library),topic,...extra});
  const words=term.replace(/[?!,]/g,"").split(" ");
  const number=/^(?:a|b)\d{3}$/i.test(term)?"":tiAirportFlightToken(term);
  if(number&&DATA.airportFlightLookup&&arr(DATA.airports).length){
    return [{kind:"utility",group:t("Flight status"),flight:number,utility:{title:number,sub:t("Find flight"),icon:"aircraft"}}];
  }
  const matches=stationTopics.find(([,label,keywords])=>words.some(w=>searchKey(keywords+" "+t(label)).split(" ").includes(w)&&w.length>2));
  if(matches){
    const [target,label,keywords]=matches;
    const rest=words.filter(w=>!searchKey(keywords+" "+t(label)+" airport").split(" ").includes(w));
    const stations=rest.length?arr(DATA.airports).filter(x=>{
      const tokens=searchKey([stationCode(x),itemTitle(x),x.city,x.metroCity,x.icao,x.icaoCode,airportCountry(x)].join(" ")).split(" ");
      return rest.every(w=>tokens.includes(w));
    }):[];
    if(stations.length)return stations.slice(0,20).map(x=>make(x,"airports",{target,label}));
  }
  if(/\d{3}/.test(term)){
    const model=v=>searchKey(v).replace(/boeing|airbus|\s/g,"").replace(/^(?:a|b)(?=\d)/,"").replace(/max/g,"");
    const hits=arr(DATA.airlines).flatMap(x=>arr(parseStructuredValue(x.fleetSummary)).flatMap(a=>{
      const name=text(a?.aircraft||a?.aircraftName||a?.name||a?.title||(typeof a==="string"?a:""));
      return name&&model(name)===model(term)?[make(x,"airlines",{tab:"aircraft",label:name},{model:name})]:[];
    }));
    if(hits.length)return hits;
  }
  const has=pattern=>words.some(w=>pattern.test(w));
  if(STATE.tripDetail){
    const key=has(/^(transfer|pickup|bus|buss|kuljetus)$/)?"transfer":
      has(/^(hotel|hotell|hotelli|accommodation)$/)?"hotel":
      has(/^(leave|timings|avresa|avreise|afrejse|lahto)$/)?"before":"";
    if(key&&((key==="hotel"&&STATE.tripDetail.stay?.status==="confirmed")||
      (key==="transfer"&&bookedTransfers().length)||(key==="before"&&flightLegs().length))){
      return [{kind:"utility",group:t("Your journey"),plan:key,utility:{title:t(key==="hotel"?"Your accommodation":key==="transfer"?"Pickup":"Check-in & airport"),sub:t("My Trips"),icon:"ticket"}}];
    }
  }
  if(has(/^(stroller|pushchair|pram|barnvagn|barnevogn|lastenrattaat)$/)){
    const relevant=STATE.searchIndex.filter(e=>["faq","articles"].includes(e.item?._library)&&/(stroller|pushchair|pram|barnvagn|barnevogn|lastenrattaat)/.test(e.search));
    const leg=flightLegs()[STATE.planIndex],carrier=leg?.operatingCarrier&&arr(DATA.airlines).find(x=>itemCode(x)===leg.operatingCarrier);
    if(carrier&&operatorPolicy(carrier,policyValue(carrier,"childrenInfants")))relevant.unshift(make(carrier,"airlines",{label:"Travel with children",tab:"before"},{children:true}));
    if(relevant.length)return relevant;
  }
  return [];
}
// Preserve exact names and codes. Try conversational wording only when literal matching fails.
function questionKeywords(term){
  const fillers=searchKey({
    EN:"hi hello what when where how can could would should do does did you i my is are the a an for at with on from to of please find show tell me about much may bring take allowed allowance alexandra",
    SV:"hej vad var hur kan du jag min mitt ar far pa for med till fran visa mig hitta mycket alexandra",
    NO:"hei hva hvor hvordan kan du jeg min mitt er pa for med til fra vis meg finn mye alexandra",
    DA:"hej hvad hvor hvordan kan du jeg min mit er pa for med til fra vis mig find meget alexandra",
    FI:"hei mista missa miten voin saada loytaa nayta minulle paljonko saan ottaa mukaan alexandra"
  }[STATE.language]).split(" ");
  return term.split(" ").filter(word=>!fillers.includes(word)).join(" ");
}
function buildSearchResults(query){
  const term=searchKey(query).replace(/[?!,.:;]+/g," ").replace(/\s+/g," ").trim();
  const direct=term?intentResults(term):[];
  if(direct.length)return direct.slice(0,24);
  const seen=new Set();
  let ranked=rankGuides(term);
  if(!ranked.length&&term.includes(" ")){
    const keywords=questionKeywords(term);
    if(keywords&&keywords!==term){
      ranked=intentResults(keywords);
      if(!ranked.length)ranked=rankGuides(keywords);
    }
  }
  const results=ranked.filter(e=>{
    const key=e.kind==="utility"?e.utility.id:travelTopicId(e.item)||"";
    const id=["baggage","check-in"].includes(key)?key:"";
    if(!id)return true;
    if(seen.has(id))return false;
    seen.add(id);return true;
  });
  if(results.length||term.length<5||term.length>48||/\d/.test(term))return results;
  // A typo may suggest a guide. It must never choose a flight or operator.
  return STATE.searchIndex.filter(e=>e.kind==="content"&&oneEdit(term,searchKey(itemTitle(e.item)))).slice(0,5);
}
function rankGuides(query){
  const term=searchKey(query);
  if(!term)return STATE.searchIndex.filter(entry=>entry.kind==="utility"||(entry.kind==="content"&&entry.item?.featured)).slice(0,12);
  const words=term.split(" ");
  const operators=airlineMatches(term);
  if(operators.some(a=>a.score===4||a.topic&&a.score>=2)){
    return operators.filter(a=>a.score===operators[0].score).map(item=>({
      item,group:"Airlines",kind:item.topic?"topic":"content",topic:item.topic,score:200
    }));
  }
  const containsWords=value=>words.every(word=>value.includes(word));
  return STATE.searchIndex.flatMap(entry=>{
    if(entry.kind==="topic"){
      const identity=searchKey([itemTitle(entry.item),itemCode(entry.item),entry.item.icaoCode,entry.item.shortName].join(" ")).split(" ");
      const topicWords=searchKey(entry.topic.words+" "+t(entry.topic.label));
      if(words.length<2||!words.some(word=>identity.includes(word))||!words.some(word=>topicWords.split(" ").includes(word)))return [];
      if(!containsWords(entry.search+" "+topicWords))return [];
      return [{...entry,score:175}];
    }
    const title=searchKey(entry.kind==="utility"?t(entry.utility.title):itemTitle(entry.item));
    const code=entry.item?[itemCode(entry.item),entry.item.icao,entry.item.icaoCode].map(searchKey):[];
    if(code.includes(term))return [{...entry,score:160}];
    if(title===term)return [{...entry,score:140}];
    if(title.includes(term))return [{...entry,score:title.startsWith(term)?115:100}];
    if(containsWords(title))return [{...entry,score:90}];
    if(containsWords(entry.search))return [{...entry,score:entry.search.includes(term)?70:55}];
    const identity=searchKey([title,...code,entry.item?.city].filter(Boolean).join(" "));
    const relevant=words.length>1&&words.some(word=>word.length>=3&&identity.includes(word))&&containsWords(`${entry.search} ${entry.categoryWords||""}`);
    return relevant?[{...entry,score:35}]:[];
  }).sort((a,b)=>b.score-a.score).slice(0,28);
}
function searchIconMarkup(entry){
  if(entry.kind==="utility")return icon(entry.utility.icon);
  const x=entry.item,url=displayImageUrl(x),isLogo=isLogoMedia(x,url);
  if(x._library==="airports")return `<span class="ti-search-icon ti-station-code">${esc(stationCode(x))||icon("pin")}</span>`;
  return url?`<span class="ti-search-icon${isLogo?" ti-search-logo":""}">${isLogo?themedInventoryLogo(x,url):`<img src="${esc(url)}" alt="" loading="lazy">`}</span>`:`<span class="ti-search-icon">${icon(x._library==="airports"?"pin":x._library==="airlines"?"aircraft":x._library==="hotels"?"hotel":"help")}</span>`
}
function searchSubtitle(entry){
  if(entry.kind==="utility")return STATE.language==="EN"||entry.flight||entry.plan?entry.utility.sub:"";
  const item=entry.item;
  if(item._library==="airports")return uniq([airportDirectoryCity(item),airportCountry(item)]).join(" · ");
  return uniq([itemCode(item),item.city,item.country,itemSummary(item)]).join(" · ").slice(0,150);
}
function renderSearchResults(){
  const within=$("tiWithin");
  within.hidden=!STATE.searchQuery.trim()||!!STATE.activeDetail||$("tiWorkspace").hidden;
  within.textContent=t("Filter")+" · "+(STATE.browse==="guides"?libraryLabel(STATE.activeLibrary):$("tiCollectionHeading").textContent);
  const list=buildSearchResults(STATE.searchQuery);STATE.searchCursor=Math.max(0,Math.min(STATE.searchCursor,list.length-1));
  const field=$(STATE.inlineSearch?"tiHeroSearch":"tiSearchInput");
  field.removeAttribute("aria-activedescendant");
  $("tiMatches").textContent=t(STATE.searchQuery.trim()?"My best matches":"Alexandra’s suggestions")+(list.length?" · "+list.length:"");
  $("tiAsk").hidden=!list.length;
  if(!list.length){
    const empty=STATE.dataState==="loading"?"Loading guides…":STATE.dataState==="error"?"Guides could not be loaded. Use Try again above.":"No Travel Info matches this search.";
    $("tiMatches").textContent=t("Travel Info");
    $("tiSearchResults").innerHTML=`<div class="ti-search-empty" role="status">${esc(t(empty))} <button type="button" class="ti-air-link">${esc(t("Ask Alexandra"))}</button></div>`;
    $("tiSearchResults").querySelector("button").onclick=()=>{closeSearch();openAction("alexandra")};
    return;
  }
  const groups=[];list.forEach((entry,index)=>{const name=entry.group||"Travel Info";let g=groups[groups.length-1];if(!g||g.name!==name){g={name,items:[]};groups.push(g)}g.items.push({entry,index})});
  $("tiSearchResults").innerHTML=groups.map(g=>`<div class="ti-search-group"><div class="ti-search-group-title">${esc(t(g.name))}</div>${g.items.map(({entry,index})=>{const title=entry.kind==="utility"?t(entry.utility.title):entry.kind==="topic"?`${itemTitle(entry.item)} · ${t(entry.topic.label)}`:itemTitle(entry.item);const sub=searchSubtitle(entry);return`<button class="ti-search-item" type="button" role="option" tabindex="-1" aria-selected="${index===STATE.searchCursor}" data-search-index="${index}" data-active="${index===STATE.searchCursor?"true":"false"}">${searchIconMarkup(entry)}<span class="ti-search-copy"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="ti-search-type">${esc(entry.kind==="utility"?t("Tool"):libraryLabel(entry.item._library))}</span></button>`}).join("")}</div>`).join("");
  $("tiSearchResults").querySelectorAll("[data-search-index]").forEach(btn=>btn.addEventListener("click",()=>activateSearchResult(list[Number(btn.dataset.searchIndex)])));
  const active=$("tiSearchResults").querySelector('[data-active="true"]');
  if(active){active.id="tiSearchFocus";field.setAttribute("aria-activedescendant",active.id);
    const box=$("tiSearchResults");
    if(!STATE.searchCursor)box.scrollTop=0;
    else active.scrollIntoView({block:"nearest"});
  }
}
function showSuggestions(){
  const field=$("tiHeroSearch");
  STATE.searchOpen=true;
  STATE.inlineSearch=true;
  STATE.searchReturnFocus=field;
  STATE.searchQuery=field.value;
  STATE.searchCursor=0;
  $("tiInlineSearch").append($("tiSuggestions"));
  $("tiInlineSearch").hidden=false;
  field.setAttribute("aria-expanded","true");
  renderSearchResults();
}
function openSearch(query=""){
  if(STATE.inlineSearch)closeSearch(false);
  STATE.searchReturnFocus=document.activeElement;STATE.searchOpen=true;STATE.searchQuery=text(query);STATE.searchCursor=0;$("tiSearchLayer").dataset.open="true";$("tiSearchLayer").setAttribute("aria-hidden","false");document.documentElement.classList.add("ti-lock");
  $("tiSearchInput").value=STATE.searchQuery;renderSearchResults();requestAnimationFrame(()=>$("tiSearchInput").focus())
}
function closeSearch(restore=true){
  STATE.searchOpen=false;
  if(STATE.inlineSearch){
    $("tiHeroSearch").setAttribute("aria-expanded","false");
    $("tiHeroSearch").removeAttribute("aria-activedescendant");
    $("tiInlineSearch").hidden=true;
    $("tiSearchLayer").querySelector(".ti-search-shell").append($("tiSuggestions"));
    STATE.inlineSearch=false;
  }else{
    $("tiSearchLayer").dataset.open="false";
    $("tiSearchLayer").setAttribute("aria-hidden","true");
    document.documentElement.classList.remove("ti-lock");
  }
  if(restore)(STATE.searchReturnFocus?.isConnected?STATE.searchReturnFocus:$("tiHeroSearch")).focus({preventScroll:true});
}
function flightPicker(number){
  const airports=arr(DATA.airports).filter(a=>/^[A-Z]{3}$/.test(tiAirportIata(a)));
  openOverlay("flight",t("Find flight"),number,`<form class="ti-form-grid" id="tiLookupPicker">
    <label class="ti-field">${esc(t("Airport"))}<select required id="tiLookupStation"><option value="">—</option>
      ${airports.map((a,i)=>`<option value="${i}">${esc(tiAirportIata(a)+" · "+itemTitle(a))}</option>`).join("")}</select></label>
    <label class="ti-field">${esc(t("Flight status"))}<select id="tiLookupSide"><option value="departures">${esc(t("Departures"))}</option><option value="arrivals">${esc(t("Arrivals"))}</option></select></label>
    <label class="ti-field">${esc(t("Date at the airport"))}<input type="date" required id="tiLookupWhen"></label>
    <button type="submit" class="ti-btn ti-btn-primary">${esc(t("Find flight"))}</button></form>`,"#tiLookupStation");
  $("tiLookupStation").onchange=()=>{
    const airport=airports[$("tiLookupStation").value];
    const zone=airport&&tiAirportLookupZone(airport);
    $("tiLookupWhen").value=zone?tiAirportDate(Date.now(),zone):"";
  };
  $("tiLookupPicker").onsubmit=event=>{
    event.preventDefault();
    const airport=airports[$("tiLookupStation").value],side=$("tiLookupSide").value,date=$("tiLookupWhen").value;
    if(!airport||!date)return;
    closeOverlay();
    openDetail(normalizeContentItem(airport,"airports"),$("tiHeroSearch"),"overview",side);
    tiRequestAirportLookup(airport,side,number,date);
    tiRenderAirportJourney();
  };
}
function openStationTask(item,target){
  const board=["departures","arrivals"].includes(target);
  openDetail(item,$("tiHeroSearch"),board?"flight-info":["services","transport"].includes(target)?target:"overview",board?target:"departures");
  if(target==="connecting"){STATE.airportJourney=target;renderAirportDetail(item)}
  if(target==="security"){
    const fold=$("tiDetailMount").querySelector('[data-ti-swedavia="security"],[data-guide-section="security"]');
    if(fold){fold.open=true;tiUpdateSwedaviaPanels($("tiAirportPanel-overview"));fold.scrollIntoView({block:"start"})}
  }else if(board||["services","transport"].includes(target))$("tiDetailMount").querySelector(".ti-guide-tabs")?.scrollIntoView({block:"start"});
}
function activateSearchResult(entry){
  if(!entry)return;
  closeSearch();
  if(entry.flight)return flightPicker(entry.flight);
  if(entry.plan){
    if(STATE.activeDetail){
      closeDetail();
      requestAnimationFrame(()=>{if(!STATE.activeDetail&&STATE.tripDetail)activateSearchResult(entry)});
      return;
    }
    if(entry.plan==="before"){
      const leg=flightLegs()[STATE.planIndex];
      if(leg?.operatingCarrier&&arr(DATA.airlines).some(a=>itemCode(a)===leg.operatingCarrier))return openAirlineLeg(STATE.planIndex,$("tiTripToggle"),"before");
      return showPlanStep("airport");
    }
    const target=$("tiTripContent").querySelector(`[data-plan-service="${entry.plan}"]`);
    if(target){target.open=true;target.querySelector("summary")?.focus();target.scrollIntoView({block:"center"})}
    return;
  }
  if(entry.kind==="utility"){openAction(entry.utility.id);return}
  if(entry.topic?.target)return openStationTask(entry.item,entry.topic.target);
  const leg=flightLegs()[STATE.planIndex];
  const match=entry.item._library==="airlines"&&leg?.operatingCarrier===itemCode(entry.item);
  openDetail({...entry.item,requestedModel:entry.model},document.activeElement,entry.topic?.tab,"departures",match?STATE.planIndex:null);
  if(entry.children){
    const detail=[...$("tiAirlinePanel-before").querySelectorAll("details")].find(d=>d.querySelector("summary")?.textContent.trim()===t("Travel with children"));
    if(detail){detail.open=true;detail.scrollIntoView({block:"center"})}
  }
}

function travelInfoScroller(){return window.__SKANDI_SHELL__?.scrollContainer?.()}
function saveHomeContext(){STATE.homeScrollY=travelInfoScroller()?.scrollTop??window.scrollY}
function scrollTravelInfo(top,behavior="auto"){
  if(window.__SKANDI_SHELL__?.setScrollPosition)window.__SKANDI_SHELL__.setScrollPosition(top);
  else window.scrollTo({top,behavior});
}
function openDetail(x,trigger=document.activeElement,tab="",boardDirection="departures",legIndex=null){
  if(!x)return;
  const previous=STATE.activeDetail;
  if(previous&&!STATE.returning&&(previous._library!==x._library||previous.id!==x.id||itemCode(previous)!==itemCode(x))){
    STATE.trail.push({item:previous,tab:previous._library==="airlines"?STATE.activeAirlineTab:STATE.activeAirportTab,
      leg:STATE.airlineLeg,fare:STATE.airlineFare,board:STATE.activeAirportBoardType,mode:STATE.airportJourney,
      y:travelInfoScroller()?.scrollTop??window.scrollY});
    if(STATE.trail.length>12)STATE.trail.shift();
  }
  releaseCameras();
  STATE.airlineLeg=legIndex;
  STATE.airlineFare=null;
  if(!STATE.activeDetail){saveHomeContext();STATE.detailReturnFocus=trigger;}
  tiClearAirportLookups();
  STATE.activeDetail=x;
  $("tiBack").querySelector("[data-ti-copy]").textContent=STATE.trail.length?itemTitle(STATE.trail.at(-1).item):t("Back to Travel Info");
  const remembered=STATE.lastGuideTabs.get(x._library+":"+text(x.id||itemCode(x)));
  STATE.activeAirlineTab=x._library==="airlines"?(tab||remembered||"overview"):"";
  STATE.activeAirportTab=x._library==="airports"?(tab||remembered||"overview"):"";
  STATE.swedaviaFilters={};
  STATE.airportFind={query:"",terminal:""};
  STATE.activeAirportBoardType=boardDirection==="arrivals"?"arrivals":"departures";
  STATE.airportJourney=STATE.activeAirportBoardType;
  STATE.airportShowEarlier=false;
  $("tiHome").style.display="none";
  $("tiDetail").dataset.active="true";
  renderDetail(x);
  if(!STATE.walkaround)$("tiBack").focus({preventScroll:true});
  if(!travelInfoScroller()||!window.matchMedia?.("(max-width: 1020px)")?.matches){
    post("MASTER_SCROLL_TOP",{reason:"travel-info-detail-open"});
  }
  scrollTravelInfo(0,movement());
  announce(`${itemTitle(x)} opened`)
}
function releaseCameras(){
  endWalkaround(false);
  for(const node of document.querySelectorAll("[data-guide-camera]"))window.SKANDIOnboardReact?.unmount(node);
}
function previousGuide(){
  const prev=STATE.trail.pop();
  const item=prev&&findUpdatedDetail(prev.item);
  if(!item)return closeDetail();
  STATE.returning=true;
  try{
    openDetail(item,$("tiBack"),prev.tab,prev.board,prev.leg);
    if(item._library==="airports"&&prev.mode==="connecting"){
      STATE.airportJourney=prev.mode;renderAirportDetail(item);
    }
    if(item._library==="airlines"&&prev.fare!=null&&$("tiAirlineFare")){
      STATE.airlineFare=prev.fare;
      const index=fareSelection(item,guideFares(item));
      $("tiAirlineFare").value=index<0?"":String(index);
      $("tiAirlineFare").dispatchEvent(new Event("change"));
    }
  }finally{STATE.returning=false;}
  requestAnimationFrame(()=>{if(STATE.activeDetail===item)scrollTravelInfo(prev.y)});
}
function closeDetail(){
  STATE.trail=[];stopTravelDay();
  const detail=$("tiDetail"),home=$("tiHome"),mount=$("tiDetailMount");
  if(!detail||!home||!mount)return;
  const restoreY=Number.isFinite(Number(STATE.homeScrollY))?Number(STATE.homeScrollY):0;
  STATE.searchOpen=false;
  STATE.overlayMode="";
  clearTimeout(STATE.offerTimer);
  STATE.airlineLeg=null;
  STATE.airlineFare=null;
  STATE.activeDetail=null;
  tiClearAirportLookups();
  clearTimeout(swedaviaExpiryTimer);
  STATE.activeAirlineTab="before";
  STATE.activeAirportTab="overview";
  STATE.activeAirportBoardType="departures";
  STATE.airportShowEarlier=false;
  $("tiSearchLayer")?.setAttribute("data-open","false");
  $("tiSearchLayer")?.setAttribute("aria-hidden","true");
  $("tiOverlay")?.setAttribute("data-open","false");
  $("tiOverlay")?.setAttribute("aria-hidden","true");
  document.documentElement.classList.remove("ti-lock");
  detail.dataset.active="false";
  home.style.display="block";
  releaseCameras();
  mount.replaceChildren();
  announce("Back to Travel Info");
  const target=STATE.detailReturnFocus?.isConnected?STATE.detailReturnFocus:$("tiDirectoryHeading");
  target?.focus({preventScroll:true});
  STATE.detailReturnFocus=null;
  requestAnimationFrame(()=>{if(!STATE.activeDetail)scrollTravelInfo(restoreY)});
}
function parseStructuredValue(value,depth=0){
  if(depth>6||value===null||value===undefined)return value;
  if(typeof value==="string"){
    const raw=text(value);if(!raw)return"";
    const looksJson=(raw.startsWith("{")&&raw.endsWith("}"))||(raw.startsWith("[")&&raw.endsWith("]"));
    if(looksJson){try{return parseStructuredValue(JSON.parse(raw),depth+1)}catch(_){return raw}}
    return raw
  }
  if(Array.isArray(value))return value.map(item=>parseStructuredValue(item,depth+1)).filter(item=>item!==""&&item!==null&&item!==undefined);
  if(typeof value==="object"){
    const out={};Object.entries(value).forEach(([key,item])=>{const parsed=parseStructuredValue(item,depth+1);if(parsed!==""&&parsed!==null&&parsed!==undefined)out[key]=parsed});return out
  }
  return value
}
function formatTextValue(value){
  const v=parseStructuredValue(value);
  if(v===null||v===undefined||v==="")return"";
  if(typeof v==="string"||typeof v==="number")return text(v);
  if(typeof v==="boolean")return v?"Yes":"No";
  if(Array.isArray(v))return v.map(item=>formatTextValue(item)).filter(Boolean).join("\n");
  if(typeof v==="object"){
    const preferred=v.description??v.summary??v.body??v.text??v.notes??v.information??v.value;
    if(preferred!==undefined){const main=formatTextValue(preferred);if(main)return main}
    return Object.entries(v).flatMap(([key,item])=>{
      const formatted=formatTextValue(item);if(!formatted)return[];return[`${human(key)}: ${formatted.replace(/\n+/g," · ")}`]
    }).join("\n")
  }
  return""
}
function normalizeBullets(values){
  return arr(values).flatMap(value=>{
    const parsed=parseStructuredValue(value);
    if(typeof parsed==="string"||typeof parsed==="number"||typeof parsed==="boolean")return[formatTextValue(parsed)];
    const preferred=parsed&&typeof parsed==="object"?(parsed.label||parsed.title||parsed.body||parsed.description||parsed.notes||parsed.text):"";
    return preferred?[formatTextValue(preferred)]:[]
  }).filter(Boolean)
}
function sectionData(title,body,bullets=[],id=""){
  const raw=parseStructuredValue(body),bodyText=formatTextValue(raw),cleanBullets=normalizeBullets(bullets),displayTitle=formatTextValue(title)||"Travel information";
  return bodyText||cleanBullets.length?{title:displayTitle,body:bodyText,raw,bullets:cleanBullets,id:id||lower(displayTitle).replace(/[^a-z0-9]+/g,"-")}:null
}
function toGuideSection(id,title,value,fallback,bullets=[]){
  const parsed=parseStructuredValue(value);
  const named=typeof parsed==="object"&&!Array.isArray(parsed)?obj(parsed):{};
  const raw=named.body??named.description??(Object.keys(named).some(k=>!["title","bullets"].includes(k))?parsed:undefined);
  const scalar=typeof parsed==="string"||typeof parsed==="boolean"||typeof parsed==="number"||Array.isArray(parsed)?parsed:undefined;
  const body=raw??(scalar===""?undefined:scalar)??fallback;
  return sectionData(title,body,named.bullets||bullets,id);
}

function factsHtml(rows){
  const facts=rows.map(([label,value])=>[t(label),formatTextValue(value)]).filter(([,value])=>value);
  if(!facts.length)return "";
  return `<dl class="ti-guide-facts">${facts.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;
}
function guideCard(title,body,section=""){
  return body?`<section class="ti-guide-card"${section?` data-guide-section="${esc(section)}"`:""}><h2>${esc(title)}</h2>${body}</section>`:"";
}
function guideDisclosure(title,body){
  return body?`<details class="ti-guide-fold"><summary>${esc(title)}</summary><div class="ti-guide-fold-body">${body}</div></details>`:"";
}
function guideSectionHtml(sec,open=false,section=""){
  if(!sec)return "";
  const body=guideBodyHtml(sec.raw)+
    (sec.bullets?.length?`<ul class="ti-guide-list">${sec.bullets.map(bullet=>`<li>${esc(bullet)}</li>`).join("")}</ul>`:"");
  return open?guideCard(sec.title,body,section):guideDisclosure(sec.title,body).replace("<details ",`<details data-guide-section="${esc(sec.id)}" `);
}
function guideBodyHtml(value){
  const parsed=parseStructuredValue(value);
  if(parsed===null||parsed===undefined||parsed==="")return "";
  if(Array.isArray(parsed)){
    if(!parsed.length)return "";
    if(parsed.every(entry=>typeof entry!=="object")){
      return `<ul class="ti-guide-list">${parsed.map(entry=>`<li>${esc(formatTextValue(entry))}</li>`).join("")}</ul>`;
    }
    const entries=parsed.map(entry=>typeof entry==="object"?guideEntryHtml(entry):`<p class="ti-guide-copy">${esc(formatTextValue(entry))}</p>`);
    return `<div class="ti-guide-entries">${entries.join("")}</div>`;
  }
  if(typeof parsed==="object")return guideEntryHtml(parsed);
  return `<p class="ti-guide-copy">${esc(formatTextValue(parsed))}</p>`;
}
function guideEntryHtml(entry){
  const value=obj(entry);
  const terminal=STATE.activeDetail?._library==="airports"&&text(value.terminal)?tiTerminal(value.terminal):"";
  const title=formatTextValue(value.name||value.title||value.label||(terminal?t("Terminal")+" "+terminal:value.terminal?"Terminal "+value.terminal:"")||value.mode||value.type);
  const body=formatTextValue(value.description||value.summary||value.notes||value.body||value.text||value.information);
  const link=safeExternal(value.url||value.website||value.contactUrl);
  const excluded=new Set(["id","uuid","code","source","sourceUrl","sourceReference","source_reference","payload","name","title","label","mode","type","description","summary","notes","body","text","information","url","website","contactUrl"]);
  if(!value.name&&!value.title&&!value.label)excluded.add("terminal");
  const rows=Object.entries(value).filter(([key])=>!excluded.has(key)&&!/(^internal|^private|^supplierCost|^ops|password|secret|token)/i.test(key))
    .map(([key,detail])=>[key==="value"&&title?"Details":key.includes(" ")?key:human(key),detail]);
  if(!title&&!body&&!link&&!rows.length)return "";
  return `<div class="ti-guide-entry"${terminal?` data-ta-terminal="${esc(terminal)}"`:""}>${title?`<strong>${esc(title)}</strong>`:""}${body&&body!==title?`<p class="ti-guide-copy">${esc(body)}</p>`:""}${factsHtml(rows)}${link?`<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(title?`Visit ${title} website`:"Visit website")} ${icon("external")}</a>`:""}</div>`;
}
function guideLinkHtml(item){
  const section=libraryDef(item._library)?.key;
  const key=section==="airlines"||section==="airports"?itemCode(item)||item.id:item.slug||item.id||itemCode(item);
  if(!section||!key)return "";
  return `<details class="ti-guide-share"><summary data-ta-short="${esc(t("Share"))}">${esc(t("Share guide"))}</summary><label>${esc(t("Guide link"))}<input type="url" readonly value="${esc(guideUrl(item))}"></label></details>`;
}
function guideUrl(item){
  const section=libraryDef(item._library)?.key;
  const key=section==="airlines"||section==="airports"?itemCode(item)||item.id:item.slug||item.id||itemCode(item);
  const query=new URLSearchParams({section,item:key});
  const tab=section==="airlines"?STATE.activeAirlineTab:section==="airports"?STATE.activeAirportTab:"";
  if(tab)query.set("tab",tab);
  return new URL("/travel-info?"+query,"https://www.skanditravels.com").href;
}
function updateGuideLink(item){const input=$("tiDetailMount")?.querySelector(".ti-guide-share input");if(input)input.value=guideUrl(item);}
function guideHeaderHtml(x,{subtitle="",image=itemHeroUrl(x),logo="",showGuide=false,airportMap="",instrument=""}={}){
  const website=safeExternal(x.website),contact=safeExternal(x.contactUrl);
  const path=[x.path,x.actionTarget,x.pageUrl].map(text).find(safeInternal);
  const links=[
    airportMap?`<a class="ti-map-link" data-ta-short="${esc(t("Map"))}" href="${esc(airportMap)}" target="_blank" rel="noopener noreferrer">${esc(t("Airport map"))} ${icon("external")}</a>`:"",
    website?`<a href="${esc(website)}" data-ta-short="${esc(t("Website"))}" target="_blank" rel="noopener noreferrer">${esc(t("Official website"))} ${icon("external")}</a>`:"",
    contact&&contact!==website?`<a href="${esc(contact)}" data-ta-short="${esc(t("Contact"))}" target="_blank" rel="noopener noreferrer">${esc(t("Contact information"))} ${icon("external")}</a>`:"",
    path?`<button type="button" data-detail-path="${esc(path)}">${showGuide?"View hotel":"Open full guide"} ${icon("arrow")}</button>`:""
  ].filter(Boolean).join("");
  return `<header class="ti-guide-header${image?" has-image":""}">
    <div class="ti-guide-header-copy">${instrument}${logo?themedInventoryLogo(x,logo,"ti-guide-logo"):""}
      <div><h1>${esc(itemTitle(x))}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:""}</div>
      ${links?`<div class="ti-guide-links">${links}</div>`:""}
      ${guideLinkHtml(x)}
    </div>
    ${image?`<img class="ti-guide-header-image" src="${esc(image)}" alt="" referrerpolicy="no-referrer">`:""}
  </header>`;
}
function guideSupportHtml(){
  return `<details class="ti-help-menu"><summary>${esc(t("Need help with your trip?"))}</summary><div class="ti-guide-detail-help">
    <button type="button" data-detail-action="assistance">${esc(t("Special assistance"))}</button>
    <button type="button" data-detail-action="alexandra">${esc(t("Ask Alexandra"))}</button>
    <button type="button" data-detail-action="support">${esc(t("Contact support"))}</button>
  </div></details>`;
}

function activateAirlineTab(id,x,scroll=true,trigger=null){
  const root=$("tiDetailMount");if(!root)return;
  if(id!=="aircraft")endWalkaround(false);
  const button=root.querySelector(`[data-airline-tab="${CSS.escape(id==="aircraft"?"onboard":id)}"]`);if(!button)return;
  STATE.activeAirlineTab=id;
  STATE.lastGuideTabs.set(x._library+":"+text(x.id||itemCode(x)),id);
  updateGuideLink(x);
  root.querySelectorAll("[data-airline-panel]").forEach(panel=>{panel.hidden=panel.dataset.airlinePanel!==id});
  if(id==="aircraft"&&x)launchWalkaround(x,trigger);
  root.querySelectorAll("[data-main-tab]").forEach(tab=>{
    const selected=tab.dataset.airlineTab===(id==="aircraft"?"onboard":id);
    tab.setAttribute("aria-selected",String(selected));tab.tabIndex=selected?0:-1;
    if(selected)tab.setAttribute("aria-controls","tiAirlinePanel-"+id);
    else tab.setAttribute("aria-controls","tiAirlinePanel-"+tab.dataset.airlineTab);
  });
  const rail=button.parentElement;
  if(rail.scrollWidth>rail.clientWidth){
    const b=button.getBoundingClientRect(),r=rail.getBoundingClientRect();
    rail.scrollLeft+=(b.left+b.right-r.left-r.right)/2;
  }
  if(scroll&&id!=="aircraft")root.querySelector(".ti-section-nav-wrap")?.scrollIntoView({behavior:movement(),block:"start"})
}
function tiAirportIata(x){return text(x?.iataCode||x?.iata||x?.code).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4)}
function tiAirportCacheKey(iata,boardType="departures"){return `${iata}|${boardType}`}
function tiFidsLocalDay(iata){const airport=arr(DATA.airports).find(row=>tiAirportIata(row)===iata);return airportFids.localDate(airportFids.iata(iata)?"Europe/Stockholm":text(airport?.timezone)||"UTC");}
function tiAirportRequestContext(x){
  const iata=tiAirportIata(x);if(!iata)return;
  const key=iata;if(STATE.airportContextPending.has(key)||STATE.airportContexts.has(key))return;
  if(STATE.airportContextRequest)STATE.airportContextPending.delete(STATE.airportContextRequest.iata);
  STATE.airportContextPending.add(key);const requestId=`airport-context-${++STATE.airportRequestSerial}-${Date.now()}`;STATE.airportContextRequest={requestId,iata};
  post("TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST",{iata,boardType:"departures",requestId});
}
function tiAirportRequestFlights(x,boardType="departures",force=false){
  const iata=tiAirportIata(x);if(!iata)return;const type=boardType==="arrivals"?"arrivals":"departures";const key=tiAirportCacheKey(iata,type);
  const cached=STATE.airportFlights.get(key);
  const includeBoth=Boolean(airportFids.iata(iata));
  if(!force&&cached&&Date.now()-cached.received<60000&&cached.localDay===tiFidsLocalDay(iata))return tiRenderAirportFlights();
  if(STATE.airportFlightPending.has(key)||(includeBoth&&STATE.airportFlightRequest?.iata===iata))return;
  if(STATE.airportFlightRequest)STATE.airportFlightPending.delete(STATE.airportFlightRequest.key);
  STATE.airportFlightPending.add(key);const requestId=`airport-flights-${++STATE.airportFlightRequestSerial}-${Date.now()}`;STATE.airportFlightRequest={requestId,iata,boardType:type,key};
  clearTimeout(STATE.boardTimeout);
  STATE.boardTimeout=setTimeout(()=>tiReceiveAirportFlights({requestId},t("Updated flight information is unavailable.")),AIRPORT_LOOKUP_TIMEOUT);
  if(force||cached&&Date.now()-cached.received>=60000)STATE.airportFlights.delete(key);
  const host=$("tiAirportFlightRows");if(host&&(!STATE.airportFlights.has(key)||cached?.error))host.innerHTML=`<div class="board-message"><span class="board-message-title">LOADING FLIGHTS</span><span class="board-message-note">Retrieving ${esc(type)} for ${esc(iata)}</span></div>`;
  post("TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST",{iata,boardType:type,includeBoth,requestId});
}
function tiReceiveAirportFlights(data,error=""){
  const request=STATE.airportFlightRequest;
  if(!request||request.requestId!==data.requestId)return;
  clearTimeout(STATE.boardTimeout);
  STATE.airportFlightRequest=null;
  STATE.airportFlightPending.delete(request.key);
  const save=(key,board)=>STATE.airportFlights.set(key,{received:Date.now(),items:arr(board.items),meta:obj(board.meta),error:text(board.error),localDay:tiFidsLocalDay(request.iata)});
  save(request.key,error?{error}:data);
  if(data.alternate){
    const direction=request.boardType==="arrivals"?"departures":"arrivals";
    save(tiAirportCacheKey(request.iata,direction),data.alternate);
  }
  const airport=STATE.activeDetail;
  if(tiAirportIata(airport)!==request.iata||STATE.activeAirportTab!=="flight-info")return;
  const direction=STATE.activeAirportBoardType;
  if(direction!==request.boardType&&!data.alternate)tiAirportRequestFlights(airport,direction);
  else tiRenderAirportFlights();
}
function tiAirportList(value){
  const parsed=parseStructuredValue(value);
  return Array.isArray(parsed)?parsed:(parsed&&typeof parsed==="object"?[parsed]:[]);
}
function tiAirportContext(x){return STATE.airportContexts.get(tiAirportIata(x))||null}
function tiAirportResolved(x){
  const fallback=obj(tiAirportContext(x)?.airport);
  const resolved={...x};
  for(const [key,value] of Object.entries(fallback)){
    if(!formatTextValue(resolved[key])&&formatTextValue(value))resolved[key]=value;
  }
  return resolved;
}
const AIRPORT_JOURNEYS={departures:"Departing",arrivals:"Arriving",connecting:"Connecting"};
const AIRPORT_LOOKUP_TIMEOUT=17_000;

function tiClearAirportLookups(){
  Object.values(STATE.airportLookup).forEach(lookup=>clearTimeout(lookup.timer));
  STATE.airportLookup={};
  STATE.airportJourney="departures";
  STATE.airportSecurityTerminal="";
}
function tiAirportFlightToken(value){
  const code=text(value).toUpperCase().replace(/[\s-]+/g,"");
  const match=code.match(/^([A-Z]{3}|[A-Z][A-Z0-9]|[0-9][A-Z])(\d{1,5})([A-Z]?)$/);
  return match?match[1]+String(Number(match[2]))+match[3]:"";
}
function tiAirportDate(value,zone){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return "";
  try{
    const format=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"});
    const parts=Object.fromEntries(format.formatToParts(date).map(part=>[part.type,part.value]));
    return [parts.year,parts.month,parts.day].join("-");
  }catch(_){return "";}
}
function tiAirportLookupZone(airport){
  return airportFids.iata(tiAirportIata(airport))?"Europe/Stockholm":text(tiAirportResolved(airport).timezone);
}
function tiAirportLocalFlightDate(side,zone){
  if(side.scheduledDateLocal)return text(side.scheduledDateLocal);
  const scheduled=text(side.scheduled);
  if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(scheduled))return scheduled.slice(0,10);
  return scheduled&&zone?tiAirportDate(scheduled,zone):"";
}
function tiAirportLookupMatches(result,lookup,airport){
  const sideKey=lookup.boardType==="arrivals"?"arrival":"departure";
  const otherKey=sideKey==="arrival"?"departure":"arrival";
  const meta=obj(result.meta);
  if((meta.airport&&meta.airport!==lookup.iata)||(meta.boardType&&meta.boardType!==lookup.boardType))return [];
  if(meta.provider==="swedavia"&&meta.date!==lookup.date)return [];
  const zone=tiAirportLookupZone(airport);
  const local=arr(result.items).filter(flight=>{
    const side=obj(flight[sideKey]);
    return text(side.iata).toUpperCase()===lookup.iata&&
      (meta.provider==="swedavia"||tiAirportLocalFlightDate(side,zone)===lookup.date)&&
      (!lookup.otherAirport||text(flight[otherKey]?.iata).toUpperCase()===lookup.otherAirport);
  });
  return tiFidsGroupFlights(local,sideKey==="arrival",zone||"UTC").filter(flight=>[
    flight.flightIata,flight.flightIcao,flight.operatingFlightIata,flight.displayFlightIata,...arr(flight.codeshareFlightIatas)
  ].some(number=>tiAirportFlightToken(number)===lookup.number));
}
function tiReceiveAirportLookup(result){
  if(text(result.requestId).startsWith("day-"))return receiveDayStatus(result);
  const lookup=STATE.airportLookup[result.boardType],airport=STATE.activeDetail;
  if(!lookup?.requestId||lookup.requestId!==result.requestId||lookup.iata!==result.iata||lookup.date!==result.date||
    airport?._library!=="airports"||tiAirportIata(airport)!==lookup.iata)return;
  clearTimeout(lookup.timer);
  lookup.requestId="";
  lookup.status=result.status;
  lookup.meta=obj(result.meta);
  lookup.items=result.status==="ready"?tiAirportLookupMatches(result,lookup,airport):[];
  tiRenderAirportLookup(lookup.boardType);
}
function tiRequestAirportLookup(airport,boardType,flightNumber,date,bookingSegment){
  const number=tiAirportFlightToken(flightNumber);
  const iata=tiAirportIata(airport);
  const previous=STATE.airportLookup[boardType];
  clearTimeout(previous?.timer);
  const lookup={iata,boardType,flightNumber,date,number,bookingSegment};
  STATE.airportLookup[boardType]=lookup;
  if(!number){
    lookup.status="invalid";
  }else if(DATA.airportFlightLookup!==true){
    lookup.status="unavailable";
  }else{
    lookup.requestId=`airport-lookup-${++STATE.airportLookupSerial}-${Date.now()}`;
    lookup.otherAirport=bookingSegment?.otherAirport||"";
    lookup.status="loading";
    const request={requestId:lookup.requestId,iata,boardType,date};
    lookup.timer=setTimeout(()=>tiReceiveAirportLookup({...request,status:"unavailable"}),AIRPORT_LOOKUP_TIMEOUT);
    post("TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST",request);
  }
  tiRenderAirportLookup(boardType);
}
function tiAirportBookedFlights(airport,boardType){
  const air=STATE.tripDetail?.air;
  if(air?.status!=="confirmed")return [];
  const iata=tiAirportIata(airport),arrivals=boardType==="arrivals";
  return arr(air.segments).flatMap((segment,index)=>{
    if((arrivals?segment.destination:segment.origin)!==iata)return [];
    const stamp=text(arrivals?segment.arrivingAt:segment.departingAt);
    const zone=tiAirportLookupZone(airport)||(arrivals?segment.destinationZone:segment.originZone);
    const date=/(?:Z|[+-]\d\d:\d\d)$/i.test(stamp)
      ?(zone?tiAirportDate(stamp,zone):""):stamp.slice(0,10);
    const number=tiAirportFlightToken(segment.flightNumber)||tiAirportFlightToken(text(segment.marketingCarrier)+text(segment.flightNumber));
    if(!number||!/^\d{4}-\d{2}-\d{2}$/.test(date))return [];
    return [{index,number,date,otherAirport:arrivals?segment.origin:segment.destination,
      terminal:arrivals?segment.destinationTerminal:segment.originTerminal,airline:segment.operatingName||segment.operatingCarrier}];
  });
}
function tiAirportJourneyButton(target,label,terminal=""){
  return `<button class="ti-btn ti-btn-light" type="button" data-ti-airport-jump="${esc(target)}" data-ti-terminal="${esc(terminal)}">${esc(label)}</button>`;
}
function tiAirportLookupForm(airport,boardType,heading=""){
  const draft=STATE.airportLookup[boardType];
  const zone=tiAirportLookupZone(airport);
  const date=draft?.date??(zone?tiAirportDate(new Date(),zone):"");
  const booked=tiAirportBookedFlights(airport,boardType);
  const select=booked.length?`<label class="ti-airport-booked-choice">${esc(t("Use a booked flight"))}<select data-ti-airport-booked>
    <option value="">${esc(t("Select a flight"))}</option>${booked.map(flight=>
      `<option value="${flight.index}"${draft?.bookingSegment?.index===flight.index?" selected":""}>${esc([flight.number,flight.date,flight.otherAirport].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>`:"";
  return `<div class="ti-airport-journey-leg">${heading?`<h3>${esc(t(heading))}</h3>`:""}
    <form class="ti-airport-lookup-form" data-ti-airport-lookup="${boardType}">
      ${select}
      <label>${esc(t("Flight number"))}<input name="flightNumber" type="text" required maxlength="14" autocapitalize="characters" autocomplete="off" value="${esc(draft?.flightNumber||"")}"></label>
      <label>${esc(t("Date at the airport"))}<input name="flightDate" type="date" required value="${esc(date)}"></label>
      ${tiAirportDayChoices(zone,date)}
      <button class="ti-btn ti-btn-primary" type="submit">${esc(t("Find flight"))}</button>
    </form>
    <div class="ti-airport-flight-result" data-ti-airport-lookup-result="${boardType}" aria-live="polite">${tiAirportLookupResultHtml(airport,boardType)}</div>
  </div>`;
}
function tiAirportJourneyHtml(airport){
  if(!/^[A-Z]{3}$/.test(tiAirportIata(airport)))return "";
  const intent=STATE.airportJourney,connecting=intent==="connecting";
  const sections=obj(airport.sections);
  const guidance=connecting?guideSectionHtml(toGuideSection("connections",t("Connecting flights"),sections.transfer,airport.transfer),true,"connections"):"";
  const forms=DATA.airportFlightLookup===true
    ?`<div class="ti-airport-journey-legs">${connecting
      ?tiAirportLookupForm(airport,"arrivals","Inbound flight")+tiAirportLookupForm(airport,"departures","Onward flight")
      :tiAirportLookupForm(airport,intent)}</div>`
    :"";
  return `<section class="ti-airport-journey" aria-labelledby="tiAirportJourneyHeading">
    <div class="ti-airport-journey-top"><h2 id="tiAirportJourneyHeading">${esc(t(forms?"Find my flight":"Your journey"))}</h2>
      ${DATA.airportFlightLookup===true&&!STATE.tripDetail?`<button type="button" class="ti-airport-trip-link" data-ti-airport-my-trips>${esc(t("Use My Trips"))}</button>`:""}</div>
    <div class="ti-airport-journey-choices" role="group" aria-labelledby="tiAirportJourneyHeading">
      ${Object.entries(AIRPORT_JOURNEYS).map(([key,label])=>`<button type="button" data-ti-airport-journey="${key}" aria-pressed="${key===intent}">${esc(t(label))}</button>`).join("")}
    </div>
    <div class="ta-shortcuts" role="group" aria-label="${esc(t("Quick access"))}"></div>
    ${forms}${guidance}
  </section>`;
}
function tiAirportBookedTransferHtml(lookup){
  if(lookup?.boardType!=="arrivals"||!lookup.bookingSegment||!/^[A-Z]{3}$/.test(lookup.iata)||!/^\d{4}-\d\d-\d\d$/.test(lookup.date))return "";
  const transfers=arr(STATE.tripDetail?.components).filter(item=>item.arrivalAirportIata===lookup.iata&&item.serviceDate===lookup.date&&
    (item.meetingPoint||item.pickupInstructions));
  return transfers.length?`<section class="ti-airport-booked-transfer"><h4>${esc(t("Your booked transfer"))}</h4>${transfers.map(item=>
    `<div><strong>${esc(item.title)}</strong>${item.meetingPoint?`<p>${esc(t("Meeting point"))} · ${esc(item.meetingPoint)}</p>`:""}
    ${item.pickupInstructions?`<p>${esc(item.pickupInstructions)}</p>`:""}</div>`).join("")}</section>`:"";
}
function tiAirportLookupResultHtml(airport,boardType){
  const lookup=STATE.airportLookup[boardType];
  if(!lookup?.status){
    // A carrier assignment is a guide, never a confirmed gate or flight result.
    const code=text(lookup?.flightNumber).toUpperCase().replace(/[\s-]+/g,"").match(/^([A-Z0-9]{2})\d{0,5}[A-Z]?$/)?.[1];
    if(!code)return "";
    const groups=arr(tiAirportResolved(airport).terminalAirlines);
    const listed=groups.filter(group=>text(group?.terminal)&&arr(group.airlines).some(row=>text(row?.code).toUpperCase()===code&&text(row?.name)));
    const names=uniq(listed.map(group=>tiTerminal(group.terminal)));
    return names.length?`<small>${esc(t("Airlines by terminal"))} · ${esc(code)} · ${esc(names.map(name=>t("Terminal")+" "+name).join(" / "))}<br>${esc(t("Terminals may change. Confirm your terminal with your operating airline before departure."))}</small>`:"";
  }
  const arrivals=boardType==="arrivals",copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
  const messages={
    loading:"Checking flight information…",
    invalid:"Enter an airline code and flight number.",
    unavailable:"Flight lookup is temporarily unavailable.",
    ready:"No matching flight in the available feed for this date."
  };
  const booking=lookup.bookingSegment;
  const savedTerminal=booking?.terminal?factsHtml([[t("Booked flight information"),t("Terminal")+" "+tiTerminal(booking.terminal)]]):"";
  const options=lookup.items?.length?lookup.items.map(flight=>{
    const side=arrivals?flight.arrival:flight.departure,other=arrivals?flight.departure:flight.arrival;
    const status=tiAirportStatus(flight,arrivals,lookup.meta)[0];
    const carrier=flight.operatingAirlineName||flight.displayAirlineName||flight.operatingAirlineIata||flight.airlineName;
    const facts=factsHtml([
      [t("Operating airline"),carrier],[t("Terminal"),side.terminal&&tiTerminal(side.terminal)],
      [t(arrivals?"Baggage belt":"Gate"),arrivals?side.baggage:side.gate],
      [t("Check-in desks"),arrivals?"":flight.checkInDesks],
      [t("Scheduled time"),side.scheduledLocal||(side.timezone?tiProviderClock("",side.scheduled):"")],
      [t("Estimated time"),side.estimatedLocal||(side.timezone&&side.estimated?tiProviderClock("",side.estimated):"")],
      [t("Actual time"),side.actualLocal||(side.timezone&&side.actual?tiProviderClock("",side.actual):"")]
    ]);
    const security=!arrivals&&SWEDAVIA_SECURITY.has(lookup.iata)&&side.terminal
      ?tiAirportJourneyButton("security",copy.security,side.terminal):"";
    const map=$("tiDetailMount")?.querySelector(".ti-guide-links .ti-map-link")?"":safeExternal(airport.airportMapUrl);
    return `<article class="ti-airport-flight-card">
      <header><strong>${esc(tiFlightDisplay(flight.displayFlightIata||flight.flightIata))} · ${esc(tiAirportDirectoryLabel(other).place)}</strong><span>${esc(status)}</span></header>
      ${facts}
      ${security||map?`<div class="ti-airport-flight-actions">${security}${map
        ?`<a class="ti-btn ti-btn-light" href="${esc(map)}" target="_blank" rel="noopener noreferrer">${esc(t("Airport map"))}</a>`:""}</div>`:""}</article>`;
  }).join(""):`<p>${esc(t(messages[lookup.status]||messages.unavailable))}</p>${savedTerminal}`;
  const meta=obj(lookup.meta);
  const provider=meta.provider==="swedavia"?"Swedavia":meta.provider==="airlabs"?"AirLabs":"";
  const stamp=meta.providerUpdatedAt||meta.searchedAt,date=new Date(stamp||"");
  const zone=tiAirportLookupZone(airport);
  const checked=Number.isFinite(date.getTime())?(tiAirportDate(date,zone)&&zone
    ?new Intl.DateTimeFormat(STATE.swedaviaLanguage,{timeZone:zone,dateStyle:"medium",timeStyle:"short"}).format(date)
    :date.toISOString().slice(0,16).replace("T"," ")+" UTC"):"";
  const source=provider?`<small>${esc(t("Source"))} · ${esc(provider)}${checked?` · ${esc(meta.providerUpdatedAt?copy.updated:t("Checked at"))} <time datetime="${esc(stamp)}">${esc(checked)}</time>`:""}</small>`:"";
  return options+tiAirportBookedTransferHtml(lookup)+source;
}
function tiRenderAirportLookup(boardType){
  const host=$("tiDetailMount").querySelector(`[data-ti-airport-lookup-result="${boardType}"]`);
  if(host)host.innerHTML=tiAirportLookupResultHtml(STATE.activeDetail,boardType);
}
function tiRenderAirportJourney(){
  const airport=STATE.activeDetail;
  const section=$("tiAirportJourneyHeading")?.closest(".ti-airport-journey");
  if(airport?._library==="airports"&&section){
    section.outerHTML=tiAirportJourneyHtml(tiAirportResolved(airport));
    tiAirportShortcuts($("tiDetailMount"));
  }
}
function tiApplyBookedAirportFlight(airport,boardType,flightIndex){
  const flight=tiAirportBookedFlights(airport,boardType).find(item=>item.index===flightIndex);
  if(!flight)return;
  const form=$("tiDetailMount").querySelector(`[data-ti-airport-lookup="${boardType}"]`);
  if(form){
    form.elements.namedItem("flightNumber").value=flight.number;
    form.elements.namedItem("flightDate").value=flight.date;
    tiMarkAirportDay(form);
  }
  tiRequestAirportLookup(airport,boardType,flight.number,flight.date,flight);
}
function tiAirportDetailClick(event){
  const airport=STATE.activeDetail,button=event.target.closest("button");
  if(airport?._library!=="airports"||!button)return;
  const {airportTab,airportBoard,tiAirportJourney,tiAirportJump,tiTerminal:terminal}=button.dataset;
  if(airportTab){
    tiActivateAirportTab(airportTab,airport);
  }else if(airportBoard){
    post("TRAVEL_INFO_AIRPORT_SCHEDULE",{iata:tiAirportIata(airport),boardType:airportBoard,upcoming:false});
  }else if(tiAirportJourney&&Object.hasOwn(AIRPORT_JOURNEYS,tiAirportJourney)){
    STATE.airportJourney=tiAirportJourney;
    if(STATE.activeAirportTab!=="flight-info")STATE.activeAirportTab="overview";
    if(tiAirportJourney!=="connecting")STATE.activeAirportBoardType=tiAirportJourney;
    STATE.airportShowEarlier=false;
    renderAirportDetail(airport);
    $("tiDetailMount").querySelector(`[data-ti-airport-journey="${tiAirportJourney}"]`)?.focus({preventScroll:true});
  }else if(tiAirportJump==="security"){
    tiSetGuideTerminal(terminal);
    tiActivateAirportTab("overview",airport,false);
    const security=$("tiDetailMount").querySelector('[data-ti-swedavia="security"]');
    if(security){
      security.open=true;
      tiRenderSwedaviaPanel(security);
      tiRequestSwedaviaPanel(security);
      security.querySelector("summary")?.focus({preventScroll:true});
      security.scrollIntoView({behavior:movement(),block:"start"});
    }
  }else if(button.hasAttribute("data-ti-airport-all-checkpoints")){
    tiSetGuideTerminal("");
    const security=button.closest('[data-ti-swedavia="security"]');
    if(security){
      tiRenderSwedaviaPanel(security);
      security.querySelector("summary")?.focus({preventScroll:true});
    }
  }else if(tiAirportJump){
    if(tiAirportJump==="flight-info"&&STATE.airportJourney==="arrivals"&&STATE.activeAirportBoardType!=="arrivals"){
      STATE.activeAirportBoardType="arrivals";
      renderAirportDetail(airport);
    }
    tiActivateAirportTab(tiAirportJump,airport);
    $("tiDetailMount").querySelector('[data-airport-tab][aria-selected="true"]')?.focus({preventScroll:true});
  }else if(button.hasAttribute("data-ti-airport-my-trips")){
    closeDetail();
    if(!STATE.tripOpen)requestTripInformation();
    $("tiTripToggle").focus({preventScroll:true});
    requestAnimationFrame(()=>$("tiTripToggle").scrollIntoView({behavior:movement(),block:"start"}));
  }
}
function tiAirportDetailKeydown(event){
  const current=event.target.closest("[data-airport-tab]");
  if(!current||!["Home","End","ArrowLeft","ArrowRight"].includes(event.key))return;
  const tabs=[...current.parentElement.querySelectorAll("[data-airport-tab]")];
  const index=tabs.indexOf(current),offset=event.key==="ArrowLeft"?-1:1;
  const target=event.key==="Home"?tabs[0]:event.key==="End"?tabs.at(-1):tabs[(index+offset+tabs.length)%tabs.length];
  event.preventDefault();
  target.focus();
  tiActivateAirportTab(target.dataset.airportTab,STATE.activeDetail,false);
}
function tiAirportLookupEdit(event){
  const field=event.target,form=field.closest("[data-ti-airport-lookup]");
  if(!form||!["flightNumber","flightDate"].includes(field.name))return;
  if(field.name==="flightNumber"&&!event.isComposing&&/[a-z]/.test(field.value)){
    const {selectionStart,selectionEnd}=field;
    field.value=field.value.toUpperCase();
    field.setSelectionRange(selectionStart,selectionEnd);
  }
  tiMarkAirportDay(form);
  const boardType=form.dataset.tiAirportLookup;
  clearTimeout(STATE.airportLookup[boardType]?.timer);
  STATE.airportLookup[boardType]={
    flightNumber:form.elements.namedItem("flightNumber").value,date:form.elements.namedItem("flightDate").value
  };
  const booked=form.querySelector("[data-ti-airport-booked]");
  if(booked)booked.value="";
  tiRenderAirportLookup(boardType);
}
const SWEDAVIA_SECURITY=new Set(["ARN","BMA","GOT"]);
const SWEDAVIA_REFRESH_MS={security:60_000,services:30*60_000,parking:10*60_000,routes:60*60_000};
const SWEDAVIA_COPY={
  en:{
    security:"Security wait times",services:"Dining, shops & services",parking:"Swedavia parking",routes:"Scheduled direct destinations",
    restaurants:"Food & drink",shops:"Shops",passengerServices:"Passenger services",hours:"Opening hours",
    beforeSecurity:"Before security",afterSecurity:"After security",standard:"Standard security",fastTrack:"Fast Track",
    overflow:"Queue exceeds the monitored area",expired:"Reading out of date",noEstimate:"Estimate unavailable",measured:"Measured at",
    loading:"Checking with Swedavia…",unavailable:"Swedavia information is temporarily unavailable.",empty:"Swedavia has no information listed here.",
    refresh:"Refresh",retry:"Try again",book:"Check availability and book",
    terminalsTab:"Terminals & security",flightsTab:"Flight Info",servicesTab:"Eat, shop & services",transportTab:"Getting there",routesTab:"Direct flights",
    facilitySearch:"Search names or locations",routeSearch:"Search cities, airports or airlines",terminal:"Terminal",allTerminals:"All terminals",
    area:"Security area",allAreas:"All areas",airline:"Airline",allAirlines:"All airlines",details:"Details",
    more:"Show more",noMatch:"No results match your filters.",count:"Showing {shown} of {total}",routePeriod:"Scheduled departures this month and the next two months.",
    officialBoard:"Source: Swedavia",backupBoard:"Swedavia is unavailable. Source: AirLabs.",updated:"Feed updated",checkInDesks:"Check-in desks"
  },
  sv:{
    security:"Väntetider i säkerhetskontrollen",services:"Mat, butiker och service",parking:"Swedavias parkeringar",routes:"Planerade direktdestinationer",
    restaurants:"Mat och dryck",shops:"Butiker",passengerServices:"Passagerarservice",hours:"Öppettider",
    beforeSecurity:"Före säkerhetskontrollen",afterSecurity:"Efter säkerhetskontrollen",standard:"Ordinarie säkerhetskontroll",fastTrack:"Fast Track",
    overflow:"Kön sträcker sig utanför mätområdet",expired:"Mätningen är inaktuell",noEstimate:"Ingen uppskattning tillgänglig",measured:"Mätt kl.",
    loading:"Hämtar information från Swedavia…",unavailable:"Information från Swedavia är tillfälligt otillgänglig.",empty:"Swedavia har ingen information här.",
    refresh:"Uppdatera",retry:"Försök igen",book:"Kontrollera tillgänglighet och boka",
    terminalsTab:"Terminaler och säkerhet",flightsTab:"Flyginformation",servicesTab:"Mat, butiker och service",transportTab:"Ta dig hit",routesTab:"Direktflyg",
    facilitySearch:"Sök namn eller plats",routeSearch:"Sök stad, flygplats eller flygbolag",terminal:"Terminal",allTerminals:"Alla terminaler",
    area:"Säkerhetsområde",allAreas:"Alla områden",airline:"Flygbolag",allAirlines:"Alla flygbolag",details:"Mer information",
    more:"Visa fler",noMatch:"Inga resultat matchar dina filter.",count:"Visar {shown} av {total}",routePeriod:"Planerade avgångar den här månaden och de kommande två månaderna.",
    officialBoard:"Källa: Swedavia",backupBoard:"Swedavia är otillgängligt. Källa: AirLabs.",updated:"Flödet uppdaterades",checkInDesks:"Incheckningsdiskar"
  },
  no:{
    security:"Ventetider i sikkerhetskontrollen",services:"Mat, butikker og tjenester",parking:"Swedavias parkeringsplasser",routes:"Planlagte direkteruter",
    restaurants:"Mat og drikke",shops:"Butikker",passengerServices:"Passasjertjenester",hours:"Åpningstider",
    beforeSecurity:"Før sikkerhetskontrollen",afterSecurity:"Etter sikkerhetskontrollen",standard:"Ordinær sikkerhetskontroll",fastTrack:"Fast Track",
    overflow:"Køen strekker seg utenfor måleområdet",expired:"Målingen er utdatert",noEstimate:"Estimat utilgjengelig",measured:"Målt kl.",
    loading:"Henter informasjon fra Swedavia…",unavailable:"Informasjon fra Swedavia er midlertidig utilgjengelig.",empty:"Swedavia har ingen informasjon her.",
    refresh:"Oppdater",retry:"Prøv igjen",book:"Sjekk tilgjengelighet og bestill",
    terminalsTab:"Terminaler og sikkerhet",flightsTab:"Flyinformasjon",servicesTab:"Mat, butikker og tjenester",transportTab:"Reise til flyplassen",routesTab:"Direktefly",
    facilitySearch:"Søk etter navn eller sted",routeSearch:"Søk etter by, flyplass eller flyselskap",terminal:"Terminal",allTerminals:"Alle terminaler",
    area:"Sikkerhetsområde",allAreas:"Alle områder",airline:"Flyselskap",allAirlines:"Alle flyselskaper",details:"Mer informasjon",
    more:"Vis flere",noMatch:"Ingen resultater samsvarer med filtrene.",count:"Viser {shown} av {total}",routePeriod:"Planlagte avganger denne måneden og de neste to månedene.",
    officialBoard:"Kilde: Swedavia",backupBoard:"Swedavia er utilgjengelig. Kilde: AirLabs.",updated:"Oppdatert",checkInDesks:"Innsjekkingsskranker"
  },
  da:{
    security:"Ventetider i sikkerhedskontrollen",services:"Mad, butikker og service",parking:"Swedavias parkeringspladser",routes:"Planlagte direkte ruter",
    restaurants:"Mad og drikke",shops:"Butikker",passengerServices:"Passagerservice",hours:"Åbningstider",
    beforeSecurity:"Før sikkerhedskontrollen",afterSecurity:"Efter sikkerhedskontrollen",standard:"Almindelig sikkerhedskontrol",fastTrack:"Fast Track",
    overflow:"Køen rækker ud over måleområdet",expired:"Målingen er forældet",noEstimate:"Intet estimat tilgængeligt",measured:"Målt kl.",
    loading:"Henter information fra Swedavia…",unavailable:"Information fra Swedavia er midlertidigt utilgængelig.",empty:"Swedavia har ingen information her.",
    refresh:"Opdater",retry:"Prøv igen",book:"Se tilgængelighed og book",
    terminalsTab:"Terminaler og sikkerhed",flightsTab:"Flyinformation",servicesTab:"Mad, butikker og service",transportTab:"Transport til lufthavnen",routesTab:"Direkte fly",
    facilitySearch:"Søg efter navn eller sted",routeSearch:"Søg efter by, lufthavn eller flyselskab",terminal:"Terminal",allTerminals:"Alle terminaler",
    area:"Sikkerhedsområde",allAreas:"Alle områder",airline:"Flyselskab",allAirlines:"Alle flyselskaber",details:"Mere information",
    more:"Vis flere",noMatch:"Ingen resultater matcher dine filtre.",count:"Viser {shown} af {total}",routePeriod:"Planlagte afgange denne måned og de næste to måneder.",
    officialBoard:"Kilde: Swedavia",backupBoard:"Swedavia er utilgængelig. Kilde: AirLabs.",updated:"Opdateret",checkInDesks:"Check-in-skranker"
  },
  fi:{
    security:"Turvatarkastuksen jonotusajat",services:"Ravintolat, kaupat ja palvelut",parking:"Swedavian pysäköintialueet",routes:"Suunnitellut suorat lentokohteet",
    restaurants:"Ruoka ja juoma",shops:"Kaupat",passengerServices:"Matkustajapalvelut",hours:"Aukioloajat",
    beforeSecurity:"Ennen turvatarkastusta",afterSecurity:"Turvatarkastuksen jälkeen",standard:"Tavallinen turvatarkastus",fastTrack:"Fast Track",
    overflow:"Jono ulottuu mittausalueen ulkopuolelle",expired:"Mittaustieto on vanhentunut",noEstimate:"Arviota ei ole saatavilla",measured:"Mitattu klo",
    loading:"Haetaan tietoja Swedavialta…",unavailable:"Swedavian tiedot eivät ole juuri nyt saatavilla.",empty:"Swedavialla ei ole tästä tietoja.",
    refresh:"Päivitä",retry:"Yritä uudelleen",book:"Tarkista saatavuus ja varaa",
    terminalsTab:"Terminaalit ja turvatarkastus",flightsTab:"Lentotiedot",servicesTab:"Ravintolat, kaupat ja palvelut",transportTab:"Kulkuyhteydet",routesTab:"Suorat lennot",
    facilitySearch:"Hae nimellä tai sijainnilla",routeSearch:"Hae kaupungin, lentoaseman tai lentoyhtiön mukaan",terminal:"Terminaali",allTerminals:"Kaikki terminaalit",
    area:"Turvatarkastusalue",allAreas:"Kaikki alueet",airline:"Lentoyhtiö",allAirlines:"Kaikki lentoyhtiöt",details:"Lisätiedot",
    more:"Näytä lisää",noMatch:"Hakuehtoja vastaavia tuloksia ei löytynyt.",count:"Näytetään {shown}/{total}",routePeriod:"Suunnitellut lähdöt tässä kuussa ja kahden seuraavan kuukauden aikana.",
    officialBoard:"Lähde: Swedavia",backupBoard:"Swedavian tiedot eivät ole saatavilla. Lähde: AirLabs.",updated:"Päivitetty",checkInDesks:"Lähtöselvitystiskit"
  }
};
let swedaviaExpiryTimer=0;
const AIRPORT_DIRECTORY_PAGE_SIZE=12;
const SWEDAVIA_CATEGORIES=[["restaurants","restaurants"],["shops","shops"],["services","passengerServices"]];
const SWEDAVIA_TAB_LABELS={overview:"terminalsTab","flight-info":"flightsTab",services:"servicesTab",transport:"transportTab",routes:"routesTab"};
const FUTURE_FLIGHTS_COPY={en:"Future flights",sv:"Kommande flygdagar",no:"Fremtidige flyreiser",da:"Kommende flyafgange",fi:"Tulevat lentopäivät"};
const AIRPORT_TAB_ICONS={overview:"passport","flight-info":"aircraft",services:"dining",transport:"transfer",routes:"tour"};
const ROUTE_LETTERS=[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const ROUTE_COPY={
  en:{country:"Country",allCountries:"All countries",alphabet:"Filter by country initial",unknown:"Country unavailable"},
  sv:{country:"Land",allCountries:"Alla länder",alphabet:"Filtrera på landets första bokstav",unknown:"Land saknas"},
  no:{country:"Land",allCountries:"Alle land",alphabet:"Filtrer på landets forbokstav",unknown:"Land mangler"},
  da:{country:"Land",allCountries:"Alle lande",alphabet:"Filtrér efter landets forbogstav",unknown:"Land mangler"},
  fi:{country:"Maa",allCountries:"Kaikki maat",alphabet:"Suodata maan alkukirjaimen mukaan",unknown:"Maa ei tiedossa"}
};
const countryNames=new Map();

function tiCountryName(value,language){
  const country=text(value);
  if(!/^[A-Z]{2}$/i.test(country))return country;
  if(!countryNames.has(language))countryNames.set(language,new Intl.DisplayNames([language],{type:"region",fallback:"none"}));
  return countryNames.get(language).of(country.toUpperCase())||"";
}

function tiSwedaviaFilters(scope){
  STATE.swedaviaFilters[scope]??={category:"restaurants",query:"",terminal:"",area:"",airline:"",country:"",initial:"",limit:AIRPORT_DIRECTORY_PAGE_SIZE};
  return STATE.swedaviaFilters[scope];
}

function tiSwedaviaKey(iata,scope,language){
  return [iata,scope,scope==="services"?language:""].join("|");
}

function tiSwedaviaMarkup(airport,scope){
  const iata=tiAirportIata(airport);
  if(!(scope==="security"?SWEDAVIA_SECURITY.has(iata):airportFids.iata(iata)))return "";
  const copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
  const title=esc(copy[scope]);
  const directory=scope==="services"||scope==="routes";
  const body=`<p class="ti-swedavia-message" data-ti-swedavia-status role="status" hidden></p>
    <div data-ti-swedavia-body></div>
    <button type="button" class="ti-swedavia-more" data-ti-swedavia-more hidden></button>
    <div class="ti-swedavia-footer"><small>Swedavia</small><button type="button" data-ti-swedavia-refresh hidden></button></div>`;
  if(!directory)return `<details class="ti-guide-fold ti-swedavia" data-ti-swedavia="${scope}">
    <summary data-ti-swedavia-heading>${title}</summary><div class="ti-guide-fold-body">${body}</div></details>`;
  const services=scope==="services";
  const filter=(key)=>{
    const id=`ti-swedavia-${scope}-${key}`;
    const control=key==="query"?`<input id="${id}" type="search" autocomplete="off" data-ti-swedavia-filter="query">`
      :`<select id="${id}" data-ti-swedavia-filter="${key}"></select>`;
    return `<div><label for="${id}" data-ti-swedavia-label="${key}"></label>${control}</div>`;
  };
  const categories=services?`<div class="ti-swedavia-categories" role="group" aria-label="${title}" data-ti-swedavia-categories>
    ${SWEDAVIA_CATEGORIES.map(([key,label])=>`<button type="button" data-ti-swedavia-category="${key}"><span aria-hidden="true">${icon({restaurants:"dining",shops:"bag",services:"help"}[key])}</span><span data-ti-category-label>${esc(copy[label])}</span></button>`).join("")}</div>`:"";
  const alphabet=services?"":`<div class="ti-route-alphabet" role="group" data-ti-route-alphabet>
    ${["",...ROUTE_LETTERS].map(letter=>`<button type="button" data-ti-route-initial="${letter}" aria-pressed="${!letter}">${letter}</button>`).join("")}</div>`;
  return `<section class="ti-guide-card ti-swedavia ti-swedavia-directory" data-ti-swedavia="${scope}">
    <h2 data-ti-swedavia-heading>${title}</h2>
    ${services?"":`<p class="ti-swedavia-period" data-ti-swedavia-period>${esc(copy.routePeriod)}</p>`}
    ${categories}
    <div class="ti-swedavia-filters">
      ${filter("query")}
      ${services?filter("terminal")+filter("area"):filter("country")+filter("airline")}
    </div>
    ${alphabet}
    ${body}</section>`;
}

function tiSwedaviaCards(items,render){
  if(!items.length)return "";
  return `<ul class="ti-swedavia-grid">${items.map(item=>`<li>${render(item)}</li>`).join("")}</ul>`;
}

function tiSwedaviaSecurityHtml(panel,items,copy){
  const now=Date.now(),language=STATE.swedaviaLanguage;
  const minutes=new Intl.NumberFormat(language,{style:"unit",unit:"minute",unitDisplay:"short"});
  const airportClock=new Intl.DateTimeFormat(language,{timeZone:"Europe/Stockholm",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const terminal=STATE.airportSecurityTerminal;
  const selected=terminal?items.filter(item=>item.terminal&&tiTerminal(item.terminal)===tiTerminal(terminal)):items;
  const filter=terminal?`<div class="ti-airport-checkpoint-filter"><strong>${esc(t("Terminal"))} ${esc(tiTerminal(terminal))}</strong>
    <button type="button" class="ti-btn ti-btn-light" data-ti-airport-all-checkpoints>${esc(copy.allTerminals)}</button></div>`:"";
  const fresh=item=>!item.overflow&&item.validUntil>now&&Number.isInteger(item.minutes)&&item.minutes>=0;
  const expires=selected.filter(fresh).map(item=>item.validUntil);
  clearTimeout(swedaviaExpiryTimer);
  if(expires.length){
    swedaviaExpiryTimer=setTimeout(()=>{
      if(panel.isConnected&&panel.open)tiRenderSwedaviaPanel(panel);
    },Math.min(...expires)-now+20);
  }
  return filter+(selected.length?tiSwedaviaCards(selected,item=>{
    const kind=item.fastTrack===true?copy.fastTrack:item.fastTrack===false?copy.standard:"";
    const terminal=[item.terminal,kind].filter(Boolean).join(" · ");
    const isFresh=fresh(item);
    let estimate=copy.noEstimate;
    if(isFresh)estimate=minutes.format(item.minutes);
    else if(item.validUntil&&item.validUntil<=now)estimate=copy.expired;
    else if(item.overflow&&item.validUntil>now)estimate=copy.overflow;
    const measured=isFresh?Date.parse(item.measuredAt):NaN;
    return `<h3>${esc(item.name)}</h3>${terminal?`<p>${esc(terminal)}</p>`:""}
      <p class="${isFresh?"ti-swedavia-estimate":"ti-swedavia-unavailable"}">${esc(estimate)}</p>
      ${Number.isFinite(measured)?`<small>${esc(copy.measured)} <time datetime="${esc(item.measuredAt)}">${esc(airportClock.format(measured))}</time></small>`:""}`;
  }):terminal?`<p class="ti-guide-copy">${esc(copy.noEstimate)}</p>`:"");
}

function tiSwedaviaFacilitiesHtml(data,items,copy,category){
  const contentLanguage=/^[a-z]{2}$/.test(data.providerLanguage)?` lang="${data.providerLanguage}"`:"";
  const providerLanguage=["nb","nn"].includes(data.providerLanguage)?"no":data.providerLanguage;
  const providerCopy=SWEDAVIA_COPY[providerLanguage]||copy;
  return tiSwedaviaCards(items,item=>{
    const zone=item.beforeSecurity===true?"beforeSecurity":item.beforeSecurity===false?"afterSecurity":"";
    const access=zone?copy[zone]:"";
    const repeated=[access,zone?providerCopy[zone]:""].map(searchKey);
    const location=uniq([item.terminal,item.place]).filter(value=>!repeated.includes(searchKey(value))).join(" · ");
    const photo=safeExternal(item.imageUrl),logo=safeExternal(item.logoUrl);
    const venueIcon={restaurants:"dining",shops:"bag",services:"help"}[category];
    return `<article class="ti-airport-venue">
      <div class="ti-venue-visual${photo?" has-photo":""}" aria-hidden="true">
        <span class="ti-venue-icon">${icon(venueIcon)}</span>
        ${photo?`<img class="ti-venue-photo" src="${esc(photo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:""}
        ${logo?`<img class="ti-venue-logo" src="${esc(logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:""}
      </div>
      <div class="ti-venue-content">
        <h3${contentLanguage}>${esc(item.name)}</h3>
        ${location?`<p class="ti-venue-location"${contentLanguage}><span aria-hidden="true">${icon("pin")}</span>${esc(location)}</p>`:""}
        ${access?`<p class="ti-venue-access">${esc(access)}</p>`:""}
        ${item.openingHours?`<p class="ti-venue-hours"><strong>${esc(copy.hours)}</strong><span${contentLanguage}>${esc(item.openingHours)}</span></p>`:""}
        ${item.description?`<details class="ti-swedavia-venue-details"><summary>${esc(copy.details)}</summary><p${contentLanguage}>${esc(item.description)}</p></details>`:""}
      </div>
    </article>`;
  });
}

function tiSwedaviaParkingHtml(data,copy){
  const booking=safeExternal(data.bookingUrl);
  return tiSwedaviaCards(arr(data.items),item=>{
    const location=uniq([item.terminal,item.category,item.transfer]).join(" · ");
    return `<h3>${esc(item.name)}</h3>${location?`<p>${esc(location)}</p>`:""}
      ${item.description?`<p>${esc(item.description)}</p>`:""}`;
  })+(booking?`<a class="ti-swedavia-book" href="${esc(booking)}" target="_blank" rel="noopener noreferrer">${esc(copy.book)} ${icon("external")}</a>`:"");
}

function tiSwedaviaRoutesHtml(items){
  const groups=new Map();
  for(const item of items){
    if(!groups.has(item.countryKey))groups.set(item.countryKey,[]);
    groups.get(item.countryKey).push(item);
  }
  return [...groups.values()].map(routes=>`<section class="ti-route-country">
    <h3><span aria-hidden="true">${icon("pin")}</span>${esc(routes[0].countryName)}</h3>
    ${tiSwedaviaCards(routes,item=>{
      const airlines=arr(item.airlines).map(esc).join(" · ");
      const title=item.city||item.name||item.iata;
      return `<div class="ti-route-destination"><h4>${esc(title)}</h4>${item.iata!==title?`<span class="ti-route-code">${esc(item.iata)}</span>`:""}</div>
        ${item.name&&title!==item.name?`<p>${esc(item.name)}</p>`:""}${airlines?`<p class="ti-route-airlines">${airlines}</p>`:""}`;
    })}
  </section>`).join("");
}

function tiRouteFilter(panel,items,filters,language,compare){
  const copy=ROUTE_COPY[language];
  const airportNames=new Map(arr(DATA.airports).map(airport=>[tiAirportIata(airport),airport]));
  const enriched=items.map(item=>{
    const airport=airportNames.get(item.iata);
    const rawCountry=item.countryCode||item.country||airport?.countryCode||airport?.country;
    const country=tiCountryName(rawCountry,language);
    return {...item,city:item.city||airport?.city,name:item.name||(airport?itemTitle(airport):""),
      countryKey:country?searchKey(tiCountryName(rawCountry,"en")):"",countryName:country||copy.unknown,
      countryInitial:searchKey(country).charAt(0).toUpperCase()};
  });
  const countries=new Map(enriched.filter(item=>item.countryKey).map(item=>[item.countryKey,item.countryName]));
  const options=[...countries].sort((a,b)=>compare(a[1],b[1]));
  const filterCountry=countries.has(filters.country)?filters.country:"";
  tiSwedaviaOptions(panel,"country",copy.country,[["",copy.allCountries],...options],filterCountry);
  const airlines=uniq(enriched.flatMap(item=>arr(item.airlines))).sort(compare);
  const filterAirline=airlines.includes(filters.airline)?filters.airline:"";
  tiSwedaviaOptions(panel,"airline",SWEDAVIA_COPY[language].airline,[["",SWEDAVIA_COPY[language].allAirlines],...airlines.map(name=>[name,name])],filterAirline);
  const alphabet=panel.querySelector("[data-ti-route-alphabet]");
  const initials=new Set(enriched.map(item=>item.countryInitial));
  alphabet.setAttribute("aria-label",copy.alphabet);
  alphabet.querySelectorAll("[data-ti-route-initial]").forEach(button=>{
    const letter=button.dataset.tiRouteInitial;
    if(!letter)button.textContent=copy.allCountries;
    button.disabled=Boolean(letter&&!initials.has(letter));
    button.setAttribute("aria-pressed",String(filters.initial===letter));
  });
  return enriched.filter(item=>(!filterCountry||item.countryKey===filterCountry)&&
    (!filters.initial||item.countryInitial===filters.initial)&&(!filterAirline||arr(item.airlines).includes(filterAirline)));
}

function tiSwedaviaOptions(panel,key,label,options,value){
  panel.querySelector(`[data-ti-swedavia-label="${key}"]`).textContent=label;
  const select=panel.querySelector(`[data-ti-swedavia-filter="${key}"]`);
  const markup=options.map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join("");
  if(select.innerHTML!==markup)select.innerHTML=markup;
  select.value=value;
  select.disabled=options.length<=1;
}

function tiSwedaviaDirectory(panel,scope,data,copy){
  const services=scope==="services",language=STATE.swedaviaLanguage,filters=tiSwedaviaFilters(scope);
  const compare=(a,b)=>text(a).localeCompare(text(b),language,{numeric:true,sensitivity:"base"});
  const search=panel.querySelector('[data-ti-swedavia-filter="query"]');
  panel.querySelector('[data-ti-swedavia-label="query"]').textContent=services?copy.facilitySearch:copy.routeSearch;
  if(search.value!==filters.query)search.value=filters.query;
  const category=services?obj(data?.groups?.[filters.category]):obj(data);
  let items=arr(category.items);
  if(services){
    const tabs=panel.querySelector("[data-ti-swedavia-categories]");
    tabs.setAttribute("aria-label",copy.services);
    for(const button of tabs.querySelectorAll("[data-ti-swedavia-category]")){
      const key=button.dataset.tiSwedaviaCategory;
      const label=SWEDAVIA_CATEGORIES.find(([value])=>value===key)[1];
      const count=data?.groups?.[key]?.items?.length;
      button.querySelector("[data-ti-category-label]").textContent=copy[label]+(Number.isInteger(count)?` (${count})`:"");
      button.setAttribute("aria-pressed",String(filters.category===key));
    }
    const terminals=uniq(items.map(item=>item.terminal)).sort(compare);
    const chosen=STATE.airportFind.terminal;
    const filterTerminal=chosen?(terminals.find(name=>tiTerminal(name)===chosen)||filters.terminal):"";
    if(filterTerminal&&!terminals.includes(filterTerminal))terminals.unshift(filterTerminal);
    tiSwedaviaOptions(panel,"terminal",copy.terminal,[["",copy.allTerminals],...terminals.map(name=>[name,name])],filterTerminal);
    tiSwedaviaOptions(panel,"area",copy.area,[["",copy.allAreas],["before",copy.beforeSecurity],["after",copy.afterSecurity]],filters.area);
    items=items.filter(item=>(!filterTerminal||tiTerminal(item.terminal)===tiTerminal(filterTerminal))&&(!filters.area||item.beforeSecurity===(filters.area==="before")));
  }else{
    panel.querySelector("[data-ti-swedavia-period]").textContent=copy.routePeriod;
    items=tiRouteFilter(panel,items,filters,language,compare);
  }
  const terms=searchKey(filters.query).split(" ").filter(Boolean);
  const filtered=items.filter(item=>{
    const match=searchKey([item.name,item.city,item.iata,item.place,item.terminal,item.countryName,item.countryCode,...arr(item.airlines)].filter(Boolean).join(" "));
    return terms.every(term=>match.includes(term));
  }).sort((a,b)=>{
    const countryOrder=services?0:Number(!a.countryKey)-Number(!b.countryKey)||compare(a.countryName,b.countryName);
    return countryOrder||compare(a.city||a.name||a.iata,b.city||b.name||b.iata)||compare(a.iata||a.terminal,b.iata||b.terminal);
  });
  const slice=filtered.slice(0,filters.limit);
  const more=panel.querySelector("[data-ti-swedavia-more]");
  more.textContent=copy.more;
  more.hidden=filtered.length<=slice.length;
  if(data?.status==="loading")return {message:copy.loading};
  if(category.status==="unavailable"||data?.status==="unavailable")return {message:copy.unavailable};
  if(!data)return {};
  if(!arr(category.items).length)return {message:copy.empty};
  if(!slice.length)return {message:copy.noMatch};
  return {
    message:copy.count.replace("{shown}",slice.length).replace("{total}",filtered.length),
    content:services?tiSwedaviaFacilitiesHtml(data,slice,copy,filters.category):tiSwedaviaRoutesHtml(slice)
  };
}

function tiRenderSwedaviaPanel(panel){
  if(!panel.isConnected)return;
  const scope=panel.dataset.tiSwedavia,iata=tiAirportIata(STATE.activeDetail);
  const copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
  const data=STATE.swedaviaSections.get(tiSwedaviaKey(iata,scope,STATE.swedaviaLanguage));
  const body=panel.querySelector("[data-ti-swedavia-body]");
  const status=panel.querySelector("[data-ti-swedavia-status]");
  const refresh=panel.querySelector("[data-ti-swedavia-refresh]");
  panel.lang=STATE.swedaviaLanguage;
  panel.querySelector("[data-ti-swedavia-heading]").textContent=copy[scope];
  let content="",message="";
  if(scope==="services"||scope==="routes"){
    ({content="",message=""}=tiSwedaviaDirectory(panel,scope,data,copy));
  }else if(data?.status==="ready"){
    switch(scope){
      case "security": content=tiSwedaviaSecurityHtml(panel,arr(data.items),copy);break;
      case "parking": content=tiSwedaviaParkingHtml(data,copy);break;
    }
    if(!content)message=copy.empty;
  }else if(data?.status==="loading")message=copy.loading;
  else if(data)message=copy.unavailable;
  body.innerHTML=content;
  status.textContent=message;
  status.hidden=!message;
  refresh.textContent=data?.status==="unavailable"?copy.retry:copy.refresh;
  refresh.hidden=!data;
  refresh.setAttribute("aria-disabled",String(data?.status==="loading"));
}

function tiFinishSwedaviaRequest(result){
  const {iata,scope,requestId,language}=result;
  const key=tiSwedaviaKey(iata,scope,language),pending=STATE.swedaviaSections.get(key);
  if(pending?.status!=="loading"||pending.requestId!==requestId)return;
  clearTimeout(pending.timer);
  const status=result.status==="ready"?"ready":"unavailable";
  STATE.swedaviaSections.set(key,{...result,status,checkedAt:Date.now()});
  if(STATE.activeDetail?._library!=="airports"||tiAirportIata(STATE.activeDetail)!==iata)return;
  if(scope==="services"&&language!==STATE.swedaviaLanguage)return;
  const panel=$("tiDetailMount").querySelector(`[data-ti-swedavia="${CSS.escape(scope)}"]`);
  if(panel)tiRenderSwedaviaPanel(panel);
  if(scope==="services"){
    tiAirportTerminals($("tiDetailMount"));
    $("tiAirportFind")?.dispatchEvent(new Event("input"));
  }
}

function tiRequestSwedaviaPanel(panel,refresh=false){
  if(!panel.isConnected||panel.matches("details:not([open])")||panel.closest("[data-airport-panel]")?.hidden)return;
  const scope=panel.dataset.tiSwedavia;
  const iata=tiAirportIata(STATE.activeDetail),language=STATE.swedaviaLanguage;
  const key=tiSwedaviaKey(iata,scope,language),cached=STATE.swedaviaSections.get(key);
  const ttl=cached?.status==="unavailable"?30_000:SWEDAVIA_REFRESH_MS[scope];
  if(cached?.status==="loading"||(!refresh&&cached&&cached.checkedAt+ttl>Date.now()))return;
  const requestId=`swedavia-${++STATE.swedaviaRequestSerial}-${Date.now()}`;
  const request={iata,scope,language,requestId};
  const timer=setTimeout(()=>tiFinishSwedaviaRequest({...request,status:"unavailable"}),17_000);
  STATE.swedaviaSections.set(key,{requestId,timer,status:"loading"});
  tiRenderSwedaviaPanel(panel);
  post("TRAVEL_INFO_SWEDAVIA_REQUEST",request);
}

function tiUpdateSwedaviaPanels(root){
  root?.querySelectorAll("[data-ti-swedavia]").forEach(panel=>{
    tiRenderSwedaviaPanel(panel);
    tiRequestSwedaviaPanel(panel);
  });
}

function tiSetSwedaviaLanguage(value){
  const language=lower(value).split("-")[0];
  if(!Object.hasOwn(SWEDAVIA_COPY,language)||language===STATE.swedaviaLanguage)return;
  STATE.swedaviaLanguage=language;
  if(STATE.activeDetail?._library==="airports"&&airportFids.iata(tiAirportIata(STATE.activeDetail))){
    const mount=$("tiDetailMount"),copy=SWEDAVIA_COPY[language];
    mount.querySelectorAll("[data-airport-tab]").forEach(button=>{button.querySelector("[data-ti-tab-label]").textContent=copy[SWEDAVIA_TAB_LABELS[button.dataset.airportTab]];button.setAttribute("aria-label",button.textContent.trim())});
    const future=mount.querySelector("[data-ti-future-flights]");
    if(future)future.textContent=FUTURE_FLIGHTS_COPY[language];
    tiUpdateSwedaviaPanels(mount);
    if(STATE.activeAirportTab==="flight-info")tiRenderAirportFlights();
    tiAirportShortcuts(mount);
  }
}

function tripTransferGuideHtml(item){
  if(!bookedTransfers().length)return STAFF_PREVIEW?skandiTransferGuideHtml(item):"";
  const leg=flightLegs()[STATE.planIndex];
  if(!leg||item._library!=="airports"||tiAirportIata(item)!==leg.destination)return "";
  const {arrival,destination}=legSchedule(leg);
  return arrival?tiAirportBookedTransferHtml({boardType:"arrivals",bookingSegment:true,iata:leg.destination,date:tiAirportDate(arrival,destination)}):"";
}
// Public discovery also runs in contexts without a signed-in trip.
function skandiTransferGuideHtml(item){
  if(item.skandiTransferDiscoveryAvailable===false)return guideCard(t("SKANDI Transfer"),'<p class="ti-guide-copy">'+esc(t("Transfer information is temporarily unavailable."))+'</p>');
  const links=arr(item.skandiTransfers).filter(row=>text(row?.id)&&text(row?.title)).map(row=>{
    const path="/travel-info?"+new URLSearchParams({section:"transfers",item:text(row.id)});
    return '<li><div><button type="button" data-detail-path="'+esc(path)+'" aria-label="'+esc(t("View transfer guide")+": "+row.title)+'"><strong>'+esc(row.title)+'</strong> '+icon("arrow")+'</button>'+(row.meetingPoint?'<p class="ti-guide-copy"><strong>'+esc(t("Meeting point"))+': </strong>'+esc(row.meetingPoint)+'</p>':"")+'</div></li>';
  }).join("");
  if(!links)return "";
  return guideCard(t("SKANDI Transfer"),'<p class="ti-guide-copy">'+esc(t("Explore pre-arranged transfers. Confirm the service, date and exact meeting instructions in your booking."))+'</p><ul class="ti-guide-related">'+links+'</ul>');
}
function airportRelatedHtml(x,a){
  const commerce=obj(tiAirportContext(x)?.commerce);
  const groups=[
    ["Explore the destination","DESTINATION",[...arr(commerce.destinations),...tiAirportList(a.destinationAds)]]
  ];
  return groups.map(([name,kind,items])=>{
    const seen=new Set();
    const links=items.flatMap(item=>{
      const title=formatTextValue(item?.title||item?.name),id=text(item?.publicId||item?.id||item?.slug||title);
      const key=searchKey(title);
      if(!title||seen.has(key))return [];
      seen.add(key);
      return [`<li><button type="button" data-ti-airport-kind="${kind}" data-ti-airport-id="${esc(id)}">${esc(title)} ${icon("arrow")}</button></li>`];
    });
    return guideDisclosure(name,links.length?`<ul class="ti-guide-related">${links.join("")}</ul>`:"");
  }).join("");
}
function airportTerminalAirlinesHtml(airport){
  const groups=arr(airport.terminalAirlines).filter(group=>text(group?.terminal)&&arr(group?.airlines).some(airline=>text(airline?.name)&&text(airline?.code)));
  if(!groups.length)return "";
  const cards=groups.map(group=>{
    const code=text(group.terminal),name=text(group.name);
    const heading=name&&name!==code?name+" · "+code:/^(?:[A-Z]|[0-9]+)$/i.test(code)?t("Terminal")+" "+code:code;
    const links=arr(group.airlines).filter(airline=>text(airline?.name)&&/^[A-Z0-9]{2}$/i.test(text(airline?.code))).map(airline=>{
      const iata=text(airline.code).toUpperCase(),logo=safeExternal(airline.logo);
      const path="/travel-info?"+new URLSearchParams({section:"airlines",item:iata});
      return `<li><button type="button" data-detail-path="${esc(path)}" aria-label="${esc(t("View airline guide")+": "+airline.name+" ("+iata+")")}"><span class="ti-terminal-airline-logo">${logo?themedInventoryLogo(airline,logo):`<span>${esc(iata)}</span>`}</span><span class="ti-terminal-airline-label"><strong>${esc(airline.name)}</strong><small>${esc(iata)}</small></span>${icon("arrow")}</button></li>`;
    }).join("");
    return links?`<div class="ti-terminal-airline-group" data-ta-terminal="${esc(code)}"><h3>${esc(heading)}</h3><ul class="ti-terminal-airline-list">${links}</ul></div>`:"";
  }).join("");
  return cards?guideCard(t("Airlines by terminal"),cards+`<p class="ti-guide-copy ti-terminal-airline-note">${esc(t("Terminals may change. Confirm your terminal with your operating airline before departure."))}</p>`,"airlines"):"";
}
// Only use the published time zone or the existing provider zone. The device
// date can be a different travel day on either side of midnight.
function tiAirportInstrument(airport){
  const zone=tiAirportLookupZone(airport),iata=tiAirportIata(airport);
  return `<svg class="ta-runway" viewBox="0 0 640 250" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="taHorizon"><stop stop-color="#98f7ee" stop-opacity=".66"/><stop offset="1" stop-color="#209bb8" stop-opacity="0"/></radialGradient>
      <linearGradient id="taGlass"><stop stop-color="#4ba5c1"/><stop offset=".75" stop-color="#b3f9ef"/><stop offset="1" stop-color="#23779d"/></linearGradient>
    </defs>
    <g fill="none" stroke="#b7fbff" stroke-opacity=".17">
      <circle cx="387" cy="167" r="78"/><circle cx="387" cy="167" r="129"/><circle cx="387" cy="167" r="179" stroke-dasharray="2 6"/>
      <path d="M387 0V167M208 167H600M504 48L387 167"/>
    </g>
    <ellipse cx="380" cy="168" rx="310" ry="105" fill="url(#taHorizon)"/>
    <path d="M0 161H202V146H250V157H300V163H410V156H468V148H495V142H520V158H560V151H640V250H0Z" fill="#0b2d40"/>
    <g fill="#071e2e"><path d="M498 158L501 92H517L521 158M485 77H533L524 96H494Z"/>
      <path d="M480 74L490 68H528L538 74V78H480Z"/><path d="M509 69V43M517 69V57M489 98H529" stroke="#071e2e" stroke-width="2"/></g>
    <circle cx="509" cy="43" r="2.4" fill="#ff947f"/>
    <path d="M489 79H529L524 89H494Z" fill="url(#taGlass)"/>
    <path d="M499 78L501 90M509 78V90M519 78L517 90" stroke="#0b394b" stroke-width="2"/>
    <path d="M122 80Q275 145 379 81" stroke="#b4fff4" stroke-opacity=".8" stroke-dasharray="3 6" fill="none"/>
    <g transform="translate(390 74) rotate(-29)" fill="#d7fff9"><path d="M-18 0L-22 -9H-19L-12 -2H-3L-11 -20H-6L6 -2H17Q26 0 17 2H6L-6 20H-11L-3 2H-12L-19 9H-22Z"/></g>
    <path d="M359 166L105 250H640L410 166Z" fill="#103d54"/>
    <g fill="none" stroke="#9cfbe5"><path d="M364 166L122 250M404 166L626 250" opacity=".45"/>
      <path d="M356 165L76 250M412 165L640 239" stroke-width="3" stroke-dasharray="2 16"/>
      <path d="M24 162H640" stroke-dasharray="2 7" opacity=".65"/></g>
    <path d="M384 167L381 250" stroke="white" stroke-width="3" stroke-dasharray="6 8" opacity=".78"/>
    <path d="M257 216H295M470 216H508M299 192H318M448 192H467" stroke="#d8fff9" stroke-width="4"/>
  </svg><div class="ta-instrument">
    ${iata?`<strong>${esc(iata)}</strong>`:""}
    ${zone&&tiAirportDate(new Date(),zone)?`<span>${esc(t("Local time"))}<time data-ta-zone="${esc(zone)}"></time></span>`:""}
  </div>`;
}
function tiAirportClock(){
  const clock=$("tiDetailMount")?.querySelector("[data-ta-zone]");
  if(!clock)return;
  const now=new Date(),minute=Math.floor(now.getTime()/60000);
  if(clock.dataset.minute===String(minute))return;
  const zone=clock.dataset.taZone;
  clock.dataset.minute=String(minute);
  clock.dateTime=now.toISOString();
  clock.textContent=now.toLocaleTimeString("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit"});
  const day=tiAirportDate(now,zone);
  if(clock.dataset.day&&clock.dataset.day!==day){
    $("tiDetailMount").querySelectorAll(".ta-days").forEach(days=>{
      days.outerHTML=tiAirportDayChoices(zone,days.closest("form").elements.flightDate.value);
    });
  }
  clock.dataset.day=day;
}
function tiAirportDayChoices(zone,selected){
  const today=zone&&tiAirportDate(new Date(),zone);
  if(!today)return "";
  const tomorrow=new Date(Date.parse(today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
  return `<div class="ta-days">${[today,tomorrow].map((date,i)=>
    `<button type="button" data-ta-day="${date}" aria-pressed="${date===selected}">${esc(t(i?"Tomorrow":"Today"))}</button>`).join("")}</div>`;
}
function tiMarkAirportDay(form){
  form.querySelectorAll("[data-ta-day]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.taDay===form.elements.flightDate.value)));
}
function tiAirportFinderHtml(){
  return `<div class="ta-finder" role="search" aria-label="${esc(t("Find at this airport"))}">
    <div class="ta-fields"><label class="ta-search">${icon("search")}
      <input type="search" id="tiAirportFind" aria-label="${esc(t("Find at this airport"))}" autocomplete="off"
        placeholder="${esc(t("Airline, terminal, service"))}" value="${esc(STATE.airportFind.query)}" maxlength="100" aria-controls="tiAirportMatches">
    </label><select id="tiAirportTerminal" aria-label="${esc(t("Terminal"))}" hidden></select></div>
    <div id="tiAirportMatches" hidden></div>
  </div>`;
}
function tiAirportVenues(){
  const key=tiSwedaviaKey(tiAirportIata(STATE.activeDetail),"services",STATE.swedaviaLanguage);
  const data=STATE.swedaviaSections.get(key);
  return data?.status==="ready"?SWEDAVIA_CATEGORIES.flatMap(([category,label])=>
    arr(data.groups?.[category]?.items).map(item=>({item,category,label:SWEDAVIA_COPY[STATE.swedaviaLanguage][label]}))):[];
}
function tiAirportTerminals(root){
  const field=root.querySelector("#tiAirportTerminal");
  if(!field)return;
  const terminals=new Set();
  for(const node of root.querySelectorAll("[data-ta-terminal]")){
    node.dataset.taTerminal=tiTerminal(node.dataset.taTerminal);
    terminals.add(node.dataset.taTerminal);
  }
  for(const {item} of tiAirportVenues())if(item.terminal)terminals.add(tiTerminal(item.terminal));
  const current=STATE.airportFind.terminal;
  if(current)terminals.add(current);
  const codes=[...terminals].filter(code=>code&&code!=="—").sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  field.innerHTML=`<option value="">${esc(t("All terminals"))}</option>`+codes.map(code=>
    `<option value="${esc(code)}">${esc(t("Terminal"))} ${esc(code)}</option>`).join("");
  field.value=current;
  field.hidden=!codes.length;
}
function tiFilterAirportGuide(root){
  const selected=STATE.airportFind.terminal;
  for(const node of root.querySelectorAll("[data-ta-terminal]")){
    node.hidden=Boolean(selected&&selected!==node.dataset.taTerminal);
  }
  for(const card of root.querySelectorAll("[data-guide-section]")){
    const scoped=card.querySelectorAll("[data-ta-terminal]");
    // Keep general guidance visible, including mixed lists.
    card.hidden=Boolean(scoped.length&&[...scoped].every(node=>node.hidden)&&
      !card.querySelector(".ti-guide-entry:not([data-ta-terminal]),.ti-guide-entries > p,.ti-guide-list"));
  }
  for(const panel of root.querySelectorAll("[data-airport-panel]")){
    panel.querySelector(".ta-no-terminal")?.remove();
    if(selected&&![...panel.children].some(child=>!child.hidden)){
      panel.insertAdjacentHTML("beforeend",`<p class="ta-no-terminal" role="status">${esc(t("No information for this terminal."))}
        <button type="button" class="ti-air-link" data-ta-reset>${esc(t("All terminals"))}</button></p>`);
    }
  }
  tiAirportShortcuts(root);
}
function tiSetGuideTerminal(raw){
  const root=$("tiDetailMount"),filters=tiSwedaviaFilters("services");
  STATE.airportFind.terminal=raw?tiTerminal(raw):"";
  STATE.airportSecurityTerminal=STATE.airportFind.terminal;
  filters.terminal=raw;
  filters.limit=AIRPORT_DIRECTORY_PAGE_SIZE;
  tiAirportTerminals(root);
  tiFilterAirportGuide(root);
  root.querySelectorAll('[data-ti-swedavia="services"],[data-ti-swedavia="security"]').forEach(tiRenderSwedaviaPanel);
  $("tiAirportFind")?.dispatchEvent(new Event("input"));
}
function tiAirportShortcuts(root){
  const host=root.querySelector(".ta-shortcuts");
  if(!host)return;
  const order={
    departures:["checkin","security","airlines","transport","lounges","parking","wifi","accessibility"],
    arrivals:["arrival","transport","lost","parking","accessibility","wifi","hotels","lounges"],
    connecting:["security","airlines","lounges","food","wifi","hotels","accessibility","checkin"]
  };
  const links=[];
  for(const key of order[STATE.airportJourney]){
    const target=tiAirportTarget(root,key);
    if(!target)continue;
    const label=target.querySelector("h2,summary,[data-ti-tab-label]")?.textContent;
    if(label)links.push(`<button type="button" data-ta-go="${key}">${esc(label)} ${icon("arrow")}</button>`);
    if(links.length===4)break;
  }
  host.innerHTML=links.join("");
  host.hidden=!links.length;
}
function tiAirportTarget(root,key){
  return root.querySelector(`[data-ti-swedavia="${key}"]`)||
    root.querySelector(`[data-guide-section="${key}"]:not([hidden])`)||
    root.querySelector(`[data-airport-tab="${key}"]`);
}
function tiRevealAirportTarget(target){
  const tab=target.dataset.airportTab||target.closest("[data-airport-panel]")?.dataset.airportPanel;
  if(tab)tiActivateAirportTab(tab,STATE.activeDetail,false);
  if(target.matches("details"))target.open=true;
  const focus=target.matches("details,li")?target.querySelector("summary,button"):target;
  if(!focus.matches("summary,button"))focus.tabIndex=-1;
  focus.focus({preventScroll:true});
  target.scrollIntoView({behavior:movement(),block:"start"});
}

// Index only public editorial topics, airline assignments and loaded facilities.
// Trip components, booking lookups and flight-board rows stay out of this index.
const AIRPORT_SEARCH_TERMS={
  restaurants:"restaurants dining mat restaurang restaurant ravintola ruoka",
  shops:"shopping stores butiker butikker kaupat",
  services:"services facilities service tjenester palvelut",
  wifi:"wifi internet wireless nätverk nett net verkko",
  lost:"lost property missing items hittegods löytötavarat",
  accessibility:"assistance mobility hjälp assistanse hjælp apu",
  transport:"transport transit directions transfer resa reise rejse matka"
};
function tiAirportResults(root,query){
  const key=searchKey(query),words=key.split(" "),results=[];
  if(!key)return results;
  const add=(target,label,group="",body="",venue=null)=>{
    if(!label||!target)return;
    const title=searchKey(label),haystack=searchKey([label,group,body].join(" "));
    const compact=haystack.replaceAll(" ","");
    if(!words.every(word=>haystack.includes(word)||compact.includes(word)))return;
    results.push({target,label,group,venue,score:title===key||searchKey(body)===key?0:title.startsWith(key)?1:title.includes(key)?2:3});
  };
  for(const tab of root.querySelectorAll("[data-airport-tab]"))add(tab,tab.textContent);
  for(const node of root.querySelectorAll("[data-guide-section],[data-ti-swedavia],.ti-place-tour")){
    if(node.hidden)continue;
    const name=node.querySelector("h2,summary")?.textContent;
    const panel=node.closest("[data-airport-panel]")?.dataset.airportPanel;
    const group=panel?$("tiAirportTab-"+panel).textContent:"";
    const entries=node.querySelectorAll(".ti-guide-entry");
    const body=node.dataset.guideSection&&node.dataset.guideSection!=="airlines"&&!entries.length?node.textContent:"";
    const topic=node.dataset.guideSection;
    add(node,name,group,body+" "+(AIRPORT_SEARCH_TERMS[topic==="food"?"restaurants":topic]||""));
    for(const entry of entries){
      if(entry.hidden)continue;
      const code=entry.dataset.taTerminal;
      const label=entry.querySelector("strong")?.textContent||name;
      add(entry,label,code?`${t("Terminal")} ${code} · ${name}`:name,entry.textContent+(code?" T"+code:""));
    }
  }
  for(const row of root.querySelectorAll(".ti-terminal-airline-group:not([hidden]) li")){
    const code=row.closest("[data-ta-terminal]").dataset.taTerminal;
    const airline=row.querySelector("strong").textContent,iata=row.querySelector("small").textContent;
    add(row,airline+" · "+iata,t("Terminal")+" "+code,iata);
  }
  const services=root.querySelector('[data-ti-swedavia="services"]');
  if(services){
    const copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
    for(const [category,label] of SWEDAVIA_CATEGORIES)add(services,copy[label],copy.services,AIRPORT_SEARCH_TERMS[category],{category});
  }
  for(const venue of tiAirportVenues()){
    const {name,terminal,place}=venue.item;
    if(STATE.airportFind.terminal&&(!terminal||tiTerminal(terminal)!==STATE.airportFind.terminal))continue;
    add(services,name,[terminal&&t("Terminal")+" "+tiTerminal(terminal),venue.label].filter(Boolean).join(" · "),place,venue);
  }
  return results.sort((a,b)=>a.score-b.score);
}
function tiBindAirportFinder(root,focused){
  const input=$("tiAirportFind"),matches=$("tiAirportMatches"),scope=$("tiAirportTerminal");
  let results=[];
  function refresh(){
    STATE.airportFind.query=input.value;
    matches.hidden=!input.value.trim();
    results=matches.hidden?[]:tiAirportResults(root,input.value);
    matches.innerHTML=matches.hidden?"":results.length?results.map(({label,group},index)=>
      `<button type="button" data-ta-match="${index}"><strong>${esc(label)}</strong><small>${esc(group)}</small>${icon("arrow")}</button>`).join("")
      :`<p role="status">${esc(t("No matches. Try another word or terminal."))}</p>`;
  }
  function choose(index){
    const result=results[index];
    if(!result)return;
    const {target,venue}=result;
    if(venue){
      Object.assign(tiSwedaviaFilters("services"),{category:venue.category,area:"",query:venue.item?.name||"",limit:AIRPORT_DIRECTORY_PAGE_SIZE});
    }
    input.value="";
    refresh();
    tiRevealAirportTarget(target);
  }
  scope.addEventListener("change",()=>tiSetGuideTerminal(scope.value));
  input.addEventListener("input",refresh);
  root.addEventListener("keydown",event=>{
    const current=event.target.closest("[data-ta-match]");
    if(event.target!==input&&!current)return;
    if(event.key==="Escape"){
      event.preventDefault();input.value="";refresh();input.focus();return;
    }
    if(event.key==="Enter"&&!current){event.preventDefault();choose(0);return}
    if(!["ArrowDown","ArrowUp"].includes(event.key)||!results.length)return;
    event.preventDefault();
    const index=current?Number(current.dataset.taMatch):-1;
    const next=event.key==="ArrowDown"?index+1:index-1;
    (matches.children[next]||input).focus();
  });
  root.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button)return;
    if(button.hasAttribute("data-ta-reset")){
      tiSetGuideTerminal("");
      scope.focus();
    }
    if(button.dataset.taMatch!==undefined)choose(Number(button.dataset.taMatch));
    if(button.dataset.taGo){
      const target=tiAirportTarget(root,button.dataset.taGo);
      if(target)tiRevealAirportTarget(target);
    }
    if(button.dataset.taDay){
      const date=button.closest("form").elements.flightDate;
      if(date.value!==button.dataset.taDay){
        date.value=button.dataset.taDay;
        date.dispatchEvent(new Event("input",{bubbles:true}));
      }
    }
  });
  root.querySelectorAll("[data-ta-short]").forEach(control=>control.setAttribute("aria-label",control.textContent.trim()));
  tiAirportClock();
  tiAirportTerminals(root);
  tiFilterAirportGuide(root);
  refresh();
  if(focused?.id===input.id||focused?.id===scope.id){
    const field=$(focused.id);
    field.focus({preventScroll:true});
    if(field===input)input.setSelectionRange(focused.selectionStart,focused.selectionEnd);
  }
}

function airportGuideTabs(x,a){
  const s=obj(a.sections);
  const swedavia=Boolean(airportFids.iata(tiAirportIata(x)));
  const copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
  const section=(id,title,value,fallback)=>guideSectionHtml(toGuideSection(id,t(title),value,fallback),true,id);
  const arrival=section("arrival","Arrivals",s.arrival,a.arrival);
  const arriving=STATE.airportJourney==="arrivals";
  const overview=[
    arriving?arrival:"",
    section("terminals","Terminals",a.terminals),
    section("checkin","Check-in",s.checkin,a.checkIn),
    tiSwedaviaMarkup(x,"security"),
    section("security","Security",s.security,a.security),
    section("departure","Departures",s.departure,a.departure),
    STATE.airportJourney==="connecting"?"":section("connections","Connecting flights",s.transfer,a.transfer),
    arriving?"":arrival,
    airportTerminalAirlinesHtml(a)
  ].join("");
  const distance=num(a.distanceToCityCenterKm)>0?factsHtml([["Distance from city center",`${a.distanceToCityCenterKm} km`]]):"";
  const transportation=[
    tripTransferGuideHtml(a),
    guideCard(t("Airport transport"),distance+guideBodyHtml(a.transport),"transport"),
    section("getting-there","Getting to and from the airport",s.transport,a.transportInfo),
    section("parking","Parking",s.parking,a.parkingInfo),
    tiSwedaviaMarkup(x,"parking"),
    airportRelatedHtml(x,a)
  ].join("");
  const services=[
    tiSwedaviaMarkup(x,"services"),
    section("lounges","Lounges",a.lounges),
    section("food",swedavia?"SKANDI dining guide":"Food & drink",a.foodDrinks),
    section("hotels","Airport hotels",a.airportHotels,a.airportHotel),
    section("shops",swedavia?"SKANDI shopping guide":"Shopping",a.shops),
    section("amenities",swedavia?"SKANDI passenger services":"Amenities & passenger services",a.amenities),
    section("accessibility","Accessibility",s.accessibility,a.accessibility),
    section("wifi","Wi-Fi",s.wifi,a.wifi),
    section("lost","Lost & found",a.lostFound),
    swedavia?"":section("destinations","Destinations served",a.destinationsServing)
  ].join("");
  const fallback=guideBodyHtml(a.information||a.body||a.summary);
  const tabs={
    overview:{label:"Terminals & check-in",content:(overview?overview+guideDisclosure(t("About this airport"),fallback):guideCard("Airport overview",fallback))||'<p class="ti-guide-empty">Terminal and check-in details are currently unavailable.</p>'},
    transport:{label:"Getting there",content:transportation},
    services:{label:"Airport services",content:services},
    "flight-info":{label:"Flight Info",content:tiAirportFlightPanelHtml(x)},
    routes:{content:tiSwedaviaMarkup(x,"routes")}
  };
  const order=swedavia?["overview","flight-info","services","transport","routes"]:["overview","transport","services","flight-info"];
  return order.filter(id=>tabs[id].content).map(id=>({id,...tabs[id],label:swedavia?copy[SWEDAVIA_TAB_LABELS[id]]:t(tabs[id].label)}));
}

const TI_AIRLINE_LOGOS=Object.freeze({AS:"https://static.wixstatic.com/shapes/394052_6535b791dd404055903a12f5350d61c3.svg",AA:"https://static.wixstatic.com/shapes/394052_47809f4547c04f6eb7e098c5602ff57c.svg",PG:"https://static.wixstatic.com/shapes/394052_3627db92f99544d8bc42c98e684ce5d4.svg",BA:"https://static.wixstatic.com/shapes/394052_85c56f21c63c42d2b5fba0273ee3b0a6.svg",DL:"https://static.wixstatic.com/shapes/394052_4f692ba92b43482292d87d1c6b7df036.svg",AY:"https://static.wixstatic.com/shapes/394052_97cf9b3a9a884781b3186ededecd7b45.svg",F9:"https://static.wixstatic.com/shapes/394052_cca48f82a42043d79743561a784e92c8.svg",IB:"https://static.wixstatic.com/shapes/394052_3726a2f12dcd44ab8dea7085713902b9.svg",FI:"https://static.wixstatic.com/shapes/394052_e09b3c2f6dfd4ca3a87497e34f538c53.svg",B6:"https://static.wixstatic.com/shapes/394052_d0e052d862be40cba0231eae50b4b5dd.svg",KL:"https://static.wixstatic.com/shapes/394052_0c2eaf7331a147648b444fdb12329073.svg",LH:"https://static.wixstatic.com/shapes/394052_76a1dce4673a429d86b4d816faf88b6d.svg",DY:"https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",D8:"https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",SK:"https://static.wixstatic.com/shapes/394052_bfbc7fc4f8b74360bf5398ac8d12a280.svg",LX:"https://static.wixstatic.com/shapes/394052_69b2702a5c434d03a9aa0182c430979e.svg",TG:"https://static.wixstatic.com/shapes/394052_c370132e76c64a29befdfd67496234fe.svg",UA:"https://static.wixstatic.com/shapes/394052_6002f849a3574cd4827d4ba1c3d339ef.svg"});
function tiSideEpoch(side,key="scheduled"){
  const raw=text(side?.[key]);
  if(!raw)return NaN;
  const value=new Date(raw).getTime();
  return Number.isFinite(value)?value:NaN
}
function tiProviderClock(value,fallbackRaw=""){
  const raw=text(value);
  if(raw)return raw;
  const source=text(fallbackRaw);
  if(!source)return"—:—";
  const d=new Date(source);
  return Number.isNaN(d.getTime())?source.slice(0,5):new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"UTC"}).format(d)
}
function tiScheduledFlightTime(side){
  return tiProviderClock(side?.scheduledLocal,side?.scheduled)
}
function tiActualFlightTime(side){
  return tiProviderClock(side?.actualLocal,side?.actual)
}
function tiAirportLocalClock(x){
  const zone=tiAirportLookupZone(x);
  if(!zone)return {time:"—",date:""};
  try{
    return {
      time:new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:zone}).format(new Date()),
      date:new Intl.DateTimeFormat(globalThis.skandiMarket?.locale||"en-GB",{weekday:"short",day:"2-digit",month:"short",timeZone:zone}).format(new Date()).toUpperCase()
    }
  }catch(_){return {time:"—",date:""}}
}
function tiUpdateAirportClock(x){
  const clock=tiAirportLocalClock(x),time=$("tiAirportLocalTime"),date=$("tiAirportLocalDate");
  if(time)time.textContent=clock.time;
  if(date)date.textContent=clock.date
}
function tiAirportDirectoryLabel(side){
  return {place:airportFids.placeLabel(side,arr(DATA.airports)),code:""};
}
function tiFlightDisplay(value){
  const raw=text(value).toUpperCase().replace(/\s+/g,"");
  const m=
    raw.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/)||
    raw.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
  return m?`${m[1]} ${m[2]}`:(raw||"—")
}
function tiFlightToken(value){
  return text(value).toUpperCase().replace(/[^A-Z0-9]/g,"")
}
function tiFidsGroupFlights(items,arrivals=false,zone="UTC"){
  return airportFids.groupFlights(items,arrivals,zone).map(item=>{
    const operating=Boolean(item.operatingFlightIata||item.operatingAirlineIata);
    const separate=operating&&item.operatingAirlineIata&&item.operatingAirlineIata!==item.airlineIata;
    return {...item,
      displayFlightIata:item.operatingFlightIata||item.flightIata||item.flightIcao,
      displayAirlineIata:item.operatingAirlineIata||item.airlineIata,
      displayAirlineName:separate?item.operatingAirlineName:item.airlineName,
      displayAirlineLogoUrl:separate?item.operatingAirlineLogoUrl:item.airlineLogoUrl,
      displayAirlineLogoLightUrl:separate?item.operatingAirlineLogoLightUrl:item.airlineLogoLightUrl,
      displayAirlineLogoDarkUrl:separate?item.operatingAirlineLogoDarkUrl:item.airlineLogoDarkUrl,
      displayAirlineFidsLogoUrl:separate?item.operatingAirlineFidsLogoUrl:item.airlineFidsLogoUrl,
      displayAirlineBrandfetchLogoUrl:separate?item.operatingAirlineBrandfetchLogoUrl:item.airlineBrandfetchLogoUrl,
      displayAirlineColor:separate?item.operatingAirlineColor:item.airlineColor
    };
  });
}
function tiBelt(value){
  const raw=text(value).toUpperCase().replace(/^BELT\s*/i,"").trim();
  return raw?`BELT ${raw}`:"—"
}
function tiAirportCompleted(item,arrivals){
  const raw=lower(item?.status),side=arrivals?obj(item?.arrival):obj(item?.departure);
  if(raw.includes("cancel")||raw.includes("divert"))return false;
  if(arrivals){
    return Boolean(side.actual||side.actualLocal||raw.includes("land")||raw.includes("arriv"))
  }
  return Boolean(side.actual||side.actualLocal||raw.includes("depart")||raw==="en-route"||raw==="active")
}
function tiAirportStatus(item,arrivals,meta){
  const raw=lower(item?.status),side=arrivals?obj(item?.arrival):obj(item?.departure);
  const zone=meta?.timezone||(STATE.activeDetail&&tiAirportLookupZone(STATE.activeDetail))||"UTC";
  if(meta?.provider==="swedavia"){
    const {message,tone}=airportFids.officialStatus(item,arrivals,STATE.swedaviaLanguage);
    return [message,tone];
  }
  if(raw.includes("cancel"))return["CANCELLED","flap-bad"];
  if(raw.includes("divert"))return["DIVERTED","flap-bad"];
  if(arrivals&&tiAirportCompleted(item,true)){
    const at=airportFids.boardClock(side,"actual",zone);
    return[at==="—:—"?"LANDED":`LANDED ${at}`,"flap-ok"]
  }
  if(!arrivals&&tiAirportCompleted(item,false)){
    const at=airportFids.boardClock(side,"actual",zone);
    return[at==="—:—"?"DEPARTED":`DEPARTED ${at}`,"flap-ok"]
  }
  if(/^(boarding|final[ _-]call|gate[ _-]closed)$/.test(raw))return[human(raw).toUpperCase(),"flap-warn"];
  const delay=Number(side?.delay||0);
  const estimated=airportFids.boardClock(side,"estimated",zone);
  const delayMs=airportFids.sideEpoch(side,"estimated",zone)-airportFids.sideEpoch(side,"scheduled",zone);
  if(delay>0||delayMs>0){
    return[
      estimated!=="—:—"?`DELAYED ${estimated}`:`DELAYED ${Math.max(1,Math.round(delay||delayMs/60000))} MIN`,
      "flap-warn"
    ]
  }
  return[raw&&raw!=="unknown"?human(raw).toUpperCase():t("Status unavailable"),""]
}
function tiTerminal(v){
  const raw=text(v).toUpperCase().replace(/^TERMINAL\s*/i,"").replace(/^T(?=\d)/,"").trim();
  return raw||"—"
}
const TI_FIDS_COLUMNS=["airline","flight","codeshare","time","place","terminal","facility","remarks"];
function tiFidsLabels(arrivals,screen){
  return screen?airportFids.labels(STATE.swedaviaLanguage,arrivals):{
    airline:"Logo",flight:"Flight No",codeshare:"Codeshare",time:"Time",place:arrivals?"From":"To",terminal:"Terminal",facility:arrivals?"Belt":"Gate",remarks:"Remarks"
  };
}
function tiFidsRowHtml(item,index,arrivals,entry,screen,extraClass=""){
  const side=arrivals?obj(item.arrival):obj(item.departure);
  const place=arrivals?obj(item.departure):obj(item.arrival);
  const airline=text(item.displayAirlineIata||item.operatingAirlineIata||item.airlineIata).toUpperCase();
  const logo=safeExternal(item.displayAirlineLogoUrl);
  const carrier=text(obj(entry.meta?.boardingRules)[airline]?.name||item.displayAirlineName||item.airlineName||airline||"Airline");
  const flight=tiFlightDisplay(item.displayFlightIata||item.operatingFlightIata||item.flightIata||item.flightIcao);
  const codeshares=arr(item.codeshareFlightIatas).map(tiFlightToken).filter(Boolean);
  const codeshareFirst=codeshares[0]?tiFlightDisplay(codeshares[0]):"—";
  const codeshareData=codeshares.join("|");
  const dest=tiAirportDirectoryLabel(place);
  const status=tiAirportStatus(item,arrivals,entry.meta);
  const facility=arrivals?(screen?text(side.baggage).replace(/^BELT\s*/i,"")||"—":tiBelt(side.baggage)):(text(side.gate).toUpperCase()||"—");
  const cells={
    airline:airportFids.carrier({code:airline,name:carrier,fidsLogo:safeExternal(item.displayAirlineFidsLogoUrl),apiLogo:safeExternal(item.displayAirlineBrandfetchLogoUrl),logo,logoLight:safeExternal(item.displayAirlineLogoLightUrl),logoDark:safeExternal(item.displayAirlineLogoDarkUrl),fallbackLogo:TI_AIRLINE_LOGOS[airline],color:item.displayAirlineColor}),
    flight:`<div class="fids-flight"><strong>${esc(flight)}</strong></div>`,
    codeshare:`<span class="fids-codeshare" data-ti-codeshare data-codeshares="${esc(codeshareData)}" data-codeshare-index="0" aria-label="${esc(codeshares.length?`Codeshares ${codeshares.map(tiFlightDisplay).join(", ")}`:"No codeshare")}"><span data-ti-codeshare-value>${esc(codeshareFirst)}</span>${codeshares.length>1&&!screen?`<span class="fids-codeshare-rotate" aria-hidden="true">↻</span>`:""}</span>`,
    time:`<div class="fids-time"><strong class="fids-time-main">${esc(airportFids.boardClock(side,"scheduled",entry.meta?.timezone||(airportFids.iata(tiAirportIata(STATE.activeDetail))?"Europe/Stockholm":text(tiAirportResolved(STATE.activeDetail)?.timezone)||"UTC")))}</strong></div>`,
    place:`<div class="fids-destination"><strong>${esc(dest.place)}</strong></div>`,
    terminal:`<span class="fids-terminal">${esc(tiTerminal(side.terminal))}</span>`,
    facility:`<span class="fids-gate ${arrivals?"is-belt":""}">${esc(facility)}</span>`,
    remarks:`<span class="fids-status ${status[1]}">${esc(status[0])}</span>${!arrivals&&item.checkInDesks?`<small class="ti-fids-check-in">${esc(SWEDAVIA_COPY[STATE.swedaviaLanguage].checkInDesks)} ${esc(item.checkInDesks)}</small>`:""}`
  };
  const labels=tiFidsLabels(arrivals,screen);
  const columns=screen?airportFids.columns:TI_FIDS_COLUMNS;
  const content=columns.map(key=>`<div class="fids-cell cell-${key==="facility"?"gate":key}" data-fids-column="${key}" data-label="${esc(labels[key])}" role="cell">${cells[key]}</div>`).join("");
  return `<div class="fids-row fids-layout ${esc(extraClass)}" role="row" style="--row:${index}">${content}</div>`;
}
function tiAdvanceCodeshareTicker(){
  if(REDUCED||document.hidden)return;
  document.querySelectorAll("#tiAirportFlightRows [data-ti-codeshare]").forEach(node=>{
    const list=text(node.dataset.codeshares).split("|").map(tiFlightToken).filter(Boolean);
    const value=node.querySelector("[data-ti-codeshare-value]");
    if(!value||list.length<2)return;
    const current=Number(node.dataset.codeshareIndex||0);
    const next=(current+1)%list.length;
    node.dataset.codeshareIndex=String(next);
    node.classList.add("is-changing");
    window.setTimeout(()=>{
      value.textContent=tiFlightDisplay(list[next]);
      node.classList.remove("is-changing")
    },160)
  })
}
function tiRenderAirportFlights(){
  const x=STATE.activeDetail;if(!x||x._library!=="airports")return;
  const iata=tiAirportIata(x),type=STATE.activeAirportBoardType||"departures",key=tiAirportCacheKey(iata,type),entry=STATE.airportFlights.get(key),host=$("tiAirportFlightRows");
  if(!host)return;
  const arrivals=type==="arrivals";
  const screen=true;
  $("tiAirportScreenCode")&&( $("tiAirportScreenCode").textContent=airportFids.placeLabel({...tiAirportResolved(x),iata},arr(DATA.airports)) );
  const columns=host.closest(".board-screen")?.querySelectorAll(".board-columns [data-fids-column]");
  const labels=tiFidsLabels(arrivals,screen);
  columns?.forEach(column=>{column.textContent=labels[column.dataset.fidsColumn]});
  const heading=$("tiAirportFidsHeading");
  if(heading)heading.textContent=labels.title;
  tiUpdateAirportClock(x);
  if(!entry||entry.localDay!==tiFidsLocalDay(iata)){
    const pending=STATE.airportFlightPending.has(key)||(Boolean(airportFids.iata(iata))&&STATE.airportFlightRequest?.iata===iata);
    host.innerHTML=`<div class="board-message"><span class="board-message-title">${pending?"LOADING FLIGHTS":"FLIGHT INFORMATION"}</span><span class="board-message-note">${pending?"Retrieving":"Open this tab to load"} ${esc(type)} for ${esc(iata)}.</span></div>`;
    return
  }
  if(entry.error){
    host.innerHTML=`<div class="board-message"><span class="board-message-title">BOARD UNAVAILABLE</span><span class="board-message-note">${esc(entry.error)}</span><button class="ti-airport-board-retry" type="button">Try again</button></div>`;
    host.querySelector("button")?.addEventListener("click",()=>tiAirportRequestFlights(x,type,true));
    return
  }
  const zone=entry.meta?.timezone||(airportFids.iata(iata)?"Europe/Stockholm":text(tiAirportResolved(x)?.timezone)||"UTC");
  const now=Date.now();
  const allItems=tiFidsGroupFlights(arr(entry.items),arrivals,zone).sort((a,b)=>airportFids.compareBoard(a,b,arrivals,zone));
  const earlier=allItems.filter(item=>airportFids.isEarlier(item,arrivals,zone,now));
  const current=allItems.filter(item=>!airportFids.isEarlier(item,arrivals,zone,now));
  const earlierButton=$("tiAirportEarlierFlights");
  if(earlierButton){
    earlierButton.hidden=earlier.length===0;
    earlierButton.textContent=STATE.airportShowEarlier?`Hide earlier flights`:`See earlier flights`
  }
  const earlierRows=STATE.airportShowEarlier?earlier.slice().reverse().slice(0,24):[];
  if(!current.length&&!earlierRows.length){
    host.innerHTML=`<div class="board-message"><span class="board-message-title">NO CURRENT FLIGHTS</span><span class="board-message-note">${earlier.length?`Earlier ${esc(type)} are available under See earlier flights.`:`No ${esc(type)} were returned for ${esc(iata)}.`}</span></div>`
  }else{
    let markup="";
    if(earlierRows.length){
      markup+=`<div class="fids-group-divider" role="row"><span>Earlier flights</span><small>Previous ${esc(type)}</small></div>`;
      markup+=earlierRows.map((item,index)=>tiFidsRowHtml(item,index,arrivals,entry,screen,"is-earlier")).join("")
    }
    if(current.length){
      if(earlierRows.length)markup+=`<div class="fids-group-divider is-current" role="row"><span>Current flights</span><small>Now and upcoming</small></div>`;
      markup+=current.map((item,index)=>tiFidsRowHtml(item,index+earlierRows.length,arrivals,entry,screen)).join("")
    }
    host.innerHTML=markup
  }
  airportFids.bindCarrierImages(host);
  const meta=$("tiAirportBoardMeta");
  if(meta){
    const count=current.length;
    const copy=SWEDAVIA_COPY[STATE.swedaviaLanguage];
    const board=entry.meta;
    const swedaviaBoardForMeta=Boolean(airportFids.iata(iata));
    if(board.provider==="swedavia"){
      const updatedAt=Date.parse(board.providerUpdatedAt);
      const updated=Number.isFinite(updatedAt)
        ?`${copy.updated} ${new Intl.DateTimeFormat(STATE.swedaviaLanguage,{timeZone:"Europe/Stockholm",dateStyle:"medium",timeStyle:"short",hourCycle:"h23"}).format(updatedAt)}`:"";
      meta.textContent=[copy.officialBoard,updated,board.note].filter(Boolean).join(" · ");
    }else{
      meta.textContent=board.note||(swedaviaBoardForMeta&&board.provider==="airlabs"?copy.backupBoard:
        `Times shown in airport local time.`);
    }
  }
}
function tiAirportFlightPanelHtml(x){
  const iata=tiAirportIata(x),type=STATE.activeAirportBoardType||"departures",arrivals=type==="arrivals";
  const clock=tiAirportLocalClock(x),screen=true,swedavia=Boolean(airportFids.iata(iata));
  const labels=tiFidsLabels(arrivals,screen),direction=arrivals?"Arrivals":"Departures";
  const toggle=`<div class="airport-board-toggle" ${STATE.airportJourney==="connecting"?"":"hidden"} role="group" aria-label="Arrivals or departures">
    <button type="button" class="airport-toggle" data-ti-board-type="departures">Departures</button>
    <button type="button" class="airport-toggle" data-ti-board-type="arrivals">Arrivals</button>
  </div>`;
  const airportSelector=`<div class="fids-airport-select"><label for="tiFidsAirport">Airport</label><select id="tiFidsAirport">${airportFids.airportOptions(arr(DATA.airports),iata)}</select></div>`;
  const airportBrand=`<div class="fids-airport-brand" id="tiFidsAirportBrand">${airportFids.airportBrand({...tiAirportResolved(x),iata})}</div>`;
  const sourceClock=`<small id="tiAirportLocalDate">${esc(clock.date)}</small> <strong id="tiAirportLocalTime">${esc(clock.time)}</strong>`;
  const airportCode=`<strong id="tiAirportScreenCode">${esc(airportFids.placeLabel({...tiAirportResolved(x),iata},arr(DATA.airports)))}</strong>`;
  const screenHeader=screen?`<div class="board-top fids-branded-header">
    <div class="board-brand">
      <div class="board-monogram" aria-hidden="true"></div>
      <div><h2 id="tiAirportFidsHeading">${esc(labels.title)}</h2>
        <span>${airportCode}</span></div>
    </div>
    <div class="board-header-actions fids-branded-actions">${airportSelector}${toggle}${airportBrand}</div>
    <div class="fids-header-meta"><span id="tiAirportBoardMeta" role="status"></span></div>
  </div>`:"";
  const airportBar=screen?"":`<div class="board-airport-bar">
    <div><small>AIRPORT</small>${airportCode}</div>
    <div><small>FLIGHT INFORMATION</small><strong>${direction.toUpperCase()}</strong></div>
    <div class="board-clock">${sourceClock}</div>
  </div>`;
  const headers={place:"tiAirportPlaceHeader",facility:"tiAirportFacilityHeader"};
  const columns=(screen?airportFids.columns:TI_FIDS_COLUMNS).map(key=>
    `<div role="columnheader" data-fids-column="${key}"${headers[key]?` id="${headers[key]}"`:""}>${esc(labels[key])}</div>`
  ).join("");
  const expand=["departures","arrivals"].map(side=>`<button type="button" class="ti-air-link" data-airport-board="${side}" ${side===type?"":"hidden"}>${esc(t("Full flight board"))} ${icon("arrow")}</button>`).join("");
  return `<section class="ti-airport-flight-panel ${arrivals?"is-arrivals":"is-departures"}">
    ${screen?"":`<div class="ti-airport-flight-heading"><h2>${esc(iata)} ${direction.toLowerCase()}</h2>${toggle}</div>`}
    <div class="ti-board-links">${expand}</div>
    <div class="terminal-bay"><div class="flight-board-shell${screen?" airport-fids-screen":""}" data-fids-direction="${type}">
      ${screenHeader}
      <div class="board-screen" role="table" aria-label="${esc(iata)} ${direction.toLowerCase()}">
        ${airportBar}
        <div class="board-columns fids-layout" role="row">${columns}</div>
        <div class="board-scroll" tabindex="0" aria-label="Airport flight list"><button type="button" class="fids-history-btn" id="tiAirportEarlierFlights" data-ti-earlier-flights hidden>See earlier flights</button><div class="flip-body" id="tiAirportFlightRows" role="rowgroup">
          <div class="board-message"><span class="board-message-title">FLIGHT INFORMATION</span><span class="board-message-note">Loading ${esc(type)} for ${esc(iata)}.</span></div>
        </div></div>
      </div>
    </div></div>
  </section>`;
}
function tiActivateAirportTab(id,x,scroll=true){
  const root=$("tiDetailMount"),button=root?.querySelector(`[data-airport-tab="${CSS.escape(id)}"]`);if(!root||!button)return;STATE.activeAirportTab=id;
  STATE.lastGuideTabs.set(x._library+":"+text(x.id||itemCode(x)),id);
  updateGuideLink(x);
  root.querySelectorAll("[data-airport-tab]").forEach(tab=>{const active=tab===button;tab.setAttribute("aria-selected",active?"true":"false");tab.setAttribute("tabindex",active?"0":"-1")});root.querySelectorAll("[data-airport-panel]").forEach(panel=>panel.hidden=panel.dataset.airportPanel!==id);
  tiUpdateSwedaviaPanels($("tiAirportPanel-"+id));
  if(id==="flight-info"){tiAirportRequestFlights(x,STATE.activeAirportBoardType||"departures");requestAnimationFrame(tiRenderAirportFlights)}if(scroll)root.querySelector(".ti-guide-tabs")?.scrollIntoView({behavior:movement(),block:"start"})
}
function tiBindAirportDetail(x){
  const root=$("tiDetailMount");if(!root)return;
  airportFids.bindAirportBrand(root.querySelector("#tiFidsAirportBrand"));
  root.querySelectorAll("[data-ti-board-type]").forEach(btn=>{
    const type=btn.dataset.tiBoardType;
    btn.setAttribute("aria-pressed",type===STATE.activeAirportBoardType?"true":"false");
    btn.addEventListener("click",()=>{
      if(type===STATE.activeAirportBoardType)return;
      STATE.activeAirportBoardType=type;
      if(STATE.airportJourney!=="connecting")STATE.airportJourney=type;
      STATE.airportShowEarlier=false;
      renderAirportDetail(x);
      root.querySelector(`[data-ti-board-type="${type}"]`)?.focus({preventScroll:true});
    });
  });
  root.querySelector("[data-ti-earlier-flights]")?.addEventListener("click",()=>{STATE.airportShowEarlier=!STATE.airportShowEarlier;tiRenderAirportFlights()});
  root.querySelector("#tiFidsAirport")?.addEventListener("change",event=>{
    const next=arr(DATA.airports).find(item=>tiAirportIata(item)===event.target.value);
    if(!next||tiAirportIata(next)===tiAirportIata(x))return;
    const direction=STATE.activeAirportBoardType;
    openDetail({...next,_library:"airports"},event.target,"flight-info",direction);
    root.querySelector("#tiFidsAirport")?.focus({preventScroll:true});
  });
  root.querySelectorAll("[data-ti-swedavia]").forEach(panel=>{
    if(panel.matches("details"))panel.addEventListener("toggle",()=>{
      if(panel.open){tiRenderSwedaviaPanel(panel);tiRequestSwedaviaPanel(panel)}
      else if(panel.isConnected&&panel.dataset.tiSwedavia==="security")clearTimeout(swedaviaExpiryTimer);
    });
    panel.querySelector("[data-ti-swedavia-refresh]")?.addEventListener("click",()=>tiRequestSwedaviaPanel(panel,true));
    if(!panel.matches(".ti-swedavia-directory"))return;
    const filters=tiSwedaviaFilters(panel.dataset.tiSwedavia);
    const update=(key,value)=>{
      if(key==="terminal"){tiSetGuideTerminal(value);return}
      filters[key]=value;
      if(key==="initial")filters.country="";
      if(key==="country")filters.initial="";
      filters.limit=AIRPORT_DIRECTORY_PAGE_SIZE;
      tiRenderSwedaviaPanel(panel);
    };
    panel.querySelectorAll("[data-ti-swedavia-filter]").forEach(field=>{
      field.addEventListener(field.tagName==="INPUT"?"input":"change",()=>update(field.dataset.tiSwedaviaFilter,field.value));
    });
    panel.querySelectorAll("[data-ti-swedavia-category]").forEach(button=>button.addEventListener("click",()=>update("category",button.dataset.tiSwedaviaCategory)));
    panel.querySelectorAll("[data-ti-route-initial]").forEach(button=>button.addEventListener("click",()=>update("initial",button.dataset.tiRouteInitial)));
    panel.addEventListener("error",event=>{
      if(event.target.matches?.(".ti-venue-photo,.ti-venue-logo"))event.target.hidden=true;
    },true);
    panel.querySelector("[data-ti-swedavia-more]")?.addEventListener("click",()=>{
      const priorCount=filters.limit;
      filters.limit+=AIRPORT_DIRECTORY_PAGE_SIZE;
      tiRenderSwedaviaPanel(panel);
      const entry=panel.querySelectorAll(".ti-swedavia-grid > li")[priorCount];
      if(entry){
        entry.tabIndex=-1;
        entry.focus();
      }
    });
  });
  root.querySelectorAll("[data-ti-airport-kind]").forEach(btn=>btn.addEventListener("click",()=>{const kind=btn.dataset.tiAirportKind,id=btn.dataset.tiAirportId,ctx=tiAirportContext(x),all=[...arr(ctx?.commerce?.transferOffers),...arr(ctx?.commerce?.hotels),...arr(ctx?.commerce?.tours),...arr(ctx?.commerce?.destinations),...tiAirportList(tiAirportResolved(x).destinationAds)];const item=all.find(i=>text(i?.publicId||i?.id||i?.slug||i?.title||i?.name)===id)||{};post("TRAVEL_INFO_AIRPORT_ACTION",{kind,item,airportIata:tiAirportIata(x)})}));
}
function renderAirportDetail(x){
  releaseCameras();
  tiAirportRequestContext(x);
  const mount=$("tiDetailMount"),iata=tiAirportIata(x);
  const sameAirport=mount.firstElementChild?.dataset.airportCode===iata;
  const focused=sameAirport?document.activeElement:null;
  const focusedTab=focused?.dataset.airportTab;
  const focusedScope=focused?.closest("[data-ti-swedavia]")?.dataset.tiSwedavia;
  const focusedFilter=focused?.dataset.tiSwedaviaFilter;
  const focusedCategory=focused?.dataset.tiSwedaviaCategory;
  const focusedInitial=focused?.dataset.tiRouteInitial;
  const focusedLookup=focused?.closest("[data-ti-airport-lookup]")?.dataset.tiAirportLookup;
  const focusedLookupField=focusedLookup?focused.getAttribute("name"):"";
  const openSections=new Set(sameAirport?[...mount.querySelectorAll(".ti-guide-fold[open] > summary")].map(summary=>summary.textContent):[]);
  const a=tiAirportResolved(x),tabs=airportGuideTabs(x,a);
  const compact={overview:"Guide",services:"Services",transport:"Travel","flight-info":"Flights",routes:"Routes"};
  const active=tabs.some(tab=>tab.id===STATE.activeAirportTab)?STATE.activeAirportTab:"overview";
  STATE.activeAirportTab=active;
  mount.innerHTML=`
    <div class="ti-guide ti-airport-experience ti-airport-guide" data-airport-code="${esc(iata)}">
      ${guideHeaderHtml(a,{instrument:tiAirportInstrument(a),subtitle:uniq([a.city,tiCountryName(a.country,STATE.swedaviaLanguage)]).join(" · "),
        logo:itemLogoUrl(a),airportMap:safeExternal(a.airportMapUrl)})}
      ${tiAirportFinderHtml()}
      ${tiAirportJourneyHtml(a)}${walkFold(a)}
      <nav class="ti-guide-filter ti-guide-tabs" role="tablist" aria-label="${esc(itemTitle(a))} airport information">
        ${tabs.map(tab=>`<button id="tiAirportTab-${tab.id}" type="button" role="tab" data-airport-tab="${tab.id}" data-ta-short="${esc(t(compact[tab.id]))}" aria-controls="tiAirportPanel-${tab.id}" aria-selected="${tab.id===active}" tabindex="${tab.id===active?0:-1}"><span aria-hidden="true">${icon(AIRPORT_TAB_ICONS[tab.id])}</span><span data-ti-tab-label>${esc(tab.label)}</span></button>`).join("")}
      </nav>
      ${tabs.map(tab=>`<div id="tiAirportPanel-${tab.id}" data-airport-panel="${tab.id}" class="ti-guide-stack" role="tabpanel" aria-labelledby="tiAirportTab-${tab.id}"${tab.id===active?"":" hidden"}>${tab.content}</div>`).join("")}
      ${guideSupportHtml()}
    </div>`;
  tiBindAirportDetail(x);
  bindDetailInteractions(x);
  mount.querySelectorAll(".ti-guide-fold > summary").forEach(summary=>{
    if(openSections.has(summary.textContent))summary.parentElement.open=true;
  });
  tiUpdateSwedaviaPanels(mount);
  tiBindAirportFinder(mount.firstElementChild,focused);
  if(focusedTab)$("tiAirportTab-"+focusedTab)?.focus({preventScroll:true});
  if(focusedLookup&&focusedLookupField)mount.querySelector(`[data-ti-airport-lookup="${CSS.escape(focusedLookup)}"] [name="${CSS.escape(focusedLookupField)}"]`)?.focus({preventScroll:true});
  if(focusedScope&&(focusedFilter||focusedCategory)){
    const attr=focusedFilter?"filter":"category";
    mount.querySelector(`[data-ti-swedavia="${CSS.escape(focusedScope)}"] [data-ti-swedavia-${attr}="${CSS.escape(focusedFilter||focusedCategory)}"]`)?.focus({preventScroll:true});
  }
  if(focusedInitial!==undefined)mount.querySelector(`[data-ti-route-initial="${CSS.escape(focusedInitial)}"]`)?.focus({preventScroll:true});
  if(active==="flight-info"){
    tiAirportRequestFlights(x,STATE.activeAirportBoardType||"departures");
    requestAnimationFrame(tiRenderAirportFlights);
  }
}

function airlineText(value){
  const data=parseStructuredValue(value);
  if(typeof data==="string")return data;
  return formatTextValue(data?.description||data?.body||data?.notes||data?.text||data?.summary||data?.information||data?.details||data?.value||"");
}
function airlineDisclosure(title,value,render=airlineText){
  const data=parseStructuredValue(value);
  const rows=(Array.isArray(data)?data:[data]).map(item=>{
    const title=typeof item==="object"?formatTextValue(item?.name||item?.label||item?.title||item?.passengerType||item?.cabin||item?.cabinType):"";
    const body=render(item);
    const context=typeof item==="object"?formatTextValue(item?.service||item?.route||item?.rule):"";
    return {title,context,body};
  }).filter(row=>row.body);
  if(!rows.length)return "";
  return `<details class="ti-airline-disclosure"><summary>${esc(title)}</summary>${rows.map(row=>`<div>${row.title?`<h3>${esc(row.title)}</h3>`:""}${row.context?`<small>${esc(row.context)}</small>`:""}<p>${esc(row.body)}</p></div>`).join("")}</details>`;
}
function airlineCheckIn(value){
  const data=parseStructuredValue(value);
  const raw=Array.isArray(data)?data:[data];
  const rows=raw.flatMap(item=>{
    if(typeof item==="string")return item.split(/\n+/).map(line=>{
      const [route,...rest]=line.split(/\s+[—–]\s+/);
      return {title:rest.length?route:"",body:(rest.join(" — ")||route).trim().replace(/^check-in and bag drop close\s+/i,"")};
    });
    const description=airlineText(item);
    if(description)return [{title:formatTextValue(item?.route||item?.name||item?.title||item?.label),body:description}];
    return Object.entries(obj(item)).map(([route,v])=>({title:human(route),body:formatTextValue(v)}));
  }).filter(row=>row.body);
  if(!rows.length)return "";
  return `<section class="ti-airline-card"><h2>${esc(t("Check-in & bag drop"))}</h2><ul class="ti-airline-deadlines">${rows.map(row=>`<li>${row.title?`<strong>${esc(row.title)}</strong>`:""}<span>${esc(row.body)}</span></li>`).join("")}</ul></section>`;
}
const GUIDE_BAGS=[["underSeatBag","Under-seat bag","personal"],["overheadCarryOn","Cabin bag","cabin"],["checkedBag","Checked bag","checked"]];
const airLabel=label=>esc(t(label));
function bagFigure(kind){
  return `<svg class="ti-case ti-case-${kind}" viewBox="0 0 120 96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
    <path d="M29 24H9m20 50H9m6-50v50m-4-45 4-5 4 5m-8 40 4 5 4-5M31 82v11m52-11v11M31 88h52m-47-4-5 4 5 4m42-8 5 4-5 4" stroke-width="1.4"/>
    <g class="ti-case-body"><rect x="31" y="24" width="52" height="50" rx="8" fill="currentColor" fill-opacity=".08"/><path d="M47 24V14h20v10M42 33v32m15-32v32m15-32v32M36 75v4m42-4v4M82 26l12-7v47l-12 7"/></g></svg>`;
}
function checkBag(rule,values){
  if(!["TOTAL_WEIGHT","PIECES"].includes(rule?.mode)||values.length!==4||!values.every(v=>Number.isFinite(v)&&v>0))return "";
  const [a,b,c,weight]=values;
  const sides=[rule.lengthCm,rule.widthCm,rule.heightCm].filter(v=>v>0).sort((x,y)=>y-x);
  const weights=[rule.weightKg,rule.maxPieceKg].filter(v=>v>0);
  const over=sides.length===3&&[a,b,c].sort((x,y)=>y-x).some((v,i)=>v>sides[i])||
    rule.linearCm>0&&a+b+c>rule.linearCm+1e-8||weights.some(v=>weight>v);
  if(over)return "Above a published limit";
  if(rule.exceptions||(!rule.linearCm&&sides.length!==3)||!weights.length)return "Check the remaining limits and exceptions";
  return rule.mode==="TOTAL_WEIGHT"?"Within limits for one bag. Count all bags toward the total.":"Within the published limits for one bag";
}
function guideFares(x){
  const families=arr(parseStructuredValue(x.ticketTypes));
  return tiBagEntries(x).map(f=>{
    const links=f.family?families.filter(row=>row?.code===f.family):[];
    const terms=links.length===1?airlineText(links[0]):"";
    return {...f,description:uniq([f.description,terms]).join(" · ")};
  }).filter(f=>f.underSeatBag||f.overheadCarryOn||f.checkedBag||f.description);
}
function fareLabel(f){return [f.cabin,f.name].filter(Boolean).join(" · ")}
function fareSelection(x,fares){
  const stored=STATE.airlineFare,leg=selectedFlight(x);
  if(stored&&stored.id===x.id)return fares.findIndex(f=>f.name===stored.name&&f.cabin===stored.cabin);
  if(leg?.operatingCarrier&&leg.operatingCarrier===itemCode(x)&&leg.fareBrandName){
    const cabins=uniq(arr(leg.travelers).map(p=>lower(p.cabin)).filter(Boolean));
    const match=fares.filter(f=>lower(f.name)===lower(leg.fareBrandName)&&cabins.length===1&&lower(f.cabin)===cabins[0]);
    if(match.length===1)return fares.indexOf(match[0]);
  }
  return -1;
}
function airlineBaggage(x){
  const fares=guideFares(x),leg=selectedFlight(x);
  const narrative=airlinePublicText(operatorPolicy(x,x.baggage?.text||x.baggageAllowance));
  const cabins=uniq(fares.map(f=>f.cabin));
  const current=fareSelection(x,fares);
  const options=fares.map((f,i)=>`<option data-cabin="${esc(f.cabin)}" value="${i}"${current===i?" selected":""}>${esc(fareLabel(f))}</option>`).join("");
  const cabinPick=cabins.length>1?`<label>${airLabel("Cabin")}<select data-ti-bag-cabin><option value="">${airLabel("All cabins")}</option>${cabins.filter(Boolean).map(c=>`<option value="${esc(c)}"${fares[current]?.cabin===c?" selected":""}>${esc(c)}</option>`).join("")}</select></label>`:"";
  const pick=`<div class="ti-bag-selectors">${cabinPick}<label>${airLabel("Fare")}<select id="tiAirlineFare"><option value="">${airLabel("Choose your fare")}</option>${options}</select></label></div>`;
  const results=fares.map((fare,index)=>`<div data-airline-fare="${index}" hidden><dl class="ti-airline-bags ti-bag-visual">${GUIDE_BAGS.map(([k,l,kind])=>`<div>${bagFigure(kind)}<dt>${airLabel(l)}</dt><dd>${esc(fare[k]||t("Check your booking"))}</dd></div>`).join("")}</dl>${fare.description?`<p class="ti-bag-policy">${esc(fare.description)}</p>`:""}</div>`).join("");
  const comparison=fares.length>1?`<label class="ti-compare-label">${airLabel("Compare fares")}<select data-compare><option value="">${airLabel("Choose another fare")}</option>${options}</select></label><div data-differences aria-live="polite"></div>`:"";
  const booked=leg?guideCard(t("Your booked baggage"),`<div class="ti-trip-baggage">${tripTravelerBaggage(leg.travelers)||airLabel("Check your booking")}</div>${baggageOffer(leg)}`):"";
  return booked+`<section class="ti-airline-card ti-baggage-card"><h2>${airLabel("Baggage & fares")}</h2>
    <p class="ti-airline-muted">${airLabel("Check your allowance in your booking. It can vary by route and fare.")}</p>
    ${fares.length?pick+`<p data-airline-fare="">${airLabel("Choose your fare")} · ${esc(itemCode(x))}</p>`+results+`<div data-fare-tools hidden>${comparison}<div data-fit></div></div>`:narrative?`<p>${esc(narrative)}</p>`:""}
    <button type="button" data-action="my-trips" class="ti-air-link">${airLabel("My Trips")} ${icon("arrow")}</button></section>`;
}
function fareDifference(first,second){
  const rows=[...GUIDE_BAGS,["description","Fare details"]].filter(([key])=>first[key]!==second[key]);
  if(!rows.length)return `<p>${airLabel("No differences in the listed allowances")}</p>`;
  return `<table class="ti-fare-table"><thead><tr><th>${airLabel("Baggage")}</th><th>${esc(fareLabel(first))}</th><th>${esc(fareLabel(second))}</th></tr></thead><tbody>${rows.map(([key,label])=>`<tr><th scope="row">${airLabel(label)}</th>${[first,second].map(f=>`<td>${esc(f[key]||t("Check your booking"))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function bindFit(host,f){
  const choices=GUIDE_BAGS.filter(([k])=>{
    const r=f?.limits?.[k];
    return ["PIECES","TOTAL_WEIGHT"].includes(r?.mode)&&(r.weightKg||r.maxPieceKg||r.lengthCm||r.linearCm);
  });
  if(!choices.length){host.replaceChildren();return}
  host.innerHTML=`<details class="ti-fit"><summary>${airLabel("Will my bag fit?")}</summary>
    <label>${airLabel("Baggage")}<select>${choices.map(([k,l])=>`<option value="${k}">${airLabel(l)}</option>`).join("")}</select></label>
    <div>${bagFigure("cabin")}${["Length","Width","Height","Weight"].map((label,i)=>`<label>${airLabel(label)} (${i===3?"kg":"cm"})<input required type="number" inputmode="decimal" min="0.01" step="any"></label>`).join("")}</div>
    <output aria-live="polite"></output></details>`;
  host.oninput=()=>{
    const values=[...host.querySelectorAll("input")].map(el=>el.valueAsNumber);
    const rule=f.limits[host.querySelector("select").value];
    const result=checkBag(rule,values);
    host.querySelector("output").textContent=result?t(result):"";
    const [a,b]=values.slice(0,3).sort((a,b)=>b-a);
    host.querySelector(".ti-case-body").style.transform=result?`scale(${Math.max(.35,b/a)},1)`:"";
  };
}
function bindBaggageFares(root,x){
  const fares=guideFares(x);
  root.querySelectorAll(".ti-baggage-card").forEach(card=>{
    const fare=card.querySelector("#tiAirlineFare"),cabin=card.querySelector("[data-ti-bag-cabin]"),other=card.querySelector("[data-compare]");
    if(!fare)return;
    const compare=()=>{card.querySelector("[data-differences]").innerHTML=other.value&&fare.value?fareDifference(fares[fare.value],fares[other.value]):""};
    const update=()=>{
      if(cabin){
        for(const opt of fare.options){opt.hidden=Boolean(opt.value&&cabin.value&&opt.dataset.cabin!==cabin.value);opt.disabled=opt.hidden;}
        if(fare.selectedOptions[0]?.disabled)fare.value="";
      }
      const f=fares[fare.value];
      if(x._library==="airlines")STATE.airlineFare=f?{id:x.id,name:f.name,cabin:f.cabin}:{id:x.id};
      card.querySelectorAll("[data-airline-fare]").forEach(row=>row.hidden=row.dataset.airlineFare!==fare.value);
      card.querySelector("[data-fare-tools]").hidden=!f;
      if(other){
        other.value="";
        for(const opt of other.options)opt.disabled=Boolean(opt.value&&opt.value===fare.value);
        compare();
      }
      bindFit(card.querySelector("[data-fit]"),f);
    };
    fare.onchange=update;if(cabin)cabin.onchange=()=>{fare.value="";update()};
    if(other)other.onchange=compare;
    update();
  });
}


function airlineCabins(value){
  const data=parseStructuredValue(value);
  if(!Array.isArray(data))return airlineText(data)?`<p>${esc(airlineText(data))}</p>`:"";
  const rows=data.map(c=>({name:typeof c==="string"?c:formatTextValue(c?.name||c?.cabinName||c?.label||c?.cabinType||c?.travelClass||c?.title),description:typeof c==="object"?airlineText(c):"",code:typeof c==="object"?text(c.code||c.cabinCode):""})).filter(c=>c.name);
  return rows.length?`<div class="ti-cabin-comparison">${rows.map(c=>`<article class="ti-cabin-card">${c.code?`<small>${esc(c.code)}</small>`:""}<h3>${esc(c.name)}</h3>${c.description?`<p>${esc(c.description)}</p>`:""}</article>`).join("")}</div>`:"";
}
function airlineLounges(value){
  const data=parseStructuredValue(value);
  const airports=arr(data?.hubs_and_premium_lounges);
  const entries=airports.flatMap(airport=>arr(airport.lounges).map(lounge=>({
    name:[lounge.name||lounge.title||lounge.lounge_name,airport.airport_code].filter(Boolean).join(" · "),
    description:lounge.location||lounge.description
  })));
  return airlineDisclosure("Airport lounges",entries.length?entries:data);
}
const AIRLINE_TOPICS={
  baggage:["Baggage","baggage"],
  "check-in":["Check-in & boarding","checkInDeadline","boarding"],
  "food-drink":["Meals & drinks","mealInfo"],
  "wifi-power":["Wi-Fi & power","wifiInfo"],
  "seat-cabin":["Seats & cabins","cabins","ticketTypes"],
  "flight-preview":["On board","cabins","mealInfo","wifiInfo"],
  "cancellations-delays":["Cancellations & delays","disruption"],
  "missed-connection":["Disruption support","disruption"],
  "damaged-baggage":["Damaged baggage","damagedBaggage"],
  "delayed-baggage":["Delayed or lost baggage","lostBaggage"],
  "children-infants":["Children, infants & unaccompanied minors","childrenInfants"],
  "special-assistance":["Special assistance","specialAssistance"],
  "airline-info":["Airline overview","summary","quickFacts"]
};
const REFERENCE_TOPICS={
  "airport-arrival":{library:"airports",fields:[["Arrival","arrival"],["Terminals","terminals"],["Security","security"]]},
};
const AIRLINE_FIELD_LABELS={
  checkInDeadline:"Check-in & bag drop",boarding:"Boarding",mealInfo:"Meals & drinks",wifiInfo:"Wi-Fi & power",
  cabins:"Cabin classes",ticketTypes:"Fare types",disruption:"Cancellations & delays",
  damagedBaggage:"Damaged baggage",lostBaggage:"Delayed or lost baggage",childrenInfants:"Children & infants",
  specialAssistance:"Special assistance",summary:"Overview",quickFacts:"Quick facts"
};
function policyValue(item,key){
  const sections=obj(item.sections);
  const aliases={checkInDeadline:"checkin",mealInfo:"food",wifiInfo:"wifi",specialAssistance:"assistance"};
  return sections[aliases[key]||key]?.body??sections[aliases[key]||key]??item[key];
}
function travelTopicId(item){
  const input=lower(item.topicId||item.slug||"").replace(/[_ ]+/g,"-");
  return ({"baggage-allowance":"baggage","flight-check-in":"check-in","in-flight-wi-fi":"wifi-power"})[input]||input;
}
function topicReference(item){
  const topic=travelTopicId(item),airline=AIRLINE_TOPICS[topic];
  if(airline)return {library:"airlines",fields:airline.slice(1).map(key=>[AIRLINE_FIELD_LABELS[key]||airline[0],key])};
  return REFERENCE_TOPICS[topic];
}
function topicReferencePicker(item){
  const config=topicReference(item);
  if(!config||!arr(DATA[config.library]).length)return "";
  const label={airlines:"Airline",airports:"Airport",hotels:"Hotel",transfers:"Transfer",tours:"Tour",tickets:"Ticket"}[config.library];
  const rows=arr(DATA[config.library]).slice().sort((a,b)=>itemTitle(a).localeCompare(itemTitle(b)));
  return guideCard(`${label} information`,`<div class="ti-topic-picker"><label for="tiTopicReference">Select ${label.toLowerCase()==="airline"||label==="Airport"?"an":"a"} ${label.toLowerCase()}</label><select id="tiTopicReference"><option value="">Choose…</option>${rows.map(row=>`<option value="${esc(row.id)}">${esc([config.library==="airlines"?row.name:itemTitle(row),itemCode(row)].filter(Boolean).join(" · "))}</option>`).join("")}</select></div><div id="tiTopicReferenceResult" aria-live="polite"></div>`);
}

function bindTopicReference(item,root){
  const picker=root.querySelector("#tiTopicReference"),result=root.querySelector("#tiTopicReferenceResult");
  if(!picker||!result)return;
  const {library,fields}=topicReference(item);
  picker.addEventListener("change",()=>{
    const row=arr(DATA[library]).find(entry=>String(entry.id)===picker.value);
    if(!row){result.replaceChildren();return;}
    const content=fields.map(([label,key])=>{
      if(key==="baggage")return airlineBaggage(row);
      if(key==="checkInDeadline")return airlineCheckIn(operatorPolicy(row,policyValue(row,key)));
      const info=library==="airlines"?operatorPolicy(row,policyValue(row,key)):policyValue(row,key);
      const body=key==="cabins"?airlineCabins(info):guideBodyHtml(info);
      return body?guideCard(label,body):"";
    }).join("");
    result.innerHTML=content||'<p class="ti-guide-empty">This information is currently unavailable for your selection.</p>';
    const link=document.createElement("button");
    link.className="ti-btn ti-btn-quiet";link.type="button";link.textContent="Open full guide";
    link.addEventListener("click",()=>openDetail(normalizeContentItem(row,library),STATE.detailReturnFocus));
    result.append(link);
    bindBaggageFares(result,row);
  });
}
function airlineBoarding(value){
  const d=parseStructuredValue(value);
  if(!d||typeof d!=="object"||Array.isArray(d))return airlineDisclosure(t("Boarding"),d);
  const gates=Object.entries(obj(d.gate_deadlines)).flatMap(([route,v])=>{
    const metrics=[["Gate opens",v?.gate_opens_minutes_before_departure],["Gate closes",v?.gate_closes_minutes_before_departure]].filter(([,n])=>typeof n==="number"&&Number.isFinite(n)&&n>=0);
    return metrics.length?[{route:human(route),metrics}]:[];
  });
  const phases=arr(d.procedure_sequence).map(p=>({name:text(p.group_name),lane:text(p.lane_type),passengers:arr(p.eligible_passengers),zones:arr(p.zones_included)})).filter(p=>p.name);
  const notes=arr(d.policy_notes).map(text).filter(Boolean);
  const content=(gates.length?'<div class="ti-boarding-deadlines">'+gates.map(g=>'<article><strong>'+esc(g.route)+'</strong>'+g.metrics.map(([label,n])=>'<div><span>'+esc(t(label))+'</span><b>'+esc(n)+' min</b></div>').join("")+'</article>').join("")+'</div>':"")+
    (phases.length?'<ol class="ti-boarding-sequence">'+phases.map(p=>'<li><strong>'+esc(p.name)+'</strong>'+([p.lane,...p.zones].filter(Boolean).length?'<small>'+esc([p.lane,...p.zones].filter(Boolean).join(" · "))+'</small>':"")+(p.passengers.length?'<p>'+esc(p.passengers.join(" · "))+'</p>':"")+'</li>').join("")+'</ol>':"")+
    (notes.length?'<ul class="ti-guide-list">'+notes.map(n=>'<li>'+esc(n)+'</li>').join("")+'</ul>':"");
  return guideCard(t("Boarding"),content||guideBodyHtml(d));
}
function airlineRelated(x){
  const links=arr(x.relatedInventory).filter(r=>r.type==="AIRPORT").flatMap(r=>{
    const target=arr(DATA.airports).find(a=>itemCode(a)===r.code);
    return target?[{name:r.name,code:r.code}]:[];
  });
  const country=arr(x.relatedInventory).filter(r=>r.type==="COUNTRY");
  if(!links.length&&!country.length)return "";
  return guideCard(t("Related guides"),'<div class="ti-related-guides">'+country.map(r=>'<span>'+esc(r.name)+'</span>').join("")+links.map(r=>'<button type="button" data-related-airport="'+esc(r.code)+'">'+esc(r.code)+' · '+esc(r.name)+' '+icon("chevron")+'</button>').join("")+'</div>');
}
function airlinePublicText(value){return /^(none|not published|null|undefined|n\/a)$/i.test(text(value))?"":text(value)}
function operatorPolicy(x,value){
  if(!x?.displayGroup||!value)return value;
  const body=searchKey(JSON.stringify(value));
  const own=searchKey(airlineName(x));
  // Withhold a shared-brand policy naming only the other operator.
  const conflict=airlineMembers(x).some(a=>{
    const other=searchKey(airlineName(a));
    return other.length>3&&other!==own&&body.includes(other)&&!body.includes(own);
  });
  return conflict?"":value;
}
function flightContextHtml(x){
  const leg=selectedFlight(x),legs=flightLegs();
  const available=legs.map((v,i)=>({v,i})).filter(({v})=>legCarrier(v)&&arr(DATA.airlines).some(a=>itemCode(a)===legCarrier(v)));
  const choice=available.length?`<label>${airLabel("Your flights")}<select id="tiChooseFlight"><option value="">${airLabel("Explore flights")}</option>${available.map(({v,i})=>`<option value="${i}" ${leg===v?"selected":""}>${esc(legLabel(v))}</option>`).join("")}</select></label>`:"";
  return `<div class="ti-flight-mode">${choice||`<span>${airLabel("Already booked?")}</span>`}
    <button type="button" class="ti-air-link" data-choose-trip>${airLabel(legs.length?"Select a trip":"Use My Trips")} ${icon("arrow")}</button></div>`;
}
function baggageOffer(leg){
  const stamp=Date.parse(STATE.tripDetail?.retrievedAt);
  const age=Date.now()-stamp;
  if(!leg||!leg.operatingCarrier||leg.baggageAvailable!==true||arr(leg.travelers).some(p=>p.addedBaggage)||
    !(age>=0&&age<300000)||!(airportInstant(leg.departingAt,leg.originZone)>Date.now()))return "";
  return `<button type="button" class="ti-air-link ti-offer" data-action="support" data-expires="${Math.min(stamp+300000,airportInstant(leg.departingAt,leg.originZone))}">${airLabel("Ask SKANDI about extra baggage")} ${icon("arrow")}</button>`;
}
// Resolve offset-free provider wall time in the actual airport zone. DST gaps
// and duplicate times have no single defensible instant.
function airportInstant(value,zone){
  const stamp=text(value);
  if(!zone||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(stamp))return null;
  try{
    const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    if(/(?:Z|[+-]\d\d:\d\d)$/i.test(stamp))return Number.isFinite(Date.parse(stamp))?Date.parse(stamp):null;
    const local=ms=>{
      const p=Object.fromEntries(fmt.formatToParts(ms).map(e=>[e.type,e.value]));
      return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
    };
    const target=Date.parse(stamp.slice(0,16)+"Z");
    if(new Date(target).toISOString().slice(0,16)!==stamp.slice(0,16))return null;
    const candidates=new Set([-86400000,0,86400000].map(delta=>target+(target+delta-local(target+delta))));
    const matches=[...candidates].filter(ms=>local(ms)===target);
    return matches.length===1?matches[0]:null;
  }catch(_){return null}
}
function routeChooser(x){
  const choices=arr(x.departureRules);
  const today=new Date().toISOString().slice(0,10);
  if(!choices.some(r=>r.until>=today))return "";
  return `<label class="ti-compare-label">${airLabel("Choose a route")}<select data-air-route>
    <option value="">${airLabel("Choose a route")}</option>${choices.map((r,i)=>r.until<today?"":`<option value="${i}">${esc(r.origin+" → "+r.destination+" · "+r.from+" – "+r.until)}</option>`).join("")}
    </select></label><div data-route-times aria-live="polite"></div>`;
}
function flightTimeline(x,leg){
  const airport=code=>arr(DATA.airports).find(a=>itemCode(a)===code);
  const zone=leg?.originZone||airport(leg?.origin)?.timezone;
  const endZone=leg?.destinationZone||airport(leg?.destination)?.timezone;
  const departure=airportInstant(leg?.departingAt,zone),arrival=airportInstant(leg?.arrivingAt,endZone);
  const date=departure?tiAirportDate(departure,zone):"";
  const rules=arr(x.departureRules).filter(r=>leg?.operatingCarrier===itemCode(x)&&
    r.origin===leg.origin&&r.destination===leg.destination&&r.from<=date&&r.until>=date);
  const rule=rules.length===1?rules[0]:{};
  const clock=(instant,tz)=>new Intl.DateTimeFormat(STATE.language==="NO"?"nb":STATE.language.toLowerCase(),{timeZone:tz,dateStyle:"medium",timeStyle:"short"}).format(instant);
  const when=k=>departure&&Number.isInteger(rule[k])&&rule[k]>0?clock(departure-rule[k]*60000,zone):"";
  const station=(code,terminal)=>[code,terminal?t("Terminal")+" "+terminal:""].filter(Boolean).join(" · ");
  const jump=code=>code&&airport(code)?`<button type="button" data-related-airport="${esc(code)}" class="ti-air-link">${airLabel("View airport guide")} · ${esc(code)} ${icon("arrow")}</button>`:"";
  const steps=[
    ["Travel documents","",`<button type="button" data-action="requirements" class="ti-air-link">${airLabel("Travel requirements")} ${icon("arrow")}</button>`],
    ["Online check-in",when("online")||t("Check your booking")],
    [leg?.connection?"Connecting flights":"At the airport",[leg?.connection?"":when("arrival"),station(leg?.origin,leg?.originTerminal)].filter(Boolean).join(" · "),jump(leg?.origin)],
    ["Bag drop closes",when("drop")||t("Check your booking")],
    ["Boarding",when("boarding")||t("Check your boarding pass")],
    ["Gate closes",when("gate")||t("Check your boarding pass")],
    ["Departure",departure?clock(departure,zone):t("Check your booking")],
    ["Arrival",[arrival?clock(arrival,endZone):"",station(leg?.destination,leg?.destinationTerminal)].filter(Boolean).join(" · "),jump(leg?.destination)]
  ];
  const href=safeExternal(rule.sourceUrl);
  const transfer=arrival?tiAirportBookedTransferHtml({boardType:"arrivals",bookingSegment:true,iata:leg.destination,date:tiAirportDate(arrival,endZone)}):"";
  if(!leg){
    const browse=steps.filter(([label])=>["Travel documents","Online check-in","At the airport","Boarding"].includes(label));
    return guideCard(t("Your journey"),routeChooser(x)+`<ol class="ti-flight-line">${browse.map(([label,,action])=>`<li><strong>${airLabel(label)}</strong>${action||(
      label==="Online check-in"?`<button type="button" class="ti-air-link" data-action="my-trips">${airLabel("My Trips")} ${icon("arrow")}</button>`:
      label==="At the airport"?`<button type="button" class="ti-air-link" data-action="flight-status">${airLabel("Flight status")} ${icon("arrow")}</button>`:airLabel("Check your boarding pass"))}</li>`).join("")}</ol>`+airLabel("Confirm times in your travel documents."));
  }
  const timeline=`<ol class="ti-flight-line">${steps.map(([label,value,action])=>`<li><strong>${airLabel(label)}</strong><span>${esc(value)}${action||""}</span></li>`).join("")}</ol>`;
  const footer=`<p class="ti-airline-muted">${airLabel("Times are local to each airport.")} ${href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${airLabel("Airline website")}</a>`:""}</p>`;
  return guideCard(t("Your journey"),timeline+footer+transfer);
}
function renderAirlineDetail(x){
  const name=airlineName(x),code=itemCode(x),logo=itemLogoUrl(x),leg=selectedFlight(x);
  const members=airlineMembers(x);
  const carrier=members.length>1?`<label>${airLabel("Operating airline")}<select id="tiOperatingAirline">${members.map(item=>`<option value="${esc(item.id)}"${item.id===x.id?" selected":""}>${esc(airlineName(item))} (${esc(itemCode(item))})</option>`).join("")}</select></label>`:"";
  const policy=k=>operatorPolicy(x,policyValue(x,k));
  const checkIn=airlineCheckIn(policy("checkInDeadline"));
  const before=flightTimeline(x,leg)+checkIn+airlineBoarding(policy("boarding"))+airlineLounges(policy("lounges"))+airlineDisclosure(t("Travel with children"),policy("childrenInfants"))+airlineDisclosure(t("Special assistance"),policy("specialAssistance"));

  const links=[["Airline website",x.website],["Contact airline",x.contactUrl],[airlinePublicText(x.loyaltyProgram)||"Loyalty program",x.loyaltyProgramUrl]];
  const seen=new Set();
  const external=`<div class="ti-airline-links">${links.map(([label,url])=>{
    const href=safeExternal(url);if(!href||seen.has(href))return "";seen.add(href);
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${airLabel(label)} ${icon("external")}</a>`;
  }).join("")}</div>`;
  const about=factsHtml([[t("Alliance"),airlinePublicText(x.alliance)],[t("Loyalty programme"),airlinePublicText(x.loyaltyProgram)],[t("Last reviewed"),x.lastReviewed]])+
    guideBodyHtml(x.quickFacts)+guideDisclosure(t("Hubs"),guideBodyHtml(x.hubs))+guideDisclosure(t("Sources"),guideBodyHtml(x.sourceLinks))+external;
  const booked=leg?guideCard(legLabel(leg),(leg.operatingCarrier?"":`<p>${airLabel("Check the operating airline on your ticket.")}</p>`)+factsHtml([[t("Operating airline"),leg.operatingName||leg.operatingCarrier||t("Check your booking")],
    [t("Cabin"),uniq(arr(leg.travelers).map(p=>p.cabin).filter(Boolean)).join(" · ")],[t("Fare"),leg.fareBrandName],[t("Aircraft"),leg.aircraft],[t("Terminal"),leg.originTerminal]])+
    (arr(leg.travelers).length?guideDisclosure(t("Your booked baggage"),tripTravelerBaggage(leg.travelers)):"")):"";
  const overview=booked+
    guideCard(t("Overview"),guideBodyHtml(x.overview)+guideBodyHtml(x.highlights))+guideDisclosure(t("Important information"),guideBodyHtml(x.importantInformation))+airlineRelated(x)+guideDisclosure(t("About the airline"),about);
  const cabinList=airlineCabins(policy("cabins"));
  const inFlight=`<button type="button" id="tiAirlineTab-aircraft" class="ti-cabin-entry" data-jump-air="aircraft">${icon("aircraft")}${airLabel("Aircraft & Walkaround")} ${icon("arrow")}</button>`+
    (cabinList?guideCard(t("Cabin classes"),cabinList):"")+guideDisclosure(t("Meals & drinks"),guideBodyHtml(policy("mealInfo")))+guideDisclosure("Wi-Fi",guideBodyHtml(policy("wifiInfo")))+guideDisclosure(t("Fare types"),guideBodyHtml(policy("ticketTypes")));
  const fleet=aircraftSummary(x);
  const aircraft=`<section id="tiSec-aircraft" class="ti-airline-aircraft" aria-label="${airLabel("Aircraft & Walkaround")}">
    <dialog id="tiWalkaroundApp" aria-label="${airLabel("Aircraft & Walkaround")}" data-website-design-protected="true">
      <div class="ti-app-window">
        <div class="ti-launch" role="status">
          <span>${esc(name)}</span><strong>Walkaround</strong>
          <div aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M22 12v1l-8 1-4 7H8l1-7H5l-2 2H2l1-4-1-4h1l2 2h4L8 3h2l4 7 8 1v1Z"/></svg></div>
          <p>${airLabel("Opening Walkaround…")}</p>
        </div>
        <div id="onboardReactRoot" class="ti-aircraft-host"></div>
        ${fleet.length?`<details class="ti-airline-disclosure" data-fleet-fallback><summary>${airLabel("Fleet list")}</summary><ul class="ti-airline-cabins">${fleet.map(model=>`<li><strong>${esc(model.name)}</strong>${model.count!==null?`<span> · ${esc(model.count)}</span>`:""}</li>`).join("")}</ul></details>`:""}
        <button type="button" class="ti-app-exit" aria-label="${airLabel("Close Walkaround")}"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-linecap="round" stroke-width="2"/></svg></button>
      </div>
    </dialog></section>`;
  const support=guideSupportHtml().replace("<details ","<details open ")+`<div class="ti-air-actions">${[["flight-status","Flight status"]].map(([id,key])=>`<button type="button" data-action="${id}">${airLabel(key)} ${icon("arrow")}</button>`).join("")}</div>`+
    [["Cancellations & delays","disruption"],["Damaged baggage","damagedBaggage"],["Delayed or lost baggage","lostBaggage"]].map(([label,key])=>guideDisclosure(t(label),guideBodyHtml(policy(key)))).join("")+external+guideDisclosure(t("Sources"),guideBodyHtml(x.sourceLinks));
  const tabs=[["overview","Your flight",overview],["baggage","Baggage & fares",airlineBaggage(x)],["before","Check-in & airport",before],["onboard","On board",inFlight],["support","Help",support]];
  const active=[...tabs.map(([id])=>id),"aircraft"].includes(STATE.activeAirlineTab)?STATE.activeAirlineTab:"overview";
  const hero=itemHeroUrl(x),root=$("tiDetailMount");
  root.innerHTML=`<div class="ti-airline-guide">
    <header class="ti-flight-header">${logo?themedInventoryLogo(x,logo,"ti-airline-logo"):""}
      <div><small>${airLabel("Airlines")} · ${esc(code)}</small><h1>${esc(name)}</h1>${carrier}</div>
      ${hero?`<img class="ti-flight-image" src="${esc(hero)}" alt="" referrerpolicy="no-referrer">`:""}
    </header>
    ${flightContextHtml(x)}
    <div class="ti-section-nav-wrap"><nav class="ti-section-nav" data-mode="airline-tabs" role="tablist" aria-label="${esc(name)}">${tabs.map(([id,label])=>`<button id="tiAirlineTab-${id}" class="ti-section-link" type="button" role="tab" data-main-tab data-airline-tab="${id}" aria-controls="tiAirlinePanel-${id}">${airLabel(label)}</button>`).join("")}</nav></div>
    ${[...tabs,["aircraft","",aircraft]].map(([id,,body])=>`<div id="tiAirlinePanel-${id}" class="ti-airline-panel" data-airline-panel="${id}" role="tabpanel" aria-labelledby="tiAirlineTab-${id==="aircraft"?"onboard":id}" hidden>${body}</div>`).join("")}
    ${guideLinkHtml(x)}
  </div>`;
  bindBaggageFares(root,x);
  root.querySelector("[data-air-route]")?.addEventListener("change",e=>{
    const r=arr(x.departureRules)[e.target.value];
    const href=safeExternal(r?.sourceUrl);
    root.querySelector("[data-route-times]").innerHTML=r?guideCard(t("Minutes before departure"),
      factsHtml([["Online check-in","online"],["At the airport","arrival"],["Bag drop closes","drop"],["Boarding","boarding"],["Gate closes","gate"]]
        .filter(([,k])=>r[k]>0).map(([label,k])=>[t(label),String(r[k])]))+(href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${airLabel("Airline website")}</a>`:"")):"";
  });
  root.querySelectorAll("[data-related-airport]").forEach(btn=>btn.onclick=()=>{
    const target=arr(DATA.airports).find(a=>itemCode(a)===btn.dataset.relatedAirport);
    if(target){
      const direction=leg?.destination===itemCode(target)?"arrivals":"departures";
      const index=STATE.airlineLeg;
      openDetail(normalizeContentItem(target,"airports"),btn,"overview",direction);
      if(leg)tiApplyBookedAirportFlight(STATE.activeDetail,direction,index);
    }
  });
  root.querySelectorAll("[data-jump-air]").forEach(btn=>btn.onclick=()=>{
    activateAirlineTab(btn.dataset.jumpAir,x,true,btn);
    if(btn.dataset.jumpAir!=="aircraft")root.querySelector('[role="tab"][aria-selected="true"]')?.focus({preventScroll:true});
  });
  root.querySelector("[data-choose-trip]").onclick=()=>{
    closeDetail();if(!STATE.tripOpen)requestTripInformation();
    $("tiTripToggle").focus({preventScroll:true});
    requestAnimationFrame(()=>$("tiTripToggle").scrollIntoView({behavior:movement(),block:"start"}));
  };
  $("tiChooseFlight")?.addEventListener("change",event=>{
    if(event.target.value==="")openDetail(x,event.target,"overview");
    else openAirlineLeg(Number(event.target.value),event.target,active);
    $("tiChooseFlight")?.focus({preventScroll:true});
  });
  $("tiOperatingAirline")?.addEventListener("change",event=>{
    const selected=members.find(item=>String(item.id)===event.target.value);
    if(!selected)return;
    STATE.airlineLeg=null;STATE.airlineFare=null;
    STATE.activeDetail=normalizeContentItem(selected,"airlines");
    renderDetail(STATE.activeDetail);
    $("tiOperatingAirline")?.focus();
  });
  clearTimeout(STATE.offerTimer);
  const offer=root.querySelector("[data-expires]");
  if(offer){
    const expired=()=>Date.now()>=Number(offer.dataset.expires);
    offer.onclick=e=>{if(expired()){e.stopPropagation();offer.remove()}};
    STATE.offerTimer=setTimeout(()=>offer.remove(),Math.max(0,Number(offer.dataset.expires)-Date.now()));
  }
  bindDetailInteractions(x);
  activateAirlineTab(active,x,false);
}


const PRODUCT_TOPICS={
  hotels:{primary:"Stay details",sections:[
    ["rooms","Room types"],["facilities","Facilities"],["board","Meals & board"],["policies","Hotel policies"],["facts","Property facts"],["included","Included"],["notincluded","Not included"],["important","Before you arrive"],["highlights","Highlights"]
  ]},
  transfers:{primary:"Pickup & drop-off",sections:[
    ["transferdetails","Vehicle & journey details"],["important","Before pickup"],["included","Included"],["notincluded","Not included"],["highlights","Highlights"]
  ]},
  tours:{primary:"When & where",sections:[
    ["itinerary","Itinerary"],["practical","Before you go"],["included","Included"],["notincluded","Not included"],["important","Important information"],["highlights","Highlights"]
  ]},
  activities:{primary:"When & where",sections:[
    ["practical","Before you go"],["included","Included"],["notincluded","Not included"],["important","Important information"],["highlights","Highlights"]
  ]},
  tickets:{primary:"Venue & entry",sections:[
    ["practical","Restrictions & access"],["important","Ticket & voucher information"],["included","Included"],["notincluded","Not included"],["highlights","Highlights"]
  ]}
};
function walkFold(item){
  const views=placeViews(item);
  if(!views.length)return "";
  return `<details class="ti-guide-fold ti-place-tour"><summary>
    <img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(safeExternal(views[0].image))}">
    <span><strong>Walkaround</strong><small>${esc(t("Explore views"))} · ${views.length}</small></span>${icon("panorama")}</summary>
    <div data-guide-camera>${views.map(v=>`<figure><img loading="lazy" alt="${esc(v.title)}" src="${esc(safeExternal(v.image))}"><figcaption>${esc(v.caption||v.title)}</figcaption></figure>`).join("")}</div></details>`;
}
function loadPlaceCamera(){
  const host=$("tiDetailMount").querySelector(".ti-place-tour[open] [data-guide-camera]");
  const x=STATE.activeDetail;
  if(host&&arr(x?.guideWalk).length)window.SKANDIOnboardReact?.mountGuide?.(host,x.guideWalk,itemTitle(x),t);
}
window.addEventListener("SKANDI_ONBOARD_REACT_READY",loadPlaceCamera);
function renderOtherGuide(x){
  const kind=x._library;
  const layout=PRODUCT_TOPICS[kind];
  const fields=Object.entries(obj(parseStructuredValue(x.sections)));
  const known=new Map(fields.filter(([id])=>id).map(([id,value])=>[lower(id).replace(/[^a-z0-9]/g,""),value]));
  const body=x.body||x.description||x.information||x.summary||x.excerpt;
  const introduction=guideBodyHtml(body);
  const facts=[];
  const consumeFacts=(section,choose)=>{
    const value=obj(parseStructuredValue(known.get(section)));
    const map=obj(parseStructuredValue(value.body));
    const left={};
    for(const [key,value] of Object.entries(map)){
      if(choose.includes(key))facts.push([key,value]);
      else left[key]=value;
    }
    if(Object.keys(map).length)known.set(section,{...value,body:left});
  };
  if(kind==="hotels"){
    facts.push(["Address",x.address],["Official star rating",num(x.starRating)>0?`${x.starRating} stars`:""]);
    consumeFacts("policies",["Check-in","Check-out"]);
  }else if(kind==="transfers"){
    facts.push(["Pickup",x.fromLocation],["Drop-off",x.toLocation]);
    consumeFacts("transferdetails",["Meeting point","Meeting instructions","Terminal","Arrival hall","Airport exit","Waiting area"]);
    if(!facts.some(([label,value])=>label==="Meeting point"&&value))facts.push(["Meeting point",x.meetingPoint]);
    const transfer=obj(parseStructuredValue(known.get("transferdetails")));
    const stored=obj(parseStructuredValue(transfer.body));
    const {
      "Minimum journey time (minutes)":minimum,
      "Maximum journey time (minutes)":maximum,
      "Published minimum minutes":legacyMin,
      "Published maximum minutes":legacyMax,
      ...extra
    }=stored;
    const min=num(minimum??legacyMin),max=num(maximum??legacyMax);
    const duration=min>0&&max>min?`${min}–${max} min`:min>0?`${min} min`:max>0?`Up to ${max} min`:"";
    facts.push(["Estimated journey time",x.durationText||duration]);
    if(Object.keys(stored).length)known.set("transferdetails",{...transfer,body:extra});
  }else if(layout){
    facts.push(["Meeting point",x.meetingPoint],["Duration",x.durationText]);
    consumeFacts("practical",["Venue","Start location","Languages"]);
    const practical=obj(parseStructuredValue(known.get("practical")));
    const practicalBody=obj(parseStructuredValue(practical.body));
    if(Object.keys(practicalBody).length){
      const {"Meeting point":meeting,Duration:duration,"Duration minutes":minutes,...rest}=practicalBody;
      if(!x.meetingPoint&&meeting)facts.push(["Meeting point",meeting]);
      if(!x.durationText&&(duration||minutes))facts.push(["Duration",duration||`${minutes} min`]);
      known.set("practical",{...practical,body:rest});
    }
  }
  const sections=[];
  for(const [key,title] of layout?.sections||[]){
    const value=known.get(key);
    sections.push(toGuideSection(key,title,value));
    known.delete(key);
  }
  for(const [id,value] of known){
    const title=formatTextValue(obj(value).title)||human(id);
    if(!isSpecialAssistanceContent({title,category:id}))sections.push(toGuideSection(id,title,value));
  }
  const quick=factsHtml(facts);
  const intro=introduction||x.bullets?.length?guideCard(t(layout?(quick?"About":"Guide"):"Answer"),introduction+guideBodyHtml(normalizeBullets(x.bullets))):"";
  const topics=sections.filter(Boolean);
  const remaining=topics.map(section=>guideSectionHtml({...section,title:t(section.title)})).join("");
  const jump=topics.length>1?`<nav class="ti-topic-nav" aria-label="${esc(t("Guide sections"))}">
    ${topics.map((topic,index)=>`<button type="button" data-guide-jump="${index}">${esc(t(topic.title))} ${icon("arrow")}</button>`).join("")}
    <button type="button" data-guide-all>${esc(t("Expand all"))}</button></nav>`:"";
  const baggageLink=travelTopicId(x)==="baggage"
    ?'<button class="ti-btn ti-btn-quiet" type="button" data-detail-action="compare-baggage">Compare baggage allowances</button>':"";
  const content=jump+(layout?guideCard(t(layout.primary),quick):"")+walkFold(x)+intro+(kind==="hotels"?tripTransferGuideHtml(x):"")+remaining+baggageLink;
  $("tiDetailMount").innerHTML=`<div class="ti-guide ti-reading" data-guide-kind="${esc(kind)}">
    ${guideHeaderHtml(x,{instrument:`<span class="ti-reading-type">${icon(libraryDef(kind)?.icon||"help")} ${esc(libraryLabel(kind))}</span>`,subtitle:uniq([x.city,x.country].map(text).filter(Boolean)).join(" · "),showGuide:kind==="hotels"})}
    <div class="ti-guide-stack">${content||'<p class="ti-guide-empty">There are no published details for this guide. Contact SKANDI for help with your booking.</p>'}${topicReferencePicker(x)}</div>
    ${guideSupportHtml()}
  </div>`;
  const root=$("tiDetailMount"),folds=[...root.querySelectorAll(".ti-reading .ti-guide-stack > details[data-guide-section]")];
  const expand=root.querySelector("[data-guide-all]");
  if(expand){
    const sync=()=>{expand.textContent=t(folds.every(f=>f.open)?"Collapse all":"Expand all")};
    folds.forEach(fold=>fold.addEventListener("toggle",sync));
    root.querySelectorAll("[data-guide-jump]").forEach(button=>button.onclick=()=>{
      const fold=folds[Number(button.dataset.guideJump)];
      if(!fold)return;
      fold.open=true;
      fold.querySelector("summary").focus({preventScroll:true});
      fold.scrollIntoView({block:"start",behavior:movement()});
    });
    expand.onclick=()=>{
      const open=folds.some(fold=>!fold.open);
      folds.forEach(fold=>{fold.open=open});
      sync();
    };
  }
  bindDetailInteractions(x);
}

function renderDetail(x){
  releaseCameras();
  if(x?._library==="airports"){renderAirportDetail(x);return;}
  if(x?._library==="airlines"){renderAirlineDetail(x);return;}
  renderOtherGuide(x);
}

function bindDetailInteractions(x){
  const root=$("tiDetailMount");if(!root)return;
  refreshKeep();
  bindTopicReference(x,root);
  root.querySelector(".ti-place-tour")?.addEventListener("toggle",loadPlaceCamera);
  root.querySelector(".ti-place-tour summary img")?.addEventListener("error",event=>{event.target.hidden=true});
  root.querySelectorAll("[data-airline-tab]").forEach(btn=>{
    btn.addEventListener("click",()=>activateAirlineTab(btn.dataset.airlineTab,x,true));
    btn.addEventListener("keydown",event=>{if(event.key!=="ArrowRight"&&event.key!=="ArrowLeft"&&event.key!=="Home"&&event.key!=="End")return;const tabs=[...root.querySelectorAll("[data-main-tab]")];if(!tabs.length)return;event.preventDefault();const index=tabs.indexOf(btn);const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;tabs[next].focus();activateAirlineTab(tabs[next].dataset.airlineTab,x,false)})
  });
  root.querySelectorAll("[data-detail-action]").forEach(btn=>btn.addEventListener("click",()=>{const action=btn.dataset.detailAction;if(action==="alexandra")post("TRAVEL_INFO_OPEN_ALEXANDRA",{context:{title:itemTitle(x),library:x._library||"",code:itemCode(x),tab:x._library==="airlines"?STATE.activeAirlineTab:STATE.activeAirportTab}});else openAction(action)}));
  root.querySelector(".ti-guide-share input")?.addEventListener("focus",event=>event.target.select());
  root.querySelectorAll("[data-detail-path]").forEach(btn=>btn.addEventListener("click",()=>{
    const path=btn.dataset.detailPath;
    if(!safeInternal(path))return;
    if(path.startsWith("/travel-info?")){
      const params=new URLSearchParams(path.split("?")[1]);
      const section=params.get("section"),id=params.get("item");
      const related=libraryDef(section)&&id&&arr(DATA[section]).find(row=>[row.id,row.slug].includes(id));
      if(related){openDetail(normalizeContentItem(related,section),btn);return}
    }
    post("TRAVEL_INFO_NAVIGATE",{path});
  }));
}

function openOverlay(mode,title,subtitle,bodyHtml,focusSelector=""){STATE.overlayMode=mode;STATE.overlayReturnFocus=document.activeElement;$("tiSheetKicker").textContent="Travel Info";$("tiSheetTitle").textContent=title;$("tiSheetSubtitle").textContent=subtitle||"";$("tiSheetBody").innerHTML=bodyHtml;hydrateStaticIcons($("tiSheetBody"));$("tiOverlay").dataset.mode=mode;$("tiOverlay").dataset.open="true";$("tiOverlay").setAttribute("aria-hidden","false");document.documentElement.classList.add("ti-lock");bindOverlay(mode);requestAnimationFrame(()=>{const target=focusSelector?$("tiSheetBody").querySelector(focusSelector):$("tiSheetBody").querySelector("input,select,textarea,button");target?.focus()})}
function closeOverlay(){$("tiOverlay").dataset.open="false";$("tiOverlay").setAttribute("aria-hidden","true");document.documentElement.classList.remove("ti-lock");const target=STATE.overlayReturnFocus;if(target&&target.isConnected)target.focus({preventScroll:true});STATE.overlayMode=""}
function requirementsPanelHtml(){return`<div class="ti-form-grid"><div class="ti-field"><label for="tiPassportCountry">Passport nationality</label><input id="tiPassportCountry" autocomplete="country-name" placeholder="Country"></div><div class="ti-field"><label for="tiFromCountry">From</label><input id="tiFromCountry" autocomplete="off" placeholder="Country"></div><div class="ti-field"><label for="tiTransitCountry">Transit</label><input id="tiTransitCountry" autocomplete="off" placeholder="Optional"></div><div class="ti-field"><label for="tiToCountry">To</label><input id="tiToCountry" autocomplete="off" placeholder="Country"></div></div><div class="ti-sheet-actions"><button id="tiRequirementSubmit" class="ti-btn ti-btn-primary" type="button">Check requirements ${icon("arrow")}</button></div><div id="tiRequirementResult" class="ti-message-box" aria-live="polite">Enter your passport nationality and destination to check the current travel-requirements information. Always verify final entry rules with official authorities.</div><div class="ti-sheet-actions"><button id="tiPassportGuide" class="ti-btn ti-btn-light" type="button">Passport & visa guide ${icon("arrow")}</button></div>`}
function supportPanelHtml(){return`<div class="ti-form-grid"><div class="ti-field"><label for="tiSupportName">Name</label><input id="tiSupportName" autocomplete="name"></div><div class="ti-field"><label for="tiSupportEmail">Email</label><input id="tiSupportEmail" type="email" autocomplete="email"></div><div class="ti-field"><label for="tiSupportRef">Booking reference</label><input id="tiSupportRef" autocomplete="off"></div><div class="ti-field"><label for="tiSupportCategory">Category</label><select id="tiSupportCategory"><option>General</option><option>Before travel</option><option>Baggage</option><option>Airport</option><option>Airline</option><option>Hotel</option><option>Transfer</option><option>Tour / Activity</option><option>Ticket / Voucher</option><option>Booking</option></select></div><div class="ti-field ti-full"><label for="tiSupportMessage">Message</label><textarea id="tiSupportMessage"></textarea></div></div><div class="ti-sheet-actions"><button id="tiSupportSend" class="ti-btn ti-btn-primary" type="button">Send request ${icon("message")}</button></div><div id="tiSupportResult" class="ti-message-box" hidden aria-live="polite"></div>`}
/* Airline baggage finder. Reads only the public airline payload already supplied to Travel Info. */
function tiBagEntries(airline) {
  const bag=obj(operatorPolicy(airline,airline?.baggage));
  return bag.mode==="structured" ? arr(bag.cabins).flatMap(cabin =>
    arr(cabin.fares).map(fare => ({
      cabin:text(cabin.travelClass||cabin.cabinType), name:text(fare.name),
      description:text(fare.description), family:text(fare.family), limits:obj(fare.limits), underSeatBag:text(fare.underSeatBag),
      overheadCarryOn:text(fare.overheadCarryOn), checkedBag:text(fare.checkedBag)
    }))
  ) : [];
}
function tiBagSearchRows(airlines, query, cabin, type) {
  const term=lower(query), classKey=lower(cabin);
  const exact=term&&arr(airlines).filter(a=>[itemCode(a),a.icaoCode].some(code=>lower(code)===term));
  return (exact.length?exact:arr(airlines)).map(airline=>{
    const all=tiBagEntries(airline), bag=obj(airline?.baggage);
    const narrative=airlinePublicText(operatorPolicy(airline,bag.mode==="narrative"?bag.text||airline.baggageAllowance:airline.baggageAllowance));
    const identity=lower([airlineName(airline),itemCode(airline),airline.icaoCode,airline.shortName].filter(Boolean).join(" "));
    const matched=all.filter(fare=>{
      if(classKey && lower(fare.cabin)!==classKey)return false;
      if(type && !fare[type])return false;
      const content=lower([fare.cabin,fare.name,fare.description,fare.underSeatBag,fare.overheadCarryOn,fare.checkedBag].join(" "));
      return !term||identity.includes(term)||content.includes(term)
    });
    const narrativeMatches=Boolean(narrative && (!term||identity.includes(term)||lower(narrative).includes(term)));
    const unknownMatches=!all.length&&!narrative&&!classKey&&!type&&(!term||identity.includes(term));
    return {airline, matched, narrative:narrativeMatches?narrative:"", unknown:unknownMatches};
  }).filter(row=>row.matched.length || ((!classKey&&!type)&&row.narrative) || row.unknown)
    .sort((a,b)=>itemTitle(a.airline).localeCompare(itemTitle(b.airline)));
}
function tiBagFareHtml(fare,type) {
  const fields=[["Under-seat bag",fare.underSeatBag,"underSeatBag"],["Cabin bag",fare.overheadCarryOn,"overheadCarryOn"],["Checked bag",fare.checkedBag,"checkedBag"]];
  const facts=fields.filter(([,value,key])=>!type||key===type).map(([label,value])=>
    `<div class="ti-bag-result-fact"><dt>${esc(label)}</dt><dd>${esc(value||t("Check your booking"))}</dd></div>`).join("");
  return `<article class="ti-bag-fare"><div class="ti-bag-fare-head"><strong>${esc(fare.name||"Fare information")}</strong>${fare.cabin?`<span>${esc(fare.cabin)}</span>`:""}</div>${fare.description?`<p>${esc(fare.description)}</p>`:""}<dl>${facts}</dl></article>`;
}
function tiRenderBaggageFinder() {
  const search=$("tiBagSearch"),cabin=$("tiBagCabin"),type=$("tiBagType"),list=$("tiBagResults"),count=$("tiBagCount");
  if(!search||!cabin||!type||!list||!count)return;
  const rows=tiBagSearchRows(DATA.airlines,search.value,cabin.value,type.value);
  const total=arr(DATA.airlines).length;
  count.textContent=STATE.dataState==="loading"&&!total?"Loading airline information…":STATE.dataState==="error"&&!total?"Airline information could not be loaded. Try again from Travel Info.":`${rows.length} of ${total} published airline records`;
  if(!rows.length){list.innerHTML=`<div class="ti-bag-empty">${STATE.dataState==="loading"&&!total?"Airline information is loading.":STATE.dataState==="error"&&!total?"Airline information is unavailable.":"No airlines match these filters."}</div>`;return}
  list.innerHTML=rows.map(({airline,matched,narrative})=>{
    const name=airlineName(airline),code=itemCode(airline),website=safeExternal(airline.website),logo=itemLogoUrl(airline);
    const guidance=matched.length?matched.map(fare=>tiBagFareHtml(fare,type.value)).join(""):narrative?`<p class="ti-bag-narrative">${esc(narrative)}</p>`:`<button type="button" class="ti-air-link" data-action="my-trips">${airLabel("My Trips")} ${icon("arrow")}</button>`;
    return `<details class="ti-bag-airline"><summary><span class="ti-bag-logo">${logo?themedInventoryLogo(airline,logo):esc((code||name).slice(0,3).toUpperCase())}</span><span class="ti-bag-name"><strong>${esc(name)}</strong><small>${esc(code)}</small></span><span class="ti-bag-summary-label">${matched.length?"Fare details":narrative?"General guidance":airLabel("Check your booking")}</span></summary><div class="ti-bag-airline-body">${guidance}${website?`<a class="ti-bag-official" href="${esc(website)}" target="_blank" rel="noopener noreferrer">Visit airline website ↗</a>`:""}</div></details>`
  }).join("");
  list.querySelectorAll(".ti-bag-airline").forEach((row,i)=>{
    const airline=rows[i].airline;
    const btn=document.createElement("button");
    btn.type="button";btn.className="ti-air-link";btn.textContent=t("Baggage & fares");
    btn.onclick=()=>{closeOverlay();openDetail(normalizeContentItem(airline,"airlines"),document.activeElement,"baggage")};
    row.append(btn);
  });
}
function tiUpdateBaggageCabins() {
  const select=$("tiBagCabin");if(!select)return;const previous=select.value;
  const cabins=uniq(arr(DATA.airlines).flatMap(tiBagEntries).map(entry=>entry.cabin)).sort((a,b)=>a.localeCompare(b));
  select.innerHTML='<option value="">All cabin classes</option>'+cabins.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
  if(cabins.includes(previous))select.value=previous;
}
function tiOpenBaggageFinder() {
  openOverlay("baggage","Airline baggage information","Browse published guidance by airline, cabin and bag type.",`
    <div class="ti-bag-intro"><strong>Find the allowance for your trip</strong><p>Allowances can vary by fare, route and operating airline. Check your booking and the airline's current rules before travel.</p></div>
    <div class="ti-bag-controls"><label>Airline, code or fare<input type="search" id="tiBagSearch" autocomplete="off" placeholder="Search airlines or baggage details"></label><label>Cabin class<select id="tiBagCabin"><option value="">All cabin classes</option></select></label><label>Bag type<select id="tiBagType"><option value="">All bag types</option><option value="underSeatBag">Under-seat bag</option><option value="overheadCarryOn">Cabin bag</option><option value="checkedBag">Checked bag</option></select></label></div>
    <div class="ti-bag-toolbar"><span id="tiBagCount" role="status" aria-live="polite"></span><button type="button" id="tiBagClear">Clear filters</button></div><div id="tiBagResults" class="ti-bag-results"></div>
    <p class="ti-bag-footnote">Only published SKANDI airline records are shown. General guidance cannot be filtered by cabin or bag type.</p>`,"#tiBagSearch");
  tiUpdateBaggageCabins();
  ["tiBagSearch","tiBagCabin","tiBagType"].forEach(id=>$(id)?.addEventListener(id==="tiBagSearch"?"input":"change",tiRenderBaggageFinder));
  $("tiBagClear")?.addEventListener("click",()=>{$("tiBagSearch").value="";$("tiBagCabin").value="";$("tiBagType").value="";tiRenderBaggageFinder();$("tiBagSearch").focus()});
  tiRenderBaggageFinder();
}

function openAction(action){
  if(["baggage","check-in"].includes(action)&&STATE.planIndex!==null){
    const leg=flightLegs()[STATE.planIndex];
    if(leg?.operatingCarrier&&arr(DATA.airlines).some(a=>itemCode(a)===leg.operatingCarrier)){
      openAirlineLeg(STATE.planIndex,document.activeElement,action==="baggage"?"baggage":"before");return;
    }
  }
  if(action==="my-trips")post("TRAVEL_INFO_OPEN_MY_TRIPS",{});
  else if(action==="check-in"){const guide=publicHelpTopics().find(item=>travelTopicId(item)==="check-in");if(guide)openDetail(normalizeContentItem(guide,"faq"));else setLibrary("airlines",true);}
  else if(action==="flight-status")post("TRAVEL_INFO_NAVIGATE",{path:"/travel-info/flight-status"});
  else if(action==="baggage"){
    tiOpenBaggageFinder();
  }
  else if(action==="compare-baggage")tiOpenBaggageFinder();
  else if(action==="assistance")post("TRAVEL_INFO_NAVIGATE",{path:"/travel-info/special-assistance"});
  else if(action==="requirements")openOverlay("requirements","Travel requirements","Check passport and entry guidance before departure.",requirementsPanelHtml(),"#tiPassportCountry");
  else if(action==="support")openOverlay("support","Contact Travel Support","Send an itinerary or travel-information question to SKANDI.",supportPanelHtml(),"#tiSupportName");
  else if(action==="insurance")post("TRAVEL_INFO_OPEN_INSURANCE",{});
  else if(action==="airlines"||action==="airports")setLibrary(action,true);
  else if(action==="alexandra")post("TRAVEL_INFO_OPEN_ALEXANDRA",STATE.activeDetail?{context:{title:itemTitle(STATE.activeDetail),library:STATE.activeDetail._library||""}}:{});
}
function bindOverlay(mode){
  if(mode==="requirements"){$("tiRequirementSubmit")?.addEventListener("click",submitRequirements);$("tiPassportGuide")?.addEventListener("click",()=>post("TRAVEL_INFO_OPEN_PASSPORT_VISA",{}))}
  if(mode==="support")$("tiSupportSend")?.addEventListener("click",submitSupport)
}
function submitRequirements(){
  if(STATE.requirementsPending)return;const nationality=text($("tiPassportCountry")?.value),origin=text($("tiFromCountry")?.value),transit=text($("tiTransitCountry")?.value),destination=text($("tiToCountry")?.value),out=$("tiRequirementResult"),btn=$("tiRequirementSubmit");
  if(!nationality||!destination){out.dataset.tone="error";out.textContent="Enter at least passport nationality and destination.";return}
  STATE.requirementsPending=true;btn.disabled=true;out.dataset.tone="";out.textContent="Checking current travel requirements…";
  post("TRAVEL_INFO_REQUIREMENTS_SEARCH",{nationality,origin,transit,destination,documentType:"PASSPORT",language:STATE.language})
}
function renderRequirementResult(payload){
  const host=$("tiRequirementResult");if(!host)return;const p=obj(payload),fields=Array.isArray(p.fields)?p.fields:Object.entries(obj(p.fields)).map(([key,value])=>({key,label:human(key),value})),guidance=arr(p.guidance),notices=arr(p.notices);const chunks=[];
  if(formatTextValue(p.summary))chunks.push(`<div class="ti-requirement-group"><h4>Travel requirements</h4><p>${esc(formatTextValue(p.summary))}</p></div>`);
  if(fields.length)chunks.push(`<div class="ti-requirement-group"><h4>Entry information</h4>${fields.map(f=>`<div class="ti-requirement-field"><b>${esc(f.label||human(f.key||"Requirement"))}</b><span>${esc(formatTextValue(f.value)||text(f.value))}</span></div>`).join("")}</div>`);
  guidance.forEach(g=>chunks.push(`<div class="ti-requirement-group"><h4>${esc(formatTextValue(g.title??g.country??g.category)||"Guidance")}</h4><p>${esc(formatTextValue(g.body??g.description??g.summary))}</p></div>`));
  if(notices.length)chunks.push(`<div class="ti-requirement-group"><h4>Important information</h4>${notices.map(n=>`<p style="margin-bottom:7px">${esc(formatTextValue(typeof n==="string"?n:(n.message??n.title??n.body)))}</p>`).join("")}</div>`);
  chunks.push(`<div class="ti-requirement-group"><h4>Before you travel</h4><p>Entry and transit rules can change. Confirm the final requirements with the relevant official authorities before departure.</p></div>`);
  host.dataset.tone="";host.innerHTML=chunks.join("")
}
function submitSupport(){
  if(STATE.supportPending)return;const name=text($("tiSupportName")?.value),email=text($("tiSupportEmail")?.value),message=text($("tiSupportMessage")?.value),out=$("tiSupportResult"),btn=$("tiSupportSend");out.hidden=false;
  if(!name||!email||!message){out.dataset.tone="error";out.textContent="Enter your name, email and message before sending.";return}
  STATE.supportPending=true;btn.disabled=true;out.dataset.tone="";out.textContent="Sending your request…";post("TRAVEL_SUPPORT_REQUEST",{name,email,bookingReference:text($("tiSupportRef")?.value),category:text($("tiSupportCategory")?.value),message})
}

function aircraftKey(x){return text(x?.id||x?.iataCode||x?.code)}
// Open synchronously on either entry point, including while the first bundle is in flight.
function launchWalkaround(x,trigger){
  const app=$("tiWalkaroundApp"),host=$("onboardReactRoot");
  if(!app||!host||STATE.walkaround)return;
  const frame=app.querySelector(".ti-app-window"),exit=app.querySelector(".ti-app-exit");
  const session=STATE.walkaround={app,frame,host,trigger,
    directory:!trigger&&STATE.detailReturnFocus?.dataset.topic==="aircraft",
    start(){
      session.started=performance.now();
      app.dataset.starting="true";
      host.inert=true;
      exit.focus({preventScroll:true});
      requestAircraft(x);
    },
    ready(){
      if(STATE.walkaround!==session||app.dataset.starting!=="true"||session.reveal)return;
      const delay=matchMedia("(prefers-reduced-motion: reduce)").matches?0:Math.max(0,800-performance.now()+session.started);
      session.reveal=setTimeout(()=>{
        session.reveal=null;
        if(STATE.walkaround!==session)return;
        app.dataset.starting="false";
        host.inert=false;
        host.querySelector(".ti-walkaround-frame,button,select")?.focus({preventScroll:true});
      },delay);
    }
  };
  app.oncancel=event=>{event.preventDefault();endWalkaround()};
  exit.onclick=()=>endWalkaround();
  if(app.showModal)app.showModal();
  else app.setAttribute("open","");
  session.start();
}
function endWalkaround(restore=true){
  const session=STATE.walkaround;
  if(!session)return;
  STATE.walkaround=null;
  const {app,host,frame,trigger}=session;
  clearTimeout(session.reveal);
  clearTimeout(session.fallback);
  if(window.__SKANDI_ONBOARD_PENDING__?.host===host)delete window.__SKANDI_ONBOARD_PENDING__;
  if(document.fullscreenElement===frame)document.exitFullscreen().catch(()=>{});
  window.SKANDIOnboardReact?.unmount(host);
  host.replaceChildren();
  app.oncancel=null;
  app.querySelector(".ti-app-exit").onclick=null;
  if(app.close)app.close();
  else app.removeAttribute("open");
  if(!restore||!app.isConnected)return;
  if(session.directory){
    STATE.lastGuideTabs.delete(STATE.activeDetail._library+":"+aircraftKey(STATE.activeDetail));
    closeDetail();return;
  }
  activateAirlineTab(trigger?.closest("[data-airline-panel]")?.dataset.airlinePanel||"onboard",STATE.activeDetail,false);
  (trigger||$("tiAirlineTab-aircraft"))?.focus();
}
function requestAircraft(x){
  const key=aircraftKey(x),host=$("onboardReactRoot");
  if(!host)return;
  if(!key){renderFleet({});return}
  if(STATE.aircraftBundles.has(key)){renderFleet(STATE.aircraftBundles.get(key));return}
  host.replaceChildren();
  if(STATE.aircraftPending.has(key))return;
  const requestId=`walkaround-${++STATE.aircraftRequestSerial}`;
  const timer=setTimeout(()=>finishAircraftRequest({airlineKey:key,requestId},true),20000);
  STATE.aircraftPending.set(key,{requestId,timer});
  post("TRAVEL_INFO_REQUEST_AIRCRAFT",{airlineId:x.id,airlineCode:x.iataCode,airlineKey:key,requestId});
}
function finishAircraftRequest(payload,failed=false){
  const key=text(payload.airlineKey),pending=STATE.aircraftPending.get(key);
  if(!pending||pending.requestId!==payload.requestId)return;
  clearTimeout(pending.timer);
  STATE.aircraftPending.delete(key);
  if(!failed)STATE.aircraftBundles.set(key,payload);
  if(!STATE.walkaround||key!==aircraftKey(STATE.activeDetail)||STATE.activeDetail?._library!=="airlines")return;
  if(!failed){renderFleet(payload);return}
  const host=$("onboardReactRoot");
  if(!host)return;
  host.innerHTML=`<div class="ti-airline-card"><p role="status">${airLabel("The walkaround could not be loaded.")}</p><button type="button" class="ti-btn ti-btn-light">${airLabel("Try again")}</button></div>`;
  host.querySelector("button").addEventListener("click",STATE.walkaround.start,{once:true});
  STATE.walkaround.ready();
}
function renderFleetFallback(bundle,host){
  const aircraft=arr(bundle.aircraft),cabins=arr(bundle.cabins);if(!aircraft.length){host.innerHTML=`<div class="ti-fleet-fallback"><h3>Aircraft information</h3><p>No published aircraft information is currently available for this airline.</p></div>`;return}
  host.innerHTML=`<div class="ti-fleet-fallback"><h3>Aircraft & cabin information</h3><p>The interactive cabin explorer is temporarily unavailable, but the published aircraft information is still available below.</p><div class="ti-fallback-aircraft-list">${aircraft.map(a=>{const id=text(a.id),cs=cabins.filter(c=>text(c.aircraft_id||c.aircraftId)===id);return`<article class="ti-fallback-aircraft"><strong>${esc(a.display_title||a.displayTitle||a.aircraft_name||a.aircraftName||a.aircraft_code||a.aircraftCode||"Aircraft")}</strong><span>${esc([a.aircraft_code||a.aircraftCode,a.manufacturer,a.family,a.total_seats||a.totalSeats?`${a.total_seats||a.totalSeats} seats`:""].filter(Boolean).join(" · "))}</span>${cs.length?`<div class="ti-fallback-cabins">${cs.map(c=>`<i>${esc(c.cabin_name||c.cabinName||c.cabin_code||c.cabinCode||"Cabin")}</i>`).join("")}</div>`:""}</article>`}).join("")}</div></div>`
}
function aircraftSummary(x){return arr(parseStructuredValue(x.fleetSummary)).map(a=>({name:formatTextValue(a?.aircraft||a?.aircraftName||a?.name||a?.title||(typeof a==="string"?a:"")),count:typeof a?.count==="number"?a.count:null})).filter(a=>a.name);}
function renderFleet(bundle){
  const session=STATE.walkaround;
  if(!session)return;
  const {host}=session;
  const context=selectedFlight(STATE.activeDetail),leg=context?.operatingCarrier?context:null;
  const cabins=uniq(arr(leg?.travelers).map(p=>p.cabin).filter(Boolean));
  const airline={...STATE.activeDetail,session,fleet:aircraftSummary(STATE.activeDetail),bookedModel:leg?.aircraft,bookedCabin:cabins.length===1&&leg.travelers.every(p=>p.cabin)?cabins[0]:"",translate:t};
  if(window.SKANDIOnboardReact?.mount){window.SKANDIOnboardReact.mount(host,bundle||{},airline);return}
  window.__SKANDI_ONBOARD_PENDING__={host,bundle:bundle||{},airline};
  host.innerHTML=`<div class="ti-aircraft-skeleton"><div class="ti-skeleton-lines"><i></i><i></i><i></i></div></div>`;
  session.fallback=setTimeout(()=>{
    if(session!==STATE.walkaround||!host.isConnected||window.SKANDIOnboardReact?.mount)return;
    renderFleetFallback(bundle||{},host);
    session.ready();
  },5000);
}
window.addEventListener("SKANDI_ONBOARD_REACT_READY",()=>{const p=window.__SKANDI_ONBOARD_PENDING__;delete window.__SKANDI_ONBOARD_PENDING__;if(!p)return;const host=p.host;if(host?.isConnected&&window.SKANDIOnboardReact?.mount)window.SKANDIOnboardReact.mount(host,p.bundle,p.airline)});

function weatherKey(x){return text(x.id||x.code||x.iata||itemTitle(x))}
function requestWeather(x){const key=weatherKey(x);if(STATE.weatherCache.has(key)){renderWeatherForDetail(STATE.weatherCache.get(key));return}if(STATE.weatherPending.has(key))return;STATE.weatherPending.add(key);post("TRAVEL_INFO_WEATHER_REQUEST",{locations:[{id:x.id||x.code||x.iata,title:itemTitle(x),latitude:Number(x.latitude),longitude:Number(x.longitude)}]})}
function renderWeatherForDetail(w){
  const host=$("tiWeatherInline");if(!host)return;if(!w||w.ok!==true){host.dataset.visible="false";return}const temp=num(w.tempC);$("tiWeatherValue").textContent=temp!==null?`${Math.round(temp)}°C`:text(w.temperature||"Current weather");$("tiWeatherDescription").textContent=formatTextValue(w.description??w.condition);host.dataset.visible="true"
}


function refreshAirlineContext(){
  if(STATE.activeLibrary==="airlines")renderDirectory();
  if(STATE.airlineLeg!==null&&!flightLegs()[STATE.airlineLeg]){
    STATE.airlineLeg=null;STATE.airlineFare=null;
    if(STATE.activeDetail?._library==="airlines")renderDetail(STATE.activeDetail);
  }
}
function clearTripPanel(){
  resetPlan();
  const personalized=Boolean(STATE.tripDetail);
  if(STATE.tripRequest?.timer)clearTimeout(STATE.tripRequest.timer);
  STATE.tripOpen=false;STATE.tripState="idle";STATE.tripList=[];STATE.tripDetail=null;STATE.tripSelection="";STATE.tripRequest=null;
  refreshAirlineContext();
  for(const [boardType,lookup] of Object.entries(STATE.airportLookup)){
    if(!lookup.bookingSegment)continue;
    clearTimeout(lookup.timer);
    delete STATE.airportLookup[boardType];
  }
  if(personalized&&["airports","hotels"].includes(STATE.activeDetail?._library))renderDetail(STATE.activeDetail);
  tiRenderAirportJourney();
  $("tiTripPanel").hidden=true;$("tiTripToggle").setAttribute("aria-expanded","false");$("tiTripContent").replaceChildren();
}
function requestTripInformation(bookingId=""){
  resetPlan();
  if(STATE.tripRequest?.timer)clearTimeout(STATE.tripRequest.timer);
  STATE.tripOpen=true;STATE.tripState="loading";STATE.tripSelection=text(bookingId);STATE.tripDetail=null;
  if(!bookingId)STATE.tripList=[];
  const requestId="trip-"+(++STATE.tripSerial);
  STATE.tripRequest={requestId,timer:setTimeout(()=>receiveTripInformation({requestId,ok:false,status:"unavailable"}),24000)};
  renderTripPanel();
  post("TRAVEL_INFO_TRIP_REQUEST",{requestId,...(bookingId?{bookingId}:{})});
}
function receiveTripInformation(payload){
  if(!STATE.tripOpen||STATE.tripRequest?.requestId!==payload.requestId)return;
  clearTimeout(STATE.tripRequest.timer);STATE.tripRequest=null;
  if(payload.ok!==true){
    STATE.tripState=payload.status==="login-required"?"login-required":"error";
    if(STATE.tripState==="login-required"){STATE.tripList=[];STATE.tripSelection="";STATE.tripDetail=null;}
  }else if(payload.trip){
    if(text(payload.trip.id)!==STATE.tripSelection){STATE.tripState="error";renderTripPanel();return;}
    STATE.tripDetail=payload;STATE.tripState="ready";
  }else{
    STATE.tripList=arr(payload.trips);STATE.tripState=STATE.tripList.length?"ready":"empty";
  }
  renderTripPanel();
  tiRenderAirportJourney();
}
function tripGuideButton(library,code,label,segmentIndex,boardType){
  const target=arr(DATA[library]).find(item=>itemCode(item)===code);
  const flight=Number.isInteger(segmentIndex)&&(library==="airlines"||DATA.airportFlightLookup===true)
    ?` data-ti-trip-flight="${segmentIndex}" data-ti-trip-board="${esc(boardType)}"`:"";
  return target?`<button type="button" class="ti-btn ti-btn-light" data-trip-guide="${esc(library)}" data-trip-code="${esc(code)}"${flight}>${esc(t(label))} ${esc(code)}</button>`:"";
}
function tripTravelerBaggage(travelers){
  return arr(travelers).map((person,index)=>{
    const bags=arr(person.baggage);
    const details=bags.length?'<dl>'+bags.map(bag=>'<div><dt>'+esc(human(bag.type))+'</dt><dd>'+esc([bag.quantity!==null&&bag.quantity!==undefined?String(bag.quantity):"",bag.weight!==null&&bag.weight!==undefined?[bag.weight,bag.weightUnit].filter(v=>v!==""&&v!==null&&v!==undefined).join(" "):""].filter(Boolean).join(" · "))+'</dd></div>').join("")+'</dl>':
      '<p>'+esc(t("The provider has not returned a confirmed allowance. Check your booking documents."))+'</p>';
    return '<article class="ti-trip-traveler"><strong>'+esc(t("Traveler"))+' '+(index+1)+'</strong><small>'+esc([person.cabin,person.fareBasis].filter(Boolean).join(" · "))+'</small>'+(person.addedBaggage?'<p>'+airLabel('Already added')+'</p>':'')+details+'</article>';
  }).join("");
}
function bookedTransfers(){
  return arr(STATE.tripDetail?.components).filter(c=>c.arrivalAirportIata||text(c.type).includes("TRANSFER"));
}
function legSchedule(leg){
  const zone=(code,z)=>z||arr(DATA.airports).find(a=>itemCode(a)===code)?.timezone;
  const origin=zone(leg.origin,leg.originZone),destination=zone(leg.destination,leg.destinationZone);
  return {origin,destination,departure:airportInstant(leg.departingAt,origin),arrival:airportInstant(leg.arrivingAt,destination)};
}
function tripClock(time,zone){
  if(!Number.isFinite(time)||!zone)return "";
  try{return new Intl.DateTimeFormat(document.documentElement.lang||"en",{timeZone:zone,month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(time)}
  catch(_){return ""}
}
function recommendedLeg(legs,now){
  // Preserve provider order. An unknown end time never implies arrival.
  const schedules=legs.map(legSchedule);
  const active=schedules.findIndex(({departure,arrival})=>departure&&arrival&&departure<=now&&now<arrival);
  if(active>=0)return active;
  const next=schedules.findIndex(({departure})=>departure>now);
  if(next>=0)return next;
  const last=schedules.findLastIndex(s=>s.arrival&&s.arrival<=now);
  return Math.max(last,0);
}
function timelinePhase(leg,now){
  const {origin,departure,arrival}=legSchedule(leg);
  if(!departure)return "prepare";
  if(arrival&&arrival>departure&&now>=arrival)return "arrival";
  if(now>=departure)return arrival>departure?"onboard":"airport";
  const date=tiAirportDate(departure,origin);
  const airline=arr(DATA.airlines).find(x=>leg.operatingCarrier&&itemCode(x)===leg.operatingCarrier);
  const rules=arr(airline?.departureRules).filter(r=>r.origin===leg.origin&&r.destination===leg.destination&&r.from<=date&&date<=r.until);
  const minutes=(departure-now)/60000;
  if(rules.length===1&&rules[0].arrival>=minutes&&!leg.connection)return "airport";
  if(rules.length===1&&rules[0].online>=minutes)return "check";
  return date===tiAirportDate(now,origin)?"airport":"prepare";
}
function planControl(label,key){
  return `<button type="button" class="ti-air-link" data-plan-action="${key}">${esc(t(label))} ${icon("arrow")}</button>`;
}
function showPlanStep(key){
  const target=$("tiTripContent").querySelector(`[data-step="${key}"]`);
  if(target){target.open=true;target.querySelector("summary").focus();target.scrollIntoView({block:"center",behavior:movement()})}
}
function planHeading(leg,index){
  const {departure,origin,arrival,destination}=legSchedule(leg);
  const legs=flightLegs();
  const name=leg.connection?"Connecting flights":index&&leg.destination===legs[0]?.origin?"Return flight":"Your flight";
  const select=legs.length>1?`<label>${esc(t("Your flights"))}<select id="tiPlanFlight">${legs.map((l,i)=>`<option value="${i}" ${index===i?"selected":""}>${esc(legLabel(l))}</option>`).join("")}</select></label>`:"";
  return `<div class="ti-plan-heading"><div><small>${esc(t(name))} · ${esc(leg.operatingName||legCarrier(leg))}</small>
    <strong>${esc([leg.origin,leg.destination].filter(Boolean).join(" → "))}</strong>
    <p>${esc([text(leg.marketingCarrier)+text(leg.flightNumber),leg.fareBrandName,leg.aircraft].filter(Boolean).join(" · "))}</p>
    ${factsHtml([[t("Departure"),tripClock(departure,origin)],[t("Arrival"),tripClock(arrival,destination)]])}
    <small>${esc(t("Times are local to each airport."))}</small></div>
    <div>${select}<span data-countdown></span>${planControl("Travel Day","day")}</div></div>`;
}
function tripFlightHtml(air){
  const legs=flightLegs();
  if(!legs.length)return air?.status==="not-linked"?"":guideCard(t("Booked flight information"),esc(t("Confirmed flight details are not available for this booking.")));
  const index=legs[STATE.planIndex]?STATE.planIndex:recommendedLeg(legs,Date.now());
  STATE.planIndex=index;
  const leg=legs[index],value=legSchedule(leg),phase=timelinePhase(leg,Date.now());
  const transfer=tiAirportBookedTransferHtml({bookingSegment:true,boardType:"arrivals",iata:leg.destination,date:value.arrival?tiAirportDate(value.arrival,value.destination):"—"});
  const link=(side,code)=>tripGuideButton("airports",code,"View airport guide",index,side);
  const airline=tripGuideButton("airlines",legCarrier(leg),"View airline guide",index,"");
  const step=(key,label,body)=>body?`<details name="tiPlanSteps" data-step="${key}" ${key===phase?'open data-current="true"':""}><summary>${esc(t(label))}${key===phase?`<small>${esc(t("Suggested"))}</small>`:""}</summary><div>${body}</div></details>`:"";
  const baggage=tripTravelerBaggage(leg.travelers)||esc(t("Check your booking"));
  const airlineLink=(title,tab)=>airline?planControl(title,tab):"";
  const airport=factsHtml([[t("Terminal"),leg.originTerminal]])+link("departures",leg.origin);
  const arrival=factsHtml([[t("Terminal"),leg.destinationTerminal]])+transfer+link("arrivals",leg.destination);
  return planHeading(leg,index)+`<section class="ti-plan" aria-label="${esc(t("Your journey"))}">
    ${step("prepare","Before departure",`<h4>${esc(t("Your booked baggage"))}</h4>${baggage}${airlineLink("Baggage & fares","baggage")}${planControl("Travel requirements","requirements")}`)}
    ${step("check","Check-in",airlineLink("Check-in & airport","before")||esc(t("Check your booking")))}
    ${step("airport",leg.connection?"Connecting flights":"At the airport",airport||esc(t("Check your boarding pass")))}
    ${step("onboard","On board",airline||esc(t("Check your booking")))}
    ${step("arrival","Arrival",arrival||esc(t("Check your booking")))}
    </section>`;
}
function tripDetailHtml(payload){
  const trip=payload.trip,stay=payload.stay;
  const title=trip.title||[trip.origin,trip.destination].filter(Boolean).join(" → ")||t("My Trips");
  const fold=(id,label,content)=>content?`<details class="ti-service-fold" data-plan-service="${id}"><summary>${esc(t(label))}</summary>${content}</details>`:"";
  const stayHtml=stay?.status==="confirmed"?guideCard(t("Your accommodation"),'<strong>'+esc(stay.name)+'</strong>'+factsHtml([[t("Address"),stay.address],[t("Check-in date"),stay.checkInDate],[t("Check-out date"),stay.checkOutDate],[t("Board"),stay.board]])):"";
  const components=arr(payload.components).filter(c=>!["AIR","FLIGHT","AIR_FLIGHT","FLIGHTS","AIRLINE","AIR_TICKET"].includes(text(c.type).toUpperCase()));
  const activity=c=>/(ACTIVITY|EXPERIENCE|TICKET|TOUR|EXCURSION)/.test(text(c.type).toUpperCase())&&!/TRANSFER/.test(text(c.type).toUpperCase());
  const services=rows=>rows.map(c=>'<article class="ti-trip-service"><strong>'+esc(c.title)+'</strong>'+factsHtml([[t("Status"),c.status],[t("Date"),c.serviceDate],[t("Time"),[c.serviceTime,c.timeZone].filter(Boolean).join(" ")],[t("Pickup"),c.pickupLocation],[t("Drop-off"),c.dropoffLocation],[t("Meeting point"),c.meetingPoint]])+(c.pickupInstructions?'<p>'+esc(c.pickupInstructions)+'</p>':"")+'</article>').join("");
  const after='<button type="button" class="ti-air-link" data-plan-action="support">'+esc(t("Contact support"))+'</button>';
  return '<div class="ti-trip-detail"><header><h3>'+esc(title)+'</h3><p>'+esc([trip.departureDate,trip.returnDate,trip.status].filter(Boolean).join(" · "))+'</p></header>'+tripFlightHtml(payload.air)+fold("hotel","Your accommodation",stayHtml)+
    fold("transfer","Booked services",services(components.filter(c=>!activity(c))))+
    fold("activities","Your activities",services(components.filter(activity)))+
    fold("after","After your trip",after)+'<small>'+esc(t("Retrieved"))+': '+esc(payload.retrievedAt||"")+'</small></div>';
}
function updateCountdown(){
  const leg=flightLegs()[STATE.planIndex];
  if(!leg)return;
  const {departure}=legSchedule(leg);
  const mins=departure?Math.ceil((departure-Date.now())/60000):0;
  const value=mins>0?t("Scheduled departure")+" · "+[mins>=1440?Math.floor(mins/1440)+" "+t("days"):"",String(Math.floor(mins/60)%24).padStart(2,"0")+" h",String(mins%60).padStart(2,"0")+" min"].filter(Boolean).join(" "):"";
  for(const el of document.querySelectorAll("[data-countdown]"))el.textContent=value;
}
function stopTravelDay(){
  clearTimeout(STATE.dayRequest?.timer);clearTimeout(STATE.dayExpires);clearInterval(STATE.dayTimer);
  STATE.dayRequest=null;STATE.dayOpen=false;
  const day=$("tiDay");
  if(day){if(day.open)day.close();day.remove()}
}
function refreshDayStatus(){
  const day=$("tiDay"),leg=flightLegs()[STATE.planIndex];
  if(!day||!leg||STATE.dayRequest||document.hidden)return;
  clearTimeout(STATE.dayExpires);
  const boardType=$("tiDaySide").value;
  const iata=boardType==="departures"?leg.origin:leg.destination;
  const airport=arr(DATA.airports).find(a=>itemCode(a)===iata);
  const flight=airport&&tiAirportBookedFlights(airport,boardType).find(f=>f.index===STATE.planIndex);
  const target=$("tiDayStatus");
  target.textContent=t("Flight lookup is temporarily unavailable.");
  if(!flight||!DATA.airportFlightLookup)return;
  const request={requestId:"day-"+(++STATE.airportLookupSerial)+"-"+Date.now(),iata,boardType,date:flight.date};
  target.textContent=t("Checking flight information…");
  STATE.dayRequest={...request,airport,flight,timer:setTimeout(()=>receiveDayStatus({...request,status:"unavailable"}),AIRPORT_LOOKUP_TIMEOUT)};
  post("TRAVEL_INFO_AIRPORT_LOOKUP_REQUEST",request);
}
function receiveDayStatus(result){
  const r=STATE.dayRequest;
  if(!r||!STATE.dayOpen||["requestId","iata","boardType","date"].some(k=>r[k]!==result[k]))return;
  clearTimeout(r.timer);STATE.dayRequest=null;
  const target=$("tiDayStatus"),meta=obj(result.meta);
  const hits=result.status==="ready"?tiAirportLookupMatches(result,{...r,...r.flight},r.airport):[];
  const stamp=Date.parse(meta.providerUpdatedAt||meta.searchedAt||"");
  if(hits.length!==1||!Number.isFinite(stamp)||stamp>Date.now()+60000||Date.now()-stamp>300000){
    target.textContent=t("Check the airport screens for updates.");return;
  }
  STATE.dayExpires=setTimeout(()=>{
    if(target.isConnected)target.textContent=t("Check the airport screens for updates.");
  },Math.max(0,stamp+300000-Date.now()));
  const arrivals=r.boardType==="arrivals",flight=hits[0],side=arrivals?flight.arrival:flight.departure;
  const zone=tiAirportLookupZone(r.airport);
  const provider=meta.provider==="swedavia"?"Swedavia":meta.provider==="airlabs"?"AirLabs":t("Flight status");
  target.innerHTML=`<strong>${esc(tiAirportStatus(flight,arrivals,{...meta,timezone:zone||meta.timezone})[0])}</strong>${factsHtml([
    [t("Terminal"),side.terminal],[t(arrivals?"Baggage belt":"Gate"),arrivals?side.baggage:side.gate],
    [t("Estimated time"),side.estimatedLocal],[t("Actual time"),side.actualLocal]])}
    <small>${esc(provider)} · ${esc(t(meta.providerUpdatedAt?"Updated":"Retrieved"))} ${esc(tripClock(stamp,zone)||new Date(stamp).toISOString())}</small>`;
  if(!arrivals&&side.terminal&&SWEDAVIA_SECURITY.has(r.iata)){
    const btn=document.createElement("button");btn.type="button";btn.className="ti-air-link";btn.textContent=t("Security");
    btn.onclick=()=>{stopTravelDay();const x=normalizeContentItem(r.airport,"airports");openDetail(x,$("tiTripToggle"),"overview");
      STATE.airportSecurityTerminal=text(side.terminal);
      const section=$("tiDetailMount").querySelector('[data-ti-swedavia="security"]');
      if(section){section.open=true;tiRenderSwedaviaPanel(section);tiRequestSwedaviaPanel(section);section.scrollIntoView({block:"center"})}};
    target.append(btn);
  }
}
function openTravelDay(){
  const leg=flightLegs()[STATE.planIndex];
  if(!leg||STATE.dayOpen||STAFF_PREVIEW)return;
  const {departure,arrival,origin,destination}=legSchedule(leg);
  const dialog=document.createElement("dialog");
  dialog.id="tiDay";dialog.setAttribute("aria-labelledby","tiDayTitle");
  dialog.setAttribute("data-website-design-protected","");
  dialog.innerHTML=`<div><header><strong id="tiDayTitle">${esc(t("Travel Day"))}</strong><button id="tiNight" aria-pressed="false">${esc(t("Dark mode"))}</button><button id="tiDayClose">${esc(t("Close"))}</button></header>
    <h2>${esc(leg.origin)} → ${esc(leg.destination)}</h2><p>${esc([leg.marketingCarrier,leg.flightNumber,leg.operatingName].filter(Boolean).join(" "))}</p>
    <strong data-countdown></strong>${factsHtml([[t("Departure"),tripClock(departure,origin)],[t("Arrival"),tripClock(arrival,destination)]])}
    <small>${esc(t("Times are local to each airport."))}</small>
    <label>${esc(t("Flight status"))}<select id="tiDaySide"><option value="departures">${esc(t("Departures"))} · ${esc(leg.origin)}</option><option value="arrivals">${esc(t("Arrivals"))} · ${esc(leg.destination)}</option></select></label>
    <section aria-live="polite" id="tiDayStatus"></section>
    ${tiAirportBookedTransferHtml({bookingSegment:true,boardType:"arrivals",iata:leg.destination,date:arrival?tiAirportDate(arrival,destination):"—"})}
    <details><summary>${esc(t("Your booked baggage"))}</summary>${tripTravelerBaggage(leg.travelers)||esc(t("Check your booking"))}</details>
    ${planControl("Travel documents","my-trips")}${planControl("Contact support","support")}</div>`;
  $("tiTripPanel").append(dialog);
  if(typeof dialog.showModal!=="function"){dialog.remove();openAction("flight-status");return}
  STATE.dayOpen=true;
  dialog.showModal();
  $("tiDayClose").onclick=stopTravelDay;
  dialog.oncancel=e=>{e.preventDefault();stopTravelDay()};
  $("tiNight").onclick=e=>e.currentTarget.setAttribute("aria-pressed",dialog.classList.toggle("night")?"true":"false");
  $("tiDaySide").value=departure&&Date.now()>=departure?"arrivals":"departures";
  $("tiDaySide").onchange=()=>{clearTimeout(STATE.dayRequest?.timer);STATE.dayRequest=null;refreshDayStatus()};
  updateCountdown();refreshDayStatus();
  STATE.dayTimer=setInterval(refreshDayStatus,60000);
}
document.addEventListener("visibilitychange",()=>{
  if(!STATE.dayOpen)return;
  if(document.hidden){clearTimeout(STATE.dayExpires);clearTimeout(STATE.dayRequest?.timer);STATE.dayRequest=null;$("tiDayStatus").textContent=""}
  else{updateCountdown();refreshDayStatus()}
});
$("tiTripPanel").addEventListener("click",event=>{
  const control=event.target.closest("[data-plan-action]");
  if(!control)return;
  const key=control.dataset.planAction;
  if(key==="day")return openTravelDay();
  stopTravelDay();
  if(["baggage","before","onboard"].includes(key))openAirlineLeg(STATE.planIndex,control,key);
  else openAction(key);
});
function resetPlan(){
  stopTravelDay();
  STATE.planIndex=null;STATE.trail=[];
  clearInterval(STATE.planTimer);
  if(STATE.searchOpen)closeSearch();
  $("tiSearchResults").replaceChildren();
  $("tiSearchInput").value="";
  $("tiHeroSearch").value="";
  STATE.searchQuery="";
}
function renderTripPanel(){
  refreshAirlineContext();
  const panel=$("tiTripPanel"),host=$("tiTripContent");
  panel.hidden=!STATE.tripOpen;$("tiTripToggle").setAttribute("aria-expanded",String(STATE.tripOpen));
  if(!STATE.tripOpen){host.replaceChildren();return;}
  const options=STATE.tripList.length?'<label class="ti-trip-select">'+esc(t("Select a trip"))+'<select id="tiTripSelect"><option value="">'+esc(t("Select a trip"))+'</option>'+STATE.tripList.map(trip=>'<option value="'+esc(trip.id)+'"'+(text(trip.id)===STATE.tripSelection?' selected':'')+'>'+esc([trip.title||[trip.origin,trip.destination].filter(Boolean).join(" → ")||t("My Trips"),trip.departureDate].filter(Boolean).join(" · "))+'</option>').join("")+'</select></label>':"";
  const state=STATE.tripState;
  let body="";
  if(state==="loading")body='<p role="status">'+esc(t("Loading your trip information…"))+'</p>';
  else if(state==="login-required")body='<p>'+esc(t("Sign in to view your trip information."))+'</p><button type="button" class="ti-btn ti-btn-primary" data-action="my-trips">'+esc(t("My Trips"))+'</button>';
  else if(state==="empty")body='<p>'+esc(t("No upcoming or ongoing trips were found."))+'</p><button type="button" class="ti-btn ti-btn-light" data-action="my-trips">'+esc(t("My Trips"))+'</button>';
  else if(state==="error")body='<p role="status">'+esc(t("Trip information could not be loaded. Try again or open My Trips."))+'</p><button type="button" id="tiTripRetry" class="ti-btn ti-btn-light">'+esc(t("Try again"))+'</button>';
  else if(STATE.tripDetail)body=tripDetailHtml(STATE.tripDetail);
  host.innerHTML=options+body;
  clearInterval(STATE.planTimer);
  if(STATE.tripDetail){
    updateCountdown();
    STATE.planTimer=setInterval(()=>{if(!document.hidden)updateCountdown()},30000);
  }
  $("tiPlanFlight")?.addEventListener("change",event=>{
    STATE.planIndex=Number(event.target.value);
    renderTripPanel();$("tiPlanFlight")?.focus({preventScroll:true});
  });
  const manage=$("tiTripPanel").querySelector(".ti-trip-manage");
  if(manage)manage.hidden=state==="login-required"||state==="empty";
  $("tiTripSelect")?.addEventListener("change",event=>{if(event.target.value)requestTripInformation(event.target.value);else{resetPlan();if(STATE.tripRequest?.timer)clearTimeout(STATE.tripRequest.timer);STATE.tripRequest=null;STATE.tripSelection="";STATE.tripDetail=null;STATE.tripState="ready";renderTripPanel();}});
  $("tiTripRetry")?.addEventListener("click",()=>requestTripInformation(STATE.tripSelection));
  host.querySelectorAll("[data-trip-guide]").forEach(btn=>btn.addEventListener("click",()=>{
    const {tripGuide:library,tripCode,tiTripFlight,tiTripBoard}=btn.dataset;
    const target=arr(DATA[library]).find(item=>itemCode(item)===tripCode);
    if(!target)return;
    const guide=normalizeContentItem(target,library);
    if(library==="airlines")return openAirlineLeg(Number(tiTripFlight),btn,"onboard");
    openDetail(guide,btn,"",tiTripBoard);
    if(tiTripFlight!==undefined){
      STATE.airportJourney=tiTripBoard;
      tiRenderAirportJourney();
      tiApplyBookedAirportFlight(guide,tiTripBoard,Number(tiTripFlight));
    }
  }));
}

function renderAll(){
  const mode=STATE.browse;
  translateTravelShell();buildSearchIndex();renderFilters();
  if(STATE.dataState==="ready"){
    const available=new Set(collectionItems().map(keepKey));
    for(const key of STATE.savedGuides)if(!available.has(key))STATE.savedGuides.delete(key);
  }
  // Refresh both views without dropping the user's mode or filter.
  setLibrary(STATE.activeLibrary,false,true);
  setBrowse(mode);
  refreshKeep();hydrateStaticIcons();
  if(STATE.tripOpen)renderTripPanel();
  if(STATE.searchOpen)renderSearchResults();
}
function findUpdatedDetail(current){
  if(!current)return null;const lib=current._library;if(lib==="faq")return arr(DATA.helpCenter?.topics).map(x=>normalizeContentItem(x,"faq")).find(x=>text(x.id||x.topicId)===text(current.id||current.topicId))||null;if(lib==="articles")return arr(DATA.articles).map(x=>normalizeContentItem(x,"articles")).find(x=>text(x.id||x.slug)===text(current.id||current.slug))||null;return arr(DATA[lib]).map(x=>normalizeContentItem(x,lib)).find(x=>text(x.id||x.code||x.iataCode)===text(current.id||current.code||current.iataCode))||null
}
function loadData(payload){
  if(payload?.language&&normalizeTravelLanguage(payload.language)!==STATE.language)return;
  const published={...obj(payload)};
  if(!STAFF_PREVIEW)for(const {key} of PREVIEW_LIBRARIES)delete published[key];
  clearBootstrapWatchdog();DATA={...DATA,...published,helpCenter:{...DATA.helpCenter,...obj(payload?.helpCenter)}};STATE.dataState="ready";setStatus("");renderAll();if(STATE.overlayMode==="baggage"){tiUpdateBaggageCabins();tiRenderBaggageFinder()}
  if(!STATE.initialSectionApplied&&payload?.initialSection&&libraryDef(payload.initialSection)){
    STATE.initialSectionApplied=true;
    setLibrary(payload.initialSection,true);
    const requested=lower(payload.initialItem);
    const selected=arr(DATA[payload.initialSection]).find(item=>[item.id,item.slug,itemCode(item)].some(value=>requested&&lower(value)===requested));
    if(selected)openDetail(normalizeContentItem(selected,payload.initialSection),document.activeElement,text(payload.initialTab));
  }
  if(STATE.activeDetail){const updated=findUpdatedDetail(STATE.activeDetail);if(updated){STATE.activeDetail=updated;renderDetail(updated)}else closeDetail()}
}
function retryData(){STATE.dataState="loading";setStatus("Refreshing Travel Info…");renderDirectory();armBootstrapWatchdog();post("TRAVEL_INFO_REFRESH",{settings:{language:STATE.language}})}

function parseMessage(value){if(typeof value==="string"){try{return JSON.parse(value)}catch(_){return null}}return value&&typeof value==="object"?value:null}
window.addEventListener("message",event=>{
  if(STAFF_PREVIEW){
    if(event.source!==window.parent||event.data?.type!=="SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW")return;
    const data=obj(event.data.payload);
    if(data.initialSection==="walkaround"){
      const bundle=data.bundle;
      if(!Array.isArray(bundle?.aircraft)||bundle.aircraft.length!==1)return;
      setTravelLanguage(data.language);
      $("tiHome").style.display="none";
      $("tiDetail").dataset.active="true";
      $("tiBack").style.display="none";
      const host=$("tiDetailMount");
      const mount=()=>{
        window.SKANDIOnboardReact.mount(host,bundle,{preview:true,translate:t});
        window.parent.postMessage({type:"SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_RENDERED"},"*");
      };
      if(window.SKANDIOnboardReact?.mount)mount();
      else window.addEventListener("SKANDI_ONBOARD_REACT_READY",mount,{once:true});
      return;
    }
    if(!["hotels","transfers","tours","activities","tickets"].includes(data.initialSection)||
      !Array.isArray(data[data.initialSection])||data[data.initialSection].length!==1)return;
    setTravelLanguage(data.language);
    STATE.initialSectionApplied=false;
    loadData(data);
    $("tiBack").style.display="none";
    if(STATE.activeDetail&&$("tiDetailMount").childElementCount){
      window.parent.postMessage({type:"SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_RENDERED"},"*");
    }
    return;
  }
  const m=parseMessage(event.data);if(!m||m.source!==PARENT)return;const p=obj(m.payload);
  switch(m.type){
    case "SKANDI_PRESENTATION_DATA":{
      if((p.pageKey&&p.pageKey!=="travelInfo")||(p.path&&p.path!=="/travel-info"))break;
      const slot=arr(p.mediaSlots).find(s=>s.slotId==="travel-info-hero"&&text(s.ownership).toUpperCase()!=="INVENTORY");
      const photo=p.ok===false?"":safeExternal(slot?.assetUrl);
      const hero=document.querySelector(".ti-hero-media");
      hero.parentElement.classList.toggle("has-cover",Boolean(photo));
      hero.style.backgroundImage=photo?`url("${photo.replace(/"/g,"%22")}")`:"";
      break;
    }
    case "SKANDI_MASTER_CONFIG":if(p.customerSession?.loggedIn===false)clearTripPanel();setTravelLanguage(p.settings?.language);break;
    case "CUSTOMER_SETTINGS_STATE":setTravelLanguage(p.language||p.settings?.language);break;
    case "TRAVEL_INFO_TRIP_RESULT":receiveTripInformation(p);break;
    case "TRAVEL_INFO_HOST_READY":STATE.dataState="loading";armBootstrapWatchdog();post("TRAVEL_INFO_READY",{settings:{language:STATE.language},protocolVersion:VERSION});break;
    case "TRAVEL_INFO_PROGRESS":STATE.dataState="loading";setStatus(p.message||"Loading SKANDI Travel Info…");break;
    case "TRAVEL_INFO_DATA":loadData(p);break;
    case "TRAVEL_INFO_AIRCRAFT_DATA":finishAircraftRequest(p,p.ok===false);break;
    case "TRAVEL_INFO_AIRPORT_CONTEXT_RESULT":{
      const req=STATE.airportContextRequest;if(req&&p.requestId&&p.requestId!==req.requestId)break;const airport=obj(p.airport);const iata=tiAirportIata(airport)||req?.iata||"";if(iata){STATE.airportContextPending.delete(iata);STATE.airportContexts.set(iata,p);if(STATE.activeDetail&&tiAirportIata(STATE.activeDetail)===iata)renderAirportDetail(STATE.activeDetail)}break
    }
    case "TRAVEL_INFO_AIRPORT_CONTEXT_ERROR":{
      const req=STATE.airportContextRequest;if(req&&(!p.requestId||p.requestId===req.requestId)){STATE.airportContextPending.delete(req.iata);STATE.airportContexts.set(req.iata,{airport:{iata:req.iata},commerce:{},error:p.message||"Airport information is temporarily unavailable."})}break
    }
    case "TRAVEL_INFO_AIRPORT_FLIGHTS_RESULT":tiReceiveAirportFlights(p);break;
    case "TRAVEL_INFO_AIRPORT_FLIGHTS_ERROR":tiReceiveAirportFlights(p,p.message||"Flight information is temporarily unavailable.");break;
    case "TRAVEL_INFO_AIRPORT_LOOKUP_RESULT":tiReceiveAirportLookup(p);break;
    case "TRAVEL_INFO_SWEDAVIA_RESULT":tiFinishSwedaviaRequest(p);break;
    case "TRAVEL_INFO_REQUIREMENTS_SEARCHING":{const h=$("tiRequirementResult");if(h)h.textContent=p.message||"Checking current travel requirements…";break}
    case "TRAVEL_INFO_REQUIREMENTS_RESULT":STATE.requirementsPending=false;if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;renderRequirementResult(p);break;
    case "TRAVEL_INFO_REQUIREMENTS_ERROR":STATE.requirementsPending=false;if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;{const h=$("tiRequirementResult");if(h){h.dataset.tone="error";h.textContent=p.message||"Travel requirements are temporarily unavailable. Please verify with official authorities before departure."}}break;
    case "TRAVEL_SUPPORT_RESULT":
    case "TRAVEL_INFO_SUPPORT_RESULT":STATE.supportPending=false;if($("tiSupportSend"))$("tiSupportSend").disabled=false;{const h=$("tiSupportResult");if(h){h.hidden=false;h.dataset.tone=p.ok===false||p.error?"error":"success";h.textContent=p.message||p.error||"Your request has been received."}}break;
    case "TRAVEL_INFO_WEATHER":{
      const locations=arr(p.locations);locations.forEach(w=>{const key=text(w.id||w.locationId||w.title);if(key){STATE.weatherPending.delete(key);STATE.weatherCache.set(key,w)}});
      if(STATE.activeDetail){const key=weatherKey(STATE.activeDetail);if(!locations.length)STATE.weatherPending.delete(key);renderWeatherForDetail(STATE.weatherCache.get(key)||locations[0]||null)}break
    }
    case "TRAVEL_INFO_ERROR":if(p.scope==="aircraft"){finishAircraftRequest(p,true);break}clearBootstrapWatchdog();STATE.dataState="error";if(STATE.overlayMode==="baggage")tiRenderBaggageFinder();STATE.requirementsPending=false;STATE.supportPending=false;if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;if($("tiSupportSend"))$("tiSupportSend").disabled=false;setStatus(p.message||"Travel information is temporarily unavailable.",true);renderDirectory();{const target=STATE.overlayMode==="support"?$("tiSupportResult"):STATE.overlayMode==="requirements"?$("tiRequirementResult"):null;if(target){target.hidden=false;target.dataset.tone="error";target.textContent=p.message||"This service is temporarily unavailable. Please try again."}}break;
  }
});

function focusables(container){return [...container.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null)}
function trap(container,e){if(e.key!=="Tab")return;const f=focusables(container);if(!f.length)return;const first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}

document.addEventListener("keydown",e=>{
  if(STATE.walkaround)return;
  if(STATE.searchOpen){
    const field=$(STATE.inlineSearch?"tiHeroSearch":"tiSearchInput");
    if(e.isComposing)return;
    if(e.key==="Escape"){e.preventDefault();closeSearch();return}
    if(["ArrowDown","ArrowUp","Enter"].includes(e.key)&&document.activeElement===field){
      const list=buildSearchResults(STATE.searchQuery);
      e.preventDefault();
      if(!list.length)return;
      if(e.key==="Enter")activateSearchResult(list[STATE.searchCursor]);
      else{
        STATE.searchCursor=(STATE.searchCursor+(e.key==="ArrowDown"?1:-1)+list.length)%list.length;
        renderSearchResults();
      }
      return;
    }
    if(!STATE.inlineSearch)trap($("tiSearchLayer"),e);
    return;
  }
  if($("tiOverlay").dataset.open==="true"){if(e.key==="Escape"){e.preventDefault();closeOverlay();return}trap($("tiSheet"),e);return}
  if(!STATE.dayOpen&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&!document.activeElement?.closest(".ti-tour-stage")){e.preventDefault();openSearch()}
});

$("tiTripToggle").addEventListener("click",()=>{if(STATE.tripOpen){clearTripPanel();return;}requestTripInformation();$("tiTripToggle").scrollIntoView({behavior:movement(),block:"start"});});
$("tiTripClose").addEventListener("click",()=>{clearTripPanel();$("tiTripToggle").focus({preventScroll:true});});
window.addEventListener("pagehide",clearTripPanel);
function searchWithin(value){
  closeSearch();
  $("tiDirectorySearch").value=value;
  $("tiDirectorySearch").dispatchEvent(new Event("input"));
  $(STATE.browse==="guides"?"tiDirectoryHeading":"tiCollectionHeading").focus();
}
$("tiWithin").onclick=()=>searchWithin(STATE.searchQuery);
$("tiClearFilter").onclick=()=>searchWithin("");
$("tiHeroSearch").addEventListener("keydown",event=>{
  if(!STATE.searchOpen&&event.key==="ArrowDown"){event.preventDefault();showSuggestions()}
});
$("tiHeroSearch").addEventListener("input",showSuggestions);
$("tiHeroSearch").addEventListener("click",showSuggestions);
$("tiAsk").onclick=()=>{closeSearch();openAction("alexandra")};
function dismissSuggestions(event){
  if(STATE.inlineSearch&&!event.target.closest?.("#tiHeroSearchForm,#tiInlineSearch"))closeSearch(false);
}
document.addEventListener("click",dismissSuggestions,true);
document.addEventListener("focusin",dismissSuggestions);
$("tiLaunch").onclick=event=>{
  const key=event.target.closest("button")?.dataset.launch;
  if(!key)return;
  showWorkspace();
  if(key==="walk"){
    setBrowse("walk");
    $("tiCollectionHeading").focus({preventScroll:true});
    scrollTravelInfo(0);
  }else setLibrary(key,true);
};
$("tiReturn").onclick=()=>{
  $("tiWorkspace").hidden=true;
  $("tiHome").classList.remove("is-browsing");
  if(STATE.browse==="guides")configureGuideLookup();
  $("tiHeroSearch").focus({preventScroll:true});
  scrollTravelInfo(0);
};
$("tiDirectorySearch").addEventListener("input",event=>{
  if(STATE.browse!=="guides"){
    STATE.collectionLimit=PAGE_SIZE;
    renderCollection();
    return;
  }
  STATE.directoryQuery=event.target.value;
  STATE.visibleCount=PAGE_SIZE;
  renderDirectory();
});
$("tiJourneyStages").addEventListener("click",event=>{
  const button=event.target.closest("[data-journey-stage]");
  if(!button)return;
  const wasSelected=STATE.activeLibrary==="faq"&&STATE.activeJourneyGroup===button.dataset.journeyStage;
  STATE.activeLibrary="faq";
  STATE.activeJourneyGroup=wasSelected?"":button.dataset.journeyStage;
  STATE.directoryQuery="";if($("tiDirectorySearch"))$("tiDirectorySearch").value="";
  STATE.visibleCount=PAGE_SIZE;
  setLibrary("faq",true);
});
$("tiHeroSearchForm").addEventListener("submit",e=>{
  e.preventDefault();
  if(!STATE.inlineSearch||STATE.searchQuery!==$("tiHeroSearch").value)showSuggestions();
  else if(STATE.searchQuery.trim())activateSearchResult(buildSearchResults(STATE.searchQuery)[STATE.searchCursor]);
  else $("tiHeroSearch").focus();
});
$("tiSearchInput").addEventListener("input",e=>{STATE.searchQuery=e.target.value;STATE.searchCursor=0;renderSearchResults()});
document.querySelectorAll("[data-close-search]").forEach(b=>b.addEventListener("click",closeSearch));
document.querySelectorAll("[data-close-overlay]").forEach(b=>b.addEventListener("click",closeOverlay));
$("tiDetailSearch").addEventListener("click",()=>openSearch());
$("tiBrowseModes").addEventListener("click",event=>{
  const mode=event.target.closest("[data-browse]")?.dataset.browse;
  if(mode)setBrowse(mode);
});
$("tiKeep").addEventListener("click",()=>{
  const key=keepKey(STATE.activeDetail);
  if(!key||$("tiKeep").hidden)return;
  if(STATE.savedGuides.has(key))STATE.savedGuides.delete(key);
  else STATE.savedGuides.add(key);
  refreshKeep();
  if(STATE.browse==="saved"){
    renderCollection();
    STATE.detailReturnFocus=$("tiBrowseModes").querySelector('[data-browse="saved"]');
  }
  announce($("tiKeepLabel").textContent+" · "+itemTitle(STATE.activeDetail));
});
$("tiBack").addEventListener("click",event=>{event.preventDefault();event.stopPropagation();previousGuide()});
const airportDetailMount=$("tiDetailMount");
airportDetailMount.addEventListener("click",tiAirportDetailClick);
airportDetailMount.addEventListener("keydown",tiAirportDetailKeydown);
airportDetailMount.addEventListener("input",tiAirportLookupEdit);
airportDetailMount.addEventListener("change",event=>{
  if(!event.target.matches("[data-ti-airport-booked]"))return;
  const form=event.target.form,boardType=form.dataset.tiAirportLookup;
  if(event.target.value!==""){
    tiApplyBookedAirportFlight(STATE.activeDetail,boardType,Number(event.target.value));
  }else{
    form.elements.namedItem("flightNumber").value="";
    tiAirportLookupEdit({target:form.elements.namedItem("flightNumber")});
  }
});
airportDetailMount.addEventListener("submit",event=>{
  const form=event.target;
  if(!form.matches("[data-ti-airport-lookup]"))return;
  event.preventDefault();
  const boardType=form.dataset.tiAirportLookup;
  tiRequestAirportLookup(STATE.activeDetail,boardType,form.elements.namedItem("flightNumber").value,
    form.elements.namedItem("flightDate").value,STATE.airportLookup[boardType]?.bookingSegment);
});
$("tiLoadMore").addEventListener("click",()=>{
  const firstNew=STATE.visibleCount;
  STATE.visibleCount+=PAGE_SIZE;
  renderDirectory();
  $("tiDirectoryList").querySelector(`[data-directory-index="${firstNew}"]`)?.focus();
});
$("tiFilterTabs").addEventListener("click",event=>{
  const button=event.target.closest("[data-filter]");
  if(button)setLibrary(button.dataset.filter);
});
$("tiJourneyFilter").addEventListener("change",event=>{
  STATE.activeJourneyGroup=event.target.value;
  STATE.visibleCount=PAGE_SIZE;
  renderJourneyStages();
  renderDirectory();
});
document.addEventListener("click",e=>{const action=e.target.closest("[data-action]");if(action)openAction(action.dataset.action)});


let swipe;
airportDetailMount.addEventListener("touchstart",e=>{
  const panel=e.target.closest("[data-airline-panel],[data-airport-panel]");
  const scrollable=e.target.closest("button,input,textarea,a,select,summary,dialog,.ti-walkaround,.ti-air-compare,.ti-airport-flight-panel,.ti-swedavia-panel");
  swipe=e.touches.length===1&&panel&&!scrollable?{panel,x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
},{passive:true});
airportDetailMount.addEventListener("touchend",e=>{
  const start=swipe;swipe=null;
  if(!start||!start.panel.isConnected||e.touches.length||!e.changedTouches.length)return;
  const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
  if(Math.abs(dx)<80||Math.abs(dx)<3*Math.abs(dy)||start.x<24||start.x>innerWidth-24)return;
  const tabs=[...airportDetailMount.querySelectorAll("[data-main-tab],[data-airport-tab]")];
  const index=tabs.findIndex(tab=>tab.getAttribute("aria-selected")==="true");
  if(index>=0)tabs[index+(dx<0?1:-1)]?.click();
},{passive:true});

hydrateStaticIcons();STATE.dataState="loading";renderAll();
if(STAFF_PREVIEW){
  document.querySelector(".ti-detail-tools").hidden=true;
  // No live provider, booking, support or navigation actions in a draft preview.
  document.addEventListener("click",event=>{
    const target=event.target.closest("a[href],button,input,select,textarea,[data-action],[data-detail-path]");
    if(!target)return;
    if(target.closest("#tiDetailMount .ti-walkaround")&&target.matches("button,select"))return;
    if(!target.closest("#tiDetailMount")||target.matches("a[href],button,input,select,textarea,[data-action],[data-detail-path]")){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  document.addEventListener("submit",event=>{event.preventDefault();event.stopImmediatePropagation()},true);
  window.parent.postMessage({type:"SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_READY"},"*");
}else{
  setStatus("Loading SKANDI Travel Info…");
  armBootstrapWatchdog(INITIAL_BRIDGE_WATCHDOG_MS);
  post("SKANDI_PRESENTATION_READY",{pageKey:"travelInfo"});
  post("TRAVEL_INFO_READY",{settings:{language:STATE.language},protocolVersion:VERSION});
}

let tiFidsMinute=Math.floor(Date.now()/60000);
setInterval(()=>{
  const x=STATE.activeDetail;
  if(document.hidden||!x||x._library!=="airports")return;
  tiAirportClock();
  if(STATE.activeAirportTab!=="flight-info")return;
  const minute=Math.floor(Date.now()/60000);
  if(minute!==tiFidsMinute){
    tiFidsMinute=minute;
    const iata=tiAirportIata(x),type=STATE.activeAirportBoardType||"departures";
    const entry=STATE.airportFlights.get(tiAirportCacheKey(iata,type));
    if(entry&&(entry.localDay!==tiFidsLocalDay(iata)||Date.now()-entry.received>=60000))tiAirportRequestFlights(x,type,true);
    else if(entry&&!entry.error)tiRenderAirportFlights();
  }
  tiAdvanceCodeshareTicker();
},3500);

window.SKANDITravelInfo={
  refresh:retryData,
  openMyTrips:()=>post("TRAVEL_INFO_OPEN_MY_TRIPS",{}),
  navigate:path=>{if(safeInternal(path))post("TRAVEL_INFO_NAVIGATE",{path})},
  openInsurance:()=>post("TRAVEL_INFO_OPEN_INSURANCE",{}),
  openSpecialAssistance:()=>post("TRAVEL_INFO_NAVIGATE",{path:"/travel-info/special-assistance"}),
  version:"V12"
};
window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change",()=>{const x=STATE.activeDetail;if(x?._library!=="airports")return;const host=$("tiFidsAirportBrand");if(host){host.innerHTML=airportFids.airportBrand({...tiAirportResolved(x),iata:tiAirportIata(x)});airportFids.bindAirportBrand(host);}if(STATE.activeAirportTab==="flight-info")tiRenderAirportFlights();});
})();
