import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { SITE_MAP, APP_ROUTES, getPageFamily } from '../src/public/siteMap.js';
import { resolveVoyNavigation } from '../src/public/voyNavigation.js';

const read = name => fs.readFile(new URL('../' + name, import.meta.url), 'utf8');
const coreSource = (await read('src/backend/SKANDI_CORE/voyMagazine.js')).replace(/^import .*;\n/gm, '').replace(/export /g, '');
const coreFactory = vm.runInNewContext('(function(restRequest,SITE_MAP,resolveVoyNavigation){' + coreSource + ';return {getVoyPublicBootstrapCore,getVoyFeaturedStoryCore,saveVoyIssueForMemberCore,getVoyPlacementSnapshotCore,getVoyRevisionEvidenceCore};})', { URL });
const plain = value => JSON.parse(JSON.stringify(value));
const organization = { id: 'org-public', is_active: true };
const publishedAt = '2026-12-01T12:00:00.000Z';

// Synthetic fixture shape matches the existing publish_voy_issue definition,
// inspected via read-only pg_get_functiondef on 2026-12-14. No live rows used.
function publication(issueId = 'issue-public', overrides = {}) {
  return {
    organization_id: organization.id, issue_id: issueId, revision: 3, is_current: true, published_at: publishedAt,
    payload: {
      issue: {
        issueId, title: 'Approved public title', edition: 'Test edition', slug: issueId,
        publishStatus: 'PUBLISHED', revision: 3, publishedAt, featured: true,
        summary: 'Approved summary', coverImageUrl: 'https://example.test/approved.jpg', pdfUrl: '',
        searchText: 'PRIVATE SEARCH NOTES', printSettings: 'PRIVATE PRINT NOTES', categories: ['Travel'], destinations: ['Test place']
      },
      pages: [{
        issueId, pageId: 'page-1', pageNo: 1, template: 'feature', status: 'PUBLISHED', title: 'Approved feature',
        body: 'Approved body', blocks: [{ title: 'Public block', body: 'Public block body', internalNotes: 'PRIVATE BLOCK NOTES', nested: { restricted: 'SECRET' } }],
        seoNotes: 'PRIVATE SEO NOTES', created_by_wix_member_id: 'PRIVATE STAFF ID'
      }]
    },
    ...overrides
  };
}
function gate(issueId = 'issue-public', overrides = {}) {
  return { organization_id: organization.id, issue_id: issueId, slug: issueId, publish_status: 'PUBLISHED', title: 'UNPUBLISHED TITLE EDIT', ...overrides };
}
function harness(options = {}) {
  const requests = [];
  const request = async input => {
    requests.push(plain(input));
    if (options.handle) {
      const handled = await options.handle(input);
      if (handled !== undefined) return handled;
    }
    if (input.method !== 'GET') throw new Error('Unexpected mutation');
    if (input.table === 'organizations') return options.organizations || [organization];
    if (input.table === 'voy_issues') return options.issues || [gate()];
    if (input.table === 'voy_publications') return options.publications || [publication()];
    if (input.table === 'voy_entities') return options.entities || [];
    if (input.table === 'customer_profiles') return options.profiles || [];
    if (input.table === 'customer_favorites') return options.favorites || [];
    throw new Error('Unexpected source ' + input.table);
  };
  return { api: coreFactory(request, SITE_MAP, resolveVoyNavigation), requests };
}

test('public issues and features use immutable publication content, never editable pages or notes', async () => {
  const { api, requests } = harness();
  const result = plain(await api.getVoyPublicBootstrapCore({}));
  assert.equal(result.issues[0].title, 'Approved public title');
  assert.equal(result.issues[0].revision, 3);
  assert.equal(result.pages[0].body, 'Approved body');
  assert.equal(result.pages[0].snapshotRevision, 3);
  assert.equal(result.publicationMode, 'SNAPSHOT');
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|SECRET|UNPUBLISHED|seoNotes|printSettings|searchText/);
  const featured = plain(await api.getVoyFeaturedStoryCore());
  assert.equal(featured.title, 'Approved feature');
  assert.equal(featured.revision, 3);
  assert.equal(featured.index, 1);
  assert.ok(!requests.some(request => request.table === 'voy_pages'));
  for (const request of requests.filter(request => ['voy_issues', 'voy_publications', 'voy_entities'].includes(request.table))) {
    assert.equal(request.query.organization_id, 'eq.org-public');
    assert.notEqual(request.query.select, '*');
  }
});

test('draft, archived, foreign-organization and noncurrent publications do not enter the public catalogue', async () => {
  const { api } = harness({
    issues: [gate(), gate('issue-draft', { publish_status: 'DRAFT' }), gate('issue-archived', { publish_status: 'ARCHIVED' }), gate('issue-foreign', { organization_id: 'other-org' })],
    publications: [publication(), publication('issue-draft'), publication('issue-archived'), publication('issue-foreign', { organization_id: 'other-org' }), publication('stale', { is_current: false })]
  });
  const result = plain(await api.getVoyPublicBootstrapCore({}));
  assert.deepEqual(result.issues.map(item => item.issueId), ['issue-public']);
  assert.deepEqual(result.pages.map(item => item.issueId), ['issue-public']);
});

test('missing, malformed, READY or cross-issue snapshots fail closed without falling back to drafts', async () => {
  const variants = [
    [],
    [publication('issue-public', { payload: null })],
    [publication('issue-public', { payload: { issue: { issue_id: 'issue-public' }, pages: [] } })],
    [publication('issue-public', { organization_id: 'other-org' })],
    [publication('issue-public', { revision: 4 })]
  ];
  for (const mutate of [
    row => { row.payload.pages[0].status = 'READY'; },
    row => { row.payload.issue.publishStatus = 'DRAFT'; },
    row => { row.payload.pages[0].issueId = 'other-issue'; },
    row => { row.payload.pages[0].template = 'unknown-template'; },
    row => { row.payload.pages[0].pageNo = 2; },
    row => { row.payload.pages[0].blocks = [{ page: 99 }]; },
    row => { row.payload.pages[0].blocks = [{ targetPage: true }]; },
    row => { row.payload.pages[0].blocks = 'unknown-shape'; },
    row => { row.payload.pages.push({ ...row.payload.pages[0], pageId: 'page-2' }); }
  ]) { const row = publication(); mutate(row); variants.push([row]); }
  variants.push([publication(), publication()]);
  for (const publications of variants) {
    const { api, requests } = harness({ publications });
    await assert.rejects(api.getVoyPublicBootstrapCore({}), /VOY_PUBLICATION_UNAVAILABLE/);
    assert.ok(!requests.some(request => request.table === 'voy_pages'));
  }
});

