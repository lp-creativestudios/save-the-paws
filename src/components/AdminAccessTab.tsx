import React, { useState } from 'react';
import { CheckCircle2, ShieldCheck, Trash2, UserPlus, Users, XCircle } from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  canRevokeAdmin,
  isValidAdminEmail,
  type AdminMemberRecord,
} from '../utils/firebaseModels';

interface AdminAccessTabProps {
  currentUserEmail: string;
  currentUserUid: string;
  members: AdminMemberRecord[];
  onAddAdmin: (input: { email: string; label: string; role: 'owner' | 'admin' }) => Promise<void>;
  onToggleActive: (member: AdminMemberRecord) => Promise<void>;
  onRemoveMember: (member: AdminMemberRecord) => Promise<void>;
}

export const AdminAccessTab: React.FC<AdminAccessTabProps> = ({
  currentUserEmail,
  members,
  onAddAdmin,
  onToggleActive,
  onRemoveMember,
}) => {
  const [emailInput, setEmailInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [roleInput, setRoleInput] = useState<'owner' | 'admin'>('owner');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const normalizedCurrent = currentUserEmail.trim().toLowerCase();

  // Include implicit bootstrap admin in display list until first saved to /admins
  const displayedMembers: AdminMemberRecord[] = members.some(
    (m) => m.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
  )
    ? members
    : [
        {
          id: 'lopamudra_biswas24_gmail_com',
          email: BOOTSTRAP_ADMIN_EMAIL,
          label: 'Primary Setup Admin',
          role: 'owner',
          active: true,
          addedBy: 'bootstrap',
          updatedBy: 'bootstrap',
        },
        ...members,
      ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!isValidAdminEmail(cleanEmail)) {
      setErrorMsg('Please enter a valid Google email address (for example, owner@gmail.com).');
      return;
    }

    setSubmitting(true);
    try {
      await onAddAdmin({
        email: cleanEmail,
        label: labelInput.trim() || 'Clinic Owner',
        role: roleInput,
      });
      setEmailInput('');
      setLabelInput('');
      setRoleInput('owner');
      setSuccessMsg(
        `Admin access granted to ${cleanEmail}. They can now sign in with Google on /admin.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save admin access. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (member: AdminMemberRecord) => {
    setErrorMsg('');
    setSuccessMsg('');
    if (member.active) {
      const check = canRevokeAdmin(displayedMembers, member.email);
      if (!check.allowed) {
        setErrorMsg(check.reason || 'Cannot revoke the last active admin.');
        return;
      }
    }
    setBusyId(member.id);
    try {
      await onToggleActive(member);
      setSuccessMsg(
        member.active
          ? `Revoked admin access for ${member.email}.`
          : `Re-activated admin access for ${member.email}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update admin status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (member: AdminMemberRecord) => {
    setErrorMsg('');
    setSuccessMsg('');
    if (member.active) {
      const check = canRevokeAdmin(displayedMembers, member.email);
      if (!check.allowed) {
        setErrorMsg(check.reason || 'Cannot remove the last active admin.');
        return;
      }
    }
    setBusyId(member.id);
    try {
      await onRemoveMember(member);
      setSuccessMsg(`Removed admin access for ${member.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove admin.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Admin Access &amp; Client Handover
          </h2>
          <p className="text-xs text-[#A9A295]">
            Authorize Google accounts to manage products, offers, coupons, and clinic services. Add
            your client&apos;s Google email here whenever you are ready to hand over control.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2E7D4A]/40 bg-[#2E7D4A]/15 px-4 py-1.5 text-xs text-[#86EFAC]">
          <ShieldCheck className="h-4 w-4" />
          <span>Firebase Auth &amp; Firestore Protected</span>
        </div>
      </div>

      {/* Add Admin / Handover Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-5 space-y-4 shadow-xl"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F4D57B]">
          <UserPlus className="h-4 w-4" />
          <span>Grant Admin Access to a Google Account</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="admin-access-email"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#CFC9BD] mb-1.5"
            >
              Google Email Address
            </label>
            <input
              id="admin-access-email"
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="client@gmail.com"
              className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-3.5 py-2.5 text-xs text-[#FAF5E8] placeholder:text-[#7D776A] focus:border-[#E5B84B] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-access-label"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#CFC9BD] mb-1.5"
            >
              Name / Role Label
            </label>
            <input
              id="admin-access-label"
              type="text"
              maxLength={80}
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="e.g. Clinic Owner"
              className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-3.5 py-2.5 text-xs text-[#FAF5E8] placeholder:text-[#7D776A] focus:border-[#E5B84B] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-access-role"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#CFC9BD] mb-1.5"
            >
              Access Level
            </label>
            <div className="flex gap-2">
              <select
                id="admin-access-role"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as 'owner' | 'admin')}
                className="flex-1 rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-3 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              >
                <option value="owner">Owner (Full Control)</option>
                <option value="admin">Admin (Catalog &amp; Store)</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {submitting ? 'Adding…' : 'Grant Access'}
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="text-xs font-medium text-red-300 bg-red-950/40 border border-red-500/35 rounded-xl px-3.5 py-2.5"
          >
            {errorMsg}
          </p>
        )}
        {successMsg && (
          <p className="text-xs font-medium text-[#86EFAC] bg-[#2E7D4A]/20 border border-[#2E7D4A]/45 rounded-xl px-3.5 py-2.5">
            {successMsg}
          </p>
        )}
      </form>

      {/* Authorized Admin List */}
      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D4AF37]/20 px-5 py-3.5 bg-[#17171F]">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F4D57B]">
            <Users className="h-4 w-4" />
            <span>Authorized Google Accounts ({displayedMembers.length})</span>
          </div>
          <span className="text-[11px] text-[#A9A295]">
            Signed in as <strong className="text-[#FAF5E8]">{currentUserEmail}</strong>
          </span>
        </div>

        <div className="divide-y divide-[#D4AF37]/15">
          {displayedMembers.map((member) => {
            const isSelf = member.email.trim().toLowerCase() === normalizedCurrent;
            const isBusy = busyId === member.id;
            const isBootstrap = member.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
            return (
              <div
                key={member.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-[#191922]/60"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#FAF5E8]">{member.email}</span>
                    {isSelf && (
                      <span className="rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#F4D57B]">
                        You
                      </span>
                    )}
                    <span className="rounded-full bg-[#1F1F29] border border-[#D4AF37]/25 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#CFC9BD]">
                      {member.role}
                    </span>
                    {member.active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#2E7D4A]/20 border border-[#2E7D4A]/45 px-2.5 py-0.5 text-[10px] font-semibold text-[#86EFAC]">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-950/50 border border-red-500/40 px-2.5 py-0.5 text-[10px] font-semibold text-red-300">
                        <XCircle className="h-3 w-3" />
                        Revoked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A9A295]">
                    {member.label}
                    {isBootstrap ? ' · Initial setup admin' : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggle(member)}
                    className={`rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                      member.active
                        ? 'border border-amber-500/40 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50'
                        : 'border border-[#2E7D4A]/45 bg-[#2E7D4A]/20 text-[#86EFAC] hover:bg-[#2E7D4A]/35'
                    }`}
                  >
                    {member.active ? 'Revoke Access' : 'Re-Activate'}
                  </button>
                  {!isBootstrap && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Remove ${member.email}`}
                      onClick={() => void handleRemove(member)}
                      className="rounded-full border border-red-500/35 bg-red-950/40 p-2 text-red-300 hover:bg-red-900/60 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Simple 3-Step Client Handover Guide */}
      <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E5B84B]">
          Quick Client Handover Steps
        </h3>
        <ol className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#CFC9BD]">
          <li className="rounded-xl border border-[#D4AF37]/15 bg-[#181820] p-3.5">
            <span className="font-semibold text-[#F4D57B]">1. Add Client Email</span>
            <p className="mt-1 text-[11px] text-[#A9A295]">
              Enter your client&apos;s Google email above and click Grant Access.
            </p>
          </li>
          <li className="rounded-xl border border-[#D4AF37]/15 bg-[#181820] p-3.5">
            <span className="font-semibold text-[#F4D57B]">2. Client Verifies Login</span>
            <p className="mt-1 text-[11px] text-[#A9A295]">
              Have your client open <span className="font-mono text-[#FAF5E8]">/admin</span> and
              sign in with their Google account.
            </p>
          </li>
          <li className="rounded-xl border border-[#D4AF37]/15 bg-[#181820] p-3.5">
            <span className="font-semibold text-[#F4D57B]">3. Optional Self-Revoke</span>
            <p className="mt-1 text-[11px] text-[#A9A295]">
              Once they are confirmed active, click Revoke Access on your testing email (or keep it
              for ongoing support).
            </p>
          </li>
        </ol>
      </div>
    </div>
  );
};
