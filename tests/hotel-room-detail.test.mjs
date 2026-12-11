import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../scripts/package.json', import.meta.url));
const { JSDOM } = require('jsdom');
const source = name => fs.readFile(new URL('../' + name, import.meta.url), 'utf8');

test('hotel room cards expand into a styled room-detail view without changing hotel search', async t => {
  const base = 'skandi-embeds/hotel-list/skandi-hotel-list';
  const dom = new JSDOM(await source(base + '.html'), { runScripts: 'outside-only', url: 'https://example.test' });
  t.after(() => dom.window.close());
  const w = dom.window;
  const sent = [];
  w.postMessage = message => sent.push(message);
  w.eval(await source(base + '.js'));
  w.eval(await source('skandi-embeds/hotel-list/skandi-room-detail.js'));

  const page = {
    id: 'hotel-1', name: 'Hotel One', bookable: true, summary: 'A seaside stay',
    gallery: ['https://example.test/lobby.jpg'],
    rooms: [{
      id: 'room-standard', code: 'STD', name: 'Standard Room', image: 'https://example.test/room.jpg',
      gallery: [
        {url:'https://example.test/room.jpg',alt:'View from the door',caption:'Queen room',primary:true},
        {url:'https://example.test/desk.jpg',alt:'Desk beside the window',caption:'Work area'},
        {url:'https://example.test/bath.jpg',alt:'Bathroom'},
        {url:'javascript:alert(1)',alt:'Invalid URL'}
      ],
      roomType: 'City view', bedType: 'Queen bed', size: '24 m²', capacity: 2,
      description: 'A quiet room with a city view.', features: ['Free Wi-Fi', 'Air conditioning']
    }, {name:'Twin room',image:'https://example.test/twin.jpg'}, {name:'Family Room'}]
  };
  w.dispatchEvent(new w.MessageEvent('message', {
    source: w.parent,
    data: {
      source: 'SKANDI_WIX_PARENT', type: 'HOTEL_DETAIL_DATA', requestId: sent[0].requestId,
      payload: { page, routes: { hotelList: '/destinations/explore/hotel-list' } }
    }
  }));
  await new Promise(resolve => w.setTimeout(resolve, 0));

  const card = w.document.querySelector('.hs-room-card');
  assert.ok(card, 'room is rendered as a room card');
  assert.equal(card.querySelector('summary').textContent.includes('Standard Room'), true);
  assert.equal(card.querySelector('summary img').src, 'https://example.test/room.jpg');

  card.querySelector('summary').click();
  assert.equal(card.open, true);
  assert.match(card.querySelector('.hs-room-page-hero h2').textContent, /Standard Room/);
  assert.match(card.querySelector('.hs-room-module-title').textContent, /About this room/);
  assert.deepEqual(
    Array.from(card.querySelectorAll('.hs-room-amenities li'), item => item.textContent),
    ['Free Wi-Fi', 'Air conditioning']
  );
  const gallery = card.querySelector('.hs-room-gallery');
  const main = gallery.querySelector('.hs-room-page-image');
  const caption = gallery.querySelector('figcaption');
  const thumbs = [...gallery.querySelectorAll('.hs-room-gallery-thumb')];
  const selected = () => thumbs.map(button => button.getAttribute('aria-pressed'));
  assert.equal(gallery.getAttribute('aria-label'), 'Standard Room photos');
  assert.deepEqual(thumbs.map(button => button.querySelector('img').src), [
    'https://example.test/room.jpg', 'https://example.test/desk.jpg', 'https://example.test/bath.jpg'
  ]);
  assert.equal(main.src, 'https://example.test/room.jpg');
  assert.equal(main.alt, 'View from the door');
  assert.equal(caption.textContent, 'Queen room');
  assert.deepEqual(selected(), ['true','false','false']);
  thumbs[1].click();
  assert.equal(main.src, 'https://example.test/desk.jpg');
  assert.equal(main.alt, 'Desk beside the window');
  assert.equal(caption.textContent, 'Work area');
  assert.deepEqual(selected(), ['false','true','false']);
  assert.equal(gallery.querySelector('[role="status"]').textContent, 'Photo 2 of 3');
  gallery.querySelector('[aria-label="Next room photo"]').click();
  assert.equal(main.src, 'https://example.test/bath.jpg');
  assert.equal(caption.hidden, true);
  gallery.querySelector('[aria-label="Next room photo"]').click();
  assert.equal(main.src, 'https://example.test/room.jpg');
  gallery.querySelector('[aria-label="Previous room photo"]').click();
  assert.equal(main.src, 'https://example.test/bath.jpg');
  const [, fallback, noImage] = w.document.querySelectorAll('.hs-room-card');
  assert.equal(fallback.querySelector('.hs-room-page-image').src, 'https://example.test/twin.jpg');
  assert.equal(fallback.querySelector('.hs-room-gallery-controls'), null);
  assert.equal(noImage.querySelector('img'), null);

  assert.deepEqual(sent.map(message => message.type), ['HOTEL_SEARCH_READY']);
  assert.match(w.document.querySelector('#hotelBooking summary').textContent, /Check dates and availability/);
  const form = w.document.getElementById('hotelBookingForm');
  form.elements.checkInDate.value = '2099-02-01';
  form.elements.checkOutDate.value = '2099-02-04';
  form.requestSubmit();
  assert.equal(sent.at(-1).type, 'HOTEL_SEARCH_RUN');
  assert.equal(sent.at(-1).payload.hotelId, 'hotel-1');
  assert.deepEqual(JSON.parse(JSON.stringify(sent.at(-1).payload.search)), {
    checkInDate:'2099-02-01',checkOutDate:'2099-02-04',adults:'2',children:'0',rooms:'1',
    originIata:'',addFlights:false,childAges:[]
  });
});

