import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { EMAIL_PLATFORM, EMAIL_WORKFLOWS } from "../src/backend/SKANDI_CORE/automationEmailConfig.js";
import { compileAutomationEmailContent } from "../src/backend/SKANDI_CORE/automationEmailTemplates.js";

const source = (await readFile(new URL("../src/backend/SKANDI_CORE/stripeClient.js", import.meta.url), "utf8"))
  .replace(/^import .*;$/gm, "").replace(/^export /gm, "");
const owner = { memberId: "demo-member" };
const cart = { member_id: owner.memberId, cart_id: "demo-cart" };
const prepared = { payment: {
  paymentIntentId: "pi_example", clientSecret: "demo-intent", status: "requires_payment_method"
}};
const returnUrl = EMAIL_PLATFORM.myProfileUrl + "?section=profile&view=wallet";
const portalUrl = "https://billing.stripe.com/p/session?secret=demo";
const walletKey = createHash("sha256").update("skandi:travel-wallet:v1:" + owner.memberId).digest("hex");

function fakeProvider({ config = "bpc_example", count = 1, key = walletKey, intent = {}, unavailable = false } = {}) {
  const requests = [];
  const customer = { id: "cus_example", metadata: { skandi_wallet: key } };
  const current = { id: "pi_example", client_secret: "demo-intent", status: prepared.payment.status,
    metadata: { idempotency_context: cart.cart_id }, ...intent };
  async function fetch(url, options) {
    const { pathname, searchParams } = new URL(url);
    const body = Object.fromEntries(new URLSearchParams(options.body));
    requests.push({ pathname, body, query: searchParams.get("query"), idempotency: options.headers["Idempotency-Key"] });
    let response;
    switch (pathname) {
      case "/v1/customers/search": response = { data: Array(count).fill(customer), has_more: false }; break;
      case "/v1/customers/cus_example":
      case "/v1/customers": response = customer; break;
      case "/v1/billing_portal/sessions": response = { ...body, url: portalUrl }; break;
      case "/v1/payment_intents/pi_example": response = { ...current, ...body }; break;
      case "/v1/customer_sessions":
        if (unavailable) throw new Error("offline");
        response = { customer: body.customer, client_secret: "demo-session" };
        break;
      default: throw new Error("Unexpected endpoint");
    }
    return { ok: true, text: async () => JSON.stringify(response) };
  }
  const api = vm.runInNewContext(source + "\n;({travelWalletConfigured,openTravelWalletPortal,withTravelWallet})", {
    createHash, fetch, elevate: fn => fn, setTimeout, clearTimeout,
    secrets: { getSecretValue: async name => name === "STRIPE_TRAVEL_WALLET_CONFIG" ? config : "fixture" }
  });
  return { ...api, requests };
}

test("wallet is optional, never created by checkout, and unreachable by guests or other owners", async () => {
  const disabled = fakeProvider({ config: "" });
  assert.equal(await disabled.travelWalletConfigured(), false);
  assert.equal(await disabled.withTravelWallet(owner, cart, prepared), prepared);
  await assert.rejects(disabled.openTravelWalletPortal(owner.memberId, returnUrl));
  assert.equal(disabled.requests.length, 0);
  const api = fakeProvider({ count: 0 });
  assert.equal(await api.withTravelWallet({ guestHash: "demo" }, cart, prepared), prepared);
  await assert.rejects(api.withTravelWallet({ memberId: "other" }, cart, prepared));
  assert.equal(api.requests.length, 0);
  assert.equal(await api.withTravelWallet(owner, cart, prepared), prepared);
  assert.deepEqual(api.requests.map(r => r.pathname), ["/v1/customers/search"]);
});

test("only explicit portal setup can create a scoped customer, with idempotent retries", async () => {
  const api = fakeProvider({ count: 0 });
  for (let i = 0; i < 2; ++i) {
    const { url } = await api.openTravelWalletPortal(owner.memberId, returnUrl);
    assert.equal(url, portalUrl);
  }
  const creates = api.requests.filter(r => r.pathname === "/v1/customers");
  assert.equal(creates.length, 2);
  assert.ok(creates[0].idempotency);
  assert.equal(creates[0].idempotency, creates[1].idempotency);
  assert.deepEqual(creates[0].body, { "metadata[skandi_wallet]": walletKey });
  assert.ok(!JSON.stringify(api.requests).includes(owner.memberId));
  assert.deepEqual(api.requests.at(-1).body, {
    customer: "cus_example", configuration: "bpc_example", return_url: returnUrl
  });
});