test('one unavailable issue cannot reveal its draft or hide other valid publications', async () => {
  const { api } = harness({ issues: [gate(), gate('issue-missing')], publications: [publication()] });
  const result = plain(await api.getVoyPublicBootstrapCore({}));
  assert.equal(result.issues.length, 1);
  assert.equal(result.publicationWarnings[0].code, 'VOY_PUBLICATION_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(result), /issue-missing|UNPUBLISHED/);
  await assert.rejects(api.getVoyPublicBootstrapCore({ requestedIssue: 'issue-missing' }), /VOY_PUBLICATION_UNAVAILABLE/);
});

test('published PDF snapshots remain readable with no structured pages', async () => {
  const row = publication();
  row.payload.pages = [];
  row.payload.issue.pdfUrl = 'https://example.test/approved.pdf';
  const { api } = harness({ publications: [row] });
  const result = plain(await api.getVoyPublicBootstrapCore({}));
  assert.equal(result.issues[0].pdfUrl, 'https://example.test/approved.pdf');
  assert.deepEqual(result.pages, []);
  row.payload.issue.pdfUrl = 'javascript:alert(1)';
  await assert.rejects(api.getVoyPublicBootstrapCore({}), /VOY_PUBLICATION_UNAVAILABLE/);
});

test('published block targets preserve all explicit aliases and legacy numeric strings without inferring metadata', async () => {
  const row = publication();
  row.payload.pages.push({ ...row.payload.pages[0], pageId: 'page-2', pageNo: 2, blocks: [] });
  const aliases = ['targetPage', 'target_page', 'pageTarget', 'page', 'pageNo'];
  row.payload.pages[0].blocks = aliases.map(field => ({ title: field, cta: 'Read', [field]: '2' }));
  row.payload.pages[0].blocks.push({ title: 'Display label', meta: '99' }, { title: 'Blank primary alias', targetPage: '', page: '2' });
  const result = plain(await harness({ publications: [row] }).api.getVoyPublicBootstrapCore({}));
  const blocks = result.pages[0].blocks;
  aliases.forEach((field, index) => assert.equal(blocks[index][field], 2, field));
  assert.deepEqual(blocks[5], { title: 'Display label', meta: '99' });
  assert.equal(blocks[6].page, 2);
  assert.ok(!Object.hasOwn(blocks[6], 'targetPage'));
});

test('invalid explicit legacy links cannot disappear into a different page CTA fallback', async () => {
  for (const [field, value] of [
    ['path', '/riaintra'], ['ctaPath', '/unknown-public-route'],
    ['href', 'javascript:alert(1)'], ['url', '//untrusted.test'],
    ['path', true], ['href', { private: 'PRIVATE' }]
  ]) {
    const row = publication();
    Object.assign(row.payload.pages[0], { ctaLabel: 'Page action', ctaPath: '/skandi-club' });
    row.payload.pages[0].blocks = [{ title: 'Explicit block action', cta: 'Read', [field]: value }];
    await assert.rejects(harness({ publications: [row] }).api.getVoyPublicBootstrapCore({}), /VOY_PUBLICATION_UNAVAILABLE/, field);
  }
  const row = publication();
  Object.assign(row.payload.pages[0], { ctaLabel: 'Page action', ctaPath: '/skandi-club' });
  row.payload.pages[0].blocks = [{ title: 'Intentional page fallback', cta: 'Read', path: '', ctaPath: '  ', href: null, url: undefined }];
  const result = plain(await harness({ publications: [row] }).api.getVoyPublicBootstrapCore({}));
  assert.equal(result.pages[0].ctaPath, '/skandi-club');
  assert.deepEqual(result.pages[0].blocks[0], { title: 'Intentional page fallback', cta: 'Read' });
});

test('ambiguous tenant selection and unknown publication API shape are explicit errors', async () => {
  await assert.rejects(harness({ organizations: [organization, { id: 'other-org', is_active: true }] }).api.getVoyPublicBootstrapCore({}), /VOY_PUBLIC_ORGANIZATION_AMBIGUOUS/);
  for (const response of [{ payload: 'unknown' }, null]) {
    const { api } = harness({ handle: request => request.table === 'voy_publications' ? response : undefined });
    await assert.rejects(api.getVoyPublicBootstrapCore({}), /VOY_PUBLICATION_UNAVAILABLE/);
  }
  const { api, requests } = harness({ handle: request => { if (request.table === 'voy_publications') throw new Error('schema not exposed'); } });
  await assert.rejects(api.getVoyPublicBootstrapCore({}), /VOY_PUBLICATION_UNAVAILABLE/);
  assert.ok(!requests.some(request => request.table === 'voy_pages'));
});

test('ancillary Active presentation keeps only public fields and valid published-issue associations', async () => {
  const record = (entity_id, data = {}, overrides = {}) => ({ organization_id: organization.id, entity_type: 'banner', entity_id, is_active: true, issue_id: null, data: { title: entity_id, slot: 'top', active: true, path: '/skandi-club', ...data }, ...overrides });
  const entities = [
    record('public-banner', { internalNotes: 'PRIVATE', privateFile: { value: 'SECRET' } }),
    record('published-issue-banner', {}, { issue_id: 'issue-public' }),
    record('draft-issue-banner', {}, { issue_id: 'issue-draft' }),
    record('inactive-data', { active: false }), record('inactive-row', {}, { is_active: false }),
    record('website', { scope: 'WEBSITE' }), record('staff', { scope: 'INTERNAL' }),
    record('draft-status', { status: 'DRAFT' }), record('ready-status', { status: 'READY' }),
    record('other-org', {}, { organization_id: 'other-org' }),
    record('approval', { decision: 'PRIVATE' }, { entity_type: 'approval' }),
    record('conflicting-issue', { issueId: 'other-issue' }, { issue_id: 'issue-public' })
  ];
  const { api, requests } = harness({ entities });
  const result = plain(await api.getVoyPublicBootstrapCore({}));
  assert.deepEqual(result.banners.map(item => item.title), ['public-banner', 'published-issue-banner']);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|SECRET|privateFile|internalNotes|approval/);
  assert.equal(requests.find(request => request.table === 'voy_entities').query.entity_type, 'in.(category,banner,travel_card,interaction,hotspot)');
});

