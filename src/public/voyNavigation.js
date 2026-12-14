// VOY actions use the canonical public route registry. This is a validator,
// not a second list of routes or an authorization grant for staff applications.
import { getPageFamily, isSafeInternalRoute, resolveBuildRoute } from './siteMap.js';

export function resolveVoyNavigation(value) {
  if (typeof value !== 'string' || /[\\\x00-\x1f\x7f]/.test(value)) return '';
  const target = value.trim();
  if (!target || target.length > 4000 || !isSafeInternalRoute(target)) return '';
  const delimiter = target.search(/[?#]/);
  const pathname = delimiter < 0 ? target : target.slice(0, delimiter);
  const suffix = delimiter < 0 ? '' : target.slice(delimiter);
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (_) { return ''; }
  // URL parsers normalize dot segments and encoded separators differently.
  // Reject these spellings instead of letting them change the approved route.
  if (decoded !== pathname || pathname.split('/').some(part => part === '.' || part === '..')) return '';
  const route = resolveBuildRoute(pathname);
  if (!route || getPageFamily(route.route) !== 'public') return '';
  return route.route + suffix;
}
