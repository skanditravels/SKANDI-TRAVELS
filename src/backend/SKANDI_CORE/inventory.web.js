// /src/backend/SKANDI_CORE/inventory.web.js
// SKANDI Inventory Control — canonical single-dispatch Wix web-method facade.
// v12 facade repair. handleInventoryAction remains the canonical single dispatcher.
//
// This file owns ONLY the frontend-callable action contract.
// Inventory, Asset Library, Supabase and Duffel business logic remain in SKANDI_CORE cores.

import { Permissions, webMethod } from "@wix/web-methods";

import {
  getInventoryBootstrapCore,
  listInventoryFidsAirlinesCore,
  searchInventoryFidsAirlinesCore,
  importInventoryFidsAirlinesCore,
  saveInventoryFidsAirlineCore,
  refreshInventoryFidsAirlineCore,
  translateInventoryContentCore,
  getInventoryRecordCore,
  saveInventoryBundleCore,
  validateInventoryBundleCore,
  archiveInventoryRecordCore,
  previewBulkInventoryTranslationCore,
  applyBulkInventoryTranslationCore,
  previewBulkCatalogClassificationCore,
  applyBulkCatalogClassificationCore,
  inventoryImageImpactCore,
  getInventoryMediaUsageCore,
  getInventoryHotelPreviewCore,
  getInventoryTravelInfoPreviewCore,
  inventoryNuiteePropertyCore,
  inventoryNuiteePhotoCore,
  inventoryNuiteeUsageCore,
  getInventoryHotelSupplierRatesCore,
  getInventoryHotelSupplierQuoteCore,
  getInventoryStoredDraftCore,
  setInventoryStoredDraftCore,
  getInventorySalesReviewCore,
  setInventorySalesStateCore,
  getInventoryTransferCoverageCore,
  getInventoryImpactCore,
  getDatedInventoryCore,
  saveDatedInventoryCore,
  deleteDatedInventoryCore,
  getAirInventoryCore,
  saveAirInventoryRowCore,
  getAircraftRecordCore,
  saveAircraftCore,
  archiveAircraftCore,
  saveAircraftChildCore,
  archiveAircraftChildCore,
  smartSyncAircraftCore,
  getCabinNormalizationPreviewCore,
  getInventoryAuditCore,
  getInventoryQualityCore,
  inspectInventoryTiqetsAvailabilityCore,
  listInventoryTiqetsReferenceCore,
  importInventoryTiqetsBatchCore,
  inspectInventoryTiqetsAffiliateCore,
  searchInventoryProviderCore,
  getInventoryProviderResourceCore,
  importInventoryProviderResourceCore,
  previewInventoryProviderRefreshCore,
  refreshInventoryProviderResourceCore,
  listInventoryNegotiatedRatesCore,
  getInventoryNegotiatedRateCore,
  createInventoryNegotiatedRateCore,
  updateInventoryNegotiatedRateCore,
  deleteInventoryNegotiatedRateCore
} from "backend/SKANDI_CORE/inventory";

import {
  assetStudioCore,
  listAssetsCore,
  getAssetDetailsCore,
  checkAssetDuplicateCore,
  prepareAssetUploadCore,
  finalizeAssetUploadCore,
  organizeAssetCore,
  organizeAssetsCore,
  getAssetAccessUrlCore,
  registerAssetUsageCore,
  archiveAssetCore
} from "backend/SKANDI_CORE/assets";

const VERSION = "V12-INVENTORY-FACADE-2026.12.10-AUTHORITY";

const object = value =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

const action = (responseType, handler, { refreshBootstrap = false } = {}) =>
  Object.freeze({ responseType, handler, refreshBootstrap });

