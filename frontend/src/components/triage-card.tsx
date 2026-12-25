'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Users,
  Check,
} from 'lucide-react';
import { TriageAlert } from '@/lib/types';

interface TriageCardProps {
  alert: TriageAlert;
  onAction: (alert: TriageAlert, notes?: string) => Promise<void>;
  onAssignTask?: (alert: TriageAlert, role: string, instruction: string) => Promise<void>;
  onOpenDomainTab?: (alert: TriageAlert) => void;
}

export function TriageCard({ alert, onAction, onAssignTask, onOpenDomainTab }: TriageCardProps) {
  const [loading, setLoading] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [showDecision, setShowDecision] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [targetRole, setTargetRole] = useState(alert.assigned_to_role || 'academic_coordinator');
  const [instruction, setInstruction] = useState(alert.assigned_instruction || '');
  const [assigning, setAssigning] = useState(false);

  const isRed = alert.level === 'red';
  const isOrange = alert.level === 'orange';

  const severity = alert.resolved
    ? {
        border: 'border-l-[#0D9488] dark:border-l-[#14B8A6]',
        badge: 'edu-badge-teal',
        label: 'Resolved',
        icon: CheckCircle2,
        iconColor: 'text-[#38BDF8]',
      }
    : isRed
      ? {
          border: 'border-l-[#DC2626] dark:border-l-[#EF4444]',
          badge: 'edu-badge-critical',
          label: 'Critical',
          icon: AlertCircle,
          iconColor: 'text-[#DC2626] dark:text-[#FCA5A5]',
        }
      : isOrange
        ? {
            border: 'border-l-[#F97316] dark:border-l-[#FB923C]',
            badge: 'edu-badge-warning',
            label: 'Warning',
            icon: AlertTriangle,
            iconColor: 'text-[#F97316] dark:text-[#FB923C]',
          }
        : {
            border: 'border-l-[#2563EB] dark:border-l-[#3B82F6]',
            badge: 'edu-badge-info',
            label: 'Scheduled',
            icon: CheckCircle2,
            iconColor: 'text-[#2563EB]',
          };

  const Icon = severity.icon;

  const handleAct = async () => {
    setLoading(true);
    try {
      await onAction(alert, decisionNote.trim() || undefined);
      setShowDecision(false);
      setDecisionNote('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#E2E8F0] border-l-4 ${severity.border} bg-[#FFFFFF] px-5 py-4 transition-colors hover:border-[#CBD5E1] dark:hover:border-[#334155]`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left: Severity + Context */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${severity.badge}`}>
              <Icon className={`h-3.5 w-3.5 ${severity.iconColor}`} aria-hidden="true" />
              {severity.label}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              {alert.category}
            </span>
            {alert.count_affected > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] px-2 py-0.5 text-xs font-semibold text-[#475569] tabular-nums">
                <Users className="h-3 w-3 text-[#475569]" aria-hidden="true" />
                {alert.count_affected} affected
              </span>
            )}
          </div>

          <h4 className="text-sm font-bold text-[#0F172A] leading-snug">
            {alert.title}
          </h4>
          <p className="text-[13px] text-[#475569] leading-relaxed max-w-3xl">
            {alert.description}
          </p>

          {!alert.resolved && alert.assigned_task_id && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-[11px] text-blue-800">
              <span className="font-bold">Assigned to {(alert.assigned_to_role || 'staff').replace('_', ' ')} (Task #{alert.assigned_task_id})</span>
              {alert.assigned_instruction && <span>· &ldquo;{alert.assigned_instruction}&rdquo;</span>}
              <span className="font-semibold text-blue-600">· Awaiting Completion</span>
            </div>
          )}

          {!alert.resolved && showDecision && (
            <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 text-xs">
              <input
                type="text"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Enter Principal decision / instruction for sender & target..."
                className="flex-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-slate-800"
              />
              <button
                type="button"
                disabled={loading}
                onClick={handleAct}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold cursor-pointer whitespace-nowrap"
              >
                {loading ? 'Executing...' : 'Confirm & Execute'}
              </button>
            </div>
          )}

          {!alert.resolved && showAssign && onAssignTask && (
            <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-800"
              >
                <option value="academic_coordinator">Academic Coordinator</option>
                <option value="exam_coordinator">Exam Coordinator</option>
                <option value="accounts_coordinator">Accounts Coordinator</option>
                <option value="admissions_coordinator">Admissions Coordinator</option>
                <option value="transport_coordinator">Transport Coordinator</option>
                <option value="inventory_coordinator">Inventory Coordinator</option>
                <option value="teacher">Class Teacher</option>
              </select>
              <input
                type="text"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Write instruction / directive for assignee..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
              />
              <button
                type="button"
                disabled={assigning || !instruction.trim()}
                onClick={async () => {
                  setAssigning(true);
                  try {
                    await onAssignTask(alert, targetRole, instruction.trim());
                    setShowAssign(false);
                  } finally {
                    setAssigning(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {assigning ? 'Assigning...' : 'Send Task'}
              </button>
            </div>
          )}
        </div>

        {/* Right: Single Compact Action / Resolution Status */}
        <div className="shrink-0 flex flex-wrap items-center gap-2 sm:justify-end">
          {!alert.resolved && onOpenDomainTab && alert.source_role && (
            <button
              type="button"
              onClick={() => onOpenDomainTab(alert)}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Open Screen
            </button>
          )}
          {!alert.resolved && onAssignTask && (
            <button
              type="button"
              onClick={() => setShowAssign(!showAssign)}
              className="rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {alert.assigned_task_id ? 'Update Directive' : 'Assign Task'}
            </button>
          )}
          {alert.resolved ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-[#38BDF8]/20 px-3 py-2 rounded-xl border border-[#38BDF8]/40">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{alert.resolution_note || 'Dispatched'}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowDecision(!showDecision)}
              disabled={loading}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                isRed
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : isOrange
                    ? 'bg-[#F97316] hover:bg-[#EA580C] text-white'
                    : 'bg-[#2563EB] hover:bg-[#3B82F6] text-[#FFFFFF] font-extrabold'
              }`}
            >
              {loading ? (
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Working...
                </span>
              ) : (
                <>
                  <span>{alert.action_label}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
