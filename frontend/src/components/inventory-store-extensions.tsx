'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Shirt,
  BookOpen,
  Receipt,
  CheckCircle2,
  Plus,
  Building2,
  Search,
  X,
  Users,
  Wrench,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { InventoryRecord, Student } from '@/lib/types';

interface StoreVendorItem {
  id: number;
  name: string;
  category: string;
  contact_person?: string;
  phone?: string;
  gstin?: string;
  payment_terms?: string;
  status?: string;
}

export function InventoryStoreExtensions({
  inventory,
  onRefreshInventory,
  onToast,
  mode = 'all',
}: {
  inventory: InventoryRecord[];
  onRefreshInventory: () => void;
  onToast: (msg: string) => void;
  mode?: 'uniforms_books' | 'vendors_claims' | 'all';
}) {
  const [students, setStudents] = useState<Student[]>([]);
  const [kitIssues, setKitIssues] = useState<any[]>([]);
  const [expenditures, setExpenditures] = useState<any[]>([]);
  const [vendors, setVendors] = useState<StoreVendorItem[]>([]);

  // Uniforms vs Books toggle + Class-wise filters
  const [kitCategoryFilter, setKitCategoryFilter] = useState<'All' | 'Uniforms' | 'Books/Stationery'>('All');
  const [classFilter, setClassFilter] = useState<string>('All');
  const [sectionFilter, setSectionFilter] = useState<string>('All');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [issueStatusFilter, setIssueStatusFilter] = useState<'All' | 'Issued' | 'Pending'>('All');
  const [bulkIssuing, setBulkIssuing] = useState(false);

  // Add Vendor modal
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    category: 'Uniforms',
    contact_person: '',
    phone: '',
    gstin: '',
    payment_terms: 'Net 15 Days',
  });

  const storeItems = useMemo(() => {
    const base = inventory.filter(
      (i) =>
        i.category === 'Uniforms' ||
        i.category === 'Books/Stationery' ||
        i.category === 'Books' ||
        i.category === 'Sports Gear'
    );
    if (kitCategoryFilter === 'Uniforms') {
      return base.filter((i) => i.category === 'Uniforms');
    }
    if (kitCategoryFilter === 'Books/Stationery') {
      return base.filter((i) => i.category === 'Books/Stationery' || i.category === 'Books');
    }
    return base;
  }, [inventory, kitCategoryFilter]);

  const [kitForm, setKitForm] = useState({
    student_id: 0,
    item_id: 0,
    size_or_variant: 'M (Size 34)',
    quantity: 1,
    billing_mode: 'Add to Student Fee Ledger',
  });

  const [expForm, setExpForm] = useState({
    title: '',
    category: 'Uniforms',
    vendor_name: '',
    invoice_ref: '',
    amount: 12000,
    notes: '',
  });

  const loadAll = async () => {
    const [stds, kits, exps, vends] = await Promise.all([
      api.getStudents(),
      api.getStudentKitIssues(),
      api.getStoreExpenditures(),
      api.getStoreVendors(),
    ]);
    setStudents(Array.isArray(stds) ? stds : []);
    if (stds?.length && !kitForm.student_id) {
      setKitForm((f) => ({ ...f, student_id: stds[0].id }));
    }
    setKitIssues(Array.isArray(kits) ? kits : []);
    setExpenditures(Array.isArray(exps) ? exps : []);
    const vendorList = Array.isArray(vends) ? vends : [];
    setVendors(vendorList);
    if (vendorList.length && !expForm.vendor_name) {
      const uniformVendor = vendorList.find((v) => v.category === 'Uniforms') || vendorList[0];
      setExpForm((f) => ({ ...f, vendor_name: uniformVendor.name }));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (storeItems.length) {
      const currentExists = storeItems.some((i) => i.id === kitForm.item_id);
      if (!currentExists) {
        const first = storeItems[0];
        setKitForm((f) => ({
          ...f,
          item_id: first.id,
          size_or_variant: first.category === 'Uniforms' ? 'M (Size 34)' : 'Class 8 CBSE Bundle',
        }));
      }
    }
  }, [storeItems]);

  const classOptions = useMemo(() => {
    const set = new Set(students.map((s) => s.class_name).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [students]);

  const sectionOptions = useMemo(() => {
    const set = new Set(students.map((s) => s.section).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [students]);

  const kitsByStudent = useMemo(() => {
    const map = new Map<number, any[]>();
    for (const k of kitIssues) {
      const arr = map.get(k.student_id) || [];
      arr.push(k);
      map.set(k.student_id, arr);
    }
    return map;
  }, [kitIssues]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== 'All' && s.class_name !== classFilter) return false;
      if (sectionFilter !== 'All' && s.section !== sectionFilter) return false;
      if (studentSearch) {
        const q = studentSearch.toLowerCase();
        if (
          !s.name.toLowerCase().includes(q) &&
          !(s.admission_no || '').toLowerCase().includes(q) &&
          !(s.roll_no || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      const hasKits = (kitsByStudent.get(s.id)?.length || 0) > 0;
      if (issueStatusFilter === 'Issued' && !hasKits) return false;
      if (issueStatusFilter === 'Pending' && hasKits) return false;
      return true;
    });
  }, [students, classFilter, sectionFilter, studentSearch, issueStatusFilter, kitsByStudent]);

  const handleQuickIssueStudent = async (studentId: number) => {
    const itemId = kitForm.item_id || (storeItems[0] || inventory[0])?.id;
    if (!itemId) {
      onToast('Select a Uniform or Book Kit item first.');
      return;
    }
    try {
      await api.issueStudentKit({
        ...kitForm,
        student_id: studentId,
        item_id: itemId,
      });
      onToast('Kit issued & synced with Fee Ledger ✓');
      onRefreshInventory();
      loadAll();
    } catch (err: any) {
      onToast(err?.message || 'Failed to issue kit');
    }
  };

  const handleBulkIssueClass = async () => {
    const pendingStudents = filteredStudents.filter((s) => (kitsByStudent.get(s.id)?.length || 0) === 0);
    const itemId = kitForm.item_id || (storeItems[0] || inventory[0])?.id;
    if (!itemId || pendingStudents.length === 0) {
      onToast('No pending students in the current filter.');
      return;
    }
    setBulkIssuing(true);
    let successCount = 0;
    for (const s of pendingStudents.slice(0, 15)) {
      try {
        await api.issueStudentKit({
          ...kitForm,
          student_id: s.id,
          item_id: itemId,
        });
        successCount += 1;
      } catch {
        break;
      }
    }
    setBulkIssuing(false);
    onToast(`Issued kits to ${successCount} student(s) in ${classFilter === 'All' ? 'filtered list' : classFilter} ✓`);
    onRefreshInventory();
    loadAll();
  };

  const handleRequestExpenditure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.requestStoreExpenditure(expForm);
      setExpForm((prev) => ({
        ...prev,
        title: '',
        invoice_ref: '',
        amount: 12000,
        notes: '',
      }));
      onToast('Store expenditure submitted for Admin approval ✓');
      loadAll();
    } catch (err: any) {
      onToast(err?.message || 'Failed to submit expenditure');
    }
  };

  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createStoreVendor(vendorForm);
      setShowAddVendor(false);
      setVendorForm({ name: '', category: 'Uniforms', contact_person: '', phone: '', gstin: '', payment_terms: 'Net 15 Days' });
      onToast(`Store Vendor "${created?.name || vendorForm.name}" added ✓`);
      loadAll();
    } catch (err: any) {
      onToast(err?.message || 'Failed to add vendor');
    }
  };

  const uniformsBooksSection = (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Shirt className="h-4 w-4 text-teal-600" />
            <span>Class-Wise Uniforms &amp; Book Kits Distribution</span>
          </h3>
          <p className="text-[11px] text-slate-500">
            Switch between School Uniforms &amp; CBSE Book Bundles, filter by Class &amp; Section, and issue to students
          </p>
        </div>
        <button
          type="button"
          disabled={bulkIssuing}
          onClick={handleBulkIssueClass}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Users className="h-3.5 w-3.5" />
          <span>{bulkIssuing ? 'Issuing Batch...' : 'Bulk Issue Pending in Filter'}</span>
        </button>
      </div>

      {/* Uniform vs Book Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {[
          { id: 'All', label: 'All Store Kits' },
          { id: 'Uniforms', label: 'School Uniforms' },
          { id: 'Books/Stationery', label: 'Books & Stationery' },
        ].map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setKitCategoryFilter(cat.id as 'All' | 'Uniforms' | 'Books/Stationery')}
            className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-colors ${
              kitCategoryFilter === cat.id
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Active Kit Config Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs">
        <select
          value={kitForm.item_id}
          onChange={(e) => {
            const id = Number(e.target.value);
            const found = storeItems.find((i) => i.id === id);
            setKitForm({
              ...kitForm,
              item_id: id,
              size_or_variant: found?.category === 'Uniforms' ? 'M (Size 34)' : 'Standard Class Bundle',
            });
          }}
          className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-bold"
        >
          {storeItems.length === 0 ? (
            <option value={0}>No Uniform / Book items loaded</option>
          ) : (
            storeItems.map((i) => (
              <option key={i.id} value={i.id}>
                [{i.category}] {i.name} ({i.available_stock ?? i.total_stock} avail · ₹{i.unit_cost})
              </option>
            ))
          )}
        </select>
        <input
          required
          placeholder="Size / Variant (e.g. M / Class 8 Set)"
          value={kitForm.size_or_variant}
          onChange={(e) => setKitForm({ ...kitForm, size_or_variant: e.target.value })}
          className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
        />
        <select
          value={kitForm.billing_mode}
          onChange={(e) => setKitForm({ ...kitForm, billing_mode: e.target.value })}
          className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
        >
          <option value="Add to Student Fee Ledger">Add to Fee Ledger</option>
          <option value="Included in Fee">Included in Fee</option>
          <option value="Paid at Counter">Paid at Counter</option>
        </select>
      </div>

      {/* Class / Section / Search Filter Strip */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold"
        >
          {classOptions.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Classes' : c}</option>
          ))}
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold"
        >
          {sectionOptions.map((sec) => (
            <option key={sec} value={sec}>{sec === 'All' ? 'All Sections' : `Section ${sec}`}</option>
          ))}
        </select>
        <select
          value={issueStatusFilter}
          onChange={(e) => setIssueStatusFilter(e.target.value as 'All' | 'Issued' | 'Pending')}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold"
        >
          <option value="All">All Statuses</option>
          <option value="Pending">Pending Kit</option>
          <option value="Issued">Issued ✓</option>
        </select>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search student name, roll no, or admission no..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5"
          />
        </div>
      </div>

      {/* Filtered Student Issuance List */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 max-h-80 overflow-y-auto text-xs">
        {filteredStudents.length === 0 ? (
          <div className="py-8 text-center text-slate-400">No students match the selected class/section filters.</div>
        ) : (
          filteredStudents.map((s) => {
            const issued = kitsByStudent.get(s.id) || [];
            return (
              <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                    <span>{s.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {s.class_name}-{s.section} · Roll #{s.roll_no}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      issued.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {issued.length > 0 ? `${issued.length} Kit(s) Issued ✓` : 'Pending'}
                    </span>
                  </div>
                  {issued.length > 0 && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Last Issued: {issued[0].item_name} ({issued[0].size_or_variant}) · {issued[0].billing_mode}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleQuickIssueStudent(s.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer shrink-0"
                >
                  <BookOpen className="h-3 w-3" /> Issue Kit
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const vendorsClaimsSection = (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Store Vendor Directory */}
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-teal-600" />
                <span>Approved Store Vendors ({vendors.length})</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Separate school store suppliers for Uniforms, Books, Lab Reagents &amp; Smart AV
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddVendor(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Add Vendor
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-80 overflow-y-auto">
            {vendors.map((v) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{v.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {v.category} · {v.contact_person || 'Account Desk'} {v.phone ? `(${v.phone})` : ''}
                  </div>
                  {v.gstin && <div className="text-[10px] font-mono text-slate-400">GSTIN: {v.gstin} · {v.payment_terms}</div>}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                  {v.status || 'Active'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Store Expenditure Requisition (Inventory -> Admin -> Accounts) */}
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="h-4 w-4 text-indigo-600" />
              <span>Store Expenditure Claims (Admin → Accounts)</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Select an approved Store Vendor to request Admin approval; approved bills route to Accounts Coordinator for UTR payment
            </p>
          </div>

          <form onSubmit={handleRequestExpenditure} className="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs">
            <input required placeholder="Expense Title (e.g. Uniform Stitching Batch)" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} className="col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900" />
            <select
              value={expForm.category}
              onChange={(e) => {
                const cat = e.target.value;
                const match = vendors.find((v) => v.category.toLowerCase().includes(cat.split(' ')[0].toLowerCase()));
                setExpForm({ ...expForm, category: cat, vendor_name: match ? match.name : expForm.vendor_name });
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
            >
              <option value="Uniforms">Uniforms</option>
              <option value="Books & Printing">Books &amp; Printing</option>
              <option value="Lab Consumables">Lab Consumables</option>
              <option value="IT & AV">IT &amp; AV</option>
              <option value="Stationery & Sports">Stationery &amp; Sports</option>
            </select>
            {vendors.length > 0 ? (
              <select
                value={expForm.vendor_name}
                onChange={(e) => setExpForm({ ...expForm, vendor_name: e.target.value })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-bold"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.name}>{v.name}</option>
                ))}
              </select>
            ) : (
              <input required placeholder="Vendor / Publisher / Tailor" value={expForm.vendor_name} onChange={(e) => setExpForm({ ...expForm, vendor_name: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900" />
            )}
            <input placeholder="Invoice Ref (optional)" value={expForm.invoice_ref} onChange={(e) => setExpForm({ ...expForm, invoice_ref: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-mono" />
            <input type="number" min={1} required placeholder="Amount (₹)" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-bold" />
            <button type="submit" className="col-span-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Submit Bill for Admin Approval
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-52 overflow-y-auto">
            {expenditures.length === 0 ? (
              <div className="py-6 text-center text-slate-400">No store expenditure requests submitted yet.</div>
            ) : (
              expenditures.map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{e.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {e.vendor_name} · {e.category} {e.settlement_ref ? `· Ref: ${e.settlement_ref}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold">₹{Number(e.amount || 0).toLocaleString()}</div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      e.status === 'Settled' ? 'bg-emerald-100 text-emerald-800'
                      : e.status === 'Approved for Settlement' ? 'bg-blue-100 text-blue-800'
                      : e.status === 'Rejected' ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                    }`}>
                      {e.status === 'Settled' && <CheckCircle2 className="h-2.5 w-2.5" />}
                      {e.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Add Store Vendor Modal */}
      {showAddVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Register Store Vendor</h3>
              <button type="button" onClick={() => setShowAddVendor(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddVendor} className="space-y-3">
              <input required placeholder="Vendor / Supplier Name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800" />
              <select value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800 font-bold">
                <option value="Uniforms">Uniforms &amp; Textiles</option>
                <option value="Books & Stationery">Books &amp; Stationery</option>
                <option value="Lab Consumables">Lab Consumables</option>
                <option value="IT & AV">IT &amp; Smart AV</option>
                <option value="Sports">Sports Gear</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Contact Person" value={vendorForm.contact_person} onChange={(e) => setVendorForm({ ...vendorForm, contact_person: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800" />
                <input placeholder="Phone (+91 ...)" value={vendorForm.phone} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="GSTIN (Optional)" value={vendorForm.gstin} onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800 font-mono" />
                <input placeholder="Payment Terms" value={vendorForm.payment_terms} onChange={(e) => setVendorForm({ ...vendorForm, payment_terms: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer">
                Save Store Vendor
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );

  if (mode === 'uniforms_books') return uniformsBooksSection;
  if (mode === 'vendors_claims') return vendorsClaimsSection;

  return (
    <div className="space-y-6">
      {uniformsBooksSection}
      {vendorsClaimsSection}
    </div>
  );
}

export function TeacherEquipmentRequestsQueue({
  viewerRole,
  onToast,
  onRefresh,
  onCreatePoFromRequest,
}: {
  viewerRole: 'inventory_coordinator' | 'admin';
  onToast: (msg: string) => void;
  onRefresh?: () => void;
  onCreatePoFromRequest?: (req: { id: number; item_id?: number | null; item_name: string; quantity: number; [key: string]: any }) => void;
}) {
  const [requests, setRequests] = useState<any[]>([]);

  const load = async () => {
    const res = await api.getTeacherEquipmentRequests();
    setRequests(Array.isArray(res) ? res : []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAction = async (id: number, action: 'issue' | 'escalate_admin' | 'admin_approve' | 'reject') => {
    try {
      await api.actOnTeacherEquipmentRequest(id, action);
      onToast(
        action === 'issue'
          ? 'Issued from store stock & Teacher notified ✓'
          : action === 'escalate_admin'
          ? 'Escalated to Admin for procurement approval ✓'
          : action === 'admin_approve'
          ? 'Approved by Principal & routed back to Store Lead ✓'
          : 'Request declined & Teacher notified'
      );
      load();
      onRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Action failed');
    }
  };

  const visibleRequests =
    viewerRole === 'admin'
      ? requests.filter((r) => r.status === 'Escalated to Admin' || r.status === 'Approved by Admin')
      : requests;

  return (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-600" />
            <span>
              {viewerRole === 'admin'
                ? 'Escalated Teacher Equipment Requests (Principal Approval)'
                : `Teacher Equipment & Lab Requests (${requests.length})`}
            </span>
          </h3>
          <p className="text-[11px] text-slate-500">
            {viewerRole === 'admin'
              ? 'High-value or out-of-stock teacher equipment requests escalated by Inventory Coordinator'
              : 'Issue directly from store stock or escalate out-of-stock/capital requests to Admin'}
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {visibleRequests.length === 0 ? (
          <div className="py-6 text-center text-slate-400">
            {viewerRole === 'admin' ? 'No escalated teacher equipment requests pending.' : 'No teacher equipment requests yet.'}
          </div>
        ) : (
          visibleRequests.map((r) => (
            <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span>{r.quantity}x {r.item_name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    r.status === 'Issued to Teacher' || r.status === 'Approved by Admin'
                      ? 'bg-emerald-100 text-emerald-800'
                      : r.status === 'Escalated to Admin'
                      ? 'bg-rose-100 text-rose-800'
                      : r.status === 'Rejected'
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {r.status}
                  </span>
                  {r.urgency === 'Urgent' && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold">Urgent</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Requested by <b>{r.teacher_name}</b> ({r.department}) {r.needed_by ? `· Needed by ${r.needed_by}` : ''}
                  {r.purpose ? ` · ${r.purpose}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {viewerRole === 'inventory_coordinator' && (r.status === 'Pending Store Review' || r.status === 'Approved by Admin') && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(r.id, 'issue')}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                    >
                      Issue from Stock
                    </button>
                    {r.status === 'Approved by Admin' && onCreatePoFromRequest && (
                      <button
                        type="button"
                        onClick={() => onCreatePoFromRequest(r)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
                      >
                        + Create PO
                      </button>
                    )}
                    {r.status === 'Pending Store Review' && (
                      <button
                        type="button"
                        onClick={() => handleAction(r.id, 'escalate_admin')}
                        className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 font-bold cursor-pointer"
                      >
                        Escalate to Admin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAction(r.id, 'reject')}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-bold cursor-pointer"
                    >
                      Decline
                    </button>
                  </>
                )}
                {viewerRole === 'admin' && r.status === 'Escalated to Admin' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(r.id, 'admin_approve')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(r.id, 'reject')}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function TeacherEquipmentRequestPanel({
  teacherName,
  onToast,
}: {
  teacherName: string;
  onToast?: (msg: string) => void;
}) {
  const [catalog, setCatalog] = useState<Array<{ id: number; name: string; category: string; available_stock: number; unit_of_measure: string }>>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [itemId, setItemId] = useState<number>(0);
  const [customName, setCustomName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [urgency, setUrgency] = useState('Normal');
  const [purpose, setPurpose] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [cat, reqs] = await Promise.all([
      api.getInventoryCatalogForTeacher(),
      api.getTeacherEquipmentRequests(teacherName),
    ]);
    const list = Array.isArray(cat) ? cat : [];
    setCatalog(list);
    if (list.length && !itemId) setItemId(list[0].id);
    setRequests(Array.isArray(reqs) ? reqs : []);
  };

  useEffect(() => {
    load();
  }, [teacherName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selected = catalog.find((c) => c.id === itemId);
    const itemName = customName.trim() || selected?.name;
    if (!itemName) return;
    try {
      await api.createTeacherEquipmentRequest({
        teacher_name: teacherName,
        department: selected?.category || 'Classroom / Lab',
        item_id: customName.trim() ? undefined : selected?.id,
        item_name: itemName,
        quantity,
        urgency,
        purpose: purpose.trim() || undefined,
      });
      setCustomName('');
      setPurpose('');
      setMsg('Equipment request sent to Inventory Coordinator ✓');
      onToast?.('Equipment request sent to Inventory Coordinator ✓');
      load();
    } catch (err: any) {
      setMsg(err?.message || 'Failed to submit request');
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div>
        <span className="rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 px-2.5 py-0.5 text-[11px] font-bold">
          Store &amp; Lab Requisition
        </span>
        <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
          <Wrench className="h-4 w-4 text-teal-600" />
          <span>Request Lab Reagents, Tablets or Classroom Equipment</span>
        </h3>
        <p className="text-[11px] text-slate-500">
          Requests go directly to the Inventory Coordinator (who can issue from stock or escalate to Admin for purchase)
        </p>
      </div>

      {msg && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">{msg}</div>}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
        <select
          value={itemId}
          onChange={(e) => setItemId(Number(e.target.value))}
          className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800 font-bold"
        >
          {catalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.available_stock} {c.unit_of_measure} avail)
            </option>
          ))}
        </select>
        <input
          placeholder="Or custom item name..."
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800"
        />
        <div className="flex gap-2">
          <input
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="w-16 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800 font-bold"
          />
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800"
          >
            <option value="Normal">Normal</option>
            <option value="Urgent">Urgent</option>
          </select>
        </div>
        <input
          placeholder="Purpose / Class & Date needed (e.g. Class 9-A Physics Practical)"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          className="sm:col-span-3 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800"
        />
        <button type="submit" className="py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5">
          <Send className="h-3.5 w-3.5" /> Request Item
        </button>
      </form>

      {requests.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {requests.map((r) => (
            <div key={r.id} className="py-2 flex items-center justify-between gap-2">
              <span><b>{r.quantity}x {r.item_name}</b> {r.purpose ? `· ${r.purpose}` : ''}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                r.status === 'Issued to Teacher' || r.status === 'Approved by Admin' ? 'bg-emerald-100 text-emerald-800'
                : r.status === 'Escalated to Admin' ? 'bg-rose-100 text-rose-800'
                : 'bg-amber-100 text-amber-800'
              }`}>
                {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