const ACTIONS = Object.freeze({
  INVENTORY_TIQETS_REFERENCE: action("INVENTORY_TIQETS_REFERENCE_RESULT", listInventoryTiqetsReferenceCore),
  INVENTORY_TIQETS_BATCH: action("INVENTORY_TIQETS_BATCH_RESULT", importInventoryTiqetsBatchCore),
  INVENTORY_TIQETS_AFFILIATE: action("INVENTORY_TIQETS_AFFILIATE_RESULT", inspectInventoryTiqetsAffiliateCore),
  INVENTORY_FIDS_LIST: action("INVENTORY_FIDS_LIST_RESULT", listInventoryFidsAirlinesCore),
  INVENTORY_FIDS_SEARCH: action("INVENTORY_FIDS_SEARCH_RESULT", searchInventoryFidsAirlinesCore),
  INVENTORY_FIDS_IMPORT: action("INVENTORY_FIDS_IMPORT_RESULT", importInventoryFidsAirlinesCore),
  INVENTORY_FIDS_SAVE: action("INVENTORY_FIDS_SAVE_RESULT", saveInventoryFidsAirlineCore),
  INVENTORY_FIDS_REFRESH: action("INVENTORY_FIDS_REFRESH_RESULT", refreshInventoryFidsAirlineCore),
  INVENTORY_V9_REFRESH:
    action("INVENTORY_V9_BOOTSTRAP", getInventoryBootstrapCore),

  INVENTORY_V9_TRANSLATE_HOTEL_CONTENT:
    action("INVENTORY_V9_HOTEL_TRANSLATION", translateInventoryContentCore),
  INVENTORY_V9_TRANSLATE_CONTENT:
    action("INVENTORY_V9_TRANSLATION", translateInventoryContentCore),

  INVENTORY_V9_TRANSLATE_BATCH_PREVIEW:
    action("INVENTORY_V9_TRANSLATE_BATCH_PROPOSAL", previewBulkInventoryTranslationCore),
  INVENTORY_V9_TRANSLATE_BATCH_APPLY:
    action("INVENTORY_V9_TRANSLATE_BATCH_SAVED", applyBulkInventoryTranslationCore),
  INVENTORY_V9_CATALOG_BATCH_PREVIEW:
    action("INVENTORY_V9_CATALOG_BATCH_PROPOSAL", previewBulkCatalogClassificationCore),
  INVENTORY_V9_CATALOG_BATCH_APPLY:
    action("INVENTORY_V9_CATALOG_BATCH_SAVED", applyBulkCatalogClassificationCore),
  INVENTORY_V9_GET_RECORD:
    action("INVENTORY_V9_RECORD", getInventoryRecordCore),
  INVENTORY_V9_VALIDATE_BUNDLE:
    action("INVENTORY_V9_VALIDATION", validateInventoryBundleCore),
  INVENTORY_V9_SAVE_BUNDLE:
    action("INVENTORY_V9_SAVED", saveInventoryBundleCore, { refreshBootstrap: true }),
  INVENTORY_V9_IMAGE_IMPACT: action("INVENTORY_V9_IMAGE_IMPACT_RESULT", inventoryImageImpactCore),
  INVENTORY_V9_MEDIA_USAGE:
    action("INVENTORY_V9_MEDIA_USAGE_REPORT", getInventoryMediaUsageCore),
  INVENTORY_V9_HOTEL_PREVIEW:
    action("INVENTORY_V9_HOTEL_PREVIEW_DATA", getInventoryHotelPreviewCore),
  INVENTORY_V9_TRAVEL_INFO_PREVIEW:
    action("INVENTORY_V9_TRAVEL_INFO_PREVIEW_DATA", getInventoryTravelInfoPreviewCore),
  INVENTORY_V9_NUITEE_PROPERTY:
    action("INVENTORY_V9_NUITEE_PROPERTY_RESULT", inventoryNuiteePropertyCore),
  INVENTORY_V9_NUITEE_PHOTO:
    action("INVENTORY_V9_NUITEE_PHOTO_RESULT", inventoryNuiteePhotoCore),
  INVENTORY_V9_NUITEE_USAGE:
    action("INVENTORY_V9_NUITEE_USAGE_RESULT", inventoryNuiteeUsageCore),
  INVENTORY_V9_HOTEL_SUPPLIER_RATES:
    action("INVENTORY_V9_HOTEL_SUPPLIER_RATES_RESULT", getInventoryHotelSupplierRatesCore),
  INVENTORY_V9_HOTEL_SUPPLIER_QUOTE:
    action("INVENTORY_V9_HOTEL_SUPPLIER_QUOTE_RESULT", getInventoryHotelSupplierQuoteCore),
  INVENTORY_V9_GET_STORED_DRAFT:
    action("INVENTORY_V9_STORED_DRAFT", getInventoryStoredDraftCore),
  INVENTORY_V9_SET_STORED_DRAFT:
    action("INVENTORY_V9_STORED_DRAFT_CHANGED", setInventoryStoredDraftCore),
  INVENTORY_V9_REVIEW_SALES:
    action("INVENTORY_V9_SALES_REVIEW", getInventorySalesReviewCore),
  INVENTORY_V9_CHANGE_SALES:
    action("INVENTORY_V9_SALES_CHANGED", setInventorySalesStateCore, { refreshBootstrap: true }),
  INVENTORY_V9_ARCHIVE_RECORD:
    action("INVENTORY_V9_ARCHIVED", archiveInventoryRecordCore, { refreshBootstrap: true }),

  INVENTORY_V9_IMPACT:
    action("INVENTORY_V9_IMPACT_RESULT", getInventoryImpactCore),

  INVENTORY_V9_TRANSFER_COVERAGE:
    action("INVENTORY_V9_TRANSFER_COVERAGE_RESULT", getInventoryTransferCoverageCore),
  INVENTORY_V9_GET_DATED:
    action("INVENTORY_V9_DATED", getDatedInventoryCore),
  INVENTORY_V9_SAVE_DATED:
    action("INVENTORY_V9_DATED_SAVED", saveDatedInventoryCore, { refreshBootstrap: true }),
  INVENTORY_V9_DELETE_DATED:
    action("INVENTORY_V9_DATED_DELETED", deleteDatedInventoryCore, { refreshBootstrap: true }),

  INVENTORY_V9_GET_AIR:
    action("INVENTORY_V9_AIR", getAirInventoryCore),
  INVENTORY_V9_SAVE_AIR_ROW:
    action("INVENTORY_V9_AIR_SAVED", saveAirInventoryRowCore, { refreshBootstrap: true }),

  INVENTORY_V9_GET_AUDIT:
    action("INVENTORY_V9_AUDIT", getInventoryAuditCore),
  INVENTORY_V9_QUALITY:
    action("INVENTORY_V9_QUALITY_RESULT", getInventoryQualityCore),

  INVENTORY_V9_GET_AIRCRAFT:
    action("INVENTORY_V9_AIRCRAFT_RECORD", getAircraftRecordCore),
  INVENTORY_V9_SAVE_AIRCRAFT:
    action("INVENTORY_V9_AIRCRAFT_SAVED", saveAircraftCore, { refreshBootstrap: true }),
  INVENTORY_V9_ARCHIVE_AIRCRAFT:
    action("INVENTORY_V9_AIRCRAFT_ARCHIVED", archiveAircraftCore, { refreshBootstrap: true }),
  INVENTORY_V9_SAVE_AIRCRAFT_CHILD:
    action("INVENTORY_V9_AIRCRAFT_CHILD_SAVED", saveAircraftChildCore, { refreshBootstrap: true }),
  INVENTORY_V9_ARCHIVE_AIRCRAFT_CHILD:
    action("INVENTORY_V9_AIRCRAFT_CHILD_ARCHIVED", archiveAircraftChildCore, { refreshBootstrap: true }),
  INVENTORY_V9_SMART_SYNC_AIRCRAFT:
    action("INVENTORY_V9_SMART_SYNC_RESULT", smartSyncAircraftCore, { refreshBootstrap: true }),
  INVENTORY_V9_CABIN_NORMALIZATION_PREVIEW:
    action("INVENTORY_V9_CABIN_NORMALIZATION_RESULT", getCabinNormalizationPreviewCore),

  INVENTORY_TIQETS_AVAILABILITY:
    action("INVENTORY_TIQETS_AVAILABILITY_RESULT", inspectInventoryTiqetsAvailabilityCore),
  INVENTORY_PROVIDER_SEARCH:
    action("INVENTORY_PROVIDER_SEARCH_RESULT", searchInventoryProviderCore),
  INVENTORY_PROVIDER_GET_RESOURCE:
    action("INVENTORY_PROVIDER_RESOURCE", getInventoryProviderResourceCore),
  INVENTORY_PROVIDER_IMPORT:
    action("INVENTORY_PROVIDER_IMPORTED", importInventoryProviderResourceCore, { refreshBootstrap: true }),
  INVENTORY_PROVIDER_REFRESH:
    action("INVENTORY_PROVIDER_REFRESHED", refreshInventoryProviderResourceCore, { refreshBootstrap: true }),

  INVENTORY_PROVIDER_PREVIEW_REFRESH:
    action("INVENTORY_PROVIDER_REFRESH_PREVIEW", previewInventoryProviderRefreshCore),

  INVENTORY_NEGOTIATED_RATES_LIST:
    action("INVENTORY_NEGOTIATED_RATES_RESULT", listInventoryNegotiatedRatesCore),
  INVENTORY_NEGOTIATED_RATE_GET:
    action("INVENTORY_NEGOTIATED_RATE_RESULT", getInventoryNegotiatedRateCore),
  INVENTORY_NEGOTIATED_RATE_CREATE:
    action("INVENTORY_NEGOTIATED_RATE_SAVED", createInventoryNegotiatedRateCore),
  INVENTORY_NEGOTIATED_RATE_UPDATE:
    action("INVENTORY_NEGOTIATED_RATE_SAVED", updateInventoryNegotiatedRateCore),
  INVENTORY_NEGOTIATED_RATE_DELETE:
    action("INVENTORY_NEGOTIATED_RATE_DELETED", deleteInventoryNegotiatedRateCore),

  INVENTORY_ASSET_STUDIO: action("INVENTORY_ASSET_STUDIO_RESULT", input=>assetStudioCore({operation:"usage",ids:input.ids})),
  INVENTORY_ASSET_LIST:
    action("INVENTORY_ASSET_LIST_RESULT", listAssetsCore),
  INVENTORY_ASSET_DETAILS:
    action("INVENTORY_ASSET_DETAILS_RESULT", getAssetDetailsCore),
  INVENTORY_ASSET_CHECK_DUPLICATE:
    action("INVENTORY_ASSET_DUPLICATE_RESULT", checkAssetDuplicateCore),
  INVENTORY_ASSET_PREPARE_UPLOAD:
    action("INVENTORY_ASSET_UPLOAD_PREPARED", prepareAssetUploadCore),
  INVENTORY_ASSET_FINALIZE_UPLOAD:
    action("INVENTORY_ASSET_UPLOAD_FINALIZED", finalizeAssetUploadCore),
  INVENTORY_ASSET_ORGANIZE:
    action("INVENTORY_ASSET_ORGANIZED", organizeAssetCore),
  INVENTORY_ASSET_ORGANIZE_BATCH:
    action("INVENTORY_ASSET_ORGANIZED_BATCH", organizeAssetsCore),
  INVENTORY_ASSET_ACCESS_URL:
    action("INVENTORY_ASSET_ACCESS_URL_RESULT", getAssetAccessUrlCore),
  INVENTORY_ASSET_REGISTER_USAGE:
    action("INVENTORY_ASSET_USAGE_REGISTERED", registerAssetUsageCore),
  INVENTORY_ASSET_ARCHIVE:
    action("INVENTORY_ASSET_ARCHIVED", archiveAssetCore)
});

