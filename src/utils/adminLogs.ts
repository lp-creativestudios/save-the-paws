import type { ClinicService } from '../data/clinicData';
import type { StoreProduct } from '../data/storeData';
import type { DiscountOffer } from './offers';

export type AdminLogCategory =
  | 'auth'
  | 'product'
  | 'offer'
  | 'coupon'
  | 'service'
  | 'booking'
  | 'order'
  | 'system';

export type AdminLogSeverity = 'info' | 'success' | 'warning' | 'danger';

export interface AdminActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  category: AdminLogCategory;
  action: string;
  severity: AdminLogSeverity;
  target: string;
  details: string;
}

export interface AdminLogFilter {
  category?: AdminLogCategory | 'all';
  severity?: AdminLogSeverity | 'all';
  query?: string;
}

export const MAX_ADMIN_LOGS = 500;

const VALID_CATEGORIES = new Set<AdminLogCategory>([
  'auth',
  'product',
  'offer',
  'coupon',
  'service',
  'booking',
  'order',
  'system',
]);

const VALID_SEVERITIES = new Set<AdminLogSeverity>(['info', 'success', 'warning', 'danger']);

function cleanText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen) || fallback;
}

export function createAdminLogEntry(input: {
  id?: string;
  timestamp?: string;
  actor: string;
  category: AdminLogCategory;
  action: string;
  severity?: AdminLogSeverity;
  target: string;
  details: string;
}): AdminActivityLog {
  const now = new Date();
  const parsedTime = input.timestamp ? Date.parse(input.timestamp) : NaN;
  const timestamp = Number.isFinite(parsedTime)
    ? new Date(parsedTime).toISOString()
    : now.toISOString();

  const randomSuffix = Math.random().toString(36).slice(2, 8);

  return {
    id: cleanText(input.id, 64) || `log-${Date.now()}-${randomSuffix}`,
    timestamp,
    actor: cleanText(input.actor, 40, 'admin'),
    category: VALID_CATEGORIES.has(input.category) ? input.category : 'system',
    action: cleanText(input.action, 40, 'ACTIVITY').toUpperCase(),
    severity: input.severity && VALID_SEVERITIES.has(input.severity) ? input.severity : 'info',
    target: cleanText(input.target, 140, 'Admin Portal'),
    details: cleanText(input.details, 400, ''),
  };
}

export function appendAdminLog(
  existing: AdminActivityLog[],
  entry: AdminActivityLog,
  maxEntries: number = MAX_ADMIN_LOGS
): AdminActivityLog[] {
  const deduped = existing.filter((item) => item.id !== entry.id);
  return [entry, ...deduped].slice(0, Math.max(1, maxEntries));
}

