'use client';

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  ShieldCheck,
  ClipboardList,
  Plus,
  CheckCircle2,
  LogOut,
  SlidersHorizontal,
  AlertTriangle,
  UserCheck,
  Clock,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Footer } from '@/components/footer';
import { EscalateToAdminButton, AssignedDirectivesPanel } from '@/components/escalate-to-admin-button';
import type {
  LibraryBookItem,
  LibraryLoanItem,
  VisitorGatePassItem,
  AdminTask,
  Student,
} from '@/lib/types';

type OpsTab = 'library' | 'gatepass' | 'tasks';

export default function OperationCoordinatorPortal() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<OpsTab>('library');
  const [opsConfig, setOpsConfig] = useState({ library: false, gatepass: false, tasks: false });
  const [showConfig, setShowConfig] = useState(false);

  const [books, setBooks] = useState<LibraryBookItem[]>([]);
  const [loans, setLoans] = useState<LibraryLoanItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorGatePassItem[]>([]);
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Add Book Form
  const [showAddBook, setShowAddBook] = useState(false);
  const [bookForm, setBookForm] = useState({ isbn: '', title: '', author: '', category: 'Academic', shelf_location: 'Rack A-1', total_copies: 5 });

  // Issue Book Form
  const [issueBookId, setIssueBookId] = useState<number>(0);
  const [borrowerName, setBorrowerName] = useState('');
  const [issueStudentId, setIssueStudentId] = useState<number | undefined>(undefined);
  const [dueDate, setDueDate] = useState('');

  // Visitor / Student Outpass Form
  const [passType, setPassType] = useState<'Visitor' | 'Early Pickup'>('Visitor');
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorPurpose, setVisitorPurpose] = useState('');
  const [hostName, setHostName] = useState('Front Office');
  const [outpassStudentId, setOutpassStudentId] = useState<number | undefined>(undefined);

  // New Ops Task
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const triggerToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    try {
      const [cfg, bks, lns, vis, tks, stds] = await Promise.all([
        api.getOpsModuleConfig(),
        api.getLibraryBooks(),
        api.getLibraryLoans(),
        api.getVisitors(),
        api.getAdminTasks('campus_ops'),
        api.getStudents(),
      ]);
      setOpsConfig(cfg);
      setBooks(bks || []);
      if (bks?.length && !issueBookId) setIssueBookId(bks[0].id);
      setLoans(lns || []);
      setVisitors(vis || []);
      setTasks(tks || []);
      setStudents(stds || []);
      if (cfg && !cfg[activeTab]) {
        const firstEnabled = (['library', 'gatepass', 'tasks'] as OpsTab[]).find(k => cfg[k]);
        if (firstEnabled) setActiveTab(firstEnabled);
      }
    } catch (e: any) {
      triggerToast(e?.message || 'Failed to load Campus Operations data');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleModule = async (key: OpsTab) => {
    const next = { ...opsConfig, [key]: !opsConfig[key] };
    setOpsConfig(next);
    try {
      await api.updateOpsModuleConfig(next);
      triggerToast(`Updated ${key} module visibility`);
      if (!next[activeTab]) {
        const fallback = (['library', 'gatepass', 'tasks'] as OpsTab[]).find(k => next[k]);
        if (fallback) setActiveTab(fallback);
      }
    } catch (e: any) {
      triggerToast(e?.message || 'Failed to save module config');
    }
  };

  const handleAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addLibraryBook(bookForm);
      setBookForm({ isbn: '', title: '', author: '', category: 'Academic', shelf_location: 'Rack A-1', total_copies: 5 });
      setShowAddBook(false);
      triggerToast('Book added to Library catalog ✓');
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to add book');
    }
  };

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueBookId || !borrowerName.trim()) return;
    try {
      await api.issueLibraryBook({
        book_id: issueBookId,
        borrower_name: borrowerName.trim(),
        borrower_role: issueStudentId ? 'Student' : 'Staff',
        student_id: issueStudentId,
        due_date: dueDate || undefined,
      });
      setBorrowerName('');
      setIssueStudentId(undefined);
      triggerToast('Book issued & stock updated ✓');
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to issue book');
    }
  };

  const handleReturnBook = async (loanId: number) => {
    try {
      await api.returnLibraryBook(loanId, 0);
      triggerToast('Book returned to Library ✓');
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to return book');
    }
  };

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitorPhone.trim() || !visitorPurpose.trim()) return;
    try {
      await api.checkInVisitor({
        visitor_name: visitorName.trim(),
        visitor_phone: visitorPhone.trim(),
        purpose: visitorPurpose.trim(),
        host_name: hostName.trim() || 'Front Office',
        pass_type: passType,
        student_id: passType === 'Early Pickup' ? outpassStudentId : undefined,
      });
      setVisitorName('');
      setVisitorPhone('');
      setVisitorPurpose('');
      triggerToast(
        passType === 'Early Pickup'
          ? 'Student Outpass issued & Parent Safety Alert dispatched ✓'
          : 'Visitor checked in & Gate-Pass issued ✓'
      );
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to issue gate pass');
    }
  };

  const handleCheckOut = async (passId: number) => {
    try {
      await api.checkOutVisitor(passId);
      triggerToast('Gate-Pass checked out ✓');
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to check out');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      await api.createAdminTask({
        title: newTaskTitle.trim(),
        domain: 'campus_ops',
        category: 'urgent',
        priority: 'High',
        due_date: 'Today, 05:00 PM',
        assigned_to: user?.name || 'Mr. Karthik Rao',
        assigned_to_role: 'operation_coordinator',
        created_by_name: user?.name || 'Operation Coordinator',
        created_by_role: 'operation_coordinator',
      });
      setNewTaskTitle('');
      triggerToast('Campus Ops task created ✓');
      loadAll();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to create task');
    }
  };

  const enabledTabs = [
    { id: 'library' as OpsTab, label: 'Library Desk', icon: BookOpen, enabled: opsConfig.library },
    { id: 'gatepass' as OpsTab, label: 'Gate-Pass & Student Outpass', icon: ShieldCheck, enabled: opsConfig.gatepass },
    { id: 'tasks' as OpsTab, label: 'Campus Ops Tasks', icon: ClipboardList, enabled: opsConfig.tasks },
  ].filter(t => t.enabled);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {toast && (
        <div className="fixed top-4 right-4 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
              Campus Operations Wing (Non-Academic)
            </span>
            <h1 className="text-xl font-black mt-1">Operation Coordinator Portal</h1>
            <p className="text-xs text-slate-500">
              Unified Library Desk, Visitor Gate-Pass &amp; Student Outpass, and Front-Office Operations
            </p>
          </div>
          <div className="flex items-center gap-2">
            <EscalateToAdminButton
              roleLabel="Operation Coordinator"
              senderName={user?.name || 'Campus Operations Lead'}
              onToast={triggerToast}
            />
            <button
              type="button"
              onClick={() => setShowConfig(!showConfig)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Configure Enabled Modules</span>
            </button>
          </div>
        </div>

        {showConfig && (
          <div className="max-w-7xl mx-auto mt-3 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold text-indigo-900 dark:text-indigo-200">Client Feature Toggles:</span>
            {(['library', 'gatepass', 'tasks'] as OpsTab[]).map(key => (
              <label key={key} className="inline-flex items-center gap-1.5 font-bold cursor-pointer capitalize">
                <input
                  type="checkbox"
                  checked={opsConfig[key]}
                  onChange={() => handleToggleModule(key)}
                />
                <span>{key === 'gatepass' ? 'Gate-Pass & Outpass' : key === 'library' ? 'Library Desk' : 'Campus Ops Tasks'}</span>
              </label>
            ))}
          </div>
        )}
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-6 flex-1 space-y-6">
        <AssignedDirectivesPanel
          domain="campus_ops"
          roleLabel="Operation Coordinator"
          onToast={triggerToast}
        />
        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">Library Active Loans</div>
            <div className="text-2xl font-black mt-1">{loans.filter(l => l.status === 'Issued').length} Issued</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">On-Campus Visitors / Outpasses</div>
            <div className="text-2xl font-black text-emerald-600 mt-1">{visitors.filter(v => v.status === 'Checked In').length} Active</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">Open Ops Tasks</div>
            <div className="text-2xl font-black text-amber-600 mt-1">{tasks.filter(t => t.status !== 'Completed').length} Pending</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {enabledTabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {enabledTabs.length === 0 && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-8 text-center space-y-2">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Operations Coordinator Role is Currently On Hold
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              All Campus Operations modules (Library Desk, Gate-Pass &amp; Student Outpass, and Campus Ops Tasks) are held by default for online and standard schools. Click &quot;Configure Enabled Modules&quot; above if this campus needs to activate any of them.
            </p>
          </div>
        )}

        {/* TAB 1: LIBRARY DESK */}
        {activeTab === 'library' && opsConfig.library && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Book Catalog ({books.length})</h2>
                <button
                  onClick={() => setShowAddBook(!showAddBook)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Book
                </button>
              </div>
              {showAddBook && (
                <form onSubmit={handleAddBook} className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <input required placeholder="ISBN" value={bookForm.isbn} onChange={e => setBookForm({ ...bookForm, isbn: e.target.value })} className="rounded-lg border p-2 bg-white dark:bg-slate-900" />
                  <input required placeholder="Title" value={bookForm.title} onChange={e => setBookForm({ ...bookForm, title: e.target.value })} className="rounded-lg border p-2 bg-white dark:bg-slate-900" />
                  <input required placeholder="Author" value={bookForm.author} onChange={e => setBookForm({ ...bookForm, author: e.target.value })} className="rounded-lg border p-2 bg-white dark:bg-slate-900" />
                  <input type="number" min={1} placeholder="Copies" value={bookForm.total_copies} onChange={e => setBookForm({ ...bookForm, total_copies: Number(e.target.value) })} className="rounded-lg border p-2 bg-white dark:bg-slate-900" />
                  <button type="submit" className="col-span-2 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">Save Book</button>
                </form>
              )}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {books.map(b => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-bold">{b.title}</div>
                      <div className="text-[11px] text-slate-500">{b.author} · {b.shelf_location}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {b.available_copies}/{b.total_copies} Avail
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <form onSubmit={handleIssueBook} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
                <h2 className="text-sm font-bold">Issue Book</h2>
                <select value={issueBookId} onChange={e => setIssueBookId(Number(e.target.value))} className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800 font-bold">
                  {books.map(b => (
                    <option key={b.id} value={b.id}>{b.title} ({b.available_copies} avail)</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={issueStudentId || ''}
                    onChange={e => {
                      const sid = e.target.value ? Number(e.target.value) : undefined;
                      setIssueStudentId(sid);
                      const st = students.find(s => s.id === sid);
                      if (st) setBorrowerName(st.name);
                    }}
                    className="rounded-xl border p-2 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Select Student (or type staff)</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.name} ({s.class_name})</option>)}
                  </select>
                  <input required placeholder="Borrower Name" value={borrowerName} onChange={e => setBorrowerName(e.target.value)} className="rounded-xl border p-2 bg-slate-50 dark:bg-slate-800" />
                </div>
                <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full rounded-xl border p-2 bg-slate-50 dark:bg-slate-800" />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">Issue Book</button>
              </form>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-xs">
                <h2 className="text-sm font-bold">Active &amp; Recent Loans</h2>
                {loans.map(l => (
                  <div key={l.id} className="py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-bold">{l.book_title}</div>
                      <div className="text-[11px] text-slate-500">{l.borrower_name} · Due {l.due_date}</div>
                    </div>
                    {l.status === 'Issued' ? (
                      <button onClick={() => handleReturnBook(l.id)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
                        Mark Returned
                      </button>
                    ) : (
                      <span className="text-emerald-600 font-bold">Returned ✓</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GATE-PASS & STUDENT OUTPASS */}
        {activeTab === 'gatepass' && opsConfig.gatepass && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCheckIn} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
              <h2 className="text-sm font-bold">Issue Gate-Pass / Student Outpass</h2>
              <div className="grid grid-cols-2 gap-2">
                {(['Visitor', 'Early Pickup'] as const).map(pt => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setPassType(pt)}
                    className={`py-2 rounded-xl font-bold border cursor-pointer ${
                      passType === pt ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {pt === 'Early Pickup' ? 'Student Outpass (Early Pickup)' : 'Campus Visitor Pass'}
                  </button>
                ))}
              </div>
              {passType === 'Early Pickup' && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> Parent Safety Alert will trigger automatically
                  </div>
                  <select value={outpassStudentId || ''} onChange={e => setOutpassStudentId(e.target.value ? Number(e.target.value) : undefined)} className="w-full rounded-lg border p-2 bg-white dark:bg-slate-900 font-bold">
                    <option value="">Select Student Leaving Campus...</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.name} ({s.class_name}-{s.section})</option>)}
                  </select>
                </div>
              )}
              <input required placeholder="Visitor / Guardian Name" value={visitorName} onChange={e => setVisitorName(e.target.value)} className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800" />
              <input required placeholder="Phone Number" value={visitorPhone} onChange={e => setVisitorPhone(e.target.value)} className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800" />
              <input required placeholder="Purpose / Reason" value={visitorPurpose} onChange={e => setVisitorPurpose(e.target.value)} className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800" />
              <input placeholder="Host / Approved By" value={hostName} onChange={e => setHostName(e.target.value)} className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">
                Issue Pass &amp; Check In
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-xs">
              <h2 className="text-sm font-bold">Gate-Pass Register</h2>
              {visitors.map(v => (
                <div key={v.id} className="py-2.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-bold">{v.badge_no} · {v.visitor_name} ({v.pass_type})</div>
                    <div className="text-[11px] text-slate-500">{v.purpose} · Host: {v.host_name}</div>
                  </div>
                  {v.status === 'Checked In' ? (
                    <button onClick={() => handleCheckOut(v.id)} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-bold cursor-pointer">
                      <LogOut className="h-3 w-3" /> Check Out
                    </button>
                  ) : (
                    <span className="text-slate-500 font-bold">Checked Out</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: CAMPUS OPS TASKS */}
        {activeTab === 'tasks' && opsConfig.tasks && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs">
            <form onSubmit={handleCreateTask} className="flex gap-2">
              <input required placeholder="Log facility / front-office task..." value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} className="flex-1 rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-800" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer">Add Task</button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.length === 0 ? (
                <p className="py-4 text-center text-slate-400">No campus operations tasks pending.</p>
              ) : tasks.map(t => (
                <div key={t.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{t.title}</div>
                    <div className="text-[11px] text-slate-500">Due: {t.due_date} · Priority: {t.priority}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${t.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