test('public ad projection preserves explicit sponsorship and supported display aliases', async () => {
  const data = {
    title: 'Approved advertiser', description: 'Approved description', label: 'Partner story', kicker: 'Travel',
    cta: 'Explore', ctaPath: '/skandi-club#benefits', image: 'https://example.test/partner.jpg',
    imageAlt: 'Partner scene', alt: 'Image alternative', sponsored: true, isAdvertisement: false,
    internalNotes: 'PRIVATE', rawPrivateMetadata: { value: 'SECRET' }
  };
  const entities = [{ organization_id: organization.id, entity_type: 'banner', entity_id: 'ad-1', is_active: true, data }];
  const result = plain(await harness({ entities }).api.getVoyPublicBootstrapCore({}));
  const ad = result.banners[0];
  for (const key of ['description', 'label', 'kicker', 'cta', 'ctaPath', 'image', 'imageAlt', 'alt', 'sponsored', 'isAdvertisement']) assert.equal(ad[key], data[key], key);
  assert.equal(ad.imageUrl, data.image);
  assert.doesNotMatch(JSON.stringify(ad), /PRIVATE|SECRET|rawPrivateMetadata|internalNotes/);
  data.sponsored = 'true'; data.isAdvertisement = 1;
  const invalidFlags = plain(await harness({ entities }).api.getVoyPublicBootstrapCore({})).banners[0];
  assert.ok(!Object.hasOwn(invalidFlags, 'sponsored'));
  assert.ok(!Object.hasOwn(invalidFlags, 'isAdvertisement'));
});

test('member favorites use the approved snapshot and cannot patch another member record', async () => {
  const profiles = [{ id: 'profile-1', member_id: 'customer-1', wix_member_id: 'member-1' }];
  const favorites = [{ id: 'favorite-1', member_id: 'customer-1', item_type: 'VOY_ISSUE', item_id: 'issue-public' }];
  const { api, requests } = harness({ profiles, favorites, handle: request => request.method === 'PATCH' ? [{ id: 'favorite-1' }] : undefined });
  const result = plain(await api.saveVoyIssueForMemberCore({ memberId: 'member-1' }, { issueId: 'issue-public' }));
  assert.equal(result.saved, true);
  const patch = requests.find(request => request.method === 'PATCH');
  assert.equal(patch.body.item_title, 'Approved public title');
  assert.equal(patch.query.member_id, 'eq.customer-1');
  assert.equal(patch.query.item_id, 'eq.issue-public');
  const unlinked = harness({ profiles: [{ ...profiles[0], wix_member_id: 'different-member' }] });
  assert.equal((await unlinked.api.saveVoyIssueForMemberCore({ memberId: 'member-1' }, { issueId: 'issue-public' })).saved, false);
  assert.ok(unlinked.requests.every(request => request.method === 'GET'));
});

test('favorite read failures do not turn into duplicate inserts and empty inserts are not reported saved', async () => {
  const profiles = [{ id: 'profile-1', member_id: 'customer-1', wix_member_id: 'member-1' }];
  const broken = harness({ profiles, handle: request => { if (request.table === 'customer_favorites') throw new Error('read unavailable'); } });
  await assert.rejects(broken.api.saveVoyIssueForMemberCore({ memberId: 'member-1' }, { issueId: 'issue-public' }), /read unavailable/);
  assert.ok(broken.requests.every(request => request.method === 'GET'));
  const empty = harness({ profiles, handle: request => request.method === 'POST' ? [] : undefined });
  await assert.rejects(empty.api.saveVoyIssueForMemberCore({ memberId: 'member-1' }, { issueId: 'issue-public' }), /VOY_SAVE_FAILED/);
  const noUpdate = harness({ profiles, favorites: [{ id: 'favorite-1', member_id: 'customer-1', item_type: 'VOY_ISSUE', item_id: 'issue-public' }], handle: request => request.method === 'PATCH' ? [] : undefined });
  await assert.rejects(noUpdate.api.saveVoyIssueForMemberCore({ memberId: 'member-1' }, { issueId: 'issue-public' }), /VOY_SAVE_FAILED/);
});

test('VOY navigation follows canonical public routes, including home, Club and Help', () => {
  for (const route of new Set(Object.values({ ...SITE_MAP, ...APP_ROUTES }))) {
    assert.equal(Boolean(resolveVoyNavigation(route)), getPageFamily(route) === 'public', route);
  }
  assert.equal(resolveVoyNavigation('/'), '/');
  assert.equal(resolveVoyNavigation('/about/support?from=voy#contact'), '/help?from=voy#contact');
  assert.equal(resolveVoyNavigation('/skandi-club?from=voy#benefits'), '/skandi-club?from=voy#benefits');
  for (const route of ['/riaintra', '/altea', '/_functions/test', '/help/private-made-up', '/signature-collection', '//evil.test', 'https://evil.test', 'javascript:alert(1)', '/%72iaintra', '/help/../riaintra', '/%2f%2fevil.test', '/help\\evil', '/help\n', '/help%00', '/help/%252e%252e/riaintra']) {
    assert.equal(resolveVoyNavigation(route), '', route);
  }
});

const bridgeSource = (await read('src/pages/VOY Magazine.gecp7.js')).replace(/^import .*;\n/gm, '');
async function bridge(bootstrap = async () => ({ ok: true, issues: [], pages: [] })) {
  let receive, ready;
  const sent = [], navigated = [];
  const embed = { postMessage: value => sent.push(plain(value)), onMessage: fn => { receive = fn; } };
  const $w = () => embed; $w.onReady = fn => { ready = fn; };
  vm.runInNewContext(bridgeSource, {
    $w, resolveVoyNavigation, wixLocation: { query: {}, to: value => navigated.push(value) },
    getVoyPublicBootstrap: bootstrap, trackVoyInteraction: async () => ({ ok: true, recorded: false }),
    saveVoyIssueForMember: async () => ({ ok: true, saved: false, reason: 'CUSTOMER_PROFILE_NOT_LINKED' }),
    console: { warn() {}, error() {} }
  });
  ready(); await new Promise(resolve => setImmediate(resolve));
  return { sent, navigated, receive: (type, payload = {}, source = 'SKANDI_VOY_MAGAZINE') => receive({ data: { source, type, payload } }) };
}

test('page bridge explicitly reports blocked navigation and honest save results', async () => {
  const page = await bridge();
  await page.receive('VOY_NAVIGATE', { path: '/skandi-club' });
  await page.receive('VOY_NAVIGATE', { path: '/help' });
  await page.receive('VOY_NAVIGATE', { path: '/riaintra', requestId: 'test-request' });
  await page.receive('VOY_NAVIGATE', { path: '/' }, 'FOREIGN_SOURCE');
  assert.deepEqual(page.navigated, ['/skandi-club', '/help']);
  const error = page.sent.find(message => message.type === 'VOY_ERROR');
  assert.equal(error.payload.code, 'VOY_NAVIGATION_NOT_ALLOWED');
  assert.equal(error.payload.requestId, 'test-request');
  assert.match(error.payload.message, /not available/);
  await page.receive('VOY_SAVE_ISSUE', { issueId: 'issue-public', requestId: 'save-request-1' });
  const saved = page.sent.find(message => message.type === 'VOY_ISSUE_SAVED').payload;
  assert.equal(saved.saved, false);
  assert.equal(saved.reason, 'CUSTOMER_PROFILE_NOT_LINKED');
  assert.equal(saved.requestId, 'save-request-1');
  await page.receive('VOY_SAVE_ISSUE', { issueId: 'issue-public', requestId: '\n' + 'r'.repeat(200) + '\u0000' });
  assert.equal(page.sent.filter(message => message.type === 'VOY_ISSUE_SAVED').at(-1).payload.requestId, 'r'.repeat(180));
});