function safeError(error) {
  const code = String(
    error?.code ||
    error?.message ||
    "INVENTORY_ERROR"
  ).trim().slice(0, 120);

  const publicMessage = String(
    error?.publicMessage ||
    ""
  ).trim().slice(0, 700);

  return {
    code,
    message: publicMessage || "Inventory request failed."
  };
}

async function dispatch(input = {}) {
  const request = object(input);
  const type = String(request.type || "").trim().toUpperCase().slice(0, 120);
  const payload = object(request.payload);

  try {
    const selected = ACTIONS[type];
    if (!selected) {
      const error = new Error("INVENTORY_ACTION_NOT_SUPPORTED");
      error.code = "INVENTORY_ACTION_NOT_SUPPORTED";
      error.publicMessage =
        `Inventory Control action is not supported: ${type || "UNKNOWN"}.`;
      throw error;
    }

    const result = await selected.handler(payload);

    return {
      ok: true,
      version: VERSION,
      actionType: type,
      responseType: selected.responseType,
      refreshBootstrap: selected.refreshBootstrap === true,
      payload: object(result)
    };
  } catch (error) {
    return {
      ok: false,
      version: VERSION,
      actionType: type,
      responseType: "INVENTORY_ERROR",
      refreshBootstrap: false,
      payload: safeError(error)
    };
  }
}

// Keep the permission and callback explicit at the exported web-method boundary.
// Business logic and action routing remain in dispatch and the canonical cores.
export const handleInventoryAction = webMethod(
  Permissions.SiteMember,
  async (input = {}) => dispatch(input)
);
