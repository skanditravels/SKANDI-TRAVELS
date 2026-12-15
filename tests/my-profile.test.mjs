import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import { inventory } from "../scripts/lib/inventory.mjs";
import { compilePage } from "../scripts/lib/compile.mjs";
import { APP_ROUTES, isSafeInternalRoute } from "../src/public/siteMap.js";

const require = createRequire(new URL("../scripts/package.json", import.meta.url));
const { JSDOM } = require("jsdom");
const root = fileURLToPath(new URL("..", import.meta.url));
const { rows } = await inventory(root);
const html = await compilePage(root, rows.find(row => row.key === "myProfile"));
const controller = (await readFile(new URL("../src/pages/My Club Profile.u4k31.js", import.meta.url), "utf8"))
  .replace(/^import\s+[\s\S]*?\s+from\s+"[^"]+";\r?\n/gm, "");
const travelerId = "22222222-2222-4222-8222-222222222222";
const trip = { id: "test-booking", bookingReference: "SK1234", departureDate: "2099-04-20", status: "CONFIRMED" };

function memberData() {
  return {
    ok: true,
    profile: {
      id: "test-member", firstName: "Ada", lastName: "Lane", email: "ada@example.test",
      preferredDepartureAirportId: "retired-airport", payload: { seatPreference: "aisle" }
    },
    club: { enrolled: true, tier: { name: "Silver" }, pointsBalance: 200 },
    trips: { upcoming: [trip], history: [], carts: [] },
    references: { airports: [{ id: "current-airport", iata: "ARN", name: "Arlanda" }] },
    travelers: [],
    documents: [{ id: "test-document", bookingId: trip.id, definition_name: "Travel confirmation", status: "ISSUED" }]
  };
}

function setup(t, { query = {}, handlers = {} } = {}) {
  const dom = new JSDOM(html, {
    url: "https://embed.example.test/profile.html", runScripts: "outside-only", pretendToBeVisual: true
  });
  const window = dom.window;
  const sent = [];
  const replies = [];
  const navigations = [];
  const message = (type, payload) => window.dispatchEvent(new window.MessageEvent("message", {
    source: window, data: { source: "SKANDI_WIX_PARENT", type, payload }
  }));
  let inbound;
  let onChange;
  let bootstrapCalls = 0;
  let startupTimeout;
  const data = memberData();
  const location = {
    query, onChange: callback => { onChange = callback; },
    queryParams: {
      add: values => { Object.assign(location.query, values); onChange(); },
      remove: keys => { for (const key of keys) delete location.query[key]; onChange(); }
    },
    to: path => navigations.push(path)
  };
  const embed = {
    onMessage: callback => { inbound = callback; },
    postMessage: reply => {
      replies.push(reply);
      queueMicrotask(() => message(reply.type, reply.payload));
    }
  };
  const $w = id => {
    assert.equal(id, "#htmlMyProfile");
    return embed;
  };
  $w.onReady = handler => handler();
  const timers = new Set();
  t.after(() => {
    for (const timer of timers) clearTimeout(timer);
    window.close();
  });
  vm.runInNewContext(controller, {
    $w, wixLocationFrontend: location, APP_ROUTES, isSafeInternalRoute, URL, console,
    setTimeout: (callback, delay) => {
      const timer = setTimeout(() => { timers.delete(timer); callback(); }, delay);
      timers.add(timer);
      return timer;
    },
    clearTimeout,
    getCustomerProfileBootstrap: async () => {
      bootstrapCalls++;
      return structuredClone(await (handlers.bootstrap ? handlers.bootstrap(data) : data));
    },
    ...handlers
  });
  window.Element.prototype.scrollIntoView = function () {};
  const browserTimeout = window.setTimeout.bind(window);
  const browserClearTimeout = window.clearTimeout.bind(window);
  window.setTimeout = (handler, delay, ...args) => {
    if (delay === 28000) {
      startupTimeout = handler;
      return 28000;
    }
    return browserTimeout(handler, delay, ...args);
  };
  window.clearTimeout = id => {
    if (id === 28000) startupTimeout = null;
    else browserClearTimeout(id);
  };
  window.postMessage = data => {
    sent.push(data);
    queueMicrotask(() => inbound({ data }));
  };
  window.eval(window.document.querySelector('script[data-skandi-part="my-profile"]').textContent);
  const find = selector => window.document.querySelector(selector);
  const select = page => {
    const control = find("#profileSectionSelect");
    control.value = page;
    control.dispatchEvent(new window.Event("change", { bubbles: true }));
  };
  return {
    window, find, select, data, sent, replies, navigations, message,
    current: () => find(".view.active").dataset.page,
    retryTimeout: () => startupTimeout(),
    bootstraps: () => bootstrapCalls
  };
}