test('startup failures reach the reader and a stale bootstrap cannot replace a refreshed issue list', async () => {
  const failed = await bridge(async () => { throw new Error('VOY_PUBLICATION_UNAVAILABLE'); });
  assert.equal(failed.sent[0].payload.code, 'VOY_PUBLICATION_UNAVAILABLE');
  const pending = [];
  const page = await bridge(() => new Promise(resolve => pending.push(resolve)));
  const refresh = page.receive('VOY_REFRESH');
  pending[1]({ ok: true, issues: [{ issueId: 'current' }] }); await refresh;
  pending[0]({ ok: true, issues: [{ issueId: 'stale' }] }); await new Promise(resolve => setImmediate(resolve));
  const results = page.sent.filter(message => message.type === 'VOY_BOOTSTRAP_RESULT');
  assert.equal(results.length, 1);
  assert.equal(results[0].payload.issues[0].issueId, 'current');
});

const editorialSource = (await read('src/backend/SKANDI_CORE/publicContent.js')).replace(/^import .*;\n/gm, '').replace(/export /g, '');
const publishFactory = vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation){' + editorialSource + ';return publishVoyIssueCore;})', { URL });
function draftPage(overrides = {}) {
  return { organization_id: organization.id, issue_id: 'issue-public', page_id: 'page-1', page_no: 1, template: 'feature', status: 'APPROVED', title: 'Approved feature', body: 'body', blocks: [], revision:2,updated_at:publishedAt,...overrides };
}
function publisher(pages,options={}) {
  const calls = [],issue=gate('issue-public',{revision:3,updated_at:publishedAt,...options.issue});
  const publish = publishFactory(
    async request => { calls.push(request); if (request.table === 'organizations') return [organization]; if(request.table==='voy_issues')return [issue]; if (request.table === 'voy_pages') return pages; throw new Error('Unexpected write'); },
    async request => { calls.push(request); return { revision: 4, published_at: publishedAt, payload: { issue: { slug: 'issue-public' } } }; },
    { getMember: async () => ({ _id: 'synthetic-staff' }) }, async () => ({ isSystemAdmin: true }), resolveVoyNavigation
  );
  return { publish: (input={}) => publish({issueId:'issue-public',expected:{issueRevision:issue.revision,issueUpdatedAt:issue.updated_at,pages:pages.map(page=>({pageId:page.page_id,revision:page.revision,updatedAt:page.updated_at}))},...input}), calls };
}
test('publication preflight uses persisted approval, ownership, page order and links before the RPC', async () => {
  for (const pages of [
    [], [draftPage({ status: 'DRAFT' })], [draftPage({ status: 'READY' })],
    [draftPage({ organization_id: 'other-org' })], [draftPage({ page_no: 2 })],
    [draftPage(), draftPage({ page_id: 'page-2' })],
    [draftPage({ cta_label: 'Explore', cta_path: '/riaintra' })],
    [draftPage({ cta_label: 'Explore' })], [draftPage({ image_url: 'javascript:alert(1)' })],
    [draftPage({ blocks: [{ title: 'Link', cta: 'Open', href: '//evil.test' }] })],
    [draftPage({ blocks: [{ title: 'Jump', targetPage: 2 }] })]
  ]) {
    const { publish, calls } = publisher(pages);
    await assert.rejects(publish(), /VOY_/);
    assert.ok(!calls.some(call => call.functionName === 'publish_voy_issue'));
  }
  const valid = publisher([draftPage({ body: 'Long approved copy. '.repeat(2500), cta_label: 'Club', cta_path: '/skandi-club#benefits' })]);
  const result = await valid.publish();
  assert.equal(result.revision, 4);
  assert.equal(valid.calls.filter(call => call.functionName === 'publish_voy_issue').length, 1);
});

test('publication preflight validates five explicit target aliases and treats contents metadata only as text', async () => {
  const aliases = ['targetPage', 'target_page', 'pageTarget', 'page', 'pageNo'];
  for (const field of aliases) {
    const valid = publisher([
      draftPage({ template: 'contents', blocks: [{ title: 'Read next', cta: 'Read', meta: '99', [field]: '2' }] }),
      draftPage({ page_id: 'page-2', page_no: 2 })
    ]);
    await valid.publish();
    assert.equal(valid.calls.filter(call => call.functionName === 'publish_voy_issue').length, 1, field);
    for (const value of [99, '2', 'bad', true]) {
      const invalid = publisher([draftPage({ blocks: [{ title: 'Out of range or invalid', [field]: value }] })]);
      await assert.rejects(invalid.publish(), /VOY_INVALID_PAGE_TARGET/, field + ':' + value);
      assert.ok(!invalid.calls.some(call => call.functionName === 'publish_voy_issue'));
    }
  }
  const displayOnly = publisher([draftPage({ template: 'contents', blocks: [{ title: 'Section label', meta: '99' }] })]);
  await displayOnly.publish();
  const missingTarget = publisher([draftPage({ template: 'contents', blocks: [{ title: 'No link target', meta: '1', cta: 'Read' }] })]);
  await assert.rejects(missingTarget.publish(), /VOY_INVALID_BLOCK_CTA/);
  const blankPrimary = publisher([
    draftPage({ blocks: [{ title: 'Explicit page alias', targetPage: '', page: '2', cta: 'Read' }] }),
    draftPage({ page_id: 'page-2', page_no: 2 })
  ]);
  await blankPrimary.publish();
});


test('five new editorial layouts use the existing snapshot and approval contracts',async()=>{
  const templates=['advertisement','photo-essay','interview','culinary','itinerary'];
  const row=publication();
  row.payload.pages=templates.map((template,index)=>({...row.payload.pages[0],template,pageId:'new-layout-'+index,pageNo:index+1,blocks:[{title:'Authored item',body:'Authored body',imageCredit:'Authored credit',caption:'Authored caption',internalNotes:'PRIVATE'}]}));
  const result=plain(await harness({publications:[row]}).api.getVoyPublicBootstrapCore({}));
  assert.deepEqual(result.pages.map(page=>page.template),templates);
  assert.equal(result.pages[1].blocks[0].imageCredit,'Authored credit');
  assert.equal(result.pages[1].blocks[0].caption,'Authored caption');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  const valid=publisher(templates.map((template,index)=>draftPage({template,page_no:index+1,page_id:'new-layout-'+index})));
  await valid.publish();
  assert.equal(valid.calls.filter(call=>call.functionName==='publish_voy_issue').length,1);
});