export function mergeAdminLogs(
  primary: AdminActivityLog[],
  secondary: AdminActivityLog[],
  maxEntries: number = MAX_ADMIN_LOGS
): AdminActivityLog[] {
  const byId = new Map<string, AdminActivityLog>();
  for (const log of [...primary, ...secondary]) {
    if (!byId.has(log.id)) {
      byId.set(log.id, log);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, Math.max(1, maxEntries));
}

export function sanitizeStoredAdminLogs(raw: unknown): AdminActivityLog[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: AdminActivityLog[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<AdminActivityLog>;
    const id = cleanText(rec.id, 64);
    const ts = typeof rec.timestamp === 'string' ? Date.parse(rec.timestamp) : NaN;
    if (!id || !Number.isFinite(ts) || seen.has(id)) continue;

    seen.add(id);
    cleaned.push({
      id,
      timestamp: new Date(ts).toISOString(),
      actor: cleanText(rec.actor, 40, 'admin'),
      category:
        rec.category && VALID_CATEGORIES.has(rec.category) ? rec.category : 'system',
      action: cleanText(rec.action, 40, 'ACTIVITY').toUpperCase(),
      severity:
        rec.severity && VALID_SEVERITIES.has(rec.severity) ? rec.severity : 'info',
      target: cleanText(rec.target, 140, 'Admin Portal'),
      details: cleanText(rec.details, 400, ''),
    });

    if (cleaned.length >= MAX_ADMIN_LOGS) break;
  }

  return cleaned.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
}

export function filterAdminLogs(
  logs: AdminActivityLog[],
  filter: AdminLogFilter
): AdminActivityLog[] {
  const category = filter.category ?? 'all';
  const severity = filter.severity ?? 'all';
  const query = (filter.query ?? '').trim().toLowerCase();

  return logs.filter((log) => {
    if (category !== 'all' && log.category !== category) return false;
    if (severity !== 'all' && log.severity !== severity) return false;
    if (query) {
      const haystack = `${log.actor} ${log.category} ${log.action} ${log.target} ${log.details}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function formatAdminLogTimestamp(isoString: string): string {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return isoString;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export function buildProductChangeSummary(
  before: StoreProduct,
  after: StoreProduct
): string {
  const changes: string[] = [];
  if (before.name !== after.name) changes.push(`name "${before.name}" → "${after.name}"`);
  if (before.brand !== after.brand) changes.push(`brand ${before.brand} → ${after.brand}`);
  if (before.price !== after.price) changes.push(`price ₹${before.price} → ₹${after.price}`);
  if (before.unit !== after.unit) changes.push(`pack ${before.unit} → ${after.unit}`);
  if (before.petCategory !== after.petCategory || before.subCategory !== after.subCategory) {
    changes.push(`category ${after.petCategory} / ${after.subCategory}`);
  }
  if ((before.badge || '') !== (after.badge || '')) {
    changes.push(`badge "${before.badge || 'None'}" → "${after.badge || 'None'}"`);
  }
  if (before.featured !== after.featured) {
    changes.push(after.featured ? 'marked Featured' : 'removed Featured');
  }
  const prevVariants = before.variants?.length || 1;
  const nextVariants = after.variants?.length || 1;
  if (prevVariants !== nextVariants) {
    changes.push(`variants ${prevVariants} → ${nextVariants}`);
  }
  const prevImages = before.images?.length || 1;
  const nextImages = after.images?.length || 1;
  if (prevImages !== nextImages || before.image !== after.image) {
    changes.push(`photos updated (${nextImages} total)`);
  }
  const prev3d = before.use3dMockup !== false;
  const next3d = after.use3dMockup !== false;
  if (prev3d !== next3d) {
    changes.push(next3d ? 'enabled 3D mockup' : 'switched to 2D photo only');
  }
  if (
    (before.seoMetaTitle || '') !== (after.seoMetaTitle || '') ||
    (before.seoMetaDescription || '') !== (after.seoMetaDescription || '')
  ) {
    changes.push('SEO metadata updated');
  }
  if (before.description !== after.description) {
    changes.push('description updated');
  }
  return changes.length > 0 ? `Updated ${changes.join('; ')}.` : 'Saved product details.';
}

export function buildServiceChangeSummary(
  before: ClinicService,
  after: ClinicService
): string {
  const changes: string[] = [];
  if (before.name !== after.name) changes.push(`title "${before.name}" → "${after.name}"`);
  if (before.duration !== after.duration) changes.push(`duration ${before.duration} → ${after.duration}`);
  if (before.suitability !== after.suitability) {
    changes.push(`suitability "${after.suitability}"`);
  }
  if (before.shortDescription !== after.shortDescription || before.fullDescription !== after.fullDescription) {
    changes.push('description updated');
  }
  if (before.included.join('|') !== after.included.join('|')) {
    changes.push(`checklist updated (${after.included.length} items)`);
  }
  if (before.image !== after.image) {
    changes.push('banner photo updated');
  }
  return changes.length > 0 ? `Updated ${changes.join('; ')}.` : 'Saved clinic service details.';
}

export function buildOfferChangeSummary(
  before: DiscountOffer,
  after: DiscountOffer
): string {
  const changes: string[] = [];
  if (before.name !== after.name) changes.push(`name "${before.name}" → "${after.name}"`);
  if (before.discountPercent !== after.discountPercent) {
    changes.push(`discount ${before.discountPercent}% → ${after.discountPercent}%`);
  }
  if (before.productIds.length !== after.productIds.length) {
    changes.push(`products ${before.productIds.length} → ${after.productIds.length}`);
  }
  if (before.validFrom !== after.validFrom || before.validTo !== after.validTo) {
    changes.push(`schedule ${after.validFrom.replace('T', ' ')} to ${after.validTo.replace('T', ' ')}`);
  }
  if (before.isActive !== after.isActive) {
    changes.push(after.isActive ? 'activated' : 'paused');
  }
  if (before.image !== after.image) {
    changes.push('banner image updated');
  }
  return changes.length > 0 ? `Updated ${changes.join('; ')}.` : 'Saved discount offer details.';
}

function escapeCsvCell(value: string): string {
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportAdminLogsToCsv(logs: AdminActivityLog[]): string {
  const header = ['Timestamp', 'Actor', 'Category', 'Action', 'Severity', 'Target', 'Details'];
  const rows = logs.map((log) =>
    [
      log.timestamp,
      log.actor,
      log.category,
      log.action,
      log.severity,
      log.target,
      log.details,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}