test("the profile opens a legacy trip link, shows one greeting, and keeps the active section on refresh", async t => {
  const site = setup(t, { query: { tab: "trips" } });
  await setImmediate();
  assert.equal(site.current(), "trips-upcoming");
  assert.equal(site.find("#profileMasthead").hidden, false);
  assert.match(site.find("#greetingLine").textContent, /Ada/);
  assert.match(site.find("#clubView h2").textContent, /Club overview/);
  assert.equal(site.window.document.querySelectorAll("#greetingLine").length, 1);
  assert.equal(site.find("#profileSectionSelect").options.length, 17);
  assert.ok(site.find('#profileSectionSelect option[value="trips-documents"]'));
  assert.equal(site.bootstraps(), 1);
  assert.ok(site.sent.every(message => message.type !== "CUSTOMER_DOCUMENT_CENTER_READY"));

  site.select("profile-saved");
  assert.equal(site.current(), "profile-saved");
  assert.equal(site.find('[data-view="saved"]').getAttribute("aria-current"), "page");
  site.message("MY_PROFILE_DATA", { ...site.data, requestedSection: "club", requestedView: "overview" });
  assert.equal(site.current(), "profile-saved");
});

test("My SKANDI shows the real next action and opens a deep-linked itinerary with a preparation checklist", async t => {
  const query = {};
  const detail = {
    ok: true, booking: { ...trip, title: "Stockholm" }, documentCartId:"CART-123",
    provider: { air: { id: "ord_test", status: "confirmed", slices: [{ segments: [{
      id: "seg_test", origin: { iataCode: "EWR", timeZone: "America/New_York" },
      destination: { iataCode: "ARN", timeZone: "Europe/Stockholm" },
      departingAt: "2099-04-20T17:30:00", arrivingAt: "2099-04-21T07:40:00"
    }] }] } }
  };
  const site = setup(t, { query, handlers: {
    bootstrap: data => {
      data.trips.upcoming[0] = detail.booking;
      data.documents.push({ id:"required-document", bookingId:trip.id, definition_name:"Complete traveler details",
        status:"WAITING_FOR_DATA", dueAt:"2099-04-12" });
      return data;
    },
    getCustomerBookingDetail: async () => detail,
    getCustomerSupportBootstrap: async () => ({ workflows: [] }),
    listCustomerSupportCases: async () => ({ cases: [] })
  } });
  await setImmediate();
  assert.equal(site.current(), "home-overview");
  assert.match(site.find("#accountHome h2").textContent, /Stockholm/);
  assert.match(site.find(".home-trip-action").textContent, /Complete traveler details/);
  site.find(".home-trip-action button").click();
  await setImmediate();
  assert.equal(site.current(), "trips-detail");
  assert.equal(query.trip, trip.id);
  const link=site.find('#trip-documents [data-route]');
  assert.equal(link.dataset.route,APP_ROUTES.customerDocumentCenter+"?bookingId=CART-123");
  assert.match(site.find("#trip-itinerary").textContent, /EWR → ARN/);
  assert.match(site.find("#trip-preparation").textContent, /Complete traveler details/);
  assert.ok(site.find('[data-trip-download="calendar"]'));
  site.find("#backToTrips").click();
  await setImmediate();
  assert.equal(site.current(), "trips-upcoming");
  assert.equal(query.trip, undefined);
});

