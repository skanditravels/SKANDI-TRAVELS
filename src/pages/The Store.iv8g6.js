import { isSafeInternalRoute } from "public/siteMap";
import wixLocationFrontend from "wix-location-frontend";
import wixEcomFrontend from "wix-ecom-frontend";
import { createPublicSupportCase } from "backend/SKANDI_CORE/customerSupport.web";

import {
  listStorefrontProducts,
  resolveStoreVariant
} from "backend/SKANDI_CORE/storefront.web";

import {
  getStorefrontCartV2,
  addProductToCurrentCartV2
} from "backend/SKANDI_CORE/storeCartV2.web";

import {
  getStoreGiftCardCatalog,
  addStoreGiftCardToCurrentCart
} from "backend/SKANDI_CORE/storeGiftCards.web";

const EMBED_ID = "#skandiStoreEmbed";
const STOREFRONT_SOURCE = "SKANDI_STOREFRONT";
const PARENT_SOURCE = "SKANDI_WIX_PARENT";
const WIX_STORES_APP_ID = "215238eb-22a5-4c36-9e7b-e7c08025e04e";
const CHECKOUT_PATH = "/the-store/store-checkout";
const ORDERS_PATH = "/my-orders";

let embed = null;
let loadingPromise = null;
let cachedCatalog = null;
let catalogLoadedAt = 0;
let adding = false;
let initialCategory = "";
let initialProduct = "", initialSale = false;

function parseMessage(value) {
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch (_) { return null; }
  }
  return value && typeof value === "object" ? value : null;
}

function send(type, payload = {}) {
  if (!embed || typeof embed.postMessage !== "function") return;
  embed.postMessage({
    source: PARENT_SOURCE,
    type,
    payload,
    timestamp: new Date().toISOString()
  });
}

function textValue(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return value.translated || value.original || value.formattedAmount || value.formatted || fallback;
}

function moneyLabel(value) {
  if (!value) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return value.formattedAmount || value.formattedConvertedAmount || value.formatted || value.amount || value.convertedAmount || "";
}

function normalizeCartV2(raw = {}) {
  const cart = raw?.cart || raw || {};
  const items = Array.isArray(cart.lineItems) ? cart.lineItems : [];
  return {
    id: cart._id || cart.id || "",
    lineItems: items.map(item => ({
      id: item._id || item.id || "",
      productId: item?.source?.catalogReference?.catalogItemId || "",
      name: textValue(item.name, "Product"),
      quantity: Number(item?.quantityInfo?.requestedQuantity ?? item?.quantityInfo?.confirmedQuantity ?? 1),
      imageUrl: typeof item?.attributes?.image === "string" ? item.attributes.image : (item?.attributes?.image?.url || item?.attributes?.image?.src || ""),
      optionsLabel: Array.isArray(item?.attributes?.descriptionLines)
        ? item.attributes.descriptionLines.map(line => {
            const name = textValue(line.name);
            const value = textValue(line.value?.plainText || line.value);
            return name && value ? `${name}: ${value}` : (name || value);
          }).filter(Boolean).join(", ")
        : "",
      priceLabel: moneyLabel(item?.pricing?.totalPrice)
    })),
    totalLabel: moneyLabel(cart.subtotal)
  };
}

async function loadCatalog(force = false) {
  if (cachedCatalog && !force && Date.now() - catalogLoadedAt < 60000) {
    send("STOREFRONT_PRODUCTS", cachedCatalog);
    return cachedCatalog;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const [store, gift] = await Promise.allSettled([
      listStorefrontProducts({ limit: 300 }),
      getStoreGiftCardCatalog()
    ]);
    const storeResult = store.status === "fulfilled" && store.value?.ok !== false ? store.value : null;
    const giftResult = gift.status === "fulfilled" && gift.value?.ok !== false ? gift.value : null;
    const giftProducts = Array.isArray(giftResult?.products) ? giftResult.products : [];
    if (!storeResult) console.error("[Store Page] Product catalog failed.", store.status === "rejected" ? store.reason : store.value);
    if (!giftResult) console.warn("[Store Page] Gift card catalog failed.", gift.status === "rejected" ? gift.reason : gift.value);
    if (!storeResult && !giftProducts.length) throw new Error("We couldn’t load the store. Please try again.");

    catalogLoadedAt = storeResult && giftResult ? Date.now() : 0;
    cachedCatalog = {
      ...storeResult,
      products: Array.isArray(storeResult?.products) ? storeResult.products : [],
      categories: Array.isArray(storeResult?.categories) ? storeResult.categories : [],
      catalogUnavailable: !storeResult,
      giftCardCatalog: giftResult || null,
      giftCardProducts: giftProducts,
      giftCardAvailable: giftProducts.length > 0,
      initialCategory, initialProduct, initialSale
    };

    send("STOREFRONT_PRODUCTS", cachedCatalog);
    void sendCart();
    return cachedCatalog;
  })();

  try { return await loadingPromise; }
  finally { loadingPromise = null; }
}

async function sendCart() {
  try {
    const result = await getStorefrontCartV2();
    send("STOREFRONT_CART", { cart: normalizeCartV2(result?.cart || {}) });
  } catch (error) {
    console.warn("[Store Page] Cart V2 unavailable.", error);
    send("STOREFRONT_ERROR", { stage: "cart", message: "Your shopping bag could not be loaded. Please try again." });
  }
}

function findProduct(productId) {
  return cachedCatalog?.products?.find(product => String(product.id) === String(productId)) || null;
}

