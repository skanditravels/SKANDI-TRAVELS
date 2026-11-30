import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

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
    id: 'hotel-1', name: 'Hotel One', bookable: false, summary: 'A seaside stay',
    rooms: [{
      id: 'room-standard', code: 'STD', name: 'Standard Room', image: 'https://example.test/room.jpg',
      roomType: 'City view', bedType: 'Queen bed', size: '24 m²', capacity: 2,
      description: 'A quiet room with a city view.', features: ['Free Wi-Fi', 'Air conditioning']
    }]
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
  assert.equal(w.document.querySelector('#hotelBookingForm'), w.document.getElementById('hotelBookingForm'));

  card.querySelector('summary').click();
  assert.equal(card.open, true);
  assert.match(card.querySelector('.hs-room-page-hero h2').textContent, /Standard Room/);
  assert.match(card.querySelector('.hs-room-module-title').textContent, /About this room/);
  assert.deepEqual(
    Array.from(card.querySelectorAll('.hs-room-amenities li'), item => item.textContent),
    ['Free Wi-Fi', 'Air conditioning']
  );
  assert.match(w.document.querySelector('#hotelBooking summary').textContent, /Check dates and availability/);
});