test("a missing bootstrap can be retried from the account page", async t => {
  let finish;
  const site = setup(t, {
    query: { section: "profile", view: "travelers" },
    handlers: { bootstrap: () => new Promise(resolve => { finish = resolve; }) }
  });
  await setImmediate();
  site.retryTimeout();
  assert.match(site.find("#profileLoadMessage").textContent, /longer than expected/);
  assert.equal(site.find("#profileRetry").hidden, false);
  site.find("#profileRetry").click();
  finish(site.data);
  await setImmediate();
  assert.equal(site.find("#profileLoadState").hidden, true);
  assert.equal(site.current(), "profile-travelers");
  assert.equal(site.bootstraps(), 1);
});

test("contact and travel forms submit only their fields and refresh once after each confirmed save", async t => {
  const submitted = [];
  let site;
  site = setup(t, {
    query: { section: "profile", view: "details" },
    handlers: {
      getCustomerEmailPreferences: async () => ({ ok: true, subscribed: false }),
      updateCustomerProfile: async ({ profile }) => {
        submitted.push(structuredClone(profile));
        site.data.profile = { ...site.data.profile, ...profile };
        return { ok: true, profile: site.data.profile };
      }
    }
  });
  await setImmediate();
  const contact = site.find("#contactForm");
  contact.elements.firstName.value = "Ada-Marie";
  contact.requestSubmit();
  await setImmediate();
  assert.deepEqual(Object.keys(submitted[0]), ["firstName", "lastName", "displayName", "email", "phone"]);
  assert.match(contact.querySelector(".form-status").textContent, /Contact details saved/);
  assert.equal(site.current(), "profile-details");
  assert.equal(site.bootstraps(), 2);
  site.select("account-settings");
  await setImmediate();
  const preferences = site.find("#profileForm");
  assert.equal(preferences.elements.preferredDepartureAirportId.value, "retired-airport");
  preferences.elements.seatPreference.value = "window";
  preferences.requestSubmit();
  await setImmediate();
  assert.equal(submitted[1].seatPreference, "window");
  assert.equal(Object.hasOwn(submitted[1], "preferredDepartureAirportId"), false);
  assert.equal(Object.hasOwn(submitted[1], "email"), false);
  assert.match(preferences.querySelector(".form-status").textContent, /Travel preferences saved/);
  assert.equal(site.current(), "account-settings");
  assert.equal(site.bootstraps(), 3);
});

test("the traveler form validates names and saves through the existing profile handler", async t => {
  let site;
  site = setup(t, {
    query: { section: "profile", view: "travelers" },
    handlers: {
      saveCustomerTraveler: async ({ traveler }) => {
        assert.equal(traveler.firstName, "Grace");
        assert.equal(traveler.lastName, "Lee");
        const row = { ...traveler, id: travelerId };
        site.data.travelers.push(row);
        return { ok: true, traveler: row };
      }
    }
  });
  await setImmediate();
  site.find("#addTraveler").click();
  const form = site.find("#travelerForm");
  form.requestSubmit();
  assert.ok(!site.sent.some(message => message.type === "MY_PROFILE_SAVE_TRAVELER"));
  form.elements.firstName.value = "Grace";
  form.elements.lastName.value = "Lee";
  site.find("#saveTravelerModal").click();
  await setImmediate();
  assert.match(site.find("#travelerGrid").textContent, /Grace Lee/);
  assert.equal(site.find("#modalShade").classList.contains("open"), false);
  assert.equal(site.bootstraps(), 2);
});

