// Installed before public page scripts. The Wix master is the first-party settings owner.
// An explicit choice is mirrored for sandboxed embeds and never inferred from the default EN/USD.
(function installMarket(catalog) {
  'use strict';
  const root = document.getElementById('skandi-shell-root');
  if (!root || root.dataset.skandiFamily !== 'public' || window.skandiMarket) return;
  const storageKey = 'skandi_market_v1';
  const markets = [
    ['EN','USD','en-US','United States','English','Please select your market','Market','Close'],
    ['SV','SEK','sv-SE','Sverige','Svenska','Välj din marknad','Marknad','Stäng'],
    ['NO','NOK','nb-NO','Norge','Norsk','Velg marked','Marked','Lukk'],
    ['DA','DKK','da-DK','Danmark','Dansk','Vælg dit marked','Marked','Luk'],
    ['FI','EUR','fi-FI','Suomi','Suomi','Valitse markkina-alue','Markkina-alue','Sulje']
  ];
  const marketFor = code => markets.find(row => row[0] === code);
  const globe = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 9h18M3 15h18"/></svg>';
  // Only fixed artwork and country names from the table above enter the dialog.
  const flags = {
    SV:'<path fill="#006aa7" d="M0 0h32v20H0z"/><path d="M12 0v20M0 10h32" stroke="#fecc02" stroke-width="4"/>',
    NO:'<path fill="#ba0c2f" d="M0 0h32v20H0z"/><path d="M11 0v20M0 10h32" stroke="white" stroke-width="5"/><path d="M11 0v20M0 10h32" stroke="#00205b" stroke-width="2.7"/>',
    DA:'<path fill="#c8102e" d="M0 0h32v20H0z"/><path d="M11 0v20M0 10h32" stroke="white" stroke-width="3"/>',
    FI:'<path fill="white" d="M0 0h32v20H0z"/><path d="M11 0v20M0 10h32" stroke="#002f6c" stroke-width="5"/>',
    EN:'<path fill="#b22234" d="M0 0h32v20H0z"/>'+Array.from({length:6},(_,i)=>`<path fill="white" d="M0 ${(2*i+1)*20/13}h32v1.54H0z"/>`).join('')+
      '<path fill="#3c3b6e" d="M0 0h14.5v10.77H0z"/>'+Array.from({length:9},(_,i)=>Array.from({length:6-i%2},(_,j)=>
        `<path fill="white" transform="translate(${1.25+(i%2)*1.19+j*2.38} ${1.03+i*1.08})" d="M0-.63.15-.2.59-.2.23.08.36.52 0 .25-.36.52-.23.08-.59-.2-.15-.2Z"/>`).join('')).join('')
  };
  const flag = lang => `<svg class="sk-market-flag" aria-hidden="true" viewBox="0 0 32 20">${flags[lang]}</svg>`;
  const validate = v => {
    const lang=String(v?.language||'').trim().toUpperCase();
    const language=({SE:'SV',NB:'NO',DK:'DA'})[lang]||lang;
    const currency=String(v?.currency||'').trim().toUpperCase();
    return marketFor(language) && markets.some(row=>row[1]===currency) ? {language,currency} : null;
  };
  function remembered() {
    try { return validate(JSON.parse(localStorage.getItem(storageKey))); } catch { return null; }
  }
  const same = (a,b) => !!a && !!b && a.language===b.language && a.currency===b.currency;
  let selected=remembered(), current=selected||{language:'EN',currency:'USD'}, awaiting=null;
  let first=false, opener=null, synced=false;
  const triggers=[];
  const dialog=document.createElement('dialog');
  dialog.id='skandi-market-dialog';
  dialog.setAttribute('aria-labelledby','sk-market-title');
  dialog.setAttribute('translate','no');
  dialog.innerHTML=`<div class="sk-market-top"><span>${globe} SKANDI Travels</span><button type="button" class="sk-market-close"><svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M4 16L16 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>
    <h2 id="sk-market-title"></h2><div class="sk-market-list">${markets.map(([lang,currency,locale,country,language])=>
      `<button type="button" data-sk-market="${lang}" lang="${locale}">${flag(lang)}<span><b>${country}</b> <small>(${language}, ${currency})</small></span><svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')}</div>`;
  document.body.append(dialog);
  const dismiss=dialog.querySelector('.sk-market-close');
  const options=[...dialog.querySelectorAll('[data-sk-market]')];
  function draw(){
    const [lang,,locale,country,language,title,label,close]=marketFor(current.language);
    const summary=language+' · '+current.currency;
    dialog.lang=locale;
    dialog.querySelector('h2').textContent=title;
    dismiss.setAttribute('aria-label',close);
    dismiss.hidden=first;
    for (const el of options) {
      const active=!!selected && el.dataset.skMarket===lang && marketFor(lang)[1]===current.currency;
      el.setAttribute('aria-pressed',String(active));
      el.lastElementChild.firstElementChild.setAttribute('d',active?'M3 10l5 5L17 5':'M7 4l6 6-6 6');
    }
    for (const el of triggers){
      el.setAttribute('aria-label',label+' · '+country+' · '+summary);
      el.setAttribute('title',title);
      el.setAttribute('aria-expanded',String(dialog.open && el===opener));
      el.setAttribute('aria-controls',dialog.id);
      el.setAttribute('aria-haspopup','dialog');
      if (el.querySelector('[data-sk-market-label]')) {
        el.querySelector('[data-sk-market-label]').textContent=label;
        el.querySelector('[data-sk-market-value]').textContent=summary;
      }
    }
  }
  function open(target, required=false) {
    if(dialog.open)return;
    first=required; opener=target||null;
    if(typeof dialog.showModal==='function')dialog.showModal();
    else {dialog.setAttribute('open','');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');}
    draw();
    (options.find(el=>el.getAttribute('aria-pressed')==='true')||options[0]).focus({preventScroll:true});
  }
  function close(){
    if(!dialog.open)return;
    if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');
    if(opener?.isConnected)opener.focus({preventScroll:true});
    opener=null;first=false;draw();
  }
  function button(kind,click) {
    const el=document.createElement('button');
    el.type='button';el.className='sk-market-trigger sk-market-'+kind;
    el.setAttribute('translate','no');
    el.innerHTML=globe+(kind==='drawer'?'<span data-sk-market-label></span><span data-sk-market-value></span>':'');
    el.addEventListener('click',click||(()=>open(el)));
    triggers.push(el);draw();return el;
  }
  function requestSave(settings) {
    awaiting=settings;
    window.parent.postMessage({source:'SKANDI_CUSTOMER_HEADER_EXPANDBAR',type:'UPDATE_SETTINGS',payload:{...settings}},'*');
  }
  function activate(value, explicit) {
    const changed=!same(current,value);
    current=value;
    if(explicit) {
      selected=value;
      try {localStorage.setItem(storageKey,JSON.stringify(value));} catch {}
      if(first)close();
    }
    setLocale();
    draw();
    if(changed||!synced) {
      window.dispatchEvent(new CustomEvent('skandi:market-change',{detail:{...value}}));
      scheduleLabels();
    }
    synced=true;
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!first)close();});
  dismiss.addEventListener('click',()=>{if(!first)close();});
  for (const el of options)el.addEventListener('click',()=>{
    const [language,currency]=marketFor(el.dataset.skMarket);
    const settings={language,currency};
    requestSave(settings);
    activate(settings,true);close();
  });
  window.addEventListener('message',event=>{
    if(event.source!==window.parent || event.data?.source!=='SKANDI_WIX_PARENT')return;
    const {type,payload={}}=event.data;
    if(type==='CUSTOMER_SETTINGS_SAVED'&&payload?.ok===true){
      const value=validate(payload.state);
      if(!value||awaiting&&!same(awaiting,value))return;
      awaiting=null;activate(value,true);return;
    }
    if(type!=='SKANDI_MASTER_CONFIG'||!payload || payload.isInternal || !payload.settings)return;
    const value=validate(payload.settings);
    if(awaiting&&!same(value,awaiting))return;
    if(same(value,awaiting))awaiting=null;
    // Older masters sent default settings without a saved-state marker.
    const saved=value && (payload.customerSettingsSaved===true ||
      payload.customerSettingsSaved==null && (same(value,selected)||value.language!=='EN'||value.currency!=='USD'));
    if(saved)activate(value,true);
    else if(selected){
      if(!same(selected,value)&&!awaiting)requestSave(selected);
      activate(selected,true);
    } else open(null,true);
  });
  window.skandiMarket=Object.freeze({open,button,translate:translated,get locale(){return marketFor(current.language)[2];},get settings(){return {...current};},get chosen(){return !!selected;}});
  const desktop=root.querySelector('#skandi-global-header-root #settingsBtn');
  if (desktop) triggers.push(desktop);
  const footer=root.querySelector('#skf-lang-btn');
  if (footer) triggers.push(footer);
  if(root.dataset.skandiChrome==='none'){
    const bar=root.querySelector('.header-actions, .store-checkout-header-inner, .store-confirmation-header-inner');
    if(bar)bar.prepend(button('compact'));
    else {
      const strip=document.createElement('div');
      strip.className='sk-market-strip';strip.append(button('compact'));
      document.getElementById('skandi-app-root').prepend(strip);
    }
  }
  draw();
  // When storage is blocked, changing market still works in this document.
  if(selected)setLocale();
  window.setTimeout(()=>{if(!selected&&!dialog.open)open(null,true);},2500);


  // Only shipped interface strings are translated here. The page's own dictionaries,
  // localized CMS content, visitor text, documents and supplier amounts remain authoritative.
  const originals=new WeakMap();
  const attrs=['label','placeholder','aria-label','title','alt','aria-description','aria-valuetext'];
  const skip='[translate="no"],script,style,svg,iframe,code,pre,[contenteditable],template,#messages,#chatLog,[data-sk-market],[data-market-verbatim],.document-rich-content,#policyContent h1,#policyContent .summary,#bookingAnswers,#consentText,#settingsSummary,#skf-lang-label,#skf-curr-label,[data-lang],[data-curr]';
  const key=s=>s.trim().replace(/\s+/g,' ').replace(/\.\.\./g,'…').replace(/['‘]/g,'’').toLowerCase();
  const phrases=new Map(Object.entries(catalog).map(([en,values])=>[key(en),values]));
  function translated(source) {
    const column=markets.findIndex(row=>row[0]===current.language)-1;
    if(column<0||!source||source.length>1800)return source;
    const literal=source.trim();
    // The Norwegian language code and the English answer “No” share a dictionary key.
    if(literal==='NO'||/^(?:EN|SV|NO|DA|FI) · [A-Z]{3}$/.test(literal))return source;
    const into=phrase=>{
      const list=phrases.get(key(phrase));
      const result=list?.[column];
      return !result?phrase:phrase.replace(phrase.trim(),()=>result);
    };
    if(phrases.has(key(literal)))return into(source);
    // Separators in a price summary, a list or a status are part of the layout.
    return source.split(/(\s+[·|•]\s+|\s+—\s+|\s*:\s+(?=\d))/).map(part=>{
      if(phrases.has(key(part)))return into(part);
      const age=part.match(/^(Child|Infant) (\d+) age$/i);
      if(age)return into(age[1])+' '+age[2]+' · '+into('Age');
      const count=part.match(/^(\s*)(\d+)\s+([a-z]+)\s*,\s*(\d+)\s+([a-z]+)(\s*)$/i);
      if(count)return count[1]+count[2]+' '+into(count[3])+', '+count[4]+' '+into(count[5])+count[6];
      // Format a label only when its complete remainder is a price.
      const price=part.match(/^(From|Total|Price|Tax|Fees|Subtotal)([: ]+)([A-Z]{3}\s+[\d.,\s]+|[$€£]\s?[\d.,\s]+)$/i);
      if(price)return into(price[1])+price[2]+price[3];
      const m=part.match(/^(\s*(?:[+←→✓−‹›]\s*|\d+\s+)?)([^0-9]*?)(\s*(?:[:*→←›…]|\(\d+\)|\d+)?\s*)$/);
      return m && m[2]?m[1]+into(m[2])+m[3]:part;
    }).join('');
  }
  function apply(node,attr='') {
    const value=attr?node.getAttribute(attr):node.nodeValue;
    const record=originals.get(node);
    const previous=record?.[attr];
    const source=previous&&previous.output===value?previous.source:value;
    if(!source?.trim())return;
    const output=translated(source);
    if(output===value)return;
    const cache=record||{};
    cache[attr]={source,output};
    originals.set(node,cache);
    if(attr)node.setAttribute(attr,output);
    else {
      // A bare option's text also acts as its submitted value.
      const parent=node.parentElement;
      if(parent?.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.value=parent.text;
      node.nodeValue=output;
    }
  }
  function visit(node) {
    if(node.nodeType===3){apply(node);return;}
    if(node.nodeType!==1 || node.matches(skip))return;
    for(const attr of attrs)if(node.hasAttribute(attr))apply(node,attr);
    if(node.tagName==='INPUT'||node.tagName==='TEXTAREA')return;
    for(let child=node.firstChild;child;child=child.nextSibling)visit(child);
  }
  // Wait for page-specific dictionaries to read their original labels first.
  let scheduled=false;
  function scheduleLabels(){
    if(scheduled)return;
    scheduled=true;
    setTimeout(()=>{scheduled=false;localize();},0);
  }
  function setLocale(){
    const locale=marketFor(current.language)[2];
    if(document.documentElement.lang!==locale)document.documentElement.lang=locale;
  }
  function localize(){
    setLocale();
    visit(root);
    const title=document.querySelector('title');
    if(title)visit(title);
  }
  // Page renderers replace small subtrees after a search, navigation or data refresh.
  // Keep English source text per node to support multiple switches without reloading a form.
  const observer=new MutationObserver(records=>{
    const pending=new Set();
    for (const r of records){
      if(r.type==='childList'){for (const node of r.addedNodes)pending.add(node);}
      else if(r.type==='attributes'){
        if(r.target===document.documentElement){if(selected)setLocale();}
        else if(r.target.isConnected&&!r.target.closest(skip))apply(r.target,r.attributeName);
      }else pending.add(r.target);
    }
    for (const node of pending) {
      if(!node.isConnected||pending.has(node.parentNode)||node.parentElement?.closest(skip))continue;
      if(node.nodeType===3&&node.parentElement?.tagName==='TEXTAREA')continue;
      visit(node);
    }
  });
  observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  if(document.querySelector('title'))observer.observe(document.querySelector('title'),{childList:true,characterData:true,subtree:true});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if(selected)scheduleLabels();
})
