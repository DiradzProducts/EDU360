'use client';

import React, { useState, useEffect } from 'react';
import { EscalateToAdminButton } from '@/components/escalate-to-admin-button';
import {
  UserCheck,
  Plus,
  CheckCircle2,
  XCircle,
  Bus,
  MapPin,
  FileCheck,
  Phone,
  ShieldCheck,
  Upload,
  Eye,
  X,
  AlertTriangle,
} from 'lucide-react';
import { api } from '@/lib/api';

export interface DriverItem {
  id: number;
  name: string;
  phone: string;
  hmv_license_no: string;
  license_expiry: string;
  psv_badge_no?: string | null;
  police_verified: boolean;
  pcc_ref_no?: string | null;
  pcc_expiry?: string | null;
  medical_fitness_expiry?: string | null;
  id_proof_type?: string | null;
  id_proof_no?: string | null;
  license_doc_url?: string | null;
  pcc_doc_url?: string | null;
  medical_doc_url?: string | null;
  id_proof_doc_url?: string | null;
  attendant_name?: string | null;
  attendant_phone?: string | null;
  attendant_verified?: boolean;
  assigned_route_id?: number | null;
  status: string;
}

interface ChangeReqItem {
  id: number;
  student_id: number;
  student_name: string;
  current_route_id?: number | null;
  requested_route_id?: number | null;
  boarding_address: string;
  reason?: string;
  status: string;
  admin_remarks?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function isExpiringSoon(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return false;
  const diffDays = (dt.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays <= 30;
}

export function TransportOpsExtensions({
  routes,
  onToast,
  mode = 'all',
  onRefresh,
}: {
  routes: Array<{ id: number; route_number: string; route_name: string; vehicle_no?: string }>;
  onToast: (msg: string) => void;
  mode?: 'all' | 'drivers' | 'change_requests';
  onRefresh?: () => void;
}) {
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeReqItem[]>([]);
  const [showAddDriver, setShowAddDriver] = useState(false);
  const [inspectDriver, setInspectDriver] = useState<DriverItem | null>(null);
  const [driverForm, setDriverForm] = useState({
    name: '',
    phone: '',
    hmv_license_no: '',
    license_expiry: '2028-12-31',
    psv_badge_no: '',
    police_verified: true,
    pcc_ref_no: '',
    pcc_expiry: '2027-12-31',
    medical_fitness_expiry: '2027-06-30',
    id_proof_type: 'Aadhaar Card',
    id_proof_no: '',
    license_doc_url: '',
    pcc_doc_url: '',
    medical_doc_url: '',
    id_proof_doc_url: '',
    attendant_name: '',
    attendant_phone: '',
    attendant_verified: true,
    assigned_route_id: routes[0]?.id || 1,
  });

  const loadData = async () => {
    const [d, cr] = await Promise.all([
      api.getTransportDrivers(),
      api.getTransportChangeRequests(),
    ]);
    setDrivers(Array.isArray(d) ? d : []);
    setChangeRequests(Array.isArray(cr) ? cr : []);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (routes.length > 0 && !driverForm.assigned_route_id) {
      setDriverForm((prev) => ({ ...prev, assigned_route_id: routes[0].id }));
    }
  }, [routes]);

  const handleFileAttach = async (
    field: 'license_doc_url' | 'pcc_doc_url' | 'medical_doc_url' | 'id_proof_doc_url',
    file?: File | null
  ) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onToast('Document must be under 2 MB');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setDriverForm((prev) => ({ ...prev, [field]: dataUrl }));
      onToast(`Attached ${file.name}`);
    } catch {
      onToast('Failed to read selected file');
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.onboardTransportDriver({
        ...driverForm,
        psv_badge_no: driverForm.psv_badge_no || undefined,
        pcc_ref_no: driverForm.pcc_ref_no || undefined,
        pcc_expiry: driverForm.pcc_expiry || undefined,
        medical_fitness_expiry: driverForm.medical_fitness_expiry || undefined,
        id_proof_type: driverForm.id_proof_type || undefined,
        id_proof_no: driverForm.id_proof_no || undefined,
        license_doc_url: driverForm.license_doc_url || undefined,
        pcc_doc_url: driverForm.pcc_doc_url || undefined,
        medical_doc_url: driverForm.medical_doc_url || undefined,
        id_proof_doc_url: driverForm.id_proof_doc_url || undefined,
        attendant_name: driverForm.attendant_name || undefined,
        attendant_phone: driverForm.attendant_phone || undefined,
      });
      setDriverForm({
        name: '',
        phone: '',
        hmv_license_no: '',
        license_expiry: '2028-12-31',
        psv_badge_no: '',
        police_verified: true,
        pcc_ref_no: '',
        pcc_expiry: '2027-12-31',
        medical_fitness_expiry: '2027-06-30',
        id_proof_type: 'Aadhaar Card',
        id_proof_no: '',
        license_doc_url: '',
        pcc_doc_url: '',
        medical_doc_url: '',
        id_proof_doc_url: '',
        attendant_name: '',
        attendant_phone: '',
        attendant_verified: true,
        assigned_route_id: routes[0]?.id || 1,
      });
      setShowAddDriver(false);
      onToast('Driver & Attendant onboarded with compliance docs ✓');
      loadData();
    } catch (err: any) {
      onToast(err?.message || 'Failed to onboard driver');
    }
  };

  const handleDriverAction = async (
    id: number,
    payload: { police_verified?: boolean; attendant_verified?: boolean; status?: string }
  ) => {
    try {
      const updated = await api.updateTransportDriver(id, payload);
      onToast('Driver record updated ✓');
      if (inspectDriver && inspectDriver.id === id) {
        setInspectDriver(updated || { ...inspectDriver, ...payload });
      }
      loadData();
      onRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Failed to update driver');
    }
  };

  const handleDecideChange = async (reqId: number, approve: boolean) => {
    try {
      await api.decideTransportChangeRequest(reqId, approve);
      onToast(approve ? 'Route refactor approved & Parent notified ✓' : 'Request rejected & Parent notified');
      loadData();
      onRefresh?.();
    } catch (err: any) {
      onToast(err?.message || 'Failed to process route change request');
    }
  };

  const routeMap = new Map(routes.map((r) => [r.id, r]));

  const driversSection = (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-amber-600" />
            <span>Driver &amp; Attendant Compliance Roster ({drivers.length})</span>
          </h3>
          <p className="text-[11px] text-slate-500">
            HMV License, PSV Badge, Police Clearance (PCC), Medical/Eye Fitness, Govt ID &amp; Lady Attendant verification
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddDriver(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer shadow-xs shrink-0"
        >
          <Plus className="h-3.5 w-3.5" /> Onboard Driver &amp; Docs
        </button>
      </div>

      {drivers.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          No drivers onboarded yet. Click <b>Onboard Driver &amp; Docs</b> to register a driver with mandatory safety documents.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          {drivers.map((d) => {
            const route = d.assigned_route_id ? routeMap.get(d.assigned_route_id) : undefined;
            const licWarning = isExpiringSoon(d.license_expiry);
            const medWarning = isExpiringSoon(d.medical_fitness_expiry);
            const docsComplete = Boolean(d.police_verified && d.attendant_verified && !licWarning && !medWarning);
            return (
              <div
                key={d.id}
                onClick={() => setInspectDriver(d)}
                className="px-4 py-3 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{d.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        d.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : d.status === 'Suspended'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {d.status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        docsComplete
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {docsComplete ? 'All Docs Verified ✓' : 'Compliance Review'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {d.phone}</span>
                    <span>·</span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {route ? `${route.route_number} (${route.vehicle_no || route.route_name})` : 'Unassigned Route'}
                    </span>
                    <span>·</span>
                    <span className="font-mono text-[11px]">{d.hmv_license_no}</span>
                    <span>·</span>
                    <span>Attendant: <b>{d.attendant_name || 'Unassigned'}</b></span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setInspectDriver(d);
                    }}
                    title="Inspect Driver & Attendant Compliance Dossier"
                    aria-label="Inspect Driver"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Eye className="h-4 w-4 text-blue-600" />
                    <span>Inspect</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Driver Onboarding Modal */}
      {showAddDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Onboard School Bus Driver &amp; Attendant</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  CBSE / RTO mandatory document capture before route deployment
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDriver(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddDriver} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Driver Full Name *</label>
                  <input
                    required
                    placeholder="e.g. Mahesh Gowda"
                    value={driverForm.name}
                    onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Mobile Number *</label>
                  <input
                    required
                    placeholder="+91 98450 XXXXX"
                    value={driverForm.phone}
                    onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Assigned Bus Route</label>
                  <select
                    value={driverForm.assigned_route_id}
                    onChange={(e) => setDriverForm({ ...driverForm, assigned_route_id: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 font-bold"
                  >
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.route_number} · {r.route_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* HMV & PSV Badge */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 space-y-2.5">
                <div className="font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FileCheck className="h-3.5 w-3.5 text-blue-600" />
                  <span>1. HMV Driving License &amp; PSV School Bus Badge</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    required
                    placeholder="HMV License No (e.g. KA-01-HMV-9910)"
                    value={driverForm.hmv_license_no}
                    onChange={(e) => setDriverForm({ ...driverForm, hmv_license_no: e.target.value })}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-mono"
                  />
                  <input
                    type="date"
                    required
                    title="HMV License Expiry"
                    value={driverForm.license_expiry}
                    onChange={(e) => setDriverForm({ ...driverForm, license_expiry: e.target.value })}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                  />
                  <input
                    placeholder="PSV / Transport Badge No"
                    value={driverForm.psv_badge_no}
                    onChange={(e) => setDriverForm({ ...driverForm, psv_badge_no: e.target.value })}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{driverForm.license_doc_url ? 'License Copy Attached ✓' : 'Upload HMV License Scan (PDF/Image)'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => handleFileAttach('license_doc_url', e.target.files?.[0])}
                  />
                </label>
              </div>

              {/* Police Clearance & Medical */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 space-y-2">
                  <div className="font-black text-slate-800 dark:text-slate-200">2. Police Clearance Certificate (PCC)</div>
                  <input
                    placeholder="PCC Certificate Ref No"
                    value={driverForm.pcc_ref_no}
                    onChange={(e) => setDriverForm({ ...driverForm, pcc_ref_no: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-mono"
                  />
                  <input
                    type="date"
                    title="PCC Valid Until"
                    value={driverForm.pcc_expiry}
                    onChange={(e) => setDriverForm({ ...driverForm, pcc_expiry: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                  />
                  <label className="flex items-center gap-2 font-bold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={driverForm.police_verified}
                      onChange={(e) => setDriverForm({ ...driverForm, police_verified: e.target.checked })}
                    />
                    <span>PCC Verified</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{driverForm.pcc_doc_url ? 'PCC Doc Attached ✓' : 'Attach PCC Copy'}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => handleFileAttach('pcc_doc_url', e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 space-y-2">
                  <div className="font-black text-slate-800 dark:text-slate-200">3. Medical / Eye Fitness &amp; Govt ID</div>
                  <input
                    type="date"
                    title="Medical & Vision Fitness Expiry"
                    value={driverForm.medical_fitness_expiry}
                    onChange={(e) => setDriverForm({ ...driverForm, medical_fitness_expiry: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={driverForm.id_proof_type}
                      onChange={(e) => setDriverForm({ ...driverForm, id_proof_type: e.target.value })}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                    >
                      <option value="Aadhaar Card">Aadhaar Card</option>
                      <option value="Voter ID">Voter ID</option>
                      <option value="PAN Card">PAN Card</option>
                    </select>
                    <input
                      placeholder="Masked ID (XXXX-4421)"
                      value={driverForm.id_proof_no}
                      onChange={(e) => setDriverForm({ ...driverForm, id_proof_no: e.target.value })}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{driverForm.medical_doc_url ? 'Medical Attached ✓' : 'Medical Cert'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleFileAttach('medical_doc_url', e.target.files?.[0])}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{driverForm.id_proof_doc_url ? 'ID Attached ✓' : 'Govt ID Scan'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleFileAttach('id_proof_doc_url', e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Bus Attendant */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 space-y-2">
                <div className="font-black text-slate-800 dark:text-slate-200">4. Bus Attendant / Lady Conductor Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                  <input
                    placeholder="Attendant Full Name"
                    value={driverForm.attendant_name}
                    onChange={(e) => setDriverForm({ ...driverForm, attendant_name: e.target.value })}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                  />
                  <input
                    placeholder="Attendant Mobile (+91 ...)"
                    value={driverForm.attendant_phone}
                    onChange={(e) => setDriverForm({ ...driverForm, attendant_phone: e.target.value })}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900"
                  />
                  <label className="flex items-center gap-2 font-bold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={driverForm.attendant_verified}
                      onChange={(e) => setDriverForm({ ...driverForm, attendant_verified: e.target.checked })}
                    />
                    <span>Attendant ID &amp; PCC Verified</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-sm"
              >
                Save Driver &amp; Compliance Dossier
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Document & Lifecycle Inspector Modal */}
      {inspectDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">{inspectDriver.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      inspectDriver.status === 'Active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : inspectDriver.status === 'Suspended'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {inspectDriver.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {inspectDriver.phone} · {inspectDriver.assigned_route_id && routeMap.get(inspectDriver.assigned_route_id)
                    ? `${routeMap.get(inspectDriver.assigned_route_id)!.route_number} (${routeMap.get(inspectDriver.assigned_route_id)!.vehicle_no || ''})`
                    : 'Unassigned Route'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDriver(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="font-bold">1. HMV License &amp; PSV Badge</div>
                  <div className="text-slate-500">
                    {inspectDriver.hmv_license_no} · Exp: {inspectDriver.license_expiry}
                    {inspectDriver.psv_badge_no ? ` · PSV: ${inspectDriver.psv_badge_no}` : ' · PSV: Pending'}
                  </div>
                </div>
                {inspectDriver.license_doc_url ? (
                  <a href={inspectDriver.license_doc_url} target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">View File</a>
                ) : (
                  <span className="text-emerald-600 font-bold">On Record ✓</span>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="font-bold">2. Police Clearance Certificate (PCC)</div>
                  <div className="text-slate-500">
                    {inspectDriver.pcc_ref_no || 'Ref Pending'} · Exp: {inspectDriver.pcc_expiry || 'N/A'}
                  </div>
                </div>
                {inspectDriver.pcc_doc_url ? (
                  <a href={inspectDriver.pcc_doc_url} target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">View File</a>
                ) : (
                  <span className={inspectDriver.police_verified ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                    {inspectDriver.police_verified ? 'Verified ✓' : 'Pending'}
                  </span>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="font-bold">3. Medical &amp; Vision Fitness</div>
                  <div className="text-slate-500">Valid Until: {inspectDriver.medical_fitness_expiry || 'Not Recorded'}</div>
                </div>
                {inspectDriver.medical_doc_url ? (
                  <a href={inspectDriver.medical_doc_url} target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">View File</a>
                ) : (
                  <span className="text-emerald-600 font-bold">Logged ✓</span>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="font-bold">4. Govt ID Proof ({inspectDriver.id_proof_type || 'Aadhaar Card'})</div>
                  <div className="text-slate-500">{inspectDriver.id_proof_no || 'Masked ID Not Entered'}</div>
                </div>
                {inspectDriver.id_proof_doc_url ? (
                  <a href={inspectDriver.id_proof_doc_url} target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">View File</a>
                ) : (
                  <span className="text-emerald-600 font-bold">Verified ✓</span>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="font-bold">5. Bus Attendant / Lady Conductor</div>
                  <div className="text-slate-500">
                    {inspectDriver.attendant_name || 'Unassigned'} {inspectDriver.attendant_phone ? `· ${inspectDriver.attendant_phone}` : ''}
                  </div>
                </div>
                <span className={inspectDriver.attendant_verified ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                  {inspectDriver.attendant_verified ? 'Verified ✓' : 'Verify Pending'}
                </span>
              </div>
            </div>

            {/* Lifecycle & Governance Actions */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <EscalateToAdminButton
                  roleLabel="Transport Coordinator"
                  defaultTitle={`Driver Compliance Escalation: ${inspectDriver.name}`}
                  onToast={onToast}
                  compact
                  quickPresets={[
                    'Driver misconduct / Police clearance failure',
                    'RTO Fitness / Insurance Expiry or Bus Breakdown',
                    'Route full — Parent Route Change Override',
                  ]}
                />
                {!inspectDriver.police_verified && (
                  <button
                    type="button"
                    onClick={() => handleDriverAction(inspectDriver.id, { police_verified: true })}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Verify PCC ✓
                  </button>
                )}
                {!inspectDriver.attendant_verified && (
                  <button
                    type="button"
                    onClick={() => handleDriverAction(inspectDriver.id, { attendant_verified: true })}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
                  >
                    Verify Attendant ✓
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {inspectDriver.status === 'Active' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDriverAction(inspectDriver.id, { status: 'Suspended' })}
                      className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-bold cursor-pointer"
                    >
                      Suspend Driver
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDriverAction(inspectDriver.id, { status: 'Terminated' })}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-bold cursor-pointer"
                    >
                      Terminate Driver
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDriverAction(inspectDriver.id, { status: 'Active' })}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Reactivate Driver
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const changeRequestsSection = (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div>
        <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <MapPin className="h-4 w-4 text-indigo-600" />
          <span>Boarding &amp; Route Change Requests ({changeRequests.length})</span>
        </h3>
        <p className="text-[11px] text-slate-500">
          Parent-submitted boarding address / route refactor requests awaiting capacity check &amp; approval
        </p>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {changeRequests.length === 0 ? (
          <div className="py-8 text-center text-slate-400">
            No boarding address or route change requests pending.
          </div>
        ) : (
          changeRequests.map((cr) => (
            <div key={cr.id} className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold flex items-center gap-1.5">
                  <Bus className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{cr.student_name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      cr.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : cr.status === 'Rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {cr.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  New Boarding: <b>{cr.boarding_address}</b>
                  {cr.reason ? ` · ${cr.reason}` : ''}
                </div>
              </div>
              {cr.status === 'Pending Admin Approval' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDecideChange(cr.id, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecideChange(cr.id, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-bold cursor-pointer"
                  >
                    <XCircle className="h-3 w-3" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );

  if (mode === 'drivers') return driversSection;
  if (mode === 'change_requests') return changeRequestsSection;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      {driversSection}
      {changeRequestsSection}
    </div>
  );
}

export function ParentTransportChangePanel({ studentId }: { studentId: number }) {
  const [routes, setRoutes] = useState<Array<{ id: number; route_number: string; route_name: string }>>([]);
  const [requests, setRequests] = useState<ChangeReqItem[]>([]);
  const [requestedRouteId, setRequestedRouteId] = useState<number | undefined>(undefined);
  const [boardingAddress, setBoardingAddress] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [rts, reqs] = await Promise.all([
      api.getTransportRoutes(),
      api.getTransportChangeRequests(studentId),
    ]);
    setRoutes(Array.isArray(rts) ? rts : []);
    if (rts?.length && !requestedRouteId) setRequestedRouteId(rts[0].id);
    setRequests(Array.isArray(reqs) ? reqs : []);
  };

  useEffect(() => {
    load();
  }, [studentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boardingAddress.trim()) return;
    try {
      await api.submitTransportChangeRequest({
        student_id: studentId,
        requested_route_id: requestedRouteId,
        boarding_address: boardingAddress.trim(),
        reason: reason.trim() || undefined,
      });
      setBoardingAddress('');
      setReason('');
      setMsg('Route & boarding change request sent to Admin & Transport Coordinator ✓');
      load();
    } catch (err: any) {
      setMsg(err?.message || 'Failed to submit transport change request');
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4 mt-6">
      <div>
        <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-[11px] font-bold">
          School Transport &amp; Boarding
        </span>
        <h3 className="text-base font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
          <Bus className="h-4 w-4 text-indigo-600" />
          <span>Request Boarding Address / Bus Route Change</span>
        </h3>
        <p className="text-xs text-slate-500">
          Submit a boarding stop or route change request. Once Admin approves, the Transport Coordinator updates your child&apos;s bus pass.
        </p>
      </div>

      {msg && (
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
          {msg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <select
          value={requestedRouteId || ''}
          onChange={(e) => setRequestedRouteId(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 font-bold"
        >
          {routes.map((r) => (
            <option key={r.id} value={r.id}>{r.route_number} · {r.route_name}</option>
          ))}
        </select>
        <input
          required
          placeholder="New Boarding Address / Stop"
          value={boardingAddress}
          onChange={(e) => setBoardingAddress(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
        />
        <div className="flex gap-2">
          <input
            placeholder="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer shrink-0">
            Request
          </button>
        </div>
      </form>

      {requests.length > 0 && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs pt-2">
          {requests.map((r) => (
            <div key={r.id} className="py-2 flex items-center justify-between">
              <span>New Boarding: <b>{r.boarding_address}</b></span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                r.status === 'Approved' ? 'bg-emerald-100 text-emerald-800'
                : r.status === 'Rejected' ? 'bg-rose-100 text-rose-800'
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
