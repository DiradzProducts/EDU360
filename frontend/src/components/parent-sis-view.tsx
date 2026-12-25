'use client';

import React, { useEffect, useState } from 'react';
import { Bus, Phone, ShieldCheck, UserCheck, MapPin, Shirt } from 'lucide-react';
import { UnifiedSISView } from '@/components/unified-sis-view';
import { Student } from '@/lib/types';
import { api } from '@/lib/api';

interface ParentSisViewProps {
  studentId?: number;
}

interface StudentTransportInfo {
  assigned: boolean;
  route_number?: string;
  route_name?: string;
  vehicle_no?: string;
  vehicle_status?: string;
  live_status?: string;
  eta_mins?: number;
  driver_name?: string;
  driver_phone?: string;
  hmv_license_no?: string;
  police_verified?: boolean;
  attendant_name?: string;
  attendant_phone?: string;
  attendant_verified?: boolean;
  stops?: string[];
}

export function ParentSisView({ studentId = 1 }: ParentSisViewProps) {
  const [transportInfo, setTransportInfo] = useState<StudentTransportInfo | null>(null);
  const [issuedKits, setIssuedKits] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getStudentTransportDetails(studentId).catch(() => null),
      api.getStudentKitIssues(studentId).catch(() => []),
    ]).then(([tRes, kRes]) => {
      if (!active) return;
      if (tRes) setTransportInfo(tRes);
      setIssuedKits(Array.isArray(kRes) ? kRes : []);
    });
    return () => {
      active = false;
    };
  }, [studentId]);

  const isAnanya = studentId === 7;
  const mockStudent: Student = isAnanya ? {
    id: 7,
    name: 'Ananya Sharma',
    roll_no: '8',
    class_name: 'Class 3',
    section: 'A',
    admission_no: 'EDU-2025-119',
    guardian_name: 'Mr. Rajesh Sharma',
    guardian_phone: '+91 98111 00003',
    guardian_email: 'rajesh.sharma@example.com',
    attendance_pct: 98.2,
    bus_route_id: 4,
    academic_average_pct: 96.5,
    status: 'Active'
  } : {
    id: 1,
    name: 'Aarav Sharma',
    roll_no: '14',
    class_name: 'Class 8',
    section: 'B',
    admission_no: 'EDU-2024-082',
    guardian_name: 'Mr. Rajesh Sharma',
    guardian_phone: '+91 98111 00003',
    guardian_email: 'rajesh.sharma@example.com',
    attendance_pct: 94.2,
    bus_route_id: 4,
    academic_average_pct: 88.8,
    status: 'Active'
  };

  return (
    <div className="space-y-6">
      <UnifiedSISView
        studentId={studentId}
        student={mockStudent}
        viewerRole="parent"
      />

      {transportInfo?.assigned && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-bold">
                Assigned School Transport &amp; Safety
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <Bus className="h-4 w-4 text-amber-600" />
                <span>
                  {transportInfo.route_number} · {transportInfo.route_name}
                </span>
                {transportInfo.vehicle_no && (
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs text-slate-700 dark:text-slate-200">
                    {transportInfo.vehicle_no}
                  </span>
                )}
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200/70 dark:border-emerald-800/60 self-start sm:self-auto">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {transportInfo.live_status || transportInfo.vehicle_status || 'On Route'}
              {transportInfo.eta_mins ? ` · ETA ${transportInfo.eta_mins}m` : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Driver Card */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Assigned Bus Driver</div>
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{transportInfo.driver_name || 'Assigned Driver'}</span>
                  {transportInfo.police_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                      <ShieldCheck className="h-3 w-3" /> Police Verified
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  Phone: <b className="text-slate-700 dark:text-slate-300">{transportInfo.driver_phone || 'N/A'}</b>
                  {transportInfo.hmv_license_no ? ` · HMV: ${transportInfo.hmv_license_no}` : ''}
                </div>
              </div>
              {transportInfo.driver_phone && (
                <a
                  href={`tel:${transportInfo.driver_phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Driver
                </a>
              )}
            </div>

            {/* Attendant Card */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bus Attendant / Lady Conductor</div>
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{transportInfo.attendant_name || 'Campus Bus Attendant'}</span>
                  {transportInfo.attendant_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[10px] font-bold">
                      <UserCheck className="h-3 w-3" /> ID Verified
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  Phone: <b className="text-slate-700 dark:text-slate-300">{transportInfo.attendant_phone || 'School Transport Desk'}</b>
                </div>
              </div>
              {transportInfo.attendant_phone && (
                <a
                  href={`tel:${transportInfo.attendant_phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold shrink-0"
                >
                  <Phone className="h-3.5 w-3.5" /> Call
                </a>
              )}
            </div>
          </div>

          {transportInfo.stops && transportInfo.stops.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-amber-600" /> Route Stops:
              </span>
              {transportInfo.stops.map((stop, idx) => (
                <span key={`${stop}-${idx}`} className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  {stop}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 px-2.5 py-0.5 text-[11px] font-bold">
              School Store &amp; Kits
            </span>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <Shirt className="h-4 w-4 text-teal-600" />
              <span>Issued Uniforms &amp; Book Kits ({issuedKits.length})</span>
            </h3>
          </div>
        </div>
        {issuedKits.length === 0 ? (
          <div className="py-4 text-xs text-slate-400">
            No uniforms or textbook bundles issued from the school store yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {issuedKits.map((k) => (
              <div key={k.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{k.quantity}x {k.item_name}</div>
                  <div className="text-[11px] text-slate-500">
                    Variant/Size: <b>{k.size_or_variant}</b> · Issued by {k.issued_by || 'Store Desk'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-slate-900 dark:text-white">₹{Number(k.total_amount || 0).toLocaleString('en-IN')}</div>
                  <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[10px] font-bold">{k.billing_mode}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