test('facing-page spreads enforce the same pairing contract at preflight and public snapshot read',async()=>{
  const image='https://example.test/panorama.jpg';
  const buildRows=()=>[
    draftPage({template:'cover'}),
    draftPage({template:'spread-left',page_no:2,page_id:'spread-l',image_url:image,image_fit:'cover',image_position:'center center'}),
    draftPage({template:'spread-right',page_no:3,page_id:'spread-r',image_url:image,image_fit:'cover',image_position:'center center'}),
    draftPage({template:'back-cover',page_no:4,page_id:'closing'})
  ];
  const buildPublication=rows=>{
    const row=publication();
    row.payload.pages=rows.map(page=>({issueId:page.issue_id,pageId:page.page_id,pageNo:page.page_no,template:page.template,status:'PUBLISHED',title:page.title,body:page.body,blocks:[],imageUrl:page.image_url,imageFit:page.image_fit,imagePosition:page.image_position}));
    return row;
  };
  const valid=publisher(buildRows());await valid.publish();
  assert.equal(valid.calls.filter(call=>call.functionName==='publish_voy_issue').length,1);
  const snapshot=plain(await harness({publications:[buildPublication(buildRows())]}).api.getVoyPublicBootstrapCore({}));
  assert.deepEqual(snapshot.pages.map(page=>page.template),['cover','spread-left','spread-right','back-cover']);
  for(const change of [
    rows=>{rows[1].template='spread-right'},
    rows=>{rows[2].template='feature'},
    rows=>{rows[2].image_url='https://example.test/other.jpg'},
    rows=>{rows[2].image_fit='contain'},
    rows=>{rows[2].image_position='top left'},
    rows=>{rows[1].image_url=''}
  ]){
    const rows=buildRows();change(rows);
    const invalid=publisher(rows);await assert.rejects(invalid.publish(),/VOY_INVALID_SPREAD/);
    assert.ok(!invalid.calls.some(call=>call.functionName==='publish_voy_issue'));
    await assert.rejects(harness({publications:[buildPublication(rows)]}).api.getVoyPublicBootstrapCore({}),/VOY_PUBLICATION_UNAVAILABLE/);
  }
});


const adFactory=vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation){'+editorialSource+';return {saveVoyEntityCore,deleteVoyEntityCore};})',{URL});
function adPlan(overrides={}){
  return {scope:'VOY_ADVERTISING',presentationKind:'ADVERTISING_CAMPAIGN',campaignId:'ad-plan',issueId:'issue-public',name:'Synthetic campaign',advertiserName:'Synthetic advertiser',pageId:'ad-page',placement:'INSIDE_FRONT',startDate:'2027-01-01',endDate:'2027-02-01',status:'REVIEW',...overrides};
}
function adHarness(options={}){
  const calls=[],issue={organization_id:organization.id,issue_id:'issue-public',publish_status:'DRAFT'},page={organization_id:organization.id,issue_id:'issue-public',page_id:'ad-page',page_no:2,template:'advertisement',status:'DRAFT'};
  const api=adFactory(async request=>{
    calls.push(plain(request));
    if(request.method==='GET'){
      if(request.table==='organizations')return [organization];
      if(request.table==='voy_issues')return options.issues??[issue];
      if(request.table==='voy_pages')return options.pages??[page];
      if(request.table==='voy_entities')return options.existing?[options.existing]:[];
    }
    if(['POST','PATCH'].includes(request.method)&&request.table==='voy_entities')return options.conflict?[]:[{...request.body,id:'stored'}];
    throw Error('Unexpected operation '+request.method+' '+request.table);
  },async()=>{throw Error('No RPC authorized')},{getMember:async()=>({_id:'staff-fixture'})},async()=>options.session??({isSystemAdmin:true}),resolveVoyNavigation);
  return {calls,save:item=>api.saveVoyEntityCore({entityType:'campaign',entityId:item.campaignId,issueId:item.issueId,item}),remove:()=>api.deleteVoyEntityCore({entityType:'campaign',entityId:'ad-plan'})};
}
test('advertising plans are scoped campaign records, never approvals, financial terms, public content or page writes',async()=>{
  const h=adHarness();const result=plain(await h.save(adPlan({agreedRate:999,contract:'RESTRICTED',approved:true,published:true,customerEmail:'RESTRICTED'})));
  assert.equal(result.ok,true);assert.equal(result.entity.scope,'VOY_ADVERTISING');assert.equal(result.entity.published,false);assert.equal(result.entity.status,'REVIEW');
  assert.doesNotMatch(JSON.stringify(result),/agreedRate|contract|RESTRICTED|customerEmail|"approved"/);
  assert.equal(h.calls.filter(x=>x.method==='POST').length,1);assert(h.calls.filter(x=>x.method!=='GET').every(x=>x.table==='voy_entities'));
  const publicResult=plain(await harness({entities:[{organization_id:organization.id,entity_type:'campaign',entity_id:'ad-plan',issue_id:'issue-public',is_active:true,data:{...adPlan(),published:true,advertiserName:'PRIVATE AD PLANNING'}}]}).api.getVoyPublicBootstrapCore({}));
  assert.doesNotMatch(JSON.stringify(publicResult),/PRIVATE AD PLANNING|ad-plan/);
});
test('advertising planning rejects invalid dates, cross-issue pages, unlabeled placements and client approval assertions',async()=>{
  for(const item of [adPlan({status:'APPROVED'}),adPlan({startDate:'2027-02-30'}),adPlan({endDate:'2026-01-01'}),adPlan({pageId:''}),adPlan({advertiserName:''}),adPlan({placement:'HALF_PAGE'})]){
    const h=adHarness();await assert.rejects(h.save(item),/VOY_AD_/);assert(h.calls.every(x=>x.method==='GET'));
  }
  for(const options of [{issues:[]},{pages:[{organization_id:'other',issue_id:'issue-public',page_id:'ad-page',page_no:2,template:'advertisement'}]},{pages:[{organization_id:organization.id,issue_id:'other',page_id:'ad-page',page_no:2,template:'advertisement'}]},{pages:[{organization_id:organization.id,issue_id:'issue-public',page_id:'ad-page',page_no:2,template:'feature'}]},{pages:[{organization_id:organization.id,issue_id:'issue-public',page_id:'ad-page',page_no:3,template:'advertisement'}]}]){
    const h=adHarness(options);await assert.rejects(h.save(adPlan()),/VOY_AD_/);assert(h.calls.every(x=>x.method==='GET'));
  }
  const denied=adHarness({session:{allowedApps:[]}});await assert.rejects(denied.save(adPlan()),/VOY_EDITOR_ACCESS_DENIED/);assert.equal(denied.calls.length,0);
  const draft=adHarness();await draft.save(adPlan({status:'DRAFT',issueId:'',pageId:'',startDate:'',endDate:''}));assert.equal(draft.calls.filter(x=>x.method==='POST').length,1);
});
test('advertising updates preserve the entity type, require matching revision and use archive instead of deletion',async()=>{
  const updatedAt='2026-12-14T10:00:00.000Z',existing={id:'record',organization_id:organization.id,entity_type:'campaign',entity_id:'ad-plan',issue_id:'issue-public',updated_at:updatedAt,data:adPlan()};
  const h=adHarness({existing});await assert.rejects(h.save(adPlan({expectedUpdatedAt:'stale'})),/VOY_AD_EDIT_CONFLICT/);
  await assert.rejects(h.save({campaignId:'ad-plan',issueId:'issue-public',name:'Other campaign'}),/VOY_AD_TYPE_IMMUTABLE/);
  await assert.rejects(h.remove(),/VOY_AD_USE_ARCHIVE/);
  await h.save(adPlan({expectedUpdatedAt:updatedAt,status:'ARCHIVED'}));
  const patch=h.calls.find(x=>x.method==='PATCH');assert.equal(patch.query.updated_at,'eq.'+updatedAt);assert.equal(patch.body.data.status,'ARCHIVED');assert.equal(patch.body.is_active,true);
  const conflict=adHarness({existing,conflict:true});await assert.rejects(conflict.save(adPlan({expectedUpdatedAt:updatedAt})),/VOY_AD_EDIT_CONFLICT/);
});