test("support opens the member’s linked trip and presents documents as clickable links", async t => {
  const site = setup(t, {
    query: { section: "support", view: "cases" },
    handlers: {
      getCustomerSupportBootstrap: async () => ({ workflows: [] }),
      listCustomerSupportCases: async () => ({ cases: [{ caseId: "test-case", subject: "My trip" }] }),
      getCustomerSupportCase: async () => ({ case: { caseId: "test-case", bookingRef: "sk1234" }, messages: [] }),
      getCustomerBookingDetail: async ({ bookingId }) => {
        assert.equal(bookingId, trip.id);
        return { ok: true, booking: trip };
      },
      getCustomerDocument: async () => ({
        ok: true, document: { id: "test-document", fileUrl: "https://files.example.test/trip.pdf" }
      })
    }
  });
  await setImmediate();
  site.find('[data-support-case="test-case"]').click();
  await setImmediate();
  assert.equal(site.find("#supportDuffel").hidden, false);
  site.find("#supportDuffel").click();
  await setImmediate();
  assert.equal(site.current(), "trips-detail");
  assert.equal(site.navigations.length, 0);
  site.find("[data-open-doc]").click();
  await setImmediate();
  assert.equal(site.find("#bookingDocumentStatus a").href, "https://files.example.test/trip.pdf");
  assert.equal(site.find("#bookingDocumentStatus a").target, "_blank");
  site.find("[data-trip-help=general]").click();
  assert.equal(site.current(), "support-new");
  assert.equal(site.find("#supportNewForm").elements.bookingRef.value, "SK1234");
});

test("saving a partial traveler record preserves stored details and rejects unconfirmed writes", async () => {
  const member = { id: "member-profile", member_id: "test-member", wix_member_id: "test-member" };
  const traveler = { id: travelerId, first_name: "Grace", middle_name: "Ann", last_name: "Lee",
    passport_country_id: "old-country", traveler_type: "Companion", payload: { existing: true } };
  let available = true;
  const patches = [];
  const raw = await readFile(new URL("../src/backend/SKANDI_CORE/customerProfile.js", import.meta.url), "utf8");
  const module = raw.replace(/^import\s+[\s\S]*?\s+from\s+"[^"]+";\r?\n/gm, "").replace(/^export /gm, "");
  const core = vm.runInNewContext(module + "\n({saveCustomerTravelerCore,updateCustomerProfileCore,getCustomerCheckoutTravelersCore})", {
    restRequest: async ({ table, method, query, body }) => {
      if (method === "PATCH") {
        patches.push({ table, query, body });
        return available && table === "customer_travelers" ? [{ ...traveler, ...body }] : [];
      }
      return table === "customer_profiles" ? [member] : [traveler];
    }
  });
  const context = { memberId: member.member_id };
  const checkout = await core.getCustomerCheckoutTravelersCore(context);
  assert.equal(checkout.travelers[0].firstName, "Grace");
  assert.deepEqual(Object.keys(checkout.travelers[0]).sort(), ["birthDate", "firstName", "gender", "id", "lastName", "middleName"]);
  const response = await core.saveCustomerTravelerCore(context, { traveler: { id: travelerId, phone: "555-0100" } });
  assert.equal(response.traveler.middleName, "Ann");
  assert.equal(response.traveler.passportCountryId, "old-country");
  assert.equal(patches[0].query.member_id, "eq.test-member");
  assert.deepEqual(Object.keys(patches[0].body).sort(), ["phone", "updated_at"]);
  available = false;
  await assert.rejects(core.saveCustomerTravelerCore(context, { traveler: { id: travelerId, phone: "555-0100" } }),
    { code: "TRAVELER_SAVE_NOT_CONFIRMED" });
  await assert.rejects(core.updateCustomerProfileCore(context, { profile: { firstName: "Ada" } }),
    { code: "PROFILE_SAVE_NOT_CONFIRMED" });
});

test("My SKANDI shows countdown, mobile navigation and truthful service failures", async t => {
  const site=setup(t,{handlers:{bootstrap:async data=>({...data,notifications:[],availability:{notifications:"UNAVAILABLE",documents:"PARTIAL",wallet:"UNAVAILABLE",paymentMethods:"UNAVAILABLE"}}),getCustomerBookingDetail:async()=>({ok:true,booking:trip})}});
  await setImmediate();
  assert.match(site.find(".trip-countdown").textContent,/days/);
  assert.match(site.find(".overview-action-center").textContent,/could not be loaded/);
  const tabs=site.window.document.querySelector(".profile-mobile-tabs");
  assert.equal(tabs.querySelector('[data-section="home"]').getAttribute("aria-current"),"page");
  tabs.querySelector('[data-section="trips"]').click();
  assert.equal(site.current(),"trips-upcoming");
  assert.equal(tabs.querySelector('[data-section="trips"]').getAttribute("aria-current"),"page");
  site.select("account-notifications");
  assert.match(site.find("#notifications").textContent,/Updates unavailable/);
  assert.doesNotMatch(site.find("#notifications").textContent,/caught up/);
  site.select("profile-wallet");assert.match(site.find("#walletGrid").textContent,/Wallet unavailable/);
});

