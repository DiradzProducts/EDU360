'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Clock,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Phone,
  Eye,
  X,
  Send,
  Zap,
  Snowflake,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api';
import { AdmissionFollowup } from '@/lib/types';

interface FollowupQueueCardProps {
  title?: string;
  subtitle?: string;
  onUpdated?: () => void | Promise<void>;
  refreshKey?: number;
}

export function FollowupQueueCard({
  title = 'Follow-up Schedule & Pending Tracker',
  subtitle = 'Scheduled calls automatically move to Pending once their scheduled time passes without completion.',
  onUpdated,
  refreshKey = 0,
}: FollowupQueueCardProps) {
  const [followups, setFollowups] = useState<AdmissionFollowup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'Pending' | 'Scheduled' | 'Completed'>('Pending');
  const [completingItem, setCompletingItem] = useState<AdmissionFollowup | null>(null);
  const [outcomeStatus, setOutcomeStatus] = useState<'Active' | 'Passive'>('Active');
  const [callNotes, setCallNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadFollowups = useCallback(async () => {
    try {
      const data = await api.getAdmissionFollowups();
      setFollowups(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load follow-ups:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFollowups();
    const timer = setInterval(loadFollowups, 30000);
    return () => clearInterval(timer);
  }, [loadFollowups, refreshKey]);

  const counts = useMemo(() => {
    const pending = followups.filter((f) => f.status === 'Pending').length;
    const scheduled = followups.filter((f) => f.status === 'Scheduled').length;
    const completed = followups.filter((f) => f.status === 'Completed').length;
    return { pending, scheduled, completed };
  }, [followups]);

  const visibleItems = useMemo(
    () => followups.filter((f) => f.status === activeTab),
    [followups, activeTab]
  );

  const openDoneModal = (item: AdmissionFollowup) => {
    setCompletingItem(item);
    setOutcomeStatus(item.lead_temperature === 'cold' ? 'Passive' : 'Active');
    setCallNotes('');
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingItem || !callNotes.trim()) return;
    setSubmitting(true);
    try {
      await api.completeAdmissionFollowup(completingItem.id, {
        outcome_status: outcomeStatus,
        call_notes: callNotes.trim(),
      });
      setCompletingItem(null);
      setCallNotes('');
      await loadFollowups();
      if (onUpdated) await onUpdated();
    } catch (err) {
      console.error('Failed to complete follow-up:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <Clock className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{title}</span>
              {counts.pending > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 text-[10px] font-bold">
                  {counts.pending} Pending
                </span>
              )}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            { key: 'Pending', label: 'Pending (Time Passed)', count: counts.pending, activeCls: 'bg-rose-600 text-white' },
            { key: 'Scheduled', label: 'Scheduled', count: counts.scheduled, activeCls: 'bg-blue-600 text-white' },
            { key: 'Completed', label: 'Completed', count: counts.completed, activeCls: 'bg-emerald-600 text-white' },
          ] as const).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? `${tab.activeCls} shadow-xs`
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={loadFollowups}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            title="Refresh follow-ups"
            aria-label="Refresh follow-ups"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-400">Loading scheduled &amp; pending follow-ups...</div>
      ) : visibleItems.length === 0 ? (
        <div className="py-6 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          {activeTab === 'Pending'
            ? 'No overdue / pending follow-ups right now.'
            : activeTab === 'Scheduled'
            ? 'No upcoming scheduled follow-ups yet. Schedule one inside any lead dossier.'
            : 'No completed follow-up call logs recorded yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleItems.map((item) => {
            const isPending = item.status === 'Pending';
            const isCompleted = item.status === 'Completed';
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-all ${
                  isPending
                    ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20'
                    : isCompleted
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {item.student_name || `Lead #${item.enquiry_id}`}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.target_grade} &bull; {item.parent_name}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                        isPending
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                          : isCompleted
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                      }`}
                    >
                      {isPending ? <AlertCircle className="h-3 w-3" /> : isCompleted ? <CheckCircle2 className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}
                      <span>
                        {isPending
                          ? item.minutes_overdue >= 1440
                            ? `Pending (${Math.floor(item.minutes_overdue / 1440)}d overdue)`
                            : item.minutes_overdue >= 60
                              ? `Pending (${Math.floor(item.minutes_overdue / 60)}h overdue)`
                              : item.minutes_overdue > 0
                                ? `Pending (${item.minutes_overdue}m overdue)`
                                : 'Pending'
                          : item.status}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {item.scheduled_date} &bull; {item.scheduled_time}
                    </span>
                    {item.phone && (
                      <a href={`tel:${item.phone}`} className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline">
                        <Phone className="h-3 w-3" />
                        {item.phone}
                      </a>
                    )}
                  </div>

                  {item.reminder_note && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900/70 rounded-lg px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-700/70 line-clamp-2">
                      {item.reminder_note}
                    </p>
                  )}

                  {isCompleted && item.call_notes && (
                    <div className="text-[11px] bg-white dark:bg-slate-900/80 rounded-lg px-2.5 py-1.5 border border-emerald-200/80 dark:border-emerald-900/60 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 dark:text-slate-200">What they said:</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                          item.outcome_status === 'Passive'
                            ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        }`}>
                          {item.outcome_status || 'Active'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{item.call_notes}</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => openDoneModal(item)}
                      className="flex-[8] py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Done (Log Analysis)</span>
                    </button>
                  )}
                  <Link
                    href={`/admissions_coordinator/leads/${item.enquiry_id}`}
                    className={`${isCompleted ? 'w-full' : 'flex-[2]'} py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-white dark:border-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 transition-all`}
                    title="Inspect Lead Dossier"
                    aria-label="Inspect Lead Dossier"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {isCompleted && <span>Inspect Dossier</span>}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Call Analysis Modal when clicking Done */}
      {completingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Call Analysis &amp; Outcome Sheet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {completingItem.student_name} ({completingItem.target_grade}) &bull; {completingItem.parent_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompletingItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Lead Status After Call (Active / Passive) *
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setOutcomeStatus('Active')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      outcomeStatus === 'Active'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Zap className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Active</span>
                      <span className="text-[10px] text-slate-500">Interested / Engaged</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutcomeStatus('Passive')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      outcomeStatus === 'Passive'
                        ? 'border-slate-500 bg-slate-100 dark:bg-slate-800 ring-2 ring-slate-500/20'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Snowflake className="h-4 w-4 text-slate-500 shrink-0" />
                    <div>
                      <span className="font-bold block text-slate-900 dark:text-white">Passive</span>
                      <span className="text-[10px] text-slate-500">Nurture / Later</span>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  What did the parent say? (Call Notes) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={callNotes}
                  onChange={(e) => setCallNotes(e.target.value)}
                  placeholder="Enter parent feedback, fee/demo questions, and next action..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-blue-600 focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCompletingItem(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !callNotes.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Saving...' : 'Save Call Analysis'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
