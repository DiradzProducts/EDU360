'use client';
import { Footer } from '@/components/footer';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  ArrowLeft,
  Key,
  Phone,
  Mail,
  Copy,
  Check,
  Calendar,
  Flame,
  Sun,
  Snowflake,
  Zap,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
  ShieldCheck,
  ChevronRight,
  User,
  GraduationCap,
  Building2,
  Sparkles,
  X,
  Send,
  History,
  MessageSquare,
  ExternalLink,
  Plus,
  UserX,
  RotateCcw,
  Upload,
  Paperclip,
  MapPin
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '@/lib/api';
import { AdmissionEnquiry, AdmissionFollowup } from '@/lib/types';
import { ConfirmEnrollmentModal } from '@/components/admissions/confirm-enrollment-modal';
import { EscalateToAdminButton } from '@/components/escalate-to-admin-button';

interface LeadDossierViewProps {
  enquiryId: number;
  backUrl: string;
  role: 'admissions_coordinator' | 'admin';
}

interface ParsedCallLog {
  id: string;
  timestamp: string;
  outcome: string;
  note: string;
}

export function LeadDossierView({ enquiryId, backUrl, role }: LeadDossierViewProps) {
  const router = useRouter();
  const [enquiry, setEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);

  // Schedule Follow-up & Call Analysis State
  const [dossierActionMode, setDossierActionMode] = useState<'idle' | 'schedule' | 'done' | 'analysis'>('idle');
  const [scheduleDate, setScheduleDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [scheduleTime, setScheduleTime] = useState<string>('11:00');
  const [scheduleNote, setScheduleNote] = useState<string>('');
  const [isScheduling, setIsScheduling] = useState<boolean>(false);
  const [leadFollowups, setLeadFollowups] = useState<AdmissionFollowup[]>([]);
  const [completingFollowupId, setCompletingFollowupId] = useState<number | null>(null);

  // Quick Call Analysis Form State (After clicking Done)
  const [callOutcome, setCallOutcome] = useState<'Active' | 'Passive'>('Active');
  const [callNote, setCallNote] = useState<string>('');
  const [callNextDate, setCallNextDate] = useState<string>('');
  const [callNextTime, setCallNextTime] = useState<string>('11:00');
  const [isSubmittingLog, setIsSubmittingLog] = useState<boolean>(false);

  // Drop Lead Modal State
  const [showDropModal, setShowDropModal] = useState<boolean>(false);
  const [standaloneDropReason, setStandaloneDropReason] = useState<string>('Fee Structure High');
  const [standaloneDropNote, setStandaloneDropNote] = useState<string>('');
  const [isDropping, setIsDropping] = useState<boolean>(false);

  // Conversion / Enrollment Modal State
  const [showEnrollModal, setShowEnrollModal] = useState<boolean>(false);
  const [showCredentialsModal, setShowCredentialsModal] = useState<boolean>(false);
  const [enrolmentCredentials, setEnrolmentCredentials] = useState<any>(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadEnquiry = async () => {
    setLoading(true);
    try {
      const [data, fuList] = await Promise.all([
        api.getEnquiryById(enquiryId),
        api.getAdmissionFollowups(enquiryId),
      ]);
      setLeadFollowups(Array.isArray(fuList) ? fuList : []);
      if (data) {
        setEnquiry(data);
        if (data.stage === 'converted') {
          try {
            const credsRes = await api.getEnquiryCredentials(enquiryId);
            if (credsRes && credsRes.credentials) {
              setEnrolmentCredentials(credsRes.credentials);
            }
          } catch (e) {
            console.error('Failed to load credentials:', e);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load lead dossier:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEnquiry();
  }, [enquiryId]);

  // Lock body background scrolling when either modal is active
  useEffect(() => {
    if (showEnrollModal || showDropModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [showEnrollModal, showDropModal]);

  // Copy Phone Number
  const handleCopyPhone = () => {
    if (!enquiry?.phone) return;
    navigator.clipboard.writeText(enquiry.phone);
    setCopiedPhone(true);
    triggerToast(`Phone ${enquiry.phone} copied to clipboard!`);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  // Lead Status Toggle: Passive (cold) <-> Active (warm)
  const handleCycleTemperature = async () => {
    if (!enquiry) return;
    const isPassive = enquiry.lead_temperature === 'cold';
    const nextTemp: 'warm' | 'cold' = isPassive ? 'warm' : 'cold';
    const nextLabel = nextTemp === 'cold' ? 'Passive' : 'Active';

    try {
      await api.updateEnquiryTemperature(enquiry.id, nextTemp);
      setEnquiry((prev: AdmissionEnquiry | null) => prev ? { ...prev, lead_temperature: nextTemp } : null);
      triggerToast(`Lead status updated to ${nextLabel}`);
    } catch (err) {
      console.error('Failed to update lead status:', err);
      triggerToast('Failed to update lead status.');
    }
  };

  // Schedule Follow-up (Date + Time)
  const handleScheduleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry || !scheduleDate) return;
    setIsScheduling(true);
    try {
      await api.createAdmissionFollowup(enquiry.id, {
        scheduled_date: scheduleDate,
        scheduled_time: scheduleTime || '11:00',
        reminder_note: scheduleNote.trim() || undefined,
      });
      setScheduleNote('');
      setDossierActionMode('idle');
      await loadEnquiry();
      triggerToast(`Follow-up scheduled for ${scheduleDate} ${scheduleTime || '11:00'}.`);
    } catch (err) {
      console.error('Failed to schedule follow-up:', err);
      triggerToast('Failed to schedule follow-up.');
    } finally {
      setIsScheduling(false);
    }
  };

  // Submit Call Analysis Log (After clicking Done -> Active / Passive ONLY)
  const handleAddCallLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry || !callNote.trim()) return;

    setIsSubmittingLog(true);
    try {
      const targetFuId =
        completingFollowupId ??
        leadFollowups.find((f) => f.status === 'Pending' || f.status === 'Scheduled')?.id ??
        null;

      if (targetFuId) {
        await api.completeAdmissionFollowup(targetFuId, {
          outcome_status: callOutcome,
          call_notes: callNote.trim(),
        });
        if (callNextDate) {
          await api.createAdmissionFollowup(enquiry.id, {
            scheduled_date: callNextDate,
            scheduled_time: callNextTime || '11:00',
            reminder_note: 'Follow-up after call analysis',
          });
        }
      } else {
        const nextStr = callNextDate ? `${callNextDate}${callNextTime ? ` ${callNextTime}` : ''}` : undefined;
        await api.logCallOutcome(enquiry.id, {
          outcome: callOutcome,
          lead_temperature: callOutcome === 'Active' ? 'warm' : 'cold',
          note: callNote.trim(),
          next_followup_date: nextStr,
          stage: 'followup',
        });
      }

      setCompletingFollowupId(null);
      setDossierActionMode('idle');
      setCallNote('');
      setCallNextDate('');
      await loadEnquiry();
      triggerToast(`Call analysis saved (${callOutcome}) & status updated.`);
    } catch (err) {
      console.error('Failed to save call log:', err);
      triggerToast('Failed to save log. Please try again.');
    } finally {
      setIsSubmittingLog(false);
    }
  };

  // Drop Lead Action
  const handleConfirmDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    setIsDropping(true);

    try {
      await api.dropEnquiry(enquiry.id, standaloneDropReason, standaloneDropNote.trim());
      await loadEnquiry();
      setShowDropModal(false);
      triggerToast(`Lead #${enquiry.id} marked as dropped (${standaloneDropReason}).`);
    } catch (err) {
      console.error('Failed to drop lead:', err);
      triggerToast('Failed to drop lead.');
    } finally {
      setIsDropping(false);
    }
  };

  // Reopen Dropped Lead Action
  const handleReopenLead = async () => {
    if (!enquiry) return;
    try {
      await api.reopenEnquiry(enquiry.id);
      await loadEnquiry();
      triggerToast(`Lead #${enquiry.id} restored to Active Pipeline!`);
    } catch (err) {
      console.error('Failed to reopen lead:', err);
      triggerToast('Failed to reopen lead.');
    }
  };

  // Parse notes string into structured chronological timeline
  const interactionHistory: ParsedCallLog[] = useMemo(() => {
    if (!enquiry?.notes) return [];

    const segments = enquiry.notes.split(/\n|\|(?=\s*\[)/);
    const parsed: ParsedCallLog[] = [];

    segments.forEach((seg: string, idx: number) => {
      const trimmed = seg.trim();
      if (!trimmed) return;

      const bracketMatch = trimmed.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (bracketMatch) {
        const meta = bracketMatch[1];
        const body = bracketMatch[2];
        const parts = meta.split('|').map((s: string) => s.trim());
        const timestamp = parts[0] || 'Earlier Interaction';
        const outcome = parts[1] || 'Call Note';

        parsed.unshift({
          id: `log-${idx}`,
          timestamp,
          outcome,
          note: body || trimmed
        });
      } else {
        parsed.unshift({
          id: `log-${idx}`,
          timestamp: 'General Interaction',
          outcome: 'Logged Note',
          note: trimmed
        });
      }
    });

    return parsed;
  }, [enquiry?.notes]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center justify-center space-y-3">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
        <span className="text-xs font-semibold text-slate-500">Loading candidate dossier...</span>
      </div>
    );
  }

  if (!enquiry) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="h-12 w-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lead Record Not Found</h2>
        <p className="text-xs text-slate-500">The requested student enquiry ID could not be loaded.</p>
        <Link
          href={backUrl}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-bold shadow-sm shadow-[var(--primary)]/20 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Return to {role === 'admin' ? 'Admin CRM' : 'Calling Queue'}</span>
        </Link>
      </div>
    );
  }

  const isConverted = enquiry.stage === 'converted';
  const isDropped = enquiry.stage === 'dropped';
  const temp = enquiry.lead_temperature || 'warm';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-in fade-in duration-200">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-slate-900 text-white px-5 py-3 text-xs font-bold shadow-xl border border-slate-700 flex items-center gap-2.5 animate-in slide-in-from-bottom duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Breadcrumb & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            href={backUrl}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shadow-2xs"
            title="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                {enquiry.student_name}
              </h1>
              <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 text-xs font-bold">
                {enquiry.target_grade}
              </span>

              {/* Lead Stage Badge */}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                isConverted 
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900' 
                  : isDropped
                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700 line-through'
                  : enquiry.stage === 'followup'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900'
              }`}>
                {isConverted ? 'Enrolled in SIS ✓' : isDropped ? 'Dropped' : enquiry.stage}
              </span>

              {/* Lead Status Pill: Active / Passive ONLY */}
              {!isConverted && !isDropped && (
                <button
                  type="button"
                  onClick={handleCycleTemperature}
                  title="Click to toggle status (Passive ↔ Active)"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border transition-all cursor-pointer ${
                    temp !== 'cold'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                      : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                  }`}
                >
                  {temp !== 'cold' ? <Zap className="h-3 w-3 text-emerald-600" /> : <Snowflake className="h-3 w-3 text-slate-500" />}
                  <span>{temp !== 'cold' ? 'Active Lead' : 'Passive Lead'}</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Parent: <span className="font-semibold text-slate-700 dark:text-slate-300">{enquiry.parent_name}</span> • Lead #{enquiry.id}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`tel:${enquiry.phone}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Call Parent</span>
          </a>

          {!isConverted && !isDropped && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDossierActionMode(prev => prev === 'schedule' ? 'idle' : 'schedule');
                  const formEl = document.getElementById('log-call-form');
                  if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 text-xs font-bold transition-all shadow-xs cursor-pointer"
                title="Schedule Follow-up Date & Time"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStandaloneDropReason('Fee Structure High');
                  setStandaloneDropNote('');
                  setShowDropModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-xs font-bold transition-colors cursor-pointer"
                title="Mark lead as dropped / inactive"
              >
                <UserX className="h-3.5 w-3.5" />
                <span>Drop Lead</span>
              </button>

              {role === 'admissions_coordinator' && (
                <EscalateToAdminButton
                  roleLabel="Admissions Coordinator"
                  defaultTitle={`Admission Exception: ${enquiry.student_name} (${enquiry.target_grade})`}
                  onToast={triggerToast}
                  compact
                  quickPresets={[
                    'Scholarship / Sibling Discount above standard rule',
                    'Missing TC / Documents — Conditional Admission',
                    'Full class capacity override (Extra Seat)',
                  ]}
                />
              )}

              <button
                type="button"
                onClick={() => setShowEnrollModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-md shadow-emerald-600/25 transition-all cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                <span>Enroll to SIS</span>
              </button>
            </>
          )}

          {isDropped && (
            <button
              type="button"
              onClick={handleReopenLead}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reopen Lead &amp; Restore</span>
            </button>
          )}

          {isConverted && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCredentialsModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 text-xs font-black shadow-md shadow-[var(--primary)]/20 transition-all cursor-pointer"
              >
                <Key className="h-4 w-4" />
                <span>View Credentials</span>
              </button>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-black">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>SIS Enrolment Sealed</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Column Split Dossier Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: Student Profile & Key Pipeline Metadata */}
        <div className="lg:col-span-4 space-y-5">
          
          {/* Card 1: Contact Information */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Student &amp; Parent Profile
                </h2>
              </div>
              <span className="text-[10px] font-mono text-slate-400">ID #{enquiry.id}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Candidate Name</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 block">{enquiry.student_name}</span>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Parent / Guardian</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">{enquiry.parent_name}</span>
              </div>

              {/* Phone with 1-click copy */}
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Contact Phone</span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <a
                    href={`tel:${enquiry.phone}`}
                    className="font-mono font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5"
                  >
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{enquiry.phone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 transition-colors"
                    title="Copy phone number"
                  >
                    {copiedPhone ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Email */}
              {enquiry.email && (
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Email Address</span>
                  <a
                    href={`mailto:${enquiry.email}`}
                    className="font-mono text-slate-700 dark:text-slate-300 hover:text-blue-600 hover:underline flex items-center gap-1.5 mt-0.5 truncate"
                  >
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{enquiry.email}</span>
                  </a>
                </div>
              )}

              {/* Target Grade & Location */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Target Grade</span>
                  <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{enquiry.target_grade}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Lead Source</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300 mt-0.5 block capitalize">{enquiry.source || 'Website'}</span>
                </div>
              </div>

              {/* Portal Access & Credentials Embedded in Profile */}
              {isConverted && (
                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Key className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-white">
                        Portal Credentials
                      </span>
                    </div>
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 text-[10px] font-black px-2 py-0.5 border border-emerald-200 dark:border-emerald-800">
                      Live In SIS
                    </span>
                  </div>

                  {/* Student Account Row */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-300">👨‍🎓 Student Portal</span>
                      <Link href="/student" target="_blank" className="text-blue-600 hover:underline flex items-center gap-1 text-[10px] font-bold">
                        <span>/student</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-bold text-slate-400 uppercase block">Username</span>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                            {enrolmentCredentials?.student_username || `${enquiry.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(enrolmentCredentials?.student_username || `${enquiry.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`);
                              triggerToast('Copied Student Username');
                            }}
                            className="p-0.5 hover:text-blue-600 cursor-pointer"
                          >
                            <Copy className="h-3 w-3 text-slate-400" />
                          </button>
                        </div>
                      </div>
                      <div className="bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-bold text-slate-400 uppercase block">Password</span>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {enrolmentCredentials?.student_password || 'Password123'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(enrolmentCredentials?.student_password || 'Password123');
                              triggerToast('Copied Student Password');
                            }}
                            className="p-0.5 hover:text-blue-600 cursor-pointer"
                          >
                            <Copy className="h-3 w-3 text-slate-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Parent Account Row */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-300">👨‍👩‍👧 Parent Portal</span>
                      <Link href="/parent" target="_blank" className="text-purple-600 hover:underline flex items-center gap-1 text-[10px] font-bold">
                        <span>/parent</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-bold text-slate-400 uppercase block">Username</span>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                            {enrolmentCredentials?.parent_username || `parent_${(enquiry.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(enrolmentCredentials?.parent_username || `parent_${(enquiry.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`);
                              triggerToast('Copied Parent Username');
                            }}
                            className="p-0.5 hover:text-blue-600 cursor-pointer"
                          >
                            <Copy className="h-3 w-3 text-slate-400" />
                          </button>
                        </div>
                      </div>
                      <div className="bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="text-[9px] font-bold text-slate-400 uppercase block">Password</span>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {enrolmentCredentials?.parent_password || 'Password123'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(enrolmentCredentials?.parent_password || 'Password123');
                              triggerToast('Copied Parent Password');
                            }}
                            className="p-0.5 hover:text-blue-600 cursor-pointer"
                          >
                            <Copy className="h-3 w-3 text-slate-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCredentialsModal(true)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-700 dark:text-blue-300 text-[11px] font-bold border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                    >
                      <Key className="h-3.5 w-3.5" />
                      <span>Full Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const stUser = enrolmentCredentials?.student_username || `${enquiry.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`;
                        const prUser = enrolmentCredentials?.parent_username || `parent_${(enquiry.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry.id + 10}`;
                        const text = `🎉 *Welcome to Oakridge International School (EDU360)*\n\nDear ${enquiry.parent_name},\nWe are pleased to confirm ${enquiry.student_name}'s admission to ${enquiry.target_grade}.\n\n🔑 *Portal Login Credentials:*\n\n👨‍🎓 *Student Portal:* http://localhost:3000/student\n• Username: \`${stUser}\`\n• Password: \`Password123\`\n\n👨‍👩‍👧 *Parent Portal:* http://localhost:3000/parent\n• Username: \`${prUser}\`\n• Password: \`Password123\`\n\nFor assistance, please contact the Admissions Helpdesk.`;
                        navigator.clipboard.writeText(text);
                        triggerToast('Copied WhatsApp Welcome Package!');
                      }}
                      className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>WhatsApp Kit</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Pipeline Milestones */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Pipeline Milestones
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Days in Pipeline:</span>
                <span className="font-bold text-slate-900 dark:text-white">{enquiry.created_at ? Math.max(1, Math.round((Date.now() - new Date(enquiry.created_at).getTime()) / (1000 * 60 * 60 * 24))) : 2} Days</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Scheduled Follow-Up:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">{enquiry.next_followup_date || 'None'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Current Lifecycle:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400 capitalize">{enquiry.stage}</span>
              </div>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: Interaction Logger & History Timeline */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Section 1: Interaction Logging Form */}
          {!isConverted && !isDropped && (() => {
            const openFollowups = leadFollowups.filter((f) => f.status !== 'Completed');
            const pastFollowups = leadFollowups.filter((f) => f.status === 'Completed');
            const activeTargetFu = completingFollowupId
              ? leadFollowups.find((f) => f.id === completingFollowupId) || null
              : null;
            return (
            <div id="log-call-form" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    {dossierActionMode === 'schedule'
                      ? 'Schedule Follow-Up Call (Date + Time)'
                      : dossierActionMode === 'done'
                      ? 'Call Analysis & Outcome Sheet'
                      : dossierActionMode === 'analysis'
                      ? `Past Follow-ups & Call Analysis (${pastFollowups.length})`
                      : 'Follow-ups & Call Tracker'}
                  </h2>
                </div>
                {dossierActionMode === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => setDossierActionMode('analysis')}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <History className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Analysis ({pastFollowups.length})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCompletingFollowupId(null);
                      setDossierActionMode('idle');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Close</span>
                  </button>
                )}
              </div>

              {dossierActionMode === 'idle' ? null : dossierActionMode === 'analysis' ? (
                <div className="space-y-2.5">
                  {pastFollowups.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      No completed follow-ups yet. Click <strong>Done</strong> on a scheduled or pending follow-up to log what they talked.
                    </div>
                  ) : (
                    pastFollowups.map((fu) => (
                      <div
                        key={fu.id}
                        className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/15 p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {fu.scheduled_date} &bull; {fu.scheduled_time}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            fu.outcome_status === 'Passive'
                              ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                          }`}>
                            {fu.outcome_status || 'Active'}
                          </span>
                        </div>
                        {fu.reminder_note && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Scheduled note: {fu.reminder_note}
                          </p>
                        )}
                        <p className="text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900/80 rounded-lg px-3 py-2 border border-emerald-200/70 dark:border-emerald-900/50">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">What they said:</span>
                          {fu.call_notes || 'No call notes recorded.'}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              ) : dossierActionMode === 'schedule' ? (
                <form onSubmit={handleScheduleFollowup} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Follow-up Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Follow-up Time *
                      </label>
                      <input
                        type="time"
                        required
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Reminder Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={scheduleNote}
                      onChange={(e) => setScheduleNote(e.target.value)}
                      placeholder="e.g. Confirm fee installment plan & demo timing"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">
                      Appears in Today&apos;s Calling Queue 🔔 on scheduled date
                    </span>
                    <button
                      type="submit"
                      disabled={isScheduling || !scheduleDate}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{isScheduling ? 'Scheduling...' : 'Schedule Follow-up'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAddCallLog} className="space-y-3.5">
                  {activeTargetFu && (
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <span className="font-semibold text-blue-800 dark:text-blue-200">
                        Completing {activeTargetFu.status} Follow-up: <strong>{activeTargetFu.scheduled_date} &bull; {activeTargetFu.scheduled_time}</strong>
                      </span>
                      <span className="text-[11px] text-blue-600 dark:text-blue-300 truncate max-w-[200px]">
                        {activeTargetFu.reminder_note || ''}
                      </span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Lead Status After Call (Active / Passive) *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      {[
                        { id: 'Active', label: '⚡ Active', desc: 'Engaged / Interested in proceeding' },
                        { id: 'Passive', label: '💤 Passive', desc: 'Not ready yet / Nurture queue' }
                      ].map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCallOutcome(item.id as 'Active' | 'Passive')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            callOutcome === item.id
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/60 ring-2 ring-blue-500/20'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="font-bold block text-slate-900 dark:text-white">{item.label}</span>
                          <span className="text-[10px] text-slate-500 block mt-0.5">{item.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      What did the parent say? (Call Analysis Notes) *
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Enter what the parent stated during the call..."
                      value={callNote}
                      onChange={(e) => setCallNote(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Next Follow-up Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={callNextDate}
                        onChange={(e) => setCallNextDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Next Follow-up Time
                      </label>
                      <input
                        type="time"
                        value={callNextTime}
                        onChange={(e) => setCallNextTime(e.target.value)}
                        disabled={!callNextDate}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">
                      Updates Active/Passive status &amp; dossier timeline in DB
                    </span>
                    <button
                      type="submit"
                      disabled={isSubmittingLog || !callNote.trim()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isSubmittingLog ? 'Saving...' : 'Save Call Analysis'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Scheduled & Pending Follow-ups List for This Lead */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    <span>Scheduled &amp; Pending Follow-ups ({openFollowups.length} Open)</span>
                  </h3>
                </div>
                {openFollowups.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">
                    No open scheduled or pending follow-ups. Pick a date &amp; time above to schedule one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {openFollowups.map((fu) => {
                      const isPending = fu.status === 'Pending';
                      return (
                        <div
                          key={fu.id}
                          className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                            isPending
                              ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/70 dark:bg-rose-950/20'
                              : 'border-blue-200 bg-blue-50/30 dark:border-blue-900/60 dark:bg-blue-950/15'
                          }`}
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {fu.scheduled_date} &bull; {fu.scheduled_time}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isPending
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                                  : 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                              }`}>
                                {isPending
                                  ? fu.minutes_overdue >= 1440
                                    ? `Pending (${Math.floor(fu.minutes_overdue / 1440)}d overdue)`
                                    : fu.minutes_overdue >= 60
                                      ? `Pending (${Math.floor(fu.minutes_overdue / 60)}h overdue)`
                                      : fu.minutes_overdue > 0
                                        ? `Pending (${fu.minutes_overdue}m overdue)`
                                        : 'Pending (Time Passed)'
                                  : fu.status}
                              </span>
                            </div>
                            {fu.reminder_note && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">{fu.reminder_note}</p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setCompletingFollowupId(fu.id);
                              setCallOutcome(enquiry.lead_temperature === 'cold' ? 'Passive' : 'Active');
                              setDossierActionMode('done');
                            }}
                            className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Past Follow-ups & Call Analysis List */}
              {pastFollowups.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Past Follow-ups &amp; What They Talked ({pastFollowups.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {pastFollowups.map((fu) => (
                      <div
                        key={fu.id}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/60 dark:bg-emerald-950/15 p-3 space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {fu.scheduled_date} &bull; {fu.scheduled_time}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                              Completed
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              fu.outcome_status === 'Passive'
                                ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                : 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300'
                            }`}>
                              {fu.outcome_status || 'Active'}
                            </span>
                          </div>
                        </div>
                        {fu.call_notes && (
                          <p className="text-[11px] text-slate-700 dark:text-slate-200">
                            &ldquo;{fu.call_notes}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            );
          })()}

          {/* Section 2: Chronological Interaction & Call History Timeline */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Follow-Up &amp; Call Notes Timeline
                </h2>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {interactionHistory.length} Interactions
              </span>
            </div>

            {interactionHistory.length === 0 ? (
              <div className="text-center py-10 space-y-2">
                <div className="h-10 w-10 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No interaction logs recorded yet</p>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                  Use the call logger form above to record parent feedback, conversation notes, and follow-up milestones.
                </p>
              </div>
            ) : (
              <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                {interactionHistory.map((item) => (
                  <div key={item.id} className="relative pl-8 space-y-1">
                    {/* Timeline bullet dot */}
                    <div className="absolute left-2 top-1.5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white dark:border-slate-900 bg-[var(--primary)]" />

                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-3.5 space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Phone className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          {item.outcome}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {item.timestamp}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                        {item.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

      {/* =========================================================================
          MODAL: OFFICIAL SIS ENROLLMENT (UNIFIED REUSABLE COMPONENT)
          ========================================================================= */}
      <ConfirmEnrollmentModal
        isOpen={showEnrollModal}
        onClose={() => setShowEnrollModal(false)}
        enquiry={enquiry}
        onSuccess={async (creds, msg) => {
          if (creds) {
            setEnrolmentCredentials(creds);
            setShowCredentialsModal(true);
          }
          try {
            confetti({
              particleCount: 100,
              spread: 80,
              origin: { y: 0.6 }
            });
          } catch {}
          await loadEnquiry();
          triggerToast(msg || `${enquiry?.student_name} officially enrolled into SIS! Documents routed to Admin Vault.`);
        }}
      />

<Footer />

            {/* =========================================================================
          MODAL: DROP LEAD REASON & ARCHIVE
          ========================================================================= */}
      {showDropModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <UserX className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Mark Lead as Dropped
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDropModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to drop <b>{enquiry.student_name}</b>? Dropped leads are archived from the active follow-up roster but can be restored anytime.
            </p>

            <form onSubmit={handleConfirmDrop} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Dropping *
                </label>
                <select
                  value={standaloneDropReason}
                  onChange={(e) => setStandaloneDropReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:border-rose-600 focus:outline-none"
                >
                  <option value="Fee Structure High">Fee Structure Higher than Budget</option>
                  <option value="Opted for Competitor School">Joined Competitor Institution</option>
                  <option value="Relocated to Another City">Relocated to Another City / State</option>
                  <option value="Transport / Route Unavailable">Transport / School Bus Route Unavailable</option>
                  <option value="Parent Unresponsive">Repeated Calls Unanswered / Parent Lost Interest</option>
                  <option value="Other">Other Operational Reason</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Closing Note
                </label>
                <textarea
                  rows={2}
                  placeholder="Additional context from parent discussion..."
                  value={standaloneDropNote}
                  onChange={(e) => setStandaloneDropNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-800 dark:text-slate-200 focus:border-rose-600 focus:outline-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDropModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDropping}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  <UserX className="h-3.5 w-3.5" />
                  <span>{isDropping ? 'Dropping...' : 'Confirm Drop Lead'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* ======================================================== */}
      {/* CELEBRATORY ENROLMENT CREDENTIALS MODAL                  */}
      {/* ======================================================== */}
      {showCredentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/25">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Institutional Portal Credentials
                  </h3>
                  <p className="text-xs text-slate-500">
                    {enrolmentCredentials?.student_name || enquiry?.student_name} &bull; {enrolmentCredentials?.student_class || enquiry?.target_grade}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCredentialsModal(false)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Student Credentials Card */}
            <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  👨‍🎓 Student Portal Access
                </span>
                <Link
                  href="/student"
                  target="_blank"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                >
                  <span>Open /student</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-blue-100 dark:border-blue-950">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Username</span>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                      {enrolmentCredentials?.student_username || `${enquiry?.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(enrolmentCredentials?.student_username || `${enquiry?.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`);
                        triggerToast('Copied Student Username');
                      }}
                      className="p-1 hover:text-blue-600 text-slate-400 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-blue-100 dark:border-blue-950">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Password</span>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {enrolmentCredentials?.student_password || 'Password123'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(enrolmentCredentials?.student_password || 'Password123');
                        triggerToast('Copied Student Password');
                      }}
                      className="p-1 hover:text-blue-600 text-slate-400 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Parent Credentials Card */}
            <div className="rounded-2xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  👨‍👩‍👧 Parent Portal Access
                </span>
                <Link
                  href="/parent"
                  target="_blank"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-600 hover:underline"
                >
                  <span>Open /parent</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-purple-100 dark:border-purple-950">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Username</span>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                      {enrolmentCredentials?.parent_username || `parent_${(enquiry?.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(enrolmentCredentials?.parent_username || `parent_${(enquiry?.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`);
                        triggerToast('Copied Parent Username');
                      }}
                      className="p-1 hover:text-purple-600 text-slate-400 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-purple-100 dark:border-purple-950">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Password</span>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {enrolmentCredentials?.parent_password || 'Password123'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(enrolmentCredentials?.parent_password || 'Password123');
                        triggerToast('Copied Parent Password');
                      }}
                      className="p-1 hover:text-purple-600 text-slate-400 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Copy Full WhatsApp Kit Button */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCredentialsModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const stUser = enrolmentCredentials?.student_username || `${enquiry?.student_name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`;
                  const prUser = enrolmentCredentials?.parent_username || `parent_${(enquiry?.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${enquiry?.id + 10}`;
                  const text = `🎉 *Welcome to Oakridge International School (EDU360)*\n\nDear ${enquiry?.parent_name},\nWe are pleased to confirm ${enquiry?.student_name}'s admission to ${enquiry?.target_grade}.\n\n🔑 *Portal Login Credentials:*\n\n👨‍🎓 *Student Portal:* http://localhost:3000/student\n• Username: \`${stUser}\`\n• Password: \`Password123\`\n\n👨‍👩‍👧 *Parent Portal:* http://localhost:3000/parent\n• Username: \`${prUser}\`\n• Password: \`Password123\`\n\nFor assistance, please contact the Admissions Helpdesk.`;
                  navigator.clipboard.writeText(text);
                  triggerToast('Copied Full WhatsApp Welcome Package!');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-md shadow-emerald-600/25 cursor-pointer"
              >
                <Copy className="h-4 w-4" />
                <span>Copy WhatsApp Welcome Package</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