test("guest booking access requires an unowned booking, matching verified login email, and current verified link", async()=>{
 const raw=await readFile(new URL("../src/backend/SKANDI_CORE/customerProfile.js",import.meta.url),"utf8");
 const module=raw.replace(/^import\s+[\s\S]*?\s+from\s+"[^"]+";\r?\n/gm,"").replace(/^export /gm,"");
 const id="11111111-1111-4111-8111-111111111111", member={id:"profile",member_id:"member",wix_member_id:"member"};
 const booking={id,customer_email:"guest@example.test",customer_member_id:null,booking_reference:"SK1234"};
 const auth={memberId:"member",email:"guest@example.test",emailVerified:true};
 let link={booking_id:id,status:"Verified",verified_at:"2026-12-01T00:00:00Z"},writes=0;
 const core=vm.runInNewContext(module+"\n({ownedBooking,linkCustomerBookingCore,bookingsFor,validBookingLink,verifiedGuestContact,bookingDocuments})",{
   restRequest:async({table,method,query,body})=>{
     if(table==="customer_profiles")return [member];
     if(table==="altea_bookings")return query.customer_member_id?(booking.customer_member_id==="member"?[booking]:[]):[booking];
     if(table==="altea_passengers")return [{id:"passenger",last_name:"Lane"}];
     if(table==="customer_profiles_booking_links"){if(method==="POST"){writes++;link={...body};return [link]}return link?[link]:[];}
     return [];
   }
 });
 assert.equal((await core.ownedBooking(auth,{bookingId:id})).row.id,id);
 await assert.rejects(core.ownedBooking({...auth,emailVerified:false},{bookingId:id}),{code:"BOOKING_NOT_FOUND"});
 await assert.rejects(core.ownedBooking({...auth,email:"other@example.test"},{bookingId:id}),{code:"BOOKING_NOT_FOUND"});
 link.status="Revoked";
 await assert.rejects(core.ownedBooking(auth,{bookingId:id}),{code:"BOOKING_NOT_FOUND"});
 assert.equal((await core.bookingsFor(member,{links:[link]},auth)).length,0);
 link.status="Verified";link.verified_at=null;
 await assert.rejects(core.ownedBooking(auth,{bookingId:id}),{code:"BOOKING_NOT_FOUND"});
 link=null;
 await assert.rejects(core.linkCustomerBookingCore({...auth,emailVerified:false},{bookingReference:"SK1234",lastName:"Lane"}),{code:"BOOKING_NOT_FOUND"});
 assert.equal(writes,0);
 assert.equal((await core.linkCustomerBookingCore(auth,{bookingReference:"SK1234",lastName:"Lane"})).linked,true);
 assert.equal(writes,1);
 booking.customer_member_id="different-member";
 await assert.rejects(core.ownedBooking(auth,{bookingId:id}),{code:"BOOKING_NOT_FOUND"});
 assert.equal((await core.bookingsFor(member,{links:[link]},auth)).length,0);
 booking.customer_member_id="member";
 assert.equal((await core.ownedBooking({...auth,emailVerified:false},{bookingId:id})).row.id,id);
});

