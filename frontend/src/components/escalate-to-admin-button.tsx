'use client';

import React, { useState, useEffect } from 'react';
import { AlertTriangle, Send, X, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { api } from '@/lib/api';
import type { AdminTask } from '@/lib/types';

export function EscalateToAdminButton({
  roleLabel,
  senderName,
  onToast,
  defaultTitle = '',
  compact = false,
  quickPresets,
  sourceRole,
  escalationType,
  entityRef,
}: {
  roleLabel: string;
  senderName?: string;
  onToast?: (msg: string) => void;
  defaultTitle?: string;
  compact?: boolean;
  quickPresets?: string[];
  sourceRole?: string;
  escalationType?: string;
  entityRef?: string;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [reason, setReason] = useState('');
  const [priority, setPriority] = useState<'red' | 'orange'>('red');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !reason.trim()) return;
    setSubmitting(true);
    try {
      await api.createAdminEscalation({
        title: title.trim(),
        description: reason.trim(),
        role_label: roleLabel,
        sender_name: senderName || roleLabel,
        level: priority,
        source_role: sourceRole,
        escalation_type: escalationType,
        entity_ref: entityRef,
      });
      setOpen(false);
      setTitle(defaultTitle);
      setReason('');
      onToast?.('Escalated to Principal / Admin Escalations Inbox ✓');
    } catch (err: any) {
      onToast?.(err?.message || 'Failed to escalate to Admin');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-bold cursor-pointer transition-colors ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        }`}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>Escalate to Admin</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <span>Escalate Exception to Principal / Admin</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Source Desk: <b>{roleLabel}</b> · Routes directly to Admin Escalations Inbox
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {quickPresets && quickPresets.length > 0 && (
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Quick Escalation Presets</label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {quickPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTitle(preset)}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                          title === preset
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-rose-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Escalation Subject *</label>
                <input
                  required
                  placeholder="e.g. Fee waiver dispute / Unresolved parent issue"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Severity</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'red' | 'orange')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 font-bold"
                >
                  <option value="red">Critical / Urgent Intervention</option>
                  <option value="orange">High Priority Review</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Details &amp; Action Needed *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Explain why coordinator-level resolution is blocked and what Principal decision is needed..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Sending...' : 'Send Escalation to Admin'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function AssignedDirectivesPanel({
  domain,
  roleLabel,
  onToast,
}: {
  domain: string;
  roleLabel: string;
  onToast?: (msg: string) => void;
}) {
  const [tasks, setTasks] = useState<AdminTask[]>([]);

  const load = async () => {
    try {
      const res = await api.getAdminTasks(domain);
      setTasks((res || []).filter(t => (t.status || '').toLowerCase() !== 'completed' && (t.status || '').toLowerCase() !== 'done'));
    } catch {
      setTasks([]);
    }
  };

  useEffect(() => {
    load();
  }, [domain]);

  if (tasks.length === 0) return null;

  return (
    <div className="rounded-2xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <div className="font-black text-blue-900 dark:text-blue-200 flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-blue-600" />
          <span>Assigned Principal Directives &amp; Tasks ({tasks.length})</span>
        </div>
        <span className="text-[10px] font-bold text-blue-600 dark:text-blue-300 uppercase">{roleLabel}</span>
      </div>
      <div className="divide-y divide-blue-200/60 dark:divide-blue-800/40">
        {tasks.map((t) => (
          <div key={t.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">{t.title}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">{t.description || 'Action required.'}</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await api.updateAdminTask(t.id, { status: 'Completed' });
                  setTasks(prev => prev.filter(x => x.id !== t.id));
                  onToast?.(`Marked "${t.title}" Completed → Resolved in Admin ✓`);
                } catch {
                  onToast?.('Failed to mark task completed');
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Mark Done ✓</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