test('Hotel directory applies Master Page collection SVGs only to official collection membership', async t=>{
  const base='skandi-embeds/hotel-list/skandi-hotel-list';
  const dom=new JSDOM(await source(base+'.html'),{runScripts:'outside-only',url:'https://example.test'});
  t.after(()=>dom.window.close());
  const w=dom.window,sent=[];w.postMessage=message=>sent.push(message);w.eval(await source(base+'.js'));
  const receive=(type,payload,requestId)=>w.dispatchEvent(new w.MessageEvent('message',{source:w.parent,data:{source:'SKANDI_WIX_PARENT',type,payload,requestId}}));
  assert.equal(sent[0].type,'HOTEL_SEARCH_READY');
  const hotel=(name,tier,extra={})=>({name,collectionTier:tier,image:'https://example.test/'+name+'.jpg',path:'/destinations/explore/hotel-list?hotel='+name,...extra});
  receive('HOTEL_SEARCH_PAGE_RESULT',{page:{previewHotels:[hotel('Select','SELECT'),hotel('Signature','SIGNATURE'),hotel('Excelsior','EXCELSIOR'),hotel('Legacy','',{skandiTier:'SELECT'})]}},sent[0].requestId);
  assert.equal(w.document.querySelectorAll('.hs-card').length,4);
  assert.equal(w.document.querySelectorAll('.hs-collection-badge').length,0);
  receive('SKANDI_MASTER_CONFIG',{brand:{assets:{badges:{collectionSelectBadge:'https://example.test/select.svg',collectionSignatureBadge:'https://example.test/signature.svg',collectionExcelsiorBadgeGold:'https://example.test/gold.svg'}}}});
  assert.deepEqual(Array.from(w.document.querySelectorAll('.hs-card-thumbnail .hs-collection-badge img'),img=>img.getAttribute('src')),['https://example.test/select.svg','https://example.test/signature.svg','https://example.test/gold.svg']);
  assert.equal(sent.length,1,'brand arrival does not restart hotel search');
});
