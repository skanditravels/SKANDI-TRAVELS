import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const { JSDOM } = createRequire(new URL('../scripts/package.json', import.meta.url))('jsdom');
const read = file => readFile(new URL('../skandi-embeds/' + file, import.meta.url), 'utf8');
const base = 'destinations/skandi-destinations';
const point = (latitude, longitude) => ({ latitude, longitude });
const rows = [
  ['se', 'COUNTRY', 'Sweden', '', point(62, 15)],
  ['dk', 'COUNTRY', 'Denmark', '', point(56, 10)],
  ['sto', 'CITY', 'Stockholm', 'se', point(59.3, 18)],
  ['one', 'HOTEL', 'Waterfront', 'sto', point(59.32, 18.04)],
  ['two', 'HOTEL', 'No coordinates', 'sto', null],
  ['three', 'HOTEL', 'Outside scope', 'dk', point(55.6, 12.6)]
].map(([id, type, name, parentId, position]) => ({
  id, type, name, parentId, position, image: 'https://example.test/' + id + '.jpg',
  path: '/destinations/explore?place=' + id
}));

async function mapPage(t) {
  const dom = new JSDOM(await read(base + '.html'), {
    url: 'https://example.test/destinations', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document, el = id => d.getElementById(id);
  t.after(() => w.close());
  w.matchMedia = query => ({ matches: query.includes('prefers-reduced-motion') });
  w.fetch = async () => ({ ok: false });
  w.ResizeObserver = class { observe() {} disconnect() {} };
  Object.defineProperties(el('networkHero'), { clientWidth: { value: 1100 }, clientHeight: { value: 740 } });
  let map;
  class TestMap {
    constructor() {
      map = this;
      this.canvas = d.createElement('canvas');
      this.handlers = {};
      this.sources = {};
      this.paint = {};
      this.layout = {};
      this.camera = [];
      this.hits = [];
      this.padding = {};
    }
    on(name, fn) { this.handlers[name] = fn; return this; }
    getStyle() {
      return { layers: [
        { id: 'lake', type: 'fill', 'source-layer': 'water' },
        { id: 'road', type: 'symbol', layout: { 'text-field': 'name' } },
        { id: 'sk-custom', type: 'fill' }
      ] };
    }
    setLayoutProperty(id, key, value) { this.layout[id + '/' + key] = value; }
    setPaintProperty(id, key, value) { this.paint[id + '/' + key] = value; }
    addSource(id, opts) { this.sources[id] = { data: opts.data, setData(data) { this.data = data; } }; }
    getSource(id) { return this.sources[id]; }
    getCanvas() { return this.canvas; }
    getZoom() { return 3; }
    getBounds() { return { contains: () => true }; }
    project([lng, lat]) { return { x: 520, y: 300, lng, lat }; }
    unproject({ lng, lat }) { return { lng, lat: lng === 10 ? -lat : lat }; }
    setPadding(padding) { this.padding = padding; }
    getPadding() { return this.padding; }
    jumpTo(options) { this.easeTo(options); }
    easeTo(options) { this.camera.push(options); this.padding = options.padding || this.padding; }
    fitBounds(bounds, options) { this.camera.push({ bounds, ...options }); }
    queryRenderedFeatures() { return this.hits; }
    addControl() {} addLayer() {} setFeatureState() {} setFilter() {} resize() {} remove() {}
  }
  w.maplibregl = { Map: TestMap, AttributionControl: class {}, NavigationControl: class {} };
  w.eval(await read('shared/skandi-journey.js'));
  w.eval(await read(base + '.js'));
  d.dispatchEvent(new w.Event('DOMContentLoaded'));
  map.handlers.load();
  w.loadMapData({ inventoryHierarchy: rows, destinations: [], hotels: [
    { id: 'pin', inventoryId: 'one', name: 'Waterfront', latitude: 59.32, longitude: 18.04 }
  ] });
  await new Promise(resolve => w.setTimeout(resolve, 0));
  const list = () => [...el('discoveryPlaces').querySelectorAll('button')];
  const pick = name => list().find(button => button.textContent === name).click();
  return { w, d, el, list, pick, map, current: () => map };
}

test('chart styling uses parent artwork, keeps the camera and carries into property maps', async t => {
  const { w, d, el, map, current } = await mapPage(t);
  const send = (url, source = w) => w.dispatchEvent(new w.MessageEvent('message', {
    source, data: { source: 'SKANDI_WIX_PARENT', type: 'SKANDI_MASTER_CONFIG',
      payload: { settings: { language: 'SV' }, brand: { assets: { logos: { skandiWhiteSide: url } } } } }
  }));
  const logo = 'https://example.test/brand.svg';
  send(logo, null);
  assert.equal(el('atlasMark').hasAttribute('src'), false);
  send('javascript:invalid');
  assert.equal(el('atlasMark').hasAttribute('src'), false);
  send(logo);
  assert.equal(el('atlasMark').src, logo);
  el('atlasMark').dispatchEvent(new w.Event('load'));
  assert.equal(el('atlasMark').hidden, false);
  el('atlasMark').dispatchEvent(new w.Event('error'));
  assert.equal(el('atlasMark').hidden, true);
  assert.equal(el('atlasFitText').textContent, 'Visa alla på kartan');
  const before = map.camera.length;
  const { charts } = w.SKANDI_JOURNEY;
  assert.equal(map.paint['lake/fill-color'], charts.night.sea);
  assert.equal(map.layout['road/visibility'], 'none');
  el('atlasTheme').click();
  assert.equal(map.paint['lake/fill-color'], charts.day.sea);
  assert.equal(map.paint['sk-custom/fill-color'], undefined);
  assert.equal(el('networkHero').dataset.palette, 'day');
  assert.equal(w.sessionStorage.getItem('SKANDI_MAP_PALETTE'), 'day');
  assert.equal(map.camera.length, before);
  el('atlasFold').click();
  assert.equal(el('atlasFold').getAttribute('aria-expanded'), 'false');
  el('atlasFold').click();
  assert.equal(el('atlasFold').getAttribute('aria-expanded'), 'true');
  w.eval(await read('shared/skandi-location-map.js'));
  const host = d.createElement('div');
  d.body.append(host);
  w.SKANDI_LOCATION_MAP.mount(host, { center: point(59, 18) }, { hotel: true });
  current().handlers.load();
  assert.equal(host.querySelector('.sj-location-map').dataset.palette, 'day');
  assert.equal(current().paint['road/text-color'], charts.day.ink);
  assert.equal(current().layout['road/visibility'], undefined);
  w.SKANDI_LOCATION_MAP.dispose(host);
});

test('map and cards share focus, and area search excludes the far side of the globe', async t => {
  const { w, el, map, list } = await mapPage(t);
  const [dk, se] = list();
  assert.equal(se.querySelector('img').src, 'https://example.test/se.jpg');
  se.focus();
  assert.equal(map.sources['sk-focus'].data.features[0].properties.id, 'se');
  map.hits = [{ layer: { id: 'sk-discovery-point' }, properties: { id: 'dk', name: 'Denmark' } }];
  map.handlers.mousemove({ point: { x: 420, y: 320 } });
  assert.ok(dk.classList.contains('is-linked'));
  assert.ok(!se.classList.contains('is-linked'));
  map.canvas.dispatchEvent(new w.Event('mouseleave'));
  assert.equal(map.sources['sk-focus'].data.features.length, 0);
  el('atlasVisible').click();
  assert.deepEqual(list().map(b => b.textContent), ['Sweden']);
  el('atlasFit').click();
  assert.deepEqual([...map.camera.at(-1).center], [15, 62]);
  assert.equal(map.camera.at(-1).duration, 0);
  el('atlasVisible').click();
  assert.equal(list().length, 2);
});

test('scoped hotels, missing positions, back navigation and saved map handoff stay consistent', async t => {
  const { w, d, el, map, list, pick } = await mapPage(t);
  pick('Sweden');
  pick('Stockholm');
  const hotels = d.querySelector('.atlas-services button');
  assert.equal(hotels.textContent, 'Hotels · 2');
  hotels.click();
  assert.deepEqual(list().map(b => b.textContent), ['No coordinates', 'Waterfront']);
  assert.equal(map.layout['sk-hotels/visibility'], 'visible');
  assert.equal(map.sources['sk-hotels'].data.features.length, 1);
  const before = map.camera.length;
  pick('No coordinates');
  assert.match(el('discoveryNote').textContent, /unavailable/);
  assert.equal(map.camera.length, before);
  d.querySelector('.atlas-dismiss').click();
  assert.equal(el('discoveryNote').textContent, '');
  pick('Waterfront');
  d.querySelector('#atlasPreview button[aria-pressed]').click();
  assert.deepEqual([...w.SKANDI_JOURNEY.ids('pins')], ['one']);
  el('discoveryBack').click();
  assert.equal(map.layout['sk-hotels/visibility'], 'none');
  assert.equal(el('networkTitle').textContent, 'Sweden');
  el('atlasDiscoverTab').click();
  el('discoverInterest').value = 'Saved';
  el('discoverInterest').dispatchEvent(new w.Event('input'));
  const show = d.querySelector('#discoverResults article > button:last-child');
  assert.equal(show.textContent, 'Show on map');
  show.click();
  assert.equal(el('networkTitle').textContent, 'Stockholm');
  assert.equal(d.querySelector('#atlasPreview h2').textContent, 'Waterfront');
  assert.equal(map.sources['sk-focus'].data.features[0].properties.id, 'one');
  assert.deepEqual([...map.camera.at(-1).center], [18.04, 59.32]);
});

test('northern bounds use the map container and keep the zoom within the unobstructed height', async t => {
  const { w, map } = await mapPage(t);
  const padding = { top: 200, bottom: 300, left: 16, right: 16 };
  const bounds = [[12, 55], [24, 69]];
  map.getContainer = () => ({ clientWidth: 390, clientHeight: 740 });
  w.fitAtlasBounds(bounds, padding, 8, 0);
  const fit = map.camera.at(-1);
  assert.equal(fit.padding, 0);
  assert.equal(map.padding, padding);
  const y = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
  const height = 512 * 2 ** fit.maxZoom * (y(69) - y(55));
  assert.ok(height > 180 && height <= 240);
  map.getContainer = () => ({ clientWidth: 0, clientHeight: 0 });
  w.fitAtlasBounds(bounds, padding, 8, 0);
  assert.equal(map.camera.at(-1).maxZoom, 8);
});