const reportFactory=vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation,getVoyPlacementSnapshotCore){'+editorialSource+';return getVoyAdvertisingReportCore;})',{URL});
function reportPlan(overrides={}){
  const data=adPlan(overrides);
  return {organization_id:organization.id,entity_type:'campaign',entity_id:data.campaignId,issue_id:data.issueId,is_active:true,data};
}
function reportHarness(options={}){
  const calls=[];
  const published=publication();
  published.payload.pages.push({...published.payload.pages[0],pageId:'ad-page',pageNo:2,template:'advertisement'});
  const request=async input=>{
    calls.push(plain(input));assert.equal(input.method,'GET');
    if(input.table==='organizations')return options.organizations||[organization];
    if(input.table==='voy_issues')return options.issues||[gate()];
    if(input.table==='voy_publications'){
      if(options.snapshotError)throw Error('Provider unavailable');
      return options.publications||[published];
    }
    if(input.table==='voy_entities')return options.campaigns??[reportPlan()];
    throw Error('Unexpected read '+input.table);
  };
  const publicApi=coreFactory(request,SITE_MAP,resolveVoyNavigation);
  const report=reportFactory(request,async()=>{throw Error('Unexpected RPC')},{getMember:async()=>({_id:'staff-fixture'})},async()=>options.session??({isSystemAdmin:true}),resolveVoyNavigation,publicApi.getVoyPlacementSnapshotCore);
  return {calls,run:()=>report({issueId:'issue-public'})};
}
test('staff placement report verifies current snapshot position without attributing creative or inventing measurement',async()=>{
  const h=reportHarness({campaigns:[reportPlan({agreedRate:1000,internalNotes:'SECRET'}),reportPlan({campaignId:'second'}),reportPlan({campaignId:'archived',status:'ARCHIVED'}),{...reportPlan({campaignId:'foreign'}),organization_id:'foreign-org'},reportPlan({campaignId:'other',issueId:'other-issue'})]});
  const result=plain(await h.run());
  assert.equal(result.snapshotStatus,'AVAILABLE');assert.equal(result.revision,3);
  assert.equal(result.publishedAt,publishedAt);assert.equal(result.placements.length,3);
  assert.equal(result.placements[0].publishedPageNo,2);assert.equal(result.placements[0].evidence,'SNAPSHOT_MATCH');
  assert.equal(result.placements[0].duplicateAssignment,true);assert.equal(result.placements[2].duplicateAssignment,false);
  assert.equal(result.placements[0].creativeVerified,false);
  assert.deepEqual(result.measurement,{status:'NOT_MEASURED',impressions:null,clicks:null,ctr:null});
  assert.doesNotMatch(JSON.stringify(result),/SECRET|agreedRate|foreign|other-issue|Approved body/);
  assert.ok(h.calls.every(x=>x.method==='GET'&&x.table!=='voy_pages'&&x.table!=='voy_interactions'));
  assert.ok(h.calls.filter(x=>x.table!=='organizations').every(x=>x.query.organization_id==='eq.org-public'&&x.query.issue_id==='eq.issue-public'));
});
test('placement report separates unpublished, missing, invalid and mismatched evidence',async()=>{
  const invalid=publication();invalid.payload.pages[0].pageNo=2;
  const regular=publication();regular.payload.pages.push({...regular.payload.pages[0],pageId:'ad-page',pageNo:2});
  const moved=publication();moved.payload.pages.push({...moved.payload.pages[0],pageId:'another-page',pageNo:2},{...moved.payload.pages[0],pageId:'ad-page',pageNo:3,template:'advertisement'});
  for(const [options,expected] of [
    [{issues:[gate('issue-public',{publish_status:'DRAFT'})]},'ISSUE_NOT_PUBLISHED'],
    [{issues:[gate('issue-public',{publish_status:'ARCHIVED'})]},'ISSUE_ARCHIVED'],
    [{publications:[]},'SNAPSHOT_UNAVAILABLE'],[{snapshotError:true},'SNAPSHOT_UNAVAILABLE'],
    [{publications:[invalid]},'SNAPSHOT_UNAVAILABLE'],
    [{publications:[publication()]},'PAGE_NOT_PUBLISHED'],
    [{publications:[regular]},'NOT_ADVERTISEMENT'],[{publications:[moved]},'PLACEMENT_MISMATCH'],
    [{campaigns:[reportPlan({pageId:''})]},'UNASSIGNED']
  ]){
    const result=await reportHarness(options).run();assert.equal(result.placements[0].evidence,expected);
    assert.equal(result.measurement.impressions,null);
  }
});
test('placement report requires staff access and a tenant-owned issue and fails on incomplete campaign results',async()=>{
  const denied=reportHarness({session:{allowedApps:[]}});await assert.rejects(denied.run(),/VOY_EDITOR_ACCESS_DENIED/);assert.equal(denied.calls.length,0);
  const foreign=reportHarness({issues:[gate('issue-public',{organization_id:'other'})]});await assert.rejects(foreign.run(),/VOY_AD_INVALID_ISSUE/);
  await assert.rejects(reportHarness({campaigns:Array.from({length:501},()=>reportPlan())}).run(),/VOY_AD_REPORT_UNAVAILABLE/);
  const ambiguous=await reportHarness({organizations:[organization,{id:'other',is_active:true}]}).run();assert.equal(ambiguous.snapshotStatus,'UNAVAILABLE');
});
test('advertising report uses a SiteMember facade and is not publicly exported',async()=>{
  const facade=await read('src/backend/SKANDI_CORE/publicContent.web.js');
  const publicFacade=await read('src/backend/SKANDI_CORE/voyMagazine.web.js');
  assert.match(facade,/export const getVoyAdvertisingReport = webMethod\(\s*Permissions\.SiteMember/);
  assert.doesNotMatch(publicFacade,/getVoyAdvertisingReport|getVoyPlacementSnapshotCore/);
});


const singlePageFactory=vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation){'+editorialSource+';return saveVoyPageCore;})',{URL});
function singlePageHarness(options={}){
  const calls=[];
  const save=singlePageFactory(async req=>{
    calls.push(plain(req));
    if(req.method==='GET'){
      if(req.table==='organizations')return [organization];
      if(req.table==='voy_issues')return options.issues??[gate()];
      if(req.table==='voy_pages')return req.query.page_id?(options.existing?[options.existing]:[]):(options.occupied||[]);
    }
    if(req.table==='voy_pages'&&['POST','PATCH'].includes(req.method))return [{...req.body,id:'stored'}];
    throw Error('Unexpected operation');
  },async()=>{throw Error('Unexpected RPC')},{getMember:async()=>({_id:'staff-fixture'})},async()=>({isSystemAdmin:true}),resolveVoyNavigation);
  return {calls,run:()=>save({page:{pageId:'new-copy',issueId:'issue-public',pageNo:2,title:'Copied page',status:'APPROVED',template:'feature',blocks:[]}})};
}
test('single page save checks issue and slot ownership and forces a new page to DRAFT',async()=>{
  const valid=singlePageHarness();const result=await valid.run();assert.equal(result.page.status,'DRAFT');assert.equal(result.page.pageId,'new-copy');
  for(const options of [{issues:[]},{issues:[gate('issue-public',{publish_status:'ARCHIVED'})]},{issues:[gate('issue-public',{organization_id:'foreign'})]},{existing:draftPage({issue_id:'other-issue',page_id:'new-copy'})},{occupied:[draftPage({page_id:'different',page_no:2})]}]){
    const h=singlePageHarness(options);await assert.rejects(h.run(),/VOY_/);assert(h.calls.every(x=>x.method==='GET'));
  }
});


