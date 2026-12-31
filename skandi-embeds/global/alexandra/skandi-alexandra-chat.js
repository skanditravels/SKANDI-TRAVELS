(() => {
  "use strict";
  const SOURCE = "SKANDI_SUPPORT_CHAT", PARENT = "SKANDI_WIX_PARENT";
  const ALEX_TOPIC = "lk.chat", HUMAN_TOPIC = "skandi.support.chat";
  const GREETING = {
    EN: ["Where would you like to go next?", "Dismiss Alexandra’s greeting"],
    SV: ["Vart vill du resa härnäst?", "Stäng Alexandras hälsning"],
    NO: ["Hvor vil du reise neste gang?", "Lukk Alexandras hilsen"],
    DA: ["Hvor vil du rejse hen næste gang?", "Luk Alexandras hilsen"],
    FI: ["Minne haluaisit matkustaa seuraavaksi?", "Sulje Alexandran tervehdys"],
    ES: ["¿Adónde te gustaría viajar ahora?", "Cerrar el saludo de Alexandra"],
    FR: ["Où aimeriez-vous voyager ensuite ?", "Fermer le message d’Alexandra"],
    DE: ["Wohin möchten Sie als Nächstes reisen?", "Alexandras Begrüßung schließen"],
    TH: ["ทริปต่อไปอยากไปที่ไหนคะ", "ปิดคำทักทายของอเล็กซานดรา"]
  };
  const $ = id => document.getElementById(id);
  const clean = (value, length = 30000) => String(value ?? "").trim().slice(0, length);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  const instance = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const host = $("launcher").parentElement;
  host.classList.toggle("alex-inline", host.parentElement?.id === "skandi-support-chat-root");
  const portrait = $("alexandraPortrait"), portraitImage = $("alexandraPortraitImage");
  let portraitReady = portraitImage.complete && portraitImage.naturalWidth > 0;
  let boot = {}, mode = "ALEXANDRA", caseId = "", pagePath = "/about/support";
  let transcript = [], room = null, roomSession = null, roomEpoch = 0, connecting = false;
  let liveChat = null;
  let active = false, configured = false, loggedIn = false, humanPending = false, sending = false, lastSend = "", open = false;
  let connectionRequested = false, panelFocusTimer;
  let agentActive = false, agentRequest = "", agentTimer, agentDraft = "";

  // The order follows the five supported customer languages. Article content
  // and support topics always come from the existing Help Center bootstrap.
  const languages = ["EN", "SV", "NO", "DA", "FI"];
  const copy = {
    ai: "AI travel assistant|AI-reseassistent|KI-reiseassistent|AI-rejseassistent|Tekoälymatka-avustaja",
    thinking: "Checking…|Kontrollerar…|Sjekker…|Tjekker…|Tarkistetaan…",
    replyUnavailable: "Reply unavailable|Svar saknas|Svar mangler|Svar mangler|Ei vastausta",
    noReply: "Alexandra couldn’t finish her reply. Reconnect and try again, or open Quick help.|Alexandra kunde inte slutföra sitt svar. Anslut igen och försök på nytt eller öppna Snabbhjälp.|Alexandra kunne ikke fullføre svaret. Koble til igjen og prøv på nytt, eller åpne Hurtighjelp.|Alexandra kunne ikke afslutte sit svar. Opret forbindelse igen og prøv igen, eller åbn Hurtig hjælp.|Alexandran vastaus jäi kesken. Yhdistä uudelleen ja yritä uudestaan tai avaa pikaohje.",
    flightStatus: "Flight status|Flygstatus|Flystatus|Flystatus|Lennon tila",
    lookupUnavailable: "I couldn’t check that information right now. Please try again in a moment.|Jag kunde inte kontrollera uppgifterna just nu. Försök igen om en stund.|Jeg kunne ikke sjekke dette nå. Prøv igjen om litt.|Jeg kunne ikke tjekke oplysningerne lige nu. Prøv igen om lidt.|En voinut tarkistaa tietoja juuri nyt. Yritä hetken kuluttua uudelleen.",
    noMatch: "I couldn’t find a matching result. Check the spelling or try a more specific name.|Jag hittade ingen träff. Kontrollera stavningen eller ange ett mer specifikt namn.|Jeg fant ingen treff. Sjekk stavemåten eller oppgi et mer presist navn.|Jeg fandt ingen resultater. Tjek stavningen, eller angiv et mere præcist navn.|En löytänyt vastaavaa tulosta. Tarkista kirjoitusasu tai kokeile tarkempaa nimeä.",
    private: "Please leave out private details and internal information. Use the support form for personal help.|Utelämna privata uppgifter och intern information. Använd supportformuläret för personlig hjälp.|Utelat private opplysninger og intern informasjon. Bruk kontaktskjemaet for personlig hjelp.|Undlad private oplysninger og interne detaljer. Brug kontaktformularen til personlig hjælp.|Jätä yksityiset ja sisäiset tiedot pois. Käytä tukilomaketta henkilökohtaiseen apuun.",
    agentError: "I couldn’t verify an answer. Your draft is here. Try again or open Quick help.|Jag kunde inte bekräfta svaret. Utkastet finns kvar. Försök igen eller öppna Snabbhjälp.|Jeg kunne ikke bekrefte svaret. Utkastet er her. Prøv igjen eller åpne Hurtighjelp.|Jeg kunne ikke bekræfte svaret. Din kladde er her. Prøv igen, eller åbn Hurtig hjælp.|En voinut vahvistaa vastausta. Luonnos on tallessa. Yritä uudelleen tai avaa pikaohjeet.",
    welcome: "Hi, I’m Alexandra.|Hej, jag heter Alexandra.|Hei, jeg heter Alexandra.|Hej, jeg hedder Alexandra.|Hei, olen Alexandra.",
    choose: "I’m SKANDI’s digital travel assistant. Tell me what a good trip feels like, even if you’re still deciding where to go.|Jag är SKANDIs digitala reseassistent. Berätta hur du vill ha det på resan, även om du inte valt resmål än.|Jeg er SKANDIs digitale reiseassistent. Fortell meg hvordan du vil ha det på reisen, selv om du ikke har valgt reisemål ennå.|Jeg er SKANDIs digitale rejseassistent. Fortæl mig, hvad du drømmer om, også selvom du ikke har valgt et rejsemål endnu.|Olen SKANDIn digitaalinen matka-avustaja. Kerro, millaisesta matkasta haaveilet, vaikka et olisi vielä valinnut kohdetta.",
    findingHotels: "Checking SKANDI hotels…|Söker bland SKANDIs hotell…|Søker blant SKANDIs hoteller…|Søger blandt SKANDIs hoteller…|Haetaan SKANDIn hotelleja…",
    stays: "Hotels on SKANDI|Hotell hos SKANDI|Hoteller hos SKANDI|Hoteller hos SKANDI|SKANDIn hotellit",
    viewHotel: "View hotel|Visa hotell|Se hotell|Se hotel|Katso hotelli",
    central: "City centre|Centrum|Sentrum|Centrum|Keskusta",
    center: "from the centre|från centrum|fra sentrum|fra centrum|keskustasta",
    previousHotel: "Previous hotel|Föregående hotell|Forrige hotell|Forrige hotel|Edellinen hotelli",
    nextHotel: "Next hotel|Nästa hotell|Neste hotell|Næste hotel|Seuraava hotelli",
    bags: "What baggage can I bring?|Hur mycket bagage får jag ta med?|Hvor mye bagasje kan jeg ta med?|Hvor meget bagage må jeg tage med?|Paljonko matkatavaroita voin ottaa mukaan?",
    checkin: "How do I check in for my flight?|Hur checkar jag in på flyget?|Hvordan sjekker jeg inn på flyet?|Hvordan tjekker jeg ind på flyet?|Miten teen lähtöselvityksen?",
    connection: "How do I find my connecting flight?|Hur hittar jag mitt anslutningsflyg?|Hvordan finner jeg neste fly?|Hvordan finder jeg mit næste fly?|Miten löydän jatkolentoni?",
    hotel: "Can you help me find hotels?|Kan du hjälpa mig att hitta hotell?|Kan du hjelpe meg å finne hotell?|Kan du hjælpe mig med at finde hoteller?|Voitko auttaa minua löytämään hotellin?",
    transfer: "How do I get to my hotel?|Hur tar jag mig till hotellet?|Hvordan kommer jeg meg til hotellet?|Hvordan kommer jeg til hotellet?|Miten pääsen hotellille?",
    plan: "Where should I go on my next trip?|Vart ska jag resa nästa gång?|Hvor bør jeg reise neste gang?|Hvor skal jeg rejse hen næste gang?|Minne lähtisin seuraavaksi?",
    docs: "Where are my travel documents?|Var hittar jag mina resehandlingar?|Hvor finner jeg reisedokumentene mine?|Hvor finder jeg mine rejsedokumenter?|Mistä löydän matkustusasiakirjani?",
    payment: "My payment didn’t go through. What now?|Betalningen gick inte igenom. Vad gör jag?|Betalingen gikk ikke gjennom. Hva gjør jeg?|Betalingen gik ikke igennem. Hvad gør jeg?|Maksu ei onnistunut. Mitä teen?",
    confirm: "How do I know if my order is confirmed?|Hur vet jag om min beställning är bekräftad?|Hvordan vet jeg om bestillingen er bekreftet?|Hvordan ved jeg, om min bestilling er bekræftet?|Mistä tiedän, onko tilaukseni vahvistettu?",
    change: "How do I change a booking?|Hur ändrar jag en bokning?|Hvordan endrer jeg en bestilling?|Hvordan ændrer jeg en booking?|Miten muutan varausta?",
    review: "What should I check before paying?|Vad ska jag kontrollera innan jag betalar?|Hva bør jeg sjekke før jeg betaler?|Hvad skal jeg tjekke, før jeg betaler?|Mitä tarkistan ennen maksamista?",
    privacy: "Keep passwords, card and passport numbers private.|Dela aldrig lösenord, kort- eller passnummer.|Ikke del passord, kortnummer eller passnummer.|Del aldrig adgangskoder, kort- eller pasnumre.|Älä jaa salasanoja, kortti- tai passinumeroita.",
    find: "Quick help|Snabbhjälp|Hurtighjelp|Hurtig hjælp|Pikaohjeet",
    request: "Support request|Supportärende|Henvendelse|Supportanmodning|Tukipyyntö",
    back: "Back|Tillbaka|Tilbake|Tilbage|Takaisin",
    articles: "Search Help Center articles|Sök i hjälpcentret|Søk i hjelpesenteret|Søg i hjælpecentret|Hae ohjekeskuksesta",
    noResults: "No matches. Try another word or ask Alexandra.|Inga träffar. Prova ett annat ord eller fråga Alexandra.|Ingen treff. Prøv et annet ord eller spør Alexandra.|Ingen resultater. Prøv et andet ord eller spørg Alexandra.|Ei osumia. Kokeile toista sanaa tai kysy Alexandralta.",
    empty: "No articles available. You can still send a support request.|Inga artiklar tillgängliga. Du kan skicka ett supportärende.|Ingen artikler tilgjengelig. Du kan sende en henvendelse.|Ingen artikler tilgængelige. Du kan sende en supportanmodning.|Artikkeleita ei ole saatavilla. Voit lähettää tukipyynnön.",
    loading: "Loading help…|Hämtar hjälp…|Laster inn hjelp…|Henter hjælp…|Ladataan ohjeita…",
    results: "Articles|Artiklar|Artikler|Artikler|Artikkelit",
    more: "Show more|Visa fler|Vis flere|Vis flere|Näytä lisää",
    destinations: "Destinations|Resmål|Reisemål|Rejsemål|Matkakohteet",
    myTrips: "My trips|Mina resor|Mine reiser|Mine rejser|Omat matkat",
    travelInfo: "Travel info|Reseinformation|Reiseinfo|Rejseinfo|Matkatiedot",
    role: "Digital travel assistant|Digital reseassistent|Digital reiseassistent|Digital rejseassistent|Digitaalinen matka-avustaja",
    team: "Customer Service|Kundservice|Kundeservice|Kundeservice|Asiakaspalvelu",
    agent: "Customer Service agent|Kundservicemedarbetare|Kundebehandler|Kundeservicemedarbejder|Asiakaspalvelija",
    chat: "Chat with Alexandra|Chatta med Alexandra|Chat med Alexandra|Chat med Alexandra|Keskustele Alexandran kanssa",
    minimize: "Minimize chat|Minimera chatten|Minimer chatten|Minimér chat|Pienennä keskustelu",
    type: "Write a message…|Skriv ett meddelande…|Skriv en melding…|Skriv en besked…|Kirjoita viesti…",
    send: "Send|Skicka|Send|Send|Lähetä",
    you: "You|Du|Du|Du|Sinä",
    unread: "New messages|Nya meddelanden|Nye meldinger|Nye beskeder|Uudet viestit",
    latest: "Latest message ↓|Senaste meddelandet ↓|Siste melding ↓|Seneste besked ↓|Uusin viesti ↓",
    retry: "Reconnect|Anslut igen|Koble til igjen|Opret forbindelse igen|Yhdistä uudelleen",
    busy: "Connecting…|Ansluter…|Kobler til…|Opretter forbindelse…|Yhdistetään…",
    ready: "Ready|Redo|Klar|Klar|Valmis",
    signIn: "Sign in for live chat with Customer Service. You can still send a support request here.|Logga in för att chatta med kundservice. Du kan skicka ett supportärende här.|Logg inn for å chatte med kundeservice. Du kan sende en henvendelse her.|Log ind for at chatte med kundeservice. Du kan sende en supportanmodning her.|Kirjaudu sisään keskustellaksesi asiakaspalvelun kanssa. Voit lähettää tukipyynnön täällä.",
    handingOver: "Connecting to Customer Service with your conversation history…|Ansluter till kundservice med din chatthistorik…|Kobler til kundeservice med samtaleloggen din…|Opretter forbindelse til kundeservice med din chathistorik…|Yhdistetään asiakaspalveluun ja välitetään keskusteluhistoria…",
    handoffFailed: "Could not confirm the handoff. Check your support cases before trying again.|Överlämningen kunde inte bekräftas. Kontrollera dina ärenden innan du försöker igen.|Kunne ikke bekrefte overføringen. Sjekk sakene dine før du prøver igjen.|Overdragelsen kunne ikke bekræftes. Tjek dine sager, før du prøver igen.|Siirtoa ei voitu vahvistaa. Tarkista tukipyyntösi ennen uutta yritystä.",
    queued: "In queue|I kö|I kø|I kø|Jonossa",
    ended: "Ended|Avslutad|Avsluttet|Afsluttet|Päättynyt",
    connected: "Connected|Ansluten|Tilkoblet|Forbundet|Yhdistetty",
    offline: "Disconnected|Frånkopplad|Frakoblet|Afbrudt|Yhteys katkennut",
    endedSession: "The chat session ended. Reconnect to continue with your draft.|Chatten har avslutats. Anslut igen för att fortsätta med ditt utkast.|Chatten er avsluttet. Koble til igjen for å fortsette med utkastet.|Chatten er slut. Opret forbindelse igen for at fortsætte med din kladde.|Keskustelu päättyi. Jatka luonnoksesta yhdistämällä uudelleen.",
    failed: "Chat could not connect. Reconnect or use quick help.|Chatten kunde inte ansluta. Anslut igen eller använd snabbhjälpen.|Kunne ikke koble til. Prøv igjen eller bruk hurtighjelp.|Ingen forbindelse. Prøv igen eller brug hurtig hjælp.|Yhteys ei onnistunut. Yritä uudelleen tai avaa pikaohjeet.",
    unsent: "Message not sent. Your draft is still here.|Meddelandet skickades inte. Utkastet finns kvar.|Meldingen ble ikke sendt. Utkastet er her fortsatt.|Beskeden blev ikke sendt. Din kladde er her stadig.|Viestiä ei lähetetty. Luonnos on tallella.",
    fullName: "Full name|Fullständigt namn|Fullt navn|Fulde navn|Koko nimi",
    email: "Email|E-post|E-post|E-mail|Sähköposti",
    category: "Category|Kategori|Kategori|Kategori|Aihealue",
    subCategory: "Topic|Ämne|Tema|Emne|Aihe",
    stayQuestion: "What should I know about {hotel} before booking?|Vad bör jag veta om {hotel} innan jag bokar?|Hva bør jeg vite om {hotel} før jeg bestiller?|Hvad bør jeg vide om {hotel}, før jeg bestiller?|Mitä minun pitäisi tietää hotellista {hotel} ennen varaamista?",
    bookingRef: "Booking reference / PNR|Bokningsreferens / PNR|Bestillingsreferanse / PNR|Bookingreference / PNR|Varaustunnus / PNR",
    subject: "Subject|Rubrik|Overskrift|Overskrift|Otsikko",
    message: "Description|Beskrivning|Beskrivelse|Beskrivelse|Kuvaus",
    flightAirline: "Operating airline|Flygbolag som utför flygningen|Opererende flyselskap|Udførende flyselskab|Lennon operoiva yhtiö",
    flightNumber: "Flight number|Flygnummer|Flynummer|Flynummer|Lennon numero",
    depAirport: "Departure airport|Avreseflygplats|Avreiseflyplass|Afrejselufthavn|Lähtökenttä",
    arrAirport: "Arrival airport|Ankomstflygplats|Ankomstflyplass|Ankomstlufthavn|Saapumiskenttä",
    hasPir: "Have you filed a baggage report (PIR)?|Har du gjort en bagageanmälan (PIR)?|Har du meldt fra om bagasjen (PIR)?|Har du lavet en bagagerapport (PIR)?|Oletko tehnyt matkatavarailmoituksen (PIR)?",
    pirNumber: "PIR number|PIR-nummer|PIR-nummer|PIR-nummer|PIR-numero",
    bagTag: "Bag tag number|Bagagetaggsnummer|Bagasjelappnummer|Bagagemærkenummer|Matkatavaratunniste",
    bagType: "Type of bag|Typ av väska|Type bagasje|Bagagetype|Laukun tyyppi",
    bagColor: "Color|Färg|Farge|Farve|Väri",
    bagBrand: "Brand or identifying features|Märke eller kännetecken|Merke eller kjennetegn|Mærke eller kendetegn|Merkki tai tuntomerkit",
    select: "Select|Välj|Velg|Vælg|Valitse",
    yes: "Yes|Ja|Ja|Ja|Kyllä",
    no: "No|Nej|Nei|Nej|Ei",
    required: "* Required fields|* Obligatoriska fält|* Obligatoriske felt|* Obligatoriske felter|* Pakolliset kentät",
    invalid: "Complete this field.|Fyll i fältet.|Fyll ut feltet.|Udfyld feltet.|Täytä kenttä.",
    invalidEmail: "Enter a valid email.|Ange en giltig e-postadress.|Skriv inn en gyldig e-postadresse.|Angiv en gyldig e-mailadresse.|Anna kelvollinen sähköpostiosoite.",
    min: "Minimum characters|Minsta antal tecken|Minste antall tegn|Mindste antal tegn|Merkkejä vähintään",
    submit: "Submit request|Skicka ärende|Send henvendelse|Send anmodning|Lähetä pyyntö",
    submitting: "Sending…|Skickar…|Sender…|Sender…|Lähetetään…",
    created: "Support request created|Supportärende skapat|Henvendelsen er registrert|Supportanmodning oprettet|Tukipyyntö luotu",
    unconfirmed: "Request unconfirmed. Check for confirmation before sending again.|Ärendet är inte bekräftat. Kontrollera om du fått en bekräftelse innan du skickar igen.|Henvendelsen er ikke bekreftet. Se etter bekreftelse før du sender igjen.|Anmodningen er ikke bekræftet. Tjek, om du har fået en bekræftelse, før du sender igen.|Pyyntöä ei ole vahvistettu. Tarkista vahvistus ennen kuin lähetät uudelleen."
  };
  let language = 0;
  const tr = key => copy[key].split("|")[language];
  let area = "general", shortcuts = [], unread = 0, bootReceived = false;
  let sheet = null, returnFocus = null, formRequest = "", formTimer, humanRequest = "";
  const thread = host.querySelector(".alex-thread");
  const shell = host.querySelector(".chat-shell");
  const mobilePanel = () => window.matchMedia?.("(max-width: 1020px)")?.matches;
  function focusConversation() {
    const showThread = mobilePanel() || (!$("alexWelcome").hidden && !$("input").value);
    (showThread ? thread : $("input")).focus({ preventScroll:true });
  }
  const fields = {
    fullName: $("contactName"), email: $("contactEmail"), category: $("category"), subCategory: $("topic"),
    bookingRef: $("bookingRef"), subject: $("subject"), message: $("description"),
    flightAirline: $("alexAirline"), flightNumber: $("alexFlight"), depAirport: $("alexOrigin"), arrAirport: $("alexDestination"),
    hasPir: $("hasPir"), pirNumber: $("pirNumber"), bagTag: $("bagTag"), bagType: $("bagType"),
    bagColor: $("bagColor"), bagBrand: $("bagBrand")
  };
  function updatePortrait() {
    const destination = open ? $("avatarSlot") : $("launcher");
    if (portrait.parentElement !== destination) destination.prepend(portrait);
    const showPortrait = portraitReady && (!open || mode === "ALEXANDRA");
    portrait.hidden = !showPortrait;
    $("launcherFallback").hidden = portraitReady;
    $("avatarFallback").hidden = open && showPortrait;
  }
  portraitImage.addEventListener("load", () => { portraitReady = true; updatePortrait(); });
  portraitImage.addEventListener("error", () => { portraitReady = false; updatePortrait(); });
  updatePortrait();

  function post(type, payload = {}) {
    const requestId = Date.now() + "-" + Math.random().toString(36).slice(2, 10);
    window.parent.postMessage({ source: SOURCE, type, requestId, payload: { ...payload, instance } }, "*");
    return requestId;
  }

  const questions = {
    general: ["hotel", "plan", "bags"], flight: ["checkin", "bags", "connection"],
    explore: ["hotel", "transfer", "plan"], checkout: ["review", "payment", "confirm"],
    account: ["docs", "change", "confirm"]
  };
  function button(text, click) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = text;
    control.onclick = click;
    return control;
  }
  function welcome() {
    $("alexWelcome").hidden = mode !== "ALEXANDRA" || Boolean($("messages").childElementCount);
    $("alexPrompts").hidden = Boolean($("input").value);
    host.querySelector('[data-ac="choose"]').hidden = $("alexPrompts").hidden;
  }
  function renderPrompts() {
    $("alexPrompts").replaceChildren(...questions[area].map(key => button(tr(key), () => {
      if ($("input").value || $("input").disabled) return;
      $("input").value = tr(key);
      $("input").dispatchEvent(new Event("input", { bubbles: true }));
      $("input").focus({ preventScroll:true });
    })));
    welcome();
  }
  function updateUnread() {
    $("alexUnread").hidden = !unread;
    $("alexUnread").textContent = unread > 9 ? "9+" : String(unread);
    $("launcher").setAttribute("aria-label", (mode === "ALEXANDRA" ? tr("chat") : tr("team")) +
      (unread ? ". " + tr("unread") + " " + unread : ""));
  }
  function nearEnd() { return thread.scrollHeight - thread.clientHeight - thread.scrollTop < 48; }
  function latest() {
    thread.scrollTop = thread.scrollHeight;
    $("alexJump").hidden = true;
  }
  thread.addEventListener("scroll", () => { $("alexJump").hidden = nearEnd(); });
  $("alexJump").onclick = () => { latest(); focusConversation(); };
  function showSheet(target, focusTarget) {
    if (sheet === target) return;
    if (sheet) sheet.classList.remove("open");
    else returnFocus = document.activeElement;
    clearTimeout(panelFocusTimer);
    sheet = target;
    shell.inert = true;
    sheet.classList.add("open");
    if (open) focusTarget.focus({ preventScroll:true });
  }
  function closeSheet() {
    sheet?.classList.remove("open");
    sheet = null;
    shell.inert = false;
    if (open && host.contains(returnFocus) && returnFocus !== $("input")) returnFocus.focus({ preventScroll:true });
    else if (open) focusConversation();
    returnFocus = null;
    if (unread && open) { unread = 0; updateUnread(); latest(); }
  }
  host.addEventListener("keydown", event => {
    if (!open || event.key !== "Escape" || event.isComposing) return;
    event.stopPropagation();
    if (sheet) closeSheet();
    else $("closeBtn").click();
  });

  // Search only the public summaries already delivered to this widget.
  const fold = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function renderAnswers(limit = 6) {
    const tokens = fold($("alexLookup").value).split(/\s+/).filter(Boolean);
    const articles = Array.isArray(boot.articles) ? boot.articles : [];
    const matches = [];
    for (const item of articles) {
      const title = clean(item?.title, 240), summary = clean(item?.summary || item?.excerpt, 1000);
      if (!title || !summary) continue;
      const name = fold(title), body = fold([summary, item.category, item.keywords].join(" "));
      if (!tokens.every(token => name.includes(token) || body.includes(token))) continue;
      matches.push({ title, summary, score: tokens.filter(token => name.includes(token)).length });
    }
    matches.sort((a, b) => b.score - a.score);
    $("alexResultStatus").textContent = !bootReceived ? tr("loading") : matches.length
      ? tr("results") + " · " + matches.length : tr(articles.length ? "noResults" : "empty");
    const results = $("alexResults");
    results.replaceChildren();
    for (const match of matches.slice(0, limit)) {
      const entry = document.createElement("details"), title = document.createElement("summary"), body = document.createElement("p");
      title.textContent = match.title;
      body.textContent = match.summary;
      entry.append(title, body);
      results.append(entry);
    }
    if (matches.length > limit) results.append(button(tr("more"), () => {
      const expanded = [...results.querySelectorAll("details")].map(item => item.open);
      renderAnswers(limit + 6);
      expanded.forEach((value, i) => { results.children[i].open = value; });
      results.children[limit]?.querySelector("summary")?.focus();
    }));
  }
  function renderTools() {
    const keys = ["myTrips", "travelInfo", "destinations"].filter(key => shortcuts.includes(key) && area !== "checkout");
    $("alexTools").replaceChildren(...keys.map(key => button(tr(key), () => {
      closeSheet();
      $("closeBtn").click();
      post("SUPPORT_CHAT_NAVIGATE", { shortcut: key });
    })));
  }
  $("alexFind").onclick = () => {
    renderAnswers();
    showSheet($("alexAnswers"), mobilePanel() ? $("alexAnswersClose") : $("alexLookup"));
  };
  $("alexLookup").oninput = () => renderAnswers();
  $("alexAnswersClose").onclick = closeSheet;
  function snapshot() {
    if (active) post("SUPPORT_CHAT_SNAPSHOT", { messages: transcript.slice(-18), draft: $("input").value });
  }
  function setViewport() {
    if (Math.abs((window.visualViewport?.scale ?? 1) - 1) >= .02) return;
    const height = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight;
    host.style.setProperty("--vvh", `${Math.round(height)}px`);
  }
  setViewport();
  window.addEventListener("resize", setViewport);
  window.visualViewport?.addEventListener("resize", setViewport);
  window.visualViewport?.addEventListener("scroll", setViewport);
  window.addEventListener("pagehide", snapshot);

  function setPanel(show, focus = false) {
    open = show;
    $("panel").classList.toggle("open", show);
    $("launcher").classList.toggle("hidden", show);
    $("launcher").setAttribute("aria-expanded", String(show));
    if (show) {
      $("alexandraGreeting").hidden = true;
      if (unread && !sheet) { unread = 0; updateUnread(); latest(); }
    }
    updatePortrait();
    clearTimeout(panelFocusTimer);
    if (show) {
      setViewport();
      if (focus) panelFocusTimer = setTimeout(() => {
        // A traveller may already have tapped the composer while the panel opened.
        if ($("panel").contains(document.activeElement)) return;
        if (sheet) sheet.querySelector("button")?.focus({ preventScroll:true });
        else focusConversation();
      }, 80);
    } else $("input").blur();
  }
  function disconnect() {
    cancelLookups();
    resetAgent();
    liveChat?.stop();
    liveChat = null;
    roomEpoch++;
    const previous = room;
    room = null;
    roomSession = null;
    connecting = false;
    sending = false;
    try { Promise.resolve(previous?.disconnect()).catch(() => {}); } catch (_) {}
  }
  function commandState() {
    const disabled = humanPending || mode === "QUEUED" || mode === "CLOSED";
    $("input").disabled = disabled;
    $("sendBtn").disabled = disabled || sending || (connecting && !liveChat) || connectionRequested ||
      Boolean(liveChat?.queued || liveChat?.waiting);
  }
  let connection = "ready";
  function presence(value) {
    connection = value;
    const status = humanPending ? "busy" : mode === "QUEUED" ? "queued" : mode === "CLOSED" ? "ended" : connection;
    $("presenceText").textContent = tr(status);
    host.dataset.presence = status;
    $("alexRetry").hidden = status !== "offline";
  }
  function unavailable(reason = "failed") {
    connectionRequested = false;
    presence("offline");
    commandState();
    if ($("messages").lastElementChild?.textContent !== tr(reason)) system(tr(reason));
  }
  function setMode(value) {
    mode = value;
    const human = value !== "ALEXANDRA";
    $("agentName").textContent = human ? "SKANDI " + tr("team") : "Alexandra";
    $("agentRole").textContent = tr(human ? "agent" : agentActive ? "ai" : "role");
    host.querySelector('.composer [data-ac="privacy"]').textContent =
      (agentActive && !human ? "OpenAI · " : "") + tr("privacy");
    $("avatarFallback").textContent = human ? "S" : "A";
    updatePortrait();
    updateUnread();
    welcome();
    presence(connection);
    commandState();
  }
  function render(kind, content, name = "") {
    const element = document.createElement("div");
    element.className = `msg ${kind}`;
    element.innerHTML = (name ? `<strong>${esc(name)}</strong>` : "") + esc(content);
    const follow = !$("alexWelcome").hidden || nearEnd() || kind === "mine";
    $("messages").appendChild(element);
    welcome();
    if (follow) requestAnimationFrame(latest);
    else $("alexJump").hidden = false;
    return element;
  }
  function system(text) { if (text) render("system", text); }
  // Keep all message content as plain text, including during a streamed reply.
  function assistantText(text) {
    return text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/^\s*[-*] +/gm, "• ");
  }
  function renderMessage(item) {
    return render(item.role === "user" ? "mine" : "remote", item.role === "assistant" ? assistantText(item.content) : item.content, { user: tr("you"), assistant: "Alexandra", agent: "SKANDI " + tr("team") }[item.role]);
  }
  function message(role, content) {
    const text = clean(content);
    if (!text) return;
    const item = { role, content: text };
    if (role !== "user" && (!open || sheet)) { unread++; updateUnread(); }
    transcript.push(item);
    if (transcript.length > 60) transcript.shift();
    const element = renderMessage(item);
    snapshot();
    return element;
  }

  function applyBoot(payload) {
    boot = payload;
    bootReceived = true;
    if (sheet === $("alexAnswers")) renderAnswers();
    loggedIn = Boolean(payload.loggedIn || payload.profile?.memberId);
    const profile = payload.profile || {};
    if (!$("contactName").value) $("contactName").value = clean(profile.displayName || [profile.firstName, profile.lastName].filter(Boolean).join(" "), 200);
    if (!$("contactEmail").value) $("contactEmail").value = clean(profile.email, 254);
    if (formRequest) return;
    const category = $("category").value, topic = $("topic").value;
    $("category").innerHTML = (payload.workflows || []).map(workflow => `<option value="${esc(workflow.key)}">${esc(workflow.title || workflow.key)}</option>`).join("") || '<option value="general">General Support</option>';
    if ([...$("category").options].some(option => option.value === category)) $("category").value = category;
    updateTopics();
    if ([...$("topic").options].some(option => option.value === topic)) $("topic").value = topic;
  }
  function workflow() { return (boot.workflows || []).find(item => item.key === $("category").value); }
  function updateTopics() {
    $("topic").innerHTML = (workflow()?.topics || [{ key: "general-question", title: "General Question" }])
      .map(item => `<option value="${esc(item.key)}">${esc(item.title || item.key)}</option>`).join("");
    $("alexFlightFields").classList.toggle("hidden", fields.category.value !== "flight");
    $("baggageFields").classList.toggle("hidden", fields.category.value !== "baggage");
    updatePir();
  }
  function updatePir() {
    const baggage = fields.category.value === "baggage";
    const advice = $("alexPirAdvice");
    $("pirWrap").classList.toggle("hidden", !baggage || fields.hasPir.value !== "yes");
    advice.textContent = baggage && fields.hasPir.value === "no" ? workflow()?.guidance?.noPir || "" : "";
    advice.classList.toggle("hidden", !advice.textContent);
    const required = new Set(["fullName", "email", "subject", "message", ...(workflow()?.requiredFields || [])]);
    for (const rule of workflow()?.conditionalRequirements || []) {
      if (fields[rule.when?.field]?.value === rule.when?.equals) {
        for (const key of rule.required || []) required.add(key);
      }
    }
    for (const [key, field] of Object.entries(fields)) {
      field.disabled = Boolean(field.closest(".hidden"));
      field.required = !field.disabled && required.has(key);
      const label = field.parentElement.querySelector("label");
      label.htmlFor = field.id;
      label.textContent = tr(key) + (field.required ? " *" : "");
      if (field.disabled) clearFieldError(field);
    }
  }
  function openForm(prefill = {}) {
    if (!formRequest && !formDirty && !awaitingConfirmation) {
      if ([...fields.category.options].some(option => option.value === prefill?.category)) {
        fields.category.value = prefill.category;
        updateTopics();
      }
      if (prefill?.subject) fields.subject.value = clean(prefill.subject, 240);
      if (prefill?.message) fields.message.value = clean(prefill.message, 12000);
    }
    showSheet($("formSheet"), $("formClose"));
  }
  let formDirty = false, awaitingConfirmation = "";
  function clearFieldError(field) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
    field.parentElement.querySelector(".alex-field-error")?.remove();
  }
  function validateRequest() {
    let first;
    for (const [name, field] of Object.entries(fields)) {
      clearFieldError(field);
      if (field.disabled) continue;
      const value = clean(field.value);
      const min = name === "subject" ? 3 : name === "message" ? 5 : 0;
      const problem = field.required && !value ? tr("invalid")
        : name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? tr("invalidEmail")
        : value.length < min ? tr("min") + " · " + min : "";
      if (!problem) continue;
      const hint = document.createElement("small");
      hint.id = field.id + "-problem";
      hint.className = "alex-field-error";
      hint.textContent = problem;
      field.after(hint);
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", hint.id);
      first ||= field;
    }
    first?.focus();
    return !first;
  }
  function lockForm(requestId) {
    clearTimeout(formTimer);
    formRequest = requestId;
    $("formSheet").querySelector(".sheet-body").inert = Boolean(requestId);
    $("submitForm").disabled = Boolean(requestId);
    $("submitForm").textContent = tr(requestId ? "submitting" : "submit");
    $("formSheet").setAttribute("aria-busy", String(Boolean(requestId)));
  }
  function formFailure() {
    awaitingConfirmation = formRequest;
    lockForm("");
    $("formNotice").textContent = tr("unconfirmed");
    $("formNotice").classList.remove("hidden");
    if (sheet === $("formSheet") && open) $("formNotice").focus();
    else system(tr("unconfirmed"));
  }
  function resetForm() {
    lockForm("");
    formDirty = false;
    awaitingConfirmation = "";
    $("formNotice").classList.add("hidden");
    for (const [key, field] of Object.entries(fields)) {
      clearFieldError(field);
      if (key !== "fullName" && key !== "email") field.value = "";
    }
    fields.category.selectedIndex = 0;
    updateTopics();
    $("formSheet").querySelector(".sheet-body").scrollTop = 0;
  }
  function created(payload, requestId) {
    // A case created on the Help Center page must never clear a widget draft.
    if (!requestId || requestId !== (formRequest || awaitingConfirmation)) return;
    const id = clean(payload.caseId, 160);
    if (payload.ok === false || !id) return formFailure();
    if (mode === "ALEXANDRA") caseId = id;
    resetForm();
    if (sheet === $("formSheet")) closeSheet();
    system(tr("created") + (payload.caseRef ? " · " + clean(payload.caseRef, 160) : ""));
    if (!open || sheet) { unread++; updateUnread(); }
  }

  // Browsing, quick help and direct text sessions never need the room SDK.
  let clientLoad;
  function loadRoomClient() {
    if (clientLoad) return clientLoad;
    clientLoad = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const finish = () => {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        if (window.LivekitClient?.Room) resolve(window.LivekitClient);
        else reject(new Error("LiveKit client unavailable"));
      };
      const timer = setTimeout(finish, 12000);
      script.onload = script.onerror = finish;
      script.src = "https://cdn.jsdelivr.net/npm/livekit-client@2.23.0/dist/livekit-client.umd.min.js";
      document.head.appendChild(script);
    }).finally(() => { clientLoad = null; });
    return clientLoad;
  }

  // A LiveKit room can connect before the dispatched agent starts. Agent Builder
  // synchronizes text to speech and waits for a subscriber before playout starts.
  // Receive only the agent's output. Never attach it to a player or open a mic.
  function watchAlexandra(current, events, isCurrent) {
    let publication, joinTimer, replyTimer;
    const link = { ready:false, queued:"", waiting:false, check, stop, wait, finish, fail };
    function stop() {
      clearTimeout(joinTimer);
      clearTimeout(replyTimer);
    }
    function fail(reason = "failed") {
      if (!isCurrent() || !active || mode !== "ALEXANDRA") return;
      disconnect();
      unavailable(reason);
    }
    function wait() {
      link.waiting = true;
      clearTimeout(replyTimer);
      replyTimer = setTimeout(() => fail("noReply"), 30000);
      if (link.ready) presence("thinking");
      commandState();
    }
    function finish() {
      clearTimeout(replyTimer);
      link.waiting = false;
      if (link.ready) presence("connected");
      commandState();
    }
    function pending() {
      link.ready = false;
      presence("busy");
      joinTimer ??= setTimeout(() => fail(), 40000);
    }
    function check() {
      if (!isCurrent() || !active || mode !== "ALEXANDRA") return;
      if (current.state !== "connected") return pending();
      const agent = [...current.remoteParticipants.values()].find(p => p.isAgent);
      const output = agent?.getTrackPublication("microphone");
      if (output?.kind !== "audio") return pending();
      if (!output.isSubscribed) {
        pending();
        if (publication !== output) {
          publication = output;
          try { output.setSubscribed(true); } catch (_) { fail(); }
        }
        return;
      }
      if (agent.attributes?.["lk.agent.state"] === "initializing") return pending();
      clearTimeout(joinTimer);
      joinTimer = undefined;
      link.ready = true;
      presence(link.waiting ? "thinking" : "connected");
      const queued = link.queued;
      link.queued = "";
      commandState();
      if (queued && queued === clean($("input").value)) void send();
    }
    for (const event of [events.ParticipantConnected, events.ParticipantDisconnected,
      events.ParticipantAttributesChanged, events.TrackPublished, events.TrackSubscribed,
      events.TrackUnpublished, events.TrackUnsubscribed]) current.on(event, check);
    current.on(events.TrackSubscriptionFailed, (sid, participant) => {
      if (participant?.isAgent && publication?.trackSid === sid) fail();
    });
    function reconnecting() {
      if (isCurrent() && active && mode === "ALEXANDRA") { publication = null; pending(); }
    }
    current.on(events.Reconnecting, reconnecting);
    current.on(events.SignalReconnecting, reconnecting);
    current.on(events.Reconnected, check);
    pending();
    return link;
  }

  // Show the first words immediately, then extend the same escaped message
  // until the stream closes. Keep a single transcript entry and unread badge.
  async function receiveAlexandra(reader, link, isCurrent) {
    let buffer = "", bubble, item;
    const current = () => isCurrent() && active && mode === "ALEXANDRA";
    try {
      const chunks = reader[Symbol.asyncIterator] ? reader : [await reader.readAll()];
      for await (const chunk of chunks) {
        if (!current()) return;
        buffer = (buffer + chunk).slice(0, 30000);
        const text = assistantText(clean(buffer));
        if (!text) continue;
        link.wait();
        if (!bubble) {
          bubble = message("assistant", text);
          item = transcript.at(-1);
        } else {
          const follow = nearEnd();
          item.content = text;
          bubble.lastChild.textContent = text;
          if (follow) requestAnimationFrame(latest);
        }
      }
      if (!current()) return;
      if (bubble) { snapshot(); link.finish(); }
    } catch (_) {
      if (current()) link.fail("noReply");
    }
  }

  async function connectRoom(session, nextMode) {
    if (nextMode !== mode) { disconnect(); setMode(nextMode); }
    connectionRequested = false;
    if (roomSession?.roomName && roomSession.roomName === session?.roomName && (connecting || ["connected","reconnecting","signalReconnecting"].includes(room?.state))) {
      if (liveChat) liveChat.check();
      else presence(room?.state === "connected" ? "connected" : "busy");
      commandState();
      return;
    }
    if (!session?.url || !session?.token) {
      unavailable();
      commandState();
      return;
    }
    disconnect();
    const epoch = roomEpoch;
    roomSession = session;
    connecting = true;
    setMode(nextMode);
    presence("busy");
    let nextRoom, RoomEvent;
    try {
      const client = window.LivekitClient || await loadRoomClient();
      if (epoch !== roomEpoch || !active) return;
      RoomEvent = client.RoomEvent;
      nextRoom = new client.Room({ adaptiveStream: true, dynacast: true, disconnectOnPageLeave: false });
    } catch (_) {
      if (epoch === roomEpoch) {
        connecting = false;
        roomSession = null;
        unavailable();
      }
      return;
    }
    room = nextRoom;
    const isCurrent = () => epoch === roomEpoch && room === nextRoom;
    if (nextMode === "ALEXANDRA") liveChat = watchAlexandra(nextRoom, RoomEvent, isCurrent);
    const topic = nextMode === "ALEXANDRA" ? session.transcriptionTopic || "lk.transcription" : session.textTopic || HUMAN_TOPIC;
    nextRoom.registerTextStreamHandler(topic, async (reader, participant) => {
      if (!isCurrent() || !active || participant?.identity === nextRoom.localParticipant?.identity) return;
      if (nextMode === "ALEXANDRA") {
        if (!nextRoom.remoteParticipants.get(participant?.identity)?.isAgent) return;
        return receiveAlexandra(reader, liveChat, isCurrent);
      }
      try {
        const text = await reader.readAll();
        if (isCurrent() && active) message("agent", text);
      } catch (_) {}
    });
    if (nextMode === "HUMAN") {
      nextRoom.on(RoomEvent.Reconnecting, () => { if (isCurrent()) presence("busy"); });
      nextRoom.on(RoomEvent.Reconnected, () => { if (isCurrent()) presence("connected"); });
    }
    nextRoom.on(RoomEvent.Disconnected, () => {
      if (!isCurrent()) return;
      if (liveChat) return liveChat.fail(liveChat.waiting ? "noReply" : "failed");
      if (active && !connecting) unavailable();
    });
    if (nextMode === "ALEXANDRA") {
      nextRoom.registerRpcMethod("find_skandi_hotels", async data => lookup("hotels", data, isCurrent));
      nextRoom.registerRpcMethod("search_website_info", async data => lookup("info", data, isCurrent));
      nextRoom.registerRpcMethod("open_support_form", async data => {
        if (isCurrent() && active) openForm(rpcPayload(data));
        return JSON.stringify({ ok: isCurrent() && active });
      });
      nextRoom.registerRpcMethod("start_human_chat", async data => {
        if (isCurrent() && active) startHuman(rpcPayload(data));
        return JSON.stringify({ ok: isCurrent() && active });
      });
    }
    try {
      await nextRoom.connect(session.url, session.token, { autoSubscribe: false });
      if (isCurrent() && liveChat) liveChat.check();
      else if (isCurrent()) presence("connected");
      else await nextRoom.disconnect();
    } catch (_) {
      if (isCurrent()) {
        if (liveChat) liveChat.fail();
        else unavailable();
      }
    } finally {
      if (isCurrent()) { connecting = false; commandState(); }
    }
  }
  function rpcPayload(data) {
    try { return JSON.parse(data?.payload || "{}") || {}; }
    catch (_) { return {}; }
  }
  // Only a Wix reply for the current agent request may create cards. Never
  // interpret a model message, URL or Markdown image as a hotel.
  const lookups = new Map();
  const lookupFailure = JSON.stringify({ ok:false, shown:0, reason:"unavailable" });
  function cancelLookups() {
    for (const job of lookups.values()) job.finish(lookupFailure);
  }
  function lookup(kind, data, isCurrent) {
    const trusted = () => isCurrent() && active && mode === "ALEXANDRA" &&
      room?.remoteParticipants.get(data?.callerIdentity)?.isAgent === true;
    if (!trusted() || lookups.size >= 2) return lookupFailure;
    const input = rpcPayload(data);
    const params = kind === "hotels"
      ? { place:clean(input.place,120), hotel:clean(input.hotel,120), preferences:clean(input.preferences,120) }
      : { query:clean(input.query,240) };
    if (!params.place && !params.hotel && !params.query) return lookupFailure;
    const requestId = post("SUPPORT_CHAT_LOOKUP", { kind, ...params });
    const status = render("system", tr(kind === "hotels" ? "findingHotels" : "thinking"));
    return new Promise(resolve => {
      const finish = result => {
        clearTimeout(timer);
        lookups.delete(requestId);
        status.remove();
        welcome();
        resolve(result);
      };
      const timeout = Math.min(8500, Math.max(1, (Number(data.responseTimeout) || 10000) - 350));
      const timer = setTimeout(() => finish(lookupFailure), timeout);
      lookups.set(requestId, { finish, trusted, kind });
    });
  }
  function lookupResult(requestId, payload) {
    const job = lookups.get(requestId);
    if (!job) return;
    const hotels = job.kind === "hotels";
    const source = hotels ? "SKANDI_EXPLORE" : "SKANDI_PUBLIC_TRAVEL_INFO";
    if (!job.trusted() || payload.ok !== true || payload.source !== source || !Array.isArray(payload.results)) {
      job.finish(lookupFailure);
      return;
    }
    const results = payload.results.slice(0, 3);
    const cards = hotels && Array.isArray(payload.cards) ? payload.cards.slice(0, 3) : [];
    const follow = nearEnd();
    job.finish(JSON.stringify({ ok:true, source, results, shown:cards.length }));
    if (cards.length) showHotels(cards, follow);
  }
  function showHotels(cards, follow) {
    const section = document.createElement("section"), header = document.createElement("div");
    section.className = "alex-stays";
    section.setAttribute("aria-label", tr("stays"));
    const heading = document.createElement("strong");
    heading.textContent = tr("stays");
    header.append(heading);
    const rail = document.createElement("div");
    rail.className = "alex-stay-list";
    for (const card of cards) {
      const linked = card.key && area !== "checkout";
      const tile = linked ? button("", () => {
        if (area !== "checkout") post("SUPPORT_CHAT_OPEN_HOTEL", { key:card.key });
      }) : document.createElement("article");
      tile.className = "alex-stay";
      if (/^https:\/\/[^\s]+$/i.test(card.image)) {
        const photo = document.createElement("img");
        photo.alt = "";
        photo.loading = "lazy";
        photo.referrerPolicy = "no-referrer";
        photo.addEventListener("error", () => {
          if (!/^https:\/\/[^\s]+$/i.test(card.backup)) return photo.remove();
          photo.addEventListener("error", () => photo.remove(), { once:true });
          photo.src = card.backup;
        }, { once:true });
        photo.src = card.image;
        tile.append(photo);
      }
      const label = document.createElement("strong"), meta = document.createElement("span");
      label.textContent = card.name;
      meta.textContent = [card.location, card.stars ? card.stars + " ★" : "",
        card.centerKm === 0 ? tr("central") : Number.isFinite(card.centerKm) ? card.centerKm.toLocaleString(host.lang) + " km " + tr("center") : ""]
        .filter(Boolean).join(" · ");
      tile.append(label, meta);
      if (linked) {
        const action = document.createElement("b");
        action.textContent = tr("viewHotel") + " →";
        tile.append(action);
      }
      rail.append(tile);
    }
    if (cards.length > 1) {
      const back = button("‹", () => move(-1)), next = button("›", () => move(1));
      back.setAttribute("aria-label", tr("previousHotel"));
      next.setAttribute("aria-label", tr("nextHotel"));
      const step = () => rail.children[1].offsetLeft - rail.children[0].offsetLeft;
      function move(direction) { rail.scrollBy({ left:direction * step() }); }
      function arrows() {
        back.disabled = rail.scrollLeft < 2;
        next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
      }
      back.disabled = true;
      rail.addEventListener("scroll", arrows);
      header.append(back, next);
    }
    section.append(header, rail);
    $("messages").append(section);
    welcome();
    if (follow) requestAnimationFrame(latest);
    else $("alexJump").hidden = false;
  }

  function requestConnection() {
    if (!active || !["ALEXANDRA", "HUMAN"].includes(mode) || connectionRequested || connecting || ["reconnecting","signalReconnecting"].includes(room?.state)) return;
    const reconnect = Boolean(roomSession) || agentActive || connection === "offline";
    connectionRequested = true;
    presence("busy");
    commandState();
    post("SUPPORT_CHAT_START_ALEXANDRA", { reconnect });
  }
  function startHuman(details = {}) {
    if (humanPending || mode !== "ALEXANDRA") return;
    if (!loggedIn) {
      system(tr("signIn"));
      return;
    }
    humanPending = true;
    setMode("HANDOFF_PENDING");
    // A provider may already have created the case. Resume through the
    // member-authorized host without accepting a room supplied in an RPC.
    if (details?.caseId && (details.livekitSession || details.status === "queued")) {
      post("SUPPORT_CHAT_START_HUMAN", { caseId: clean(details.caseId, 160), resume: true, status: details.status });
      return;
    }
    system(tr("handingOver"));
    post("SUPPORT_CHAT_START_HUMAN", { caseId, reason: details.reason, summary: details.summary, transcript: transcript.slice(-60).map(item => ({ role: { user: "customer", assistant: "alexandra", agent: "human-agent" }[item.role], text: item.content })) });
  }
  async function applyHandoff(payload) {
    caseId = clean(payload.caseId, 160) || caseId;
    humanPending = false;
    connectionRequested = false;
    if (payload.status === "live" && payload.livekitSession) {
      if (!payload.resume) system(payload.message || "A SKANDI Customer Service agent can now join this conversation.");
      await connectRoom(payload.livekitSession, "HUMAN");
      return;
    }
    disconnect();
    setMode(payload.status === "closed" ? "CLOSED" : "QUEUED");
    system(payload.message || tr(mode === "CLOSED" ? "ended" : "queued"));
  }

  function resetAgent() {
    clearTimeout(agentTimer);
    agentRequest = agentDraft = "";
    agentActive = false;
  }
  function agentError(id, reconnect, reference) {
    if (!agentRequest || id !== agentRequest) return;
    clearTimeout(agentTimer);
    agentRequest = agentDraft = "";
    sending = false;
    if (reconnect) {
      agentActive = false;
      setMode("ALEXANDRA");
      unavailable("endedSession");
    } else {
      presence("replyUnavailable");
      const tag = typeof reference === "string" && /^AX-\d{2}$/.test(reference) ? " (" + reference + ")" : "";
      system(tr("agentError") + tag);
      commandState();
    }
  }
  function agentReply(payload, id) {
    if (!agentActive || !agentRequest || id !== agentRequest || mode !== "ALEXANDRA") return;
    const notice = ["private","noMatch","lookupUnavailable"].includes(payload.notice) ? payload.notice : "";
    const reply = notice ? tr(notice) : clean(payload.reply,1700);
    if (!reply) return agentError(id,false);
    clearTimeout(agentTimer);
    const draft = agentDraft;
    agentRequest = agentDraft = "";
    sending = false;
    presence("ready");
    commandState();
    if (clean($("input").value) === draft) { $("input").value = ""; $("input").style.height = "42px"; }
    if (notice !== "private") message("user", draft);
    const bubble = message("assistant",reply);
    const sources = Array.isArray(payload.sources) ? payload.sources.slice(0,5) : [];
    for (const source of sources) {
      if (!["travelInfo","destinations","flightStatus"].includes(source?.page)) continue;
      const caption = document.createElement("small");
      const checked = Date.parse(source.checkedAt);
      caption.textContent = [tr(source.page),clean(source.title,180),
        Number.isFinite(checked) ? new Date(checked).toISOString().slice(0,16).replace("T"," ")+" UTC" : ""].filter(Boolean).join(" · ");
      bubble.append(caption);
    }
    // A reply may suggest a named action. Only a traveler click can open a form or navigate.
    const key = payload.nextStep;
    if (key === "supportForm") bubble.append(button(tr("request"), () => openForm()));
    else if (["myTrips","destinations","travelInfo","flightStatus"].includes(key) && area !== "checkout" && shortcuts.includes(key)) {
      bubble.append(button(tr(key), () => {
        if (area === "checkout" || !shortcuts.includes(key)) return;
        $("closeBtn").click();
        post("SUPPORT_CHAT_NAVIGATE", {shortcut:key});
      }));
    }
  }
  async function send() {
    const input = $("input"), text = clean(input.value);
    if (!active || !text || sending || humanPending || mode === "QUEUED" || mode === "CLOSED") return;
    if (mode === "HUMAN" && caseId) {
      sending = true;
      lastSend = text;
      commandState();
      humanRequest = post("SUPPORT_CHAT_HUMAN_MESSAGE", { caseId, content: text });
      return;
    }
    if (mode !== "ALEXANDRA") return;
    if (agentActive) {
      sending = true;
      agentDraft = text;
      presence("thinking");
      commandState();
      agentRequest = post("SUPPORT_CHAT_AGENT_MESSAGE",{ content:text });
      const pending = agentRequest;
      agentTimer = setTimeout(() => agentError(pending,true), 18500);
      return;
    }
    if (liveChat?.queued || liveChat?.waiting) return;
    if (liveChat && !liveChat.ready) {
      liveChat.queued = text;
      snapshot();
      commandState();
      return;
    }
    if (room?.state !== "connected" || !liveChat) {
      snapshot();
      requestConnection();
      return;
    }
    sending = true;
    liveChat.wait();
    const epoch = roomEpoch;
    try {
      // Carry the current preference on each turn, including resumed rooms.
      // Only the original visitor text appears in the UI and case transcript.
      const preference = window.skandiMarket?.chosen && window.skandiMarket.settings.language;
      const replyLanguage = ({EN:'English',SV:'Swedish',NO:'Norwegian Bokmål',DA:'Danish',FI:'Finnish'})[preference];
      const turn = replyLanguage ? `[SKANDI website · reply in ${replyLanguage}]\n${text}` : text;
      await room.localParticipant.sendText(turn, { topic: roomSession?.textTopic || ALEX_TOPIC });
      if (epoch !== roomEpoch) return;
      if (clean(input.value) === text) { input.value = ""; input.style.height = "42px"; }
      message("user", text);
    } catch (_) {
      if (epoch === roomEpoch) { liveChat.finish(); system(tr("unsent")); }
    } finally {
      if (epoch === roomEpoch) { sending = false; commandState(); }
    }
  }
  async function humanMessageSaved(payload, requestId) {
    if (!sending || !humanRequest || requestId !== humanRequest) return;
    if (payload.ok === false || !payload.sentMessage || payload.caseId !== caseId) {
      sending = false;
      humanRequest = "";
      lastSend = "";
      system(tr("unsent"));
      commandState();
      return;
    }
    humanRequest = "";
    sending = false;
    const text = clean(payload.sentMessage?.content || payload.sentMessage?.body || lastSend);
    if (text && clean($("input").value) === lastSend) {
      $("input").value = "";
      $("input").style.height = "42px";
    }
    lastSend = "";
    message("user", text);
    const session = payload.livekitSession || roomSession;
    const savedCase = caseId;
    if (session && room?.state !== "connected") await connectRoom(session, "HUMAN");
    if (active && savedCase === caseId && mode === "HUMAN" && text && room?.state === "connected") {
      try {
        await room.localParticipant.sendText(text, { topic: session?.textTopic || HUMAN_TOPIC, attributes: { caseId, messageId: String(payload.sentMessage?.messageId || payload.sentMessage?.id || ""), senderType: "customer" } });
      } catch (_) { system("Your message was saved to the support case."); }
    }
    commandState();
  }
  function formPayload() {
    const fullName = clean($("contactName").value, 200), names = fullName.split(/\s+/);
    const bookingRef = clean($("bookingRef").value, 80);
    return {
      firstName: names[0] || "", lastName: names.slice(1).join(" "), fullName, email: clean($("contactEmail").value, 254),
      category: $("category").value, subCategory: $("topic").value, bookingRef, pnr: bookingRef,
      subject: clean($("subject").value, 240), message: clean($("description").value, 12000),
      ...Object.fromEntries(Object.entries(fields)
        .filter(([key, field]) => !field.disabled && field.closest("#alexFlightFields, #baggageFields"))
        .map(([key, field]) => [key, clean(field.value, field.maxLength > 0 ? field.maxLength : 80)])),
      source: "support-chat-form", sourcePage: pagePath
    };
  }

  function setGreetingLanguage(value) {
    const locale = clean(value, 16).toUpperCase().split(/[-_]/)[0];
    const code = locale === "NB" ? "NO" : locale;
    language = Math.max(0, languages.indexOf(code));
    host.lang = code === 'NO' ? 'nb' : languages[language].toLowerCase();
    const [greeting, dismiss] = GREETING[code] || GREETING.EN;
    $("greetingOpen").textContent = greeting;
    $("greetingDismiss").setAttribute("aria-label", dismiss);
    for (const element of host.querySelectorAll("[data-ac]")) element.textContent = tr(element.dataset.ac);
    $("closeBtn").setAttribute("aria-label", tr("minimize"));
    $("panel").setAttribute("aria-label", tr("chat"));
    $("input").placeholder = tr("type");
    $("input").setAttribute("aria-label", tr("type"));
    $("sendBtn").setAttribute("aria-label", tr("send"));
    $("formClose").textContent = tr("back");
    $("alexJump").textContent = tr("latest");
    $("submitForm").textContent = tr(formRequest ? "submitting" : "submit");
    fields.subject.placeholder = "";
    fields.message.placeholder = "";
    for (const option of fields.hasPir.options) option.textContent = tr(option.value || "select");
    updatePir();
    setMode(mode);
    renderPrompts();
    renderTools();
    if (sheet === $("alexAnswers")) renderAnswers();
  }
  // Only categorize the public page for draft wording. Never navigate using
  // its path or include a query string in a suggested message.
  function questionArea(path) {
    const page = String(path || "").split(/[?#]/)[0].toLowerCase();
    if (/confirmation|profile|club/.test(page)) return "account";
    if (/checkout|booking/.test(page)) return "checkout";
    if (/flight|travel-info|baggage|airport/.test(page)) return "flight";
    if (/destination|hotel|tour|package|car-rental/.test(page)) return "explore";
    return "general";
  }
  function applyHost(payload) {
    configured = true;
    active = payload.active === true;
    if (!active) cancelLookups();
    pagePath = payload.pagePath || pagePath;
    host.classList.toggle("sitewide", payload.global === true);
    host.hidden = !active;
    if (typeof payload.open === "boolean") setPanel(active && payload.open);
    if (Object.hasOwn(questions, payload.area)) area = payload.area;
    else if (payload.pagePath) area = questionArea(pagePath);
    if (Array.isArray(payload.shortcuts)) shortcuts = payload.shortcuts;
    if (payload.language) setGreetingLanguage(window.skandiMarket?.chosen ? window.skandiMarket.settings.language : payload.language);
    else { renderPrompts(); renderTools(); }
    $("alexandraGreeting").hidden = !active || open || payload.greeting !== true;
  }
  function restore(payload) {
    applyHost(payload);
    if (!active) return;
    transcript = Array.isArray(payload.messages) ? payload.messages.slice(-18) : [];
    $("messages").replaceChildren();
    transcript.forEach(renderMessage);
    $("input").value = payload.draft || "";
    caseId = clean(payload.caseId, 160);
    if (payload.human && payload.human.status !== "live") void applyHandoff({ ...payload.human, caseId });
    else if (payload.human?.status === "live" && !room) setMode("HUMAN");
    if (payload.expired) unavailable("endedSession");
    welcome();
  }
  function forceClose() {
    active = false;
    connectionRequested = false;
    sending = false;
    humanPending = false;
    lastSend = "";
    disconnect();
    caseId = "";
    transcript = [];
    loggedIn = false;
    boot = {};
    bootReceived = false;
    shortcuts = [];
    area = "general";
    unread = 0;
    connection = "ready";
    humanRequest = "";
    $("input").style.height = "42px";
    $("alexResults").replaceChildren();
    $("alexResultStatus").textContent = "";
    $("alexJump").hidden = true;
    $("messages").replaceChildren();
    for (const input of host.querySelectorAll(".composer textarea, .sheet input, .sheet textarea, .sheet select")) input.value = "";
    closeSheet();
    fields.category.replaceChildren(new Option("General Support", "general"));
    resetForm();
    renderTools();
    renderPrompts();
    setMode("ALEXANDRA");
    setPanel(false);
    $("alexandraGreeting").hidden = true;
    host.hidden = true;
  }

  function openChat() {
    if (!active) return;
    setPanel(true, true);
    post("SUPPORT_CHAT_PANEL_OPEN");
    if (!agentActive && (mode === "ALEXANDRA" || mode === "HUMAN") && (!room || room.state === "disconnected")) requestConnection();
  }
  $("launcher").onclick = openChat;
  // A booking can suggest a draft. Only the customer can send it.
  window.addEventListener("skandi-booking-help", event => {
    if (!active || area !== "checkout" || !["offer","review"].includes(event.detail?.stage)) return;
    event.preventDefault();
    openChat();
    const field = $("input");
    if (field.value.trim()) return;
    const hotel = clean(event.detail.hotel, 100);
    field.value = hotel ? tr("stayQuestion").replace("{hotel}", () => hotel) : tr("review");
    field.dispatchEvent(new Event("input", { bubbles:true }));
  });
  $("greetingOpen").onclick = openChat;
  $("greetingDismiss").onclick = () => {
    $("alexandraGreeting").hidden = true;
    post("SUPPORT_CHAT_GREETING_DISMISS");
    $("launcher").focus();
  };
  $("closeBtn").onclick = () => {
    snapshot();
    setPanel(false);
    post("SUPPORT_CHAT_PANEL_CLOSE");
    $("launcher").focus();
  };
  $("sendBtn").onclick = () => { void send(); };
  $("input").onkeydown = event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); void send(); } };
  $("input").oninput = event => {
    if (liveChat?.queued) { liveChat.queued = ""; commandState(); }
    welcome();
    event.target.style.height = "42px";
    event.target.style.height = Math.min(event.target.scrollHeight, 112) + "px";
    snapshot();
  };
  $("formBtn").onclick = () => openForm();
  $("alexRetry").onclick = requestConnection;
  $("formClose").onclick = closeSheet;
  $("category").onchange = updateTopics;
  $("hasPir").onchange = updatePir;
  $("formSheet").addEventListener("input", event => {
    formDirty = true;
    awaitingConfirmation = "";
    clearFieldError(event.target);
  });
  $("submitForm").onclick = () => {
    if (!active || formRequest || !validateRequest()) return;
    awaitingConfirmation = "";
    $("formNotice").classList.add("hidden");
    lockForm(post("SUPPORT_CHAT_SUBMIT_FORM", { input: formPayload() }));
    // Never automatically retry a write when the host fails to respond.
    formTimer = setTimeout(formFailure, 45000);
  };

  const ready = () => post("SUPPORT_CHAT_READY", { integrated: true, greetingSupported: true, agentText: true, hotelCards: true });
  window.addEventListener("message", event => {
    const msg = event.data || {}, payload = msg.payload || {};
    if (event.source !== window.parent || msg.source !== PARENT || (payload.instance && payload.instance !== instance)) return;
    const requestId = payload.requestId || msg.requestId;
    switch (msg.type) {
      case "SKANDI_MASTER_CONFIG": if (payload.settings?.language) setGreetingLanguage(payload.settings.language); break;
      case "SUPPORT_CHAT_PING": ready(); break;
      case "SUPPORT_CHAT_HOST_STATE": applyHost(payload); break;
      case "SUPPORT_CHAT_RESTORE": restore(payload); break;
      case "SUPPORT_CHAT_FORCE_CLOSE": forceClose(); break;
      case "SUPPORT_CHAT_BOOTSTRAP":
        // The published Help Center may still be on its prior Wix controller during rollout.
        if (!configured && !payload.instance) applyHost({ active: true });
        if (active) applyBoot(payload);
        break;
      case "SUPPORT_CHAT_OPEN":
        if (!active) return;
        if (payload.open !== false) setPanel(true);
        if (payload.mode === "FORM") openForm(payload.formPrefill);
        else if (payload.mode === "ALEXANDRA_AGENT") {
          if (!agentActive) disconnect();
          agentActive = true;
          connectionRequested = false;
          setMode("ALEXANDRA");
          presence(agentRequest ? "thinking" : "ready");
        }
        else if (payload.mode === "HANDOFF_PENDING") { humanPending = true; setMode("HANDOFF_PENDING"); }
        else if (payload.alexandraSession) void connectRoom(payload.alexandraSession, "ALEXANDRA");
        break;
      case "SUPPORT_CHAT_LOOKUP_RESULT": lookupResult(requestId, payload); break;
      case "SUPPORT_CHAT_AGENT_REPLY": if (active) agentReply(payload,requestId); break;
      case "SUPPORT_CHAT_HUMAN_HANDOFF": if (active) void applyHandoff(payload); break;
      case "SUPPORT_CHAT_HUMAN_MESSAGE_SAVED": if (active) void humanMessageSaved(payload, requestId); break;
      case "SUPPORT_CHAT_CASE_CREATED":
        if (active) created(payload, requestId);
        break;
      case "SUPPORT_CHAT_ERROR":
        if (!active) return;
        if (payload.action === "SUPPORT_CHAT_AGENT_MESSAGE") return agentError(requestId,payload.reconnect,payload.reference);
        if (payload.action === "SUPPORT_CHAT_SUBMIT_FORM" || (requestId && requestId === formRequest)) {
          if (formRequest && requestId === formRequest) formFailure();
          return;
        }
        if (payload.action === "connect") return unavailable();
        if (payload.action === "SUPPORT_CHAT_HUMAN_MESSAGE") {
          if (!humanRequest || humanRequest !== requestId) return;
          sending = false;
          humanRequest = "";
          lastSend = "";
          system(tr("unsent"));
        } else {
          if (humanPending) { humanPending = false; setMode("ALEXANDRA"); }
          system(payload.action === "SUPPORT_CHAT_START_HUMAN" ? tr("handoffFailed") : payload.message || tr("failed"));
        }
        commandState();
        break;
    }
  });
  window.addEventListener('skandi:market-change',({detail})=>setGreetingLanguage(detail.language));
  setGreetingLanguage(window.skandiMarket?.settings.language||"EN");
  ready();
  for (const delay of [900, 2600]) setTimeout(() => { if (!configured) ready(); }, delay);
})();
