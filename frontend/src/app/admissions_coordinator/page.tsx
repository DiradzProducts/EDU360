'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Users,
  FileText, 
  CheckCircle2, 
  Sparkles, 
  Plus, 
  Download, 
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Phone, 
  Calendar, 
  ArrowRight, 
  X, 
  Menu, 
  PhoneCall, 
  UserX, 
  RotateCcw, 
  BellRing, 
  UserCheck,
  Copy,
  Flame,
  Sun,
  Snowflake,
  Zap,
  FileCheck,
  Share2,
  Check,
  AlertCircle,
  Eye,
  ShieldCheck,
  Upload,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  Clock
} from 'lucide-react';
import { Footer } from '@/components/footer';
import { api } from '@/lib/api';
import { EscalateToAdminButton, AssignedDirectivesPanel } from '@/components/escalate-to-admin-button';
import { useAuth } from '@/lib/auth-context';
import { AdmissionEnquiry, AdmissionFollowup } from '@/lib/types';
import { exportToCsv } from '@/lib/export-utils';
import { DocumentViewerModal, DocumentPreviewData } from '@/components/document-viewer-modal';
import { FollowupQueueCard } from '@/components/admissions/followup-queue-card';
import { ConfirmEnrollmentModal } from '@/components/admissions/confirm-enrollment-modal';

type CrmFilter = 'overview' | 'new_enquiries' | 'followups' | 'all' | 'due_today' | 'active' | 'passive' | 'converted' | 'dropped';

export default function AdmissionsCoordinatorPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Enquiries State
  const [enquiries, setEnquiries] = useState<AdmissionEnquiry[]>([]);
  const [followups, setFollowups] = useState<AdmissionFollowup[]>([]);
  const [followupRefreshKey, setFollowupRefreshKey] = useState(0);
  const [crmFilter, setCrmFilter] = useState<CrmFilter>('overview');
  const [searchQuery, setSearchQuery] = useState('');

  // ── Bulk Import Modal State ──
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkPreviewRows, setBulkPreviewRows] = useState<Array<{
    student_name: string;
    target_grade: string;
    parent_name: string;
    email: string;
    phone: string;
    source: string;
    lead_temperature: 'hot' | 'warm' | 'cold';
    notes: string;
    next_followup_date: string;
    isValid: boolean;
    errorMsg?: string;
  }>>([]);

  // Modals
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [callModalEnquiry, setCallModalEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [convertModalEnquiry, setConvertModalEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [dropModalEnquiry, setDropModalEnquiry] = useState<AdmissionEnquiry | null>(null);

  // Register Form State
  const [regStudentName, setRegStudentName] = useState('');
  const [regParentName, setRegParentName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPhoneError, setRegPhoneError] = useState<string | null>(null);
  const [regEmail, setRegEmail] = useState('');
  const [regGrade, setRegGrade] = useState('Class 8');
  const [regSource, setRegSource] = useState('Website Form');
  const [regCategory, setRegCategory] = useState<'active' | 'passive'>('passive');
  const [regDocReportCard, setRegDocReportCard] = useState(false);
  const [regDocBirthCert, setRegDocBirthCert] = useState(false);
  const [regDocTransferCert, setRegDocTransferCert] = useState(false);
  const [regNotes, setRegNotes] = useState('');
  const [regFollowupDate, setRegFollowupDate] = useState('');

  // Schedule Follow-up Modal State (Date + Time)
  const [scheduleModalEnquiry, setScheduleModalEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('11:00');
  const [scheduleNote, setScheduleNote] = useState('');

  // Log Call Analysis Modal State (After clicking Done)
  const [callOutcome, setCallOutcome] = useState<'Active' | 'Passive'>('Active');
  const [callNotes, setCallNotes] = useState('');
  const [nextCallDate, setNextCallDate] = useState('');
  const [nextCallTime, setNextCallTime] = useState('11:00');

  // Convert Modal State
  const [convertSection, setConvertSection] = useState('A');
  const [convertAdmissionFee, setConvertAdmissionFee] = useState(25000);
  const [convertFeeStatus, setConvertFeeStatus] = useState<'Paid' | 'Pending'>('Paid');
  const [convertPaymentMethod, setConvertPaymentMethod] = useState('UPI (Google Pay)');

  // Standalone Drop Modal State
  const [standaloneDropReason, setStandaloneDropReason] = useState('Fee Structure High');
  const [standaloneDropNote, setStandaloneDropNote] = useState('');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Document Preview Modal State
  const [previewDocData, setPreviewDocData] = useState<DocumentPreviewData | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  const handleOpenPreview = (
    enq: AdmissionEnquiry,
    docType: 'Report Card' | 'Birth Certificate' | 'Transfer Certificate'
  ) => {
    setPreviewDocData({
      title: `${docType} - ${enq.student_name}`,
      doc_type: docType === 'Report Card' ? 'Marks Card' : docType,
      student_name: enq.student_name,
      admission_no: `ENQ-2026-${enq.id + 100}`,
      class_name: enq.target_grade,
      guardian_name: enq.parent_name,
      status: enq.stage === 'converted' ? 'Verified' : 'Pending Admin Digital Seal',
      verified_stamp: enq.stage === 'converted' ? 'EDU360 Official Seal' : 'Admissions Desk Draft (Verified by Coordinator)',
      upload_date: new Date().toISOString()
    });
    setShowPreviewModal(true);
  };

  const handleSubmitDocsToAdmin = (enq: AdmissionEnquiry) => {
    api.publishClientNotification({
      recipient_role: 'admin',
      sender_name: 'Admissions Coordinator',
      sender_role: 'admissions_coordinator',
      notification_type: 'ADMISSION_DOCS_SUBMITTED',
      title: `Admission Dossier Submitted: ${enq.student_name}`,
      message: `All 3 verified documents for ${enq.student_name} (${enq.target_grade}) submitted to Principal Office for Official Vault Sealing.`,
      priority: 'High',
      action_url: '/admin?tab=admissions'
    });
    triggerToast(`All 3 documents for ${enq.student_name} submitted to Principal Office for Official Vault Sealing!`);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [enqRes, fuRes] = await Promise.all([
        api.getEnquiries(),
        api.getAdmissionFollowups().catch(() => [] as AdmissionFollowup[]),
      ]);
      setEnquiries(enqRes);
      setFollowups(Array.isArray(fuRes) ? fuRes : []);
    } catch (err) {
      console.error('Failed to load admissions data', err);
    } finally {
      setLoading(false);
    }
  };

  const [todayStr, setTodayStr] = useState<string>('2026-10-24');

  useEffect(() => {
    setTodayStr(new Date().toISOString().split('T')[0]);
    loadData();
  }, []);

  // Helper: Is Call Due Today or Overdue?
  const isDueToday = (enq: AdmissionEnquiry) => {
    if (enq.stage === 'converted' || enq.stage === 'dropped') return false;
    if (!enq.next_followup_date) return false;
    return enq.next_followup_date.slice(0, 10) <= todayStr;
  };

  // Helper: Is New / Unscheduled Enquiry (e.g., Website Form or fresh walk-in without follow-up scheduled yet)
  const isNewEnquiry = (enq: AdmissionEnquiry) => {
    if (enq.stage === 'converted' || enq.stage === 'dropped') return false;
    return enq.stage === 'new' || !enq.next_followup_date;
  };

  // Pipeline Metrics
  const newEnquiriesList = useMemo(() => enquiries.filter(isNewEnquiry), [enquiries]);
  const newEnquiriesCount = newEnquiriesList.length;
  const pendingFollowupsCount = useMemo(() => followups.filter(f => f.status === 'Pending').length, [followups]);
  const scheduledFollowupsCount = useMemo(() => followups.filter(f => f.status === 'Scheduled').length, [followups]);
  const dueTodayCount = useMemo(() => enquiries.filter(isDueToday).length, [enquiries, todayStr]);
  const activeCount = useMemo(() => enquiries.filter(e => e.stage !== 'converted' && e.stage !== 'dropped' && e.lead_temperature !== 'cold').length, [enquiries]);
  const passiveCount = useMemo(() => enquiries.filter(e => e.stage !== 'converted' && e.stage !== 'dropped' && e.lead_temperature === 'cold').length, [enquiries]);
  const convertedCount = useMemo(() => enquiries.filter(e => e.stage === 'converted').length, [enquiries]);
  const droppedCount = useMemo(() => enquiries.filter(e => e.stage === 'dropped').length, [enquiries]);

  // Filtered Enquiries
  const filteredEnquiries = useMemo(() => {
    return enquiries.filter(enq => {
      // Search
      const matchesSearch = 
        enq.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        enq.parent_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        enq.phone.includes(searchQuery) ||
        (enq.source && enq.source.toLowerCase().includes(searchQuery.toLowerCase())) ||
        enq.target_grade.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      // Tab filter
      if (crmFilter === 'new_enquiries') return isNewEnquiry(enq);
      if (crmFilter === 'due_today') return isDueToday(enq);
      if (crmFilter === 'active') return enq.stage !== 'converted' && enq.stage !== 'dropped' && enq.lead_temperature !== 'cold';
      if (crmFilter === 'passive') return enq.stage !== 'converted' && enq.stage !== 'dropped' && enq.lead_temperature === 'cold';
      if (crmFilter === 'converted') return enq.stage === 'converted';
      if (crmFilter === 'dropped') return enq.stage === 'dropped';
      return true;
    });
  }, [enquiries, crmFilter, searchQuery, todayStr]);

  // 1. Copy Phone Number
  const handleCopyPhone = (phone: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(phone);
    triggerToast(`Copied phone: ${phone}`);
  };

  // 2. Quick Toggle Lead Status (Passive <-> Active ONLY)
  const handleToggleTemperature = async (enq: AdmissionEnquiry, e: React.MouseEvent) => {
    e.stopPropagation();
    const isPassive = enq.lead_temperature === 'cold';
    const nextTemp: 'warm' | 'cold' = isPassive ? 'warm' : 'cold';
    const nextLabel = nextTemp === 'cold' ? 'Passive' : 'Active';
    await api.updateEnquiryTemperature(enq.id, nextTemp);
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    triggerToast(`Status updated to ${nextLabel} for ${enq.student_name}`);
  };

  // 3. Quick Toggle Document Collection
  const handleToggleDoc = async (enq: AdmissionEnquiry, docKey: 'doc_report_card' | 'doc_birth_cert' | 'doc_transfer_cert', currentVal: boolean | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    const updatedVal = !currentVal;
    await api.updateEnquiryDocs(enq.id, { [docKey]: updatedVal });
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    const label = docKey === 'doc_report_card' ? 'Report Card' : docKey === 'doc_birth_cert' ? 'Birth Certificate' : 'Transfer Certificate';
    triggerToast(`${label} ${updatedVal ? 'collected ✓' : 'marked pending'}`);
  };

  // ── Parse Bulk CSV Text ──
  const handleParseCsvInput = (text: string) => {
    setBulkCsvText(text);
    if (!text.trim()) {
      setBulkPreviewRows([]);
      return;
    }

    const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      setBulkPreviewRows([]);
      return;
    }

    // Accurate header detection: check if first line has at least 2 column keywords
    // and does NOT contain an actual email (@) or phone number with 7+ digits
    const firstLineParts = lines[0].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)|\t/).map(p => p.trim().replace(/^["]|["]$/g, '').toLowerCase());
    const hasActualEmail = firstLineParts.some(p => p.includes('@') && p.includes('.') && p.length > 5);
    const hasActualPhone = firstLineParts.some(p => {
      const digits = p.replace(/\D/g, '');
      return digits.length >= 7 && (p.startsWith('+') || p.startsWith('0') || /^[6-9]/.test(digits));
    });

    const headerKeywords = [
      'student_name', 'student name', 'student', 'child', 'candidate', 'applicant',
      'target_grade', 'target grade', 'grade', 'class', 'standard',
      'parent_name', 'parent name', 'parent', 'guardian', 'father', 'mother',
      'email', 'parent email', 'email address', 'mail',
      'phone', 'phone number', 'mobile', 'contact', 'cell',
      'lead_temperature', 'temperature', 'priority', 'status',
      'next_followup_date', 'followup date', 'followup', 'follow-up'
    ];
    const matchedKeywords = firstLineParts.filter(p => headerKeywords.some(kw => p === kw || p.startsWith(kw + '_') || p.endsWith('_' + kw)));
    const hasHeader = !hasActualEmail && !hasActualPhone && matchedKeywords.length >= 2;

    let headers: string[] = [];
    if (hasHeader) {
      headers = firstLineParts;
    }
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const parsed = dataLines.map((line) => {
      // Split by comma or tab, taking quotes into account
      const parts = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)|\t/).map(p => p.trim().replace(/^["]|["]$/g, ''));
      
      // Determine if this row follows 9-column layout (with email at index 3) or legacy 8-column layout
      const emailAt3 = parts[3] && parts[3].includes('@') && parts[3].includes('.');
      const is9Col = parts.length >= 9 || emailAt3;

      const findCol = (aliases: string[], fallbackIdx: number): string => {
        if (hasHeader && headers.length > 0) {
          const found = headers.findIndex(h => aliases.some(a => h === a || h.includes(a)));
          if (found !== -1 && parts[found] !== undefined) return parts[found].trim();
        }
        return (fallbackIdx >= 0 && parts[fallbackIdx] !== undefined ? parts[fallbackIdx].trim() : '');
      };

      const student_name = findCol(['student_name', 'student', 'child', 'applicant'], 0) || parts[0] || '';
      const target_grade = findCol(['target_grade', 'grade', 'class', 'standard'], 1) || parts[1] || 'Grade 8';
      const parent_name = findCol(['parent_name', 'parent', 'guardian', 'father', 'mother'], 2) || parts[2] || 'Parent / Guardian';
      
      // Parse real parent email: header alias match, or column 3 if 9-col, or any column containing '@'
      let email = findCol(['email', 'mail', 'email address'], is9Col ? 3 : -1);
      if (!email) {
        const emailCol = parts.find(p => p.includes('@') && p.includes('.'));
        if (emailCol) email = emailCol.trim();
      }

      const rawPhone = findCol(['phone', 'mobile', 'contact', 'cell', 'tel'], is9Col ? 4 : 3) || (is9Col ? parts[4] : parts[3]) || '';
      const source = findCol(['source', 'channel', 'medium'], is9Col ? 5 : 4) || (is9Col ? parts[5] : parts[4]) || 'Website';
      const tempRaw = (findCol(['lead_temperature', 'temp', 'priority', 'status'], is9Col ? 6 : 5) || (is9Col ? parts[6] : parts[5]) || 'passive').toLowerCase();
      const lead_temperature: 'hot' | 'warm' | 'cold' = 
        (tempRaw.includes('active') || tempRaw.includes('hot') || tempRaw.includes('warm')) ? 'warm' : 'cold';
      const notes = findCol(['notes', 'note', 'remark', 'comment'], is9Col ? 7 : 6) || (is9Col ? parts[7] : parts[6]) || 'Bulk imported inquiry';
      
      let next_followup_date = findCol(['next_followup_date', 'followup', 'follow', 'date'], is9Col ? 8 : 7) || (is9Col ? parts[8] : parts[7]) || '';
      if (!next_followup_date || !/^\d{4}-\d{2}-\d{2}$/.test(next_followup_date)) {
        next_followup_date = todayStr;
      }

      // Validate
      const cleanPhoneDigits = rawPhone.replace(/\D/g, '');
      const isValid = student_name.trim().length >= 2 && cleanPhoneDigits.length >= 7;
      let errorMsg = '';
      if (student_name.trim().length < 2) errorMsg = 'Student name required';
      else if (cleanPhoneDigits.length < 7) errorMsg = 'Valid phone number required';

      return {
        student_name: student_name.trim(),
        target_grade: target_grade.trim(),
        parent_name: parent_name.trim(),
        email: email.trim(),
        phone: rawPhone.trim(),
        source: source.trim(),
        lead_temperature,
        notes: notes.trim(),
        next_followup_date: next_followup_date.trim(),
        isValid,
        errorMsg
      };
    });

    setBulkPreviewRows(parsed);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleParseCsvInput(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const sample = `student_name,target_grade,parent_name,email,phone,source,lead_temperature,notes,next_followup_date
Aarav Sharma,Grade 8,Dr. Rajeev Sharma,rajeev.sharma@example.com,+91 98490 22114,Website,hot,Inquired for CBSE Class 8 Science,2026-10-30
Meera Patel,Grade 6,Suresh Patel,suresh.patel@gmail.com,+91 98220 11223,Walk-in,warm,Relocating from Pune in November,2026-11-02
Kavya Reddy,Grade 9,Venkatesh Reddy,venkatesh.reddy@yahoo.com,+91 97010 33445,Referral,hot,Interested in IIT Foundation stream,2026-10-29
Vihaan Iyer,Grade 7,Narayanan Iyer,n.iyer@corporate.in,+91 98401 55667,Social Media,cold,Requested fee structure brochure,2026-11-05`;

    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'admission_enquiries_bulk_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerToast('Sample CSV template downloaded with email column!');
  };

  const handleExecuteBulkImport = async () => {
    const validRows = bulkPreviewRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      triggerToast('No valid inquiries to import. Please check format.');
      return;
    }

    setBulkImporting(true);
    let count = 0;
    let failedCount = 0;

    const importPromises = validRows.map(async (row) => {
      try {
        const cleanName = (row.student_name || 'student').toLowerCase().replace(/[^a-z0-9]/g, '.');
        const finalEmail = row.email && row.email.includes('@')
          ? row.email
          : `${cleanName}.parent@edu360.internal`;

        await api.createEnquiry({
          student_name: row.student_name,
          parent_name: row.parent_name,
          email: finalEmail,
          phone: row.phone,
          target_grade: row.target_grade,
          lead_temperature: row.lead_temperature,
          source: row.source,
          notes: row.notes,
          next_followup_date: row.next_followup_date
        });
        count++;
      } catch (err) {
        failedCount++;
        console.error('Error importing lead:', row, err);
      }
    });

    await Promise.allSettled(importPromises);

    const updated = await api.getEnquiries();
    setEnquiries(updated);
    setBulkImporting(false);
    setShowBulkImportModal(false);
    setBulkCsvText('');
    setBulkPreviewRows([]);
    
    if (failedCount === 0) {
      triggerToast(`✓ Successfully imported ${count} new student inquiries into the Admissions Pipeline!`);
    } else {
      triggerToast(`Imported ${count} inquiries (${failedCount} encountered errors).`);
    }
  };

  // 4. Register New Enquiry
  const handleRegisterEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regStudentName.trim() || !regParentName.trim() || !regPhone.trim()) {
      triggerToast('Please provide Student Name, Parent Name, and Phone.');
      return;
    }

    // Phone Number Strict Validation (Indian 10-digit mobile with optional +91 / 0)
    const digitsOnly = regPhone.replace(/\D/g, '');
    let isValidMobile = false;
    let phoneErrorMsg = '';

    if (!digitsOnly) {
      phoneErrorMsg = 'Phone number is required.';
    } else if (digitsOnly.length === 10) {
      if (/^[6-9]\d{9}$/.test(digitsOnly)) {
        isValidMobile = true;
      } else {
        phoneErrorMsg = '10-digit mobile number must start with 6, 7, 8, or 9.';
      }
    } else if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
      if (/^[6-9]\d{9}$/.test(digitsOnly.slice(2))) {
        isValidMobile = true;
      } else {
        phoneErrorMsg = 'Mobile number must start with 6, 7, 8, or 9 after country code +91.';
      }
    } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
      if (/^[6-9]\d{9}$/.test(digitsOnly.slice(1))) {
        isValidMobile = true;
      } else {
        phoneErrorMsg = 'Mobile number must start with 6, 7, 8, or 9 after leading 0.';
      }
    } else if (digitsOnly.length < 10) {
      phoneErrorMsg = `Incomplete phone number (${digitsOnly.length}/10 digits entered).`;
    } else {
      phoneErrorMsg = 'Please enter a valid 10-digit mobile number (e.g. +91 98450 99881).';
    }

    if (!isValidMobile) {
      setRegPhoneError(phoneErrorMsg);
      triggerToast(phoneErrorMsg);
      return;
    }
    setRegPhoneError(null);
    const emailVal = regEmail.trim() || `${regStudentName.toLowerCase().replace(/\s+/g, '')}.parent@edu360.internal`;
    await api.createEnquiry({
      student_name: regStudentName.trim(),
      parent_name: regParentName.trim(),
      phone: regPhone.trim(),
      email: emailVal,
      target_grade: regGrade,
      lead_temperature: regCategory === 'passive' ? 'cold' : 'warm',
      source: regSource,
      doc_report_card: regDocReportCard,
      doc_birth_cert: regDocBirthCert,
      doc_transfer_cert: regDocTransferCert,
      notes: regNotes.trim() ? `• [${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}] Initial Note: ${regNotes.trim()}` : undefined,
      next_followup_date: regFollowupDate || undefined
    });
    
    setShowRegisterModal(false);
    setRegStudentName('');
    setRegParentName('');
    setRegPhone('');
    setRegPhoneError(null);
    setRegEmail('');
    setRegNotes('');
    setRegFollowupDate('');
    setRegDocReportCard(false);
    setRegDocBirthCert(false);
    setRegDocTransferCert(false);
    setRegCategory('passive');
    
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    triggerToast('New student enquiry registered successfully!');
  };

  // Open 1-Click SIS Convert Modal
  const openConvertModal = (enq: AdmissionEnquiry) => {
    setConvertModalEnquiry(enq);
    setConvertSection('B');
    setConvertAdmissionFee(25000);
    setConvertFeeStatus('Paid');
    setConvertPaymentMethod('UPI (Google Pay)');
  };

  // 5A. Open Schedule Follow-up Modal (Date + Time)
  const openScheduleModal = (enq: AdmissionEnquiry) => {
    setScheduleModalEnquiry(enq);
    const today = new Date().toISOString().split('T')[0];
    setScheduleDate(enq.next_followup_date ? enq.next_followup_date.slice(0, 10) : today);
    setScheduleTime(enq.next_followup_date && enq.next_followup_date.includes(' ') ? enq.next_followup_date.split(' ')[1] : '11:00');
    setScheduleNote('');
  };

  const handleScheduleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleModalEnquiry || !scheduleDate) return;
    const scheduledDateTime = `${scheduleDate} ${scheduleTime || '11:00'}`.trim();
    await api.scheduleFollowup(scheduleModalEnquiry.id, scheduledDateTime, scheduleNote.trim() || undefined);
    const sName = scheduleModalEnquiry.student_name;
    setScheduleModalEnquiry(null);
    setScheduleNote('');
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    api.getAdmissionFollowups().then((fu) => setFollowups(Array.isArray(fu) ? fu : [])).catch(() => {});
    setFollowupRefreshKey((k) => k + 1);
    triggerToast(`Follow-up scheduled for ${sName} on ${scheduledDateTime}`);
  };

  // 5B. Open Call Analysis Modal (On clicking Done after attending call)
  const openCallModal = (enq: AdmissionEnquiry) => {
    setCallModalEnquiry(enq);
    setCallOutcome(enq.lead_temperature === 'cold' ? 'Passive' : 'Active');
    setCallNotes('');
    setNextCallDate('');
    setNextCallTime('11:00');
  };

  // 6. Save Call Outcome (Active / Passive + What Parent Said)
  const handleSaveCallOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callModalEnquiry) return;
    if (!callNotes.trim()) {
      triggerToast('Please enter what the parent said during this call.');
      return;
    }

    const nextDateVal = nextCallDate ? `${nextCallDate}${nextCallTime ? ` ${nextCallTime}` : ''}` : undefined;
    await api.logCallOutcome(callModalEnquiry.id, {
      outcome: callOutcome,
      lead_temperature: callOutcome === 'Active' ? 'warm' : 'cold',
      note: callNotes.trim(),
      next_followup_date: nextDateVal,
    });

    const sName = callModalEnquiry.student_name;
    setCallModalEnquiry(null);
    setCallNotes('');
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    triggerToast(`Call analysis saved (${callOutcome}) for ${sName}!`);
  };

  // 7. Confirm SIS Convert
  const handleConfirmConvert = async () => {
    if (!convertModalEnquiry) return;
    const studentName = convertModalEnquiry.student_name;
    const feeAmt = Number(convertAdmissionFee);
    const feeStat = convertFeeStatus;
    const sec = convertSection;

    await api.convertEnquiryToStudent(convertModalEnquiry.id, {
      section: sec,
      feeAmount: feeAmt,
      feeStatus: feeStat,
      paymentMethod: convertPaymentMethod
    });

    setConvertModalEnquiry(null);
    const updated = await api.getEnquiries();
    setEnquiries(updated);

    if (feeStat === 'Paid') {
      triggerToast(`✓ ${studentName} enrolled in Section ${sec}! Admission Fee ₹${feeAmt.toLocaleString()} paid. Forwarded to Accounts for reconciliation.`);
    } else {
      triggerToast(`✓ ${studentName} enrolled in Section ${sec}! Admission Fee ₹${feeAmt.toLocaleString()} pending. Popped into Accounts Coordinator queue.`);
    }
  };

  // 8. Confirm Standalone Drop
  const handleConfirmStandaloneDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dropModalEnquiry) return;
    await api.dropEnquiry(dropModalEnquiry.id, standaloneDropReason, standaloneDropNote.trim() || undefined);
    setDropModalEnquiry(null);
    setStandaloneDropReason('Fee Structure High');
    setStandaloneDropNote('');
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    triggerToast('Lead marked as dropped and archived.');
  };

  // 9. Reopen Dropped Lead
  const handleReopenLead = async (id: number) => {
    await api.reopenEnquiry(id);
    const updated = await api.getEnquiries();
    setEnquiries(updated);
    triggerToast('Lead reopened and restored to active pipeline (previous drop reason saved to history).');
  };

  // 10. Export CSV
  const handleExportCsv = () => {
    const headers = [
      'Enquiry ID', 
      'Student Name', 
      'Parent Name', 
      'Target Grade', 
      'Phone', 
      'Source', 
      'Priority', 
      'Report Card', 
      'Birth Cert', 
      'Transfer Cert',
      'Stage', 
      'Next Call Date', 
      'Drop Reason',
      'Call History & Discussion Notes'
    ];
    const rows = enquiries.map(e => [
      e.id, 
      e.student_name, 
      e.parent_name, 
      e.target_grade, 
      e.phone, 
      e.source || 'Website',
      e.lead_temperature || 'warm',
      e.doc_report_card ? 'Yes' : 'No',
      e.doc_birth_cert ? 'Yes' : 'No',
      e.doc_transfer_cert ? 'Yes' : 'No',
      e.stage,
      e.next_followup_date || 'None',
      e.drop_reason || 'N/A',
      e.notes ? e.notes.replace(/\r?\n/g, ' | ') : 'No notes recorded'
    ]);
    exportToCsv('EDU360_Admissions_Pipeline', headers, rows);
    triggerToast('Admissions pipeline exported as CSV.');
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3">
          <Sparkles className="h-4 w-4 text-sky-400 dark:text-sky-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileDrawerOpen && (
        <div 
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs md:hidden"
          aria-hidden="true"
        />
      )}

      {/* ── Left Sidebar (Vertical Calling Menu) ── */}
      <aside className={`
        fixed md:sticky top-0 md:top-16 inset-y-0 md:inset-y-auto left-0 z-40 md:z-20
        h-screen md:h-[calc(100vh-4rem)] md:self-start
        ${mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        ${sidebarCollapsed ? 'md:w-[72px] w-[256px]' : 'w-[256px]'}
        transition-all duration-300 ease-in-out shrink-0 select-none
        bg-white text-slate-800 border-r border-slate-200/90
        dark:bg-[#0B101B] dark:text-slate-200 dark:border-r dark:border-slate-800/90
        flex flex-col justify-between overflow-hidden
      `}>
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Header Card */}
          <div className="flex h-16 items-center justify-between px-3.5 border-b border-slate-200/90 dark:border-slate-800/90 shrink-0">
            {!sidebarCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20 shrink-0">
                  AC
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">Admissions Desk</h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">Calling &amp; Intake Console</span>
                </div>
              </div>
            ) : (
              <div className="mx-auto h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20">
                AC
              </div>
            )}
            <button 
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className={`p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${sidebarCollapsed ? 'hidden' : 'hidden md:flex'}`}
              title="Collapse Sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setMobileDrawerOpen(false)}
              className="md:hidden p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              title="Close Sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {sidebarCollapsed && (
            <div className="hidden md:flex justify-center pt-2">
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                title="Expand Sidebar"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Quick Menu */}
          <div className="p-3 space-y-1">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1.5 block">
                Calling Views
              </span>
            )}
            {[
              { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard, badge: null, badgeType: 'blue' },
              { id: 'new_enquiries', label: "New / Today's Enquiries", icon: Sparkles, badge: newEnquiriesCount > 0 ? `${newEnquiriesCount} New` : '0', badgeType: newEnquiriesCount > 0 ? 'blue' : 'slate' },
              { id: 'followups', label: 'Follow-up Schedules', icon: Clock, badge: pendingFollowupsCount > 0 ? `${pendingFollowupsCount} Pending` : `${scheduledFollowupsCount}`, badgeType: pendingFollowupsCount > 0 ? 'rose' : 'emerald' },
              { id: 'all', label: 'All Inquiries', icon: Users, badge: `${enquiries.length}`, badgeType: 'slate' },
              { id: 'active', label: 'Active Leads ⚡', icon: Users, badge: `${activeCount}`, badgeType: 'blue' },
              { id: 'passive', label: 'Passive Leads 💤', icon: Users, badge: `${passiveCount}`, badgeType: 'slate' },
              { id: 'due_today', label: "Today's Follow-ups", icon: BellRing, badge: dueTodayCount > 0 ? `${dueTodayCount} Due` : 'Clear', badgeType: dueTodayCount > 0 ? 'amber' : 'emerald' },
              { id: 'converted', label: 'Enrolled Students (SIS)', icon: UserCheck, badge: `${convertedCount}`, badgeType: 'emerald' },
              { id: 'dropped', label: 'Dropped Inquiries', icon: UserX, badge: `${droppedCount}`, badgeType: 'slate' }
            ].map(item => {
              const Icon = item.icon;
              const active = crmFilter === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setCrmFilter(item.id as CrmFilter);
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between rounded-xl p-2.5 text-xs transition-all cursor-pointer ${
                    active 
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold shadow-sm shadow-[var(--primary)]/20' 
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                  title={item.label}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      item.badgeType === 'rose'
                        ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                        : item.badgeType === 'amber'
                        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                        : item.badgeType === 'emerald'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : item.badgeType === 'slate'
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200/90 dark:border-slate-800/90 shrink-0">
          {!sidebarCollapsed ? (
            <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-[11px] text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-800/60">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                CBSE 2026-27 Active Intake
              </span>
            </div>
          ) : (
            <div className="flex justify-center py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" title="CBSE 2026-27 Active Intake" />
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Canvas ── */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">

            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              title="Open Sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-2.5 py-0.5 text-xs font-bold border border-blue-200/60 dark:border-blue-800/60">
                  Admissions Coordinator Desk
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">Call Follow-ups &amp; SIS Enrollment</span>
              </div>
              <h1 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                Prospective Student Inquiries &amp; Calling Queue
              </h1>
            </div>
          </div>

          {/* Action Buttons: visible in Overview, New Enquiries, All Inquiries, and Active Pipeline */}
          {(crmFilter === 'overview' || crmFilter === 'new_enquiries' || crmFilter === 'all' || crmFilter === 'active') && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-sky-600" />
                <span>Export Pipeline</span>
              </button>

              <button
                onClick={() => {
                  setBulkCsvText('');
                  setBulkPreviewRows([]);
                  setShowBulkImportModal(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Bulk Import (CSV/Excel)</span>
              </button>

              <button
                onClick={() => {
                  setRegPhoneError(null);
                  setShowRegisterModal(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-4 py-2 text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Register New Enquiry</span>
              </button>
            </div>
          )}
        </div>

        {/* ── DASHBOARD OVERVIEW (Default Role Landing View) ── */}
        {crmFilter === 'overview' && (
          <div className="space-y-5">
            <AssignedDirectivesPanel
              domain="admissions"
              roleLabel="Admissions Coordinator"
              onToast={triggerToast}
            />
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setCrmFilter('new_enquiries')}
                className="text-left rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 shadow-xs hover:border-blue-400 dark:hover:border-blue-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">New Enquiries</span>
                  <Sparkles className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{newEnquiriesCount}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400">Website &amp; fresh unscheduled leads &rarr;</p>
              </button>

              <button
                type="button"
                onClick={() => setCrmFilter('followups')}
                className="text-left rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-4 shadow-xs hover:border-rose-400 dark:hover:border-rose-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Pending Follow-ups</span>
                  <AlertCircle className="h-4 w-4 text-rose-500" />
                </div>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{pendingFollowupsCount}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 group-hover:text-rose-600 dark:group-hover:text-rose-400">Time-passed scheduled calls &rarr;</p>
              </button>

              <button
                type="button"
                onClick={() => setCrmFilter('followups')}
                className="text-left rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-4 shadow-xs hover:border-amber-400 dark:hover:border-amber-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Upcoming Scheduled</span>
                  <Clock className="h-4 w-4 text-amber-500" />
                </div>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{scheduledFollowupsCount}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 group-hover:text-amber-600 dark:group-hover:text-amber-400">Planned callback queue &rarr;</p>
              </button>

              <button
                type="button"
                onClick={() => setCrmFilter('converted')}
                className="text-left rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-4 shadow-xs hover:border-emerald-400 dark:hover:border-emerald-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Enrolled (SIS)</span>
                  <UserCheck className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">{convertedCount}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">Total pipeline: {enquiries.length} &rarr;</p>
              </button>
            </div>

            {/* Section 1: New & Website Enquiries (Separate from Scheduled Follow-ups) */}
            <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                    <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <span>New &amp; Today&apos;s Enquiries (Unscheduled)</span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 text-[10px] font-bold">
                        {newEnquiriesCount} New
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Fresh website &amp; walk-in enquiries awaiting first contact. Scheduling a follow-up moves them into the Follow-up Tracker below.
                    </p>
                  </div>
                </div>
                {newEnquiriesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCrmFilter('new_enquiries')}
                    className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-950 text-blue-700 dark:text-blue-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>View All ({newEnquiriesCount})</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {newEnquiriesList.length === 0 ? (
                <div className="py-5 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                  No unscheduled new enquiries right now. New website form submissions will appear here first.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {newEnquiriesList.slice(0, 6).map((enq) => (
                    <div
                      key={enq.id}
                      onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-blue-400 dark:hover:border-blue-600 transition-all"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 dark:text-white truncate">{enq.student_name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {enq.target_grade} &bull; {enq.parent_name}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300">
                            {enq.source || 'Website'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                          <a
                            href={`tel:${enq.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 font-mono font-bold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <Phone className="h-3 w-3" />
                            <span>{enq.phone}</span>
                          </a>
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">New Lead</span>
                        </div>
                        {enq.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900/70 rounded-lg px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-700/70 line-clamp-2">
                            {enq.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openScheduleModal(enq)}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Calendar className="h-3 w-3" />
                          <span>Schedule Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                          className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold flex items-center justify-center cursor-pointer"
                          title="Open Lead Dossier"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 2: Follow-up Schedule & Pending Tracker */}
            <FollowupQueueCard
              refreshKey={followupRefreshKey}
              onUpdated={async () => {
                await loadData();
                triggerToast('Follow-up outcome saved & lead status updated!');
              }}
            />
          </div>
        )}

        {/* ── FOLLOW-UP SCHEDULES VIEW ── */}
        {crmFilter === 'followups' && (
          <div className="space-y-4">
            <div className={`p-4 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
              dueTodayCount > 0 
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200' 
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  dueTodayCount > 0 ? 'bg-amber-500 text-white animate-pulse' : 'bg-emerald-500 text-white'
                }`}>
                  <PhoneCall className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold">
                    {dueTodayCount > 0 
                      ? `Today's Follow-up Queue: ${dueTodayCount} Call${dueTodayCount > 1 ? 's' : ''} Scheduled for Today`
                      : `All Follow-up Calls Completed for Today!`}
                  </h3>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    {dueTodayCount > 0 
                      ? 'Connect with parents, log what they said, and either schedule the next date or convert to SIS.'
                      : 'No pending calls in queue right now. You can check new enquiries, active or passive leads.'}
                  </p>
                </div>
              </div>
              {dueTodayCount > 0 && (
                <button
                  onClick={() => setCrmFilter('due_today')}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 self-start md:self-auto"
                >
                  <span>View Today&apos;s Calls ({dueTodayCount})</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <FollowupQueueCard
              refreshKey={followupRefreshKey}
              onUpdated={async () => {
                await loadData();
                triggerToast('Follow-up outcome saved & lead status updated!');
              }}
            />
          </div>
        )}

        {/* ── ENQUIRY PIPELINE LIST VIEWS (New Enquiries / All / Active / Passive / Due Today / Enrolled / Dropped) ── */}
        {crmFilter !== 'overview' && crmFilter !== 'followups' && (
          <>
        {/* ── Search Bar & View Title ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>
              {crmFilter === 'new_enquiries' ? "New / Today's Enquiries (Unscheduled)"
                : crmFilter === 'due_today' ? "Today's Follow-up Queue"
                : crmFilter === 'active' ? "Active Leads (Engaged / Immediate Follow-up)"
                : crmFilter === 'passive' ? "Passive Leads (Nurturing Queue)"
                : crmFilter === 'converted' ? "Enrolled Students (SIS)"
                : crmFilter === 'dropped' ? "Dropped / Archived Inquiries"
                : "All Inquiries"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60 text-[11px] font-mono">
              {filteredEnquiries.length} Inquiries
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Search Box */}
            <div className="relative min-w-[220px] sm:min-w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search student, parent, phone, grade..."
                className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Clear Filters Button */}
            {(crmFilter !== 'all' || Boolean(searchQuery.trim())) && (
              <button
                type="button"
                onClick={() => {
                  setCrmFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-3 py-1.5 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer animate-in fade-in shrink-0"
                title="Reset all filters"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* ── Enquiry Cards Grid ── */}
        {filteredEnquiries.length === 0 ? (
          <div className="text-center py-14 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 flex flex-col items-center justify-center">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {crmFilter === 'due_today' ? "No Calls Due for Today" : crmFilter === 'passive' ? "No Passive Leads" : "No Leads Found"}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {crmFilter === 'due_today' 
                ? "You have finished all scheduled calls for today, or no calls are due right now." 
                : "No student records matched this filter criteria."}
            </p>
            {(crmFilter !== 'all' || Boolean(searchQuery.trim())) && (
              <button
                type="button"
                onClick={() => {
                  setCrmFilter('all');
                  setSearchQuery('');
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEnquiries.map(enq => {
              const due = isDueToday(enq);
              const temp = enq.lead_temperature || 'warm';
              return (
                <div 
                  key={enq.id}
                  onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                  className={`rounded-2xl border bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs transition-all flex flex-col justify-between cursor-pointer group hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 ${
                    due 
                      ? 'border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/20' 
                      : enq.stage === 'converted'
                      ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/10'
                      : enq.stage === 'dropped'
                      ? 'border-slate-200 dark:border-slate-800 opacity-80'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Card Top: Student Name & Priority / Source Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span 
                            className="text-xs font-black text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1 truncate"
                            title="Open 360° Lead Dossier"
                          >
                            <span>{enq.student_name}</span>
                            <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 text-blue-600 dark:text-blue-400" />
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {enq.target_grade}
                          </span>
                        </div>

                        {/* Parent & 1-Click Phone Dial/Copy */}
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{enq.parent_name}</span>
                          <span>•</span>
                          <div 
                            className="flex items-center gap-1 font-mono font-bold text-blue-600 dark:text-blue-400"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a href={`tel:${enq.phone}`} className="hover:underline flex items-center gap-1" title="Call directly">
                              <Phone className="h-3 w-3" />
                              {enq.phone}
                            </a>
                            <button
                              onClick={(e) => handleCopyPhone(enq.phone, e)}
                              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              title="Copy Phone Number"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Right Badges: Temperature (Click to toggle) & Source */}
                      <div className="flex flex-col items-end gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {/* 1-Click Lead Status Pill (Active / Passive ONLY) */}
                        {enq.stage !== 'converted' && enq.stage !== 'dropped' && (
                          <button
                            onClick={(e) => handleToggleTemperature(enq, e)}
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-transform hover:scale-105 ${
                              temp !== 'cold'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                            }`}
                            title="Click to toggle status: Passive ↔ Active"
                          >
                            {temp !== 'cold' ? <Zap className="h-3 w-3 text-emerald-600" /> : <Snowflake className="h-3 w-3 text-slate-400" />}
                            <span>{temp !== 'cold' ? 'Active' : 'Passive'}</span>
                          </button>
                        )}

                        {/* Source Pill */}
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                          {enq.source || 'Website'}
                        </span>
                      </div>
                    </div>

                    {/* Due Today Alert / Next Call Date */}
                    {enq.next_followup_date && enq.stage !== 'converted' && enq.stage !== 'dropped' && (
                      <div className={`flex items-center justify-between text-[11px] p-2 rounded-xl font-bold ${
                        due 
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800' 
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {due ? '🔔 Follow-up Due Today!' : 'Next Scheduled Call:'}
                        </span>
                        <span className="font-mono">{enq.next_followup_date}</span>
                      </div>
                    )}

                    {/* Drop Reason (If dropped) */}
                    {enq.stage === 'dropped' && enq.drop_reason && (
                      <div className="flex items-center justify-between text-[11px] p-2 rounded-xl font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60">
                        <span>Drop Reason:</span>
                        <span className="font-bold">{enq.drop_reason}</span>
                      </div>
                    )}

                    {/* Call History & Discussion Notes Snippet */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Recent Call Notes &amp; Discussion:
                      </span>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 max-h-20 overflow-y-auto space-y-1 whitespace-pre-line">
                        {enq.notes ? (
                          enq.notes
                        ) : (
                          <span className="text-slate-400 italic">No notes recorded yet. Click card to view dossier &amp; log call.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80" onClick={(e) => e.stopPropagation()}>
                    {enq.stage !== 'converted' && enq.stage !== 'dropped' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openConvertModal(enq);
                          }}
                          className="flex-[8] min-w-0 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          title="Single Click Enrollment - Convert Lead directly into Enrolled Student in SIS"
                        >
                          <UserCheck className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Single Click Enrollment (SIS)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                          className="flex-[2] py-2 px-2 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-white dark:border-slate-700 shadow-xs text-xs font-bold transition-all flex items-center justify-center cursor-pointer"
                          title="Inspect Lead, Schedule Follow-up & Log Call Outcome"
                          aria-label="Inspect Lead"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                    ) : enq.stage === 'converted' ? (
                      <div className="w-full flex items-center justify-between text-xs py-1">
                        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          Enrolled in SIS
                        </span>
                        <button
                          type="button"
                          onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <span>View Details</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-full flex items-center justify-between text-xs py-1">
                        <button
                          type="button"
                          onClick={() => router.push(`/admissions_coordinator/leads/${enq.id}`)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                        >
                          <span>View Details</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReopenLead(enq.id)}
                          className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" /> Reopen Lead
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
        <Footer />
        </main>

      {/* ── MODAL 0: SCHEDULE FOLLOW-UP (DATE + TIME) ── */}
      {scheduleModalEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-blue-600" />
                  Schedule Follow-up Call
                </h3>
                <p className="text-[11px] text-slate-500">
                  Student: <b>{scheduleModalEnquiry.student_name}</b> ({scheduleModalEnquiry.target_grade}) · {scheduleModalEnquiry.parent_name}
                </p>
              </div>
              <button onClick={() => setScheduleModalEnquiry(null)} className="cursor-pointer">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600 dark:hover:text-white" />
              </button>
            </div>
            <form onSubmit={handleScheduleFollowup} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Follow-up Date *</label>
                  <input
                    type="date"
                    required
                    value={scheduleDate}
                    onChange={e => setScheduleDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Follow-up Time *</label>
                  <input
                    type="time"
                    required
                    value={scheduleTime}
                    onChange={e => setScheduleTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Reminder Note (Optional)</label>
                <input
                  type="text"
                  value={scheduleNote}
                  onChange={e => setScheduleNote(e.target.value)}
                  placeholder="e.g. Confirm fee structure & demo slot"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <p className="text-[10px] text-slate-500">
                On the scheduled date, this lead automatically appears in <b>Today&apos;s Calling Queue 🔔</b>. Once attended, click <b>Done</b> to log call analysis.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setScheduleModalEnquiry(null)} className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer">
                  Schedule Call
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 1: CALL ANALYSIS & OUTCOME (AFTER CLICKING DONE) ── */}
      {callModalEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <PhoneCall className="h-4 w-4 text-emerald-600" />
                  Call Analysis &amp; Outcome Sheet
                </h3>
                <p className="text-[11px] text-slate-500">
                  Student: <b>{callModalEnquiry.student_name}</b> ({callModalEnquiry.target_grade}) · Parent: {callModalEnquiry.parent_name} ({callModalEnquiry.phone})
                </p>
              </div>
              <button onClick={() => setCallModalEnquiry(null)} className="cursor-pointer">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600 dark:hover:text-white" />
              </button>
            </div>

            <form onSubmit={handleSaveCallOutcome} className="space-y-4 text-xs">
              {/* Lead Classification: Active or Passive ONLY */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Lead Status After Call (Active / Passive) *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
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

              {/* Discussion Notes Input */}
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  What did the parent say? (Call Analysis Notes) *
                </label>
                <textarea 
                  rows={3}
                  required
                  value={callNotes} 
                  onChange={e => setCallNotes(e.target.value)} 
                  placeholder="e.g. Spoke with mother. She inquired about online timing & fee installment plan." 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Optional Next Follow-up Date + Time */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Next Follow-up Date (Optional)</label>
                  <input
                    type="date"
                    value={nextCallDate}
                    onChange={e => setNextCallDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Next Follow-up Time</label>
                  <input
                    type="time"
                    value={nextCallTime}
                    onChange={e => setNextCallTime(e.target.value)}
                    disabled={!nextCallDate}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCallModalEnquiry(null)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Save Call Outcome ✓
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: Bulk Import Prospective Student Inquiries (CSV / Excel) ── */}
      {showBulkImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 animate-in fade-in zoom-in-95">
            
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shadow-xs">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    Bulk Import Student Inquiries (CSV / Excel)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Fast-track prospective student onboarding matching the standard enquiry intake form.
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowBulkImportModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Step 1: Format Guidance & Example Table */}
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  <span className="text-xs font-black text-emerald-950 dark:text-emerald-200">
                    Required Column Format (Matching Standard Single Registration)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-xs font-bold shadow-xs hover:bg-emerald-50 dark:hover:bg-slate-700 transition-all cursor-pointer self-start sm:self-auto"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Example CSV Template</span>
                </button>
              </div>

              <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80 leading-relaxed">
                Your CSV or Excel columns should follow this structure. You can download the pre-filled template above or copy-paste directly.
              </p>

              {/* Example Format Visual Table */}
              <div className="overflow-x-auto rounded-xl border border-emerald-200/60 dark:border-emerald-900/40 bg-white/80 dark:bg-slate-900/80">
                <table className="w-full text-left text-[11px] border-collapse font-sans">
                  <thead>
                    <tr className="bg-emerald-100/60 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold border-b border-emerald-200/60 dark:border-emerald-900/40">
                      <th className="p-2">student_name *</th>
                      <th className="p-2">target_grade *</th>
                      <th className="p-2">parent_name *</th>
                      <th className="p-2">email</th>
                      <th className="p-2">phone *</th>
                      <th className="p-2">source</th>
                      <th className="p-2">lead_temperature</th>
                      <th className="p-2">notes</th>
                      <th className="p-2">next_followup_date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100/50 dark:divide-emerald-900/20 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                    <tr>
                      <td className="p-2 font-bold font-sans">Aarav Sharma</td>
                      <td className="p-2">Grade 8</td>
                      <td className="p-2 font-sans">Dr. Rajeev Sharma</td>
                      <td className="p-2">rajeev.sharma@example.com</td>
                      <td className="p-2">+91 98490 22114</td>
                      <td className="p-2">Website</td>
                      <td className="p-2 text-rose-600 font-bold">hot</td>
                      <td className="p-2 font-sans truncate max-w-[120px]">CBSE Class 8 Inquiry</td>
                      <td className="p-2">2026-10-30</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold font-sans">Meera Patel</td>
                      <td className="p-2">Grade 6</td>
                      <td className="p-2 font-sans">Suresh Patel</td>
                      <td className="p-2">suresh.patel@gmail.com</td>
                      <td className="p-2">+91 98220 11223</td>
                      <td className="p-2">Walk-in</td>
                      <td className="p-2 text-amber-600 font-bold">warm</td>
                      <td className="p-2 font-sans truncate max-w-[120px]">Relocating from Pune</td>
                      <td className="p-2">2026-11-02</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step 2: Upload or Paste CSV */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-black shadow-xs flex items-center justify-center">
                    2
                  </span>
                  <label className="text-xs font-black text-slate-900 dark:text-white">
                    Upload CSV File OR Paste Raw CSV Rows
                  </label>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors">
                  <Upload className="h-3.5 w-3.5 text-blue-600" />
                  <span>Browse .CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={5}
                value={bulkCsvText}
                onChange={e => handleParseCsvInput(e.target.value)}
                placeholder="Paste CSV rows here (e.g. Aarav Sharma, Grade 8, Dr. Rajeev Sharma, rajeev.sharma@example.com, +91 98490 22114, Website, hot, CBSE Class 8 Inquiry, 2026-10-30)..."
                className="w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 font-mono text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
              />
            </div>

            {/* Step 3: Parsed Rows Preview & Validation */}
            {bulkPreviewRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                      3
                    </span>
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      Parsed Leads Preview ({bulkPreviewRows.filter(r => r.isValid).length} Valid, {bulkPreviewRows.filter(r => !r.isValid).length} Invalid)
                    </span>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    bulkPreviewRows.every(r => r.isValid)
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {bulkPreviewRows.filter(r => r.isValid).length} Ready for Pipeline
                  </span>
                </div>

                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-bold sticky top-0">
                      <tr>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Student</th>
                        <th className="p-2.5">Grade</th>
                        <th className="p-2.5">Parent</th>
                        <th className="p-2.5">Email</th>
                        <th className="p-2.5">Phone</th>
                        <th className="p-2.5">Priority</th>
                        <th className="p-2.5">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                      {bulkPreviewRows.map((row, idx) => (
                        <tr key={idx} className={row.isValid ? '' : 'bg-rose-50/50 dark:bg-rose-950/20'}>
                          <td className="p-2.5">
                            {row.isValid ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                                <Check className="h-3 w-3" />
                                Valid
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-800" title={row.errorMsg}>
                                <AlertCircle className="h-3 w-3" />
                                {row.errorMsg || 'Invalid'}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 font-bold text-slate-900 dark:text-white">{row.student_name || '—'}</td>
                          <td className="p-2.5 font-medium">{row.target_grade}</td>
                          <td className="p-2.5">{row.parent_name}</td>
                          <td className="p-2.5 font-mono text-[11px] text-slate-500">{row.email || '—'}</td>
                          <td className="p-2.5 font-mono text-[11px]">{row.phone}</td>
                          <td className="p-2.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              row.lead_temperature !== 'cold'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {row.lead_temperature !== 'cold' ? 'Active' : 'Passive'}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-500 truncate max-w-[120px]">{row.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowBulkImportModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={bulkImporting || bulkPreviewRows.filter(r => r.isValid).length === 0}
                onClick={handleExecuteBulkImport}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
              >
                {bulkImporting ? (
                  <>
                    <RotateCcw className="h-4 w-4 animate-spin" />
                    <span>Importing into Pipeline...</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>Import {bulkPreviewRows.filter(r => r.isValid).length} Inquiries into Pipeline</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ── MODAL 2: REGISTER NEW ENQUIRY (WITH SOURCE & PRIORITY) ── */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Register New Prospective Student</h3>
                <p className="text-[11px] text-slate-500">Capture initial student details, source, and priority</p>
              </div>
              <button onClick={() => setShowRegisterModal(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600 dark:hover:text-white" />
              </button>
            </div>
            <form onSubmit={handleRegisterEnquiry} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Student Name *</label>
                  <input 
                    type="text" 
                    required
                    value={regStudentName} 
                    onChange={e => setRegStudentName(e.target.value)} 
                    placeholder="e.g. Kavya Reddy" 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Target Grade *</label>
                  <select 
                    value={regGrade} 
                    onChange={e => setRegGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Class 6">Class 6</option>
                    <option value="Class 7">Class 7</option>
                    <option value="Class 8">Class 8</option>
                    <option value="Class 9">Class 9</option>
                    <option value="Class 10">Class 10</option>
                    <option value="Class 11">Class 11</option>
                    <option value="Class 12">Class 12</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Parent / Guardian Name *</label>
                  <input 
                    type="text" 
                    required
                    value={regParentName} 
                    onChange={e => setRegParentName(e.target.value)} 
                    placeholder="e.g. Mr. Rajesh Reddy" 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Phone Number *</label>
                  <input 
                    type="tel" 
                    required
                    value={regPhone} 
                    onChange={e => {
                      const cleanVal = e.target.value.replace(/[^0-9+\-\s]/g, '');
                      setRegPhone(cleanVal);
                      if (regPhoneError) setRegPhoneError(null);
                    }} 
                    placeholder="e.g. +91 98450 12345" 
                    className={`w-full rounded-xl border p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                      regPhoneError 
                        ? 'border-rose-500 focus:ring-rose-500/20' 
                        : 'border-slate-300 dark:border-slate-700 focus:ring-blue-500/20'
                    }`}
                  />
                  {regPhoneError && (
                    <p className="text-[11px] text-rose-500 font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      <span>{regPhoneError}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Source & Priority Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Lead Source</label>
                  <select 
                    value={regSource} 
                    onChange={e => setRegSource(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Website Form">Website Form (Online)</option>
                    <option value="Parent Referral">Parent / Teacher Referral</option>
                    <option value="Social Media Ad">Social Media Ad (Meta/Google)</option>
                    <option value="Direct Call / Walk-in">Direct Call / Walk-in</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Initial Lead Category</label>
                  <select 
                    value={regCategory} 
                    onChange={e => setRegCategory(e.target.value as 'active' | 'passive')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  >
                    <option value="passive">💤 Passive Lead (New / Nurturing)</option>
                    <option value="active">⚡ Active Lead (Engaged / Follow-up)</option>
                  </select>
                </div>
              </div>



              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Initial Note (Optional)</label>
                  <input 
                    type="text" 
                    value={regNotes} 
                    onChange={e => setRegNotes(e.target.value)} 
                    placeholder="e.g. Inquired about online schedule" 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">First Call Date (Optional)</label>
                  <input 
                    type="date" 
                    value={regFollowupDate} 
                    onChange={e => setRegFollowupDate(e.target.value)} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 font-bold shadow-xs cursor-pointer"
                >
                  Save Enquiry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: OFFICIAL SIS ENROLLMENT (IMAGE 1 PARITY) ── */}
      <ConfirmEnrollmentModal
        isOpen={!!convertModalEnquiry}
        onClose={() => setConvertModalEnquiry(null)}
        enquiry={convertModalEnquiry}
        onSuccess={async (creds, msg) => {
          const updated = await api.getEnquiries();
          setEnquiries(updated);
          setConvertModalEnquiry(null);
          triggerToast(msg || `✓ ${convertModalEnquiry?.student_name} enrolled in SIS!`);
        }}
      />

      {/* Document Viewer / Preview & Download Modal */}
      <DocumentViewerModal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        document={previewDocData}
      />
    </div>
  );
}