test("an ambiguous or changed Stripe customer cannot open a wallet or obtain a session", async () => {
  for (const params of [{ count: 2 }, { key: "another-owner" }]) {
    const api = fakeProvider(params);
    await assert.rejects(api.openTravelWalletPortal(owner.memberId, returnUrl));
    const result = await api.withTravelWallet(owner, cart, prepared);
    assert.equal(result.payment.walletUnavailable, true);
    assert.ok(!result.payment.customerSessionClientSecret);
    assert.ok(api.requests.every(r => r.pathname.startsWith("/v1/customers/")));
  }
});

test("saved cards use the owned intent and on-session consent without a second authorization", async () => {
  const api = fakeProvider();
  const result = await api.withTravelWallet(owner, cart, prepared);
  assert.equal(result.payment.customerSessionClientSecret, "demo-session");
  assert.ok(!prepared.payment.customerSessionClientSecret);
  assert.ok(api.requests[0].query.includes(walletKey));
  const session = api.requests.find(r => r.pathname === "/v1/customer_sessions");
  assert.equal(session.body["components[payment_element][features][payment_method_save_usage]"], "on_session");
  assert.equal(session.body["components[payment_element][features][payment_method_redisplay]"], "enabled");
  assert.deepEqual(api.requests.at(-1).body, { customer: "cus_example" });
  assert.equal(api.requests.at(-1).pathname, "/v1/payment_intents/pi_example");
  assert.ok(api.requests.at(-1).idempotency);
  assert.equal(api.requests.length, 5);
  const offline = fakeProvider({ unavailable: true });
  const fallback = await offline.withTravelWallet(owner, cart, prepared);
  assert.equal(fallback.payment.walletUnavailable, true);
  assert.equal(fallback.payment.clientSecret, prepared.payment.clientSecret);
  assert.equal(offline.requests.at(-1).pathname, "/v1/customer_sessions");
});

test("a conflicting payment context blocks the checkout before issuing a customer session", async () => {
  for (const intent of [{ customer: "cus_other" }, { metadata: { cart_id: "other" } },
    { client_secret: "changed" }, { status: "succeeded" }]) {
    const api = fakeProvider({ intent });
    await assert.rejects(api.withTravelWallet(owner, cart, prepared), { code: "TRAVEL_WALLET_UNAVAILABLE" });
    assert.ok(!api.requests.some(r => r.pathname === "/v1/customer_sessions"));
  }
});

test("Club email family uses verified assets, private profile actions and escaped copy", () => {
  const keys = Object.keys(EMAIL_WORKFLOWS).filter(key => EMAIL_WORKFLOWS[key].category === "CLUB");
  assert.equal(keys.length, 6);
  for (const workflowKey of keys) {
    const compiled = compileAutomationEmailContent({ workflowKey, copyOverrides: { headline: "Trip & <example>" } });
    const { mjml } = JSON.parse(compiled.content.composer.composerDataJson);
    assert.ok(mjml.includes(EMAIL_PLATFORM.assets.clubPremiumLogoUrl));
    assert.ok(mjml.includes(EMAIL_PLATFORM.assets.clubEmailHeroUrl));
    assert.ok(mjml.includes(EMAIL_PLATFORM.myProfileUrl + "?section=club&amp;view="));
    assert.ok(mjml.includes("Trip &amp; &lt;example&gt;"));
    assert.equal(mjml.includes("Manage email preferences"), compiled.emailType === "PROMOTIONAL");
    assert.ok(!mjml.includes("Join SKANDI Club"));
    if (workflowKey === "CLUB_FIRST_POINTS") {
      assert.equal(compiled.triggerKey, "");
      assert.equal(compiled.emailType, "PROMOTIONAL");
      assert.deepEqual(compiled.requiredPlaceholders, ["contact.name.first", "clubPointsChange", "clubPoints"]);
      for (const field of compiled.requiredPlaceholders) assert.ok(mjml.includes("$" + "{" + field + "}"));
      assert.match(mjml, /view=activity/);
      assert.throws(() => compileAutomationEmailContent({ workflowKey, audience: "EMPLOYEE" }));
    }
  }
});