async function resolveVariant(productId, choices = {}) {
  const product = findProduct(productId);
  const selectedChoices = choices && typeof choices === "object" ? choices : {};
  if (!Object.keys(selectedChoices).length && product?.defaultVariantId) return { variantId: product.defaultVariantId };
  const result = await resolveStoreVariant({ productId, choices: selectedChoices });
  if (!result || result.ok === false || !result.variantId) {
    throw new Error(result?.message || "The selected product option is unavailable.");
  }
  return result;
}

async function refreshFrontendCart() {
  try { await wixEcomFrontend.refreshCart(); } catch (_) {}
}

async function addProduct(payload = {}) {
  const productId = String(payload.productId || payload.catalogItemId || "").trim();
  if (!productId) throw new Error("The selected product could not be identified.");

  const quantity = Math.max(1, Number(payload.quantity || 1));
  const choices = payload.choices && typeof payload.choices === "object" ? payload.choices : {};
  const variant = await resolveVariant(productId, choices);
  const result = await addProductToCurrentCartV2({
    lineItems: [{
      catalogReference: {
        appId: WIX_STORES_APP_ID,
        catalogItemId: productId,
        options: { variantId: variant.variantId }
      },
      quantity
    }]
  });

  await refreshFrontendCart();
  const cart = normalizeCartV2(result?.cart || {});
  send("STOREFRONT_CART", { cart });
  send("STOREFRONT_CART_UPDATED", { action: "added", productId, quantity, cart });
}

async function addGiftCard(payload = {}) {
  const result = await addStoreGiftCardToCurrentCart(payload);
  if (!result || result.ok === false) {
    throw new Error(result?.message || "The gift card could not be added to your bag.");
  }
  await refreshFrontendCart();
  const cart = normalizeCartV2(result?.cart || {});
  send("STOREFRONT_CART", { cart });
  send("STOREFRONT_CART_UPDATED", {
    action: "gift-card-added",
    productId: payload.virtualProductId || "",
    quantity: 1,
    giftCard: result.giftCard || null,
    cart
  });
}

async function handleMessage(message) {
  const payload = message.payload || {};
  switch (message.type) {
    case "STOREFRONT_READY":
      await loadCatalog();
      return;
    case "STOREFRONT_REFRESH":
      cachedCatalog = null;
      await loadCatalog(true);
      return;
    case "STOREFRONT_CART_REQUEST":
      await sendCart();
      return;
    case "STOREFRONT_ADD_TO_CART":
      send("STOREFRONT_PROGRESS", { message: "Adding to bag…" });
      if (adding) return;
      adding = true;
      try { await addProduct(payload); } finally { adding = false; }
      return;
    case "STOREFRONT_ADD_GIFT_CARD":
      send("STOREFRONT_PROGRESS", { message: "Adding gift card to bag…" });
      if (adding) return;
      adding = true;
      try { await addGiftCard(payload); } finally { adding = false; }
      return;
    case "STOREFRONT_CHECKOUT":
      wixLocationFrontend.to(CHECKOUT_PATH);
      return;
    case "STOREFRONT_ORDERS":
      wixLocationFrontend.to(ORDERS_PATH);
      return;
    case "STOREFRONT_NAVIGATE":
      if (isSafeInternalRoute(payload.path)) wixLocationFrontend.to(payload.path);
      return;
    default:
      return;
  }
}

$w.onReady(function () {
  try {
    const query = wixLocationFrontend.query || {};
    const product = String(query.product || "").trim();
    initialProduct = /^[a-zA-Z0-9_.:-]{1,180}$/.test(product) ? product : "";
    initialSale = !initialProduct && query.sale === "1";
    const requestedCategory = String(query.category || "");
    initialCategory = requestedCategory.trim().toLowerCase() === "gift cards" ? "Gift Cards" : "";
  } catch (_) {
    initialCategory = ""; initialProduct = ""; initialSale = false;
  }

  embed = $w(EMBED_ID);
  embed.onMessage(async event => {
    const message = parseMessage(event.data);
    if (!message || ![STOREFRONT_SOURCE, "SKANDI_SUPPORT_PUBLIC"].includes(message.source)) return;
    try {
      if (message.source === "SKANDI_SUPPORT_PUBLIC") {
        if (message.type !== "PUBLIC_SUPPORT_CREATE_CASE") return;
        const result = await createPublicSupportCase({ input: { ...(message.payload || {}), sourcePage: "/the-store", source: "store-customer-service" } });
        if (!result || result.ok === false) throw new Error(result?.message || "Support request failed.");
        send("PUBLIC_SUPPORT_CASE_CREATED", { ...result, caseNumber: result.caseRef || result.caseId });
        return;
      }
      await handleMessage(message);
    } catch (error) {
      console.error(`[Store Page] ${message.type} failed.`, error);
      send(
        message.source === "SKANDI_SUPPORT_PUBLIC" ? "PUBLIC_SUPPORT_ERROR" : "STOREFRONT_ERROR",
        { stage: message.type, message: ["STOREFRONT_READY", "STOREFRONT_REFRESH"].includes(message.type)
          ? "We couldn’t load the store. Please try again."
          : error?.message || "The store action could not be completed." }
      );
    }
  });

  send("STOREFRONT_PARENT_READY", {
    bridge: "PRODUCTION_CART_V2",
    catalogVersion: "V3",
    customCheckout: true,
    giftCards: "WIX_GIFT_CARDS",
    checkoutPath: CHECKOUT_PATH
  });

  void loadCatalog().catch(error => {
    console.error("[Store Page] Initial load failed.", error);
    send("STOREFRONT_ERROR", { stage: "catalog", message: "The store catalog could not be loaded. Please try again." });
  });
});