test("documents are batched only for authorized bookings and a failed read is partial",async()=>{
 const raw=await readFile(new URL("../src/backend/SKANDI_CORE/customerProfile.js",import.meta.url),"utf8");
 const module=raw.replace(/^import\s+[\s\S]*?\s+from\s+"[^"]+";\r?\n/gm,"").replace(/^export /gm,"");
 const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222",outside="33333333-3333-4333-8333-333333333333";
 let requests=0,failed=false;
 const core=vm.runInNewContext(module+"\n({bookingDocuments})",{restRequest:async({table,query})=>{
  assert.equal(table,"altea_booking_documents");requests++;
  assert(!query.booking_id.includes(outside));
  if(failed)throw Error("unavailable");
  return [{id:"doc-a",booking_id:a},{id:"doc-b",booking_id:b},{id:"doc-outside",booking_id:outside}];
 }});
 const result=await core.bookingDocuments([{id:a},{id:b}],[]);
 assert.equal(requests,1);assert.equal(result.status,"AVAILABLE");assert.deepEqual(Array.from(result.documents,x=>x.id),["doc-a","doc-b"]);
 failed=true;
 assert.equal((await core.bookingDocuments([{id:a},{id:b}],[])).status,"PARTIAL");
});

test("Club deep links, enrollment, paused service and conflicting records never expose stale rewards", async t => {
  const standard = { enrolled: false, status: "NOT_ENROLLED", programStatus: "ACTIVE" };
  let rewardCalls = 0, finish;
  const site = setup(t, { query: { section: "club", view: "rewards" }, handlers: {
    bootstrap: data => ({ ...data, club: standard }),
    getCustomerClubRewards: () => { rewardCalls++; return new Promise(resolve => { finish = resolve; }); }
  }});
  await setImmediate();
  assert.equal(site.current(), "club-overview");
  assert.ok(site.find("#clubView [data-ask-club]"));
  assert.equal(site.find(".pass-tile"), null);
  assert.equal(site.find('option[value="club-activity"]').disabled, true);
  assert.equal(rewardCalls, 0);
  const refresh = club => site.message("MY_PROFILE_DATA", { ...site.data, club });
  const active = { ...site.data.club, status: "ENROLLED", programStatus: "ACTIVE", travelEligibility: true,
    ledger: [{ description: "Prior entry", amount: 200 }] };
  refresh(active);
  assert.match(site.find(".pass-tile").textContent, /200/);
  assert.match(site.find("#clubActivityView").textContent, /Prior entry/);
  refresh({ ...active, ledgerAvailable: false, ledger: [] });
  assert.match(site.find("#clubActivityView").textContent, /temporarily unavailable/);
  assert.ok(site.find("#clubActivityView [data-refresh-profile]"));
  site.select("club-rewards");
  await setImmediate();
  assert.equal(rewardCalls, 1);
  refresh({ ...active, travelEligibility: false });
  finish({ ok: true, rewards: [{ name: "Stale reward", points: 5 }] });
  await setImmediate();
  assert.equal(site.current(), "club-overview");
  assert.match(site.find("#clubView").textContent, /records differ/);
  assert.equal(site.find("#clubActivityView").textContent, "");
  assert.equal(site.find("#clubRewards").textContent, "");
  refresh({ ...active, programStatus: "PAUSED" });
  assert.match(site.find("#clubView").textContent, /paused/);
  refresh({ ...active, status: "UNAVAILABLE" });
  assert.match(site.find("#clubView").textContent, /temporarily unavailable/);
  assert.equal(site.find("#clubView [data-ask-club]"), null);
  refresh(standard);
  site.find("#clubView [data-ask-club]").click();
  await setImmediate();
  assert.equal(site.current(), "support-new");
  assert.match(site.find("#supportNewForm").elements.subject.value, /SKANDI Club/);
  assert.ok(!site.sent.some(m => /CREATE|SAVE|ENROLL/.test(m.type)));
});

test("document center filters partial results and opens the existing booking detail flow", async t => {
  const site = setup(t, { query: { tab: "documents" }, handlers: {
    bootstrap: data => ({ ...data, availability: { documents: "PARTIAL" } }),
    getCustomerBookingDetail: async () => ({ ok: true, booking: trip })
  }});
  await setImmediate();
  assert.equal(site.current(), "trips-documents");
  assert.match(site.find("#documentCenter").textContent, /Some documents are unavailable/);
  site.find('[data-doc-filter="attention"]').click();
  assert.equal(site.find("#documentCenter [data-booking]"), null);
  site.find('[data-doc-filter="issued"]').click();
  assert.match(site.find("#documentCenter").textContent, /Travel confirmation/);
  site.find('#documentCenter [data-trip-target="trip-documents"]').click();
  await setImmediate();
  assert.equal(site.current(), "trips-detail");
  assert.ok(site.sent.some(m => m.type === "MY_PROFILE_BOOKING_DETAIL" && m.payload.bookingId === trip.id));
});

