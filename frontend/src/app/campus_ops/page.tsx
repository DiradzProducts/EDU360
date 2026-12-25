'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ShieldCheck, ArrowLeft, Plus, CheckCircle2, LogOut } from 'lucide-react';
import { api } from '@/lib/api';
import { BulkCsvModal } from '@/components/bulk-csv-modal';
import { LibraryBookItem, LibraryLoanItem, VisitorGatePassItem } from '@/lib/types';

type CampusTab = 'library' | 'visitors';

export default function CampusOpsPage() {
  const [tab, setTab] = useState<CampusTab>('library');
  const [toast, setToast] = useState<string | null>(null);
  const [opsConfig, setOpsConfig] = useState({ library: false, gatepass: false, tasks: false });

  const [books, setBooks] = useState<LibraryBookItem[]>([]);
  const [loans, setLoans] = useState<LibraryLoanItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorGatePassItem[]>([]);
  const [campusStudents, setCampusStudents] = useState<{ id: number; name: string; class_name: string; section: string }[]>([]);

  // Library forms
  const [isbn, setIsbn] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [issueBookId, setIssueBookId] = useState<number>(0);
  const [showBulkBooksCsv, setShowBulkBooksCsv] = useState(false);
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerStudentId, setBorrowerStudentId] = useState<number | undefined>(undefined);
  const [libPOs, setLibPOs] = useState<import('@/lib/types').PurchaseOrderItem[]>([]);
  const [reqBookName, setReqBookName] = useState('');
  const [reqBookQty, setReqBookQty] = useState(10);
  const [reqBookCost, setReqBookCost] = useState(450);
  const [reqBookVendor, setReqBookVendor] = useState('NCERT / Oxford Distributors');

  // Visitor form
  const [vName, setVName] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vPurpose, setVPurpose] = useState('');
  const [vType, setVType] = useState('Visitor');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadAll = async () => {
    const [cfgRes, bRes, lRes, vRes, sRes, poRes] = await Promise.all([
      api.getOpsModuleConfig(),
      api.getLibraryBooks(),
      api.getLibraryLoans(),
      api.getVisitors(),
      api.getCampusStudents(),
      api.getPurchaseOrders({ department: 'Library' }),
    ]);
    if (cfgRes) setOpsConfig(cfgRes);
    setBooks(bRes);
    if (bRes.length > 0 && !issueBookId) setIssueBookId(bRes[0].id);
    setLoans(lRes);
    setVisitors(vRes);
    setCampusStudents(sRes);
    setLibPOs(poRes);
  };

  useEffect(() => {
    loadAll();
  }, []);

  if (!opsConfig.library && !opsConfig.gatepass) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900 p-8 text-center space-y-4 shadow-xl">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-base font-black text-slate-900 dark:text-white">
            Campus Operations Desk is Currently On Hold
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Library Desk and Visitor Gate-Pass modules are disabled by default for this school. All other academic, exam, finance, transport, and inventory workflows remain active.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-bold hover:opacity-90"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Portal</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-bold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline mb-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin
          </Link>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Campus Operations: Library &amp; Visitor Desk</h1>
          <p className="text-xs text-slate-500">Physical campus operations — book lending, visitor badges &amp; student early-pickup gate-passes</p>
        </div>

        <div className="flex items-center gap-2">
          {[
            { id: 'library', label: 'Library', icon: BookOpen },
            { id: 'visitors', label: 'Visitor & Gate-Pass', icon: ShieldCheck },
          ].map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as CampusTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  tab === item.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'library' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={async e => {
                e.preventDefault();
                await api.addLibraryBook({ isbn, title: bookTitle, author: bookAuthor });
                setIsbn(''); setBookTitle(''); setBookAuthor('');
                await loadAll();
                notify('Added book to Library catalog');
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
            >
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" /> Add Book to Catalog</h2>
              <div className="grid grid-cols-3 gap-2">
                <input required placeholder="ISBN" value={isbn} onChange={e => setIsbn(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
                <input required placeholder="Title" value={bookTitle} onChange={e => setBookTitle(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
                <input required placeholder="Author" value={bookAuthor} onChange={e => setBookAuthor(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" className="rounded-xl bg-blue-600 text-white px-4 py-2 font-bold cursor-pointer">Save Book</button>
                <button type="button" onClick={() => setShowBulkBooksCsv(true)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer">Bulk Import Books (CSV)</button>
              </div>
            </form>

            <form
              onSubmit={async e => {
                e.preventDefault();
                if (!issueBookId || !borrowerName.trim()) return;
                await api.issueLibraryBook({ book_id: issueBookId, borrower_name: borrowerName, student_id: borrowerStudentId });
                setBorrowerName('');
                setBorrowerStudentId(undefined);
                await loadAll();
                notify('Issued book to borrower');
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
            >
              <h2 className="font-bold text-slate-900 dark:text-white">Issue Book Loan</h2>
              <div className="grid grid-cols-2 gap-2">
                <select value={issueBookId} onChange={e => setIssueBookId(Number(e.target.value))} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800">
                  {books.map(b => <option key={b.id} value={b.id}>{b.title} ({b.available_copies} avail)</option>)}
                </select>
                <select
                  value={borrowerStudentId ?? ''}
                  onChange={e => {
                    const id = e.target.value ? Number(e.target.value) : undefined;
                    setBorrowerStudentId(id);
                    const st = campusStudents.find(x => x.id === id);
                    if (st) setBorrowerName(st.name);
                  }}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800"
                >
                  <option value="">-- Select Student (links TC &amp; Fines) --</option>
                  {campusStudents.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.class_name}-{s.section})</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input required placeholder="Or enter Staff / Borrower Name" value={borrowerName} onChange={e => { setBorrowerName(e.target.value); setBorrowerStudentId(undefined); }} className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
                <button type="submit" className="rounded-xl bg-emerald-600 text-white px-4 py-2 font-bold cursor-pointer">Issue Book</button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <h3 className="text-xs font-bold mb-3">Catalog ({books.length} Titles)</h3>
              <div className="space-y-2 text-xs">
                {books.map(b => (
                  <div key={b.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div>
                      <div className="font-bold">{b.title}</div>
                      <div className="text-[11px] text-slate-500">{b.author} · {b.isbn} · {b.shelf_location}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px]">{b.available_copies}/{b.total_copies}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <h3 className="text-xs font-bold mb-3">Active &amp; Past Loans ({loans.length})</h3>
              <div className="space-y-2 text-xs">
                {loans.map(l => (
                  <div key={l.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div>
                      <div className="font-bold">{l.book_title}</div>
                      <div className="text-[11px] text-slate-500">{l.borrower_name} · Due {l.due_date}</div>
                    </div>
                    {l.status === 'Issued' ? (
                      <button
                        onClick={async () => {
                          await api.returnLibraryBook(l.id, 0);
                          await loadAll();
                          notify('Book returned to catalog');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >Return</button>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">{l.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Library Book Purchase Requirements -> Admin -> Accounts */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Request New Books (Admin Approval &rarr; Accounts PO)</h3>
              <p className="text-[11px] text-slate-500">Submit new book requirements to Principal/Admin for budget approval and Accounts PO issuance</p>
            </div>
            <form
              onSubmit={async e => {
                e.preventDefault();
                if (!reqBookName.trim()) return;
                await api.requestPurchaseRequirement({
                  department: 'Library',
                  item_name: reqBookName,
                  quantity: reqBookQty,
                  unit_price: reqBookCost,
                  vendor_name: reqBookVendor,
                });
                setReqBookName('');
                await loadAll();
                notify('Book requirement sent to Admin for approval');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <input required placeholder="Book Title / Edition" value={reqBookName} onChange={e => setReqBookName(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
              <input type="number" required min={1} placeholder="Qty" value={reqBookQty} onChange={e => setReqBookQty(Number(e.target.value))} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
              <input type="number" required min={1} placeholder="Est. Price/Unit (₹)" value={reqBookCost} onChange={e => setReqBookCost(Number(e.target.value))} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
              <input required placeholder="Publisher / Vendor" value={reqBookVendor} onChange={e => setReqBookVendor(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-800" />
              <button type="submit" className="rounded-xl bg-indigo-600 text-white font-bold px-3 py-2 cursor-pointer">+ Request Books</button>
            </form>
            {libPOs.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                {libPOs.map(po => (
                  <div key={po.id} className="flex items-center justify-between text-xs py-1">
                    <span><b>{po.po_number}</b> · {po.vendor_name} · ₹{po.total_amount?.toLocaleString('en-IN')}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      po.status === 'GRN Verified' || po.status === 'Settled' ? 'bg-emerald-100 text-emerald-800'
                      : po.status === 'Rejected' ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                    }`}>{po.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'visitors' && (
        <div className="space-y-4">
          <form
            onSubmit={async e => {
              e.preventDefault();
              await api.checkInVisitor({ visitor_name: vName, visitor_phone: vPhone, purpose: vPurpose, pass_type: vType });
              setVName(''); setVPhone(''); setVPurpose('');
              await loadAll();
              notify('Visitor gate-pass issued');
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
          >
            <input required placeholder="Visitor / Parent Name" value={vName} onChange={e => setVName(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800" />
            <input required placeholder="Phone Number" value={vPhone} onChange={e => setVPhone(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800" />
            <input required placeholder="Purpose / Student Name" value={vPurpose} onChange={e => setVPurpose(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800" />
            <select value={vType} onChange={e => setVType(e.target.value)} className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 bg-white dark:bg-slate-800">
              <option value="Visitor">Campus Visitor</option>
              <option value="Early Pickup">Student Early Pickup</option>
            </select>
            <button type="submit" className="rounded-xl bg-blue-600 text-white font-bold px-4 py-2 cursor-pointer">Issue Gate-Pass</button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-3">Badge</th>
                  <th className="p-3">Visitor</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Purpose</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visitors.map(v => (
                  <tr key={v.id}>
                    <td className="p-3 font-mono font-bold">{v.badge_no}</td>
                    <td className="p-3 font-semibold">{v.visitor_name} ({v.visitor_phone})</td>
                    <td className="p-3">{v.pass_type}</td>
                    <td className="p-3">{v.purpose}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.status === 'Checked In' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{v.status}</span>
                    </td>
                    <td className="p-3 text-right">
                      {v.status === 'Checked In' && (
                        <button
                          onClick={async () => {
                            await api.checkOutVisitor(v.id);
                            await loadAll();
                            notify(`${v.visitor_name} checked out`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <LogOut className="h-3 w-3" /> Check Out
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <BulkCsvModal
        isOpen={showBulkBooksCsv}
        onClose={() => setShowBulkBooksCsv(false)}
        title="Bulk Import Library Books (CSV)"
        subtitle="Add multiple ISBN titles and shelf locations to the library catalog"
        sampleFilename="edu360_library_books_sample.csv"
        columnsHelp="isbn*, title*, author*, category, shelf_location, total_copies"
        sampleCsv={'isbn,title,author,category,shelf_location,total_copies\n978-0-13-110362-7,The C Programming Language,Kernighan & Ritchie,Computer Science,Rack E-2,6'}
        onSubmitRows={(rows, dryRun) => api.bulkImportLibraryBooks(rows, dryRun)}
        onSuccess={async (cnt) => { await loadAll(); notify(`Imported ${cnt} books into Library.`); }}
      />
    </div>
  );
}