const historyFactory=vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation,getVoyRevisionEvidenceCore){'+editorialSource+';return getVoyRevisionHistoryCore;})',{URL});
function revisionRow(revision,isCurrent=false,overrides={}){
  const row=publication('issue-public',{revision,is_current:isCurrent,...overrides});
  row.payload.issue.revision=revision;
  return row;
}
function historyHarness(options={}){
  const calls=[],records=options.records??[revisionRow(3,true),revisionRow(2,false)];
  const request=async req=>{
    calls.push(plain(req));assert.equal(req.method,'GET');
    if(req.table==='organizations')return options.organizations??[organization];
    if(req.table==='voy_issues')return options.issues??[gate()];
    if(req.table==='voy_publications'){
      if(options.fail)throw Error('Provider unavailable');
      const rows=options.unfiltered?records:records.filter(row=>!req.query.revision||req.query.revision==='eq.'+row.revision);
      return rows.map(row=>req.query.select.includes('payload')?row:Object.fromEntries(Object.entries(row).filter(([key])=>key!=='payload'&&key!=='published_by_wix_member_id')));
    }
    throw Error('Unexpected source '+req.table);
  };
  const api=coreFactory(request,SITE_MAP,resolveVoyNavigation);
  const history=historyFactory(request,async()=>{throw Error('No RPC authorized')},{getMember:async()=>({_id:'staff-fixture'})},async()=>options.session??({isSystemAdmin:true}),resolveVoyNavigation,api.getVoyRevisionEvidenceCore);
  return {calls,run:revision=>history({issueId:'issue-public',revision}),api};
}
test('revision history lists metadata without fetching payloads and inspects a single historical snapshot',async()=>{
  const h=historyHarness();
  const result=plain(await h.run());
  assert.deepEqual(result.revisions,[{revision:3,publishedAt,isCurrent:true},{revision:2,publishedAt,isCurrent:false}]);
  assert.equal(result.truncated,false);
  assert.ok(h.calls.filter(req=>req.table==='voy_publications').every(req=>!req.query.select.includes('payload')));
  const historical=plain(await h.run(2));
  assert.equal(historical.revision,2);assert.equal(historical.isCurrent,false);
  assert.equal(historical.issue.title,'Approved public title');assert.equal(historical.pages[0].snapshotRevision,2);
  assert.equal(historical.pages[0].body,'Approved body');
  assert.doesNotMatch(JSON.stringify(historical),/PRIVATE|SECRET|seoNotes|printSettings|published_by_wix_member_id|publicUrl/);
  assert.ok(h.calls.filter(req=>req.table==='voy_publications').every(req=>req.query.organization_id==='eq.org-public'&&req.query.issue_id==='eq.issue-public'));
  assert.ok(h.calls.every(req=>req.method==='GET'&&req.table!=='voy_pages'));
});

test('revision history rejects unowned issues, denied staff, ambiguous organizations, duplicate or malformed revisions',async()=>{
  const denied=historyHarness({session:{allowedApps:[]}});await assert.rejects(denied.run(),/VOY_EDITOR_ACCESS_DENIED/);assert.equal(denied.calls.length,0);
  await assert.rejects(historyHarness({issues:[gate('issue-public',{organization_id:'foreign'})]}).run(),/VOY_INVALID_ISSUE/);
  await assert.rejects(historyHarness({organizations:[organization,{id:'other',is_active:true}]}).run(),/VOY_PUBLIC_ORGANIZATION_AMBIGUOUS/);
  await assert.rejects(historyHarness().run('2'),/VOY_INVALID_REVISION/);
  await assert.rejects(historyHarness().run(9),/VOY_REVISION_UNAVAILABLE/);
  await assert.rejects(historyHarness({records:[revisionRow(2),revisionRow(2)]}).run(),/VOY_REVISION_HISTORY_INVALID/);
  await assert.rejects(historyHarness({records:[revisionRow(2),revisionRow(2)]}).run(2),/VOY_REVISION_UNAVAILABLE/);
  const invalid=revisionRow(2);invalid.payload.pages[0].issueId='foreign';
  await assert.rejects(historyHarness({records:[invalid]}).run(2),/VOY_PUBLICATION_INVALID/);
  await assert.rejects(historyHarness({records:[revisionRow(2,false,{organization_id:'foreign'})]}).run(),/VOY_REVISION_HISTORY_INVALID/);
  await assert.rejects(historyHarness({fail:true}).run(),/Provider unavailable/);
});

