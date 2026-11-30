'use client';

import React, { useState } from 'react';
import { 
  Play, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Users, 
  Sparkles, 
  Radio, 
  Check, 
  X,
  RefreshCw,
  CalendarCheck,
  Sliders,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import { AttendanceRecord } from '@/lib/types';
import { playButtonClick } from '@/lib/sound-effects';

interface AttendanceSimulatorProps {
  records: AttendanceRecord[];
  onOverride: (recordId: number, status: string) => Promise<void>;
  onAutoLock?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export function AttendanceSimulator({ records, onOverride, onAutoLock, onRefresh }: AttendanceSimulatorProps) {
  const [autoLocking, setAutoLocking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const presentCount = records.filter(r => r.status === 'Present').length;
  const lateCount = records.filter(r => r.status === 'Late').length;
  const criticalCount = records.filter(r => r.status === 'Critical').length;
  const gatekeeperQueue = records.filter(r => r.status === 'Pending Gatekeeper');
  const leaveCount = records.filter(r => (r.status as string) === 'Leave' || (r.status as string) === 'Excused Leave').length;
  const absentCount = records.filter(r => r.status === 'Absent' && (r.status as string) !== 'Leave' && (r.status as string) !== 'Excused Leave').length;

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-6">
      
      {/* 1. Header & Live Class Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-3 py-0.5 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
              Live Class Active
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Class 8B Mathematics • Virtual Studio
            </span>
          </div>
          <h3 className="mt-2 text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span>Live Classroom Attendance &amp; 20-Min Gatekeeper</span>
            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
              4-Tier Auto-Lock
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ≤10m <b>Present</b> (Green) &bull; 10–15m <b>Late</b> (Yellow) &bull; 15–20m <b>Teacher Allow → Critical</b> (Red) &bull; &gt;20m <b>Auto-Lock Absent → SIS Sync</b>.
          </p>
        </div>

        {/* Attendance stats widgets + Actions */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950/60 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 flex-wrap">
            <div className="px-2.5 py-1 text-center border-r border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-emerald-600 uppercase block">Present</span>
              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{presentCount}</span>
            </div>
            <div className="px-2.5 py-1 text-center border-r border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-amber-600 uppercase block">Late</span>
              <span className="text-sm font-black text-amber-600">{lateCount}</span>
            </div>
            <div className="px-2.5 py-1 text-center border-r border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-red-600 uppercase block">Critical</span>
              <span className="text-sm font-black text-red-600">{criticalCount}</span>
            </div>
            <div className="px-2.5 py-1 text-center border-r border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-purple-600 uppercase block">Excused</span>
              <span className="text-sm font-black text-purple-600">{leaveCount}</span>
            </div>
            <div className="px-2.5 py-1 text-center">
              <span className="text-[10px] font-bold text-rose-600 uppercase block">Absent</span>
              <span className="text-sm font-black text-rose-600">{absentCount}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onAutoLock && (
              <button
                type="button"
                disabled={autoLocking}
                onClick={async () => {
                  setAutoLocking(true);
                  try { await onAutoLock(); } finally { setAutoLocking(false); }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-[11px] font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{autoLocking ? 'Locking & Syncing...' : 'Auto-Lock & Sync SIS (20m)'}</span>
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                disabled={refreshing}
                onClick={async () => {
                  setRefreshing(true);
                  try { await onRefresh(); } finally { setRefreshing(false); }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 15–20m Gatekeeper Approval Queue */}
      {gatekeeperQueue.length > 0 && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-red-800 dark:text-red-300 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              <span>15–20 Min Gatekeeper Queue ({gatekeeperQueue.length} Waiting Teacher Decision)</span>
            </span>
          </div>
          <div className="space-y-2">
            {gatekeeperQueue.map((g) => (
              <div key={`gate-${g.id}-${g.student_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-900 px-3 py-2 border border-red-200 dark:border-red-900/50 text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{g.student_name}</span>
                  <span className="ml-2 font-mono text-[11px] text-red-600 dark:text-red-400">+{Number(g.minutes_late || 0).toFixed(1)}m</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOverride(g.id, 'Critical')}
                    className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                  >
                    Allow (Critical)
                  </button>
                  <button
                    type="button"
                    onClick={() => onOverride(g.id, 'Absent')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                  >
                    Deny (Absent)
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Live Attendance Roster Table with 1-Click Teacher Action Overrides */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Live Class Roster &amp; Action Queue ({records.length} Students)
          </h4>
          <span className="text-[11px] text-slate-400 font-mono">
            Teacher Overrides log into SIS permanently
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3.5">Student Name</th>
                <th className="px-4 py-3.5">Join Timestamp</th>
                <th className="px-4 py-3.5">10-Min Rule Verdict</th>
                <th className="px-4 py-3.5 text-right">Teacher Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {records.map((rec, idx) => {
                const isPresent = rec.status === 'Present';
                const isLate = rec.status === 'Late';
                const isGatekeeper = rec.status === 'Pending Gatekeeper';
                const isCritical = rec.status === 'Critical';
                const isLeave = (rec.status as string) === 'Leave' || (rec.status as string) === 'Excused Leave';
                const isAbsent = rec.status === 'Absent' && !isLeave;

                return (
                  <tr key={`${rec.id}-${rec.student_id}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-[11px] text-slate-700 dark:text-slate-300">
                          {rec.student_name[0]}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span>{rec.student_name}</span>
                          {isLeave && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              Approved Leave
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 font-mono text-xs">
                      {isLeave ? (
                        <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 font-semibold text-[11px]">
                          <CalendarCheck className="h-3.5 w-3.5" />
                          <span>{rec.join_timestamp || 'Excused Medical Absence'}</span>
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 font-mono font-semibold ${
                          isLate ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'
                        }`}>
                          <Clock className="h-3 w-3 opacity-60" />
                          <span>{rec.join_timestamp || 'Not joined yet'}</span>
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        isPresent 
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                          : isLate 
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700' 
                            : isGatekeeper
                              ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-300 animate-pulse'
                              : isCritical
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-300 dark:border-red-800'
                                : isLeave
                                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200'
                      }`}>
                        {isPresent && <CheckCircle2 className="h-3 w-3" />}
                        {isLate && <AlertTriangle className="h-3 w-3" />}
                        {isGatekeeper && <ShieldAlert className="h-3 w-3" />}
                        {isCritical && <AlertTriangle className="h-3 w-3" />}
                        {isLeave && <CalendarCheck className="h-3 w-3 text-purple-700" />}
                        {isAbsent && <XCircle className="h-3 w-3" />}
                        <span>{isLeave ? 'Excused Leave' : isCritical ? 'Critical (Too Late)' : rec.status}</span>
                        {rec.teacher_override && (
                          <span className="font-mono text-[9px] underline">
                            (Verified)
                          </span>
                        )}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      {isLeave ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-purple-700 dark:text-purple-300 font-bold bg-purple-50 dark:bg-purple-950/50 px-2.5 py-1 rounded-lg border border-purple-200 dark:border-purple-800">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Medical Verified</span>
                        </span>
                      ) : isGatekeeper ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOverride(rec.id, 'Critical')}
                            className="flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all cursor-pointer"
                            title="Allow late student & mark Critical (Too Late)"
                          >
                            <Check className="h-3 w-3" />
                            <span>Allow (Critical)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOverride(rec.id, 'Absent')}
                            className="flex items-center gap-1 rounded-xl bg-slate-700 hover:bg-slate-800 text-white px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all cursor-pointer"
                            title="Deny entry & mark Absent"
                          >
                            <X className="h-3 w-3" />
                            <span>Deny (Absent)</span>
                          </button>
                        </div>
                      ) : isLate ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOverride(rec.id, 'Present')}
                            className="flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all cursor-pointer"
                            title="Approve student as Present"
                          >
                            <Check className="h-3 w-3" />
                            <span>Approve Present</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOverride(rec.id, 'Absent')}
                            className="flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all cursor-pointer"
                            title="Mark student as Absent"
                          >
                            <X className="h-3 w-3" />
                            <span>Reject (Absent)</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-medium">
                          Auto-verified in SIS
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
