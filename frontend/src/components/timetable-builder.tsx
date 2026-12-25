'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Send,
  Trash2,
  X,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { api } from '@/lib/api';

interface TimetableSlotItem {
  id: number;
  class_name: string;
  weekday: string;
  period_number: number;
  period_label: string;
  time_range: string;
  subject: string;
  teacher_name: string;
  room: string;
  status: string;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [1, 2, 3, 4, 5, 6];
const CLASSES = ['Class 8-B', 'Class 8-A', 'Class 9-A', 'Class 9-B'];
const TEACHERS = [
  'Mrs. Ananya Verma',
  'Dr. K. Raman',
  'Mrs. S. Sen',
  'Ms. Sunitha Rao',
  'Mrs. Kalyani Murthy',
  'Dr. Shalini Gupta',
  'Mr. Nair',
  'Coach Anil',
];
const ROOMS = ['Room 204', 'Room 201', 'Room 301', 'Room 302', 'Physics Lab', 'Chem Lab', 'Bio Lab', 'CS Lab 1', 'STEM Lab', 'Sports Ground'];

export function TimetableBuilder() {
  const [selectedClass, setSelectedClass] = useState('Class 8-B');
  const [slots, setSlots] = useState<TimetableSlotItem[]>([]);
  const [clashes, setClashes] = useState<string[]>([]);
  const [draftCount, setDraftCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [editingCell, setEditingCell] = useState<{
    weekday: string;
    period_number: number;
    existing?: TimetableSlotItem;
  } | null>(null);
  const [slotForm, setSlotForm] = useState({
    subject: 'Mathematics',
    teacher_name: TEACHERS[0],
    room: 'Room 204',
    status: 'Draft',
  });

  const notify = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4500);
  };

  const loadTimetable = async () => {
    setLoading(true);
    try {
      const res = await api.getAcademicTimetable({ class_name: selectedClass });
      setSlots(res.slots || []);
      setClashes(res.clashes || []);
      setDraftCount(res.draft_count || 0);
    } catch {
      setSlots([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimetable();
  }, [selectedClass]);

  const slotMap = useMemo(() => {
    const m: Record<string, TimetableSlotItem> = {};
    for (const s of slots) {
      m[`${s.weekday}-${s.period_number}`] = s;
    }
    return m;
  }, [slots]);

  const openEditor = (weekday: string, period_number: number) => {
    const existing = slotMap[`${weekday}-${period_number}`];
    setSlotForm({
      subject: existing?.subject || 'Mathematics',
      teacher_name: existing?.teacher_name || TEACHERS[0],
      room: existing?.room || 'Room 204',
      status: existing?.status || 'Draft',
    });
    setEditingCell({ weekday, period_number, existing });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    try {
      await api.upsertTimetableSlot({
        class_name: selectedClass,
        weekday: editingCell.weekday,
        period_number: editingCell.period_number,
        subject: slotForm.subject,
        teacher_name: slotForm.teacher_name,
        room: slotForm.room,
        status: 'Draft',
      });
      setEditingCell(null);
      notify('ok', `Saved ${selectedClass} ${editingCell.weekday} P${editingCell.period_number} (0 clashes) ✓`);
      loadTimetable();
    } catch (err: any) {
      notify('err', err?.message || 'Clash detected! Cannot double-book teacher or room.');
    }
  };

  const handlePublish = async () => {
    try {
      const res = await api.publishTimetable();
      notify('ok', `Published ${res.published_slots} slots with 0 clashes & notified Student/Parent/Teacher portals ✓`);
      loadTimetable();
    } catch (err: any) {
      notify('err', err?.message || 'Cannot publish timetable while clashes exist.');
    }
  };

  const handleDeleteSlot = async (slotId: number) => {
    try {
      await api.deleteTimetableSlot(slotId);
      setEditingCell(null);
      notify('ok', 'Slot cleared ✓');
      loadTimetable();
    } catch (err: any) {
      notify('err', err?.message || 'Failed to delete slot');
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 rounded-xl px-4 py-3 text-xs font-bold shadow-lg max-w-md ${
            toast.type === 'err' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Header & Clash Status */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-[11px] font-bold">
                Academic Coordinator Governance
              </span>
              {clashes.length === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 text-[11px] font-bold">
                  <ShieldCheck className="h-3.5 w-3.5" /> 0 Clashes Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 text-[11px] font-bold">
                  <AlertTriangle className="h-3.5 w-3.5" /> {clashes.length} Clash(es)
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <Calendar className="h-5 w-5 text-indigo-600" />
              <span>Master Timetable Builder &amp; 0-Clash Engine</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign class periods with automatic Teacher &amp; Room double-booking prevention. Publishing syncs live to Student, Parent &amp; Teacher calendars.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handlePublish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Publish Master Timetable{draftCount > 0 ? ` (${draftCount} Drafts)` : ''}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Timetable Grid */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 overflow-x-auto shadow-xs">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading master timetable...</div>
        ) : (
          <table className="w-full min-w-[780px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-400">
                <th className="py-3 px-2 text-left w-28">Day</th>
                {PERIODS.map((p) => (
                  <th key={p} className="py-3 px-2 text-left">P{p}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {WEEKDAYS.map((day) => (
                <tr key={day}>
                  <td className="py-3 px-2 font-black text-slate-800 dark:text-slate-200 align-top">
                    {day}
                    {day === 'Saturday' && (
                      <span className="block text-[10px] font-normal text-slate-400">Half Day</span>
                    )}
                  </td>
                  {PERIODS.map((p) => {
                    const slot = slotMap[`${day}-${p}`];
                    return (
                      <td key={p} className="p-1.5 align-top">
                        {slot ? (
                          <button
                            type="button"
                            onClick={() => openEditor(day, p)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer space-y-1 ${
                              slot.status === 'Draft'
                                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                                : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700 hover:border-indigo-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-black text-slate-900 dark:text-white line-clamp-1">
                                {slot.subject}
                              </span>
                              {slot.status === 'Draft' && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                                  Draft
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1">
                              {slot.teacher_name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                              <Clock className="h-2.5 w-2.5" /> {slot.room}
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditor(day, p)}
                            className="w-full h-16 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 hover:text-indigo-600 hover:border-indigo-300 flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
                          >
                            <Plus className="h-3 w-3" /> Assign
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Slot Editor Modal */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setEditingCell(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveSlot}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-indigo-600">
                  {selectedClass} · {editingCell.weekday} · P{editingCell.period_number}
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Assign / Edit Timetable Slot
                </h3>
              </div>
              <button type="button" onClick={() => setEditingCell(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Subject</label>
                <input
                  required
                  value={slotForm.subject}
                  onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
                />
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Faculty (0-Clash Checked)</label>
                <select
                  value={slotForm.teacher_name}
                  onChange={(e) => setSlotForm({ ...slotForm, teacher_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 font-bold"
                >
                  {TEACHERS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Room / Lab (0-Clash Checked)</label>
                <select
                  value={slotForm.room}
                  onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 font-bold"
                >
                  {ROOMS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              {editingCell.existing && (
                <button
                  type="button"
                  onClick={() => handleDeleteSlot(editingCell.existing!.id)}
                  className="p-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Clear Slot"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" /> Save Draft
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