test('revision list caps metadata, archived issues stay inspectable and public bootstrap never returns historical pages',async()=>{
  const large=historyHarness({records:Array.from({length:101},(_,i)=>revisionRow(i+1,i===100))});
  const history=await large.run();assert.equal(history.truncated,true);assert.equal(history.revisions.length,100);assert.equal(history.revisions[0].revision,101);
  const archived=historyHarness({issues:[gate('issue-public',{publish_status:'ARCHIVED'})]});assert.equal((await archived.run(2)).issueStatus,'ARCHIVED');
  const publicResult=plain(await harness({publications:[revisionRow(3,true),revisionRow(2,false)]}).api.getVoyPublicBootstrapCore({}));
  assert.deepEqual(publicResult.pages.map(row=>row.snapshotRevision),[3]);
  const facade=await read('src/backend/SKANDI_CORE/publicContent.web.js'),publicFacade=await read('src/backend/SKANDI_CORE/voyMagazine.web.js');
  assert.match(facade,/export const getVoyRevisionHistory = webMethod\(\s*Permissions\.SiteMember/);
  assert.doesNotMatch(publicFacade,/getVoyRevisionHistory|getVoyRevisionEvidenceCore/);
});


test('publication rejects implicit writes, archived issues and stale or incomplete loaded version stamps',async()=>{
  for(const input of [{issue:{}},{pages:[]},{expected:null},{expected:{issueRevision:1,issueUpdatedAt:publishedAt,pages:[]}},{expected:{issueRevision:3,issueUpdatedAt:publishedAt,pages:[{pageId:'page-1',revision:1,updatedAt:publishedAt}]}},{expected:{issueRevision:3,issueUpdatedAt:publishedAt,pages:[{pageId:'page-1',revision:2,updatedAt:'2026-11-01T12:00:00Z'}]}}]){
    const h=publisher([draftPage()]);await assert.rejects(h.publish(input),/VOY_PUBLISH_/);assert(h.calls.every(req=>req.method==='GET'));
  }
  const archived=publisher([draftPage()],{issue:{publish_status:'ARCHIVED'}});await assert.rejects(archived.publish(),/VOY_INVALID_ISSUE/);
});
const recoveryFactory=vm.runInNewContext('(function(restRequest,rpcRequest,currentMember,requireStaffPortalSessionCore,resolveVoyNavigation,getVoyRevisionEvidenceCore){'+editorialSource+';return recoverVoyRevisionDraftCore;})',{URL});
function recoveryHarness(options={}){
  const target='RECOVERY-1797270000000-abcde',calls=[],drafts=[],pages=[];
  const api=coreFactory(async req=>{
    if(req.table==='organizations')return [organization];
    if(req.table==='voy_publications')return options.snapshots??[revisionRow(2)];
    throw Error('Unexpected snapshot read');
  },SITE_MAP,resolveVoyNavigation);
  let failPages=options.failPages===true;
  const recover=recoveryFactory(async req=>{
    calls.push(plain(req));
    if(req.method==='GET'){
      if(req.table==='organizations')return [organization];
      if(req.table==='voy_issues')return req.query.issue_id==='eq.issue-public'?(options.source??[gate()]):drafts;
      if(req.table==='voy_pages')return pages;
    }
    if(req.method==='POST'&&req.table==='voy_issues'){drafts.push(plain(req.body));return drafts}
    if(req.method==='POST'&&req.table==='voy_pages'){if(failPages){failPages=false;throw Error('Synthetic interrupted bulk insert')}pages.push(...plain(req.body));return pages}
    throw Error('Unexpected mutation '+req.method);
  },async()=>{throw Error('No RPC authorized')},{getMember:async()=>({_id:'staff-fixture'})},async()=>options.session??({isSystemAdmin:true}),resolveVoyNavigation,api.getVoyRevisionEvidenceCore);
  return {target,calls,drafts,pages,run:overrides=>recover({issueId:'issue-public',revision:2,targetIssueId:target,...overrides})};
}
test('historical recovery creates a fresh isolated draft and retries without duplicate writes',async()=>{
  const h=recoveryHarness();const result=await h.run();
  assert.equal(result.issueId,h.target);assert.equal(result.publishStatus,'DRAFT');assert.equal(result.pageCount,1);
  assert.equal(h.drafts[0].publish_status,'DRAFT');assert.equal(h.drafts[0].featured,false);assert.equal(h.drafts[0].pdf_url,'');
  assert.equal(h.pages[0].page_id,h.target+'-p1');assert.equal(h.pages[0].status,'DRAFT');assert.equal(h.pages[0].body,'Approved body');
  assert.doesNotMatch(JSON.stringify(h.pages),/PRIVATE|SECRET/);
  await h.run();assert.equal(h.calls.filter(req=>req.method==='POST').length,2);
  h.pages[0].title='Edited after recovery';await assert.rejects(h.run(),/VOY_RECOVERY_CONFLICT/);
  assert.equal(h.calls.filter(req=>req.method==='POST').length,2);
});
test('interrupted recovery preserves the original and resumes the same empty draft safely',async()=>{
  const h=recoveryHarness({failPages:true});await assert.rejects(h.run(),/VOY_RECOVERY_INCOMPLETE/);
  assert.equal(h.drafts.length,1);assert.equal(h.pages.length,0);
  await h.run();assert.equal(h.drafts.length,1);assert.equal(h.pages.length,1);
  assert.equal(h.calls.filter(req=>req.method==='POST'&&req.table==='voy_issues').length,1);
  assert(h.calls.every(req=>['GET','POST'].includes(req.method)));
});
test('recovery rejects denied staff, foreign issues, invalid target identities and missing snapshots before writes',async()=>{
  for(const [options,input,pattern] of [[{session:{allowedApps:[]}}, {}, /VOY_EDITOR_ACCESS_DENIED/],[{source:[gate('issue-public',{organization_id:'foreign'})]}, {}, /VOY_INVALID_ISSUE/],[{}, {targetIssueId:'issue-public'}, /VOY_INVALID_RECOVERY_ID/],[{snapshots:[]}, {}, /VOY_REVISION_UNAVAILABLE/]]){
    const h=recoveryHarness(options);await assert.rejects(h.run(input),pattern);assert(h.calls.every(req=>req.method==='GET'));
  }
});
