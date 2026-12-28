import { SITE_MAP, isSafeInternalRoute, normalizeSitePath } from './siteMap.js';

export function getSuccessFactorsReturnPath(value) {
  if (typeof value !== 'string' || !isSafeInternalRoute(value)) return '';
  const { pathname, search, hash } = new URL(value, 'https://riaintra.invalid');
  const decoded = decodeURIComponent(pathname);
  if (/[%?#]/.test(decoded) || decoded.split('/').length !== pathname.split('/').length) return '';
  const route = normalizeSitePath(pathname);
  if (route !== SITE_MAP.staffStart && route !== SITE_MAP.staffHome && !route.startsWith(SITE_MAP.staffHome + '/')) return '';
  return pathname + search + hash;
}

export function getSuccessFactorsLocation(locationUrl) {
  try {
    const { pathname, search, hash } = new URL(locationUrl);
    return getSuccessFactorsReturnPath(pathname + search + hash);
  } catch (_) {
    return '';
  }
}

export function getRiaintraLoginPath(destination) {
  const target = getSuccessFactorsReturnPath(destination);
  return target ? SITE_MAP.staffLogin + '?returnTo=' + encodeURIComponent(target) : SITE_MAP.staffLogin;
}

// An inactivity marker only; Wix authentication and staff authorization remain authoritative.
export const STAFF_IDLE_LIMIT_MS = 30 * 60 * 1000;
export const STAFF_SESSION_KEY = 'skandi_riaintra_activity_v1';

export function createStaffActivitySession(storage, now = () => Date.now()) {
  function lastActivity() {
    try {
      const raw = storage.getItem(STAFF_SESSION_KEY);
      const value = Number(raw);
      return raw && Number.isFinite(value) && value > 0 ? value : null;
    } catch (_) { return null; }
  }
  function active() {
    const last = lastActivity();
    const current = now();
    return last !== null && Number.isFinite(current) && current >= last && current - last < STAFF_IDLE_LIMIT_MS;
  }
  function start() {
    const current = now();
    if (!Number.isFinite(current) || current <= 0) throw new Error('Staff session clock unavailable');
    storage.setItem(STAFF_SESSION_KEY, String(current));
    if (!active()) throw new Error('Staff session storage unavailable');
  }
  function touch() {
    if (!active()) return false;
    try {
      storage.setItem(STAFF_SESSION_KEY, String(now()));
      return active();
    } catch (_) { return false; }
  }
  function clear() { try { storage.removeItem(STAFF_SESSION_KEY); } catch (_) {} }
  return Object.freeze({ active, start, touch, clear });
}
