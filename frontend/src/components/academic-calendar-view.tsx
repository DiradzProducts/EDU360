'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowRight,
  X,
  Sun,
  Sparkles,
  BookOpen,
  MapPin,
} from 'lucide-react';
import { api } from '@/lib/api';

interface CalendarEntry {
  id: string | number;
  title: string;
  date: string;
  location?: string;
  description?: string;
  status?: string;
  type: 'holiday' | 'event';
  is_national?: boolean;
}

interface DayTimetablePeriod {
  period: string;
  time: string;
  subject: string;
  teacher?: string;
  class_name?: string;
  room?: string;
}

interface AcademicCalendarViewProps {
  role: 'student' | 'parent' | 'teacher';
  classNameLabel?: string;
  teacherNameLabel?: string;
  onOpenTimetable?: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function parseIsoDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

export function AcademicCalendarView({
  role,
  classNameLabel = 'Class 8-B',
  teacherNameLabel = 'Mrs. Ananya Verma',
  onOpenTimetable,
}: AcademicCalendarViewProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState<number>(now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth()); // 0-indexed
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'holidays' | 'events'>('all');

  // Right-side Drawer State
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [daySchedule, setDaySchedule] = useState<{
    weekday: string;
    is_holiday: boolean;
    holiday_name: string | null;
    periods: DayTimetablePeriod[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    api.getCalendarEvents().then((data) => {
      if (active && Array.isArray(data)) {
        setEntries(data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const byDate = useMemo(() => {
    const map: Record<string, { holiday?: CalendarEntry; events: CalendarEntry[] }> = {};
    for (const item of entries) {
      const iso = parseIsoDate(item.date);
      if (!iso) continue;
      if (!map[iso]) map[iso] = { events: [] };
      if (item.type === 'holiday') {
        map[iso].holiday = item;
      } else {
        map[iso].events.push(item);
      }
    }
    return map;
  }, [entries]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert JS getDay() (0=Sun..6=Sat) to Mon-first index (0=Mon..6=Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; iso: string | null; isSunday: boolean }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null, isSunday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso, isSunday: dt.getDay() === 0 });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDateClick = async (iso: string) => {
    setSelectedDateIso(iso);
    setDrawerLoading(true);
    try {
      const res = await api.getDayTimetable({
        date: iso,
        role,
        class_name: classNameLabel,
        teacher_name: teacherNameLabel,
      });
      setDaySchedule({
        weekday: res.weekday,
        is_holiday: res.is_holiday,
        holiday_name: res.holiday_name,
        periods: res.periods || [],
      });
    } catch {
      const dt = new Date(iso + 'T00:00:00');
      const isSun = dt.getDay() === 0;
      const hol = byDate[iso]?.holiday;
      setDaySchedule({
        weekday: dt.toLocaleDateString('en-IN', { weekday: 'long' }),
        is_holiday: isSun || Boolean(hol),
        holiday_name: hol?.title || (isSun ? 'Sunday (Weekly Holiday)' : null),
        periods: [],
      });
    } finally {
      setDrawerLoading(false);
    }
  };

  const selectedMeta = selectedDateIso ? byDate[selectedDateIso] : undefined;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 px-2.5 py-0.5 text-[11px] font-bold">
                Indian National Calendar
              </span>
              <span className="text-xs text-slate-500">Sundays &amp; Gazetted National Holidays Only</span>
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-indigo-600" />
              <span>Academic Calendar &amp; Administrative Events</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any date to open the side timetable panel for{' '}
              {role === 'teacher' ? 'your personal teaching schedule' : `${classNameLabel}`}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'holidays', 'events'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer transition-all ${
                  filterMode === mode
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {mode === 'all' ? 'All Dates' : mode === 'holidays' ? 'National Holidays' : 'Admin Events'}
              </button>
            ))}
          </div>
        </div>

        {/* Month Switcher */}
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </button>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </h3>
          <button
            type="button"
            onClick={handleNextMonth}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-2 mt-4 text-center text-[11px] font-black uppercase tracking-wider text-slate-400">
          {WEEKDAYS_MON_FIRST.map((w) => (
            <div key={w} className={w === 'Sun' ? 'text-rose-500' : ''}>
              {w}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-2 mt-2">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={`empty-${idx}`} className="min-h-[80px] rounded-xl bg-slate-50/40 dark:bg-slate-950/30" />;
            }
            const meta = byDate[cell.iso];
            const natHoliday = meta?.holiday;
            const dayEvents = meta?.events || [];
            const isHoliday = cell.isSunday || Boolean(natHoliday);
            const hasEvent = dayEvents.length > 0;
            const isSelected = selectedDateIso === cell.iso;

            const isDimmed =
              (filterMode === 'holidays' && !isHoliday) ||
              (filterMode === 'events' && !hasEvent);

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => handleDateClick(cell.iso!)}
                className={`min-h-[84px] p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  isDimmed ? 'opacity-30' : 'opacity-100'
                } ${
                  isSelected
                    ? 'ring-2 ring-indigo-600 border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                    : isHoliday
                    ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60 hover:bg-amber-50'
                    : hasEvent
                    ? 'bg-purple-50/60 dark:bg-purple-950/25 border-purple-200 dark:border-purple-800/60 hover:bg-purple-50'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`font-mono text-xs font-bold ${
                      isHoliday
                        ? 'text-amber-800 dark:text-amber-300'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {isHoliday && (
                    <span className="h-2 w-2 rounded-full bg-amber-500" title="Holiday" />
                  )}
                  {!isHoliday && hasEvent && (
                    <span className="h-2 w-2 rounded-full bg-purple-500" title="Admin Event" />
                  )}
                </div>

                <div className="space-y-0.5 mt-1 w-full">
                  {natHoliday && (
                    <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300 line-clamp-2 leading-tight">
                      🇮🇳 {natHoliday.title}
                    </div>
                  )}
                  {!natHoliday && cell.isSunday && (
                    <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400 leading-tight">
                      Sunday · Holiday
                    </div>
                  )}
                  {dayEvents.slice(0, 1).map((ev) => (
                    <div
                      key={ev.id}
                      className="text-[10px] font-bold text-purple-800 dark:text-purple-300 line-clamp-2 leading-tight"
                    >
                      📅 {ev.title}
                    </div>
                  ))}
                  {!isHoliday && !hasEvent && (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">Working Day</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right-Side Slide-Over Date Timetable Drawer */}
      {selectedDateIso && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setSelectedDateIso(null)}
        >
          <aside
            className="w-full max-w-md h-full bg-white dark:bg-[#0F172A] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                  {role === 'teacher' ? 'Teacher Schedule' : `${classNameLabel} Timetable`}
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-1.5">
                  {selectedDateIso} · {daySchedule?.weekday || ''}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDateIso(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Admin Events on this Date */}
              {selectedMeta?.events && selectedMeta.events.length > 0 && (
                <div className="space-y-2">
                  {selectedMeta.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-2xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-purple-950/30 p-3.5 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-purple-800 dark:text-purple-300">
                        <Sparkles className="h-3.5 w-3.5" /> Administrative Event
                      </div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">{ev.title}</div>
                      {ev.description && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{ev.description}</p>
                      )}
                      {ev.location && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-0.5">
                          <MapPin className="h-3 w-3" /> {ev.location}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Holiday Banner or Timetable Periods */}
              {drawerLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">Loading timetable...</div>
              ) : daySchedule?.is_holiday ? (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 text-center space-y-2">
                  <Sun className="h-8 w-8 text-amber-500 mx-auto" />
                  <div className="text-sm font-black text-amber-900 dark:text-amber-200">
                    {daySchedule.holiday_name}
                  </div>
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Official Holiday — No classes scheduled on this date.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                    {role === 'teacher' ? 'Classes You Need To Take' : 'Scheduled Periods'}
                  </div>
                  {(daySchedule?.periods || []).map((p) => (
                    <div
                      key={p.period}
                      onClick={() => {
                        if (onOpenTimetable) {
                          setSelectedDateIso(null);
                          onOpenTimetable();
                        }
                      }}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3 hover:border-indigo-400 transition-all cursor-pointer"
                    >
                      <div className="flex items-start gap-3">
                        <span className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-black">
                          {p.period}
                        </span>
                        <div>
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                            <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                            <span>{p.subject}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {role === 'teacher' ? `Target Class: ${p.class_name}` : p.teacher}
                            {p.room ? ` · ${p.room}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono font-bold text-slate-500 flex items-center gap-1 shrink-0">
                        <Clock className="h-3 w-3" />
                        <span>{p.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Drawer Footer: Redirect to Timetable Module */}
            {onOpenTimetable && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDateIso(null);
                    onOpenTimetable();
                  }}
                  className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <span>Open Full Timetable Module</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
