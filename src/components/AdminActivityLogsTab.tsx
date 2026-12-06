import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import {
  exportAdminLogsToCsv,
  filterAdminLogs,
  formatAdminLogTimestamp,
  type AdminActivityLog,
  type AdminLogCategory,
  type AdminLogSeverity,
} from '../utils/adminLogs';

interface AdminActivityLogsTabProps {
  activityLogs: AdminActivityLog[];
  pendingDeleteKey: string | null;
  onSetPendingDeleteKey: (key: string | null) => void;
  onConfirmClearLogs: () => void | Promise<void>;
  onRecordExport: (exportedCount: number) => void;
}

const SEVERITY_STYLES: Record<AdminLogSeverity, string> = {
  success: 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/45',
  info: 'bg-[#0369A1]/20 text-[#38BDF8] border-[#38BDF8]/40',
  warning: 'bg-amber-950/50 text-amber-300 border-amber-500/40',
  danger: 'bg-red-950/60 text-red-300 border-red-500/45',
};

const CATEGORY_FILTERS: ReadonlyArray<readonly [AdminLogCategory | 'all', string]> = [
  ['all', 'All Categories'],
  ['booking', 'Bookings'],
  ['order', 'Orders'],
  ['auth', 'Auth'],
  ['product', 'Products'],
  ['offer', 'Offers'],
  ['coupon', 'Coupons'],
  ['service', 'Services'],
  ['system', 'System'],
];

export const AdminActivityLogsTab: React.FC<AdminActivityLogsTabProps> = ({
  activityLogs,
  pendingDeleteKey,
  onSetPendingDeleteKey,
  onConfirmClearLogs,
  onRecordExport,
}) => {
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [logCategoryFilter, setLogCategoryFilter] = useState<AdminLogCategory | 'all'>('all');
  const [logSeverityFilter, setLogSeverityFilter] = useState<AdminLogSeverity | 'all'>('all');

  const filteredActivityLogs = useMemo(
    () =>
      filterAdminLogs(activityLogs, {
        category: logCategoryFilter,
        severity: logSeverityFilter,
        query: logSearchQuery,
      }),
    [activityLogs, logCategoryFilter, logSeverityFilter, logSearchQuery]
  );

  const handleExportLogsCsv = () => {
    const csv = exportAdminLogsToCsv(filteredActivityLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `save-the-paws-admin-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onRecordExport(filteredActivityLogs.length);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Admin Panel Activity Logs
          </h2>
          <p className="text-xs text-[#A9A295]">
            Live Firestore audit trail of sign-ins, admin handovers, bookings, pickup orders,
            product updates, discount offers, cart coupons, and clinic service edits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportLogsCsv}
            disabled={filteredActivityLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          {pendingDeleteKey === 'logs:clear' ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-950/50 px-3 py-1.5">
              <span className="text-[11px] font-medium text-red-200">Clear all logs?</span>
              <button
                type="button"
                onClick={() => void onConfirmClearLogs()}
                className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => onSetPendingDeleteKey(null)}
                className="rounded-full border border-[#D4AF37]/30 bg-[#1A1A22] px-2.5 py-1 text-[11px] text-[#CFC9BD] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSetPendingDeleteKey('logs:clear')}
              disabled={activityLogs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-950/40 border border-red-500/35 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-900/60 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Logs</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Total Events</p>
          <p className="mt-1 font-serif-display text-2xl font-semibold text-[#FAF5E8] tabular-nums">
            {activityLogs.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Auth &amp; Security</p>
          <p className="mt-1 font-serif-display text-2xl font-semibold text-[#F4D57B] tabular-nums">
            {activityLogs.filter((l) => l.category === 'auth').length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">
            Products &amp; Services
          </p>
          <p className="mt-1 font-serif-display text-2xl font-semibold text-[#4ADE80] tabular-nums">
            {activityLogs.filter((l) => l.category === 'product' || l.category === 'service').length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">
            Offers &amp; Coupons
          </p>
          <p className="mt-1 font-serif-display text-2xl font-semibold text-[#38BDF8] tabular-nums">
            {activityLogs.filter((l) => l.category === 'offer' || l.category === 'coupon').length}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]" />
            <input
              type="search"
              value={logSearchQuery}
              onChange={(e) => setLogSearchQuery(e.target.value)}
              placeholder="Search logs by action, item name, change details, or admin..."
              aria-label="Search activity logs"
              className="w-full rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] py-2 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter logs by severity"
            value={logSeverityFilter}
            onChange={(e) => setLogSeverityFilter(e.target.value as AdminLogSeverity | 'all')}
            className="rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
          >
            <option value="all">All Severities</option>
            <option value="success">Success</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="danger">Critical / Deletions</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_FILTERS.map(([catKey, label]) => (
            <button
              key={catKey}
              type="button"
              onClick={() => setLogCategoryFilter(catKey)}
              className={`rounded-full px-3.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                logCategoryFilter === catKey
                  ? 'bg-[#E5B84B] text-[#09090B]'
                  : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Logs Table */}
      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
        {filteredActivityLogs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="font-serif-display text-lg text-[#FAF5E8]">
              No matching activity logs found
            </p>
            <p className="text-xs text-[#A9A295]">
              {activityLogs.length === 0
                ? 'Every sign-in, edit, creation, toggle, and deletion in the Admin Panel will appear here automatically.'
                : 'Try clearing your search or selecting a different category filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#FAF5E8]">
              <thead className="bg-[#1A1A22] text-[#F4D57B] uppercase tracking-wider border-b border-[#D4AF37]/25">
                <tr>
                  <th className="p-3.5 whitespace-nowrap">Timestamp</th>
                  <th className="p-3.5 whitespace-nowrap">Category</th>
                  <th className="p-3.5 whitespace-nowrap">Action</th>
                  <th className="p-3.5">Target</th>
                  <th className="p-3.5">Details</th>
                  <th className="p-3.5 whitespace-nowrap">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4AF37]/15">
                {filteredActivityLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#191922]/60 transition-colors">
                    <td className="p-3.5 whitespace-nowrap text-[11px] text-[#A9A295] tabular-nums">
                      {formatAdminLogTimestamp(log.timestamp)}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="rounded-full border border-[#D4AF37]/25 bg-[#1A1A22] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#F4D57B]">
                        {log.category}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${SEVERITY_STYLES[log.severity]}`}
                      >
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-[#FAF5E8] max-w-[200px] truncate">
                      {log.target}
                    </td>
                    <td className="p-3.5 text-[#CFC9BD] leading-relaxed min-w-[240px]">
                      {log.details}
                    </td>
                    <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-[#E5B84B]">
                      {log.actor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