test("native member actions resolve a unique private app page at click time and keep card details masked", async t => {
  const page = (name, url) => ({ applicationId: "demo-app", name, url });
  const pages = [page("My Wallet", "/members/cards"), page("Account Settings", "/members/settings"),
    page("My Addresses", "/riaintra/accounts"), page("My Orders", "//outside.invalid"),
    { name: "My Wallet", url: "/duplicate-without-app" }];
  let resets = 0;
  const site = setup(t, { query: { tab: "wallet" }, handlers: {
    wixSiteFrontend: { getSiteStructure: () => ({ pages }) },
    authentication: { promptForgotPassword: async () => { resets++; } },
    bootstrap: data => ({ ...data, paymentMethods: [
      { brand: "Example", last4: "0042", expiryYear: 2002, expiryMonth: 3 },
      { last4: "invalid-long-value" }, { last4: "9999", active: false }
    ] })
  }});
  await setImmediate();
  const button = action => site.find('[data-member-action="' + action + '"]');
  assert.equal(site.current(), "profile-wallet");
  assert.match(site.find("#paymentGrid").textContent, /•••• 0042/);
  assert.match(site.find("#paymentGrid").textContent, /Expired/);
  assert.doesNotMatch(site.find("#paymentGrid").textContent, /9999|invalid/);
  for (const action of ["orders", "addresses", "travelWallet"]) assert.equal(button(action), null);
  button("wallet").click();
  await setImmediate();
  pages.push(page("My Wallet", "/other/cards"));
  button("wallet").click();
  await setImmediate();
  button("settings").click();
  button("reset").click();
  await setImmediate();
  assert.deepEqual(site.navigations, ["/members/cards", "/members/settings"]);
  assert.equal(resets, 1);
});

test("the travel portal opens only on Stripe and never posts session credentials to the embed", async t => {
  let url = "https://billing.stripe.com.example.test/p/session?secret=demo-session";
  const site = setup(t, { query: { tab: "wallet" }, handlers: {
    bootstrap: data => ({ ...data, travelWalletEnabled: true }),
    openCustomerTravelWallet: async () => ({ url })
  }});
  await setImmediate();
  const open = () => site.find('[data-member-action="travelWallet"]').click();
  open();
  await setImmediate();
  assert.deepEqual(site.navigations, []);
  url = "https://billing.stripe.com/p/session?secret=demo-session";
  open();
  await setImmediate();
  assert.deepEqual(site.navigations, [url]);
  assert.doesNotMatch(JSON.stringify(site.replies), /demo-session/);
});

test("master language changes update navigation, invitation and wallet labels without touching traveler data", async t => {
  const site = setup(t, { query: { tab: "wallet" } });
  await setImmediate();
  for (const [language, expected] of [["SV", "Min plånbok"], ["NO", "Min lommebok"], ["DA", "Min tegnebog"], ["FI", "Lompakkoni"], ["EN", "My Wallet"]]) {
    site.message("SKANDI_MASTER_CONFIG", { settings: { language } });
    assert.equal(site.find('option[value="profile-wallet"]').textContent, expected);
    assert.ok(site.find('#sideMenu [data-view="wallet"] svg'));
    assert.match(site.find("#greetingLine").textContent, /Ada/);
    assert.equal(site.current(), "profile-wallet");
  }
  site.message("MY_PROFILE_DATA", { ...site.data, club: { status: "NOT_ENROLLED", programStatus: "ACTIVE", enrolled: false } });
  site.message("SKANDI_MASTER_CONFIG", { settings: { language: "SV" } });
  assert.match(site.find("#clubView").textContent, /Upptäck SKANDI Club/);
  assert.match(site.find("#walletActions").textContent, /Kort för resor/);
});
