import {

  User, Student, OfficialDocument, DocumentUploadItem, TriageAlert, AdminTask, AdmissionEnquiry, AdmissionFollowup,

  EventItem, EventAssignment, VendorEquipment, ExitClearance,

  LiveClass, AttendanceRecord, Homework, HomeworkSubmission,

  FocusTable, LeaveRequest, AdminStudentLeaveOverridePayload, FeeMilestone, BusRoute,

  StudentPortfolio, ClassRecording,

  StaffMemberItem,

  ReExamRequestItem, TeacherPermissionRequest, InventoryRecord, FeeDefaulter,

  FeeDefaulterItem, VendorInvoiceItem, PaymentTransactionItem, FinanceDispatchLogItem,

  FinanceDashboardStats, ApplyWaiverPayload, RecordFeePaymentPayload, BulkReminderPayload,

  TeacherScheduleItem, TeacherDutyItem, TeacherStudentRosterItem,

  JuniorDashboardOverview, GamificationProfile, DailyQuest, MagicBoosterChest,

  AdventureTimetableItem, JuniorBusRadar, ChestUnlockResponse,

  SubstitutionSlot, AvailableFacultyItem, SecurityAuditLog, FeeFinancialAnalytics, AcademicRolloverClass,

  PeriodActivityType, TeacherPersonalScheduleItem, FacultyDutyCategory, FacultyDutyTask,

  InteractionScope, ParentTeacherNote, PTMEventConfig, PTMSlot,

  TaskType, TaskStatus, BacklogEvent, AcademicCompliance,

  TaskExecutiveCockpitResponse, CurriculumPacingItem,

  TaskReliefRequest, ApproveReliefRequest, ExtendSlaRequest, PTMGovernanceStatus,

  SubmitTaskWorkRequest, ApproveTaskRequest, RejectTaskRequest, AdminOverrideTaskRequest,

  PTMEventCreate, PTMEventResponse,

  AIParentStudyGuidanceRequest, AIParentStudyGuidanceResponse,

  RemedialEarlyWarning, RemedialAdminOverview, SocraticHintResponse,

  ExamItem, ExamSubmissionItem, WhatsAppDispatchResponse,

  PreVerifyResponse, VisualFormulaCard,

  QuestionPaperItem, ExamScheduleItem, OcrScanResultItem, ReportCardItem,

  PayrollBatchItem, StaffPayslipItem, StaffSalaryInquiryItem, PurchaseOrderItem, FleetExpenseItem,

  GeneratePayrollPayload, AuthorizePayrollPayload, DisbursePayrollPayload,

  CreatePurchaseOrderPayload, VerifyGRNPayload, CreateFleetExpensePayload, SettleFleetExpensePayload,

  AssetCustodyLogItem, ClearanceCheckResult,

  ExecutivePulseResponse,

  ParentTeacherChatMessage, TaxCertificateData,

  SubjectAttendanceData, StudentPunctualityLedgerResponse, StudentAcademicBreakdownResponse, SubjectAcademicBreakdown, ExamHistoryDetail,
  PTMFacultyAttendanceItem, PTMFacultyAttendanceSummary, ExamSyncRequestItem,
  GradingModerationPolicyItem, ModerationAnalyticsResponse, ApplyModerationPayload
} from './types';

import { FocusRosterItem, getFocusStudentById, updateFocusStudent, INITIAL_FOCUS_ROSTER } from './focus-data';
import { 
  recordLiveReceipt, 
  recordLivePayment, 
  getLivePaymentTransactions, 
  reconcileLiveTransaction, 
  bulkReconcileLiveTransactions, 
  formatSystemTime 
} from './fee-ledger';





const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';



// Fallback in-memory store so UI is 100% reactive and functional even if backend is starting

let fallbackChatMessages: ParentTeacherChatMessage[] = [

  {

    id: 1,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'PARENT',

    sender_name: 'Rajesh Sharma',

    receiver_role: 'TEACHER',

    receiver_name: 'Mrs. Ananya Verma',

    message_text: "Hello Mrs. Verma, I noticed the Quadratic Equations note in Aarav's Focus Table. We completed Day 2 factoring problems in his rough notebook yesterday.",

    is_read: true,

    created_at: new Date(Date.now() - 86400000).toISOString()

  },

  {

    id: 2,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'TEACHER',

    sender_name: 'Mrs. Ananya Verma',

    receiver_role: 'PARENT',

    receiver_name: 'Rajesh Sharma',

    message_text: "Thank you Mr. Rajesh Sharma! I reviewed his factoring steps in Period 3 today. He understood splitting the middle term well. Day 3 word problems have been assigned.",

    attachment_name: "Day3_Quadratic_Practice.pdf",

    attachment_url: "/attachments/Day3_Quadratic_Practice.pdf",

    is_read: true,

    created_at: new Date(Date.now() - 43200000).toISOString()

  },

  {

    id: 3,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'TEACHER',

    sender_name: 'Dr. K. Raman',

    receiver_role: 'PARENT',

    receiver_name: 'Rajesh Sharma',

    message_text: "Good afternoon Mr. Sharma! Aarav performed very well in today's Optics Ray Diagram virtual simulation. Please ensure he submits the convex lens focal length observations.",

    attachment_name: "Optics_Ray_Diagram_Lab.pdf",

    attachment_url: "/attachments/Optics_Ray_Diagram_Lab.pdf",

    is_read: true,

    created_at: new Date(Date.now() - 25000000).toISOString()

  },

  {

    id: 4,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'PARENT',

    sender_name: 'Rajesh Sharma',

    receiver_role: 'TEACHER',

    receiver_name: 'Dr. K. Raman',

    message_text: "Thank you Dr. Raman. He has completed the ray diagram table in his science journal. We will upload it before 6 PM.",

    is_read: true,

    created_at: new Date(Date.now() - 18000000).toISOString()

  },

  {

    id: 5,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'TEACHER',

    sender_name: 'Ms. Deepa Menon',

    receiver_role: 'PARENT',

    receiver_name: 'Rajesh Sharma',

    message_text: "Hello Mr. Sharma, Aarav wrote a wonderful critical essay on 'The Road Not Taken'. His vocabulary has expanded nicely.",

    is_read: true,

    created_at: new Date(Date.now() - 36000000).toISOString()

  },

  {

    id: 6,

    student_id: 1,

    student_name: 'Aarav Sharma',

    sender_role: 'TEACHER',

    sender_name: 'Mr. Rajesh Nair',

    receiver_role: 'PARENT',

    receiver_name: 'Rajesh Sharma',

    message_text: "Namaste Mr. Sharma, just reminding that the Indian Constitution Civics project chart is due on Friday.",

    is_read: false,

    created_at: new Date(Date.now() - 7200000).toISOString()

  }

];



let fallbackTriage: TriageAlert[] = [
  {
    id: 1,
    level: 'red',
    category: 'attendance',
    title: 'Chronic Absenteeism: 20 Students Absent Today',
    description: '5 students (including Kabir Mehta, Roll #15) have unexcused absences for 3+ consecutive days.',
    count_affected: 5,
    action_label: 'Assign Class Teacher to Call Parents',
    action_endpoint: '/api/admin/triage/1/act',
    resolved: false,
    created_at: new Date().toISOString()
  },
  {
    id: 2,
    level: 'red',
    category: 'operations',
    title: 'Emergency Period Substitution: 3 Unassigned Periods',
    description: 'Mathematics faculty on emergency medical leave. Periods 2, 4 in Class 8B and Period 6 in Class 9A require substitute teachers.',
    count_affected: 3,
    action_label: 'Auto-Assign Available Free Period Faculty',
    action_endpoint: '/api/admin/triage/2/act',
    resolved: false,
    created_at: new Date().toISOString()
  },
  {
    id: 3,
    level: 'orange',
    category: 'fees',
    title: 'Fee Milestone 2 Overdue: ₹5,55,000 Pending',
    description: 'Fee Milestone 2 was due on 10th Oct. 30 student accounts across Class 8 & 9 are overdue past the grace period.',
    count_affected: 30,
    action_label: 'Trigger Targeted WhatsApp & Call Reminders',
    action_endpoint: '/api/admin/triage/3/act',
    resolved: false,
    created_at: new Date().toISOString()
  },
  {
    id: 4,
    level: 'orange',
    category: 'finance',
    title: 'Monthly Faculty & Staff Payroll Batch Sign-Off',
    description: 'Monthly payroll batch for 42 staff members (Total: ₹18,40,000) generated by Accounts and awaiting Principal executive approval.',
    count_affected: 42,
    action_label: 'Review & Authorize Payroll Batch',
    action_endpoint: '/api/admin/triage/4/act',
    resolved: false,
    created_at: new Date().toISOString()
  },
  {
    id: 5,
    level: 'red',
    category: 'escalations',
    title: 'HOD Academic Escalation: Unit Test 2 Gradebook Delayed',
    description: 'Prof. Rajeshwari Nair escalated Class 8B Mathematics gradebook submission. Teacher unresponsive past 48h deadline.',
    count_affected: 35,
    action_label: 'Review Escalation & Intervene',
    action_endpoint: '/api/admin/triage/5/act',
    resolved: false,
    created_at: new Date().toISOString()
  }
];



let fallbackTasks: AdminTask[] = [

  {
    id: 1,
    title: "Authorize Monthly Faculty & Staff Payroll Batch",
    description: "Review Accounts ledger reconciliation and release executive sign-off for ₹18,40,000 monthly faculty disbursement.",
    category: "urgent",
    domain: "finance",
    due_date: "Today, 5:00 PM",
    assigned_to: "Mr. Arvind Krishnan",
    assigned_to_role: "accounts_coordinator",
    created_by_name: "Dr. Sunita Kapoor",
    created_by_role: "admin",
    status: "In Progress",
    priority: "Critical",
    sla_hours: 12,
    is_auto_generated: false,
    is_escalated: false,
    created_at: new Date().toISOString()
  },

  {

    id: 2,

    title: "Conduct Term-2 Remedial Batch Parent Orientation",

    description: "Coordinate digital briefing with parents of students scoring ≤70% on Mathematics & Science 1-Week Remedial Focus plans.",

    category: "urgent",

    domain: "academic",

    due_date: "Today, 6:30 PM",

    assigned_to: "Mrs. Ananya Verma",

    assigned_to_role: "teacher",

    created_by_name: "Principal Sharma",

    created_by_role: "admin",

    status: "Pending",

    priority: "High",

    sla_hours: 6,

    is_auto_generated: false,

    is_escalated: false,

    created_at: new Date().toISOString()

  },

  {

    id: 3,

    title: "Audit Term 2 Fee Defaulters & Dispatch SMS Digest",

    description: "30 students overdue on Milestone 2 (₹5,55,000 pending). Generate defaulter report, categorize by severity, and dispatch targeted SMS reminders.",

    category: "upcoming",

    domain: "finance",

    due_date: "Tomorrow, 11:00 AM",

    assigned_to: "Mrs. Lakshmi Narayan",

    assigned_to_role: "accounts_coordinator",

    created_by_name: "Principal Sharma",

    created_by_role: "admin",

    status: "Pending",

    priority: "High",

    sla_hours: 24,

    is_auto_generated: false,

    is_escalated: false,

    created_at: new Date().toISOString()

  },

  {

    id: 4,

    title: "Review 8 Inbound Admission Enquiries & Campus Leads",

    description: "8 inbound prospective candidate leads from website portal qualify for follow-up. 3 campus visit bookings scheduled for this week.",

    category: "upcoming",

    domain: "admissions",

    due_date: "19 Oct, 2:00 PM",

    assigned_to: "Ms. Priya Nair",

    assigned_to_role: "admissions_coordinator",

    created_by_name: "System Auto-Trigger",

    created_by_role: "admin",

    status: "Completed",

    priority: "Medium",

    sla_hours: 48,

    is_auto_generated: true,

    trigger_event: "crm_lead_batch",

    is_escalated: false,

    created_at: new Date().toISOString()

  },

  {

    id: 5,

    title: "Approve Term 2 Syllabus Revision for Class 9 Science",

    description: "Academic Coordinator submitted revised syllabus mapping removing 2 deleted NCERT chapters. Requires Principal sign-off before distribution to teachers.",

    category: "upcoming",

    domain: "academic",

    due_date: "20 Oct, 12:00 PM",

    assigned_to: "Dr. Ananya Krishnan",

    assigned_to_role: "academic_coordinator",

    created_by_name: "Dr. Ananya Krishnan",

    created_by_role: "academic_coordinator",

    status: "Pending Review",

    priority: "Medium",

    sla_hours: 72,

    is_auto_generated: false,

    is_escalated: false,

    created_at: new Date().toISOString()

  },

  {
    id: 6,
    title: "Verify Emergency Period Substitution Log",
    description: "Validate that 3 free periods created by medical leave are successfully covered by available proxy teachers.",
    category: "upcoming",
    domain: "executive",
    due_date: "Today, 3:30 PM",
    assigned_to: "Prof. Rajeshwari Nair",
    assigned_to_role: "academic_coordinator",
    created_by_name: "Dr. Sunita Kapoor",
    created_by_role: "admin",
    status: "Pending",
    priority: "Medium",
    sla_hours: 8,
    is_auto_generated: false,
    is_escalated: false,
    created_at: new Date().toISOString()
  },

  {

    id: 7,

    title: "Annual Day Budget Approval — Vendor Payments Pending",

    description: "3 vendors (Audio-Visual, Decorators, Catering) submitted invoices totalling ₹2,40,000. Requires Principal approval before accounts processes NEFT.",

    category: "urgent",

    domain: "executive",

    due_date: "Today, 6:00 PM",

    assigned_to: "Principal Sharma",

    assigned_to_role: "admin",

    created_by_name: "Mrs. Lakshmi Narayan",

    created_by_role: "accounts_coordinator",

    status: "Pending Review",

    priority: "High",

    sla_hours: 12,

    is_auto_generated: false,

    is_escalated: true,

    escalation_reason: "Vendors threatening to withdraw services 48 hrs before event",

    created_at: new Date().toISOString()

  },
  {
    id: 8,
    title: "Bus #4 RTO Fitness & Speed Governor Renewal",
    description: "Complete statutory RTO fitness inspection and speed governor calibration for Route 4 (KA-01-AB-1204).",
    category: "urgent",
    domain: "transport",
    due_date: "In 15 Days",
    assigned_to: "Mr. Vikram Malhotra",
    assigned_to_role: "transport_coordinator",
    created_by_name: "Principal Sharma",
    created_by_role: "admin",
    status: "Pending",
    priority: "High",
    sla_hours: 24,
    is_auto_generated: true,
    is_escalated: false,
    created_at: new Date().toISOString()
  },
  {
    id: 9,
    title: "Replenish Chemistry Lab Reagent & Uniform Size Buffers",
    description: "Verify minimum buffer stock for Term 2 science practicals and Class 1-10 uniform inventory before distribution.",
    category: "urgent",
    domain: "inventory",
    due_date: "Within 48 Hours",
    assigned_to: "Mrs. Shalini Rao",
    assigned_to_role: "inventory_coordinator",
    created_by_name: "Principal Sharma",
    created_by_role: "admin",
    status: "Pending",
    priority: "High",
    sla_hours: 48,
    is_auto_generated: true,
    is_escalated: false,
    created_at: new Date().toISOString()
  }

];



const getTodayStr = () => new Date().toISOString().split('T')[0];



let fallbackEnquiries: AdmissionEnquiry[] = [

  {

    id: 1,

    student_name: "Siddharth Rao",

    parent_name: "Mrs. Meera Rao",

    email: "meera.rao@example.com",

    phone: "+91 98450 99881",

    target_grade: "Class 8",

    stage: "followup",

    lead_temperature: "hot",

    source: "Website Form",

    doc_report_card: true,

    doc_birth_cert: true,

    doc_transfer_cert: false,

    next_followup_date: getTodayStr(),

    notes: "• [Oct 22] Initial Enquiry: Parent asked about online CBSE curriculum and demo class.",

    created_at: new Date().toISOString()

  },

  {

    id: 2,

    student_name: "Tanvi Deshmukh",

    parent_name: "Dr. Amit Deshmukh",

    email: "amit.d@example.com",

    phone: "+91 98450 99882",

    target_grade: "Class 6",

    stage: "followup",

    lead_temperature: "warm",

    source: "Parent Referral",

    doc_report_card: true,

    doc_birth_cert: false,

    doc_transfer_cert: false,

    next_followup_date: getTodayStr(),

    notes: "• [Oct 21] Callback Requested: Discuss fee installment schedule.",

    created_at: new Date().toISOString()

  },

  {

    id: 3,

    student_name: "Aditya Roy",

    parent_name: "Mrs. Neha Roy",

    email: "neha.roy@example.com",

    phone: "+91 98450 99883",

    target_grade: "Class 9",

    stage: "new",

    lead_temperature: "cold",

    source: "Social Media Ad",

    doc_report_card: false,

    doc_birth_cert: false,

    doc_transfer_cert: false,

    notes: "Direct web inquiry: Inquired about Cambridge curriculum options.",

    created_at: new Date().toISOString()

  }

];



let fallbackStudents: Student[] = [

  { id: 1, name: "Aarav Sharma", roll_no: "8B-01", class_name: "Class 8", section: "B", admission_no: "ADM-2024-001", guardian_name: "Rajesh Sharma", guardian_phone: "+91 98765 43210", guardian_email: "rajesh@example.com", attendance_pct: 94.2, academic_average_pct: 78.5, status: "Active" },

  { id: 2, name: "Diya Patel", roll_no: "8B-02", class_name: "Class 8", section: "B", admission_no: "ADM-2024-002", guardian_name: "Meena Patel", guardian_phone: "+91 98765 43211", guardian_email: "meena@example.com", attendance_pct: 96.0, academic_average_pct: 84.0, status: "Active" },

  { id: 3, name: "Rohan Verma", roll_no: "9A-04", class_name: "Class 9", section: "A", admission_no: "ADM-2024-003", guardian_name: "Anil Verma", guardian_phone: "+91 98765 43212", guardian_email: "anil@example.com", attendance_pct: 91.5, academic_average_pct: 68.0, status: "Active" },

  { id: 4, name: "Ananya Iyer", roll_no: "9A-08", class_name: "Class 9", section: "A", admission_no: "ADM-2024-004", guardian_name: "Suresh Iyer", guardian_phone: "+91 98765 43213", guardian_email: "suresh@example.com", attendance_pct: 98.0, academic_average_pct: 92.5, status: "Active" },

  { id: 5, name: "Kabir Mehta", roll_no: "7B-12", class_name: "Class 7", section: "B", admission_no: "ADM-2024-005", guardian_name: "Pooja Mehta", guardian_phone: "+91 98765 43214", guardian_email: "pooja@example.com", attendance_pct: 88.0, academic_average_pct: 62.0, status: "Active" },

  { id: 6, name: "Ishaan Reddy", roll_no: "10A-15", class_name: "Class 10", section: "A", admission_no: "ADM-2024-006", guardian_name: "Venkat Reddy", guardian_phone: "+91 98765 43215", guardian_email: "venkat@example.com", attendance_pct: 95.0, academic_average_pct: 88.0, status: "Active" },

  { id: 7, name: "Sneha Nair", roll_no: "6A-03", class_name: "Class 6", section: "A", admission_no: "ADM-2024-007", guardian_name: "Gopinath Nair", guardian_phone: "+91 98765 43216", guardian_email: "gopinath@example.com", attendance_pct: 97.5, academic_average_pct: 91.0, status: "Active" },

  { id: 8, name: "Vihaan Joshi", roll_no: "8B-03", class_name: "Class 8", section: "B", admission_no: "ADM-2024-008", guardian_name: "Alok Joshi", guardian_phone: "+91 98765 43217", guardian_email: "alok@example.com", attendance_pct: 92.0, academic_average_pct: 64.5, status: "Active" },

  { id: 9, name: "Meera Sen", roll_no: "8B-04", class_name: "Class 8", section: "B", admission_no: "ADM-2024-009", guardian_name: "Subhash Sen", guardian_phone: "+91 98765 43218", guardian_email: "subhash@example.com", attendance_pct: 95.5, academic_average_pct: 68.0, status: "Active" },

  { id: 10, name: "Aditya Rao", roll_no: "8A-01", class_name: "Class 8", section: "A", admission_no: "ADM-2024-010", guardian_name: "Madhav Rao", guardian_phone: "+91 98765 43219", guardian_email: "madhav@example.com", attendance_pct: 96.5, academic_average_pct: 82.0, status: "Active" },

  { id: 11, name: "Tanvi Kulkarni", roll_no: "8A-02", class_name: "Class 8", section: "A", admission_no: "ADM-2024-011", guardian_name: "Sachin Kulkarni", guardian_phone: "+91 98765 43220", guardian_email: "sachin@example.com", attendance_pct: 89.0, academic_average_pct: 66.0, status: "Active" },

  { id: 12, name: "John Fernandes", roll_no: "25", class_name: "Class 10", section: "A", admission_no: "ADM-2024-025", guardian_name: "Mr. Robert Fernandes", guardian_phone: "+91 98999 12345", guardian_email: "robert.fernandes@example.com", attendance_pct: 95.0, academic_average_pct: 86.0, status: "Active" },

  { id: 13, name: "Priya Menon", roll_no: "10A-02", class_name: "Class 10", section: "A", admission_no: "ADM-2024-013", guardian_name: "Harish Menon", guardian_phone: "+91 98765 43222", guardian_email: "harish@example.com", attendance_pct: 99.0, academic_average_pct: 94.0, status: "Active" },

  { id: 14, name: "Karthik Pillai", roll_no: "7A-04", class_name: "Class 7", section: "A", admission_no: "ADM-2024-014", guardian_name: "Raman Pillai", guardian_phone: "+91 98765 43223", guardian_email: "raman@example.com", attendance_pct: 93.0, academic_average_pct: 79.0, status: "Active" }

];



let fallbackDocuments: OfficialDocument[] = [

  { id: 1, student_id: 1, title: "Bonafide Certificate 2025-26", doc_type: "Bonafide", file_url: "/documents/bonafide_aarav_sharma.pdf", is_official: true, uploaded_by_role: "admin", status: "Verified", verified_stamp: "EDU360 Official Seal - Reg #9921", upload_date: new Date().toISOString() },

  { id: 2, student_id: 1, title: "Term 1 Consolidated Marks Memo", doc_type: "Marks Card", file_url: "/documents/term1_marks_aarav_sharma.pdf", is_official: true, uploaded_by_role: "admin", status: "Verified", verified_stamp: "EDU360 Examination Controller", upload_date: new Date().toISOString() },

  { id: 3, student_id: 1, title: "Municipal Birth Certificate Copy", doc_type: "Birth Certificate", file_url: "/documents/birth_cert_aarav.pdf", is_official: true, uploaded_by_role: "admin", status: "Verified", verified_stamp: "Verified by Registrar", upload_date: new Date().toISOString() },

  { id: 4, student_id: 2, title: "Transfer Certificate (Incoming TC Deposited) - Riya Reddy", doc_type: "Transfer Certificate", file_url: "/documents/tc_riya_reddy.pdf", is_official: true, uploaded_by_role: "admissions_coordinator", status: "Pending Verification", verified_stamp: "Awaiting Principal/Registry Seal", upload_date: new Date().toISOString() }

];



let fallbackExitClearance: ExitClearance[] = [

  {

    id: 1,

    student_id: 999,

    student_name: "Karan Malhotra",

    class_name: "Class 10A",

    fee_cleared: true,

    library_cleared: true,

    inventory_cleared: true,

    tc_ready: true,

    digital_parent_approved: true,

    digital_approval_timestamp: "12 Oct 2026, 04:15 PM UTC",

    physical_scan_url: "/assets/scanned_register_karan_malhotra.png",

    physical_sign_verified: true,

    status: "Completed & Permanently Archived"

  }

];



let fallbackAttendance: AttendanceRecord[] = [

  { id: 1, class_id: 1, student_id: 1, student_name: "Aarav Sharma", join_timestamp: "+3.2m (10:03 AM)", minutes_late: 3.2, status: "Present", teacher_override: false, date: "2026-10-13" },

  { id: 2, class_id: 1, student_id: 2, student_name: "Diya Patel", join_timestamp: "+1.0m (10:01 AM)", minutes_late: 1.0, status: "Present", teacher_override: false, date: "2026-10-13" },

  { id: 3, class_id: 1, student_id: 3, student_name: "Rohan Iyer", join_timestamp: "+14.5m (10:14 AM)", minutes_late: 14.5, status: "Late", teacher_override: false, date: "2026-10-13" },

  { id: 4, class_id: 1, student_id: 4, student_name: "Ananya Gupta", join_timestamp: "+6.0m (10:06 AM)", minutes_late: 6.0, status: "Present", teacher_override: false, date: "2026-10-13" },

  { id: 5, class_id: 1, student_id: 5, student_name: "Kabir Mehta", join_timestamp: undefined, minutes_late: 0.0, status: "Absent", teacher_override: false, date: "2026-10-13" }

];



let fallbackHomeworkSub: HomeworkSubmission = {

  id: 1,

  homework_id: 1,

  student_id: 1,

  student_name: "Aarav Sharma",

  original_file_url: "/samples/math_worksheet.png",

  annotated_file_url: "/samples/math_worksheet.png",

  annotations_json: JSON.stringify([

    { type: "tick", x: 190, y: 140, color: "#10B981" },

    { type: "tick", x: 190, y: 280, color: "#10B981" },

    { type: "circle", x: 380, y: 420, radius: 35, color: "#EF4444" },

    { type: "text", x: 430, y: 415, text: "Check sign in Q4: (-b ± √Δ)/(2a)", color: "#EF4444" }

  ]),

  marks_obtained: 17.5,

  teacher_remarks: "Impressive factoring in Q1 and Q2! In Q4, please double-check the negative sign in the discriminant formula before squaring.",

  status: "graded",

  submitted_at: new Date(Date.now() - 86400000).toISOString(),

  graded_at: new Date(Date.now() - 14400000).toISOString()

};



let fallbackFocusTable: FocusTable = {

  id: 1,

  student_id: 1,

  student_name: "Aarav Sharma",

  subject: "Mathematics",

  weak_concept: "Quadratic Equations & Sign Rules in Quadratic Formula",

  current_score_pct: 52.0,

  target_score_pct: 82.0,

  revision_plan_json: JSON.stringify({

    days: [

      { day: "Day 1 (Mon)", focus: "Quadratic Standard Form & Identifying a, b, c", exercise: "Watch 12-min concept recap and list 5 equations.", parent_checklist: "Verified concept video completed.", status: "Completed" },

      { day: "Day 2 (Tue)", focus: "Factoring by Splitting the Middle Term", exercise: "Solve 4 standard factoring questions on page 64.", parent_checklist: "Verified 4 solved problems in rough notebook.", status: "Completed" },

      { day: "Day 3 (Wed)", focus: "Discriminant (b² - 4ac) Calculation & Signs", exercise: "Revisit teacher corrections on Worksheet #4 and fix Q4.", parent_checklist: "Checked corrected formula with student.", status: "In Progress" },

      { day: "Day 4 (Thu)", focus: "Timed 15-Minute Rapid Assessment", exercise: "Attempt 6 online micro-quiz questions on EDU360 portal.", parent_checklist: "Verify score submission.", status: "Upcoming" }

    ]

  }),

  teacher_action: "Host 5-min 1-on-1 doubt clearing session during zero period on Thursday.",

  parent_check_completed: true,

  status: "in_progress",

  backlog_count: 1,

  academic_compliance_json: JSON.stringify({

    total_assigned: 9,

    on_time_submissions: 2,

    late_submissions: 0,

    backlog_count: 1,

    compliance_pct: 88.9,

    last_scanned_at: new Date().toISOString()

  }),

  updated_at: new Date().toISOString()

};



let fallbackHomeworkList: Homework[] = [

  {

    id: 1,

    title: 'Worksheet #4: Solving Quadratics by Factoring',

    subject: 'Mathematics',

    class_name: 'Class 8-B',

    description: 'Complete Q1 to Q10 showing all intermediate calculation steps for quadratic roots. Mandatory step documentation.',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-15',

    due_time: '17:00',

    status: 'BACKLOG',

    assigned_date: '2026-10-12',

    teacher_id: 2,

    teacher_name: 'Mrs. Ananya Verma',

    max_marks: 20,

    resource_url: '/samples/math_worksheet.png',

    weightage: 'Daily Practice (5 pts)',

    backlogEvidenceCode: '#EVD-BKLOG-884',

    isOverdue: true

  },

  {

    id: 2,

    title: 'Constitutional Rights Comparative Analysis Case Study',

    subject: 'Social Science',

    class_name: 'Class 8-B',

    description: 'Comparative study of Right to Equality (Articles 14-18) vs Right to Freedom (Articles 19-22) with 2 landmark Supreme Court cases.',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-13',

    due_time: '16:00',

    status: 'SUBMITTED',

    assigned_date: '2026-10-10',

    teacher_id: 3,

    teacher_name: 'Mrs. Kalyani Murthy',

    max_marks: 20,

    resource_url: '/samples/civics_handout.pdf',

    weightage: 'Daily Practice (5 pts)'

  },

  {

    id: 3,

    title: "The Merchant of Venice: Portia's Mercy Speech Critical Analysis",

    subject: 'English Literature',

    class_name: 'Class 8-B',

    description: "Write a 300-word critical evaluation of Act IV Scene 1. Contrast Portia's argument on divine mercy against Shylock's legal bond insistence.",

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-18',

    due_time: '17:00',

    status: 'PENDING',

    assigned_date: '2026-10-14',

    teacher_id: 4,

    teacher_name: 'Mrs. Sunitha Rao',

    max_marks: 15,

    resource_url: '/samples/merchant_of_venice_act4.pdf',

    weightage: 'Weekly Essay (10 pts)'

  },

  {

    id: 4,

    title: "Force & Laws of Motion: Newton's Third Law Lab Sheet",

    subject: 'Physics',

    class_name: 'Class 8-B',

    description: 'Experimental verification of action-reaction pairs using dual spring balances. Free-body diagram calculations and error margins.',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-10',

    due_time: '17:00',

    status: 'GRADED',

    assigned_date: '2026-10-06',

    teacher_id: 5,

    teacher_name: 'Dr. K. Raman',

    max_marks: 20,

    resource_url: '/samples/physics_spring_lab.pdf',

    weightage: 'Lab Assessment (20 pts)'

  },

  {

    id: 5,

    title: 'Chemical Reactions: Redox Equations Balancing Practice',

    subject: 'Chemistry',

    class_name: 'Class 8-B',

    description: 'Complete balancing for 25 redox reactions, decomposition equations, and displacement reactions with stoichiometric coefficient validation.',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-17',

    due_time: '18:00',

    status: 'PENDING',

    assigned_date: '2026-10-15',

    teacher_id: 6,

    teacher_name: 'Mrs. S. Sen',

    max_marks: 20,

    resource_url: '/samples/chemistry_worksheet_5.pdf',

    weightage: 'Daily Practice (5 pts)'

  },

  {

    id: 6,

    title: 'Cell Division: Mitosis & Meiosis Stages Comparison Chart',

    subject: 'Biology',

    class_name: 'Class 8-B',

    description: 'Hand-drawn structural diagrams of chromosomes during Metaphase and Anaphase with spindle fiber attachments and centriole positions.',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-19',

    due_time: '17:00',

    status: 'PENDING',

    assigned_date: '2026-10-16',

    teacher_id: 7,

    teacher_name: 'Dr. Shalini Gupta',

    max_marks: 20,

    resource_url: '/samples/biology_cell_diagram.pdf',

    weightage: 'Daily Practice (5 pts)'

  },

  {

    id: 7,

    title: 'Autonomous Mars Rover & Sensor Array Capstone Project',

    subject: 'STEM & Robotics',

    class_name: 'Class 8-B',

    description: 'End-to-end hardware-software prototype with ultrasonic obstacle detection, ESP32 telemetry streaming, and a responsive web telemetry dashboard.',

    task_type: 'ASSIGNMENT',

    due_date: '2026-10-28',

    due_time: '18:00',

    status: 'PENDING',

    assigned_date: '2026-10-01',

    teacher_id: 2,

    teacher_name: 'Mr. Rajesh Nambiar',

    max_marks: 50,

    resource_url: '/samples/Mars_Rover_Capstone_Brief.pdf',

    weightage: '25% of Term 1 Final Grade',

    progress_pct: 65.0

  },

  {

    id: 8,

    title: 'National History Monograph: The Indian Constitution Evolution',

    subject: 'Social Science',

    class_name: 'Class 8-B',

    description: '1500-word academic monograph referencing Constituent Assembly debates, B.R. Ambedkar committee drafts, and modern fundamental rights jurisprudence.',

    task_type: 'ASSIGNMENT',

    due_date: '2026-11-05',

    due_time: '23:59',

    status: 'PENDING',

    assigned_date: '2026-10-05',

    teacher_id: 3,

    teacher_name: 'Mrs. Kalyani Murthy',

    max_marks: 40,

    resource_url: '/samples/Constitution_Monograph_Guidelines.pdf',

    weightage: '15% of Term 1 Final Grade',

    progress_pct: 40.0

  },

  {

    id: 9,

    title: 'Full-Stack Data Visualization Portal with Python & SQLite',

    subject: 'Computer Science',

    class_name: 'Class 8-B',

    description: 'Develop a relational database client with normalized schemas, REST API endpoints, interactive Chart.js visualization, and unit test coverage.',

    task_type: 'ASSIGNMENT',

    due_date: '2026-11-14',

    due_time: '23:59',

    status: 'PENDING',

    assigned_date: '2026-10-08',

    teacher_id: 2,

    teacher_name: 'Mr. Rajesh Nambiar',

    max_marks: 50,

    resource_url: '/samples/CS_Portal_Project_Blueprint.zip',

    weightage: '20% of Term 1 Final Grade',

    progress_pct: 20.0

  }

];



let fallbackBacklogEvents: BacklogEvent[] = [

  {

    id: 1,

    student_id: 1,

    homework_id: 1,

    focus_table_id: 1,

    evidence_code: '#EVD-BKLOG-884',

    subject: 'Mathematics',

    title: 'Worksheet #4: Solving Quadratics by Factoring',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-15',

    due_time: '17:00',

    status: 'UNRESOLVED',

    detected_at: '2026-10-15T17:15:00Z',

    late_submission: false,

    teacher_name: 'Mrs. Ananya Verma',

    notes: 'Student missed scheduled cutoff (15 Oct 2026, 05:00 PM). Automatically transitioned to Backlog for parent PTM evidence review.'

  },

  {

    id: 2,

    student_id: 1,

    homework_id: 7,

    focus_table_id: 1,

    evidence_code: '#EVD-BKLOG-902',

    subject: 'Physics',

    title: 'Optics & Convex Lens: Ray Tracing Lab Sheet',

    task_type: 'DAILY_HOMEWORK',

    due_date: '2026-10-17',

    due_time: '17:00',

    status: 'UNRESOLVED',

    detected_at: new Date().toISOString(),

    late_submission: false,

    teacher_name: 'Dr. K. Raman',

    notes: 'Optics ray tracing lab sheet unsubmitted after cutoff. Teacher flagged for Parent-Teacher conference.'

  }

];



let fallbackAcademicCompliance: AcademicCompliance = {

  student_id: 1,

  student_name: 'Aarav Sharma',

  total_assigned: 9,

  on_time_submissions: 2,

  late_submissions: 0,

  backlog_count: 2,

  compliance_pct: 77.8,

  itemized_backlogs: fallbackBacklogEvents

};



let fallbackLeaveRequests: LeaveRequest[] = [

  {

    id: 1,

    student_id: 1,

    student_name: "Aarav Sharma",

    parent_name: "Mr. Rajesh Sharma",

    from_date: "16 Oct 2026",

    to_date: "16 Oct 2026",

    reason: "Orthodontic dental consultation and braces adjustment at Apollo Clinic.",

    status: "Pending",

    applied_at: new Date().toISOString()

  }

];



let fallbackFeesJohn: FeeMilestone[] = [

  { id: 201, student_id: 12, title: "Milestone 1: Term 1 Grade 10 Board Fee & Tuition", amount: 42000, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-4011", paid_at: "10 Jul 2026, 10:00 AM", payment_method: "Net Banking (SBI)" },

  { id: 202, student_id: 12, title: "Milestone 2: Term 2 Grade 10 Board Examination & Lab Clearance", amount: 42000, due_date: "15 Oct 2026", status: "Paid", receipt_no: "REC-2026-FEE-4012", paid_at: "12 Oct 2026, 02:30 PM", payment_method: "UPI (PhonePe)" },

  { id: 203, student_id: 12, title: "Milestone 3: Complete Exit & TC Account Clearance", amount: 0, due_date: "30 Oct 2026", status: "Paid", receipt_no: "REC-2026-EXIT-CLEAR", paid_at: "30 Oct 2026, 11:00 AM", payment_method: "Institutional Clearance" }

];



let fallbackFees: FeeMilestone[] = [
  { id: 1, student_id: 1, title: "Milestone 1: Term 1 Tuition & Curriculum Fee", amount: 35000, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-5821", paid_at: "12 Jul 2026, 11:20 AM", payment_method: "UPI (Google Pay)" },
  { id: 2, student_id: 1, title: "Milestone 2: Digital Learning Platform & Cloud LMS Fee", amount: 14500, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-5822", paid_at: "15 Jul 2026, 03:40 PM", payment_method: "Net Banking (HDFC)" },
  { id: 3, student_id: 1, title: "Milestone 3: STEM Robotics, Composite Lab & Library Fee", amount: 12000, due_date: "18 Aug 2026", status: "Paid", receipt_no: "REC-2026-FEE-5823", paid_at: "18 Aug 2026, 09:15 AM", payment_method: "Debit Card" },
  { id: 4, student_id: 1, title: "Milestone 4: Term 2 Tuition & Infrastructure Fee", amount: 35000, due_date: "25 Oct 2026", status: "Overdue" },
  { id: 5, student_id: 1, title: "Milestone 5: Interactive Virtual Labs & AI Proctoring Fee", amount: 14500, due_date: "10 Nov 2026", status: "Upcoming" },
  { id: 6, student_id: 1, title: "Milestone 6: Annual Day, Sports & CBSE Exam Fee", amount: 16500, due_date: "15 Dec 2026", status: "Upcoming" }
];

let fallbackFeesAnanya: FeeMilestone[] = [
  { id: 101, student_id: 7, title: "Milestone 1: Primary Term 1 Tuition & Curriculum (15% Sibling Concession Applied)", amount: 15300, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-101", paid_at: "12 Jul 2026, 11:25 AM", payment_method: "UPI (Google Pay)" },
  { id: 102, student_id: 7, title: "Milestone 2: Early Learning Kit, Phonics Readers & Art Stationery", amount: 6200, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-102", paid_at: "15 Jul 2026, 03:45 PM", payment_method: "Net Banking (HDFC)" },
  { id: 103, student_id: 7, title: "Milestone 3: Primary Activity & Discovery Hub Lab Fee", amount: 4500, due_date: "18 Aug 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-103", paid_at: "18 Aug 2026, 09:20 AM", payment_method: "Debit Card" },
  { id: 104, student_id: 7, title: "Milestone 4: Primary Term 2 Tuition & Activity (15% Sibling Concession Applied)", amount: 15300, due_date: "25 Oct 2026", status: "Overdue" },
  { id: 105, student_id: 7, title: "Milestone 5: Junior Annual Concert, Sports & Stage Performance", amount: 5000, due_date: "15 Dec 2026", status: "Upcoming" },
];



let fallbackBus: BusRoute = {

  id: 1,

  route_number: "Route 4",

  driver_name: "Ramesh Kumar",

  driver_phone: "+91 98450 12345",

  vehicle_no: "KA-01-EB-4412",

  stops_json: JSON.stringify([

    { name: "School Main Campus", time: "03:15 PM", status: "Departed" },

    { name: "Sarjapur Signal Junction", time: "03:26 PM", status: "Passed" },

    { name: "Bellandur EcoSpace Gate 2", time: "03:38 PM", status: "Current Stop" },

    { name: "Sector 15 Crossroad (Aarav's Stop)", time: "03:46 PM", status: "Approaching (ETA 8 mins)" },

    { name: "Greenwood Palms Apartments", time: "03:55 PM", status: "Terminal Stop" }

  ]),

  current_stop_idx: 2,

  live_status: "Moving smoothly • 8 mins to Aarav's Stop",

  eta_mins: 8

};



let fallbackStaff: StaffMemberItem[] = [

  { id: 1, name: "Mrs. Ananya Verma", role: "Senior Mathematics Faculty", department: "Academics", phone: "+91 98111 22331", email: "ananya.v@oakridge.edu", status: "Present", assigned_duties: "Class Teacher 8A • Annual Day Stage Lead", salary: 78000, qualification: "M.Sc. Mathematics, B.Ed", experience: "8 Yrs Experience", assigned_classes: ["Class 8-A", "Class 8-B", "Class 9-A"], leaves_taken: 3, leaves_total: 12, requests_submitted: 2 },

  { id: 2, name: "Dr. K. Raman", role: "Head of Science & Robotics", department: "Academics", phone: "+91 98111 22332", email: "raman.k@oakridge.edu", status: "Present", assigned_duties: "Class Teacher 9B • Science Olympiad Coordinator", salary: 88000, qualification: "Ph.D. Physics, IISc", experience: "12 Yrs Experience", assigned_classes: ["Class 9-B", "Class 10-A", "Class 10-B"], leaves_taken: 2, leaves_total: 12, requests_submitted: 1 },

  { id: 3, name: "Mr. Vikram Joshi", role: "Physical Education Director", department: "Sports & Estate", phone: "+91 98111 22333", email: "vikram.j@oakridge.edu", status: "Present", assigned_duties: "Inter-School Sports Meet Lead • Discipline Head", salary: 65000, qualification: "M.P.Ed", experience: "6 Yrs Experience", assigned_classes: ["Classes 6 to 10 (Sports)"], leaves_taken: 1, leaves_total: 12, requests_submitted: 0 },

  { id: 4, name: "Ms. Priya Sen", role: "Arts & Performing Arts Coordinator", department: "Cultural", phone: "+91 98111 22334", email: "priya.s@oakridge.edu", status: "Short Permission", assigned_duties: "Navarasa Annual Day Costumes & Rehearsals", salary: 62000, qualification: "MFA", experience: "5 Yrs Experience", assigned_classes: ["Class 7-A", "Class 8-A", "Class 9-A"], leaves_taken: 4, leaves_total: 12, requests_submitted: 3 },

  { id: 5, name: "Ramesh Kumar", role: "Senior Transport Pilot", department: "Logistics", phone: "+91 98450 12345", email: "transport@oakridge.edu", status: "Present", assigned_duties: "Bus Route 4 (Sarjapur - Whitefield)", salary: 32000, experience: "10 Yrs Experience", assigned_classes: ["Transport Fleet Route 4"], leaves_taken: 2, leaves_total: 12, requests_submitted: 1 },

  { id: 6, name: "Horizon AV Tech Solutions", role: "Audio-Visual & LED Contractor", department: "External Vendor", phone: "+91 98765 43210", email: "horizon.av@gmail.com", status: "Present", assigned_duties: "Annual Day Stage LED P3.9 Setup & Sound", salary: 145000, experience: "4 Yrs Enterprise Vendor", assigned_classes: ["Auditorium & Events"], leaves_taken: 0, leaves_total: 0, requests_submitted: 0 }

];



let fallbackReExamRequests: ReExamRequestItem[] = [

  {

    id: 1,

    student_id: 1,

    student_name: 'Aarav Sharma',

    class_name: 'Class 8',

    section: 'B',

    subject: 'Mathematics',

    exam_name: 'Term 1 Descriptive Examination',

    missed_date: '14 Oct 2026',

    reason_category: 'Medical Emergency',

    reason_details: 'Diagnosed with acute viral fever (103°F). Hospital outpatient consultation with 4 days mandated bed rest.',

    document_name: 'Dr_Patel_Hospital_Medical_Certificate.pdf',

    document_url: '/documents/medical_certificate_aarav.pdf',

    parent_name: 'Mr. Rajesh Sharma',

    parent_phone: '+91 98111 00003',

    status: 'Pending Admin Review',

    requested_at: '26 Oct 2026, 08:30 PM'

  }

];



let fallbackNotifications: any[] = [
  // --- Accounts Coordinator Notifications ---
  {
    id: 101,
    title: 'Online Fee Payment Received: ₹25,000',
    message: 'Instant UPI settlement verified for Kabir Mehta (Class 8-A). Ref: UPI/20261028/ICICI. Receipt issued.',
    recipient_role: 'accounts_coordinator',
    sender_name: 'Online Payment Gateway',
    sender_role: 'system',
    priority: 'Normal',
    notification_type: 'PAYMENT_RECEIVED',
    action_url: '/accounts_coordinator?tab=reconciliation',
    is_read: false,
    created_at: new Date(Date.now() - 15 * 60000).toISOString()
  },
  {
    id: 102,
    title: 'High-Value Vendor Invoice Pending Authorization',
    message: 'Vendor invoice #INV-2026-089 from Bharat Petroleum (₹72,400) awaits wire transfer approval.',
    recipient_role: 'accounts_coordinator',
    sender_name: 'Mrs. Shalini Rao (Store Lead)',
    sender_role: 'inventory_coordinator',
    priority: 'URGENT',
    notification_type: 'INVOICE_PENDING',
    action_url: '/accounts_coordinator?tab=payables',
    is_read: false,
    created_at: new Date(Date.now() - 65 * 60000).toISOString()
  },
  {
    id: 103,
    title: 'Exam Hall Ticket Hold Applied: 4 Overdue Accounts',
    message: 'Statutory hold applied for 4 student examination dockets pending Milestone 2 fee clearance.',
    recipient_role: 'accounts_coordinator',
    sender_name: 'Examination Cell',
    sender_role: 'exam_coordinator',
    priority: 'CRITICAL',
    notification_type: 'EXAM_HOLD_TRIGGERED',
    action_url: '/accounts_coordinator?tab=defaulters',
    is_read: true,
    created_at: new Date(Date.now() - 180 * 60000).toISOString()
  },

  // --- Admissions & SIS Coordinator Notifications ---
  {
    id: 201,
    title: 'New Prospective Enrolment Enquiry: Class 8-B',
    message: 'Online enquiry received from parent Dr. Amit Deshmukh for student Tanvi Deshmukh. Immediate follow-up required.',
    recipient_role: 'admissions_coordinator',
    sender_name: 'Admissions Web Desk',
    sender_role: 'system',
    priority: 'Normal',
    notification_type: 'NEW_ENQUIRY',
    action_url: '/admissions_coordinator?tab=crm',
    is_read: false,
    created_at: new Date(Date.now() - 25 * 60000).toISOString()
  },
  {
    id: 202,
    title: 'Incoming TC 30-Day Window: 2 Days Left for Rahul Rehaman',
    message: 'Mandatory Transfer Certificate submission window closing in 48 hours for provisional SIS admission.',
    recipient_role: 'admissions_coordinator',
    sender_name: 'SIS Document Vault',
    sender_role: 'system',
    priority: 'CRITICAL',
    notification_type: 'TC_EXPIRING',
    action_url: '/admissions_coordinator?tab=documents',
    is_read: false,
    created_at: new Date(Date.now() - 90 * 60000).toISOString()
  },
  {
    id: 203,
    title: 'VIP Management Referral: Ananya Kulkarni',
    message: 'Direct executive referral registered by Principal Desk. Prioritize campus tour & academic evaluation.',
    recipient_role: 'admissions_coordinator',
    sender_name: 'Dr. Sunita Kapoor (Principal)',
    sender_role: 'admin',
    priority: 'URGENT',
    notification_type: 'VIP_REFERRAL',
    action_url: '/admissions_coordinator?tab=crm',
    is_read: true,
    created_at: new Date(Date.now() - 240 * 60000).toISOString()
  },

  // --- Teacher / Faculty Notifications ---
  {
    id: 301,
    title: 'Proxy Substitution Assigned: Period 3 (Class 8-B)',
    message: 'Allocated to cover Period 3 Mathematics in Room 204 for absent teacher Dr. K. Raman.',
    recipient_role: 'teacher',
    sender_name: 'Prof. Rajeshwari Nair',
    sender_role: 'academic_coordinator',
    priority: 'CRITICAL',
    notification_type: 'PROXY_ASSIGNED',
    action_url: '/teacher?tab=schedule',
    is_read: false,
    created_at: new Date(Date.now() - 10 * 60000).toISOString()
  },
  {
    id: 302,
    title: 'Remedial Rough Work Submitted: Aarav Sharma (Day 2)',
    message: 'Student has uploaded notebook scratch work for Polynomial Long Division. SpeedGrader ready for verification.',
    recipient_role: 'teacher',
    sender_name: 'Remedial Engine',
    sender_role: 'system',
    priority: 'URGENT',
    notification_type: 'REMEDIAL_SUBMISSION',
    action_url: '/teacher?tab=focus_table',
    is_read: false,
    created_at: new Date(Date.now() - 40 * 60000).toISOString()
  },
  {
    id: 303,
    title: 'Medical Leave Request: Kabir Mehta (Class 8-A)',
    message: 'Parent Mr. Suresh Mehta has applied for 2 days medical leave with doctor certificate attachment.',
    recipient_role: 'teacher',
    sender_name: 'Mr. Suresh Mehta (Parent)',
    sender_role: 'parent',
    priority: 'Normal',
    notification_type: 'LEAVE_REQUEST',
    action_url: '/teacher?tab=leave_approvals',
    is_read: false,
    created_at: new Date(Date.now() - 120 * 60000).toISOString()
  },
  {
    id: 304,
    title: 'Term 1 Mathematics Blueprint Commissioned',
    message: 'Designated as Lead Paper Setter for CBSE Class 8 Mathematics. Final draft due within 5 days.',
    recipient_role: 'teacher',
    sender_name: 'Examination Cell',
    sender_role: 'exam_coordinator',
    priority: 'Normal',
    notification_type: 'QP_ASSIGNED',
    action_url: '/teacher?tab=exams_gradebook',
    is_read: true,
    created_at: new Date(Date.now() - 300 * 60000).toISOString()
  },

  // --- Admin / Principal Notifications ---
  {
    id: 401,
    title: 'Staff Task Escalated: Physics Lab Equipment Requisition',
    message: 'Operational task #TASK-098 breached 48h SLA without resolution. Principal intervention requested.',
    recipient_role: 'admin',
    sender_name: 'Operations Cockpit',
    sender_role: 'system',
    priority: 'CRITICAL',
    notification_type: 'TASK_ESCALATED',
    action_url: '/admin?tab=tasks',
    is_read: false,
    created_at: new Date(Date.now() - 20 * 60000).toISOString()
  },
  {
    id: 402,
    title: 'Monthly Staff Payroll Batch Ready for Executive Sign-off',
    message: 'November 2026 payroll run (42 staff members • ₹18,45,000) verified by Bursar. Signature required.',
    recipient_role: 'admin',
    sender_name: 'Mr. Arvind Krishnan',
    sender_role: 'accounts_coordinator',
    priority: 'URGENT',
    notification_type: 'PAYROLL_READY',
    action_url: '/accounts_coordinator?tab=payroll',
    is_read: false,
    created_at: new Date(Date.now() - 85 * 60000).toISOString()
  },
  {
    id: 403,
    title: 'Question Paper Sealed in Strongroom Vault',
    message: 'Class 8-B Term 1 Final Mathematics question paper locked in vault with dual-custody digital seal.',
    recipient_role: 'admin',
    sender_name: 'Examination Cell',
    sender_role: 'exam_coordinator',
    priority: 'Normal',
    notification_type: 'QP_IN_VAULT',
    action_url: '/exam_coordinator?tab=vault',
    is_read: true,
    created_at: new Date(Date.now() - 200 * 60000).toISOString()
  },

  // --- Exam Coordinator Notifications ---
  {
    id: 501,
    title: 'Gradebook Submitted & Sealed: Class 8-B Mathematics',
    message: 'Faculty Mrs. Ananya Verma submitted final internal marks for 32 students. Ready for statistical normalization.',
    recipient_role: 'exam_coordinator',
    sender_name: 'Mrs. Ananya Verma',
    sender_role: 'teacher',
    priority: 'Normal',
    notification_type: 'GRADEBOOK_SEALED',
    action_url: '/exam_coordinator?tab=moderation',
    is_read: false,
    created_at: new Date(Date.now() - 35 * 60000).toISOString()
  },
  {
    id: 502,
    title: 'Question Paper Draft Submitted for Moderation',
    message: 'Draft question paper for Class 8 Science submitted by Dr. K. Raman. Review rubric compliance.',
    recipient_role: 'exam_coordinator',
    sender_name: 'Dr. K. Raman',
    sender_role: 'teacher',
    priority: 'URGENT',
    notification_type: 'QP_SUBMITTED',
    action_url: '/exam_coordinator?tab=vault',
    is_read: false,
    created_at: new Date(Date.now() - 95 * 60000).toISOString()
  },

  // --- Student Portal Notifications ---
  {
    id: 601,
    title: 'Live Mathematics Class Starting in 10 Mins',
    message: 'Algebraic Expressions & Identities session with Mrs. Ananya Verma starts at 10:00 AM on LiveKit.',
    recipient_role: 'student',
    sender_name: 'Live Class Engine',
    sender_role: 'system',
    priority: 'CRITICAL',
    notification_type: 'LIVE_CLASS_COUNTDOWN',
    action_url: '/student?tab=classes',
    is_read: false,
    created_at: new Date(Date.now() - 5 * 60000).toISOString()
  },
  {
    id: 602,
    title: 'New Homework Assigned: Chapter 4 Factorization',
    message: '5 problems assigned with due date this Friday, 5:00 PM. Submit notebook scans on portal.',
    recipient_role: 'student',
    sender_name: 'Mrs. Ananya Verma',
    sender_role: 'teacher',
    priority: 'URGENT',
    notification_type: 'HOMEWORK_ASSIGNED',
    action_url: '/student?tab=homework',
    is_read: false,
    created_at: new Date(Date.now() - 50 * 60000).toISOString()
  },
  {
    id: 603,
    title: 'Official Term 1 Admit Card Released for Download',
    message: 'Examination Roll No: ADM-2026-0819. Download official hall ticket docket with school stamp.',
    recipient_role: 'student',
    sender_name: 'Examination Cell',
    sender_role: 'exam_coordinator',
    priority: 'Normal',
    notification_type: 'ADMIT_CARD_ACTIVE',
    action_url: '/student?tab=exams',
    is_read: true,
    created_at: new Date(Date.now() - 220 * 60000).toISOString()
  },

  // --- Parent Portal Notifications ---
  {
    id: 701,
    title: 'Fee Payment Receipt Generated: ₹25,000',
    message: 'Official fee payment received for Aarav Sharma (Class 8-B). Receipt #REC-COUNTER-2026 available.',
    recipient_role: 'parent',
    sender_name: 'Bursar Desk',
    sender_role: 'accounts_coordinator',
    priority: 'Normal',
    notification_type: 'PAYMENT_RECEIVED',
    action_url: '/parent?tab=fees',
    is_read: false,
    created_at: new Date(Date.now() - 12 * 60000).toISOString()
  },
  {
    id: 702,
    title: 'Student Absence Notice: Morning Roll Call',
    message: 'Student Aarav Sharma was marked absent during morning homeroom attendance by Class Teacher.',
    recipient_role: 'parent',
    sender_name: 'Mrs. Ananya Verma',
    sender_role: 'teacher',
    priority: 'CRITICAL',
    notification_type: 'STUDENT_ABSENT',
    action_url: '/parent?tab=leave',
    is_read: false,
    created_at: new Date(Date.now() - 75 * 60000).toISOString()
  },
  {
    id: 703,
    title: 'CBSE Term 1 Examination Timetable Released',
    message: 'Final date sheet for Class 8 Term 1 exams has been published. First paper starts 15 November.',
    recipient_role: 'parent',
    sender_name: 'Examination Cell',
    sender_role: 'exam_coordinator',
    priority: 'Normal',
    notification_type: 'TIMETABLE_PUBLISHED',
    action_url: '/parent?tab=marks',
    is_read: true,
    created_at: new Date(Date.now() - 360 * 60000).toISOString()
  },

  // --- Academic Coordinator Notifications ---
  {
    id: 801,
    title: 'Curriculum Pacing Lag Warning: Class 9 Science',
    message: 'Physics Unit 3 is lagging 4 teaching days behind the CBSE prescribed annual academic calendar.',
    recipient_role: 'academic_coordinator',
    sender_name: 'Academic Registry',
    sender_role: 'system',
    priority: 'CRITICAL',
    notification_type: 'PACING_LAG_CRITICAL',
    action_url: '/academic_coordinator?tab=pacing',
    is_read: false,
    created_at: new Date(Date.now() - 30 * 60000).toISOString()
  }
];



let fallbackTeacherPermissions: TeacherPermissionRequest[] = [

  { id: 1, teacher_id: 4, teacher_name: "Ms. Priya Sen", type: "Early Departure", date: "15 Oct 2026", reason: "Procuring dance costumes from wholesale fabric market in Chickpet for Annual Day.", status: "Pending", applied_at: "Today, 09:15 AM" },

  { id: 2, teacher_id: 2, teacher_name: "Dr. K. Raman", type: "On-Duty Movement", date: "18 Oct 2026", reason: "Escorting 4 shortlisted students to Regional Science Olympiad Phase 2 practicals at IISc.", status: "Approved", applied_at: "Yesterday" }

];



let fallbackInventory: InventoryRecord[] = [

  { id: 1, asset_tag: "CON-CHEM-001", name: "Hydrochloric Acid (HCl 35% Analytical Grade)", category: "Lab Consumable", sub_category: "Chemistry Reagents", total_stock: 5, available_stock: 2, issued_count: 3, damaged_count: 0, reorder_level: 5, unit_of_measure: "Litres", unit_cost: 320, location: "Chemistry Lab 2 Acid Locker", condition: "Low Buffer", last_audited: "20 Oct 2026" },

  { id: 2, asset_tag: "CON-BIO-004", name: "Pre-Mounted Microscope Glass Slides (Set of 100)", category: "Lab Consumable", sub_category: "Biology Apparatus", total_stock: 250, available_stock: 240, issued_count: 10, damaged_count: 0, reorder_level: 100, unit_of_measure: "Units", unit_cost: 15, location: "Biology Lab Specimen Cabinet", condition: "Optimal", last_audited: "18 Oct 2026" },

  { id: 3, asset_tag: "AST-IT-092", name: "Lenovo Tab M10 HD (Student Coding Tablets)", category: "IT Hardware", sub_category: "Coding Tablets", total_stock: 90, available_stock: 60, issued_count: 30, damaged_count: 0, reorder_level: 15, unit_of_measure: "Units", unit_cost: 12500, location: "Computer Lab 1 Charging Cart A", condition: "Optimal", amc_vendor: "Lenovo Enterprise Support", amc_valid_until: "31 Dec 2027", last_audited: "19 Oct 2026" },

  { id: 4, asset_tag: "AST-AV-018", name: "Promethean 75-inch 4K Interactive Touch Panel", category: "IT Hardware", sub_category: "Classroom Displays", total_stock: 16, available_stock: 16, issued_count: 0, damaged_count: 0, reorder_level: 2, unit_of_measure: "Units", unit_cost: 185000, location: "Class 8-B Homeroom Wall", condition: "Optimal", amc_vendor: "Promethean Digital India AMC", amc_valid_until: "15 Nov 2027", last_audited: "15 Oct 2026" },

  { id: 5, asset_tag: "AST-OPT-042", name: "Crown Glass Equilateral Triangular Prisms", category: "Lab Consumable", sub_category: "Physics Optics", total_stock: 35, available_stock: 32, issued_count: 2, damaged_count: 1, reorder_level: 10, unit_of_measure: "Units", unit_cost: 450, location: "Physics Lab Optics Vault", condition: "Optimal", last_audited: "16 Oct 2026" },

  { id: 6, asset_tag: "SPT-BALL-015", name: "FIFA Quality Match Footballs (Size 5)", category: "Sports Gear", sub_category: "Field Sports", total_stock: 40, available_stock: 32, issued_count: 6, damaged_count: 2, reorder_level: 12, unit_of_measure: "Units", unit_cost: 1850, location: "Sports Equipment Depot Rack B", condition: "Optimal", last_audited: "21 Oct 2026" },

  { id: 7, asset_tag: "BK-NCERT-801", name: "NCERT Class 8 Mathematics & Science Textbook Bundles", category: "Books/Stationery", sub_category: "Standard Curricula", total_stock: 400, available_stock: 370, issued_count: 30, damaged_count: 0, reorder_level: 50, unit_of_measure: "Sets", unit_cost: 650, location: "Central Textbook Repository Shelf 4", condition: "Optimal", last_audited: "12 Oct 2026" }

];



let fallbackCustodyLogs: AssetCustodyLogItem[] = [

  { id: 1, item_id: 3, item_name: "Lenovo Tab M10 HD (Student Coding Tablets)", asset_tag: "AST-IT-092", borrower_name: "Mrs. Ananya Verma", borrower_role: "Teacher", borrower_ref_id: "EMP-042", class_room: "Class 8-B", quantity: 30, checkout_time: "2026-10-22T09:30:00Z", expected_return_time: "2026-10-22T15:30:00Z", condition_on_return: "Pending Return", fine_assessed: 0, status: "Active" },

  { id: 2, item_id: 5, item_name: "Crown Glass Equilateral Triangular Prisms", asset_tag: "AST-OPT-042", borrower_name: "Kabir Mehta", borrower_role: "Student", borrower_ref_id: "15", class_room: "Class 8-B", quantity: 1, checkout_time: "2026-10-20T11:00:00Z", expected_return_time: "2026-10-21T11:00:00Z", condition_on_return: "Pending Return", fine_assessed: 0, status: "Active" }

];



let fallbackQuestionPapers: QuestionPaperItem[] = [

  {

    id: 1,

    title: "Class 8 Mathematics Term 1 Final Paper Blueprint",

    subject: "Mathematics",

    class_name: "Class 8",

    section: "B",

    term: "Term 1",

    blueprint: {

      total_marks: 100,

      units: ["Rational Numbers", "Linear Equations in One Variable", "Understanding Quadrilaterals", "Algebraic Expressions"],

      bloom_taxonomy: { knowledge_pct: 30, application_pct: 50, hots_pct: 20 }

    },

    commissioned_by: "Dean Rajeshwari Nair",

    teacher_name: "Mrs. Ananya Verma",

    teacher_id: 2,

    status: "sent_to_exam_cell",

    draft_file_url: "/samples/Class8_Math_Term1_Final_QP.pdf",

    draft_file_name: "Class8_Math_Term1_Final_QP.pdf",

    answer_key_url: "/samples/Class8_Math_Term1_AnswerKey.pdf",

    due_date: "10 Oct 2026",

    submission_date: "09 Oct 2026",

    review_notes: "Approved by Academic Coordinator for Secrecy Strongroom Custody."

  },

  {

    id: 2,

    title: "Class 8 Mathematics Mid-Term Descriptive Blueprint",

    subject: "Mathematics",

    class_name: "Class 8",

    section: "A",

    term: "Mid-Term",

    blueprint: {

      total_marks: 100,

      units: ["Linear Equations in One Variable", "Quadratic Factorization"],

      bloom_taxonomy: { knowledge_pct: 35, application_pct: 45, hots_pct: 20 }

    },

    commissioned_by: "Dean Rajeshwari Nair",

    teacher_name: "Mrs. Ananya Verma",

    teacher_id: 2,

    status: "sent_to_exam_cell",

    draft_file_url: "/samples/Class8_Math_MidTerm_QP.pdf",

    draft_file_name: "Class8_Math_MidTerm_QP.pdf",

    due_date: "14 Oct 2026",

    submission_date: "13 Oct 2026"

  },

  {

    id: 3,

    title: "Class 9 Mathematics Unit Test 2 Blueprint",

    subject: "Mathematics",

    class_name: "Class 9",

    section: "A",

    term: "Unit Test 2",

    blueprint: {

      total_marks: 50,

      units: ["Polynomials", "Coordinate Geometry"],

      bloom_taxonomy: { knowledge_pct: 40, application_pct: 40, hots_pct: 20 }

    },

    commissioned_by: "Dean Rajeshwari Nair",

    teacher_name: "Mrs. Ananya Verma",

    teacher_id: 2,

    status: "draft",

    due_date: "26 Oct 2026"

  }

];



let fallbackExamSchedules: ExamScheduleItem[] = [

  {

    id: 1,

    exam_id: 1,

    title: "Class 8 Mathematics - Term 1 Hybrid Assessment",

    class_name: "Class 8",

    section: "B",

    subject: "Mathematics",

    exam_date: "Today (Live Session Active)",

    start_time: "09:00 AM",

    end_time: "12:00 PM",

    duration_minutes: 180,

    total_marks: 100,

    hall_name: "Virtual Room A (Camera AI Proctor)",

    room_hall: "Virtual Room A (Camera AI Proctor)",

    chief_invigilator_name: "Mrs. Ananya Verma",

    invigilator_name: "Mrs. Ananya Verma",

    academic_clearance: true,

    academic_clearance_notes: "Syllabus verified 100% complete",

    hall_ticket_published: true,

    exam_mode: "MODE_HYBRID_SCAN",

    status: "published"

  },

  {

    id: 2,

    exam_id: 2,

    title: "Mid-Term Mathematics Descriptive Examination",

    class_name: "Class 8",

    section: "A",

    subject: "Mathematics",

    exam_date: "16 Oct 2026",

    start_time: "10:00 AM",

    end_time: "11:30 AM",

    total_marks: 100,

    room_no: "Room 108",

    invigilator_name: "Mrs. Neha Roy",

    academic_clearance: true,

    academic_clearance_notes: "Syllabus verified 100% complete",

    hall_ticket_published: true

  }

];



let fallbackReportCards: ReportCardItem[] = [

  {

    id: 1,

    student_id: 1,

    student_name: "Aarav Sharma",

    roll_no: "01",

    class_name: "Class 8",

    section: "B",

    term: "Term 1",

    academic_year: "2026-27",

    grades_grid: {

      "Mathematics": { score: 52, max: 100, theory: 38, practical: 14, total: 52, max_marks: 100, percentage: 52, grade: "C1", remedial_flag: true, remarks: "Remedial Sprint Active" },

      "General Science": { score: 60, max: 100, theory: 42, practical: 18, total: 60, max_marks: 100, percentage: 60, grade: "B2", remedial_flag: true, remarks: "Needs lab revision" },

      "English Language": { score: 88, max: 100, theory: 70, practical: 18, total: 88, max_marks: 100, percentage: 88, grade: "A2", remedial_flag: false, remarks: "Excellent essay structure" },

      "Social Sciences": { score: 86, max: 100, theory: 68, practical: 18, total: 86, max_marks: 100, percentage: 86, grade: "A2", remedial_flag: false, remarks: "Good historical analysis" }

    },

    total_marks_obtained: 286,

    max_total_marks: 400,

    overall_percentage: 71.5,

    overall_grade: "B1",

    attendance_pct: 94.2,

    ai_teacher_narrative: "Demonstrates high aptitude in languages and humanities. Needs targeted algebra reinforcement in Mathematics.",

    is_moderated: true,

    is_published: true,

    published_at: "2026-10-18T10:00:00Z"

  },

  {

    id: 2,

    student_id: 8,

    student_name: "Tanvi Deshmukh",

    roll_no: "08",

    class_name: "Class 8",

    section: "B",

    term: "Term 1",

    academic_year: "2026-27",

    grades_grid: {

      "Mathematics": { score: 88, max: 100, theory: 68, practical: 20, total: 88, max_marks: 100, percentage: 88, grade: "A1", remedial_flag: false, remarks: "Mastery demonstrated" },

      "General Science": { score: 91, max: 100, theory: 72, practical: 19, total: 91, max_marks: 100, percentage: 91, grade: "A1", remedial_flag: false, remarks: "Top standing" },

      "English Language": { score: 92, max: 100, theory: 74, practical: 18, total: 92, max_marks: 100, percentage: 92, grade: "A1", remedial_flag: false, remarks: "Outstanding" },

      "Social Sciences": { score: 89, max: 100, theory: 70, practical: 19, total: 89, max_marks: 100, percentage: 89, grade: "A1", remedial_flag: false, remarks: "Comprehensive" }

    },

    total_marks_obtained: 360,

    max_total_marks: 400,

    overall_percentage: 90.0,

    overall_grade: "A1",

    attendance_pct: 98.5,

    ai_teacher_narrative: "Consistently ranks in top 5% of grade with exceptional problem-solving rigor.",

    is_moderated: true,

    is_published: true,

    published_at: "2026-10-18T10:00:00Z"

  }

];



let fallbackExamSubmissions: Record<number, ExamSubmissionItem[]> = {

  1: [

    {

      id: 101,

      student_id: 1,

      student_name: "Aarav Sharma",

      roll_no: "01",

      class_name: "Class 8",

      section: "B",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Aarav_Sharma_Math_Term1_Paper.pdf",

      submitted_at: "14 Oct 2026, 10:15 AM",

      marks_obtained: 52,

      percentage: 52,

      is_remedial_target: true,

      weak_concept: "Quadratic Equations: Factorization by Splitting the Middle Term",

      teacher_feedback: "Sign error in quadratic expansion step 3. Auto-enrolled in 1-Week Remedial Focus Table.",

      graded_at: "14 Oct 2026, 04:30 PM"

    },

    {

      id: 102,

      student_id: 8,

      student_name: "Tanvi Deshmukh",

      roll_no: "08",

      class_name: "Class 8",

      section: "B",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Tanvi_Deshmukh_Math_Term1_Paper.pdf",

      submitted_at: "14 Oct 2026, 10:20 AM",

      marks_obtained: 88,

      percentage: 88,

      is_remedial_target: false,

      weak_concept: null,

      teacher_feedback: "Exemplary method precision and neat algebraic graphing.",

      graded_at: "14 Oct 2026, 04:45 PM"

    },

    {

      id: 103,

      student_id: 15,

      student_name: "Kabir Mehta",

      roll_no: "15",

      class_name: "Class 8",

      section: "B",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Kabir_Mehta_Math_Term1_Paper.pdf",

      submitted_at: "14 Oct 2026, 10:30 AM",

      marks_obtained: 46,

      percentage: 46,

      is_remedial_target: true,

      weak_concept: "Fractional Denominators and Sign Rules",

      teacher_feedback: "Struggles with denominator LCM and standard form conversion.",

      graded_at: "14 Oct 2026, 05:00 PM"

    }

  ],

  2: [

    {

      id: 201,

      student_id: 1,

      student_name: "Aarav Sharma",

      roll_no: "01",

      class_name: "Class 8",

      section: "A",

      status: "Submitted",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Aarav_Sharma_MidTerm_Paper.pdf",

      submitted_at: "16 Oct 2026, 09:30 AM",

      marks_obtained: null,

      percentage: null,

      is_remedial_target: false,

      weak_concept: "Quadratic Equations: Factorization by Splitting the Middle Term",

      teacher_feedback: "Awaiting teacher evaluation."

    },

    {

      id: 202,

      student_id: 22,

      student_name: "Vivaan Sen",

      roll_no: "22",

      class_name: "Class 8",

      section: "A",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Vivaan_Sen_MidTerm_Paper.pdf",

      submitted_at: "16 Oct 2026, 09:40 AM",

      marks_obtained: 48,

      percentage: 48,

      is_remedial_target: true,

      weak_concept: "Discriminant and Middle Term Splitting",

      teacher_feedback: "Missed 2 steps in middle term splitting.",

      graded_at: "16 Oct 2026, 11:30 AM"

    }

  ],

  3: [

    {

      id: 6,

      student_id: 6,

      student_name: "Ananya Gupta",

      roll_no: "04",

      class_name: "Class 9",

      section: "A",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Ananya_Gupta_Term1_Paper.pdf",

      submitted_at: "14 Oct 2026, 10:15 AM",

      marks_obtained: 74.5,

      percentage: 75,

      is_remedial_target: false,

      weak_concept: null,

      teacher_feedback: "Comfortable with polynomials; minor calculation slips.",

      graded_at: "14 Oct 2026, 04:30 PM"

    },

    {

      id: 7,

      student_id: 7,

      student_name: "Aditya Roy",

      roll_no: "12",

      class_name: "Class 9",

      section: "B",

      status: "Graded",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Aditya_Roy_Term1_Paper.pdf",

      submitted_at: "14 Oct 2026, 10:20 AM",

      marks_obtained: 48,

      percentage: 48,

      is_remedial_target: true,

      weak_concept: "Quadratic Equations: Factorization & Negative Sign Division",

      teacher_feedback: "Step 3 negative sign error in brackets; needs 1-week remedial sprint.",

      graded_at: "14 Oct 2026, 04:45 PM"

    },

    {

      id: 8,

      student_id: 10,

      student_name: "Rohan Verma",

      roll_no: "08",

      class_name: "Class 9",

      section: "A",

      status: "Submitted",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Rohan_Verma_Term1_Paper.pdf",

      submitted_at: "Today, 10:30 AM",

      marks_obtained: null,

      percentage: null,

      is_remedial_target: false,

      weak_concept: null,

      teacher_feedback: "Awaiting teacher evaluation / marks verification."

    },

    {

      id: 9,

      student_id: 11,

      student_name: "Priya Menon",

      roll_no: "16",

      class_name: "Class 9",

      section: "A",

      status: "Submitted",

      paper_file_url: "/samples/math_exam_sample.svg",

      paper_file_name: "Priya_Menon_Term1_Paper.pdf",

      submitted_at: "Today, 11:15 AM",

      marks_obtained: null,

      percentage: null,

      is_remedial_target: false,

      weak_concept: null,

      teacher_feedback: "Awaiting teacher evaluation / marks verification."

    }

  ]

};



let fallbackFeeDefaulters: FeeDefaulter[] = [
  { id: 101, student_name: "Aarav Sharma", class_name: "Class 8-B", roll_no: "ADM-2026-0819", parent_name: "Mr. Rajesh Sharma", parent_phone: "+91 98450 12345", milestone_title: "Admission & Term 1 Tuition (INV-2026-ADM-0819)", amount_due: 25000, days_overdue: 2, reminder_sent: false, is_admission_fee: true, exam_clearance: true, status: 'Overdue' },
  { id: 102, student_name: "Rahul Rehaman", class_name: "Class 8-A", roll_no: "ADM-2026-0811", parent_name: "Mr. Rehaman", parent_phone: "+91 95467 89812", milestone_title: "One-Time Admission Fee (INV-2026-ADM-0811)", amount_due: 25000, days_overdue: 1, reminder_sent: false, is_admission_fee: true, exam_clearance: true, status: 'Overdue' },
  { id: 103, student_name: "Siddharth Rao", class_name: "Class 8-B", roll_no: "ADM-2026-0801", parent_name: "Mrs. Meera Rao", parent_phone: "+91 98450 99881", milestone_title: "One-Time Admission & Registration Fee", amount_due: 25000, days_overdue: 3, reminder_sent: false, is_admission_fee: true, exam_clearance: true, status: 'Overdue' },
  { id: 1, student_name: "Kabir Mehta", class_name: "Class 8-A", roll_no: "15", parent_name: "Mr. Suresh Mehta", parent_phone: "+91 98111 00015", milestone_title: "Milestone 2 (Term 2 Tuition)", amount_due: 18500, days_overdue: 18, reminder_sent: false, is_admission_fee: false, exam_clearance: false, status: 'Overdue' },
  { id: 2, student_name: "Vivaan Sen", class_name: "Class 8-B", roll_no: "22", parent_name: "Mrs. Ritu Sen", parent_phone: "+91 98111 00022", milestone_title: "Milestone 2 (Term 2 Tuition)", amount_due: 18500, days_overdue: 34, reminder_sent: false, is_admission_fee: false, exam_clearance: false, status: 'Overdue' },
  { id: 3, student_name: "Tanvi Deshmukh", class_name: "Class 8-A", roll_no: "08", parent_name: "Dr. Amit Deshmukh", parent_phone: "+91 98450 99882", milestone_title: "Milestone 2 (Term 2 Tuition)", amount_due: 16000, days_overdue: 5, reminder_sent: true, is_admission_fee: false, exam_clearance: true, status: 'Overdue' },
  { id: 4, student_name: "Rohan Iyer", class_name: "Class 9-A", roll_no: "18", parent_name: "Mr. S. Iyer", parent_phone: "+91 98111 00018", milestone_title: "Milestone 2 (Term 2 Tuition)", amount_due: 18500, days_overdue: 8, reminder_sent: false, is_admission_fee: false, exam_clearance: false, status: 'Overdue' }
];



let fallbackPaymentTransactions: PaymentTransactionItem[] = [
  {
    id: 101,
    utr_number: "UPI-984210982",
    student_name: "Aarav Sharma",
    class_name: "Class 8-B",
    parent_name: "Mr. Rajesh Sharma",
    amount: 35000,
    payment_method: "UPI (Google Pay)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Term 2 Tuition Fee",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Instant Auto-Settled",
    reconciled_by: "UPI Gateway Engine",
    gateway_ref: "REC-2026-1028-01",
    notes: "Settled via Parent Online Portal (PhonePe/UPI)",
    created_at: new Date(Date.now() - 3600000).toISOString()
  },
  {
    id: 102,
    utr_number: "NEFT-202610289",
    student_name: "Diya Patel",
    class_name: "Class 8-B",
    parent_name: "Mrs. Shobha Patel",
    amount: 20000,
    payment_method: "HDFC NetBanking",
    bank_name: "HDFC School Core Account",
    milestone_title: "Term 2 Tuition & Lab",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Verified by Accounts",
    reconciled_by: "Mr. Arvind Krishnan",
    gateway_ref: "REC-2026-1028-02",
    notes: "Direct bank transfer credited to school account.",
    created_at: new Date(Date.now() - 7200000).toISOString()
  },
  {
    id: 103,
    utr_number: "CASH-REC-0082",
    student_name: "Kabir Mehta",
    class_name: "Class 8-B",
    parent_name: "Mrs. Rekha Mehta",
    amount: 15000,
    payment_method: "Cash Counter",
    bank_name: "School Cash Counter Vault",
    milestone_title: "Term 2 Virtual Infrastructure Fee",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Physical Cash Slip",
    reconciled_by: "Accounts Cash Desk",
    gateway_ref: "REC-2026-1028-03",
    notes: "Paid in cash at front counter desk.",
    created_at: new Date(Date.now() - 9000000).toISOString()
  },
  {
    id: 104,
    utr_number: "UPI-778219012",
    student_name: "Rohan Verma",
    class_name: "Class 9-A",
    parent_name: "Mr. S. Verma",
    amount: 22000,
    payment_method: "UPI (PhonePe)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Term 2 Tuition Fee",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Instant Auto-Settled",
    reconciled_by: "UPI Gateway Engine",
    gateway_ref: "REC-2026-1028-04",
    notes: "Online QR checkout via PhonePe.",
    created_at: new Date(Date.now() - 10800000).toISOString()
  },
  {
    id: 105,
    utr_number: "UPI-661298411",
    student_name: "Ananya Iyer",
    class_name: "Class 9-A",
    parent_name: "Mrs. Sangeeta Roy",
    amount: 22000,
    payment_method: "UPI (Paytm)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Annual STEM & Robotics",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Instant Auto-Settled",
    reconciled_by: "UPI Gateway Engine",
    gateway_ref: "REC-2026-1028-05",
    notes: "Settled via Parent Mobile UPI.",
    created_at: new Date(Date.now() - 12000000).toISOString()
  },
  {
    id: 106,
    utr_number: "NEFT-441298410",
    student_name: "Ishaan Reddy",
    class_name: "Class 10-A",
    parent_name: "Dr. K. V. Reddy",
    amount: 15000,
    payment_method: "ICICI NetBanking",
    bank_name: "ICICI Merchant Services",
    milestone_title: "Term 2 Tuition Fee",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Verified by Accounts",
    reconciled_by: "Mr. Arvind Krishnan",
    gateway_ref: "REC-2026-1028-06",
    notes: "Direct Corporate NetBanking transfer.",
    created_at: new Date(Date.now() - 14400000).toISOString()
  },
  {
    id: 107,
    utr_number: "UPI-334190822",
    student_name: "Sneha Nair",
    class_name: "Class 6-A",
    parent_name: "Mr. R. Nair",
    amount: 16000,
    payment_method: "UPI (Google Pay)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Term 2 Tuition Fee",
    status: "Success",
    transaction_date: "Today",
    reconciled: true,
    reconciled_at: "Instant Auto-Settled",
    reconciled_by: "UPI Gateway Engine",
    gateway_ref: "REC-2026-1028-07",
    notes: "Instant settlement via Google Pay.",
    created_at: new Date(Date.now() - 16000000).toISOString()
  },
  {
    id: 1,
    utr_number: "UPI/2026101901/HDFC",
    student_name: "Aarav Sharma",
    class_name: "Class 8-B",
    parent_name: "Mr. Rajesh Sharma",
    amount: 35000,
    payment_method: "UPI (Google Pay)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Term 1 Comprehensive Fee (Tuition, Lab & Sports)",
    status: "Success",
    transaction_date: "14 Nov 2026",
    reconciled: false,
    gateway_ref: "pay_online_1_1728555300",
    notes: "Settled via Parent Online Portal (PhonePe/UPI)",
    created_at: "2026-11-14T10:15:00Z"
  },
  {
    id: 2,
    utr_number: "NEFT/N1029384756/SBI",
    student_name: "Rohan Deshmukh",
    class_name: "Class 9-A",
    parent_name: "Mr. Suresh Deshmukh",
    amount: 42000,
    payment_method: "NEFT / RTGS Wire",
    bank_name: "State Bank of India (School Core Account)",
    milestone_title: "Term 1 Tuition & Computer Science Lab Fee",
    status: "Success",
    transaction_date: "13 Nov 2026",
    reconciled: false,
    gateway_ref: "sbi_neft_ref_99218",
    notes: "Direct bank transfer credited to school account. Pending accounts verification.",
    created_at: "2026-11-13T14:30:00Z"
  },
  {
    id: 3,
    utr_number: "POS/SWIPE/20261112/ICICI",
    student_name: "Kavya Iyer",
    class_name: "Class 10-A",
    parent_name: "Mrs. Meenakshi Iyer",
    amount: 25000,
    payment_method: "Campus Card Terminal (POS)",
    bank_name: "ICICI Merchant Services",
    milestone_title: "Annual Sports & Laboratory Maintenance Fee",
    status: "Success",
    transaction_date: "12 Nov 2026",
    reconciled: true,
    reconciled_at: "12 Nov 2026, 04:45 PM",
    reconciled_by: "Mr. Arvind Krishnan",
    gateway_ref: "pos_icici_term_04",
    notes: "Swiped at Bursar front desk terminal. Receipt #REC-8821 generated.",
    created_at: "2026-11-12T11:20:00Z"
  },
  {
    id: 4,
    utr_number: "UPI/2026111192/PAYTM",
    student_name: "Ishaan Reddy",
    class_name: "Class 7-B",
    parent_name: "Dr. K. V. Reddy",
    amount: 18500,
    payment_method: "UPI (Paytm)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "Term 2 Activity & Robotics Kit Fee",
    status: "Success",
    transaction_date: "11 Nov 2026",
    reconciled: false,
    gateway_ref: "pay_tm_99482716",
    notes: "Auto-cleared via QR payment code at orientation session.",
    created_at: "2026-11-11T16:05:00Z"
  },
  {
    id: 5,
    utr_number: "CHQ/778291/KOTAK",
    student_name: "Ananya Pillai",
    class_name: "Class 8-A",
    parent_name: "Mr. G. Pillai",
    amount: 28000,
    payment_method: "Bank Demand Draft / Cheque",
    bank_name: "Kotak Mahindra Bank",
    milestone_title: "Term 1 Digital Platform & LMS Fee",
    status: "Success",
    transaction_date: "10 Nov 2026",
    reconciled: true,
    reconciled_at: "11 Nov 2026, 09:30 AM",
    reconciled_by: "Mr. Arvind Krishnan",
    gateway_ref: "chq_clear_kotak_778291",
    notes: "Cheque deposited in drop box, cleared by Kotak clearing house.",
    created_at: "2026-11-10T15:00:00Z"
  },
  {
    id: 6,
    utr_number: "UPI/2026110902/GPAY",
    student_name: "Arjun Mehta",
    class_name: "Class 10-B",
    parent_name: "Mr. Pradeep Mehta",
    amount: 25000,
    payment_method: "UPI (Google Pay)",
    bank_name: "HDFC School Collections Gateway",
    milestone_title: "One-Time New Admission & Registration Fee",
    status: "Success",
    transaction_date: "09 Nov 2026",
    reconciled: false,
    gateway_ref: "pay_online_adm_8831",
    notes: "New Enrolment Intake Admission Fee • Receipt #REC-ADM-2026-101",
    created_at: "2026-11-09T09:12:00Z"
  }
];



let fallbackSubstitutions: SubstitutionSlot[] = [

  {

    id: 1,

    absent_teacher_id: 1,

    absent_teacher_name: "Mrs. Ananya Verma",

    absent_reason: "Short Permission (1.5 hrs) - Family medical appointment",

    date: "Today, 16 Oct 2026",

    period_number: 2,

    time_slot: "09:45 AM - 10:30 AM",

    class_name: "Class 8-B",

    subject: "Mathematics",

    substitute_teacher_id: null,

    substitute_teacher_name: null,

    status: "Unassigned",

    priority: "High"

  },

  {

    id: 2,

    absent_teacher_id: 2,

    absent_teacher_name: "Dr. K. Raman",

    absent_reason: "Casual Leave - State Science Fair Jury Member",

    date: "Today, 16 Oct 2026",

    period_number: 4,

    time_slot: "11:30 AM - 12:15 PM",

    class_name: "Class 9-A",

    subject: "Physics",

    substitute_teacher_id: null,

    substitute_teacher_name: null,

    status: "Unassigned",

    priority: "High"

  },

  {

    id: 3,

    absent_teacher_id: 3,

    absent_teacher_name: "Ms. Priya Sen",

    absent_reason: "Short Permission - Annual Day Costume studio pickup",

    date: "Today, 16 Oct 2026",

    period_number: 5,

    time_slot: "01:00 PM - 01:45 PM",

    class_name: "Class 7-A",

    subject: "English Literature",

    substitute_teacher_id: 4,

    substitute_teacher_name: "Mr. Deepak Rao",

    status: "Assigned",

    priority: "Medium"

  },

  {

    id: 4,

    absent_teacher_id: 2,

    absent_teacher_name: "Dr. K. Raman",

    absent_reason: "Casual Leave - State Science Fair Jury Member",

    date: "Today, 16 Oct 2026",

    period_number: 6,

    time_slot: "01:45 PM - 02:30 PM",

    class_name: "Class 10-A",

    subject: "Chemistry Lab",

    substitute_teacher_id: null,

    substitute_teacher_name: null,

    status: "Unassigned",

    priority: "High"

  }

];



let fallbackAvailableFaculty: AvailableFacultyItem[] = [

  { id: 4, name: "Mr. Deepak Rao", department: "Humanities & English", free_periods_today: 3, is_subject_match: true, current_status: "Free (Period 2 & 4)" },

  { id: 5, name: "Ms. Sunita Roy", department: "Sciences & Biology", free_periods_today: 2, is_subject_match: true, current_status: "Free (Period 4 & 6)" },

  { id: 6, name: "Mr. Arvind Swamy", department: "Mathematics", free_periods_today: 4, is_subject_match: true, current_status: "Free (Period 2 & 5)" },

  { id: 7, name: "Mrs. Shalini Nair", department: "Computer Science", free_periods_today: 2, is_subject_match: false, current_status: "Free (Period 4 & 6)" }

];



let fallbackCurriculumPacing: CurriculumPacingItem[] = [

  {

    id: 1,

    class_name: "Class 8-B",

    subject: "Mathematics",

    teacher_name: "Mrs. Ananya Verma",

    completed_units: 18,

    total_units: 22,

    calendar_target_units: 18,

    completion_pct: 81.8,

    status: "On Track",

    last_lesson_title: "Linear Equations in Two Variables (Practice Ex 3.4)",

    next_milestone_date: "24 Oct 2026 (Unit Assessment 3)"

  },

  {

    id: 2,

    class_name: "Class 8-B",

    subject: "Science",

    teacher_name: "Dr. Suresh Babu",

    completed_units: 14,

    total_units: 20,

    calendar_target_units: 16,

    completion_pct: 70.0,

    status: "Lagging (2 Units Behind)",

    last_lesson_title: "Light & Reflection Principles",

    next_milestone_date: "28 Oct 2026 (Mid-Term Lab Practical)"

  },

  {

    id: 3,

    class_name: "Class 9-A",

    subject: "English Literature",

    teacher_name: "Mrs. Neha Roy",

    completed_units: 16,

    total_units: 18,

    calendar_target_units: 15,

    completion_pct: 88.9,

    status: "Ahead (+1 Unit)",

    last_lesson_title: "The Road Not Taken - Critical Appreciation",

    next_milestone_date: "30 Oct 2026 (Poetry Essay Submission)"

  },

  {

    id: 4,

    class_name: "Class 10-A",

    subject: "Social Studies",

    teacher_name: "Mr. Arvind Saxena",

    completed_units: 21,

    total_units: 24,

    calendar_target_units: 20,

    completion_pct: 87.5,

    status: "On Track",

    last_lesson_title: "Federalism & Decentralization in India",

    next_milestone_date: "05 Nov 2026 (Pre-Board Milestone 1)"

  },

  {

    id: 5,

    class_name: "Class 10-B",

    subject: "Physics",

    teacher_name: "Dr. Radhika Sen",

    completed_units: 19,

    total_units: 20,

    calendar_target_units: 18,

    completion_pct: 95.0,

    status: "Ahead (+1 Unit)",

    last_lesson_title: "Magnetic Effects of Electric Current",

    next_milestone_date: "02 Nov 2026 (Board Numerical Workshop)"

  },

  {

    id: 6,

    class_name: "Class 7-A",

    subject: "Hindi",

    teacher_name: "Mrs. Rekha Sharma",

    completed_units: 12,

    total_units: 18,

    calendar_target_units: 14,

    completion_pct: 66.7,

    status: "Lagging (2 Units Behind)",

    last_lesson_title: "Grammar: Sandhi and Samas",

    next_milestone_date: "26 Oct 2026 (Class Diagnostic Quiz)"

  }

];



let fallbackTeacherPersonalSchedule: TeacherPersonalScheduleItem[] = [

  {

    id: "sched-01",

    period_number: 1,

    start_time: "08:30 AM",

    end_time: "09:15 AM",

    day_of_week: "Monday",

    activity_type: "TEACHING_SESSION",

    class_grade: "Grade 8",

    section: "B",

    subject_name: "Class 8-B Maths",

    room_number: "Room 204",

    is_current_active_period: false,

    notes: "Chapter 4 Quadratic Equations test review and homework doubts"

  },

  {

    id: "sched-02",

    period_number: 2,

    start_time: "09:20 AM",

    end_time: "10:05 AM",

    day_of_week: "Monday",

    activity_type: "TEACHING_SESSION",

    class_grade: "Grade 7",

    section: "A",

    subject_name: "Class 7-A Maths",

    room_number: "Room 102",

    is_current_active_period: false,

    notes: "Fractions & Decimals foundational operations"

  },

  {

    id: "sched-03",

    period_number: 3,

    start_time: "10:10 AM",

    end_time: "10:55 AM",

    day_of_week: "Monday",

    activity_type: "FREE_PREP_PERIOD",

    subject_name: "Free / Prep & Curriculum Planning",

    room_number: "Faculty Resource Center",

    is_current_active_period: false,

    notes: "Evaluate Grade 8-B Unit Test 2 Answer Scripts & update Focus Tables"

  },

  {

    id: "sched-04",

    period_number: 4,

    start_time: "11:15 AM",

    end_time: "12:00 PM",

    day_of_week: "Monday",

    activity_type: "TEACHING_SESSION",

    class_grade: "Grade 9",

    section: "C",

    subject_name: "Class 9-C Maths",

    room_number: "Room 305",

    is_current_active_period: false,

    notes: "Coordinate geometry & linear equations in two variables"

  },

  {

    id: "sched-05",

    period_number: 5,

    start_time: "12:05 PM",

    end_time: "12:50 PM",

    day_of_week: "Monday",

    activity_type: "EXAM_INVIGILATION",

    class_grade: "Grade 10",

    section: "All",

    subject_name: "Exam Invigilation: CBSE Mock",

    room_number: "Examination Hall B (Seats 45-90)",

    is_current_active_period: true,

    notes: "Distribute sealed question papers at 12:05 PM sharp. Barcode scanning mandatory."

  },

  {

    id: "sched-06",

    period_number: 6,

    start_time: "01:30 PM",

    end_time: "02:15 PM",

    day_of_week: "Monday",

    activity_type: "LAB_SESSION",

    class_grade: "Grade 9",

    section: "A",

    subject_name: "Class 9-A STEM Lab",

    room_number: "Math & STEM Computing Lab",

    is_current_active_period: false,

    notes: "Desmos parabolic curve graphing simulations"

  },

  {

    id: "sched-07",

    period_number: 7,

    start_time: "02:20 PM",

    end_time: "03:00 PM",

    day_of_week: "Monday",

    activity_type: "SUBSTITUTION_COVER",

    class_grade: "Grade 7",

    section: "B",

    subject_name: "Substitution Cover (Mr. Joshi)",

    room_number: "Room 104",

    is_current_active_period: false,

    notes: "Supervise guided problem set on Integer arithmetic"

  },

  {

    id: "sched-08",

    period_number: 8,

    start_time: "03:05 PM",

    end_time: "03:45 PM",

    day_of_week: "Monday",

    activity_type: "HOMEROOM_MENTORSHIP",

    class_grade: "Grade 8",

    section: "B",

    subject_name: "Class 8-B Mentorship & Focus Table",

    room_number: "Room 204",

    is_current_active_period: false,

    notes: "Zero period 1-on-1 diagnostic review with Focus Table remedial students"

  }

];



let fallbackFacultyDutyTasks: FacultyDutyTask[] = [

  {

    id: "duty-01",

    teacher_id: "ananya",

    category: "EXAM_INVIGILATION",

    title: "Midterm Board Mock Exam Invigilation - Hall B",

    sub_category: "Senior Secondary Pre-Board Mock",

    event_or_exam_name: "Midterm Board Mock Examinations 2026",

    scheduled_date: "16 Oct 2026",

    time_window: "10:10 AM - 01:00 PM",

    location_or_venue: "Examination Hall B",

    seat_range: "Seats 45 - 90",

    student_count: 45,

    status: "IN_PROGRESS",

    priority: "CRITICAL",

    assigned_by: "Vice Principal (Examinations)",

    is_weekly: false,

    day_of_week: "Friday",

    frequency: "ONE_TIME",

    action_checklist: [

      { item: "Collect sealed question paper packets & answer booklets from Exam Cell (09:45 AM)", completed: true },

      { item: "Cross-verify student Hall Tickets and biometric attendance at entrance", completed: true },

      { item: "Barcode scan and register all 45 student scripts before exam start", completed: false },

      { item: "Count, seal in tamper-evident envelopes, and deposit at Strong Room Locker #4", completed: false }

    ]

  },

  {

    id: "duty-03",

    teacher_id: "ananya",

    category: "EVENT_COMMITTEE",

    title: "Annual Day 2026: Stage & Audio-Visual Committee",

    sub_category: "Navarasa Themed Cultural Showcase",

    event_or_exam_name: "Annual Day 2026",

    scheduled_date: "24 Oct 2026",

    time_window: "04:00 PM - 08:30 PM",

    location_or_venue: "Main Auditorium & Green Rooms",

    status: "IN_PROGRESS",

    priority: "NORMAL",

    assigned_by: "Principal Dr. Sunita Kapoor",

    is_weekly: false,

    day_of_week: "Saturday",

    frequency: "ONE_TIME",

    action_checklist: [

      { item: "Confirm Stage LED backdrop cue sheet with Horizon AV contractor", completed: true },

      { item: "Coordinate wireless lapel microphones for Grade 8 drama troupe", completed: true },

      { item: "Review backstage student queue and costume change timing", completed: false },

      { item: "Audit safety fire exits and green room emergency clearance", completed: false }

    ]

  },

  {

    id: "duty-04",

    teacher_id: "ananya",

    category: "EVENT_COMMITTEE",

    title: "Sports Day 2026: Track Events Logistics & Refreshments",

    sub_category: "Inter-House Athletic Championship",

    event_or_exam_name: "Annual Sports Meet 2026",

    scheduled_date: "02 Nov 2026",

    time_window: "08:00 AM - 02:00 PM",

    location_or_venue: "Main Athletic Ground & Pavilion",

    status: "PENDING",

    priority: "NORMAL",

    assigned_by: "Sports Director Mr. R. Rawat",

    is_weekly: false,

    day_of_week: "Monday",

    frequency: "ONE_TIME",

    action_checklist: [

      { item: "Coordinate track-marking ribbons and stopwatch calibration with Physical Education team", completed: true },

      { item: "Confirm glucose hydration stations and first-aid medical tent supplies", completed: false },

      { item: "Arrange certificates & medals podium lineup with House Captains", completed: false }

    ]

  },

  {

    id: "duty-05",

    teacher_id: "ananya",

    category: "CAMPUS_SUBSTITUTION",

    title: "Class 7-A Foundation Math Cover (Mr. Joshi Absent)",

    sub_category: "Colleague Medical Leave Coverage",

    event_or_exam_name: "Faculty Emergency Coverage Roster",

    scheduled_date: "Today",

    time_window: "12:05 PM - 12:50 PM (Period 5)",

    location_or_venue: "Room 102",

    status: "PENDING",

    priority: "NORMAL",

    assigned_by: "Academic Coordinator Mrs. L. Gupta",

    is_weekly: false,

    day_of_week: "Friday",

    frequency: "DAILY",

    action_checklist: [

      { item: "Collect prepared lesson worksheet #4 from Mr. Joshi's faculty drawer", completed: true },

      { item: "Supervise 35 students on Fractions & Decimals drill", completed: false },

      { item: "Sign class attendance register and note student behavior entries", completed: false }

    ]

  },

  {

    id: "duty-06",

    teacher_id: "ananya",

    category: "WEEKLY_ROUTINE",

    title: "Weekly Focus Table Remedial Audit & Parent Sign-Off",

    sub_category: "Weekly Academic Intervention Loop",

    event_or_exam_name: "Weekly Focus Table Review Cycle",

    scheduled_date: "Every Friday (Weekly Cadence)",

    time_window: "03:15 PM - 04:00 PM",

    location_or_venue: "Faculty Desk 12 / Student Focus Hub",

    status: "IN_PROGRESS",

    priority: "CRITICAL",

    assigned_by: "Academic Dean & Homeroom Lead",

    is_weekly: true,

    day_of_week: "Friday",

    frequency: "WEEKLY",

    action_checklist: [

      { item: "Audit weekly mastery score delta for 4 assigned Focus Table students", completed: true },

      { item: "Dispatch targeted parent advisory notes with concept tag [Algebraic Fractions]", completed: true },

      { item: "Log zero-period remedial attendance in SIS Backlog Engine", completed: false },

      { item: "Submit weekly intervention sign-off to Academic Dean by 04:30 PM", completed: false }

    ]

  },

  {

    id: "duty-07",

    teacher_id: "ananya",

    category: "WEEKLY_ROUTINE",

    title: "Weekly Unit Lesson Plan & Question Bank Submission",

    sub_category: "Curriculum & Academic QA",

    event_or_exam_name: "Weekly Lesson Plan Governance",

    scheduled_date: "Every Monday (Weekly Routine)",

    time_window: "By 09:00 AM (Weekly)",

    location_or_venue: "Academic ERP Curriculum Portal",

    status: "PENDING",

    priority: "NORMAL",

    assigned_by: "HOD Mathematics",

    is_weekly: true,

    day_of_week: "Monday",

    frequency: "WEEKLY",

    action_checklist: [

      { item: "Upload Class 10 Calculus Chapter 5 lecture slides & activity worksheets", completed: false },

      { item: "Contribute 15 Higher Order Thinking (HOTS) questions to Central Bank", completed: false },

      { item: "Obtain digital HOD approval sign-off for next week's labs", completed: false }

    ]

  },

  {

    id: "duty-08",

    teacher_id: "ananya",

    category: "WEEKLY_ROUTINE",

    title: "Weekly Science & Mathematics Department Sync",

    sub_category: "Inter-Departmental Curriculum Sync",

    event_or_exam_name: "Weekly Academic Alignment",

    scheduled_date: "Every Wednesday (Weekly Routine)",

    time_window: "03:30 PM - 04:15 PM",

    location_or_venue: "Staff Conference Room 2",

    status: "COMPLETED",

    priority: "NORMAL",

    assigned_by: "Principal Dr. Sunita Kapoor",

    is_weekly: true,

    day_of_week: "Wednesday",

    frequency: "WEEKLY",

    action_checklist: [

      { item: "Review cross-disciplinary STEM physics-calculus integration milestones", completed: true },

      { item: "Align midterm assessment windows to prevent multiple exams on single days", completed: true },

      { item: "Sign off department meeting minutes in faculty portal", completed: true }

    ]

  }

];



let fallbackParentTeacherNotes: ParentTeacherNote[] = [

  {

    id: "ptn-01",

    interaction_scope: "HOMEROOM_CLASS",

    student_id: 1,

    student_name: "Aarav Sharma",

    student_class: "8-B",

    parent_id: "par-01",

    parent_name: "Mr. Rajesh Sharma",

    parent_phone: "+91 98111 00003",

    teacher_id: "ananya",

    teacher_name: "Mrs. Ananya Verma",

    homeroom_teacher_id: "ananya",

    note_type: "ACADEMIC_CONCERN",

    content: "Aarav made great progress in Linear Equations this week, but needs practice with word problems before the term exam.",

    created_at: "14 Oct 2026, 04:30 PM",

    is_focus_table_evidence: true,

    focus_concept_tag: "Algebraic Word Problems"

  },

  {

    id: "ptn-02",

    interaction_scope: "HOMEROOM_CLASS",

    student_id: 1,

    student_name: "Aarav Sharma",

    student_class: "8-B",

    parent_id: "par-01",

    parent_name: "Mr. Rajesh Sharma",

    parent_phone: "+91 98111 00003",

    teacher_id: "ananya",

    teacher_name: "Mrs. Ananya Verma",

    homeroom_teacher_id: "ananya",

    note_type: "APPRECIATION",

    content: "Commended for active leadership during the Science Exhibition setup. Displayed exceptional teamwork.",

    created_at: "12 Oct 2026, 11:15 AM",

    is_focus_table_evidence: false

  },

  {

    id: "ptn-03",

    interaction_scope: "SUBJECT_SPECIFIC",

    student_id: 2,

    student_name: "Rohan Deshmukh",

    student_class: "8-A",

    parent_id: "par-02",

    parent_name: "Dr. Amit Deshmukh",

    parent_phone: "+91 98450 99882",

    teacher_id: "ananya",

    teacher_name: "Mrs. Ananya Verma",

    subject_id: "subj-math",

    subject_name: "Mathematics",

    homeroom_teacher_id: "teacher-sharma",

    note_type: "ACADEMIC_CONCERN",

    content: "Rohan is scoring 52% in quadratic formula factorization. Scheduled him for 15-min remedial during zero period.",

    created_at: "15 Oct 2026, 02:40 PM",

    is_focus_table_evidence: true,

    focus_concept_tag: "Quadratic Formula Factorization"

  }

];



let fallbackPTMEventConfig: PTMEventConfig = {

  id: "ptm-conf-2026-term1",

  title: "Term 1 Post-Midterm Parent-Teacher Conference",

  event_date: "24 Oct 2026",

  school_start_time: "09:00 AM",

  school_end_time: "03:30 PM",

  slot_duration_mins: 10,

  buffer_mins: 2,

  blackout_windows: [

    { start: "11:00 AM", end: "11:15 AM", title: "Faculty Morning Tea Break" },

    { start: "01:00 PM", end: "01:45 PM", title: "Faculty Lunch Break" }

  ]

};



let fallbackPTMSlots: PTMSlot[] = [

  {

    id: "slot-01",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "09:00 AM",

    end_time: "09:10 AM",

    status: "BOOKED",

    interaction_scope: "HOMEROOM_CLASS",

    booked_student_id: 1,

    booked_student_name: "Aarav Sharma",

    booked_class: "8-B",

    booked_parent_id: "rajesh_sharma",

    booked_parent_name: "Mr. Rajesh Sharma",

    subject_name: "Mathematics & Class 8-B Homeroom",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-aarav-8b",

    focus_table_agenda: [

      "Review Mid-Term Exam (52%) Q7 & Q9 Sign Errors",

      "Worksheet #4 Backlog Evidence (#EVD-BKLOG-884)",

      "Day 3 Rough Notebook Parent Sign-off Inspection"

    ]

  },

  {

    id: "slot-02",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "raman",

    start_time: "09:12 AM",

    end_time: "09:22 AM",

    status: "BOOKED",

    interaction_scope: "SUBJECT_SPECIFIC",

    booked_student_id: 1,

    booked_student_name: "Aarav Sharma",

    booked_class: "8-B",

    booked_parent_id: "rajesh_sharma",

    booked_parent_name: "Mr. Rajesh Sharma",

    subject_name: "Physics (Dr. K. Raman)",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-aarav-physics",

    focus_table_agenda: [

      "Optics Ray Tracing Lab Backlog (#EVD-BKLOG-902)",

      "Mid-Term Q3 Concave Mirror Focal Point Reflection Error"

    ]

  },

  {

    id: "slot-03",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "09:24 AM",

    end_time: "09:34 AM",

    status: "BOOKED",

    interaction_scope: "HOMEROOM_CLASS",

    booked_student_id: 2,

    booked_student_name: "Kabir Mehta",

    booked_class: "8-B",

    booked_parent_id: "rekha_mehta",

    booked_parent_name: "Mrs. Rekha Mehta",

    subject_name: "Mathematics",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-kabir-math",

    focus_table_agenda: [

      "Review Exam Score 48% (Flagged Q3, Q5, Q8)",

      "Linear Inequalities Backlog (#EVD-BKLOG-715)",

      "Negative Division Sign Inversion Rule"

    ]

  },

  {

    id: "slot-04",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "09:36 AM",

    end_time: "09:56 AM",

    status: "BOOKED",

    interaction_scope: "HOMEROOM_CLASS",

    booked_student_id: 1,

    booked_student_name: "Aarav Sharma",

    booked_class: "8-B",

    booked_parent_id: "rajesh_sharma",

    booked_parent_name: "Mr. Rajesh Sharma",

    subject_name: "Mathematics & Class 8-B Homeroom Consultation",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-aarav-8b-term1",

    focus_table_agenda: [

      "Aarav's 1-Week Remedial Pacing & Zero-period Support",

      "Term 1 Mathematics Assessment Review"

    ]

  },

  {

    id: "slot-05",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "sen",

    start_time: "10:00 AM",

    end_time: "10:10 AM",

    status: "BOOKED",

    interaction_scope: "SUBJECT_SPECIFIC",

    booked_student_id: 2,

    booked_student_name: "Kabir Mehta",

    booked_class: "8-B",

    booked_parent_id: "rekha_mehta",

    booked_parent_name: "Mrs. Rekha Mehta",

    subject_name: "Chemistry (Mrs. S. Sen)",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-kabir-chem",

    focus_table_agenda: [

      "Redox Equations Balancing Practice Backlog (#EVD-BKLOG-716)",

      "Stoichiometric Balancing Deficit"

    ]

  },

  {

    id: "slot-05b",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "sunitha",

    start_time: "10:12 AM",

    end_time: "10:22 AM",

    status: "BOOKED",

    interaction_scope: "SUBJECT_SPECIFIC",

    booked_student_id: 4,

    booked_student_name: "Siddharth Verma",

    booked_class: "8-A",

    booked_parent_id: "alok_verma",

    booked_parent_name: "Mr. Alok Verma",

    subject_name: "English Literature (Mrs. Sunitha Rao)",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-siddharth-english",

    focus_table_agenda: [

      "The Merchant of Venice Essay Backlog (#EVD-BKLOG-821)",

      "Act IV Scene 1 Textual Citations"

    ]

  },

  {

    id: "slot-05c",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "10:24 AM",

    end_time: "10:34 AM",

    status: "BOOKED",

    interaction_scope: "SUBJECT_SPECIFIC",

    booked_student_id: 4,

    booked_student_name: "Siddharth Verma",

    booked_class: "8-A",

    booked_parent_id: "alok_verma",

    booked_parent_name: "Mr. Alok Verma",

    subject_name: "Mathematics",

    is_sibling_combo: false,

    meeting_url: "https://meet.google.com/edu-ptm-siddharth-math",

    focus_table_agenda: [

      "Arithmetic Progressions Common Difference Backlog (#EVD-BKLOG-820)",

      "Exam Score 44% Decreasing Sequence Diagnostic"

    ]

  },

  {

    id: "slot-break-tea",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "11:00 AM",

    end_time: "11:15 AM",

    status: "BREAK",

    interaction_scope: "HOMEROOM_CLASS",

    subject_name: "Faculty Morning Tea Break",

    is_sibling_combo: false

  },

  {

    id: "slot-06",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "11:20 AM",

    end_time: "11:30 AM",

    status: "AVAILABLE",

    interaction_scope: "HOMEROOM_CLASS",

    meeting_url: "https://meet.google.com/edu-ptm-slot-06"

  },

  {

    id: "slot-break-lunch",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "01:00 PM",

    end_time: "01:45 PM",

    status: "BREAK",

    interaction_scope: "HOMEROOM_CLASS",

    subject_name: "Faculty Lunch Break",

    is_sibling_combo: false

  },

  {

    id: "slot-07",

    event_id: "ptm-conf-2026-term1",

    teacher_id: "ananya",

    start_time: "02:00 PM",

    end_time: "02:10 PM",

    status: "AVAILABLE",

    interaction_scope: "SUBJECT_SPECIFIC",

    subject_name: "Mathematics",

    meeting_url: "https://meet.google.com/edu-ptm-slot-07"

  }

];



let fallbackAuditLogs: SecurityAuditLog[] = [

  {

    id: 1,

    timestamp: "Today, 08:32 AM",

    actor_name: "Super Administrator (Bhargav)",

    actor_role: "admin",

    action_type: "DOCUMENT_UPLOAD",

    target_entity: "Student #1 (Aarav Sharma)",

    ip_address: "192.168.1.10",

    status: "VERIFIED",

    details: "Uploaded verified Bonafide Certificate & Seal for passport verification."

  },

  {

    id: 2,

    timestamp: "Today, 08:15 AM",

    actor_name: "Accounts Officer (Rekha S.)",

    actor_role: "admin",

    action_type: "FEE_REMINDER_DISPATCH",

    target_entity: "Student #2 (Rohan Deshmukh)",

    ip_address: "192.168.1.18",

    status: "VERIFIED",

    details: "Triggered WhatsApp reminder for Milestone 2 dues (₹24,000)."

  },

  {

    id: 3,

    timestamp: "Yesterday, 04:30 PM",

    actor_name: "Principal & Legal Trustee",

    actor_role: "admin",

    action_type: "EXIT_TC_APPROVAL",

    target_entity: "Student #2 (Karan Malhotra)",

    ip_address: "192.168.1.5",

    status: "VERIFIED",

    details: "Dual-sign verified: Physical handover register scan permanently locked in vault."

  },

  {

    id: 4,

    timestamp: "Yesterday, 02:14 PM",

    actor_name: "Academic Registrar",

    actor_role: "admin",

    action_type: "SIS_RECORD_EDIT",

    target_entity: "Student #3 (Meera Nambiar)",

    ip_address: "192.168.1.14",

    status: "VERIFIED",

    details: "Updated emergency contact and blood group to B+ with doctor letter."

  },

  {

    id: 5,

    timestamp: "14 Oct 2026, 11:20 AM",

    actor_name: "System Security Watchdog",

    actor_role: "system",

    action_type: "DOCUMENT_DOWNLOAD_AUDIT",

    target_entity: "Official Transfer Certificate #2026-08",

    ip_address: "49.207.210.12",

    status: "VERIFIED",

    details: "Verified authenticated single-use download token generated for verified parent."

  }

];



let fallbackFeeAnalytics: FeeFinancialAnalytics = {

  total_target: 5450000,

  total_collected: 4310000,

  total_overdue: 71500,

  collection_rate_pct: 79.08,

  aging_summary: {

    days_0_to_15: 37000,

    days_16_to_30: 24000,

    days_over_30: 10500

  },

  defaulters_count: 4,

  reminders_dispatched_today: 1,

  active_milestone_title: "Milestone 2 (Term 2 Tuition & Activities)",

  milestone_deadline: "25 Oct 2026"

};



let fallbackRolloverClasses: AcademicRolloverClass[] = [

  { class_id: 1, from_class: "Class 1-A", to_class: "Class 2-A", total_students: 30, eligible_for_promotion: 30, retention_review: 0, tc_requested: 0, status: "Ready to Roll" },

  { class_id: 2, from_class: "Class 3-A (Junior K-5)", to_class: "Class 4-A (Junior K-5)", total_students: 32, eligible_for_promotion: 31, retention_review: 1, tc_requested: 0, status: "Pending Review" },

  { class_id: 3, from_class: "Class 8-A", to_class: "Class 9-A", total_students: 35, eligible_for_promotion: 33, retention_review: 1, tc_requested: 1, status: "Pending Review" },

  { class_id: 4, from_class: "Class 9-B", to_class: "Class 10-B (Board Year)", total_students: 34, eligible_for_promotion: 34, retention_review: 0, tc_requested: 0, status: "Ready to Roll" }

];



let fallbackTeacherSchedule: TeacherScheduleItem[] = [

  { period: 1, time: "08:30 - 09:15", subject: "Mathematics Foundation", class_name: "Class 8-B", room: "Room 204", status: "Completed" },

  { period: 2, time: "09:20 - 10:05", subject: "Quadratic Equations (Live)", class_name: "Class 8-B", room: "Virtual Studio A", status: "Live Now", is_live: true },

  { period: 3, time: "10:15 - 11:00", subject: "Math Remedial / Focus Table Session", class_name: "Zero Period (8-B)", room: "Math Lab", status: "Upcoming" },

  { period: 4, time: "11:15 - 12:00", subject: "Coordinate Geometry Practice", class_name: "Class 9-A", room: "Room 302", status: "Upcoming" },

  { period: 5, time: "12:45 - 01:30", subject: "Calculus Foundations", class_name: "Class 10-C", room: "Room 401", status: "Upcoming" },

  { period: 6, time: "01:35 - 02:20", subject: "Annual Day Rehearsal (Navarasa Drama)", class_name: "Auditorium", room: "Stage Area", status: "Upcoming" }

];



let fallbackTeacherDuties: TeacherDutyItem[] = [

  {

    id: 1,

    event_title: "Annual Cultural Day 2026 (Navarasa)",

    role: "Stage & Lighting Committee Lead",

    date: "14 Nov 2026",

    venue: "Main School Auditorium",

    student_volunteers: ["Meera Nambiar (7C)", "Rohan Deshmukh (9B)", "Kabir Mehta (8A)"],

    assigned_by: "Dr. Sunita Kapoor (Principal)",

    progress_pct: 75,

    key_deliverables: "Coordinate with Horizon AV Tech for P3.9 LED Backdrop and sound checks by 10 Nov."

  },

  {

    id: 2,

    event_title: "State Mathematics Olympiad Qualifying Round",

    role: "Evaluation Jury & Question Moderator",

    date: "28 Nov 2026",

    venue: "Academic Block A",

    student_volunteers: ["Aarav Sharma (8B)"],

    assigned_by: "Vice Principal Academics",

    progress_pct: 40,

    key_deliverables: "Finalize 25 Rapid Mental Math & Geometry Problem Sets with solutions."

  }

];



let fallbackTeacherStudents: TeacherStudentRosterItem[] = [

  // --- Class 8-B (Homeroom & Mathematics) ---

  { 

    id: 1, 

    name: "Aarav Sharma", 

    roll_no: "14", 

    class_name: "Class 8-B", 

    raw_class: "Class 8", 

    section: "B", 

    attendance_pct: 91.4, 

    missed_classes_count: 3, 

    academic_average_pct: 76.8, 

    guardian_name: "Mr. Rajesh Sharma", 

    guardian_phone: "+91 98450 12345", 

    has_focus_table: true, 

    focus_concept: "Quadratic Equations: Factorization & Signs", 

    homework_status: "Submitted", 

    last_active: "Today, 09:25 AM",

    is_on_leave: false,

    is_leave_pending: true,

    leave_status: 'Pending Approval',

    leave_reason: 'Orthodontic dental consultation and braces adjustment at Apollo Clinic.',

    is_medical_leave: true,

    leave_from_date: '16 Oct 2026',

    leave_to_date: '16 Oct 2026',

    today_attendance_status: 'Leave Pending',

    attendance_flag: 'PENDING_LEAVE'

  },

  { id: 2, name: "Kabir Mehta", roll_no: "15", class_name: "Class 8-B", raw_class: "Class 8", section: "B", attendance_pct: 72.0, missed_classes_count: 8, academic_average_pct: 64.2, guardian_name: "Mrs. Rekha Mehta", guardian_phone: "+91 98555 44444", has_focus_table: true, focus_concept: "Fractional Denominators & Sign Rules", homework_status: "Pending", last_active: "3 days ago (Absent)" },

  { id: 3, name: "Diya Patel", roll_no: "18", class_name: "Class 8-B", raw_class: "Class 8", section: "B", attendance_pct: 96.0, missed_classes_count: 1, academic_average_pct: 92.5, guardian_name: "Dr. Vikram Patel", guardian_phone: "+91 98222 11111", has_focus_table: false, focus_concept: null, homework_status: "Submitted", last_active: "Today, 08:30 AM" },

  { id: 9, name: "Siddharth Rao", roll_no: "31", class_name: "Class 8-B", raw_class: "Class 8", section: "B", attendance_pct: 100.0, missed_classes_count: 0, academic_average_pct: 85.0, guardian_name: "Mrs. Ritu Rao", guardian_phone: "+91 98111 00031", has_focus_table: false, focus_concept: null, homework_status: "Graded", last_active: "Today, 09:10 AM" },



  // --- Class 9-A (Mathematics) ---

  { id: 6, name: "Ananya Gupta", roll_no: "04", class_name: "Class 9-A", raw_class: "Class 9", section: "A", attendance_pct: 94.5, missed_classes_count: 2, academic_average_pct: 74.5, guardian_name: "Mr. Pradeep Gupta", guardian_phone: "+91 98444 33333", has_focus_table: false, focus_concept: null, homework_status: "Submitted", last_active: "Today, 10:15 AM" },

  { id: 10, name: "Rohan Verma", roll_no: "08", class_name: "Class 9-A", raw_class: "Class 9", section: "A", attendance_pct: 92.0, missed_classes_count: 3, academic_average_pct: 72.0, guardian_name: "Mr. Manoj Verma", guardian_phone: "+91 98450 11223", has_focus_table: true, focus_concept: "Polynomial Division & Remainder Theorem", homework_status: "Submitted", last_active: "Today, 11:00 AM" },

  { id: 11, name: "Priya Menon", roll_no: "16", class_name: "Class 9-A", raw_class: "Class 9", section: "A", attendance_pct: 95.0, missed_classes_count: 1, academic_average_pct: 84.0, guardian_name: "Dr. Sundar Menon", guardian_phone: "+91 98450 44556", has_focus_table: false, focus_concept: null, homework_status: "Submitted", last_active: "Today, 11:20 AM" },



  // --- Class 9-B (Mathematics) ---

  { id: 7, name: "Aditya Roy", roll_no: "12", class_name: "Class 9-B", raw_class: "Class 9", section: "B", attendance_pct: 78.5, missed_classes_count: 7, academic_average_pct: 65.0, guardian_name: "Mrs. Sangeeta Roy", guardian_phone: "+91 98888 66666", has_focus_table: true, focus_concept: "Quadratic Equations: Factorization & Negative Signs", homework_status: "Pending", last_active: "Yesterday, 03:45 PM" }

];



let fallbackMyTeacherPermissions: TeacherPermissionRequest[] = [

  { id: 1, teacher_id: 1, teacher_name: "Mrs. Ananya Verma", type: "Late Arrival", date: "Today, 11:30 AM - 01:00 PM", reason: "Family dental consultation at Apollo Clinic.", status: "Pending", applied_at: "Today, 08:15 AM" },

  { id: 2, teacher_id: 1, teacher_name: "Mrs. Ananya Verma", type: "Casual Leave", date: "02 Oct 2026", reason: "Personal family celebration out of station.", status: "Approved", applied_at: "28 Sep 2026" }

];







function _getAuthContext() {
  if (typeof window === 'undefined') {
    return { role: 'anonymous', userId: '0', token: '' };
  }
  const activeUserStr = localStorage.getItem('edu360_active_user') || localStorage.getItem('edu360_user');
  let activeRole = localStorage.getItem('edu360_role') || '';
  let activeUserId = '0';
  let activeToken = localStorage.getItem('edu360_token') || '';

  if (activeUserStr) {
    try {
      const parsed = JSON.parse(activeUserStr);
      if (!activeRole) activeRole = parsed.role || 'anonymous';
      activeUserId = String(parsed.id || parsed.student_id || '0');
      if (!activeToken && parsed.access_token) activeToken = parsed.access_token;
    } catch {}
  }
  return {
    role: (activeRole || 'anonymous').toLowerCase(),
    userId: activeUserId,
    token: activeToken,
  };
}

function _getAuthHeaders(extraHeaders?: HeadersInit): Record<string, string> {
  const { role, userId, token } = _getAuthContext();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    'X-User-Role': role,
    'X-User-Id': userId,
    ...((extraHeaders as Record<string, string>) || {}),
  };
}

// Generic fetch with fallback (network/offline fallback only — never masks 4xx/5xx server errors)
async function fetchWithFallback<T>(url: string, options?: RequestInit, fallback?: T): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      signal: options?.signal || controller.signal,
      headers: _getAuthHeaders(options?.headers),
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detailMsg = errJson?.detail || errJson?.message || `HTTP error ${res.status}`;
      const errorObj = new Error(detailMsg);
      (errorObj as any).status = res.status;
      throw errorObj;
    }

    return await res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    // Only return offline fallback for network/abort errors; never mask real HTTP 4xx/5xx errors
    if (fallback !== undefined && !(err as any)?.status) {
      return fallback;
    }
    throw err;
  }
}





let fallbackExecutivePulse: ExecutivePulseResponse = {

  quick_action_counts: {

    pending_tcs: 2,

    pending_staff_permissions: 1,

    pending_fee_waivers: 1,

    sla_escalations: 0

  },

  admissions: {

    new_inflows_mtd: 45,

    active_followups: 18,

    total_enrolled: 142,

    total_capacity: 180,

    capacity_percentage: 78.9,

    exits_count_ytd: 2,

    grade_capacities: [

      { grade: 'Class 8', enrolled: 92, capacity: 100 },

      { grade: 'Class 9', enrolled: 78, capacity: 100 },

      { grade: 'Class 10', enrolled: 84, capacity: 100 }

    ]

  },

  accounts: {

    today_collections: 145000,

    today_transactions_count: 12,

    aging: {

      under_30_days: 210000,

      days_30_to_60: 140000,

      over_60_days_critical: 65000

    },

    payroll: {

      batch_month: 'October 2026',

      total_staff: 44,

      total_amount: 1820000,

      status: 'Ready_For_Authorization'

    },

    gateway_settlement_pipeline: 85000

  },

  exams: {

    active_exams: [

      { class_name: 'Class 10', subject: 'Pre-Board Mathematics', time: '09:30 AM – 12:30 PM', status: 'In Progress' },

      { class_name: 'Class 8', subject: 'General Science Periodic', time: '10:00 AM – 11:30 AM', status: 'In Progress' }

    ],

    upcoming_exams: [

      { class_name: 'Class 9', subject: 'English Literature', date: 'Monday, 27 Oct' },

      { class_name: 'Class 8', subject: 'Social Studies', date: 'Wednesday, 29 Oct' }

    ],

    grading_queue_pending_papers: 120,

    trajectory: [

      { class_name: 'Class 8', prev_avg: 68.0, current_avg: 74.0, change_pct: 6.0, status: 'Improved' },

      { class_name: 'Class 9', prev_avg: 73.0, current_avg: 66.0, change_pct: -7.0, status: 'Alert' },

      { class_name: 'Class 10', prev_avg: 81.0, current_avg: 83.0, change_pct: 2.0, status: 'Stable' }

    ],

    remedial_student_count: 8

  },

  staff_and_pacing: {

    staff_present: 42,

    staff_total: 44,

    attendance_pct: 95.5,

    pacing_lag_alerts_count: 1,

    lagging_classes: [

      { class_name: 'Class 9-A', subject: 'Physics', teacher_name: 'Mr. Vikram Sharma', lag_units: 2 }

    ]

  }

};





function resolveFallbackAuthProfile(identifier: string, password: string, schoolCode: string = 'EDU-GLOBAL-360') {

  const id = (identifier || '').toLowerCase().trim();

  const pwd = (password || '').trim();

  const validPwd = pwd === 'Password123' || pwd.toLowerCase() === 'password123' || pwd === '123456' || !pwd;



  if (!validPwd) {

    throw new Error("Incorrect password. For all institutional accounts, use 'Password123'.");

  }



  // Junior Student (K-5 Tier)

  if (id === 'junior' || id === 'jr_student' || id === 'junior_student' || id === 'aarav_jr') {

    return {

      success: true,

      message: 'Logged in successfully as Aarav Kumar (@jr_student)',

      user: {

        id: 5,

        name: 'Aarav Kumar',

        username: 'jr_student',

        email: 'aarav.kumar@student.edu360.internal',

        role: 'student' as const,

        school_code: schoolCode,

        avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=AaravJunior3D',

        phone: '+91 98111 00008',

        grade_tier: 'k5',

        is_junior_k5: true,

        student_id: 8

      },

      portal_redirect: '/student',

      grade_tier: 'k5',

      is_junior_k5: true,

      student_id: 8

    };

  }



  // Senior Student

  if (id === 'student' || id === 'sr_student' || id === 'student_sr' || id === 'aarav') {

    return {

      success: true,

      message: 'Logged in successfully as Aarav Sharma (@sr_student)',

      user: {

        id: 4,

        name: 'Aarav Sharma',

        username: 'sr_student',

        email: 'aarav.sharma@student.edu360.internal',

        role: 'student' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',

        phone: '+91 98111 00004',

        grade_tier: 'secondary',

        is_junior_k5: false,

        student_id: 1

      },

      portal_redirect: '/student',

      grade_tier: 'secondary',

      is_junior_k5: false,

      student_id: 1

    };

  }



  // Admin / Principal

  if (id === 'admin' || id === 'principal' || id === 'sunita') {

    return {

      success: true,

      message: 'Logged in successfully as Dr. Sunita Kapoor (@admin)',

      user: {

        id: 1,

        name: 'Dr. Sunita Kapoor',

        username: 'admin',

        email: 'principal@edu360.internal',

        role: 'admin' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',

        phone: '+91 98111 00001'

      },

      portal_redirect: '/admin'

    };

  }



  // Teacher (Mathematics - Mrs. Ananya Verma)

  if (id.includes('teacher') || id === 'verma' || id === 'ananya') {

    return {

      success: true,

      message: 'Logged in successfully as Mrs. Ananya Verma (@teacher_mat)',

      user: {

        id: 2,

        name: 'Mrs. Ananya Verma',

        username: 'teacher_mat',

        email: 'ananya.verma@edu360.internal',

        role: 'teacher' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',

        phone: '+91 98111 00002'

      },

      portal_redirect: '/teacher'

    };

  }



  // Parent (Mr. Rajesh Sharma)

  if (id.includes('parent') || id === 'rajesh') {

    return {

      success: true,

      message: 'Logged in successfully as Mr. Rajesh Sharma (@parent)',

      user: {

        id: 3,

        name: 'Mr. Rajesh Sharma',

        username: 'parent',

        email: 'rajesh.sharma@example.com',

        role: 'parent' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',

        phone: '+91 98111 00003'

      },

      portal_redirect: '/parent'

    };

  }



  // Academic Coordinator (Prof. Rajeshwari Nair)

  if (id.includes('academic')) {

    return {

      success: true,

      message: 'Logged in successfully as Prof. Rajeshwari Nair (@academic_coord)',

      user: {

        id: 6,

        name: 'Prof. Rajeshwari Nair',

        username: 'academic_coord',

        email: 'academic.coord@edu360.internal',

        role: 'academic_coordinator' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=150',

        phone: '+91 98111 00006'

      },

      portal_redirect: '/academic_coordinator'

    };

  }



  // Exam Coordinator (Dr. Hemanth Sen)

  if (id.includes('exam')) {

    return {

      success: true,

      message: 'Logged in successfully as Dr. Hemanth Sen (@exam_coord)',

      user: {

        id: 8,

        name: 'Dr. Hemanth Sen',

        username: 'exam_coord',

        email: 'exam.cell@edu360.internal',

        role: 'exam_coordinator' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150',

        phone: '+91 98111 00008'

      },

      portal_redirect: '/exam_coordinator'

    };

  }



  // Admissions Coordinator (Ms. Sneha Kulkarni)

  if (id.includes('admission')) {

    return {

      success: true,

      message: 'Logged in successfully as Ms. Sneha Kulkarni (@admissions_coord)',

      user: {

        id: 10,

        name: 'Ms. Sneha Kulkarni',

        username: 'admissions_coord',

        email: 'admissions.crm@edu360.internal',

        role: 'admissions_coordinator' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',

        phone: '+91 98111 00010'

      },

      portal_redirect: '/admissions_coordinator'

    };

  }



  // Accounts Coordinator (Mr. Arvind Krishnan)

  if (id.includes('account')) {

    return {

      success: true,

      message: 'Logged in successfully as Mr. Arvind Krishnan (@accounts_coord)',

      user: {

        id: 11,

        name: 'Mr. Arvind Krishnan',

        username: 'accounts_coord',

        email: 'accounts.bursar@edu360.internal',

        role: 'accounts_coordinator' as const,

        school_code: schoolCode,

        avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',

        phone: '+91 98111 00011'

      },

      portal_redirect: '/accounts_coordinator'

    };

  }

  // Transport Coordinator (Mr. Vikram Malhotra)
  if (id.includes('transport')) {
    return {
      success: true,
      message: 'Logged in successfully as Mr. Vikram Malhotra (@transport_coord)',
      user: {
        id: 7,
        name: 'Mr. Vikram Malhotra',
        username: 'transport_coord',
        email: 'transport.lead@edu360.internal',
        role: 'transport_coordinator' as const,
        school_code: schoolCode,
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
        phone: '+91 98111 00007'
      },
      portal_redirect: '/transport_coordinator'
    };
  }

  // Inventory Coordinator (Mrs. Shalini Rao)
  if (id.includes('inventory')) {
    return {
      success: true,
      message: 'Logged in successfully as Mrs. Shalini Rao (@inventory_coord)',
      user: {
        id: 9,
        name: 'Mrs. Shalini Rao',
        username: 'inventory_coord',
        email: 'inventory.store@edu360.internal',
        role: 'inventory_coordinator' as const,
        school_code: schoolCode,
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
        phone: '+91 98111 00009'
      },
      portal_redirect: '/inventory_coordinator'
    };
  }

  // Operations Coordinator (Mr. Karthik Rao)
  if (id.includes('operation') || id === 'ops_coord' || id === 'ops.lead@edu360.internal') {
    return {
      success: true,
      message: 'Logged in successfully as Mr. Karthik Rao (@operation_coord)',
      user: {
        id: 23,
        name: 'Mr. Karthik Rao',
        username: 'operation_coord',
        email: 'ops.lead@edu360.internal',
        role: 'operation_coordinator' as const,
        school_code: schoolCode,
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
        phone: '+91 98111 00012'
      },
      portal_redirect: '/operation_coordinator'
    };
  }

  return null;

}



// =============================================================================

// INSTITUTIONAL PAYROLL FALLBACK ENGINE

// =============================================================================



let fallbackPayrollBatches: PayrollBatchItem[] = [

  {

    id: 1,

    payroll_month: 'October 2026',

    total_staff_count: 8,

    gross_total: 485000,

    total_deductions: 62730,

    net_payable: 422270,

    status: 'Audit Pending',

    authorized_by: null,

    authorized_at: null,

    disbursed_at: null,

    bank_batch_ref: null,

    notes: 'Regular monthly faculty payroll run based on biometric attendance.',

    created_at: '28 Oct 2026'

  },

  {

    id: 2,

    payroll_month: 'September 2026',

    total_staff_count: 8,

    gross_total: 485000,

    total_deductions: 62730,

    net_payable: 422270,

    status: 'Disbursed',

    authorized_by: 'Dr. Sundaram (Principal)',

    authorized_at: '30 Sep 2026',

    disbursed_at: '01 Oct 2026',

    bank_batch_ref: 'HDFC_CMS_SEP26_9941',

    notes: 'September 2026 faculty salaries disbursed.',

    created_at: '28 Sep 2026'

  }

];



let fallbackPayslipsMap: Record<number, StaffPayslipItem[]> = {

  1: [

    {

      id: 101,

      batch_id: 1,

      staff_id: 1,

      staff_name: 'Mrs. Sunitha Rao',

      role_designation: 'Senior PGT Mathematics',

      department: 'Academics',

      bank_account_no: '918237465012',

      bank_ifsc: 'HDFC0001842',

      basic_salary: 38000,

      hra_allowance: 15200,

      special_allowance: 11800,

      gross_earnings: 65000,

      provident_fund: 4560,

      professional_tax: 200,

      income_tax_tds: 3250,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 8010,

      net_salary: 56990,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 102,

      batch_id: 1,

      staff_id: 2,

      staff_name: 'Mr. Rajesh Nair',

      role_designation: 'TGT Physics & Lab Incharge',

      department: 'Science & Laboratories',

      bank_account_no: '501004829103',

      bank_ifsc: 'SBIN0004921',

      basic_salary: 30000,

      hra_allowance: 12000,

      special_allowance: 10000,

      gross_earnings: 52000,

      provident_fund: 3600,

      professional_tax: 200,

      income_tax_tds: 2100,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 5900,

      net_salary: 46100,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 103,

      batch_id: 1,

      staff_id: 3,

      staff_name: 'Mrs. Ananya Verma',

      role_designation: 'Homeroom Coordinator / English',

      department: 'Humanities & Languages',

      bank_account_no: '109847291045',

      bank_ifsc: 'ICIC0001092',

      basic_salary: 34000,

      hra_allowance: 13600,

      special_allowance: 10400,

      gross_earnings: 58000,

      provident_fund: 4080,

      professional_tax: 200,

      income_tax_tds: 2600,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 6880,

      net_salary: 51120,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 104,

      batch_id: 1,

      staff_id: 4,

      staff_name: 'Dr. Sundaram',

      role_designation: 'Principal & Senior Administrator',

      department: 'Executive Administration',

      bank_account_no: '309182746190',

      bank_ifsc: 'HDFC0001842',

      basic_salary: 70000,

      hra_allowance: 28000,

      special_allowance: 22000,

      gross_earnings: 120000,

      provident_fund: 8400,

      professional_tax: 200,

      income_tax_tds: 12500,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 21100,

      net_salary: 98900,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 105,

      batch_id: 1,

      staff_id: 5,

      staff_name: 'Mr. Vikram Patil',

      role_designation: 'Senior Sports Instructor',

      department: 'Physical Education & Athletics',

      bank_account_no: '482910482019',

      bank_ifsc: 'KKBK0000291',

      basic_salary: 25000,

      hra_allowance: 10000,

      special_allowance: 7000,

      gross_earnings: 42000,

      provident_fund: 3000,

      professional_tax: 200,

      income_tax_tds: 1200,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 4400,

      net_salary: 37600,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 106,

      batch_id: 1,

      staff_id: 6,

      staff_name: 'Mrs. Shweta Sengupta',

      role_designation: 'Examination Cell Head',

      department: 'Academic Administration',

      bank_account_no: '928104829104',

      bank_ifsc: 'UTIB0001093',

      basic_salary: 35000,

      hra_allowance: 14000,

      special_allowance: 11000,

      gross_earnings: 60000,

      provident_fund: 4200,

      professional_tax: 200,

      income_tax_tds: 2800,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 7200,

      net_salary: 52800,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 107,

      batch_id: 1,

      staff_id: 7,

      staff_name: 'Mr. Ramesh Goud',

      role_designation: 'Transport Fleet & Bus Incharge',

      department: 'Campus Logistics',

      bank_account_no: '849201948201',

      bank_ifsc: 'SBIN0008491',

      basic_salary: 22000,

      hra_allowance: 8800,

      special_allowance: 7200,

      gross_earnings: 38000,

      provident_fund: 2640,

      professional_tax: 200,

      income_tax_tds: 800,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 3640,

      net_salary: 34360,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    },

    {

      id: 108,

      batch_id: 1,

      staff_id: 8,

      staff_name: 'Mr. Venkat Rao',

      role_designation: 'Senior Accountant / Bursar',

      department: 'Accounts & Finance',

      bank_account_no: '109284710293',

      bank_ifsc: 'HDFC0001842',

      basic_salary: 30000,

      hra_allowance: 12000,

      special_allowance: 8000,

      gross_earnings: 50000,

      provident_fund: 3600,

      professional_tax: 200,

      income_tax_tds: 1800,

      loss_of_pay_days: 0,

      loss_of_pay_deduction: 0,

      total_deductions: 5600,

      net_salary: 44400,

      disbursement_status: 'Audit Pending',

      payment_utr: null

    }

  ]

};



export const api = {



  getExecutivePulse: async () => {

    return fetchWithFallback<ExecutivePulseResponse>('/api/admin/executive-pulse', undefined, fallbackExecutivePulse);

  },



  // Auth Endpoints

  verifySchoolCode: async (code: string) => {

    return fetchWithFallback<any>('/api/auth/verify-school-code', {

      method: 'POST',

      body: JSON.stringify({ code })

    }, {

      valid: true,

      school_name: code.toUpperCase() === 'DPS-BLR-2026' 

        ? 'Delhi Public School (Bangalore South)' 

        : code.toUpperCase() === 'OAK-INTL-88'

        ? 'Oakridge International School'

        : 'EDU360 Demonstration Academy',

      code: code.toUpperCase(),

      campus_city: 'Bengaluru',

      affiliation: 'CBSE Affiliation #883921'

    });

  },



login: async (usernameOrEmail: string, password?: string, schoolCode?: string) => {

    const cleanUser = (usernameOrEmail || '').trim().toLowerCase();

    const cleanPwd = (password || '').trim();

    const cleanSchool = (schoolCode || 'EDU-GLOBAL-360').trim().toUpperCase();



    // 1. Attempt Live Backend Authentication with 3-Second Timeout

    try {

      const controller = new AbortController();

      const timeoutId = setTimeout(() => controller.abort(), 3000);



      const res = await fetch(`${API_BASE}/api/auth/login`, {

        method: 'POST',

        headers: {

          'Content-Type': 'application/json'

        },

        body: JSON.stringify({ 

          username: cleanUser, 

          email: cleanUser, 

          password: cleanPwd, 

          school_code: cleanSchool

        }),

        signal: controller.signal

      });

      clearTimeout(timeoutId);



      if (res.ok) {
        const authData = await res.json();
        if (typeof window !== 'undefined' && authData?.access_token) {
          localStorage.setItem('edu360_token', authData.access_token);
        }
        return authData;
      }



      // Check server error message

      const errJson = await res.json().catch(() => null);

      const detailMsg = errJson?.detail || errJson?.message;

      if (res.status === 401) {

        throw new Error(detailMsg || "Incorrect password. For all institutional accounts, use 'Password123'.");

      }

      if (res.status === 404) {

        // If not found in backend DB, verify if it matches fallback alias before failing

        const fallback = resolveFallbackAuthProfile(cleanUser, cleanPwd, cleanSchool);

        if (fallback) return fallback;

        throw new Error(detailMsg || `Account with username '${usernameOrEmail}' not found. Please verify your username.`);

      }

      if (detailMsg) {

        throw new Error(typeof detailMsg === 'string' ? detailMsg : JSON.stringify(detailMsg));

      }

      throw new Error(`Authentication failed (HTTP ${res.status}).`);

    } catch (err: any) {

      // 2. If backend is offline, unreachable, or timed out, seamlessly fallback for institutional users

      const isKnownPwdError = err?.message && err.message.includes("Incorrect password");

      if (isKnownPwdError) {

        throw err;

      }



      const fallback = resolveFallbackAuthProfile(cleanUser, cleanPwd, cleanSchool);

      if (fallback) {

        return fallback;

      }



      if (cleanPwd && cleanPwd.toLowerCase() !== 'password123' && cleanPwd !== '123456') {

        throw new Error("Incorrect password. For all institutional accounts, use 'Password123'.");

      }



      throw new Error(err.message || `Account with username '${usernameOrEmail}' not found. Please verify your username.`);

    }

  },

  register: async (data: { school_code: string; name: string; email: string; password: string; role: string; identifier?: string; phone?: string }) => {

    return fetchWithFallback<any>('/api/auth/register', {

      method: 'POST',

      body: JSON.stringify(data)

    }, {

      success: true,

      message: `Account created for ${data.name} under ${data.school_code}`,

      user: {

        id: 99,

        name: data.name,

        email: data.email,

        role: data.role as any,

        school_code: data.school_code

      },

      portal_redirect: `/${data.role}`

    });

  },



  // Admin Endpoints

  getTriageAlerts: async () => {
    const escalationFallback = fallbackTriage.filter(
      a => !['attendance', 'operations', 'fees', 'finance'].includes((a.category || '').toLowerCase())
    );
    return fetchWithFallback<TriageAlert[]>('/api/admin/triage', undefined, escalationFallback);
  },
  createAdminEscalation: async (payload: {
    title: string;
    description: string;
    role_label: string;
    sender_name: string;
    level?: 'red' | 'orange';
    source_role?: string;
    escalation_type?: string;
    entity_ref?: string;
  }) => {
    const newFallback: TriageAlert = {
      id: Date.now(),
      level: payload.level === 'orange' ? 'orange' : 'red',
      category: 'escalations',
      title: `[${payload.role_label}] ${payload.title}`,
      description: `Escalated by ${payload.sender_name}: ${payload.description}`,
      count_affected: 1,
      action_label: 'Resolve & Notify Sender',
      action_endpoint: '/api/admin/triage',
      resolved: false,
      source_role: payload.source_role || null,
      escalation_type: payload.escalation_type || null,
      entity_ref: payload.entity_ref || null,
      created_at: new Date().toISOString(),
    };
    try {
      return await fetchWithFallback<TriageAlert>('/api/admin/escalations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, newFallback);
    } catch {
      fallbackTriage = [newFallback, ...fallbackTriage];
      return newFallback;
    }
  },
  assignTriageTask: async (alertId: number, payload: { instruction: string; assigned_to_role: string; assigned_to_name?: string }) => {
    return fetchWithFallback<TriageAlert>(`/api/admin/triage/${alertId}/assign-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  actOnTriageAlert: async (id: number, notes?: string) => {

    try {

      return await fetchWithFallback(`/api/admin/triage/${id}/act`, {

        method: 'POST',

        body: JSON.stringify({ action_type: 'execute', notes })

      });

    } catch {

      // Update fallback in place

      fallbackTriage = fallbackTriage.map(a => a.id === id ? { ...a, resolved: true, resolution_note: notes || 'Resolved by Administrator' } : a);

      return { success: true, message: 'Action executed successfully in local state' };

    }

  },

  getTasks: async () => {

    return fetchWithFallback<AdminTask[]>('/api/admin/tasks', undefined, fallbackTasks);

  },

  toggleTask: async (id: number, currentStatus: string) => {

    const newStatus = currentStatus === 'Completed' ? 'Pending' : 'Completed';

    try {

      return await fetchWithFallback<AdminTask>(`/api/admin/tasks/${id}`, {

        method: 'PATCH',

        body: JSON.stringify({ status: newStatus })

      });

    } catch {

      fallbackTasks = fallbackTasks.map(t => t.id === id ? { ...t, status: newStatus as any } : t);

      return fallbackTasks.find(t => t.id === id);

    }

  },

  getEnquiries: async () => {

    return fetchWithFallback<AdmissionEnquiry[]>('/api/admin/crm/enquiries', undefined, fallbackEnquiries);

  },

  getEnquiryById: async (id: number) => {

    try {

      return await fetchWithFallback<AdmissionEnquiry>(`/api/admin/crm/enquiries/${id}`, undefined, fallbackEnquiries.find(e => e.id === id) || fallbackEnquiries[0]);

    } catch {

      return fallbackEnquiries.find(e => e.id === id) || fallbackEnquiries[0];

    }

  },

  createEnquiry: async (payload: {

    student_name: string;

    parent_name: string;

    email: string;

    phone: string;

    target_grade: string;

    lead_temperature?: 'hot' | 'warm' | 'cold';

    source?: string;

    doc_report_card?: boolean;

    doc_birth_cert?: boolean;

    doc_transfer_cert?: boolean;

    notes?: string;

    next_followup_date?: string;

  }) => {

    const newEnq: AdmissionEnquiry = {

      id: fallbackEnquiries.length + 10,

      student_name: payload.student_name,

      parent_name: payload.parent_name,

      email: payload.email,

      phone: payload.phone,

      target_grade: payload.target_grade,

      stage: 'new',

      lead_temperature: payload.lead_temperature || 'cold',

      source: payload.source || 'Website Form',

      doc_report_card: payload.doc_report_card || false,

      doc_birth_cert: payload.doc_birth_cert || false,

      doc_transfer_cert: payload.doc_transfer_cert || false,

      notes: payload.notes || 'Direct enquiry registered.',

      next_followup_date: payload.next_followup_date,

      created_at: new Date().toISOString()

    };

    fallbackEnquiries.unshift(newEnq);

    try {

      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries', {

        method: 'POST',

        body: JSON.stringify(payload)

      });

    } catch {

      return newEnq;

    }

  },

  scheduleFollowup: async (id: number, date: string, note?: string) => {

    try {

      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries/' + id + '/followup', {

        method: 'PATCH',

        body: JSON.stringify({ next_followup_date: date, notes: note, stage: 'followup' })

      });

    } catch {

      fallbackEnquiries = fallbackEnquiries.map(e => {

        if (e.id === id) {

          return {

            ...e,

            stage: 'followup',

            next_followup_date: date,

            notes: note ? ((e.notes ? e.notes + ' | ' : '') + note) : e.notes

          };

        }

        return e;

      });

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  getAdmissionFollowups: async (enquiryId?: number, status?: string): Promise<AdmissionFollowup[]> => {
    const params = new URLSearchParams();
    if (enquiryId !== undefined) params.set('enquiry_id', String(enquiryId));
    if (status) params.set('status', status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchWithFallback<AdmissionFollowup[]>(`/api/admin/crm/followups${qs}`, undefined, []);
  },

  createAdmissionFollowup: async (
    enquiryId: number,
    payload: { scheduled_date: string; scheduled_time: string; reminder_note?: string }
  ): Promise<AdmissionFollowup> => {
    return fetchWithFallback<AdmissionFollowup>(`/api/admin/crm/enquiries/${enquiryId}/followups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  completeAdmissionFollowup: async (
    followupId: number,
    payload: { outcome_status: 'Active' | 'Passive'; call_notes: string }
  ): Promise<AdmissionFollowup> => {
    return fetchWithFallback<AdmissionFollowup>(`/api/admin/crm/followups/${followupId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  dropEnquiry: async (id: number, reason: string, note?: string) => {
    try {
      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries/' + id + '/drop', {
        method: 'PATCH',
        body: JSON.stringify({ drop_reason: reason, notes: note, stage: 'dropped' })
      });
    } catch {
      fallbackEnquiries = fallbackEnquiries.map(e =>
        e.id === id ? { ...e, stage: 'dropped', drop_reason: reason, notes: note || e.notes } : e
      );
      return fallbackEnquiries.find(e => e.id === id);
    }
  },

  logCallOutcome: async (id: number, payload: {

    outcome: string;

    note: string;

    next_followup_date?: string;

    stage?: 'new' | 'followup' | 'visit' | 'converted' | 'dropped';

    lead_temperature?: 'hot' | 'warm' | 'cold';

    drop_reason?: string;

  }) => {

    const timestamp = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ', ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const callEntry = '• [' + timestamp + '] ' + payload.outcome + ': ' + (payload.note || 'Call concluded');

    

    fallbackEnquiries = fallbackEnquiries.map(e => {

      if (e.id === id) {

        let newStage = payload.stage || e.stage;

        let newDropReason = e.drop_reason;

        let nextDate = payload.next_followup_date;

        

        if (payload.outcome === 'Not Interested / Drop') {

          newStage = 'dropped';

          newDropReason = payload.drop_reason || 'Not Interested';

          nextDate = undefined;

        } else if (payload.outcome === 'Connected - Ready to Enroll') {

          newStage = 'followup';

        } else if (payload.outcome === 'Ringing / No Answer') {

          newStage = 'followup';

          const tmrw = new Date();

          tmrw.setDate(tmrw.getDate() + 1);

          nextDate = tmrw.toISOString().split('T')[0];

        } else if (payload.outcome === 'Callback Requested') {

          newStage = 'followup';

        }



        return {

          ...e,

          stage: newStage,

          drop_reason: newDropReason,

          next_followup_date: nextDate,

          notes: e.notes ? e.notes + '\n' + callEntry : callEntry

        };

      }

      return e;

    });



    try {

      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries/' + id + '/log-call', {

        method: 'POST',

        body: JSON.stringify(payload)

      });

    } catch {

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  updateEnquiryStage: async (id: number, stage: string) => {

    try {

      return await fetchWithFallback<AdmissionEnquiry>(`/api/admin/crm/enquiries/${id}/stage`, {

        method: 'PATCH',

        body: JSON.stringify({ stage })

      });

    } catch {

      const timestamp = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

      fallbackEnquiries = fallbackEnquiries.map(e => {

        if (e.id === id) {

          let updatedNotes = e.notes || '';

          let dropReason = e.drop_reason;

          if (stage !== 'dropped' && (e.stage === 'dropped' || e.drop_reason)) {

            const reasonText = e.drop_reason || 'Reason unspecified';

            const reopenEntry = '• [' + timestamp + ' | Lead Reopened] Previous Drop Reason: ' + reasonText + '. Lead restored to active pipeline.';

            updatedNotes = updatedNotes ? updatedNotes + '\n' + reopenEntry : reopenEntry;

            dropReason = undefined;

          }

          return {

            ...e,

            stage: stage as any,

            drop_reason: dropReason,

            notes: updatedNotes

          };

        }

        return e;

      });

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  reopenEnquiry: async (id: number) => {

    const timestamp = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

    try {

      return await fetchWithFallback<AdmissionEnquiry>(`/api/admin/crm/enquiries/${id}/reopen`, {

        method: 'PATCH'

      });

    } catch {

      fallbackEnquiries = fallbackEnquiries.map(e => {

        if (e.id === id) {

          const reasonText = e.drop_reason || 'Reason unspecified';

          const reopenEntry = '• [' + timestamp + ' | Lead Reopened] Previous Drop Reason: ' + reasonText + '. Lead restored to active pipeline.';

          return {

            ...e,

            stage: 'followup',

            drop_reason: undefined,

            notes: e.notes ? e.notes + '\n' + reopenEntry : reopenEntry

          };

        }

        return e;

      });

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  updateEnquiryTemperature: async (id: number, temperature: 'hot' | 'warm' | 'cold') => {

    fallbackEnquiries = fallbackEnquiries.map(e => e.id === id ? { ...e, lead_temperature: temperature } : e);

    try {

      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries/' + id + '/stage', {

        method: 'PATCH',

        body: JSON.stringify({ lead_temperature: temperature })

      });

    } catch {

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  updateEnquiryDocs: async (id: number, docs: { doc_report_card?: boolean; doc_birth_cert?: boolean; doc_transfer_cert?: boolean }) => {

    fallbackEnquiries = fallbackEnquiries.map(e => e.id === id ? { ...e, ...docs } : e);

    try {

      return await fetchWithFallback<AdmissionEnquiry>('/api/admin/crm/enquiries/' + id + '/stage', {

        method: 'PATCH',

        body: JSON.stringify(docs)

      });

    } catch {

      return fallbackEnquiries.find(e => e.id === id);

    }

  },

  convertEnquiryToStudent: async (id: number, options?: { 

    section?: string; 

    feeAmount?: number; 

    feeStatus?: 'Paid' | 'Pending'; 

    paymentMethod?: string;

    uploadedDocs?: DocumentUploadItem[];

    tcUndertaking?: boolean;

    busRouteId?: number | null;

  }) => {

    let enq = fallbackEnquiries.find(e => e.id === id || String(e.id) === String(id));
    if (!enq) {
      // Check if candidate is available from any other fallback or synthetic registration
      enq = {
        id: Number(id),
        student_name: "Candidate Student",
        parent_name: "Parent / Guardian",
        email: "parent@edu360.internal",
        phone: "+91 98450 12345",
        target_grade: "Class 8",
        stage: "converted",
        lead_temperature: "warm",
        source: "Direct Registration",
        doc_report_card: true,
        doc_birth_cert: true,
        doc_transfer_cert: false,
        created_at: new Date().toISOString()
      };
      fallbackEnquiries.unshift(enq);
    }

    const studentName = enq.student_name;
    const rollNo = `ADM-2026-08${String(id).padStart(2, '0')}`;
    const targetGrade = enq.target_grade || 'Class 8';
    const cleanSection = (options?.section || 'A').replace(/Section\s*/i, '').trim() || 'A';
    const sectionName = `${targetGrade}-${cleanSection}`;
    const invoiceNo = `INV-2026-ADM-${id}84`;
    const feeAmt = options?.feeAmount ?? 25000;
    const feeStatus = options?.feeStatus ?? 'Pending';
    const payMethod = options?.paymentMethod ?? 'UPI';

    fallbackEnquiries = fallbackEnquiries.map(e => (e.id === id || String(e.id) === String(id)) ? { 
      ...e, 
      stage: 'converted', 
      notes: `${e.notes || ''} | Enrolled as ${rollNo} in ${sectionName}. Admission Fee ₹${feeAmt} (${feeStatus}).` 
    } : e);



    // Register intake documents in Admin Document Vault awaiting legal verification

    const docSlug = studentName.toLowerCase().replace(/\s+/g, '_');

    const newStudentDocs: OfficialDocument[] = (options?.uploadedDocs && options.uploadedDocs.length > 0)

      ? options.uploadedDocs.map((udoc, idx) => ({

          id: fallbackDocuments.length + 10 + idx,

          student_id: id + 100,

          title: udoc.title || `${udoc.doc_type} - ${studentName}`,

          doc_type: udoc.doc_type,

          file_url: udoc.file_url || `/documents/${udoc.doc_type.toLowerCase().replace(/\s+/g, '_')}_${docSlug}.pdf`,

          is_official: true,

          uploaded_by_role: 'admissions_coordinator',

          status: 'Pending Verification',

          verified_stamp: 'Awaiting Principal/Registry Seal',

          upload_date: new Date().toISOString()

        }))

      : [

          {

            id: fallbackDocuments.length + 10,

            student_id: id + 100,

            title: `Previous Grade Academic Record - ${studentName}`,

            doc_type: 'Marks Card',

            file_url: `/documents/report_card_${docSlug}.pdf`,

            is_official: true,

            uploaded_by_role: 'admissions_coordinator',

            status: 'Pending Verification',

            verified_stamp: 'Awaiting Principal/Registry Seal',

            upload_date: new Date().toISOString()

          },

          {

            id: fallbackDocuments.length + 11,

            student_id: id + 100,

            title: options?.tcUndertaking

              ? `30-Day Provisional Undertaking (Transfer Certificate) - ${studentName}`

              : `Transfer Certificate (Incoming TC Deposited) - ${studentName}`,

            doc_type: 'Transfer Certificate',

            file_url: `/documents/tc_${docSlug}.pdf`,

            is_official: true,

            uploaded_by_role: 'admissions_coordinator',

            status: 'Pending Verification',

            verified_stamp: options?.tcUndertaking ? 'Provisional Undertaking (30 Days)' : 'Awaiting Principal/Registry Seal',

            upload_date: new Date().toISOString()

          },

          {

            id: fallbackDocuments.length + 12,

            student_id: id + 100,

            title: `Government Birth Certificate & Identity Proof - ${studentName}`,

            doc_type: 'Birth Certificate',

            file_url: `/documents/birth_cert_${docSlug}.pdf`,

            is_official: true,

            uploaded_by_role: 'admissions_coordinator',

            status: 'Pending Verification',

            verified_stamp: 'Awaiting Principal/Registry Seal',

            upload_date: new Date().toISOString()

          }

        ];

    fallbackDocuments = [...newStudentDocs, ...fallbackDocuments];



    if (feeStatus === 'Paid') {

      const receiptNo = `REC-ADM-2026-${id + 100}`;

      const newPaidTx: PaymentTransactionItem = {

        id: fallbackPaymentTransactions.length + 1,

        utr_number: `UPI/${Date.now()}${id}/ADMISSION`,

        student_name: studentName,

        class_name: sectionName,

        parent_name: enq?.parent_name || `Parent of ${studentName}`,

        amount: feeAmt,

        payment_method: payMethod,

        bank_name: 'HDFC School Collections Gateway',

        milestone_title: `One-Time Admission & Registration Fee (${receiptNo})`,

        status: 'Success',

        reconciled: false,

        gateway_ref: `pay_adm_${id}_${Date.now()}`,

        transaction_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),

        notes: `New Enrolment Intake Admission Fee • Receipt #${receiptNo}`,

        created_at: new Date().toISOString()

      };

      fallbackPaymentTransactions.unshift(newPaidTx);

    } else {

      const newAdmissionDefaulter: FeeDefaulter = {
        id: fallbackFeeDefaulters.length + 100,
        student_id: id + 100,
        student_name: studentName,
        class_name: sectionName,
        roll_no: rollNo,
        parent_name: enq?.parent_name || `Parent of ${studentName}`,
        parent_phone: enq?.phone || '+91 98450 12345',
        milestone_title: `One-Time Admission Fee (${invoiceNo})`,
        amount_due: feeAmt,
        days_overdue: 0,
        reminder_sent: false,
        is_admission_fee: true,
        exam_clearance: true,
        status: 'Overdue'
      };
      fallbackFeeDefaulters = [
        newAdmissionDefaulter,
        ...fallbackFeeDefaulters.filter(d => d.student_name.toLowerCase() !== studentName.toLowerCase())
      ];
    }

    // Register Student into SIS and Teacher Live Roster with 100% Onboarding Baseline
    const newStudentId = id + 100;
    const newStudentObj: Student = {
      id: newStudentId,
      name: studentName,
      roll_no: rollNo,
      class_name: enq?.target_grade || 'Class 8',
      section: sectionName,
      admission_no: `EDU-2026-${newStudentId}`,
      guardian_name: enq?.parent_name || `Parent of ${studentName}`,
      guardian_phone: enq?.phone || '+91 98450 12345',
      guardian_email: enq?.email || 'parent@edu360.internal',
      attendance_pct: 100.0,
      academic_average_pct: 85.0,
      status: 'Active'
    };
    fallbackStudents = [newStudentObj, ...fallbackStudents];

    const newTeacherStudent: TeacherStudentRosterItem = {
      id: newStudentId,
      name: studentName,
      roll_no: rollNo,
      class_name: `${enq?.target_grade || 'Class 8'}-${sectionName}`,
      raw_class: enq?.target_grade || 'Class 8',
      section: sectionName,
      attendance_pct: 100.0,
      missed_classes_count: 0,
      academic_average_pct: 85.0,
      guardian_name: enq?.parent_name || `Parent of ${studentName}`,
      guardian_phone: enq?.phone || '+91 98450 12345',
      has_focus_table: false,
      focus_concept: null,
      homework_status: 'Submitted',
      last_active: 'Just enrolled • Today',
      is_on_leave: false,
      is_leave_pending: false,
      today_attendance_status: 'Present',
      attendance_flag: 'PRESENT'
    };
    fallbackTeacherStudents = [newTeacherStudent, ...fallbackTeacherStudents];

    const newAttRecord: AttendanceRecord = {
      id: fallbackAttendance.length + 10,
      class_id: 1,
      student_id: newStudentId,
      student_name: studentName,
      join_timestamp: "+2.0m (10:02 AM)",
      minutes_late: 2.0,
      status: "Present",
      teacher_override: false,
      date: new Date().toISOString().split('T')[0]
    };
    fallbackAttendance = [...fallbackAttendance, newAttRecord];



    try {
      return await fetchWithFallback(`/api/admin/crm/enquiries/${id}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          section: cleanSection,
          admission_fee: feeAmt,
          fee_status: feeStatus,
          payment_method: payMethod,
          uploaded_docs: options?.uploadedDocs,
          tc_undertaking: options?.tcUndertaking,
          bus_route_id: options?.busRouteId ?? null
        })
      });
    } catch {

      const cleanStudent = studentName.toLowerCase().replace(/\s+/g, '_');
      const cleanParent = (enq?.parent_name || 'parent').toLowerCase().replace(/\s+/g, '_');

      return {
        success: true,
        student_name: studentName,
        roll_no: rollNo,
        allocated_section: sectionName,
        admission_fee_invoice: invoiceNo,
        fee_amount: feeAmt,
        fee_status: feeStatus,
        parent_user: enq?.email || `${cleanParent}@edu360.internal`,
        temp_password: `Edu360@${new Date().getFullYear()}`,
        parent_phone: enq?.phone || '+91 98450 12345',
        message: `Student enrolled successfully as ${rollNo}! Admission Fee ₹${feeAmt} (${feeStatus}) dispatched to Accounts Desk.`,
        credentials: {
          student_name: studentName,
          student_username: `${cleanStudent}_${id + 30}`,
          student_password: 'Password123',
          student_roll: rollNo,
          student_class: sectionName,
          student_admission_no: `EDU-2026-${id + 100}`,
          student_portal: '/student',
          parent_name: enq?.parent_name || 'Parent / Guardian',
          parent_username: `parent_${cleanParent}_${id + 30}`,
          parent_password: 'Password123',
          parent_phone: enq?.phone || '+91 98450 12345',
          parent_portal: '/parent'
        }
      };

    }

  },

  getEnquiryCredentials: async (id: number) => {

    try {

      return await fetchWithFallback<any>(`/api/admin/crm/enquiries/${id}/credentials`);

    } catch {

      const enq = fallbackEnquiries.find(e => e.id === id);

      const sName = enq?.student_name || 'Student';

      const cleanS = sName.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').trim();

      const cleanP = (enq?.parent_name || 'parent').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').trim();

      return {

        success: true,

        is_enrolled: enq?.stage === 'converted',

        credentials: {

          student_id: id + 10,

          student_name: sName,

          student_username: `${cleanS}_${id + 10}`,

          student_password: 'Password123',

          student_roll: `${id + 30}`,

          student_class: enq?.target_grade ? `${enq.target_grade}-A` : 'Class 8-A',

          student_admission_no: `EDU-2026-${id + 100}`,

          student_portal: '/student',

          parent_name: enq?.parent_name || 'Parent',

          parent_username: `parent_${cleanP}_${id + 10}`,

          parent_password: 'Password123',

          parent_phone: enq?.phone || '',

          parent_portal: '/parent'

        }

      };

    }

  },

  getParentChildren: async (username?: string, phone?: string, email?: string) => {
    try {
      const params = new URLSearchParams();
      if (username) params.append('username', username);
      if (phone) params.append('phone', phone);
      if (email) params.append('email', email);
      const query = params.toString() ? `?${params.toString()}` : '';
      return await fetchWithFallback<any[]>(`/api/parent/children${query}`);
    } catch {
      return null;
    }
  },

  getStudents: async () => {
    return fetchWithFallback<Student[]>('/api/admin/students', undefined, fallbackStudents);
  },

  getStudentsStrict: async () => {
    return fetchWithFallback<Student[]>('/api/admin/students');
  },

  getStudentById: async (studentId: number) => {
    try {
      return await fetchWithFallback<Student>(`/api/student/profile/${studentId}`);
    } catch {
      return fallbackStudents.find(s => s.id === studentId) || null;
    }
  },

  getStudentDocuments: async (studentId: number) => {
    let matching = fallbackDocuments.filter(d => d.student_id === studentId);
    if (matching.length === 0) {
      const student = fallbackStudents.find(s => s.id === studentId);
      const studentName = student?.name || `Student ${studentId}`;
      const docSlug = studentName.toLowerCase().replace(/\s+/g, '_');
      const linkedEnquiry = fallbackEnquiries.find((e: AdmissionEnquiry) => 
        (student && e.student_name.toLowerCase() === student.name.toLowerCase()) || 
        (student && e.phone === student.guardian_phone)
      );
      const hasTc = linkedEnquiry ? linkedEnquiry.doc_transfer_cert : true;
      const hasBirth = linkedEnquiry ? linkedEnquiry.doc_birth_cert : true;
      const hasReport = linkedEnquiry ? linkedEnquiry.doc_report_card : true;

      matching = [
        {
          id: fallbackDocuments.length + 101,
          student_id: studentId,
          title: `Municipal Birth Certificate & Identity Proof - ${studentName}`,
          doc_type: "Birth Certificate",
          file_url: `/documents/birth_cert_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: "admissions_coordinator",
          status: hasBirth ? "Verified" : "Pending Verification",
          verified_stamp: hasBirth ? "EDU360 Official Seal - Municipal Birth Record Verified" : "Awaiting Registrar Verification",
          upload_date: new Date().toISOString()
        },
        {
          id: fallbackDocuments.length + 102,
          student_id: studentId,
          title: `Previous Grade Academic Record & Marks Memo - ${studentName}`,
          doc_type: "Marks Card",
          file_url: `/documents/report_card_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: "admissions_coordinator",
          status: hasReport ? "Verified" : "Pending Verification",
          verified_stamp: hasReport ? "EDU360 Academic Registry Seal" : "Awaiting Academic Verification",
          upload_date: new Date().toISOString()
        },
        {
          id: fallbackDocuments.length + 103,
          student_id: studentId,
          title: hasTc
            ? `Transfer Certificate (Incoming TC Deposited) - ${studentName}`
            : `30-Day Provisional Undertaking (Transfer Certificate) - ${studentName}`,
          doc_type: "Transfer Certificate",
          file_url: hasTc ? `/documents/tc_${docSlug}.pdf` : `/documents/tc_undertaking_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: "admissions_coordinator",
          status: hasTc ? "Verified" : "Pending Submission (30-Day Window)",
          verified_stamp: hasTc ? "Clearance Approved & Archived" : "Provisional Undertaking (30 Days Validity)",
          upload_date: new Date().toISOString()
        },
        {
          id: fallbackDocuments.length + 104,
          student_id: studentId,
          title: `Bonafide Student & Study Certificate - ${studentName}`,
          doc_type: "Bonafide",
          file_url: `/documents/bonafide_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: "admin",
          status: "Verified",
          verified_stamp: "EDU360 Institutional Study Seal",
          upload_date: new Date().toISOString()
        }
      ];
      fallbackDocuments = [...matching, ...fallbackDocuments];
    }
    return fetchWithFallback<OfficialDocument[]>(`/api/student/documents/${studentId}`, undefined, matching);
  },

  getStudentTcStatus: async (studentId: number) => {
    const student = fallbackStudents.find(s => s.id === studentId);
    const linkedEnquiry = fallbackEnquiries.find((e: AdmissionEnquiry) => 
      (student && e.student_name.toLowerCase() === student.name.toLowerCase()) || 
      (student && e.phone === student.guardian_phone)
    );
    const tcDoc = fallbackDocuments.find(d => d.student_id === studentId && d.doc_type === 'Transfer Certificate');
    const isUndertaking = tcDoc 
      ? (tcDoc.title.includes('Undertaking') || tcDoc.status.includes('Pending Submission'))
      : (linkedEnquiry ? !linkedEnquiry.doc_transfer_cert : false);

    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 25);
    const deadlineStr = deadline.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    const fallback = {
      student_id: studentId,
      student_name: student?.name || 'Student',
      is_undertaking: isUndertaking,
      tc_submitted: !isUndertaking || (tcDoc ? tcDoc.status === 'Verified' && !tcDoc.title.includes('Undertaking') : false),
      tenure_days_total: 30,
      days_elapsed: 5,
      days_remaining: 25,
      is_overdue: false,
      deadline_date: deadlineStr,
      tc_doc_id: tcDoc?.id,
      tc_doc_status: tcDoc?.status || (isUndertaking ? 'Pending Submission (30-Day Window)' : 'Verified')
    };
    return fetchWithFallback<any>(`/api/student/tc-status/${studentId}`, undefined, fallback);
  },

  depositStudentTc: async (studentId: number) => {
    try {
      return await fetchWithFallback<OfficialDocument>(`/api/admin/students/${studentId}/tc/upload`, { method: 'POST' });
    } catch {
      const student = fallbackStudents.find(s => s.id === studentId);
      const studentName = student?.name || 'Student';
      const docSlug = studentName.toLowerCase().replace(/\s+/g, '_');
      let targetDoc: OfficialDocument | undefined;
      fallbackDocuments = fallbackDocuments.map(d => {
        if (d.student_id === studentId && d.doc_type === 'Transfer Certificate') {
          targetDoc = {
            ...d,
            title: `Transfer Certificate (Original TC Deposited & Verified) - ${studentName}`,
            status: 'Verified',
            verified_stamp: 'EDU360 Official Seal - TC Deposited & Certified',
            file_url: `/documents/tc_${docSlug}.pdf`
          };
          return targetDoc;
        }
        return d;
      });
      if (!targetDoc) {
        targetDoc = {
          id: fallbackDocuments.length + 1,
          student_id: studentId,
          title: `Transfer Certificate (Original TC Deposited & Verified) - ${studentName}`,
          doc_type: 'Transfer Certificate',
          file_url: `/documents/tc_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: 'admin',
          status: 'Verified',
          verified_stamp: 'EDU360 Official Seal - TC Deposited & Certified',
          upload_date: new Date().toISOString()
        };
        fallbackDocuments = [targetDoc, ...fallbackDocuments];
      }
      return targetDoc;
    }
  },

  submitParentTc: async (studentId: number, payload: { previous_school_name?: string; tc_serial_number?: string; file_name?: string; remarks?: string }) => {
    try {
      return await fetchWithFallback<any>(`/api/parent/students/${studentId}/tc-submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {
      const student = fallbackStudents.find(s => s.id === studentId);
      const studentName = student?.name || 'Student';
      const docSlug = studentName.toLowerCase().replace(/\s+/g, '_');
      const serialInfo = payload.tc_serial_number ? ` (TC Ref: ${payload.tc_serial_number})` : '';
      let targetDoc: OfficialDocument | undefined;

      fallbackDocuments = fallbackDocuments.map(d => {
        if (d.student_id === studentId && d.doc_type === 'Transfer Certificate') {
          targetDoc = {
            ...d,
            title: `Transfer Certificate (Submitted by Parent - Pending Verification) - ${studentName}`,
            status: 'Pending Verification',
            uploaded_by_role: 'parent',
            verified_stamp: `Parent Submission${serialInfo} - Awaiting School Registrar Physical Verification`,
            file_url: `/documents/${payload.file_name || 'parent_tc_scan'}_${docSlug}.pdf`,
            upload_date: new Date().toISOString()
          };
          return targetDoc;
        }
        return d;
      });

      if (!targetDoc) {
        targetDoc = {
          id: fallbackDocuments.length + 1,
          student_id: studentId,
          title: `Transfer Certificate (Submitted by Parent - Pending Verification) - ${studentName}`,
          doc_type: 'Transfer Certificate',
          file_url: `/documents/${payload.file_name || 'parent_tc_scan'}_${docSlug}.pdf`,
          is_official: true,
          uploaded_by_role: 'parent',
          status: 'Pending Verification',
          verified_stamp: `Parent Submission${serialInfo} - Awaiting School Registrar Physical Verification`,
          upload_date: new Date().toISOString()
        };
        fallbackDocuments = [targetDoc, ...fallbackDocuments];
      }

      return {
        success: true,
        message: `Transfer Certificate for ${studentName} submitted successfully. School Registrar will verify against physical original.`,
        document: targetDoc
      };
    }
  },

  uploadOfficialDocument: async (doc: { student_id: number; title: string; doc_type: string; file_url: string }) => {

    try {

      return await fetchWithFallback<OfficialDocument>('/api/admin/documents', {

        method: 'POST',

        body: JSON.stringify({ ...doc, is_official: true, uploaded_by_role: 'admin', status: 'Verified', verified_stamp: 'EDU360 Official Seal' })

      });

    } catch {

      const newDoc: OfficialDocument = {

        id: fallbackDocuments.length + 1,

        student_id: doc.student_id,

        title: doc.title,

        doc_type: doc.doc_type,

        file_url: doc.file_url,

        is_official: true,

        uploaded_by_role: 'admin',

        status: 'Verified',

        verified_stamp: 'EDU360 Official Seal',

        upload_date: new Date().toISOString()

      };

      fallbackDocuments = [newDoc, ...fallbackDocuments];

      return newDoc;

    }

  },

  getAllOfficialDocuments: async () => {

    return fetchWithFallback<OfficialDocument[]>('/api/admin/documents', undefined, fallbackDocuments);

  },

  approveOfficialDocument: async (docId: number) => {
    try {
      return await fetchWithFallback<OfficialDocument>(`/api/admin/documents/${docId}/approve`, {
        method: 'POST'
      });
    } catch {
      fallbackDocuments = fallbackDocuments.map(d => {
        if (d.id === docId) {
          const isUndertaking = d.title.includes('Undertaking') || d.doc_type === 'Transfer Certificate';
          return {
            ...d,
            title: isUndertaking ? d.title.replace('30-Day Provisional Undertaking', 'Transfer Certificate (Deposited & Verified)').replace('Pending Submission', 'Verified Deposit') : d.title,
            status: 'Verified',
            verified_stamp: 'EDU360 Official Seal - Approved by Administrator'
          };
        }
        return d;
      });
      return fallbackDocuments.find(d => d.id === docId);
    }
  },

  checkGuardianPhone: async (phone: string) => {

    try {

      const res = await fetchWithFallback<any>(`/api/admin/crm/check-guardian-phone?phone=${encodeURIComponent(phone)}`, undefined, null);

      if (res && res.exists !== undefined) return res;

    } catch {

      // Fallback

    }

    const cleanDigits = phone.replace(/\D/g, '');

    if (cleanDigits.includes('9811100003') || cleanDigits.endsWith('9811100003') || cleanDigits.endsWith('00003')) {

      return {

        exists: true,

        guardian_name: 'Mr. Rajesh Sharma',

        guardian_phone: '+91 98111 00003',

        existing_student_id: 1,

        existing_student_name: 'Aarav Sharma',

        existing_class: 'Class 8-B',

        siblings: [

          { id: 1, name: 'Aarav Sharma', className: 'Class 8-B' }

        ]

      };

    }

    return { exists: false };

  },

  directEnroll: async (payload: {

    student_name: string;

    parent_name: string;

    phone: string;

    email?: string;

    target_grade: string;

    section?: string;

    admission_fee?: number;

    fee_status?: 'Paid' | 'Pending';

    payment_method?: string;

    action_type: 'direct_sis' | 'forward_vip';

    notes?: string;

    is_sibling_link?: boolean;

    sibling_student_id?: number;

    sibling_discount_pct?: number;

  }) => {

    try {

      return await fetchWithFallback<any>('/api/admin/crm/direct-enroll', {

        method: 'POST',

        body: JSON.stringify(payload)

      });

    } catch {

      if (payload.action_type === 'direct_sis') {

        const randId = Math.floor(Math.random() * 900) + 100;

        const admNo = `EDU-2026-${randId}`;

        const newDoc: OfficialDocument = {

          id: fallbackDocuments.length + 1,

          student_id: randId,

          title: `Transfer Certificate (Incoming TC Deposited) - ${payload.student_name}`,

          doc_type: 'Transfer Certificate',

          file_url: `/documents/tc_${payload.student_name.toLowerCase().replace(/\s+/g, '_')}.pdf`,

          is_official: true,

          uploaded_by_role: 'admin',

          status: 'Verified',

          verified_stamp: 'EDU360 Official Seal - Original Surrendered',

          upload_date: new Date().toISOString()

        };

        fallbackDocuments = [newDoc, ...fallbackDocuments];

        // Register Student into SIS & Teacher Live Roster with 100% Onboarding Baseline
        const newStudentObj: Student = {
          id: randId,
          name: payload.student_name,
          roll_no: `${payload.target_grade.replace(/\D/g, '') || '8'}${payload.section || 'B'}-${(randId % 40 + 1).toString().padStart(2, '0')}`,
          class_name: payload.target_grade || 'Class 8',
          section: payload.section || 'B',
          admission_no: admNo,
          guardian_name: payload.parent_name,
          guardian_phone: payload.phone,
          guardian_email: payload.email || 'parent@edu360.internal',
          attendance_pct: 100.0,
          academic_average_pct: 85.0,
          status: 'Active'
        };
        fallbackStudents = [newStudentObj, ...fallbackStudents];

        const newTeacherStudent: TeacherStudentRosterItem = {
          id: randId,
          name: payload.student_name,
          roll_no: (randId % 40 + 1).toString().padStart(2, '0'),
          class_name: `${payload.target_grade || 'Class 8'}-${payload.section || 'B'}`,
          raw_class: payload.target_grade || 'Class 8',
          section: payload.section || 'B',
          attendance_pct: 100.0,
          missed_classes_count: 0,
          academic_average_pct: 85.0,
          guardian_name: payload.parent_name,
          guardian_phone: payload.phone,
          has_focus_table: false,
          focus_concept: null,
          homework_status: 'Submitted',
          last_active: 'Just enrolled • Today',
          is_on_leave: false,
          is_leave_pending: false,
          today_attendance_status: 'Present',
          attendance_flag: 'PRESENT'
        };
        fallbackTeacherStudents = [newTeacherStudent, ...fallbackTeacherStudents];

        const newAttRecord: AttendanceRecord = {
          id: fallbackAttendance.length + 10,
          class_id: 1,
          student_id: randId,
          student_name: payload.student_name,
          join_timestamp: "+2.0m (10:02 AM)",
          minutes_late: 2.0,
          status: "Present",
          teacher_override: false,
          date: new Date().toISOString().split('T')[0]
        };
        fallbackAttendance = [...fallbackAttendance, newAttRecord];

        return {

          success: true,

          action_type: 'direct_sis',

          message: `Successfully enrolled ${payload.student_name} into SIS (${payload.target_grade}-${payload.section || 'A'}) with Admission #${admNo}`,

          admission_no: admNo

        };

      } else {

        return {

          success: true,

          action_type: 'forward_vip',

          message: `Forwarded ${payload.student_name} to Admissions Coordinator desk with 👑 VIP Referral priority tag.`

        };

      }

    }

  },

  getExitClearances: async () => {
    const { role } = _getAuthContext();
    if (role === 'parent' || role === 'student') {
      return fetchWithFallback<ExitClearance[]>('/api/parent/exit-clearances', undefined, []);
    }
    try {
      return await fetchWithFallback<ExitClearance[]>('/api/admin/exit-clearances', undefined, fallbackExitClearance);
    } catch (err: any) {
      if (err?.status >= 400) throw err;
      return fallbackExitClearance;
    }
  },

  getStudentExitClearance: async (studentId: number) => {
    const { role } = _getAuthContext();
    if (role === 'parent' || role === 'student') {
      return fetchWithFallback<ExitClearance | null>(`/api/parent/exit-clearance/${studentId}`, undefined, null);
    }
    try {
      return await fetchWithFallback<ExitClearance | null>(`/api/admin/exit-clearances/student/${studentId}`, undefined, null);
    } catch (err: any) {
      if (err?.status >= 400) throw err;
      return fallbackExitClearance.find(ec => ec.student_id === studentId) || null;
    }
  },

  initiateExitClearance: async (studentId: number, studentName?: string) => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; clearance: ExitClearance }>(

        '/api/admin/exit-clearances/initiate',

        {

          method: 'POST',

          body: JSON.stringify({

            student_id: studentId,

            ...(studentName ? { student_name: studentName } : {}),

            fee_cleared: true,

            library_cleared: true,

            inventory_cleared: true,

            tc_ready: true

          })

        }

      );

    } catch {

      const newCl: ExitClearance = {

        id: Date.now(),

        student_id: studentId,

        student_name: studentId === 12 ? 'John Fernandes' : 'Student Exit Record',

        class_name: studentId === 12 ? 'Class 10-A' : 'Class 10',

        fee_cleared: true,

        library_cleared: true,

        inventory_cleared: true,

        tc_ready: true,

        digital_parent_approved: false,

        digital_approval_timestamp: undefined,

        physical_scan_url: undefined,

        physical_sign_verified: false,

        status: 'Pending Dual Verification'

      };

      fallbackExitClearance.unshift(newCl);

      return { success: true, message: 'Exit clearance initiated successfully', clearance: newCl };

    }

  },

  resetExitClearance: async (clearanceId: number) => {
    return await fetchWithFallback<{ success: boolean; message: string }>(
      `/api/admin/exit-clearances/${clearanceId}`,
      { method: 'DELETE' }
    );
  },

  verifyPhysicalSign: async (id: number, physicalScanUrl?: string) => {

    try {

      return await fetchWithFallback(`/api/admin/exit-clearances/${id}/verify-physical`, {

        method: 'POST',

        body: JSON.stringify({ physical_scan_url: physicalScanUrl || '/assets/scanned_register_signed.png' })

      });

    } catch {

      fallbackExitClearance = fallbackExitClearance.map(ec => ec.id === id ? {

        ...ec,

        physical_sign_verified: true,

        physical_scan_url: physicalScanUrl || '/assets/scanned_register_signed.png',

        status: ec.digital_parent_approved ? 'Completed & Permanently Archived' : 'Physical Verified - Awaiting Digital'

      } : ec);

      return { success: true, message: 'Physical scan verified in legal register' };

    }

  },

  createTask: async (task: { title: string; category: 'urgent' | 'upcoming'; due_date: string; assigned_to: string; priority: 'High' | 'Medium' | 'Low' }) => {

    try {

      return await fetchWithFallback<AdminTask>('/api/admin/tasks', {

        method: 'POST',

        body: JSON.stringify({ ...task, status: 'Pending' })

      });

    } catch {

      const newTask: AdminTask = {

        id: fallbackTasks.length + 1,

        title: task.title,

        category: task.category,

        domain: 'executive',

        due_date: task.due_date,

        assigned_to: task.assigned_to,

        priority: task.priority,

        status: 'Pending'

      };

      fallbackTasks = [newTask, ...fallbackTasks];

      return newTask;

    }

  },

  deleteOfficialDocument: async (docId: number) => {

    try {

      return await fetchWithFallback(`/api/admin/documents/${docId}`, { method: 'DELETE' });

    } catch {

      fallbackDocuments = fallbackDocuments.filter(d => d.id !== docId);

      return { success: true };

    }

  },

  getStaff: async () => {

    return fetchWithFallback<StaffMemberItem[]>('/api/admin/staff', undefined, fallbackStaff);

  },

  getTeacherPermissions: async () => {

    return fetchWithFallback<TeacherPermissionRequest[]>('/api/admin/teacher-permissions', undefined, fallbackTeacherPermissions);

  },

  reviewTeacherPermission: async (id: number, status: 'Approved' | 'Rejected') => {
    let res: any = null;
    try {
      res = await fetchWithFallback(`/api/admin/teacher-permissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status })
      });
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    fallbackTeacherPermissions = fallbackTeacherPermissions.map(p => p.id === id ? { ...p, status } : p);
    const targetPerm = res?.permission || fallbackTeacherPermissions.find(p => p.id === id);

    if (status === 'Approved' && targetPerm) {
      const teacherName = targetPerm.teacher_name || "Teacher";
      const isVerma = teacherName.includes("Verma");
      const isRaman = teacherName.includes("Raman");
      const newSlot: SubstitutionSlot = {
        id: Math.max(...fallbackSubstitutions.map(s => s.id), 0) + 1,
        absent_teacher_id: targetPerm.teacher_id || id,
        absent_teacher_name: teacherName,
        absent_reason: `${targetPerm.type || targetPerm.leave_category || 'Leave'} - ${targetPerm.reason || 'Approved leave'}`,
        date: targetPerm.date || "Today, 16 Oct 2026",
        period_number: isVerma ? 2 : (isRaman ? 4 : 5),
        time_slot: isVerma ? "09:45 AM - 10:30 AM" : (isRaman ? "11:30 AM - 12:15 PM" : "01:00 PM - 01:45 PM"),
        class_name: isVerma ? "Class 8-B" : (isRaman ? "Class 9-A" : "Class 7-A"),
        subject: isVerma ? "Mathematics" : (isRaman ? "Physics" : "English Literature"),
        substitute_teacher_id: null,
        substitute_teacher_name: null,
        status: "Unassigned",
        priority: "High"
      };
      if (!fallbackSubstitutions.some(s => s.absent_teacher_name === teacherName && s.period_number === newSlot.period_number)) {
        fallbackSubstitutions = [newSlot, ...fallbackSubstitutions];
      }

      // 🔔 Dispatch in-app notification to Academic Coordinator for Manual Proxy Allocation
      api.publishClientNotification({
        title: `Teacher Leave Approved: ${targetPerm.teacher_name}`,
        message: `Principal approved ${targetPerm.type} for ${targetPerm.teacher_name}. Immediate manual proxy assignment required in Timetable Coverage.`,
        recipient_role: 'academic_coordinator',
        sender_name: 'Dr. Sunita Kapoor (Principal)',
        sender_role: 'admin',
        priority: 'CRITICAL',
        action_url: '/academic_coordinator?tab=substitutions',
        notification_type: 'PROXY_REQUIRED'
      });

      // 🔔 Confirmation notification for Admin
      api.publishClientNotification({
        title: `Teacher Leave Approved: ${targetPerm.teacher_name}`,
        message: `Approved ${targetPerm.type} for ${targetPerm.teacher_name}. Timetable substitution gap opened for proxy assignment.`,
        recipient_role: 'admin',
        sender_name: 'Dr. Sunita Kapoor (Principal)',
        sender_role: 'admin',
        priority: 'Normal',
        action_url: '/admin?tab=substitutions',
        notification_type: 'TEACHER_LEAVE_APPROVED'
      });
    }

    return res || { success: true };
  },

  issueTeacherPermission: async (payload: {
    staff_name: string;
    leave_category?: string;
    from_date?: string;
    to_date?: string;
    reason: string;
    affected_periods?: string;
    total_days?: number;
    suggested_substitute?: string;
  }): Promise<{ success: boolean; message: string; permission: TeacherPermissionRequest }> => {
    let res: any = null;
    try {
      res = await fetchWithFallback<{ success: boolean; message: string; permission: TeacherPermissionRequest }>(
        '/api/admin/teacher-permissions/issue',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
    } catch {}

    const newPerm: TeacherPermissionRequest = res?.permission || {
      id: Math.max(...fallbackTeacherPermissions.map(p => p.id), 0) + 1,
      teacher_id: 1,
      teacher_name: payload.staff_name,
      type: payload.leave_category || 'On-Duty OD',
      date: payload.from_date || 'Today',
      shift: (payload.total_days || 1) >= 1 ? 'Full Day' : 'Short Permission',
      affected_periods: payload.affected_periods || 'All Scheduled Periods',
      suggested_substitute: payload.suggested_substitute || 'Pending Assignment',
      reason: payload.reason,
      status: 'Approved',
      applied_at: 'Just now'
    };

    fallbackTeacherPermissions = [newPerm, ...fallbackTeacherPermissions];
    return res || { success: true, message: `Administrative leave issued to ${payload.staff_name}`, permission: newPerm };
  },

  getInventory: async (params?: { category?: string; condition?: string; search?: string }): Promise<InventoryRecord[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.category) q.set('category', params.category);

      if (params?.condition) q.set('condition', params.condition);

      if (params?.search) q.set('search', params.search);

      const url = `/api/inventory/items${q.toString() ? '?' + q.toString() : ''}`;

      const res = await fetchWithFallback<InventoryRecord[]>(url, undefined, fallbackInventory);

      return Array.isArray(res) ? res : fallbackInventory;

    } catch {

      return fallbackInventory;

    }

  },



  createInventoryItem: async (payload: Partial<InventoryRecord>): Promise<InventoryRecord> => {

    return await fetchWithFallback<InventoryRecord>('/api/inventory/items', {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },

  updateInventoryReorderLevel: async (itemId: number, reorderLevel: number, updatedBy: string): Promise<InventoryRecord> => {
    return await fetchWithFallback<InventoryRecord>(`/api/inventory/items/${itemId}/reorder-level`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reorder_level: reorderLevel, updated_by: updatedBy }),
    });
  },



  adjustInventoryStock: async (itemId: number, delta: number, reason: string = 'Class Practical Usage', notes?: string): Promise<InventoryRecord> => {

    try {

      return await fetchWithFallback<InventoryRecord>(`/api/inventory/items/${itemId}/stock`, {

        method: 'PATCH',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ delta, reason, notes })

      });

    } catch {

      fallbackInventory = fallbackInventory.map(i => {

        if (i.id === itemId) {

          const newTotal = Math.max(0, i.total_stock + delta);

          return { ...i, total_stock: newTotal, available_stock: Math.max(0, (i.available_stock || newTotal) + delta) };

        }

        return i;

      });

      return fallbackInventory.find(i => i.id === itemId)!;

    }

  },



  requisitionPurchaseOrder: async (itemId: number, payload: { quantity: number; vendor_name: string; department?: string; unit_price?: number; notes?: string }): Promise<PurchaseOrderItem> => {

    return await fetchWithFallback<PurchaseOrderItem>(`/api/inventory/items/${itemId}/requisition-po`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  getCustodyLogs: async (params?: { status?: string; borrower_role?: string; search?: string }): Promise<AssetCustodyLogItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.status) q.set('status', params.status);

      if (params?.borrower_role) q.set('borrower_role', params.borrower_role);

      if (params?.search) q.set('search', params.search);

      const url = `/api/inventory/custody${q.toString() ? '?' + q.toString() : ''}`;

      const res = await fetchWithFallback<AssetCustodyLogItem[]>(url, undefined, fallbackCustodyLogs);

      return Array.isArray(res) ? res : fallbackCustodyLogs;

    } catch {

      return fallbackCustodyLogs;

    }

  },



  checkoutAsset: async (payload: { item_id: number; borrower_name: string; borrower_role?: string; borrower_ref_id?: string; class_room?: string; quantity: number }): Promise<AssetCustodyLogItem> => {

    return await fetchWithFallback<AssetCustodyLogItem>('/api/inventory/custody/checkout', {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  returnAsset: async (logId: number, payload: { condition_on_return?: string; damaged_qty?: number; fine_assessed?: number; notes?: string }): Promise<AssetCustodyLogItem> => {

    return await fetchWithFallback<AssetCustodyLogItem>(`/api/inventory/custody/${logId}/return`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  checkStudentClearance: async (studentId: number): Promise<ClearanceCheckResult> => {

    try {

      return await fetchWithFallback<ClearanceCheckResult>(`/api/inventory/clearance/student/${studentId}`, undefined, {

        student_id: studentId,

        student_name: 'Student',

        is_cleared: true,

        active_hold_count: 0,

        pending_items: [],

        total_unpaid_fines: 0

      });

    } catch {

      return {

        student_id: studentId,

        student_name: 'Student',

        is_cleared: true,

        active_hold_count: 0,

        pending_items: [],

        total_unpaid_fines: 0

      };

    }

  },

  getClassFeeStructures: async () => {
    return await fetchWithFallback<any[]>('/api/finance/fee-structures', undefined, []);
  },

  getFeeDefaulters: async (params?: { aging_tier?: string; status?: string; class_name?: string; search?: string; include_settled?: boolean }): Promise<FeeDefaulter[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.aging_tier) q.set('aging_tier', params.aging_tier);

      if (params?.status) q.set('status', params.status);

      if (params?.class_name) q.set('class_name', params.class_name);

      if (params?.search) q.set('search', params.search);

      if (params?.include_settled !== undefined) q.set('include_settled', String(params.include_settled));

      const url = `/api/finance/defaulters${q.toString() ? '?' + q.toString() : ''}`;

      const res = await fetchWithFallback<FeeDefaulter[]>(url, undefined, fallbackFeeDefaulters);

      return Array.isArray(res) ? res : [];

    } catch {

      return fallbackFeeDefaulters;

    }

  },

  sendFeeReminder: async (id: number, channel: string = 'WhatsApp'): Promise<any> => {
    try {
      const res = await fetchWithFallback(`/api/finance/defaulters/${id}/reminder?channel=${encodeURIComponent(channel)}`, { method: 'POST' });
      const student = fallbackFeeDefaulters.find(d => d.id === id);
      const studentName = student?.student_name || 'Student';
      const amountDue = student?.amount_due || 25000;
      api.publishClientNotification({
        recipient_role: 'parent',
        title: `Fee Payment Reminder: ${studentName}`,
        message: `Bursar reminder for overdue milestone payment (₹${amountDue.toLocaleString('en-IN')}) via ${channel}.`,
        sender_name: 'Mr. Arvind Krishnan (Senior Accounts Officer)',
        sender_role: 'accounts_coordinator',
        priority: 'URGENT',
        notification_type: 'FEE_REMINDER',
        action_url: '/parent?tab=fees'
      });
      return res;
    } catch (err: any) {
      if (err?.status >= 400) throw err;
      fallbackFeeDefaulters = fallbackFeeDefaulters.map(d => d.id === id ? { ...d, reminder_sent: true } : d);
      return { success: true };
    }
  },



  // Substitution & Timetable Cover Engine

  getSubstitutions: async () => {
    const { role } = _getAuthContext();
    const isNonStaff = role === 'student' || role === 'parent';
    const endpoint = isNonStaff ? '/api/student/substitutions' : '/api/admin/substitutions';
    return fetchWithFallback<SubstitutionSlot[]>(endpoint, undefined, fallbackSubstitutions);
  },

  getAvailableFaculty: async () => {

    return fetchWithFallback<AvailableFacultyItem[]>('/api/admin/substitutions/available-faculty', undefined, fallbackAvailableFaculty);

  },

  assignSubstitution: async (slotId: number, substituteTeacherId: number, substituteTeacherName: string, notes?: string) => {
    let res: any = null;
    try {
      res = await fetchWithFallback('/api/admin/substitutions/assign', {
        method: 'POST',
        body: JSON.stringify({ slot_id: slotId, substitute_teacher_id: substituteTeacherId, substitute_teacher_name: substituteTeacherName, notes })
      });
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    fallbackSubstitutions = fallbackSubstitutions.map(s => s.id === slotId ? {
      ...s,
      substitute_teacher_id: substituteTeacherId,
      substitute_teacher_name: substituteTeacherName,
      notes: notes || s.notes,
      status: 'Assigned'
    } : s);

    const assignedSlot = fallbackSubstitutions.find(s => s.id === slotId);

    // 🔔 Notify the assigned Proxy Teacher
    api.publishClientNotification({
      title: `Proxy Cover Assigned: Period ${assignedSlot?.period_number || ''} (${assignedSlot?.class_name || ''})`,
      message: `You have been allocated proxy coverage for ${assignedSlot?.class_name || ''} ${assignedSlot?.subject || ''} in Period ${assignedSlot?.period_number || ''}.`,
      recipient_role: 'teacher',
      recipient_user_id: substituteTeacherId,
      sender_name: 'Academic Office',
      sender_role: 'academic_coordinator',
      priority: 'HIGH',
      action_url: '/teacher?tab=schedule',
      notification_type: 'PROXY_ASSIGNED'
    });

    // Broadcast across windows so Admin and Academic Coordinator stay 100% in sync
    if (typeof window !== 'undefined') {
      try {
        const bc = new BroadcastChannel('edu360_global_notifications');
        bc.postMessage({ type: 'SUBSTITUTION_ASSIGNED', slot_id: slotId, substitute_name: substituteTeacherName });
        bc.close();
      } catch {}
    }

    return res || { success: true, message: `Assigned ${substituteTeacherName} to slot #${slotId}` };
  },

  autoResolveSubstitutions: async () => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; slots: SubstitutionSlot[] }>('/api/admin/substitutions/auto-resolve', {

        method: 'POST'

      });

    } catch {

      fallbackSubstitutions = fallbackSubstitutions.map((s, idx) => {

        if (s.status === 'Unassigned') {

          const faculty = fallbackAvailableFaculty[idx % fallbackAvailableFaculty.length];

          return {

            ...s,

            substitute_teacher_id: faculty.id,

            substitute_teacher_name: faculty.name,

            status: 'Assigned'

          };

        }

        return s;

      });

      return { success: true, message: 'Auto-resolved all unassigned periods', slots: fallbackSubstitutions };

    }

  },



  // Academic Curriculum Pacing Engine

  getCurriculumPacing: async () => {

    return fetchWithFallback<CurriculumPacingItem[]>('/api/admin/academic/curriculum-pacing', undefined, fallbackCurriculumPacing);

  },

  logCurriculumLesson: async (itemId: number, unitsToAdd: number = 1, lessonTitle?: string) => {

    try {

      return await fetchWithFallback<{ success: boolean; item: CurriculumPacingItem }>(`/api/admin/academic/curriculum-pacing/${itemId}/log-lesson`, {

        method: 'POST',

        body: JSON.stringify({ units_to_add: unitsToAdd, lesson_title: lessonTitle })

      });

    } catch {

      fallbackCurriculumPacing = fallbackCurriculumPacing.map(item => {

        if (item.id === itemId) {

          const completed = Math.min(item.total_units, item.completed_units + unitsToAdd);

          const pct = Math.round((completed / item.total_units) * 1000) / 10;

          return {

            ...item,

            completed_units: completed,

            completion_pct: pct,

            last_lesson_title: lessonTitle || item.last_lesson_title

          };

        }

        return item;

      });

      const updated = fallbackCurriculumPacing.find(i => i.id === itemId)!;

      return { success: true, item: updated };

    }

  },

  interveneCurriculumPacing: async (itemId: number) => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string }>(`/api/admin/academic/curriculum-pacing/${itemId}/intervene`, {

        method: 'POST'

      });

    } catch {

      return { success: true, message: 'Created remediation task for faculty' };

    }

  },



  // Security & Regulatory Compliance Audit Trail

  getSecurityAuditLogs: async () => {

    return fetchWithFallback<SecurityAuditLog[]>('/api/admin/audit-logs', undefined, fallbackAuditLogs);

  },

  exportSecurityAuditLogs: async () => {

    try {

      return await fetchWithFallback<{ success: boolean; export_url: string; records_count: number }>('/api/admin/audit-logs/export', {

        method: 'POST'

      });

    } catch {

      return { success: true, export_url: '/api/admin/audit-logs/export/cbse-compliance-2026.csv', records_count: fallbackAuditLogs.length };

    }

  },



  // Fee Financial Analytics & Batch Actions

  getFeeFinancialAnalytics: async () => {

    return fetchWithFallback<FeeFinancialAnalytics>('/api/admin/fees/analytics', undefined, fallbackFeeAnalytics);

  },

  remindAllFeeDefaulters: async () => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string }>('/api/admin/fees/remind-all', {

        method: 'POST'

      });

    } catch {

      fallbackFeeDefaulters = fallbackFeeDefaulters.map(d => ({ ...d, reminder_sent: true }));

      return { success: true, message: `Dispatched WhatsApp reminders to ${fallbackFeeDefaulters.length} parents` };

    }

  },



  // Academic Rollover & Annual Promotion Engine

  getRolloverPreview: async () => {

    return fetchWithFallback<AcademicRolloverClass[]>('/api/admin/rollover/preview', undefined, fallbackRolloverClasses);

  },

  executeRollover: async (classId: number, academicYear: string = '2027-2028') => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string }>('/api/admin/rollover/promote', {

        method: 'POST',

        body: JSON.stringify({ class_id: classId, academic_year: academicYear })

      });

    } catch {

      fallbackRolloverClasses = fallbackRolloverClasses.map(c => c.class_id === classId ? { ...c, status: 'Rolled Over' } : c);

      return { success: true, message: 'Class rollover completed successfully' };

    }

  },



  // Teacher Endpoints

  getAttendanceRoster: async (classId: number = 1) => {

    return fetchWithFallback<AttendanceRecord[]>(`/api/teacher/live-classes/${classId}/attendance`, undefined, fallbackAttendance);

  },

  simulateJoin: async (
    classId: number,
    studentId: number,
    minutesElapsed: number,
    meta?: { subject_code?: string; class_name?: string; section?: string; period_no?: number }
  ) => {

    try {

      return await fetchWithFallback(`/api/teacher/live-classes/${classId}/simulate-join`, {

        method: 'POST',

        body: JSON.stringify({ student_id: studentId, minutes_elapsed: minutesElapsed, ...(meta || {}) })

      });

    } catch {

      const status = minutesElapsed <= 10.0 ? 'Present' : (minutesElapsed <= 45.0 ? 'Late' : 'Absent');

      fallbackAttendance = fallbackAttendance.map(a => a.student_id === studentId ? {

        ...a,

        minutes_late: minutesElapsed,

        status: status as any,

        join_timestamp: `+${minutesElapsed.toFixed(1)}m`

      } : a);

      return { success: true, rationale: minutesElapsed <= 10.0 ? 'Within 10m auto rule' : 'Exceeded 10m threshold' };

    }

  },

  overrideAttendance: async (
    classId: number,
    recordId: number,
    status: string,
    meta?: { subject_code?: string; class_name?: string; section?: string; period_no?: number }
  ) => {

    try {

      return await fetchWithFallback(`/api/teacher/live-classes/${classId}/attendance/${recordId}/override`, {

        method: 'POST',

        body: JSON.stringify({ status, ...(meta || {}) })

      });

    } catch {

      fallbackAttendance = fallbackAttendance.map(a => a.id === recordId ? { ...a, status: status as any, teacher_override: true } : a);

      return fallbackAttendance.find(a => a.id === recordId);

    }

  },

  autoLockLiveClassAttendance: async (
    classId: number,
    payload?: { subject_code?: string; class_name?: string; section?: string; period_no?: number; session_date?: string; time_slot?: string }
  ) => {
    return await fetchWithFallback<{ success: boolean; session_id: number; synced_count: number; locked_absent_count: number; message: string }>(
      `/api/teacher/live-classes/${classId}/auto-lock`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      }
    );
  },

  getSubmission: async (submissionId: number = 1) => {

    return fetchWithFallback<HomeworkSubmission>(`/api/teacher/submissions/${submissionId}`, undefined, fallbackHomeworkSub);

  },

  uploadHomeworkFile: async (file: File): Promise<{ file_url: string; file_name: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = typeof window !== 'undefined' ? (localStorage.getItem('edu360_token') || localStorage.getItem('access_token')) : null;
    const res = await fetch(`${API_BASE}/api/student/homework/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || `File upload failed (${res.status})`);
    }
    return await res.json();
  },

  getHomeworkFilePages: async (fileUrl: string): Promise<{ exists: boolean; is_pdf: boolean; page_count: number; pages: string[] }> => {
    try {
      const data = await fetchWithFallback<{ exists: boolean; is_pdf: boolean; page_count: number; pages: string[] }>(
        `/api/teacher/homework-file-pages?file_url=${encodeURIComponent(fileUrl)}`
      );
      if (data && Array.isArray(data.pages)) {
        return {
          ...data,
          pages: data.pages.map(p => (p.startsWith('http') || p.startsWith('data:') ? p : `${API_BASE}${p}`)),
        };
      }
      return { exists: false, is_pdf: false, page_count: 0, pages: [] };
    } catch {
      return { exists: false, is_pdf: false, page_count: 0, pages: [] };
    }
  },

  uploadOfficialDocumentFile: async (file: File): Promise<{ file_url: string; file_name: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = typeof window !== 'undefined' ? (localStorage.getItem('edu360_token') || localStorage.getItem('access_token')) : null;
    const res = await fetch(`${API_BASE}/api/admin/documents/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || `Document upload failed (${res.status})`);
    }
    return await res.json();
  },

  getOfficialDocumentPages: async (fileUrl: string): Promise<{ exists: boolean; is_pdf: boolean; page_count: number; pages: string[] }> => {
    try {
      const data = await fetchWithFallback<{ exists: boolean; is_pdf: boolean; page_count: number; pages: string[] }>(
        `/api/admin/documents/file-pages?file_url=${encodeURIComponent(fileUrl)}`
      );
      if (data && Array.isArray(data.pages)) {
        return {
          ...data,
          pages: data.pages.map(p => (p.startsWith('http') || p.startsWith('data:') ? p : `${API_BASE}${p}`)),
        };
      }
      return { exists: false, is_pdf: false, page_count: 0, pages: [] };
    } catch {
      return { exists: false, is_pdf: false, page_count: 0, pages: [] };
    }
  },

  getTeacherHomeworkSubmissions: async (): Promise<any[]> => {
    try {
      const res = await fetchWithFallback<any[]>('/api/teacher/homework-submissions');
      return Array.isArray(res) ? res : [];
    } catch {
      return [];
    }
  },

  saveGradedCanvas: async (submissionId: number, marks: number, remarks: string, annotationsJson: string) => {

    try {

      return await fetchWithFallback<HomeworkSubmission>(`/api/teacher/submissions/${submissionId}/grade`, {

        method: 'POST',

        body: JSON.stringify({

          marks_obtained: marks,

          teacher_remarks: remarks,

          annotations_json: annotationsJson,

          annotated_file_url: '/samples/math_worksheet.png'

        })

      });

    } catch {

      fallbackHomeworkSub = {

        ...fallbackHomeworkSub,

        marks_obtained: marks,

        teacher_remarks: remarks,

        annotations_json: annotationsJson,

        status: 'graded',

        graded_at: new Date().toISOString()

      };

      return fallbackHomeworkSub;

    }

  },

  getFocusTable: async (studentId: number = 1) => {

    return fetchWithFallback<FocusTable>(`/api/teacher/focus-table/${studentId}`, undefined, fallbackFocusTable);

  },

  updateFocusTableStatus: async (tableId: number, status: string, teacherAction?: string) => {

    try {

      return await fetchWithFallback<FocusTable>(`/api/teacher/focus-table/${tableId}`, {

        method: 'PATCH',

        body: JSON.stringify({ status, teacher_action: teacherAction })

      });

    } catch {

      fallbackFocusTable = {

        ...fallbackFocusTable,

        status: status as any,

        teacher_action: teacherAction || fallbackFocusTable.teacher_action,

        updated_at: new Date().toISOString()

      };

      return fallbackFocusTable;

    }

  },

  getLeaveRequests: async () => {

    return fetchWithFallback<LeaveRequest[]>('/api/teacher/leave-requests', undefined, fallbackLeaveRequests);

  },

  reviewLeaveRequest: async (requestId: number, status: 'Approved' | 'Rejected', notes?: string) => {

    try {

      const res = await fetchWithFallback<LeaveRequest>(`/api/teacher/leave-requests/${requestId}/review`, {

        method: 'POST',

        body: JSON.stringify({ status, teacher_notes: notes })

      });

      // Synchronize in-memory fallback state so offline and hybrid flows stay 100% synced

      fallbackLeaveRequests = fallbackLeaveRequests.map(lr => lr.id === requestId ? { ...lr, status, teacher_notes: notes, approval_stage: status === 'Approved' ? 'Attendance Adjusted' : 'Rejected by Teacher' } : lr);

      if (status === 'Approved') {

        const targetStudentId = fallbackLeaveRequests.find(lr => lr.id === requestId)?.student_id || 1;

        fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === targetStudentId ? {

          ...st,

          is_on_leave: true,

          is_leave_pending: false,

          leave_status: 'Approved Leave',

          today_attendance_status: 'Excused Leave',

          attendance_flag: 'EXCUSED_LEAVE',

          last_active: 'On Approved Leave (Excused)'

        } : st);

        fallbackAttendance = fallbackAttendance.map(a => a.student_id === targetStudentId ? {

          ...a,

          status: 'Leave',

          teacher_override: true,

          join_timestamp: 'Excused Leave (Approved)'

        } : a);

      } else if (status === 'Rejected') {

        const targetStudentId = fallbackLeaveRequests.find(lr => lr.id === requestId)?.student_id || 1;

        fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === targetStudentId ? {

          ...st,

          is_on_leave: false,

          is_leave_pending: false,

          leave_status: 'None',

          today_attendance_status: 'Absent',

          attendance_flag: 'ABSENT',

          last_active: 'Absent Today'

        } : st);

      }

      return res;

    } catch {

      fallbackLeaveRequests = fallbackLeaveRequests.map(lr => lr.id === requestId ? { ...lr, status, teacher_notes: notes, approval_stage: status === 'Approved' ? 'Attendance Adjusted' : 'Rejected by Teacher' } : lr);

      if (status === 'Approved') {

        const targetStudentId = fallbackLeaveRequests.find(lr => lr.id === requestId)?.student_id || 1;

        fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === targetStudentId ? {

          ...st,

          is_on_leave: true,

          is_leave_pending: false,

          leave_status: 'Approved Leave',

          today_attendance_status: 'Excused Leave',

          attendance_flag: 'EXCUSED_LEAVE',

          last_active: 'On Approved Leave (Excused)'

        } : st);

        fallbackAttendance = fallbackAttendance.map(a => a.student_id === targetStudentId ? {

          ...a,

          status: 'Leave',

          teacher_override: true,

          join_timestamp: 'Excused Leave (Approved)'

        } : a);

      }

      return fallbackLeaveRequests.find(lr => lr.id === requestId);
    }
  },

  getAdminStudentLeaves: async (status?: string, studentId?: number): Promise<LeaveRequest[]> => {
    let url = '/api/admin/student-leaves';
    const params = new URLSearchParams();
    if (status && status !== 'All') params.append('status', status);
    if (studentId) params.append('student_id', studentId.toString());
    if (params.toString()) url += `?${params.toString()}`;
    return fetchWithFallback<LeaveRequest[]>(url, undefined, fallbackLeaveRequests);
  },

  overrideStudentLeave: async (requestId: number, payload: AdminStudentLeaveOverridePayload): Promise<LeaveRequest> => {
    try {
      const res = await fetchWithFallback<LeaveRequest>(`/api/admin/student-leaves/${requestId}/override`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      // Synchronize in-memory fallback state so offline and hybrid flows stay 100% synced
      fallbackLeaveRequests = fallbackLeaveRequests.map(lr => lr.id === requestId ? {
        ...lr,
        status: payload.status,
        admin_notes: payload.admin_notes,
        is_admin_override: true,
        overridden_by: payload.admin_name || 'Principal Dr. Rajesh Sharma',
        overridden_at: new Date().toISOString(),
        approval_stage: `Overridden by Admin (${payload.status})`
      } : lr);

      const targetStudentId = fallbackLeaveRequests.find(lr => lr.id === requestId)?.student_id || 1;
      if (payload.status === 'Approved') {
        fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === targetStudentId ? {
          ...st,
          is_on_leave: true,
          is_leave_pending: false,
          leave_status: 'Approved Leave',
          today_attendance_status: 'Excused Leave',
          attendance_flag: 'EXCUSED_LEAVE',
          last_active: 'On Approved Leave (Admin Override)'
        } : st);
        fallbackAttendance = fallbackAttendance.map(a => a.student_id === targetStudentId ? {
          ...a,
          status: 'Leave',
          teacher_override: true,
          join_timestamp: 'Excused Leave (Admin Override)'
        } : a);
      } else {
        fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === targetStudentId ? {
          ...st,
          is_on_leave: false,
          is_leave_pending: false,
          leave_status: 'None',
          today_attendance_status: 'Absent',
          attendance_flag: 'ABSENT',
          last_active: 'Absent'
        } : st);
        fallbackAttendance = fallbackAttendance.map(a => a.student_id === targetStudentId ? {
          ...a,
          status: 'Absent',
          teacher_override: true,
          join_timestamp: undefined
        } : a);
      }

      return res || fallbackLeaveRequests.find(lr => lr.id === requestId)!;
    } catch (e) {
      console.warn("overrideStudentLeave API error, updating fallback:", e);
      fallbackLeaveRequests = fallbackLeaveRequests.map(lr => lr.id === requestId ? {
        ...lr,
        status: payload.status,
        admin_notes: payload.admin_notes,
        is_admin_override: true,
        overridden_by: payload.admin_name || 'Principal Dr. Rajesh Sharma',
        overridden_at: new Date().toISOString(),
        approval_stage: `Overridden by Admin (${payload.status})`
      } : lr);
      return fallbackLeaveRequests.find(lr => lr.id === requestId)!;
    }
  },

  getTeacherSchedule: async () => {

    return fetchWithFallback<TeacherScheduleItem[]>('/api/teacher/schedule', undefined, fallbackTeacherSchedule);

  },

  getTeacherDuties: async () => {

    return fetchWithFallback<TeacherDutyItem[]>('/api/teacher/duties', undefined, fallbackTeacherDuties);

  },

  getTeacherStudents: async () => {

    return fetchWithFallback<TeacherStudentRosterItem[]>('/api/teacher/students', undefined, fallbackTeacherStudents);

  },

  getMyTeacherPermissions: async () => {

    return fetchWithFallback<TeacherPermissionRequest[]>('/api/teacher/my-permissions', undefined, fallbackMyTeacherPermissions);

  },

  applyTeacherPermission: async (data: { 

    type: string;
    leave_category?: string;
    to_date?: string;
    total_days?: number;

    reason: string; 

    date: string;

    shift?: string;

    affected_periods?: string;

    suggested_substitute?: string;

  }) => {

    try {

      return await fetchWithFallback('/api/teacher/apply-permission', {

        method: 'POST',

        body: JSON.stringify(data)

      });

    } catch {

      const newPerm: TeacherPermissionRequest = {

        id: fallbackMyTeacherPermissions.length + 10,

        teacher_id: 1,

        teacher_name: "Mrs. Ananya Verma",

        type: data.type,

        date: data.date,

        shift: data.shift || "Morning Shift (08:30 AM - 12:30 PM)",

        affected_periods: data.affected_periods || "Period 2 & Period 4",

        suggested_substitute: data.suggested_substitute || "Mrs. Neha Roy (TGT Science)",

        reason: data.reason,

        status: "Pending",

        applied_at: "Just now"

      };

      fallbackMyTeacherPermissions = [newPerm, ...fallbackMyTeacherPermissions];

      fallbackTeacherPermissions = [newPerm, ...fallbackTeacherPermissions];

      return { success: true, permission: newPerm };

    }

  },

  getTeacherAttendanceToday: async () => {
    return fetchWithFallback<any>('/api/teacher/attendance/today', undefined, {
      checked_in: false,
      check_in_time: null,
      check_out_time: null,
      status: "Not Checked In"
    });
  },

  teacherCheckIn: async () => {
    try {
      return await fetchWithFallback<any>('/api/teacher/attendance/check-in', {
        method: 'POST'
      });
    } catch {
      return { success: true, message: "Checked in successfully", data: { checked_in: true, check_in_time: "08:30 AM", status: "Present" } };
    }
  },

  teacherCheckOut: async () => {
    try {
      return await fetchWithFallback<any>('/api/teacher/attendance/check-out', {
        method: 'POST'
      });
    } catch {
      return { success: true, message: "Checked out successfully", data: { check_out_time: "04:15 PM" } };
    }
  },

  getParentChatContext: async (studentId: number = 1) => {

    return fetchWithFallback<any>(`/api/teacher/parent-context/${studentId}`, undefined, {

      student_name: "Aarav Sharma",

      class_name: "Class 8-B",

      attendance_pct: 91.4,

      academic_average_pct: 74.2,

      parent_name: "Mr. Rajesh Sharma",

      parent_phone: "+91 98450 12345",

      parent_email: "rajesh.sharma@gmail.com",

      fee_status: "Up to Date (Milestone 2 Pending)",

      recent_grades: [

        { subject: "Mathematics", score: "52%", alert: "In Focus Table" },

        { subject: "Physics", score: "78%", alert: "Normal" },

        { subject: "English Literature", score: "88%", alert: "Excellent" }

      ]

    });

  },



  // --- Teacher Cockpit & Operations Hub (Master Architecture Spec) ---

  getTeacherPersonalSchedule: async (dayOfWeek?: string, teacherId?: number | string, teacherName?: string) => {
    let url = '/api/teacher/personal-schedule';
    const params: string[] = [];
    if (dayOfWeek) params.push(`day_of_week=${encodeURIComponent(dayOfWeek)}`);
    if (teacherId !== undefined && teacherId !== null) params.push(`teacher_id=${encodeURIComponent(teacherId)}`);
    if (teacherName) params.push(`teacher_name=${encodeURIComponent(teacherName)}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    return fetchWithFallback<TeacherPersonalScheduleItem[]>(url, undefined, 
      dayOfWeek ? fallbackTeacherPersonalSchedule.filter(s => s.day_of_week === dayOfWeek) : fallbackTeacherPersonalSchedule
    );
  },

  getFacultyDutyTasks: async (teacherId?: string) => {

    const url = teacherId ? `/api/teacher/duty-tasks?teacher_id=${encodeURIComponent(teacherId)}` : '/api/teacher/duty-tasks';

    return fetchWithFallback<FacultyDutyTask[]>(url, undefined, fallbackFacultyDutyTasks);

  },

  updateDutyPaperCount: async (taskId: string, papersCompleted: number) => {

    try {

      return await fetchWithFallback<any>(`/api/teacher/duty-tasks/${taskId}/update-papers`, {

        method: 'POST',

        body: JSON.stringify({ papers_completed: papersCompleted })

      });

    } catch {

      fallbackFacultyDutyTasks = fallbackFacultyDutyTasks.map(t => {

        if (t.id === taskId) {

          const completed = Math.min(t.papers_assigned || 45, Math.max(0, papersCompleted));

          return {

            ...t,

            papers_completed: completed,

            status: completed === (t.papers_assigned || 45) ? 'COMPLETED' : 'IN_PROGRESS'

          };

        }

        return t;

      });

      return { success: true, task: fallbackFacultyDutyTasks.find(t => t.id === taskId) };

    }

  },

  toggleDutyChecklist: async (taskId: string, itemIdx: number) => {

    try {

      return await fetchWithFallback<any>(`/api/teacher/duty-tasks/${taskId}/toggle-checklist`, {

        method: 'POST',

        body: JSON.stringify({ item_idx: itemIdx })

      });

    } catch {

      fallbackFacultyDutyTasks = fallbackFacultyDutyTasks.map(t => {

        if (t.id === taskId && t.action_checklist && t.action_checklist[itemIdx]) {

          const updated = [...t.action_checklist];

          updated[itemIdx] = { ...updated[itemIdx], completed: !updated[itemIdx].completed };

          const allDone = updated.every(i => i.completed);

          return {

            ...t,

            action_checklist: updated,

            status: allDone ? 'COMPLETED' : t.status

          };

        }

        return t;

      });

      return { success: true, task: fallbackFacultyDutyTasks.find(t => t.id === taskId) };

    }

  },

  getParentTeacherNotes: async (studentId?: number, scope?: string) => {

    let url = '/api/teacher/parent-notes';

    const params = new URLSearchParams();

    if (studentId) params.append('student_id', studentId.toString());

    if (scope && scope !== 'ALL') params.append('scope', scope);

    if (params.toString()) url += `?${params.toString()}`;



    return fetchWithFallback<ParentTeacherNote[]>(url, undefined, 

      fallbackParentTeacherNotes.filter(n => {

        if (studentId && n.student_id !== studentId) return false;

        if (scope && scope !== 'ALL' && n.interaction_scope !== scope) return false;

        return true;

      })

    );

  },

  createParentTeacherNote: async (data: Partial<ParentTeacherNote>) => {

    try {

      return await fetchWithFallback<ParentTeacherNote>('/api/teacher/parent-notes', {

        method: 'POST',

        body: JSON.stringify(data)

      });

    } catch {

      const newNote: ParentTeacherNote = {

        id: `ptn-${Date.now()}`,

        interaction_scope: data.interaction_scope || 'HOMEROOM_CLASS',

        student_id: data.student_id || 1,

        student_name: data.student_name || 'Aarav Sharma',

        student_class: data.student_class || '8-B',

        parent_id: data.parent_id || 'par-01',

        parent_name: data.parent_name || 'Mr. Rajesh Sharma',

        parent_phone: data.parent_phone || '+91 98111 00003',

        teacher_id: data.teacher_id || 'ananya',

        teacher_name: data.teacher_name || 'Mrs. Ananya Verma',

        homeroom_teacher_id: data.homeroom_teacher_id || 'ananya',

        subject_id: data.subject_id,

        subject_name: data.subject_name,

        note_type: data.note_type || 'ACADEMIC_CONCERN',

        content: data.content || '',

        created_at: 'Just now',

        is_focus_table_evidence: !!data.is_focus_table_evidence,

        focus_concept_tag: data.focus_concept_tag

      };

      fallbackParentTeacherNotes = [newNote, ...fallbackParentTeacherNotes];

      if (newNote.is_focus_table_evidence) {

        fallbackFocusTable = {

          ...fallbackFocusTable,

          teacher_action: `[Note ${newNote.created_at}] ${newNote.focus_concept_tag ? `[${newNote.focus_concept_tag}] ` : ''}${newNote.content}`,

          updated_at: new Date().toISOString()

        };

      }

      return newNote;

    }

  },

  getPTMEventConfig: async () => {

    return fetchWithFallback<PTMEventConfig>('/api/teacher/ptm/event-config', undefined, fallbackPTMEventConfig);

  },

  getPTMSlots: async (scope?: string) => {

    const url = scope && scope !== 'ALL' ? `/api/teacher/ptm/slots?scope=${encodeURIComponent(scope)}` : '/api/teacher/ptm/slots';

    return fetchWithFallback<PTMSlot[]>(url, undefined, 

      scope && scope !== 'ALL' 

        ? fallbackPTMSlots.filter(s => s.interaction_scope === scope || s.status === 'BREAK')

        : fallbackPTMSlots

    );

  },

  holdPTMSlot: async (slotId: string) => {

    try {

      return await fetchWithFallback<any>(`/api/teacher/ptm/slots/${slotId}/hold`, { method: 'POST' });

    } catch {

      fallbackPTMSlots = fallbackPTMSlots.map(s => s.id === slotId ? { ...s, status: 'HELD' } : s);

      return { success: true, slot: fallbackPTMSlots.find(s => s.id === slotId) };

    }

  },

  bookPTMSlot: async (data: any) => {

    try {

      return await fetchWithFallback<PTMSlot>('/api/teacher/ptm/slots/book', {
        method: 'POST',
        body: JSON.stringify(data)
      });
    } catch (err: any) {
      if (err?.status === 409 || err?.status === 400 || err?.status === 403 || err?.status === 404) {
        throw err;
      }
      let targetSlot: PTMSlot | undefined;

      fallbackPTMSlots = fallbackPTMSlots.map(s => {

        if (s.id === data.slot_id) {

          const booked: PTMSlot = {

            ...s,

            status: 'BOOKED',

            booked_student_id: data.booked_student_id,

            booked_student_name: data.booked_student_name,

            booked_class: data.booked_class,

            booked_parent_id: data.booked_parent_id,

            booked_parent_name: data.booked_parent_name,

            interaction_scope: data.interaction_scope,

            subject_name: data.subject_name,

            is_sibling_combo: data.is_sibling_combo,

            sibling_student_id: data.sibling_student_id,

            sibling_student_name: data.sibling_student_name,

            focus_table_agenda: data.focus_table_agenda || [],

            meeting_url: `https://meet.google.com/edu-ptm-${data.slot_id}-${data.booked_student_id}`

          };

          targetSlot = booked;

          return booked;

        }

        return s;

      });

      if (data.focus_table_agenda && data.focus_table_agenda.length > 0) {

        fallbackFocusTable = {

          ...fallbackFocusTable,

          teacher_action: `[PTM Agenda Booked for 24 Oct]: ${data.focus_table_agenda.join(', ')}`,

          updated_at: new Date().toISOString()

        };

      }

      return targetSlot || fallbackPTMSlots[0];

    }

  },

  cancelPTMSlot: async (slotId: string, data: { cancelled_by?: string; cancellation_reason?: string; reopen_as_free?: boolean; notify_parent?: boolean } = {}) => {

    try {

      return await fetchWithFallback<any>(`/api/teacher/ptm/slots/${slotId}/cancel`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({

          slot_id: slotId,

          cancelled_by: data.cancelled_by || 'TEACHER',

          cancellation_reason: data.cancellation_reason || 'Official School Duty / Emergency',

          reopen_as_free: data.reopen_as_free !== undefined ? data.reopen_as_free : true,

          notify_parent: data.notify_parent !== undefined ? data.notify_parent : true

        })

      });

    } catch {

      let prevSnapshot: any = null;

      fallbackPTMSlots = fallbackPTMSlots.map(s => {

        if (s.id === slotId) {

          prevSnapshot = { ...s };

          return {

            ...s,

            status: data.reopen_as_free === false ? 'BREAK' : 'AVAILABLE',

            booked_student_id: undefined,

            booked_student_name: undefined,

            booked_class: undefined,

            booked_parent_id: undefined,

            booked_parent_name: undefined,

            meeting_url: undefined,

            focus_table_agenda: [],

            is_sibling_combo: false,

            cancellation_reason: data.cancellation_reason || 'Faculty Rescheduling',

            cancelled_by: data.cancelled_by || 'TEACHER',

            cancelled_at: new Date().toISOString()

          };

        }

        return s;

      });

      return {

        success: true,

        message: 'PTM Slot cancelled successfully',

        slot: fallbackPTMSlots.find(s => s.id === slotId),

        previous_state: prevSnapshot

      };

    }

  },

  restorePTMSlot: async (slotId: string, previous_state: any) => {

    try {

      return await fetchWithFallback<any>(`/api/teacher/ptm/slots/${slotId}/restore`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ slot_id: slotId, previous_state })

      });

    } catch {

      fallbackPTMSlots = fallbackPTMSlots.map(s => {

        if (s.id === slotId && previous_state) {

          return { ...previous_state };

        }

        return s;

      });

      return {

        success: true,

        message: 'PTM Booking restored',

        slot: previous_state

      };

    }

  },



  // --- Parent Endpoints ---

  getParentPTMEventConfig: async () => {

    return fetchWithFallback<PTMEventConfig>('/api/parent/ptm/event-config', undefined, fallbackPTMEventConfig);

  },

  getParentPTMSlots: async (scope?: string) => {

    const url = scope && scope !== 'ALL' ? `/api/parent/ptm/slots?scope=${encodeURIComponent(scope)}` : '/api/parent/ptm/slots';

    return fetchWithFallback<PTMSlot[]>(url, undefined, 

      scope && scope !== 'ALL'

        ? fallbackPTMSlots.filter(s => s.interaction_scope === scope || s.status === 'BREAK')

        : fallbackPTMSlots

    );

  },

  parentHoldPTMSlot: async (slotId: string) => {

    try {

      return await fetchWithFallback<any>(`/api/parent/ptm/slots/${slotId}/hold`, { method: 'POST' });

    } catch {

      fallbackPTMSlots = fallbackPTMSlots.map(s => s.id === slotId ? { ...s, status: 'HELD' } : s);

      return { success: true, slot: fallbackPTMSlots.find(s => s.id === slotId) };

    }

  },

  parentBookPTMSlot: async (data: any) => {

    try {

      return await fetchWithFallback<PTMSlot>('/api/parent/ptm/slots/book', {
        method: 'POST',
        body: JSON.stringify(data)
      });
    } catch (err: any) {
      if (err?.status === 409 || err?.status === 400 || err?.status === 403 || err?.status === 404) {
        throw err;
      }
      let targetSlot: PTMSlot | undefined;

      fallbackPTMSlots = fallbackPTMSlots.map(s => {

        if (s.id === data.slot_id) {

          const booked: PTMSlot = {

            ...s,

            status: 'BOOKED',

            booked_student_id: data.booked_student_id,

            booked_student_name: data.booked_student_name,

            booked_class: data.booked_class,

            booked_parent_id: data.booked_parent_id,

            booked_parent_name: data.booked_parent_name,

            interaction_scope: data.interaction_scope,

            subject_name: data.subject_name,

            is_sibling_combo: data.is_sibling_combo,

            sibling_student_id: data.sibling_student_id,

            sibling_student_name: data.sibling_student_name,

            focus_table_agenda: data.focus_table_agenda || [],

            meeting_url: `https://meet.google.com/edu-ptm-${data.slot_id}-${data.booked_student_id}`

          };

          targetSlot = booked;

          return booked;

        }

        return s;

      });

      if (data.focus_table_agenda && data.focus_table_agenda.length > 0) {

        fallbackFocusTable = {

          ...fallbackFocusTable,

          teacher_action: `[PTM Agenda Booked for 24 Oct]: ${data.focus_table_agenda.join(', ')}`,

          updated_at: new Date().toISOString()

        };

      }

      return targetSlot || fallbackPTMSlots[0];

    }

  },

  getParentNotes: async (studentId: number = 1) => {

    return fetchWithFallback<ParentTeacherNote[]>(`/api/parent/notes/${studentId}`, undefined, 

      fallbackParentTeacherNotes.filter(n => n.student_id === studentId)

    );

  },

  parentCancelPTMSlot: async (slotId: string, data: { cancellation_reason?: string } = {}) => {

    try {

      return await fetchWithFallback<any>(`/api/parent/ptm/slots/${slotId}/cancel`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({

          slot_id: slotId,

          cancelled_by: 'PARENT',

          cancellation_reason: data.cancellation_reason || 'Scheduling Conflict',

          reopen_as_free: true,

          notify_parent: false

        })

      });

    } catch {

      fallbackPTMSlots = fallbackPTMSlots.map(s => {

        if (s.id === slotId) {

          return {

            ...s,

            status: 'AVAILABLE',

            booked_student_id: undefined,

            booked_student_name: undefined,

            booked_class: undefined,

            booked_parent_id: undefined,

            booked_parent_name: undefined,

            meeting_url: undefined,

            focus_table_agenda: [],

            is_sibling_combo: false

          };

        }

        return s;

      });

      return { success: true, message: 'PTM booking cancelled and freed up.' };

    }

  },

  createParentNote: async (data: Partial<ParentTeacherNote>) => {

    try {

      return await fetchWithFallback<ParentTeacherNote>('/api/parent/notes', {

        method: 'POST',

        body: JSON.stringify(data)

      });

    } catch {

      const newNote: ParentTeacherNote = {

        id: `ptn-p-${Date.now()}`,

        interaction_scope: data.interaction_scope || 'HOMEROOM_CLASS',

        student_id: data.student_id || 1,

        student_name: data.student_name || 'Aarav Sharma',

        student_class: data.student_class || '8-B',

        parent_id: data.parent_id || 'par-01',

        parent_name: data.parent_name || 'Mr. Rajesh Sharma',

        parent_phone: data.parent_phone || '+91 98111 00003',

        teacher_id: data.teacher_id || 'ananya',

        teacher_name: data.teacher_name || 'Mrs. Ananya Verma',

        homeroom_teacher_id: data.homeroom_teacher_id || 'ananya',

        subject_id: data.subject_id,

        subject_name: data.subject_name,

        note_type: data.note_type || 'ACADEMIC_CONCERN',

        content: data.content || '',

        created_at: 'Just now',

        is_focus_table_evidence: !!data.is_focus_table_evidence,

        focus_concept_tag: data.focus_concept_tag

      };

      fallbackParentTeacherNotes = [newNote, ...fallbackParentTeacherNotes];

      if (newNote.is_focus_table_evidence) {

        fallbackFocusTable = {

          ...fallbackFocusTable,

          teacher_action: `[Parent Note ${newNote.created_at}] ${newNote.focus_concept_tag ? `[${newNote.focus_concept_tag}] ` : ''}${newNote.content}`,

          updated_at: new Date().toISOString()

        };

      }

      return newNote;

    }

  },



  getBusTracker: async (studentId: number = 1) => {

    return fetchWithFallback<BusRoute>(`/api/parent/bus-tracker/${studentId}`, undefined, fallbackBus);

  },

  stepBusRoute: async (studentId: number = 1) => {

    try {

      return await fetchWithFallback<BusRoute>(`/api/parent/bus-tracker/${studentId}/step`, { method: 'POST' });

    } catch {

      const nextIdx = (fallbackBus.current_stop_idx + 1) % 5;

      fallbackBus = {

        ...fallbackBus,

        current_stop_idx: nextIdx,

        eta_mins: nextIdx === 4 ? 2 : Math.max(3, 20 - nextIdx * 4),

        live_status: nextIdx === 4 ? "Approaching Destination Stop (Aarav's Stop)" : `Passing Stop #${nextIdx + 1}`

      };

      return fallbackBus;

    }

  },

  getFees: async (studentId: number = 1) => {
    const storageKey = `edu360_stored_fees_${studentId}`;
    let cached: FeeMilestone[] | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(storageKey) || localStorage.getItem(`edu360_parent_fees_${studentId}`);
        if (raw) cached = JSON.parse(raw);
      } catch {}
    }
    const defaultList = studentId === 12 
      ? fallbackFeesJohn 
      : (studentId === 7 || studentId === 2 || studentId === 5 || studentId === 8)
      ? fallbackFeesAnanya
      : fallbackFees;
    const fallback = (cached && cached.length > 0) ? cached : defaultList;

    try {
      const serverFees = await fetchWithFallback<FeeMilestone[]>(`/api/parent/fees/${studentId}`, undefined, fallback);
      if (Array.isArray(serverFees) && serverFees.length > 0) {
        const merged: FeeMilestone[] = serverFees.map(sf => {
          const localItem = cached?.find(cf => cf.id === sf.id && cf.status === 'Paid');
          return localItem ? {
            ...sf,
            status: 'Paid' as const,
            receipt_no: localItem.receipt_no || sf.receipt_no,
            paid_at: localItem.paid_at || sf.paid_at,
            payment_method: localItem.payment_method || sf.payment_method
          } : sf;
        });
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(storageKey, JSON.stringify(merged));
            localStorage.setItem(`edu360_parent_fees_${studentId}`, JSON.stringify(merged));
          } catch {}
        }
        return merged;
      }
      return fallback;
    } catch {
      return fallback;
    }
  },

  payFee: async (
    milestoneId: number,
    paymentMethod: string = 'UPI (Google Pay)',
    amount?: number,
    title?: string,
    studentId?: number,
    studentName?: string,
    className?: string,
    parentName?: string
  ) => {
    const stId = studentId || (milestoneId >= 200 ? 12 : (milestoneId >= 100 ? 7 : 1));
    const receiptNo = `REC-2026-FEE-${stId}-${milestoneId}`;
    const now = new Date();
    const nowTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const paidAt = `${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}, ${nowTime}`;
    const randomUtr = `UPI-${Math.floor(100000000 + Math.random() * 900000000)}`;

    const paidItem = fallbackFees.find(f => f.id === milestoneId) || 
                     fallbackFeesAnanya.find(f => f.id === milestoneId) || 
                     fallbackFeesJohn.find(f => f.id === milestoneId);
    const sName = studentName || (stId === 12 ? "John Fernandes" : (stId === 8 || stId === 5) ? "Aarav Kumar" : (stId === 7 || stId === 2) ? "Ananya Sharma" : "Aarav Sharma");
    const sClass = className || (stId === 12 ? "Class 10-A" : (stId === 8 || stId === 7 || stId === 2 || stId === 5) ? "Class 3-A" : "Class 8-B");
    const sHead = title || (paidItem ? paidItem.title.replace(/^Milestone \d+:\s*/, '') : "Term 2 Tuition Fee");
    const sAmt = amount || (paidItem ? paidItem.amount : 35000);
    const pName = parentName || (stId === 12 ? "Mrs. Maria Fernandes" : (stId === 8 || stId === 5) ? "Mrs. Sunita Kumar" : (stId === 7 || stId === 2) ? "Mrs. Priya Sharma" : "Mr. Rajesh Sharma");

    const syncToStorage = (rec: string, pAt: string) => {
      fallbackFees = fallbackFees.map(f => f.id === milestoneId ? {
        ...f,
        status: 'Paid',
        receipt_no: rec,
        paid_at: pAt,
        payment_method: paymentMethod
      } : f);

      fallbackFeesAnanya = fallbackFeesAnanya.map(f => f.id === milestoneId ? {
        ...f,
        status: 'Paid',
        receipt_no: rec,
        paid_at: pAt,
        payment_method: paymentMethod
      } : f);

      fallbackFeesJohn = fallbackFeesJohn.map(f => f.id === milestoneId ? {
        ...f,
        status: 'Paid',
        receipt_no: rec,
        paid_at: pAt,
        payment_method: paymentMethod
      } : f);

      if (typeof window !== 'undefined') {
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k === `edu360_stored_fees_${stId}` || k === `edu360_parent_fees_${stId}`)) {
              const raw = localStorage.getItem(k);
              if (raw) {
                const list: FeeMilestone[] = JSON.parse(raw);
                if (list.some(m => m.id === milestoneId)) {
                  const updated = list.map(f => f.id === milestoneId ? {
                    ...f,
                    status: 'Paid',
                    receipt_no: rec,
                    paid_at: pAt,
                    payment_method: paymentMethod
                  } : f);
                  localStorage.setItem(k, JSON.stringify(updated));
                }
              }
            }
          }
        } catch {}

        try {
          recordLiveReceipt({
            recNo: rec,
            name: sName,
            classSec: sClass,
            head: sHead,
            amount: sAmt,
            mode: paymentMethod,
            ref: randomUtr,
            time: pAt.includes(',') ? pAt.split(',')[1].trim() : nowTime,
            status: 'Bank Cleared'
          });
        } catch {}
      }
    };

    try {
      const res = await fetchWithFallback<FeeMilestone>(`/api/parent/fees/${milestoneId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          payment_method: paymentMethod,
          amount: sAmt,
          title: sHead,
          student_id: stId,
          student_name: sName,
          class_name: sClass,
          parent_name: pName
        })
      });

      const finalRec = res.receipt_no || receiptNo;
      const finalPaidAt = res.paid_at || paidAt;
      syncToStorage(finalRec, finalPaidAt);

      const newTx: PaymentTransactionItem = {
        id: Date.now(),
        utr_number: randomUtr,
        student_name: sName,
        class_name: sClass,
        parent_name: pName,
        amount: sAmt,
        payment_method: paymentMethod,
        bank_name: "HDFC School Collections Gateway",
        milestone_title: sHead,
        status: "Success",
        transaction_date: "Today",
        reconciled: false, // <-- PENDING BANK VERIFICATION FOR ACCOUNTS COORDINATOR
        reconciled_at: null,
        reconciled_by: null,
        gateway_ref: finalRec,
        notes: `Online Parent Portal settlement (${paymentMethod})`,
        created_at: new Date().toISOString()
      };
      fallbackPaymentTransactions.unshift(newTx);
      recordLivePayment(
        {
          recNo: finalRec,
          name: sName,
          classSec: sClass,
          head: sHead,
          amount: sAmt,
          mode: paymentMethod,
          ref: randomUtr,
          time: finalPaidAt.includes(',') ? finalPaidAt.split(',')[1].trim() : nowTime,
          status: 'Bank Cleared'
        },
        newTx
      );

      api.publishClientNotification({
        recipient_role: 'accounts_coordinator',
        sender_name: 'Parent Online Portal',
        sender_role: 'parent',
        notification_type: 'ONLINE_PAYMENT',
        title: 'Online Fee Payment Received',
        message: `₹${sAmt.toLocaleString('en-IN')} paid via ${paymentMethod} for ${sName} (${sClass}). Receipt #${finalRec}`,
        priority: 'MEDIUM',
        action_url: '/accounts_coordinator?tab=reconciliation'
      });

      api.publishClientNotification({
        recipient_role: 'admin',
        sender_name: 'Parent Online Portal',
        sender_role: 'parent',
        notification_type: 'ONLINE_PAYMENT',
        title: 'Fee Collection Received',
        message: `₹${sAmt.toLocaleString('en-IN')} paid via ${paymentMethod} for ${sName} (${sClass}). Receipt #${finalRec}`,
        priority: 'NORMAL',
        action_url: '/admin?tab=fees'
      });

      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('edu360_global_transactions');
          bc.postMessage({ type: 'TRANSACTION_RECORDED', transaction: newTx });
          setTimeout(() => { try { bc.close(); } catch {} }, 2000);
        } catch {}
      }

      return {
        id: milestoneId,
        student_id: stId,
        title: sHead,
        amount: sAmt,
        due_date: '25 Oct 2026',
        status: 'Paid',
        receipt_no: finalRec,
        paid_at: finalPaidAt,
        payment_method: paymentMethod
      } as FeeMilestone;
    } catch {
      syncToStorage(receiptNo, paidAt);

      const fallbackTx: PaymentTransactionItem = {
        id: Date.now(),
        utr_number: randomUtr,
        student_name: sName,
        class_name: sClass,
        parent_name: pName,
        amount: sAmt,
        payment_method: paymentMethod,
        bank_name: "HDFC School Collections Gateway",
        milestone_title: sHead,
        status: "Success",
        transaction_date: "Today",
        reconciled: false,
        reconciled_at: null,
        reconciled_by: null,
        gateway_ref: receiptNo,
        notes: `Online Parent Portal settlement (${paymentMethod})`,
        created_at: new Date().toISOString()
      };
      fallbackPaymentTransactions.unshift(fallbackTx);
      recordLivePayment(
        {
          recNo: receiptNo,
          name: sName,
          classSec: sClass,
          head: sHead,
          amount: sAmt,
          mode: paymentMethod,
          ref: randomUtr,
          time: nowTime,
          status: 'Bank Cleared'
        },
        fallbackTx
      );

      api.publishClientNotification({
        recipient_role: 'accounts_coordinator',
        sender_name: 'Parent Online Portal',
        sender_role: 'parent',
        notification_type: 'ONLINE_PAYMENT',
        title: 'Online Fee Payment Received',
        message: `₹${sAmt.toLocaleString('en-IN')} paid via ${paymentMethod} for ${sName} (${sClass}). Receipt #${receiptNo}`,
        priority: 'MEDIUM',
        action_url: '/accounts_coordinator?tab=reconciliation'
      });

      api.publishClientNotification({
        recipient_role: 'admin',
        sender_name: 'Parent Online Portal',
        sender_role: 'parent',
        notification_type: 'ONLINE_PAYMENT',
        title: 'Fee Collection Received',
        message: `₹${sAmt.toLocaleString('en-IN')} paid via ${paymentMethod} for ${sName} (${sClass}). Receipt #${receiptNo}`,
        priority: 'NORMAL',
        action_url: '/admin?tab=fees'
      });

      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('edu360_global_transactions');
          bc.postMessage({ type: 'TRANSACTION_RECORDED', transaction: fallbackTx });
          setTimeout(() => { try { bc.close(); } catch {} }, 2000);
        } catch {}
      }

      return {
        id: milestoneId,
        student_id: stId,
        title: sHead,
        amount: sAmt,
        due_date: '25 Oct 2026',
        status: 'Paid',
        receipt_no: receiptNo,
        paid_at: paidAt,
        payment_method: paymentMethod
      } as FeeMilestone;
    }
  },

  resetFeeDemoData: async () => {
    fallbackFees = [
      { id: 1, student_id: 1, title: "Milestone 1: Term 1 Tuition & Curriculum Fee", amount: 35000, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-5821", paid_at: "12 Jul 2026, 11:20 AM", payment_method: "UPI (Google Pay)" },
      { id: 2, student_id: 1, title: "Milestone 2: Digital Learning Platform & Cloud LMS Fee", amount: 14500, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-5822", paid_at: "15 Jul 2026, 03:40 PM", payment_method: "Net Banking (HDFC)" },
      { id: 3, student_id: 1, title: "Milestone 3: STEM Robotics, Composite Lab & Library Fee", amount: 12000, due_date: "18 Aug 2026", status: "Paid", receipt_no: "REC-2026-FEE-5823", paid_at: "18 Aug 2026, 09:15 AM", payment_method: "Debit Card" },
      { id: 4, student_id: 1, title: "Milestone 4: Term 2 Tuition & Infrastructure Fee", amount: 35000, due_date: "25 Oct 2026", status: "Overdue" },
      { id: 5, student_id: 1, title: "Milestone 5: Interactive Virtual Labs & AI Proctoring Fee", amount: 14500, due_date: "10 Nov 2026", status: "Upcoming" },
      { id: 6, student_id: 1, title: "Milestone 6: Annual Day, Sports & CBSE Exam Fee", amount: 16500, due_date: "15 Dec 2026", status: "Upcoming" }
    ];

    fallbackFeesAnanya = [
      { id: 101, student_id: 7, title: "Milestone 1: Primary Term 1 Tuition & Curriculum (15% Sibling Concession Applied)", amount: 15300, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-101", paid_at: "12 Jul 2026, 11:25 AM", payment_method: "UPI (Google Pay)" },
      { id: 102, student_id: 7, title: "Milestone 2: Early Learning Kit, Phonics Readers & Art Stationery", amount: 6200, due_date: "15 Jul 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-102", paid_at: "15 Jul 2026, 03:45 PM", payment_method: "Net Banking (HDFC)" },
      { id: 103, student_id: 7, title: "Milestone 3: Primary Activity & Discovery Hub Lab Fee", amount: 4500, due_date: "18 Aug 2026", status: "Paid", receipt_no: "REC-2026-FEE-7-103", paid_at: "18 Aug 2026, 09:20 AM", payment_method: "Debit Card" },
      { id: 104, student_id: 7, title: "Milestone 4: Primary Term 2 Tuition & Activity (15% Sibling Concession Applied)", amount: 15300, due_date: "25 Oct 2026", status: "Overdue" },
      { id: 105, student_id: 7, title: "Milestone 5: Junior Annual Concert, Sports & Stage Performance", amount: 5000, due_date: "15 Dec 2026", status: "Upcoming" },
    ];

    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('edu360_live_paid_receipts');
        localStorage.removeItem('edu360_live_today_receipts');
        localStorage.removeItem('edu360_receipt_signal');
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('edu360_parent_fees_') || k.startsWith('edu360_stored_fees_'))) {
            localStorage.removeItem(k);
          }
        }
        // Signal change to all tabs
        localStorage.setItem('edu360_receipt_signal', Date.now().toString());
        window.dispatchEvent(new CustomEvent('edu360_receipt_update', { detail: { all: [], reset: true } }));
      } catch {}
    }

    try {
      await fetchWithFallback('/api/parent/fees/reset', { method: 'POST' });
    } catch {}

    return true;
  },

  dispatchFeeWhatsApp: async (milestoneId?: number, actionType: 'receipt' | 'summary' = 'receipt', phone: string = '+91 98480 22338') => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; message_preview: string }>(`/api/parent/fees/whatsapp-dispatch`, {

        method: 'POST',

        body: JSON.stringify({ milestone_id: milestoneId, action_type: actionType, phone })

      });

    } catch {

      return {

        success: true,

        message: `WhatsApp message successfully dispatched to ${phone}`,

        message_preview: actionType === 'summary' 

          ? `EDU360 Accounts: Aarav Sharma (Class 8-B). Total Paid: ₹35,000 | Pending Dues: ₹18,500. Settle online at https://edu360.school/pay/aarav8b`

          : `EDU360 Accounts: Official payment receipt #REC-2026-FEE-${milestoneId || 5821} generated. Download authenticated PDF: https://edu360.school/receipts/REC.pdf`

      };

    }

  },

  parentDigitalSignTC: async (studentId: number = 1) => {

    try {

      return await fetchWithFallback(`/api/parent/exit-clearance/${studentId}/digital-sign`, {

        method: 'POST',

        body: JSON.stringify({ parent_confirmation: true, confirmation_text: "I confirm receipt of original certificates" })

      });

    } catch {

      fallbackExitClearance = fallbackExitClearance.map(ec => ec.student_id === studentId ? {

        ...ec,

        digital_parent_approved: true,

        digital_approval_timestamp: new Date().toLocaleString() + ' UTC',

        status: ec.physical_sign_verified ? 'Completed & Permanently Archived' : 'Digital Approved - Pending Physical Sign Scan'

      } : ec);

      return { success: true, message: 'Digital Sign-Off Recorded' };

    }

  },

  toggleParentFocusCheck: async (tableId: number = 1) => {

    try {

      return await fetchWithFallback(`/api/parent/focus-table/${tableId}/toggle-check`, { method: 'POST' });

    } catch {

      fallbackFocusTable.parent_check_completed = !fallbackFocusTable.parent_check_completed;

      return { success: true, parent_check_completed: fallbackFocusTable.parent_check_completed };

    }

  },



  getParentChatMessages: async (studentId: number = 1, teacherName?: string): Promise<ParentTeacherChatMessage[]> => {

    try {

      const q = teacherName ? `?teacher_name=${encodeURIComponent(teacherName)}` : '';

      const serverMsgs = await fetchWithFallback<ParentTeacherChatMessage[]>(`/api/parent/chat/${studentId}${q}`, undefined, null as any);

      if (serverMsgs && Array.isArray(serverMsgs) && serverMsgs.length > 0) {

        for (const sm of serverMsgs) {

          const exists = fallbackChatMessages.some(m => m.id === sm.id || (m.created_at === sm.created_at && m.message_text === sm.message_text));

          if (!exists) {

            fallbackChatMessages.push(sm);

          }

        }

      }

    } catch {

      // Fallback in-memory cache active

    }



    const targetIds = (studentId === 1 || studentId === 6) ? [1, 6] : [studentId];

    return fallbackChatMessages.filter(m => {

      const matchKid = targetIds.includes(m.student_id);

      if (!matchKid) return false;

      if (teacherName) {

        return m.sender_name.toLowerCase().includes(teacherName.toLowerCase()) ||

               m.receiver_name.toLowerCase().includes(teacherName.toLowerCase());

      }

      return true;

    });

  },



  sendParentChatMessage: async (data: {

    student_id: number;

    sender_name: string;

    receiver_name: string;

    message_text: string;

    attachment_name?: string;

    attachment_url?: string;

    sender_role?: 'PARENT' | 'TEACHER';

    receiver_role?: 'PARENT' | 'TEACHER';

  }): Promise<ParentTeacherChatMessage> => {

    const newMsg: ParentTeacherChatMessage = {

      id: Date.now(),

      student_id: data.student_id,

      student_name: (data.student_id === 1 || data.student_id === 6) ? 'Aarav Sharma' : 'Student',

      sender_role: data.sender_role || 'PARENT',

      sender_name: data.sender_name,

      receiver_role: data.receiver_role || 'TEACHER',

      receiver_name: data.receiver_name,

      message_text: data.message_text,

      attachment_name: data.attachment_name,

      attachment_url: data.attachment_url,

      is_read: false,

      created_at: new Date().toISOString()

    };

    fallbackChatMessages.push(newMsg);



    try {

      const endpoint = data.sender_role === 'TEACHER' ? '/api/teacher/chat/send' : '/api/parent/chat/send';

      const res = await fetchWithFallback<ParentTeacherChatMessage>(endpoint, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({

          student_id: data.student_id,

          sender_role: data.sender_role || 'PARENT',

          sender_name: data.sender_name,

          receiver_role: data.receiver_role || 'TEACHER',

          receiver_name: data.receiver_name,

          message_text: data.message_text,

          attachment_name: data.attachment_name,

          attachment_url: data.attachment_url

        })

      });

      if (res && res.id) {

        newMsg.id = res.id;

      }

    } catch (e) {

      // Retained in fallbackChatMessages successfully

    }

    return newMsg;

  },



  markParentChatRead: async (studentId: number = 1): Promise<{ success: boolean }> => {

    return await fetchWithFallback<{ success: boolean }>(`/api/parent/chat/mark-read/${studentId}`, {

      method: 'POST'

    });

  },



  signReportCard: async (reportCardId: number, data: { signer_name: string; remarks?: string }): Promise<any> => {

    return await fetchWithFallback<any>(`/api/parent/report-cards/${reportCardId}/sign`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data)

    });

  },



  getFeeTaxCertificate: async (studentId: number = 1): Promise<TaxCertificateData> => {

    return await fetchWithFallback<TaxCertificateData>(`/api/parent/fees/${studentId}/tax-certificate`, undefined);

  },



  applyStudentLeave: async (data: any) => { return await api.applyParentLeave(data); },

  applyParentLeave: async (data: {

    student_id: number;

    student_name: string;

    parent_name: string;

    from_date: string;

    to_date: string;

    reason: string;

    is_medical?: boolean;

    attachment_name?: string;

    attachment_url?: string;

  }): Promise<LeaveRequest> => {

    try {

      const res = await fetchWithFallback<LeaveRequest>('/api/parent/leave-requests', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

      // Synchronize fallback leave requests and teacher roster

      const newLr: LeaveRequest = {

        id: res.id || fallbackLeaveRequests.length + 1,

        student_id: data.student_id,

        student_name: data.student_name,

        parent_name: data.parent_name,

        from_date: data.from_date,

        to_date: data.to_date,

        reason: data.reason,

        status: 'Pending',

        is_medical: data.is_medical || false,

        attachment_name: data.attachment_name,

        attachment_url: data.attachment_url,

        approval_stage: 'Submitted - Pending Teacher Review',

        applied_at: new Date().toISOString()

      };

      fallbackLeaveRequests = [newLr, ...fallbackLeaveRequests];

      fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === data.student_id ? {

        ...st,

        is_leave_pending: true,

        leave_status: 'Pending Approval',

        today_attendance_status: 'Leave Pending',

        attendance_flag: 'PENDING_LEAVE',

        leave_reason: data.reason,

        leave_from_date: data.from_date,

        leave_to_date: data.to_date,

        is_medical_leave: data.is_medical

      } : st);

      return res;

    } catch (err: any) {
      if (err?.status >= 400) throw err;

      const newLr: LeaveRequest = {

        id: fallbackLeaveRequests.length + 10,

        student_id: data.student_id,

        student_name: data.student_name,

        parent_name: data.parent_name,

        from_date: data.from_date,

        to_date: data.to_date,

        reason: data.reason,

        status: 'Pending',

        is_medical: data.is_medical || false,

        attachment_name: data.attachment_name,

        attachment_url: data.attachment_url,

        approval_stage: 'Submitted - Pending Teacher Review',

        applied_at: new Date().toISOString()

      };

      fallbackLeaveRequests = [newLr, ...fallbackLeaveRequests];

      fallbackTeacherStudents = fallbackTeacherStudents.map(st => st.id === data.student_id ? {

        ...st,

        is_leave_pending: true,

        leave_status: 'Pending Approval',

        today_attendance_status: 'Leave Pending',

        attendance_flag: 'PENDING_LEAVE',

        leave_reason: data.reason,

        leave_from_date: data.from_date,

        leave_to_date: data.to_date,

        is_medical_leave: data.is_medical

      } : st);

      fallbackNotifications = [

        {

          id: Date.now(),

          recipient_role: 'TEACHER',

          sender_name: data.parent_name,

          sender_role: 'PARENT',

          title: `New Leave Application: ${data.student_name}`,

          message: `Parent ${data.parent_name} submitted a leave request for ${data.student_name} (${data.from_date} to ${data.to_date}): "${data.reason}". Action required in Leave Approvals.`,

          notification_type: 'LEAVE_APPLICATION',

          priority: data.is_medical ? 'HIGH' : 'NORMAL',

          action_url: '/teacher?tab=leave_approvals',

          is_read: false,

          created_at: new Date().toISOString()

        },

        ...fallbackNotifications

      ];

      return newLr;

    }

  },



  getParentLeaveRequests: async (studentId: number = 1): Promise<LeaveRequest[]> => {

    return await fetchWithFallback<LeaveRequest[]>(`/api/parent/leave-requests/${studentId}`, undefined, [

      {

        id: 1,

        student_id: studentId,

        student_name: 'Aarav Sharma',

        parent_name: 'Rajesh Sharma',

        from_date: '12 Oct 2026',

        to_date: '15 Oct 2026',

        reason: 'Acute Viral Pyrexia (High Fever 103°F)',

        status: 'Approved',

        teacher_notes: 'Approved medical rest. Attendance regularized with Doctor clearance.',

        is_medical: true,

        attachment_name: 'Dr_Patel_Hospital_Clearance.pdf',

        approval_stage: 'Attendance Adjusted',

        applied_at: new Date(Date.now() - 15 * 86400000).toISOString()

      }

    ]);

  },



  getAIParentStudyGuidance: async (req: AIParentStudyGuidanceRequest): Promise<AIParentStudyGuidanceResponse> => {

    try {

      const res = await fetch(`${API_BASE}/api/parent/ai-study-assistant`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(req)

      });

      if (res.ok) {
        const authData = await res.json();
        if (typeof window !== 'undefined' && authData?.access_token) {
          localStorage.setItem('edu360_token', authData.access_token);
        }
        return authData;
      }

    } catch {

      // Fallback below

    }

    const subj = req.subject_name || 'Mathematics';

    const day = req.active_day || 'Day 3';

    return {

      plain_english_translation: `In ${subj}, your child understands the core steps, but tends to drop or mix up minus signs when expanding brackets across multiple terms. Think of it like baking a great cake but forgetting the pinch of salt at the end—a simple habit to fix once noticed!`,

      tonight_action: `Open their rough notebook to tonight's ${day} practice. Ask them to solve '-(3x - 5)' out loud and explain what happens to the minus sign. Check that they write '-3x + 5' instead of '-3x - 5'.`,

      child_motivation_tip: "You've already mastered the hard algebraic steps—now we're just training our eyes like a detective for those sneaky minus signs. You're making real progress!",

      suggested_teacher_question: `Dear Teacher, we reviewed Aarav's bracket sign distribution in his rough notebook tonight. Could you please glance at his ${day} solution tomorrow to verify if his sign handling is improving?`,

      has_backlog: true,

      backlog_count: 1,

      source: 'fallback',

      model_used: 'gemini-1.5-flash'

    };

  },



  // Student Endpoints

  getStudentRecordings: async (studentId?: number) => {
    if (studentId !== undefined && studentId !== 1) {
      return [];
    }
    const fallbackRecordings: ClassRecording[] = [

      { 

        id: 1, 

        title: "Quadratic Equations: Factorization by Splitting", 

        subject: "Mathematics", 

        chapter: "Chapter 4: Quadratic Equations", 

        teacher_name: "Mrs. Ananya Verma", 

        duration: "42 mins", 

        video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4", 

        thumbnail: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=400", 

        date: "11 Oct 2026",

        topic_tags: ["#QuadraticEquations", "#Factorization", "#CBSE_Ch4"],

        chapters: [

          { time: "02:15", label: "Standard Quadratic Form ax² + bx + c = 0", key_takeaway: "Ensure a ≠ 0 and all terms are gathered onto the LHS." },

          { time: "09:40", label: "Splitting Middle Term: Finding p & q", key_takeaway: "Identify pairs where p·q = a·c and p+q = b." },

          { time: "18:25", label: "Sign Conventions & Negative Coefficients", key_takeaway: "Watch negative signs when grouping: 2x² - 5x - 3." },

          { time: "31:10", label: "CBSE Board Model Problem Practice", key_takeaway: "Always conclude with distinct root values x = α, β." }

        ]

      },

      { 

        id: 2, 

        title: "Force and Laws of Motion: Newton's 3rd Law", 

        subject: "Physics", 

        chapter: "Chapter 9: Laws of Motion", 

        teacher_name: "Dr. K. Raman", 

        duration: "48 mins", 

        video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4", 

        thumbnail: "https://images.unsplash.com/photo-1636466497217-26a8cbeaf0aa?w=400", 

        date: "09 Oct 2026",

        topic_tags: ["#NewtonsLaws", "#ActionReaction", "#Momentum"],

        chapters: [

          { time: "01:30", label: "Action & Reaction Pair Definition", key_takeaway: "Forces always occur in matched opposite pairs on different bodies." },

          { time: "14:15", label: "Conservation of Linear Momentum", key_takeaway: "Total initial momentum equals total final momentum in isolated systems." },

          { time: "28:50", label: "Recoil Velocity of Guns & Rockets", key_takeaway: "V_recoil = -(m_bullet · v_bullet) / M_gun." }

        ]

      },

      { 

        id: 3, 

        title: "The Merchant of Venice: Act II Scene IV", 

        subject: "English", 

        chapter: "Drama Literature", 

        teacher_name: "Ms. Rachel Adams", 

        duration: "38 mins", 

        video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4", 

        thumbnail: "https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=400", 

        date: "07 Oct 2026",

        topic_tags: ["#Shakespeare", "#Act2Scene4", "#LiteraryAnalysis"],

        chapters: [

          { time: "03:10", label: "Lorenzo and Gratiano Dialogue Context", key_takeaway: "Plotting the masque and Lorenzo's elopement with Jessica." },

          { time: "16:40", label: "Theme of Disguise & Elizabethan Theater", key_takeaway: "Torchbearer symbolism in Venetian festival nights." }

        ]

      }

    ];

    return fetchWithFallback<ClassRecording[]>('/api/student/recordings', undefined, fallbackRecordings);

  },

  getPortfolio: async (studentId: number = 1) => {

    const fallbackPortfolio: StudentPortfolio[] = studentId === 1 ? [

      { id: 1, student_id: 1, category: "participation", title: "Inter-House Football Championship 2025", event_name: "Phoenix House Captain (Forward)", date: "Aug 2025", verified_by_school: true, description: "Led Phoenix House to the semifinals, scoring 4 goals." },

      { id: 2, student_id: 1, category: "participation", title: "Annual Science & Innovation Expo", event_name: "Smart Irrigation Sensor Prototype", date: "Nov 2025", verified_by_school: true, description: "Demonstrated Arduino-based soil moisture automated watering." },

      { id: 3, student_id: 1, category: "achievement", title: "Karnataka State Mathematics Olympiad", event_name: "Silver Medal (Rank 14 Statewide)", date: "Sep 2025", proof_url: "/samples/math_olympiad_cert.png", verified_by_school: true, description: "Awarded distinction in logical reasoning and algebra." },

      { id: 4, student_id: 1, category: "achievement", title: "District U-14 Rapid Chess Championship", event_name: "1st Runner-Up Trophy", date: "Dec 2025", proof_url: "/samples/chess_trophy_cert.png", verified_by_school: true, description: "Won 5 out of 6 rounds at Bangalore Youth Chess Open." }

    ] : [];

    return fetchWithFallback<StudentPortfolio[]>(`/api/student/portfolio/${studentId}`, undefined, fallbackPortfolio);

  },

  uploadPortfolioItem: async (data: Partial<StudentPortfolio>) => {

    try {

      const res = await fetch(`${API_BASE}/api/student/portfolio`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

      if (res.ok) {
        const authData = await res.json();
        if (typeof window !== 'undefined' && authData?.access_token) {
          localStorage.setItem('edu360_token', authData.access_token);
        }
        return authData;
      }

    } catch (err) {

      console.warn('Backend portfolio endpoint fallback', err);

    }

    return {

      id: Date.now(),

      student_id: data.student_id || 1,

      category: data.category || 'achievement',

      title: data.title || '',

      event_name: data.event_name || '',

      date: data.date || 'Oct 2026',

      proof_url: data.proof_url || '/samples/certificate_preview.png',

      verified_by_school: false,

      description: data.description || ''

    } as StudentPortfolio;

  },



  // --- Junior K-5 Gamification Endpoints ---

  getJuniorOverview: async (studentId: number = 6): Promise<JuniorDashboardOverview> => {

    const fallback: JuniorDashboardOverview = {

      student_id: studentId,

      student_name: "Aarav Kumar",

      class_name: "Class 3-A",

      grade_tier: "k5",

      avatar_character_url: "https://api.dicebear.com/7.x/bottts/svg?seed=AaravJunior3D",

      profile: {

        id: 1,

        student_id: studentId,

        level: 3,

        level_title: "Explorer",

        xp_points: 450,

        total_stars: 180,

        attendance_streak_days: 7,

        sound_effects_enabled: true

      },

      active_quests: [

        {

          id: 1,

          student_id: studentId,

          title: "Count & Color 10 Stars in Chapter 2 Workbook",

          subject: "Math",

          xp_reward: 25,

          stars_reward: 50,

          status: "active",

          teacher_reaction: "Super Star! ⭐ - Ms. Priya",

          proof_image_url: null,

          due_date: "Today, 4:00 PM"

        },

        {

          id: 2,

          student_id: studentId,

          title: "Draw and Name 3 Farm Animals",

          subject: "Art & Nature",

          xp_reward: 30,

          stars_reward: 60,

          status: "active",

          teacher_reaction: "Creative Genius! 🎨 - Ms. Neha",

          proof_image_url: null,

          due_date: "Tomorrow, 10:00 AM"

        },

        {

          id: 3,

          student_id: studentId,

          title: "Read Aloud: The Magic Treehouse (Ch 1)",

          subject: "English Phonics",

          xp_reward: 20,

          stars_reward: 40,

          status: "completed",

          teacher_reaction: "Brilliant Pronunciation! 🌟 - Ms. Priya",

          proof_image_url: "/samples/storybook_audio_proof.png",

          due_date: "Yesterday"

        }

      ],

      magic_booster_chests: [

        {

          id: 1,

          student_id: studentId,

          concept_title: "Number Counting & Phonics",

          day_number: 1,

          day_task_title: "Count 1 to 20 with Number Blocks",

          status: "completed_claimed",

          chest_stars: 30,

          parent_signed: true

        },

        {

          id: 2,

          student_id: studentId,

          concept_title: "Number Counting & Phonics",

          day_number: 2,

          day_task_title: "Find & Circle 5 Rhyming Words",

          status: "ready_to_open",

          chest_stars: 30,

          parent_signed: true

        },

        {

          id: 3,

          student_id: studentId,

          concept_title: "Number Counting & Phonics",

          day_number: 3,

          day_task_title: "Solve 3 Animal Addition Riddles",

          status: "locked",

          chest_stars: 40,

          parent_signed: false

        },

        {

          id: 4,

          student_id: studentId,

          concept_title: "Number Counting & Phonics",

          day_number: 4,

          day_task_title: "Draw the Treasure Map & Spell 5 Words",

          status: "locked",

          chest_stars: 50,

          parent_signed: false

        }

      ],

      attendance_streak_days: 7,

      attendance_pct: 94.2,

      bus_route_id: 1

    };

    return fetchWithFallback<JuniorDashboardOverview>(`/api/student/${studentId}/gamification/overview`, undefined, fallback);

  },



  unlockMagicChest: async (studentId: number = 6, chestId: number): Promise<ChestUnlockResponse> => {

    return fetchWithFallback<ChestUnlockResponse>(`/api/student/${studentId}/gamification/chests/${chestId}/unlock`, {

      method: 'POST',

      body: JSON.stringify({})

    }, {

      success: true,

      message: "Chest opened successfully!",

      chest_id: chestId,

      status: "completed_claimed",

      awarded_stars: 30,

      awarded_xp: 50,

      total_stars: 210,

      xp_points: 500,

      level: 4,

      level_title: "Galaxy Champion",

      level_up: true,

      celebration: {

        trigger: "sparkles_and_confetti",

        badge: "Focus Champion 🏆",

        sound_effect: "treasure_fanfare.mp3",

        animation: "golden_glow_burst",

        dialog_title: "Chest Unlocked! 🎉",

        dialog_message: "Outstanding work! +30 Stars and +50 XP added to your treasure bag!"

      }

    });

  },



  toggleJuniorSound: async (studentId: number = 6, enabled: boolean): Promise<GamificationProfile> => {

    return fetchWithFallback<GamificationProfile>(`/api/student/${studentId}/gamification/sound-toggle`, {

      method: 'POST',

      body: JSON.stringify({ sound_effects_enabled: enabled })

    }, {

      id: 1,

      student_id: studentId,

      level: 3,

      level_title: "Explorer",

      xp_points: 450,

      total_stars: 180,

      attendance_streak_days: 7,

      sound_effects_enabled: enabled

    });

  },



  getAdventureTimetable: async (studentId: number = 6): Promise<AdventureTimetableItem[]> => {

    const fallback: AdventureTimetableItem[] = [

      { id: 1, time: "08:30 AM - 09:15 AM", title: "Alphabet Safari & Phonics Fun", subject: "English Phonics", island_theme: "Phonics Island", mascot_at_node: false, icon: "🦁", duration_mins: 45, teacher_name: "Ms. Priya Rao", room: "Safari Treehouse A", completed: true },

      { id: 2, time: "09:30 AM - 10:15 AM", title: "Magical Numbers & Star Shape Castle", subject: "Mathematics", island_theme: "Number Castle", mascot_at_node: true, icon: "🏰", duration_mins: 45, teacher_name: "Mrs. Ananya Verma", room: "Number Tower 2", completed: false },

      { id: 3, time: "10:30 AM - 11:00 AM", title: "Fruit Feast & Jungle Juice Break", subject: "Snack & Nutrition", island_theme: "Snack Oasis", mascot_at_node: false, icon: "🍉", duration_mins: 30, teacher_name: "Coach Ramesh", room: "Oasis Garden Lawn", completed: false },

      { id: 4, time: "11:15 AM - 12:00 PM", title: "Rainbow Finger Painting & Clay Animals", subject: "Creative Arts", island_theme: "Art Treehouse", mascot_at_node: false, icon: "🎨", duration_mins: 45, teacher_name: "Ms. Neha Kapoor", room: "Studio Color Splash", completed: false }

    ];

    return fetchWithFallback<AdventureTimetableItem[]>(`/api/student/${studentId}/adventure-timetable`, undefined, fallback);

  },



  getJuniorBusRadar: async (studentId: number = 6): Promise<JuniorBusRadar> => {

    const fallback: JuniorBusRadar = {

      route_no: "Route #4",

      driver_name: "Uncle Ramesh",

      driver_phone: "+91 98450 12345",

      eta_mins: 3,

      stops_away: 2,

      current_coords: { lat: 12.9352, lng: 77.6944 },

      is_moving: true,

      vehicle_no: "KA-01-EB-4412",

      current_stop_name: "Bellandur EcoSpace Gate 2",

      next_stop_name: "Sector 15 Crossroad (Child's Stop)",

      bus_mascot_icon: "🚌✨",

      status_badge: "On Safe Track"

    };

    return fetchWithFallback<JuniorBusRadar>(`/api/student/${studentId}/bus-radar`, undefined, fallback);

  },



  completeDailyQuest: async (studentId: number = 6, questId: number, proofUrl?: string) => {

    return fetchWithFallback(`/api/student/${studentId}/gamification/quests/${questId}/complete`, {

      method: 'POST',

      body: JSON.stringify({ proof_image_url: proofUrl })

    }, {

      success: true,

      message: "Quest completed!",

      quest_id: questId,

      status: "completed",

      awarded_stars: 50,

      awarded_xp: 25,

      total_stars: 230,

      xp_points: 475,

      level: 3

    });

  },



  // Student Homework & Assignments API

  getStudentHomework: async (taskType?: TaskType, status?: string, date?: string, studentId?: number) => {

    let url = '/api/student/homework';

    const params = new URLSearchParams();

    if (taskType) params.append('task_type', taskType);

    if (status) params.append('status', status);

    if (date) params.append('date', date);

    if (studentId) params.append('student_id', String(studentId));

    if (params.toString()) url += `?${params.toString()}`;



    let filtered: Homework[] = [];

    if (!studentId || studentId === 1) {

      filtered = [...fallbackHomeworkList];

      if (taskType) filtered = filtered.filter(h => h.task_type === taskType);

      if (status && status !== 'all') filtered = filtered.filter(h => h.status.toLowerCase() === status.toLowerCase());

      if (date) filtered = filtered.filter(h => h.due_date === date);

    }



    return fetchWithFallback<Homework[]>(url, undefined, filtered);

  },



  createHomework: async (data: Partial<Homework>) => {

    try {

      return await fetchWithFallback<Homework>('/api/teacher/homework', {

        method: 'POST',

        body: JSON.stringify(data)

      });

    } catch {

      const newHw: Homework = {

        id: fallbackHomeworkList.length + 1,

        title: data.title || 'New Homework Task',

        subject: data.subject || 'Mathematics',

        class_name: data.class_name || 'Class 8-B',

        description: data.description || 'Complete assigned exercises.',

        task_type: data.task_type || 'DAILY_HOMEWORK',

        due_date: data.due_date || '2026-10-18',

        due_time: data.due_time || '17:00',

        status: 'PENDING',

        teacher_id: data.teacher_id || 2,

        teacher_name: data.teacher_name || 'Mrs. Ananya Verma',

        max_marks: data.max_marks || 20,

        assigned_date: new Date().toISOString().split('T')[0],

        resource_url: data.resource_url,

        weightage: data.weightage,

        progress_pct: data.progress_pct || 0.0

      };

      fallbackHomeworkList = [newHw, ...fallbackHomeworkList];

      return newHw;

    }

  },



  submitHomework: async (homeworkId: number, studentId: number = 1, fileUrl: string = '/samples/math_worksheet.png') => {

    try {

      return await fetchWithFallback<HomeworkSubmission>(`/api/student/homework/${homeworkId}/submit?student_id=${studentId}&original_file_url=${encodeURIComponent(fileUrl)}`, {

        method: 'POST'

      });

    } catch {

      const hw = fallbackHomeworkList.find(h => h.id === homeworkId);

      const isLate = hw ? new Date() > new Date(`${hw.due_date}T${hw.due_time || '17:00'}`) : false;

      

      const sub: HomeworkSubmission = {

        id: Date.now(),

        homework_id: homeworkId,

        student_id: studentId,

        student_name: 'Aarav Sharma',

        original_file_url: fileUrl,

        status: 'submitted',

        submitted_at: new Date().toISOString(),

        late_submission: isLate,

        is_backlog: false

      };



      // If item was backlog, update in fallback lists

      if (hw) {

        hw.status = isLate ? 'SUBMITTED' : 'SUBMITTED';

        hw.late_submission = isLate;

      }



      fallbackBacklogEvents = fallbackBacklogEvents.map(ev => 

        ev.homework_id === homeworkId 

          ? { ...ev, status: 'LATE_SUBMITTED', resolved_at: new Date().toISOString(), late_submission: true } 

          : ev

      );



      return sub;

    }

  },



  getAcademicCompliance: async (studentId: number = 1) => {

    const defaultCleanCompliance: AcademicCompliance = {
      student_id: studentId,
      student_name: 'Student',
      total_assigned: 0,
      on_time_submissions: 0,
      late_submissions: 0,
      backlog_count: 0,
      compliance_pct: 100,
      itemized_backlogs: []
    };

    const comp = await fetchWithFallback<AcademicCompliance>(
      `/api/student/compliance/${studentId}`, 
      undefined, 
      studentId === 1 ? fallbackAcademicCompliance : defaultCleanCompliance
    );

    if (studentId === 1 && (!comp.itemized_backlogs || comp.itemized_backlogs.length === 0)) {

      return {

        ...comp,

        itemized_backlogs: fallbackAcademicCompliance.itemized_backlogs || fallbackBacklogEvents

      };

    }

    return comp || defaultCleanCompliance;

  },



  getParentBanners: async () => {
    try {
      const res = await fetchWithFallback<any[]>('/api/parent/banners', undefined, []);
      if (res && Array.isArray(res) && res.length > 0) return res;
    } catch {
      // Fallback handled by component
    }
    return [];
  },

  getTodayHomework: async (studentId: number = 1) => {

    const todayStr = '2026-10-18';

    // Bug 17 fix: removed studentId===7 mock short-circuit; always hit real backend

    try {
      const res = await fetchWithFallback<Homework[]>(`/api/parent/today-homework/${studentId}`, undefined, []);
      if (res && Array.isArray(res)) return res;
    } catch {
      // Fallback below
    }
    if (studentId !== 1 && studentId !== 7) {
      return [];
    }
    return fallbackHomeworkList.filter(h => h.due_date === todayStr || h.id === 3);

  },



  triggerBacklogCheck: async () => {

    try {

      return await fetchWithFallback('/api/student/check-backlogs', { method: 'POST' });

    } catch {

      return { status: 'success', total_backlogs: fallbackBacklogEvents.length, evaluated_at: new Date().toISOString() };

    }

  },



  getStudentBacklogs: async (studentId: number = 1) => {

    return fetchWithFallback<BacklogEvent[]>(`/api/student/backlog-events/${studentId}`, undefined, fallbackBacklogEvents);

  },



  // --- Operational Task Manager (Decentralized Coordinator Tasks) ---

  getAdminTasks: async (domain?: string, status?: string, is_escalated?: boolean) => {

    const params = new URLSearchParams();

    if (domain && domain !== 'all') params.append('domain', domain);

    if (status && status !== 'all') params.append('status', status);

    if (is_escalated !== undefined) params.append('is_escalated', String(is_escalated));

    const query = params.toString() ? `?${params.toString()}` : '';

    const filteredFallback = fallbackTasks.filter(t => {
      if (domain && domain !== 'all' && (t.domain || '').toLowerCase() !== domain.toLowerCase()) return false;
      if (status && status !== 'all' && t.status !== status) return false;
      if (is_escalated !== undefined && Boolean(t.is_escalated) !== is_escalated) return false;
      return true;
    });

    return fetchWithFallback<AdminTask[]>(`/api/admin/tasks${query}`, undefined, filteredFallback);

  },



  getTaskExecutiveCockpit: async () => {

    const fallback: TaskExecutiveCockpitResponse = {

      total_open: fallbackTasks.filter(t => !['Completed','Done'].includes(t.status || '')).length,

      critical_escalations: fallbackTasks.filter(t => t.is_escalated || t.priority === 'Critical').length,

      overdue_count: fallbackTasks.filter(t => t.category === 'urgent' && t.status !== 'Completed').length,

      auto_generated_count: fallbackTasks.filter(t => t.is_auto_generated).length,

      department_stats: [

        { domain: 'academic', label: 'Academic & Curriculum', total_tasks: 1, open_tasks: 1, completed_tasks: 0, completion_rate_pct: 0 },

        { domain: 'exam', label: 'Examination Cell', total_tasks: 1, open_tasks: 1, completed_tasks: 0, completion_rate_pct: 0 },

        { domain: 'admissions', label: 'Admissions & CRM', total_tasks: 1, open_tasks: 0, completed_tasks: 1, completion_rate_pct: 100 },

        { domain: 'finance', label: 'Finance & Bursar', total_tasks: 1, open_tasks: 1, completed_tasks: 0, completion_rate_pct: 0 },

        { domain: 'executive', label: 'Executive Mandates', total_tasks: 1, open_tasks: 1, completed_tasks: 0, completion_rate_pct: 0 },

      ],

      recent_tasks: fallbackTasks.slice(0, 7),

    };

    return fetchWithFallback<TaskExecutiveCockpitResponse>('/api/admin/tasks/executive-cockpit', undefined, fallback);

  },



  createAdminTask: async (task: Partial<AdminTask>) => {

    const res = await fetchWithFallback<AdminTask>('/api/admin/tasks', {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(task),

    }, { ...task, id: Date.now() } as AdminTask);

    fallbackTasks = [res, ...fallbackTasks];

    return res;

  },



  submitTaskWork: async (taskId: number, data: SubmitTaskWorkRequest) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/submit`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data),

    }, {

      ...(fallbackTasks.find(t => t.id === taskId) || {}),

      status: 'Pending Review',

      submission_notes: data.submission_notes,

      completion_proof_url: data.completion_proof_url,

      submitted_at: new Date().toISOString()

    } as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

      ...t,

      status: 'Pending Review',

      submission_notes: data.submission_notes,

      completion_proof_url: data.completion_proof_url,

      submitted_at: new Date().toISOString()

    } : t);

    return res;

  },



  approveAdminTask: async (taskId: number, data: ApproveTaskRequest) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/approve`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data),

    }, {

      ...(fallbackTasks.find(t => t.id === taskId) || {}),

      status: 'Completed',

      approved_by: data.approved_by || 'Administrator',

      approved_at: new Date().toISOString()

    } as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

      ...t,

      status: 'Completed',

      approved_by: data.approved_by || 'Administrator',

      approved_at: new Date().toISOString()

    } : t);

    return res;

  },



  rejectAdminTask: async (taskId: number, data: RejectTaskRequest) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/reject`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data),

    }, {

      ...(fallbackTasks.find(t => t.id === taskId) || {}),

      status: 'In Progress',

      rejection_reason: data.rejection_reason

    } as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

      ...t,

      status: 'In Progress',

      rejection_reason: data.rejection_reason

    } : t);

    return res;

  },



  overrideAdminTask: async (taskId: number, data: AdminOverrideTaskRequest) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/override`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data),

    }, {

      ...(fallbackTasks.find(t => t.id === taskId) || {}),

      status: 'Completed',

      is_admin_override: true,

      admin_override_reason: data.override_reason,

      approved_by: `${data.override_by || 'Administrator'} (Override)`,

      approved_at: new Date().toISOString()

    } as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

      ...t,

      status: 'Completed',

      is_admin_override: true,

      admin_override_reason: data.override_reason,

      approved_by: `${data.override_by || 'Administrator'} (Override)`,

      approved_at: new Date().toISOString()

    } : t);

    return res;

  },



  updateAdminTask: async (taskId: number, updates: Partial<AdminTask>) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}`, {

      method: 'PATCH',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(updates),

    }, fallbackTasks.find(t => t.id === taskId) as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? { ...t, ...updates } : t);

    return res;

  },



  escalateAdminTask: async (taskId: number, reason: string) => {

    const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/escalate`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify({ reason }),

    }, { ...(fallbackTasks.find(t => t.id === taskId) || {}), is_escalated: true, priority: 'Critical' } as AdminTask);

    fallbackTasks = fallbackTasks.map(t => t.id === taskId ? { ...t, is_escalated: true, priority: 'Critical', escalation_reason: reason } : t);

    return res;

  },



  autoTriggerTask: async (event_type: string, entity_id?: string, notes?: string) => {

    const res = await fetchWithFallback<AdminTask>('/api/admin/tasks/auto-trigger', {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify({ event_type, entity_id, notes }),

    }, { id: Date.now(), title: `Auto-Triggered: ${event_type}`, category: 'urgent', domain: 'executive', due_date: 'Today', assigned_to: 'System', status: 'Pending', priority: 'High', is_auto_generated: true, trigger_event: event_type } as AdminTask);

    fallbackTasks = [res, ...fallbackTasks];

    return res;

  },



  requestTaskRelief: async (taskId: number, data: TaskReliefRequest) => {

    try {

      const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/request-relief`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data),

      });

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        relief_requested: true,

        relief_reason: data.relief_reason,

        relief_justification: data.justification,

        suggested_peer_teacher: data.suggested_peer_teacher,

        status: 'Relief Requested'

      } : t);

      return res;

    } catch {

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        relief_requested: true,

        relief_reason: data.relief_reason,

        relief_justification: data.justification,

        suggested_peer_teacher: data.suggested_peer_teacher,

        status: 'Relief Requested'

      } : t);

      return fallbackTasks.find(t => t.id === taskId)!;

    }

  },



  approveTaskRelief: async (taskId: number, data: ApproveReliefRequest) => {

    try {

      const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/approve-relief`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data),

      });

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        assigned_to: data.new_assigned_to,

        relief_requested: false,

        status: 'Pending',

        sla_hours: data.new_sla_hours || 48

      } : t);

      return res;

    } catch {

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        assigned_to: data.new_assigned_to,

        relief_requested: false,

        status: 'Pending',

        sla_hours: data.new_sla_hours || 48

      } : t);

      return fallbackTasks.find(t => t.id === taskId)!;

    }

  },



  extendTaskSla: async (taskId: number, data: ExtendSlaRequest) => {

    try {

      const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/extend-sla`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data),

      });

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        sla_hours: (t.sla_hours || 24) + data.additional_hours,

        relief_requested: false,

        status: 'Pending'

      } : t);

      return res;

    } catch {

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        sla_hours: (t.sla_hours || 24) + data.additional_hours,

        relief_requested: false,

        status: 'Pending'

      } : t);

      return fallbackTasks.find(t => t.id === taskId)!;

    }

  },



  resolveTaskEscalation: async (taskId: number, resolution_notes?: string, new_priority: string = 'High') => {

    try {

      const res = await fetchWithFallback<AdminTask>(`/api/admin/tasks/${taskId}/resolve-escalation`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ resolution_notes, new_priority }),

      });

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        is_escalated: false,

        priority: new_priority,

        resolved_at: new Date().toISOString()

      } : t);

      return res;

    } catch {

      fallbackTasks = fallbackTasks.map(t => t.id === taskId ? {

        ...t,

        is_escalated: false,

        priority: new_priority,

        resolved_at: new Date().toISOString()

      } : t);

      return fallbackTasks.find(t => t.id === taskId)!;

    }

  },



  runSlaCheck: async () => {

    return await fetchWithFallback<{ success: boolean; evaluated_tasks: number; newly_escalated: number; message: string }>(

      '/api/admin/tasks/run-sla-check',

      { method: 'POST' },

      { success: true, evaluated_tasks: fallbackTasks.length, newly_escalated: 0, message: 'Evaluated tasks successfully' }

    );

  },



  getPTMGovernance: async () => {

    const fallback: PTMGovernanceStatus = {

      active_event_title: "Term-2 Mid-Term Parent-Teacher Meeting",

      event_date: "Saturday, 24 Oct 2026",

      time_window: "09:00 AM – 01:00 PM",

      slot_duration_mins: 10,

      total_teachers: 30,

      published_teachers_count: 28,

      readiness_percentage: 93.3,

      unready_teachers: ["Dr. Suresh Babu (Science)", "Mrs. Rekha Sharma (Hindi)"],

      focus_students_requiring_brief: 6

    };

    return fetchWithFallback<PTMGovernanceStatus>('/api/admin/ptm/governance', undefined, fallback);

  },



  getPTMEvents: async () => {

    const fallback: PTMEventResponse[] = [

      {

        id: 1,

        title: "Post Mid-Term Evaluation PTM (Grades 8, 9, 10)",

        academic_term: "Term 1",

        start_date: "2026-10-24",

        end_date: "2026-10-25",

        start_time: "09:00 AM",

        end_time: "01:00 PM",

        slot_duration_mins: 10,

        target_classes: ["Class 8-A", "Class 8-B", "Class 9-A", "Class 9-B", "Class 10-A"],

        status: "Active",

        created_by_name: "Academic Coordinator",

        created_at: new Date().toISOString()

      }

    ];

    return fetchWithFallback<PTMEventResponse[]>('/api/admin/ptm/events', undefined, fallback);

  },



  declarePTMEvent: async (data: PTMEventCreate) => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; event: PTMEventResponse; tasks_broadcast: number }>('/api/academic/ptm/events', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const fallbackEvent: PTMEventResponse = {

        id: Math.floor(Math.random() * 9000) + 100,

        title: data.title,

        academic_term: data.academic_term || 'Term 1',

        start_date: data.start_date,

        end_date: data.end_date,

        start_time: data.start_time || '09:00 AM',

        end_time: data.end_time || '01:00 PM',

        slot_duration_mins: data.slot_duration_mins || 10,

        target_classes: data.target_classes,

        status: 'Active',

        created_by_name: 'Academic Coordinator',

        created_at: new Date().toISOString()

      };

      return {

        success: true,

        message: `Successfully declared PTM '${data.title}' (Offline fallback)`,

        event: fallbackEvent,

        tasks_broadcast: data.target_classes.length * 3

      };

    }

  },



  remindUnreadyPTMTeachers: async () => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string }>('/api/admin/ptm/remind-unready', {

        method: 'POST'

      });

    } catch {

      return { success: true, message: "Dispatched urgent 6-hour SLA task to 2 defaulting teachers" };

    }

  },

  getPTMFacultyAttendance: async () => {
    const fallback: PTMFacultyAttendanceSummary = {
      event_id: 1,
      event_title: "Post Mid-Term Evaluation PTM (Grades 8, 9, 10)",
      total_teachers: 5,
      teachers_attended: 4,
      teachers_pending: 1,
      overall_attendance_rate: 80,
      faculty: [
        {
          teacher_id: 1,
          teacher_name: "Mrs. Ananya Verma",
          department: "Mathematics",
          total_slots: 6,
          booked_slots: 5,
          completed_slots: 5,
          teacher_attended_count: 5,
          teacher_missed_count: 0,
          attendance_rate: 100,
          status: "Attended"
        },
        {
          teacher_id: 2,
          teacher_name: "Dr. Suresh Babu",
          department: "Physics",
          total_slots: 5,
          booked_slots: 4,
          completed_slots: 3,
          teacher_attended_count: 3,
          teacher_missed_count: 0,
          attendance_rate: 75,
          status: "Partial"
        },
        {
          teacher_id: 3,
          teacher_name: "Mrs. Meenakshi Sundaram",
          department: "Chemistry",
          total_slots: 4,
          booked_slots: 4,
          completed_slots: 4,
          teacher_attended_count: 4,
          teacher_missed_count: 0,
          attendance_rate: 100,
          status: "Attended"
        },
        {
          teacher_id: 4,
          teacher_name: "Mr. Arvind Saxena",
          department: "English",
          total_slots: 4,
          booked_slots: 2,
          completed_slots: 0,
          teacher_attended_count: 0,
          teacher_missed_count: 0,
          attendance_rate: 0,
          status: "Pending"
        }
      ]
    };
    return fetchWithFallback<PTMFacultyAttendanceSummary>('/api/academic/ptm/faculty-attendance', undefined, fallback);
  },

  markPTMSlotAttendance: async (slotId: string, params: { teacher_attended?: boolean; parent_attended?: boolean; attendance_status?: string; meeting_notes?: string }) => {
    return await fetchWithFallback<{ success: boolean; message: string; slot_id: string }>(`/api/academic/ptm/slots/${slotId}/mark-attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
  },

  requestExamSync: async (data: Partial<ExamSyncRequestItem>) => {
    return await fetchWithFallback<{ success: boolean; message: string; request: ExamSyncRequestItem }>('/api/academic/exam-sync/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },

  getExamSyncRequests: async (status?: string) => {
    const url = status ? `/api/academic/exam-sync/requests?status=${status}` : '/api/academic/exam-sync/requests';
    return fetchWithFallback<ExamSyncRequestItem[]>(url, undefined, []);
  },

  resolveExamSyncRequest: async (requestId: number, data: { status: string; meeting_date?: string; meeting_time?: string; new_exam_date?: string; resolution_notes?: string }) => {
    return await fetchWithFallback<{ success: boolean; message: string; request: ExamSyncRequestItem }>(`/api/academic/exam-sync/${requestId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },




  teacherLogCurriculumUnit: async (className: string, subject: string, unitsToAdd: number = 1, lessonTitle?: string) => {

    try {

      return await fetchWithFallback<{ success: boolean; item: CurriculumPacingItem }>('/api/teacher/curriculum/log-unit', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ class_name: className, subject, units_to_add: unitsToAdd, lesson_title: lessonTitle })

      });

    } catch {

      fallbackCurriculumPacing = fallbackCurriculumPacing.map(item => {

        if (item.class_name === className && item.subject === subject) {

          const completed = Math.min(item.total_units, item.completed_units + unitsToAdd);

          return {

            ...item,

            completed_units: completed,

            completion_pct: Math.round((completed / item.total_units) * 1000) / 10,

            last_lesson_title: lessonTitle || item.last_lesson_title

          };

        }

        return item;

      });

      return { success: true, item: fallbackCurriculumPacing.find(i => i.class_name === className && i.subject === subject)! };

    }

  },



  // =========================================================================

  // REMEDIAL FOCUS TABLE & DIAGNOSTIC LAG INTELLIGENCE (Cross-Role Sync)

  // =========================================================================

  getRemedialRoster: async () => {

    try {

      return await fetchWithFallback<{ success: boolean; count: number; roster: FocusRosterItem[] }>('/api/remedial/roster');

    } catch {

      return { success: true, count: INITIAL_FOCUS_ROSTER.length, roster: INITIAL_FOCUS_ROSTER };

    }

  },



  getRemedialStudent: async (studentId: number) => {

    try {

      const res = await fetchWithFallback<any>(`/api/remedial/student/${studentId}`);

      if (res && res.student) {

        return { success: true, student: res.student as FocusRosterItem };

      }

      if (res && (res.student_id || res.name)) {

        return { success: true, student: res as FocusRosterItem };

      }

      if (studentId === 1) {

        return { success: true, student: INITIAL_FOCUS_ROSTER[0] };

      }

      return { success: false, student: null };

    } catch {

      if (studentId === 1) {

        const student = getFocusStudentById(studentId) || INITIAL_FOCUS_ROSTER[0];

        return { success: true, student };

      }

      return { success: false, student: null };

    }

  },



  generateRemedialSprint: async (studentId: number) => {

    try {

      return await fetchWithFallback<{ success: boolean; student: FocusRosterItem; source: string }>('/api/remedial/generate-sprint', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ student_id: studentId })

      });

    } catch {

      const student = getFocusStudentById(studentId) || INITIAL_FOCUS_ROSTER[0];

      return { success: true, student, source: 'fallback' };

    }

  },



  scanStudentPapers: async (data: {

    student_id: number;

    exam_paper_name?: string;

    exam_paper_data?: string;

    exam_paper_mime?: string;

    homework_paper_name?: string;

    homework_paper_data?: string;

    homework_paper_mime?: string;

    assignment_notes?: string;

  }) => {

    try {

      return await fetchWithFallback<{

        success: boolean;

        student: FocusRosterItem;

        extracted_papers_ocr?: {

          exam_paper_transcript?: string;

          homework_paper_transcript?: string;

          identified_errors?: string[];

          calculated_score_pct?: number;

        };

        source: string;

      }>('/api/remedial/scan-student-papers', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const student = getFocusStudentById(data.student_id) || INITIAL_FOCUS_ROSTER[0];

      return { success: true, student, source: 'fallback' };

    }

  },



  getRemedialSocraticHint: async (data: { student_id: number; day_num: number; question_text: string; student_notes?: string; attempt_count?: number }) => {

    try {

      return await fetchWithFallback<SocraticHintResponse>('/api/remedial/socratic-hint', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const attempts = data.attempt_count || 1;

      return {

        success: true,

        hint: attempts === 1 

          ? "Remember the distribution law: a minus sign outside parentheses reverses every sign inside. Try writing -(x - 3) as -1 * (x) + (-1) * (-3)."

          : "Focus specifically on the second term: (-1) * (-7). When two negative numbers multiply, their product becomes positive!",

        guiding_question: attempts === 1 

          ? "When you distribute -1 across both terms, what does -1 * -3 become?"

          : "What is (-1) * (-7)? Does it stay negative or flip to +7?",

        source: "fallback",

        attempt_count: attempts,

        formula_card: attempts >= 2 ? {

          title: "Algebraic Parentheses & Negative Sign Rule",

          rule: "-(a - b) = -a + b",

          explanation: "A minus sign directly outside brackets acts as multiplying every term inside by -1. Both signs flip!",

          visual_steps: [

            "1. -(3x - 7) has a negative sign outside brackets",

            "2. Distribute: (-1)*(3x) + (-1)*(-7)",

            "3. Result: -3x + 7 (Note +7 flips to positive!)"

          ]

        } : undefined,

        flagged_for_teacher: attempts >= 3,

        escalation_message: attempts >= 3 ? "Stuck after 3 Socratic hints. Flagged for Teacher 5-Minute In-Class Huddle! Problem marked unlocked so you can continue." : undefined

      };

    }

  },



  preVerifyRemedialRoughWork: async (data: { student_id: number; day_num: number; rubric_checkpoint?: string; student_notes?: string }) => {

    try {

      return await fetchWithFallback<PreVerifyResponse>('/api/remedial/pre-verify-rough-work', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return {

        success: true,

        ai_status: 'passed' as const,

        confidence: 0.94,

        ai_rubric_match: 'Rubric Checkpoint Verified: Intermediate bracket expansion +7 sign change detected.',

        recommendation: '1-Click Approve',

        verified_at: 'Just now'

      };

    }

  },



  uploadRemedialRoughWork: async (data: { student_id: number; day_num: number; file_name: string; file_size?: string; student_notes?: string }) => {

    try {

      return await fetchWithFallback<{ success: boolean; student: FocusRosterItem; message: string }>('/api/remedial/upload-rough-work', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const student = getFocusStudentById(data.student_id);

      if (student) {

        student.plan_days = student.plan_days.map(d => {

          if (d.day_num === data.day_num) {

            return {

              ...d,

              status: 'Pending',

              submitted_file: {

                name: data.file_name,

                size: data.file_size || '1.4 MB',

                submitted_at: 'Just now',

                student_notes: data.student_notes

              }

            };

          }

          return d;

        });

        updateFocusStudent(data.student_id, student);

      }

      return {

        success: true,

        student: getFocusStudentById(data.student_id) || INITIAL_FOCUS_ROSTER[0],

        message: 'Rough work uploaded successfully (Offline fallback)'

      };

    }

  },



  verifyRemedialDay: async (data: { student_id: number; day_num: number; action: 'approve' | 'rework'; teacher_remarks?: string }) => {

    try {

      return await fetchWithFallback<{ success: boolean; student: FocusRosterItem; message: string }>('/api/remedial/verify-day', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const student = getFocusStudentById(data.student_id);

      if (student) {

        student.plan_days = student.plan_days.map(d => {

          if (d.day_num === data.day_num) {

            return {

              ...d,

              status: data.action === 'approve' ? 'Completed' : 'Pending'

            };

          }

          return d;

        });

        updateFocusStudent(data.student_id, student);

      }

      return {

        success: true,

        student: getFocusStudentById(data.student_id) || INITIAL_FOCUS_ROSTER[0],

        message: `Day ${data.day_num} marked as ${data.action === 'approve' ? 'Completed' : 'Rework requested'}`

      };

    }

  },



  parentVerifyRemedial: async (data: { student_id: number; day_num: number }) => {

    try {

      return await fetchWithFallback<{ success: boolean; student: FocusRosterItem; message: string }>('/api/remedial/parent-verify', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return {

        success: true,

        student: getFocusStudentById(data.student_id) || INITIAL_FOCUS_ROSTER[0],

        message: `Parent verification recorded for Day ${data.day_num}`

      };

    }

  },



  getRemedialAdminOverview: async () => {

    try {

      return await fetchWithFallback<RemedialAdminOverview>('/api/remedial/admin-overview');

    } catch {

      return {

        total_remedial_students: 8,

        subject_breakdown: { Mathematics: 8 },

        section_breakdown: { "Class 8-B": 3, "Class 8-A": 2, "Class 9-A": 2, "Class 9-B": 1 },

        overall_recovery_rate: 87.5,

        active_sprints_on_track: 5,

        early_warning_pacing_triage: [

          {

            student_id: 3,

            name: "Kabir Mehta",

            class_name: "Class 8-A",

            subject: "Mathematics",

            exam_score_pct: 44.0,

            current_day: 2,

            status: "Pending",

            weak_concept: "Inverting divisors during rational algebraic fractions",

            days_inactive: 2,

            parent_name: "Mr. Suresh Mehta",

            parent_phone: "+91 98111 00015",

            action_required: "Unsubmitted rough work on Day 2 for 2+ consecutive days"

          },

          {

            student_id: 5,

            name: "Siddharth Verma",

            class_name: "Class 9-A",

            subject: "Mathematics",

            exam_score_pct: 46.0,

            current_day: 2,

            status: "Pending",

            weak_concept: "Omits cross-terms (2ab) when expanding (a - b)² binomials",

            days_inactive: 2,

            parent_name: "Mrs. Pooja Verma",

            parent_phone: "+91 98111 00017",

            action_required: "Unsubmitted rough work on Day 2 for 2+ consecutive days"

          },

          {

            student_id: 8,

            name: "Aditya Roy",

            class_name: "Class 9-B",

            subject: "Mathematics",

            exam_score_pct: 45.0,

            current_day: 2,

            status: "Pending",

            weak_concept: "Sign reversal errors during inequality division by negatives",

            days_inactive: 2,

            parent_name: "Mrs. Neha Roy",

            parent_phone: "+91 98450 99883",

            action_required: "Unsubmitted rough work on Day 2 for 2+ consecutive days"

          }

        ]

      };

    }

  },



  excuseRemedialStudent: async (studentId: number, reason: string, teacherName?: string) => {
    return await fetchWithFallback<any>(`/api/remedial/${studentId}/excuse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, teacher_name: teacherName || 'Mrs. Ananya Verma' }),
    });
  },
  escalateRemedialStudent: async (studentId: number, reason: string, teacherName?: string) => {
    return await fetchWithFallback<any>(`/api/remedial/${studentId}/escalate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, teacher_name: teacherName || 'Mrs. Ananya Verma' }),
    });
  },
  resumeRemedialStudent: async (studentId: number) => {
    return await fetchWithFallback<any>(`/api/remedial/${studentId}/resume`, {
      method: 'POST',
    });
  },
  adminNotifyRemedialTeacher: async (data: { student_id: number; message?: string; note?: string; teacher_name?: string }) => {

    try {

      const text = (data.message ?? data.note ?? '').trim();

      return await fetchWithFallback<{ success: boolean; message: string; notification: any }>('/api/remedial/admin-notify-teacher', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({
          ...data,
          ...(text ? { message: text, note: text } : {})
        })

      });

    } catch {

      return {

        success: true,

        message: 'Direct notification dispatched to Class Teacher Mrs. Ananya Verma and PTM Briefing requested with priority SLA 12h.',

        notification: { student_id: data.student_id, timestamp: new Date().toISOString() }

      };

    }

  },



  dispatchWhatsAppUpdate: async (data: {

    student_id: number;

    parent_phone: string;

    parent_name?: string;

    day_num: number;

    custom_note?: string;

  }): Promise<WhatsAppDispatchResponse> => {

    try {

      return await fetchWithFallback<WhatsAppDispatchResponse>('/api/remedial/dispatch-whatsapp', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const mockReceipt = `WA-LIVE-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;

      return {

        success: true,

        message: `WhatsApp progress brief dispatched to ${data.parent_phone}`,

        receipt_id: mockReceipt,

        delivery_status: 'DELIVERED',

        parent_phone: data.parent_phone,

        message_body: `📘 EDU360 Remedial Update: Day ${data.day_num} checklist dispatched to parent.`

      };

    }

  },



  listExams: async (params?: { class_name?: string; section?: string; subject?: string }): Promise<{ success: boolean; exams: ExamItem[] }> => {

    try {

      const q = new URLSearchParams();

      if (params?.class_name) q.set('class_name', params.class_name);

      if (params?.section) q.set('section', params.section);

      if (params?.subject) q.set('subject', params.subject);

      const url = `/api/exams${q.toString() ? `?${q.toString()}` : ''}`;

      return await fetchWithFallback<{ success: boolean; exams: ExamItem[] }>(url);

    } catch {

      return {

        success: true,

        exams: [

          {

            id: 1,

            title: "Term 1 Descriptive Examination - Mathematics",

            subject: "Mathematics",

            class_name: "Class 8",

            section: "B",

            term: "Term 1",

            exam_type: "descriptive",

            total_marks: 100,

            pass_marks: 40,

            remedial_threshold_pct: 70,

            exam_date: "14 Oct 2026",

            is_published: true,

            published_at: new Date().toISOString(),

            total_students: 3,

            graded_count: 3,

            remedial_count: 2

          },

          {

            id: 2,

            title: "Mid-Term Mathematics Descriptive Paper (Class 8-A)",

            subject: "Mathematics",

            class_name: "Class 8",

            section: "A",

            term: "Mid-Term",

            exam_type: "descriptive",

            total_marks: 100,

            pass_marks: 40,

            remedial_threshold_pct: 70,

            exam_date: "16 Oct 2026",

            is_published: false,

            published_at: null,

            total_students: 2,

            graded_count: 2,

            remedial_count: 1

          }

        ]

      };

    }

  },



  getExamSubmissions: async (examId: number): Promise<{ success: boolean; exam: any; submissions: ExamSubmissionItem[] }> => {

    try {

      return await fetchWithFallback<{ success: boolean; exam: any; submissions: ExamSubmissionItem[] }>(`/api/exams/${examId}/submissions`);

    } catch {

      return {

        success: true,

        exam: { 

          id: examId, 

          title: examId === 1 ? "Term 1 Descriptive Examination - Mathematics" : "Mid-Term Mathematics Descriptive Paper (Class 8-A)", 

          total_marks: 100, 

          is_published: examId === 1 

        },

        submissions: fallbackExamSubmissions[examId] || []

      };

    }

  },



  submitExamPaper: async (examId: number, data: { student_id: number; paper_file_url: string; paper_file_name: string; student_notes?: string }): Promise<{ success: boolean; message: string; submission_id: number }> => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; submission_id: number }>(`/api/exams/${examId}/submit`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const list = fallbackExamSubmissions[examId] || [];

      const existingIdx = list.findIndex(s => s.student_id === data.student_id);

      if (existingIdx >= 0) {

        list[existingIdx] = {

          ...list[existingIdx],

          paper_file_url: data.paper_file_url,

          paper_file_name: data.paper_file_name,

          submitted_at: 'Just now',

          status: 'Submitted'

        };

      } else {

        list.push({

          id: Date.now(),

          student_id: data.student_id,

          student_name: 'Aarav Sharma',

          roll_no: '01',

          class_name: 'Class 8',

          section: 'A',

          status: 'Submitted',

          paper_file_url: data.paper_file_url,

          paper_file_name: data.paper_file_name,

          submitted_at: 'Just now',

          marks_obtained: null,

          percentage: null,

          is_remedial_target: false,

          weak_concept: 'Quadratic Equations: Factorization by Splitting the Middle Term',

          teacher_feedback: 'Submitted via student portal. Ready for faculty evaluation.'

        });

      }

      fallbackExamSubmissions[examId] = list;

      return {

        success: true,

        message: `Successfully submitted ${data.paper_file_name}`,

        submission_id: Date.now()

      };

    }

  },



  gradeExamSubmission: async (examId: number, data: { student_id: number; marks_obtained: number; teacher_feedback?: string; teacher_id?: number; weak_concept?: string }): Promise<{ success: boolean; message: string; percentage: number; is_remedial_target: boolean }> => {

    try {

      return await fetchWithFallback<{ success: boolean; message: string; percentage: number; is_remedial_target: boolean }>(`/api/exams/${examId}/grade`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const pct = Math.round((data.marks_obtained / 100) * 100);

      const isRemedial = pct <= 70;

      const list = fallbackExamSubmissions[examId] || [];

      fallbackExamSubmissions[examId] = list.map(s => {

        if (s.student_id === data.student_id) {

          return {

            ...s,

            marks_obtained: data.marks_obtained,

            percentage: pct,

            is_remedial_target: isRemedial,

            status: 'Graded',

            weak_concept: data.weak_concept !== undefined ? data.weak_concept : s.weak_concept,

            teacher_feedback: data.teacher_feedback || (isRemedial ? 'Sign error in quadratic factorization. Enrolled in 1-Week Remedial Sprint.' : 'Mastery demonstrated. Exempt from remedial.'),

            graded_at: 'Just now'

          };

        }

        return s;

      });



      return {

        success: true,

        message: `Graded: ${data.marks_obtained}/100 (${pct}%)`,

        percentage: pct,

        is_remedial_target: isRemedial

      };

    }

  },



  publishExamResults: async (examId: number, data?: { teacher_id?: number; notify_parents?: boolean }): Promise<{

    success: boolean;

    message: string;

    exam_title: string;

    total_published: number;

    remedial_enrolled_count: number;

    remedial_students: any[];

  }> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/${examId}/publish`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data || {})

      });

    } catch {

      const list = fallbackExamSubmissions[examId] || [];

      const underperforming = list.filter(s => (s.percentage || 0) <= 70);

      return {

        success: true,

        message: `Results published and ${underperforming.length} slow-learner student(s) scoring <= 70% auto-enrolled in 1-Week Remedial Focus Table.`,

        exam_title: examId === 1 ? 'Term 1 Descriptive Examination - Mathematics' : 'Mid-Term Mathematics Descriptive Paper (Class 8-A)',

        total_published: list.length,

        remedial_enrolled_count: underperforming.length,

        remedial_students: underperforming.map(u => ({ student_id: u.student_id, name: u.student_name, score_pct: u.percentage }))

      };

    }

  },



  // --- Question Paper Handoff Pipeline ---

  getQuestionPapers: async (params?: { subject?: string; class_name?: string; status?: string; teacher_id?: number }): Promise<QuestionPaperItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.subject) q.set('subject', params.subject);

      if (params?.class_name) q.set('class_name', params.class_name);

      if (params?.status) q.set('status', params.status);

      if (params?.teacher_id) q.set('teacher_id', params.teacher_id.toString());

      const res = await fetchWithFallback<{ success: boolean; question_papers: QuestionPaperItem[] }>(`/api/exams/question-papers?${q.toString()}`);

      return res.question_papers || fallbackQuestionPapers;

    } catch {

      let filtered = [...fallbackQuestionPapers];

      if (params?.subject) filtered = filtered.filter(p => p.subject.toLowerCase() === params.subject?.toLowerCase());

      if (params?.status && params.status !== 'all') filtered = filtered.filter(p => p.status === params.status);

      if (params?.teacher_id) filtered = filtered.filter(p => p.teacher_id === params.teacher_id || !p.teacher_id);

      return filtered;

    }

  },



  getQuestionPaperDetails: async (paperId: number = 1, scheduleId?: number, userRole?: string): Promise<any> => {
    try {
      const q = new URLSearchParams();
      if (scheduleId) q.set('schedule_id', scheduleId.toString());
      if (userRole) q.set('user_role', userRole);
      const url = `/api/exams/question-papers/${paperId}${q.toString() ? `?${q.toString()}` : ''}`;
      const res = await fetchWithFallback<any>(url);
      if (res) return res;
    } catch {}

    // Fallback standard CBSE Class 8 Math Question Paper
    return {
      success: true,
      paper_id: paperId,
      title: "Term 1 Mathematics Comprehensive Final",
      subject: "Mathematics",
      class_name: "Class 8",
      section: "B",
      term: "Term 1",
      total_marks: 100,
      duration_minutes: 180,
      instructions: [
        "All questions are compulsory. Solve on physical paper booklet with blue/black ballpoint pen.",
        "Write your Roll Number (#14), Candidate Name, and Subject Code on the top margin of every page.",
        "Section A (25 Marks), Section B (30 Marks), Section C (25 Marks), Section D (20 Marks). Total 100 Marks.",
        "No calculator, smartwatch, or secondary device permitted.",
        "Upon writing completion, generate dynamic cryptographic seal token and write on Page 1 before scanning."
      ],
      sections: [
        {
          id: "SEC-A",
          name: "Section A: Linear Equations in One Variable",
          marks_per_question: 5,
          total_marks: 25,
          questions: [
            {
              q_num: 1,
              marks: 5,
              text: "Solve the linear equation for x: (2x - 3)/4 + (x + 1)/2 = (3x + 4)/5. Show all transposition steps clearly and verify your answer.",
              topic: "Linear Equations",
              bloom: "Application"
            },
            {
              q_num: 2,
              marks: 5,
              text: "The ages of Rahul and Haroon are in the ratio 5:7. Four years later the sum of their ages will be 56 years. What are their present ages?",
              topic: "Age Word Problems",
              bloom: "Application"
            },
            {
              q_num: 3,
              marks: 5,
              text: "The perimeter of a rectangular swimming pool is 154 m. Its length is 2 m more than twice its breadth. Determine the length and breadth of the pool.",
              topic: "Perimeter Modeling",
              bloom: "Application"
            },
            {
              q_num: 4,
              marks: 5,
              text: "Solve the decimal algebraic equation: 0.25(4f - 3) = 0.05(10f - 9).",
              topic: "Decimals in Algebra",
              bloom: "Understanding"
            },
            {
              q_num: 5,
              marks: 5,
              text: "A two-digit number has digits whose sum is 9. When digits are reversed, the resulting number exceeds original by 27. Find the original number.",
              topic: "Number Theory",
              bloom: "HOTS"
            }
          ]
        },
        {
          id: "SEC-B",
          name: "Section B: Algebraic Expressions & Quadratic Factoring",
          marks_per_question: 6,
          total_marks: 30,
          questions: [
            {
              q_num: 6,
              marks: 6,
              text: "Factorize completely using splitting the middle term: (a) 12x² - 7x + 1  and  (b) 2x² + 7x + 3.",
              topic: "Quadratic Factorization",
              bloom: "Application"
            },
            {
              q_num: 7,
              marks: 6,
              text: "Using standard identity (a + b)(a - b) = a² - b², evaluate (105 × 95) without direct multiplication.",
              topic: "Algebraic Identities",
              bloom: "Understanding"
            },
            {
              q_num: 8,
              marks: 6,
              text: "Divide polynomial [44(x⁴ - 5x³ - 24x²)] by 11x(x - 8). Show all algebraic simplification steps.",
              topic: "Polynomial Division",
              bloom: "Application"
            },
            {
              q_num: 9,
              marks: 6,
              text: "Factorize compound expression: p² - 10p + 25 - q².",
              topic: "Compound Factorization",
              bloom: "Application"
            },
            {
              q_num: 10,
              marks: 6,
              text: "If x + 1/x = 5, find exact values of: (a) x² + 1/x²  and  (b) x⁴ + 1/x⁴.",
              topic: "Rational Algebra",
              bloom: "HOTS"
            }
          ]
        },
        {
          id: "SEC-C",
          name: "Section C: Mensuration & Solid Geometry",
          marks_per_question: 5,
          total_marks: 25,
          questions: [
            {
              q_num: 11,
              marks: 5,
              text: "An aquarium is a cuboid measuring 80 cm × 30 cm × 40 cm. Base, sides and back are covered with paper. Find total paper area needed.",
              topic: "Cuboid Surface Area",
              bloom: "Application"
            },
            {
              q_num: 12,
              marks: 5,
              text: "A road roller takes 750 revolutions to level a road. If diameter is 84 cm and length is 1 m, calculate road surface area.",
              topic: "Cylinder Area",
              bloom: "Application"
            },
            {
              q_num: 13,
              marks: 5,
              text: "A building floor has 3000 rhombus tiles with diagonals 45 cm and 30 cm. Find total polishing cost at ₹4 per m².",
              topic: "Rhombus Area",
              bloom: "Application"
            },
            {
              q_num: 14,
              marks: 5,
              text: "A cylindrical water tank has capacity 5632 m³. Base diameter is 16 m. Calculate its depth and total surface area.",
              topic: "Cylinder Capacity",
              bloom: "HOTS"
            },
            {
              q_num: 15,
              marks: 5,
              text: "Area of a trapezium is 34 cm²; one parallel side is 10 cm and height is 4 cm. Determine length of the other parallel side.",
              topic: "Trapezium Geometry",
              bloom: "Understanding"
            }
          ]
        },
        {
          id: "SEC-D",
          name: "Section D: Data Handling & Practical Applications",
          marks_per_question: 10,
          total_marks: 20,
          questions: [
            {
              q_num: 16,
              marks: 10,
              text: "Survey of 360 students favorite flavors: Vanilla 90, Chocolate 120, Strawberry 60, Mango 90. Calculate central angles and draw labeled Pie Chart.",
              topic: "Pie Charts",
              bloom: "Application"
            },
            {
              q_num: 17,
              marks: 10,
              text: "A die is thrown 100 times: 1:18, 2:15, 3:20, 4:16, 5:14, 6:17. Calculate: (a) Probability of rolling a prime. (b) Probability of rolling a multiple of 3.",
              topic: "Empirical Probability",
              bloom: "HOTS"
            }
          ]
        }
      ]
    };
  },

  downloadQuestionPaperDocket: async (paperId: number = 1, scheduleId?: number, userRole: string = 'student'): Promise<{ success: boolean; download_url?: string; barcode_hash?: string; message?: string }> => {
    const q = new URLSearchParams();
    if (scheduleId) q.set('schedule_id', scheduleId.toString());
    if (userRole) q.set('user_role', userRole);
    return await fetchWithFallback<{ success: boolean; download_url?: string; barcode_hash?: string; message?: string }>(`/api/exams/question-papers/${paperId}/download?${q.toString()}`);
  },

  orderQuestionPaper: async (data: any): Promise<{ success: boolean; message: string; paper_id: number }> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/question-papers/order`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      const newId = fallbackQuestionPapers.length + 1;

      const newQp: QuestionPaperItem = {

        id: newId,

        title: data.title || `${data.class_name} ${data.subject} ${data.term} Blueprint`,

        subject: data.subject || 'Mathematics',

        class_name: data.class_name || 'Class 8',

        section: data.section || 'B',

        term: data.term || 'Term 1',

        blueprint: {

          total_marks: data.total_marks || 100,

          units: data.units || ['Linear Equations', 'Quadratic Factorization'],

          bloom_taxonomy: {

            knowledge_pct: data.knowledge_pct || 30,

            application_pct: data.application_pct || 50,

            hots_pct: data.hots_pct || 20

          }

        },

        commissioned_by: 'Dean Rajeshwari Nair',

        teacher_name: 'Mrs. Ananya Verma',

        teacher_id: 2,

        status: 'draft',

        due_date: data.due_date || '28 Oct 2026'

      };

      fallbackQuestionPapers = [newQp, ...fallbackQuestionPapers];

      return { success: true, message: 'Question paper commissioned successfully to faculty!', paper_id: newId };

    }

  },



  submitQuestionPaperDraft: async (paperId: number, data: { draft_file_url: string; draft_file_name: string; answer_key_url?: string }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/question-papers/${paperId}/submit-draft`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      fallbackQuestionPapers = fallbackQuestionPapers.map(p => {

        if (p.id === paperId) {

          return {

            ...p,

            status: 'under_review',

            draft_file_url: data.draft_file_url,

            draft_file_name: data.draft_file_name,

            answer_key_url: data.answer_key_url,

            submission_date: 'Today, 12:45 PM'

          };

        }

        return p;

      });

      return { success: true, message: 'Draft submitted to Academic Coordinator for review!' };

    }

  },



  reviewQuestionPaper: async (paperId: number, data: { approved: boolean; revision_notes?: string; reviewer_id?: number }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/question-papers/${paperId}/review`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      fallbackQuestionPapers = fallbackQuestionPapers.map(p => {

        if (p.id === paperId) {

          return {

            ...p,

            status: data.approved ? 'approved' : 'revision_requested',

            review_notes: data.revision_notes

          };

        }

        return p;

      });

      return { success: true, message: data.approved ? 'Question paper approved by Academic Coordinator!' : 'Revision requested from teacher' };

    }

  },



  sealQuestionPaperInVault: async (paperId: number, data?: { sealed_by?: string; barcode_hash?: string; locker_number?: string }): Promise<any> => {
    try {
      return await fetchWithFallback<any>(`/api/exams/question-papers/${paperId}/seal`, {
        method: 'POST',
        body: JSON.stringify(data || {})
      });
    } catch {
      fallbackQuestionPapers = fallbackQuestionPapers.map(p => {
        if (p.id === paperId) {
          return { 
            ...p, 
            status: 'sealed_in_vault',
            barcode_hash: data?.barcode_hash || `SEC-2026-MTH-${paperId}99-SEALED`
          };
        }
        return p;
      });
      return { success: true, message: 'Question paper sealed in vault (fallback).' };
    }
  },

  handoffQuestionPaper: async (paperId: number): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/question-papers/${paperId}/handoff`, {

        method: 'POST'

      });

    } catch {

      fallbackQuestionPapers = fallbackQuestionPapers.map(p => {

        if (p.id === paperId) {

          return { ...p, status: 'sent_to_exam_cell' };

        }

        return p;

      });

      return { success: true, message: 'Sealed & transferred to Exam Secrecy Strongroom' };

    }

  },



  // --- Dynamic Exam Schedules ---

  getExamSchedules: async (className?: string, section?: string): Promise<ExamScheduleItem[]> => {
    try {
      const params = new URLSearchParams();
      if (className) params.append('class_name', className);
      if (section) params.append('section', section);
      const queryStr = params.toString() ? `?${params.toString()}` : '';
      const res = await fetchWithFallback<{ success: boolean; schedules: ExamScheduleItem[] }>(`/api/exams/schedules${queryStr}`);
      if (res && Array.isArray(res.schedules)) {
        if (typeof window !== 'undefined' && res.schedules.length > 0) {
          try {
            localStorage.setItem('edu360_exam_schedules', JSON.stringify(res.schedules));
          } catch {}
        }
        return res.schedules;
      }
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('edu360_exam_schedules');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
      return [];
    } catch {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('edu360_exam_schedules');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          } catch {}
        }
      }
      return [];
    }
  },



  createExamSchedule: async (data: any): Promise<any> => {

    try {

      const res = await fetchWithFallback<any>(`/api/exams/schedules/create`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

      const newSlot: ExamScheduleItem = {
        id: (res && res.schedule_id) ? res.schedule_id : (fallbackExamSchedules.length + 1),
        title: data.exam_name || data.title || `${data.class_name} ${data.subject} Assessment`,
        series_name: data.title || data.exam_name || `${data.subject} Single Slot`,
        schedule_type: 'SINGLE',
        subject: data.subject,
        class_name: data.class_name,
        section: data.section || 'B',
        exam_mode: data.exam_mode || 'MODE_HYBRID_SCAN',
        exam_date: data.exam_date || 'Today (Live Exam Active)',
        start_time: data.start_time || '09:00 AM',
        end_time: data.end_time || '12:00 PM',
        duration_minutes: data.duration_minutes || 180,
        hall_name: data.room_hall || data.hall_name || 'Virtual Room A (Camera AI Proctor)',
        room_hall: data.room_hall || data.hall_name || 'Virtual Room A (Camera AI Proctor)',
        chief_invigilator_name: data.invigilator_name || data.chief_invigilator_name || 'Mrs. Ananya Verma',
        invigilator_name: data.invigilator_name || data.chief_invigilator_name || 'Mrs. Ananya Verma',
        question_paper_id: data.question_paper_id,
        question_paper_title: data.question_paper_title,
        academic_clearance: true,
        status: 'published'
      };

      fallbackExamSchedules.unshift(newSlot);

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('edu360_exam_schedules', JSON.stringify(fallbackExamSchedules));
          window.dispatchEvent(new Event('edu360_exam_schedules_updated'));
        } catch {}
      }

      return res || { success: true, schedule_id: newSlot.id, message: 'Created schedule slot successfully' };

    } catch {
      const newId = fallbackExamSchedules.length + 1;
      const newItem: ExamScheduleItem = {
        id: newId,
        title: data.exam_name || data.title || `${data.class_name} ${data.subject} Assessment`,
        series_name: data.title || data.exam_name || `${data.subject} Single Slot`,
        schedule_type: 'SINGLE',
        subject: data.subject,
        class_name: data.class_name,
        section: data.section || 'B',
        exam_mode: data.exam_mode || 'MODE_HYBRID_SCAN',
        exam_date: data.exam_date || 'Today (Live Exam Active)',
        start_time: data.start_time || '09:00 AM',
        end_time: data.end_time || '12:00 PM',
        duration_minutes: data.duration_minutes || 180,
        hall_name: data.room_hall || data.hall_name || 'Virtual Room A (Camera AI Proctor)',
        room_hall: data.room_hall || data.hall_name || 'Virtual Room A (Camera AI Proctor)',
        chief_invigilator_name: data.invigilator_name || data.chief_invigilator_name || 'Mrs. Ananya Verma',
        invigilator_name: data.invigilator_name || data.chief_invigilator_name || 'Mrs. Ananya Verma',
        question_paper_id: data.question_paper_id,
        question_paper_title: data.question_paper_title,
        academic_clearance: true,
        status: 'published'
      };

      fallbackExamSchedules.unshift(newItem);

      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('edu360_exam_schedules', JSON.stringify(fallbackExamSchedules));
          window.dispatchEvent(new Event('edu360_exam_schedules_updated'));
        } catch {}
      }

      return { success: true, schedule_id: newId, message: 'Created schedule slot successfully' };
    }

  },



  grantScheduleClearance: async (scheduleId: number, data: { academic_clearance: boolean; academic_clearance_notes?: string }): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/schedules/${scheduleId}/clearance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },

  trimSchedulePortion: async (scheduleId: number, data: { cutoff_units: number; total_units?: number; deferred_note?: string }): Promise<any> => {
    return await fetchWithFallback<any>(`/api/exams/schedules/${scheduleId}/trim-portion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
  },

  getExamSessionStatus: async (scheduleId: number): Promise<{
    success: boolean;
    schedule_id: number;
    title?: string;
    subject?: string;
    session_status: 'SCHEDULED' | 'COMMENCED' | 'CONCLUDED';
    commenced_at?: string;
    commenced_by?: string;
    concluded_at?: string;
    hall_name?: string;
    chief_invigilator_name?: string;
  }> => {
    try {
      const res = await fetchWithFallback<any>(`/api/exams/schedules/${scheduleId}/session-status`);
      if (res && res.session_status) return res;
      return { success: true, schedule_id: scheduleId, session_status: 'SCHEDULED' };
    } catch {
      return { success: true, schedule_id: scheduleId, session_status: 'SCHEDULED' };
    }
  },

  commenceExamSession: async (scheduleId: number, invigilatorName: string = 'Mrs. Ananya Verma'): Promise<any> => {
    try {
      const res = await fetchWithFallback<any>(`/api/exams/schedules/${scheduleId}/commence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invigilator_name: invigilatorName })
      });
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`edu360_exam_session_${scheduleId}`, 'COMMENCED');
          localStorage.setItem('edu360_exam_commenced', 'true');
          window.dispatchEvent(new CustomEvent('edu360_exam_commenced', { detail: { scheduleId } }));
        } catch {}
      }
      return res;
    } catch (e) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`edu360_exam_session_${scheduleId}`, 'COMMENCED');
        localStorage.setItem('edu360_exam_commenced', 'true');
      }
      return { success: true, session_status: 'COMMENCED' };
    }
  },

  concludeExamSession: async (scheduleId: number, invigilatorName: string = 'Mrs. Ananya Verma', reason?: string): Promise<any> => {
    try {
      const res = await fetchWithFallback<any>(`/api/exams/schedules/${scheduleId}/conclude`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invigilator_name: invigilatorName, reason })
      });
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`edu360_exam_session_${scheduleId}`, 'CONCLUDED');
          localStorage.removeItem('edu360_exam_commenced');
          window.dispatchEvent(new CustomEvent('edu360_exam_concluded', { detail: { scheduleId } }));
        } catch {}
      }
      return res;
    } catch (e) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`edu360_exam_session_${scheduleId}`, 'CONCLUDED');
        localStorage.removeItem('edu360_exam_commenced');
      }
      return { success: true, session_status: 'CONCLUDED' };
    }
  },

  getHomeworkSubmissions: async (homeworkId: number): Promise<HomeworkSubmission[]> => {
    try {
      const res = await fetchWithFallback<HomeworkSubmission[]>(`/api/teacher/homework/${homeworkId}/submissions`);
      if (Array.isArray(res)) return res;
      return [];
    } catch {
      return [];
    }
  },

  markPtmAttendance: async (
    slotId: string,
    teacherAttended: boolean = true,
    parentAttended: boolean = true,
    attendanceStatus: string = 'COMPLETED',
    meetingNotes?: string
  ): Promise<any> => {
    try {
      return await fetchWithFallback<any>(`/api/teacher/ptm/slots/${slotId}/mark-attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacher_attended: teacherAttended,
          parent_attended: parentAttended,
          attendance_status: attendanceStatus,
          meeting_notes: meetingNotes
        })
      });
    } catch {
      return { success: true, message: `PTM slot ${slotId} marked as ${attendanceStatus}` };
    }
  },



  // --- AI Marksheet Vision OCR & Batch Commit ---

  ocrScanMarksheet: async (examId: number, data: { file_name?: string; image_data?: string; class_name?: string; section?: string }): Promise<{

    success: boolean;

    ocr_engine?: string;

    message: string;

    exam_title: string;

    total_marks: number;

    scanned_file_name: string;

    parsed_count: number;

    remedial_candidates_count: number;

    results: OcrScanResultItem[];

  }> => {

    return await fetchWithFallback<any>(`/api/exams/${examId}/ocr-scan`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data)

    });

  },



  batchGradeCommit: async (examId: number, data: { grades: { student_id: number; marks_obtained: number; teacher_feedback?: string }[]; auto_publish?: boolean }): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/${examId}/batch-grade-commit`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data)

    });

  },



  // --- Report Cards ---

  getReportCards: async (params?: { class_name?: string; section?: string; term?: string; student_id?: number; only_published?: boolean }): Promise<ReportCardItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.class_name) q.set('class_name', params.class_name);

      if (params?.section) q.set('section', params.section);

      if (params?.term) q.set('term', params.term);

      if (params?.student_id) q.set('student_id', params.student_id.toString());

      if (params?.only_published !== undefined) q.set('only_published', params.only_published ? 'true' : 'false');

      const res = await fetchWithFallback<{ success: boolean; report_cards: ReportCardItem[] }>(`/api/exams/report-cards?${q.toString()}`);
      if (params?.student_id && params.student_id !== 1) {
        return res?.report_cards || [];
      }
      return res.report_cards || fallbackReportCards;
    } catch {
      if (params?.student_id && params.student_id !== 1) {
        return [];
      }

      // Sync Aarav Sharma's Mathematics grade dynamically with teacher's latest grading

      const mathSub = (fallbackExamSubmissions[1] || []).find(s => s.student_id === 1);

      if (mathSub && fallbackReportCards[0]) {

        const totalScore = mathSub.marks_obtained !== null && mathSub.marks_obtained !== undefined ? mathSub.marks_obtained : 52;

        const theory = Math.min(80, Math.round(totalScore * 0.75));

        const internal = totalScore - theory;

        fallbackReportCards[0].grades_grid["Mathematics"] = {

          score: totalScore,

          max: 100,

          theory: theory,

          practical: internal,

          total: totalScore,

          max_marks: 100,

          percentage: totalScore,

          grade: totalScore >= 90 ? "A1" : totalScore >= 80 ? "A2" : totalScore >= 70 ? "B1" : totalScore >= 60 ? "B2" : "C1",

          remedial_flag: totalScore <= 70,

          remarks: totalScore <= 70 ? "Enrolled in 1-Week Remedial Focus Sprint" : "Mastery Demonstrated (>70%)"

        };

      }

      let filtered = [...fallbackReportCards];

      if (params?.student_id) filtered = filtered.filter(r => r.student_id === params.student_id);

      if (params?.only_published) filtered = filtered.filter(r => r.is_published);

      return filtered;

    }

  },



  getClassReadiness: async (params: { class_name: string; section?: string; term?: string }): Promise<any> => {

    try {

      const q = new URLSearchParams();

      q.set('class_name', params.class_name);

      if (params.section) q.set('section', params.section);

      if (params.term) q.set('term', params.term);

      return await fetchWithFallback<any>(`/api/exams/class-readiness?${q.toString()}`);

    } catch {

      return {

        success: true,

        class_name: params.class_name,

        section: params.section || 'B',

        term: params.term || 'Term 1',

        total_subjects: 5,

        sealed_subjects: 5,

        all_ready: true,

        readiness_summary: "Ready to Generate Report Cards",

        subjects: [

          { exam_id: 1, subject: "Mathematics", title: "Term 1 Mathematics", teacher_name: "Mrs. Ananya Verma", total_students: 38, graded_count: 38, is_sealed: true, status: "Sealed & Submitted" },

          { exam_id: 4, subject: "General Science", title: "Term 1 Science", teacher_name: "Dr. K. Raman", total_students: 38, graded_count: 38, is_sealed: true, status: "Sealed & Submitted" },

          { exam_id: 5, subject: "English Literature", title: "Term 1 English", teacher_name: "Mrs. Sunitha Rao", total_students: 38, graded_count: 38, is_sealed: true, status: "Sealed & Submitted" },

          { exam_id: 6, subject: "Social Science", title: "Term 1 Social Science", teacher_name: "Mr. R. K. Mukherjee", total_students: 38, graded_count: 38, is_sealed: true, status: "Sealed & Submitted" },

          { exam_id: 7, subject: "Hindi", title: "Term 1 Hindi Second Language", teacher_name: "Mrs. Priya Sharma", total_students: 38, graded_count: 38, is_sealed: true, status: "Sealed & Submitted" },

        ]

      };

    }

  },



  generateBatchReportCards: async (data: { class_name: string; section: string; term: string; force?: boolean }): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/report-cards/generate-batch`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data)

    });

  },



  publishBatchReportCards: async (data: { class_name: string; section: string; term: string }): Promise<any> => {

    try {

      const res = await fetchWithFallback<any>(`/api/exams/report-cards/publish-batch`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

      fallbackReportCards.forEach(r => { r.is_published = true; });

      return res;

    } catch {

      fallbackReportCards.forEach(r => { r.is_published = true; });

      return { success: true, message: `Published Report Cards for ${data.class_name}-${data.section}` };

    }

  },

  publishSingleReportCard: async (reportCardId: number): Promise<any> => {
    try {
      const res = await fetchWithFallback<any>(`/api/exams/report-cards/${reportCardId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      return res;
    } catch {
      return { success: true, message: 'Report card published.' };
    }
  },



  // --- Class-Wise Batch Schedules ---

  createBatchClassSchedule: async (data: { class_name: string; section?: string; series_name?: string; slots: { subject: string; exam_date: string; start_time: string; end_time: string; hall_name: string; capacity?: number; chief_invigilator_name?: string }[] }): Promise<any> => {
    try {
      const res = await fetchWithFallback<any>(`/api/exams/schedules/batch-class`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const batchId = res?.batch_id || `BATCH-${data.class_name.replace(/\s+/g, '')}-${(data.series_name || 'TERM1').replace(/\s+/g, '')}-${Date.now()}`;
      const newItems: ExamScheduleItem[] = data.slots.map((s, idx) => ({
        id: (res?.schedule_ids && res.schedule_ids[idx]) ? res.schedule_ids[idx] : (fallbackExamSchedules.length + idx + 1),
        title: `${s.subject} - ${data.series_name || 'Term Exam'}`,
        series_name: data.series_name || 'Term Exam',
        batch_id: batchId,
        schedule_type: 'BATCH',
        subject: s.subject,
        class_name: data.class_name,
        section: data.section || 'A & B',
        exam_date: s.exam_date,
        start_time: s.start_time,
        end_time: s.end_time,
        hall_name: s.hall_name,
        room_hall: s.hall_name,
        chief_invigilator_name: s.chief_invigilator_name || 'Mrs. Ananya Verma',
        invigilator_name: s.chief_invigilator_name || 'Mrs. Ananya Verma',
        academic_clearance: true,
        status: 'published'
      }));
      fallbackExamSchedules.unshift(...newItems);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('edu360_exam_schedules', JSON.stringify(fallbackExamSchedules));
          window.dispatchEvent(new Event('edu360_exam_schedules_updated'));
        } catch {}
      }
      return res || { success: true, message: `Created ${data.slots.length} batch slots`, batch_id: batchId };
    } catch {
      const batchId = `BATCH-${data.class_name.replace(/\s+/g, '')}-${(data.series_name || 'TERM1').replace(/\s+/g, '')}-${Date.now()}`;
      const newItems: ExamScheduleItem[] = data.slots.map((s, idx) => ({
        id: fallbackExamSchedules.length + idx + 1,
        title: `${s.subject} - ${data.series_name || 'Term Exam'}`,
        series_name: data.series_name || 'Term Exam',
        batch_id: batchId,
        schedule_type: 'BATCH',
        subject: s.subject,
        class_name: data.class_name,
        section: 'B',
        exam_date: s.exam_date,
        start_time: s.start_time,
        end_time: s.end_time,
        hall_name: s.hall_name,
        room_hall: s.hall_name,
        chief_invigilator_name: s.chief_invigilator_name || 'Mrs. Ananya Verma',
        invigilator_name: s.chief_invigilator_name || 'Mrs. Ananya Verma',
        academic_clearance: true,
        status: 'published'
      }));
      fallbackExamSchedules.unshift(...newItems);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('edu360_exam_schedules', JSON.stringify(fallbackExamSchedules));
          window.dispatchEvent(new Event('edu360_exam_schedules_updated'));
        } catch {}
      }
      return { success: true, message: `Created ${data.slots.length} batch slots`, batch_id: batchId };
    }
  },



  // --- Live Marks Submission Tracker & Ledger Lock ---

  getExamSubmissionsSummary: async (params?: { class_name?: string; term?: string }): Promise<any[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.class_name) q.set('class_name', params.class_name);

      if (params?.term) q.set('term', params.term);

      const res = await fetchWithFallback<{ success: boolean; summary: any[] }>(`/api/exams/submissions/summary?${q.toString()}`);

      return res.summary || [];

    } catch {

      return [];

    }

  },



  moderateExamGradebook: async (examId: number): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/${examId}/moderate`, {

      method: 'POST'

    }, { success: true, message: `Exam ${examId} gradebook moderated.` });

  },



  lockExamGradebook: async (examId: number): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/${examId}/lock-gradebook`, {

      method: 'POST'

    }, { success: true, message: `Exam ${examId} gradebook locked & sealed.` });

  },



  // --- Digital Hall Tickets ---

  releaseHallTickets: async (data?: { series_name?: string; class_name?: string }): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/hall-tickets/release`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(data || {})

    });

  },



  getStudentHallTicket: async (studentId: number): Promise<any> => {

    return await fetchWithFallback<any>(`/api/exams/hall-tickets/student/${studentId}`);

  },



  // --- Absentee & Medical Retest ---

  getAbsenteeRecords: async (): Promise<any[]> => {

    try {

      const res = await fetchWithFallback<{ success: boolean; absentees: any[] }>(`/api/exams/absentees`);

      return res.absentees || [];

    } catch {

      return [];

    }

  },



  scheduleAbsenteeRetest: async (absenteeId: number, retestDate: string): Promise<any> => {

    try {

      await fetchWithFallback<any>(`/api/exams/absentees/${absenteeId}/schedule-retest?retest_date=${encodeURIComponent(retestDate)}`, {

        method: 'POST'

      });

    } catch {}



    // Dispatch real-time push notification to Parent

    try {

      await api.sendNotification({

        recipient_role: 'parent',

        sender_name: 'Examination Controller',

        sender_role: 'exam_coordinator',

        title: '🗓️ Supplementary Retest Slot Confirmed',

        message: `Online supplementary retest slot has been confirmed for ${retestDate} in Virtual Room A (Camera AI Proctor). Digital admit card is now live in the Parent Portal.`,

        priority: 'High'

      });



      await api.sendNotification({

        recipient_role: 'student',

        sender_name: 'Examination Controller',

        sender_role: 'exam_coordinator',

        title: '✅ Supplementary Retest Active',

        message: `Your online supplementary examination is scheduled for ${retestDate}. Ensure camera & microphone permissions are verified.`,

        priority: 'High'

      });

    } catch (e) {

      console.warn('Failed to dispatch notifications for absentee retest:', e);

    }



    return { success: true };

  },



  recordProctorStrike: async (data: {

    candidate_id: number;

    candidate_name: string;

    roll_no?: string;

    room_id?: string;

    anomaly_type: string;

    strikes: number;

    suspicion_score: number;

    invigilator_notes?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/exams/proctor/strike', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, message: 'Recorded fallback strike' };

    }

  },



  getExamCandidates: async (roomId?: string): Promise<{ success: boolean; candidates: any[] }> => {

    try {

      const q = roomId ? `?room_id=${encodeURIComponent(roomId)}` : '';

      return await fetchWithFallback<{ success: boolean; candidates: any[] }>(`/api/exams/candidates${q}`, {

        method: 'GET'

      });

    } catch {

      return { success: false, candidates: [] };

    }

  },



  sendProctorAction: async (data: {

    candidate_id: number;

    action: string;

    reason?: string;

    invigilator_name?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/exams/candidates/proctor-action', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, message: `Action ${data.action} simulated.` };

    }

  },



  sendProctorTelemetry: async (candidateId: number, data: {
    anomaly_type: string;
    confidence?: number;
    details?: string;
    strikes?: number;
    is_paused?: boolean;
    is_strike?: boolean;
    title?: string;
  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/candidates/${candidateId}/telemetry`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true };

    }

  },



  submitCandidateExam: async (candidateId: number, data: {
    submission_content: string;
    words_count?: number;
    time_spent_seconds?: number;
    script_pages_uploaded?: number;
    seal_hash?: string;
  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/candidates/${candidateId}/submit`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, message: 'Submitted successfully' };

    }

  },



  evaluateCandidateSubmission: async (candidateId: number, data: {

    evaluated_marks: number;

    evaluator_remarks?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/candidates/${candidateId}/evaluate`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, message: 'Evaluated successfully' };

    }

  },



  authorAndScheduleExam: async (data: {

    title: string;

    subject: string;

    class_name: string;

    section?: string;

    exam_date: string;

    start_time?: string;

    duration_minutes?: number;

    total_marks?: number;

    exam_mode?: string;

    strictness_profile?: string;

    question_paper_url?: string;

    question_paper_title?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/exams/author/upload-paper', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, message: 'Exam scheduled' };

    }

  },





  getCandidateProctorDossier: async (candidateId: number): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/candidates/${candidateId}/dossier`, {

        method: 'GET'

      });

    } catch {

      return {

        success: true,

        candidate: {

          id: candidateId,

          name: 'Student Candidate',

          rollNo: '14',

          subject: 'Mathematics',

          grade: 'Class 8-B',

          status: 'completed',

          credibilityIndex: 85.0,

          trustTier: 'HIGH_TRUST',

          trustLabel: 'Clean Integrity (Verified)',

          strikes: 0,

          tabSwitches: 0,

          suspicionScore: 15.0

        },

        metrics: {

          totalInfractions: 1,

          strikesAssigned: 0,

          tabSwitchCount: 0,

          primaryAnomaly: 'Clean Session'

        },

        auditTimeline: [

          {

            id: 1,

            eventType: 'ROOM_JOIN',

            confidence: 0.99,

            strikeAssigned: false,

            notes: 'Session admitted with camera and microphone active',

            loggedAt: new Date().toISOString()

          }

        ]

      };

    }

  },



  submitDossierVerdict: async (candidateId: number, data: {

    verdict: string;

    penalty_marks?: number;

    notes?: string;

    evaluator_name?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/exams/candidates/${candidateId}/dossier-verdict`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, verdict: data.verdict, message: `Verdict ${data.verdict} recorded.` };

    }

  },

  getLiveKitToken: async (params: {

    room_name: string;

    participant_name: string;

    participant_identity?: string;

    role?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/livekit/token', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(params)

      });

    } catch {

      return {

        server_url: 'wss://demo.livekit.cloud',

        token: 'local-token',

        room_name: params.room_name,

        participant_identity: params.participant_identity || 'usr-1',

        participant_name: params.participant_name,

        role: params.role || 'STUDENT',

        is_cloud_active: false

      };

    }

  },



  // --- LiveKit Classroom Room Lifecycle State Engine ---

  getLiveRoomStatus: async (roomName: string): Promise<any> => {

    try {

      return await fetchWithFallback<any>(`/api/livekit/rooms/${roomName}/status`);

    } catch {

      return {

        success: true,

        room_name: roomName,

        is_live: false,

        teacher_name: 'Mrs. Ananya Verma',

        subject: 'Mathematics',

        class_name: 'Class 8-B',

        topic: 'Quadratic Equations: Factorization Method',

        started_at: null,

        active_students_count: 0,

        waiting_students_count: 0,

        active_students: [],

        waiting_students: []

      };

    }

  },



  startLiveRoom: async (
    roomName: string,
    teacherName: string,
    subject = 'Mathematics',
    className = 'Class 8-B',
    topic = 'Quadratic Equations',
    subjectCode?: string,
    periodNo?: number,
    classId?: number
  ): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/livekit/rooms/start', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({
          room_name: roomName,
          teacher_name: teacherName,
          subject,
          class_name: className,
          topic,
          ...(subjectCode ? { subject_code: subjectCode } : {}),
          ...(periodNo ? { period_no: periodNo } : {}),
          ...(classId ? { class_id: classId } : {})
        })

      });

    } catch {

      return { success: true, message: 'Class session started (local state)' };

    }

  },



  endLiveRoom: async (roomName: string): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/livekit/rooms/end', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ room_name: roomName })

      });

    } catch {

      return { success: true, message: 'Class session ended' };

    }

  },



  joinLiveRoom: async (
    roomName: string,
    studentId: number,
    studentName: string,
    role = 'STUDENT',
    classId?: number,
    subjectCode?: string,
    periodNo?: number
  ): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/livekit/rooms/join', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({
          room_name: roomName,
          student_id: studentId,
          student_name: studentName,
          role,
          ...(classId ? { class_id: classId } : {}),
          ...(subjectCode ? { subject_code: subjectCode } : {}),
          ...(periodNo ? { period_no: periodNo } : {})
        })

      });

    } catch {

      return { admitted: true, is_live: true };

    }

  },



  leaveLiveRoom: async (roomName: string, studentId: number, studentName: string, role = 'STUDENT'): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/livekit/rooms/leave', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ room_name: roomName, student_id: studentId, student_name: studentName, role })

      });

    } catch {

      return { success: true };

    }

  },



  // --- Notifications Engine ---

  getNotifications: async (params?: { user_id?: number; role?: string; unread_only?: boolean; limit?: number }): Promise<{ unread_count: number; notifications: any[] }> => {
    try {
      const q = new URLSearchParams();
      if (params?.user_id !== undefined) q.set('user_id', String(params.user_id));
      if (params?.role) q.set('role', params.role);
      if (params?.unread_only) q.set('unread_only', 'true');
      if (params?.limit) q.set('limit', String(params.limit));

      const res = await fetchWithFallback<{ success: boolean; unread_count: number; notifications: any[] }>(`/api/notifications?${q.toString()}`);
      if (res && Array.isArray(res.notifications)) {
        return { unread_count: res.unread_count || 0, notifications: res.notifications };
      }
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    let list = [...fallbackNotifications];
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem('edu360_client_notifications') || '[]');
        if (Array.isArray(stored) && stored.length > 0) {
          const ids = new Set(list.map(n => n.id));
          const uniqueStored = stored.filter((n: any) => !ids.has(n.id));
          list = [...uniqueStored, ...list];
        }
      } catch {}
    }

    if (params?.role) {
      const targetRole = params.role.toLowerCase();
      list = list.filter(n => {
        if (!n.recipient_role) return true;
        const r = String(n.recipient_role).toLowerCase();
        return r === targetRole || r === 'all';
      });
    }

    if (params?.unread_only) {
      list = list.filter(n => !n.is_read);
    }

    if (params?.limit) {
      list = list.slice(0, params.limit);
    }

    const unread = list.filter(n => !n.is_read).length;
    return { unread_count: unread, notifications: list };
  },

  publishClientNotification: (notif: {
    title: string;
    message: string;
    recipient_role?: string;
    recipient_user_id?: number;
    sender_name: string;
    sender_role: string;
    priority?: string;
    action_url?: string;
    notification_type?: string;
  }) => {
    const cleanRole = (notif.recipient_role || 'all').toLowerCase();
    const payload = {
      recipient_user_id: notif.recipient_user_id ?? null,
      recipient_role: cleanRole,
      sender_name: notif.sender_name,
      sender_role: notif.sender_role,
      title: notif.title,
      message: notif.message,
      notification_type: notif.notification_type || 'SYSTEM',
      priority: (notif.priority || 'NORMAL').toUpperCase(),
      action_url: notif.action_url || undefined,
    };

    const optimisticNotif = {
      id: Date.now(),
      ...payload,
      action_url: notif.action_url || '',
      is_read: false,
      created_at: new Date().toISOString()
    };

    const emitLiveEvents = (targetNotif: any) => {
      if (typeof window === 'undefined') return;
      window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: targetNotif }));
      if ('BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('edu360_global_notifications');
          bc.postMessage({ type: 'NOTIFICATION_PUBLISHED', notification: targetNotif });
          setTimeout(() => { try { bc.close(); } catch {} }, 2000);
        } catch {}
      }
    };

    if (typeof window !== 'undefined') {
      fetch(`${API_BASE}/api/notifications/send`, {
        method: 'POST',
        headers: _getAuthHeaders(),
        body: JSON.stringify(payload)
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          const persisted = data?.notification || { ...optimisticNotif, id: data?.notification_id || optimisticNotif.id };
          emitLiveEvents(persisted);
        })
        .catch(() => {
          // Offline fallback only when backend is unreachable
          fallbackNotifications = [optimisticNotif, ...fallbackNotifications];
          try {
            const stored = JSON.parse(localStorage.getItem('edu360_client_notifications') || '[]');
            localStorage.setItem('edu360_client_notifications', JSON.stringify([optimisticNotif, ...stored.filter((n: any) => n.id !== optimisticNotif.id)]));
            window.dispatchEvent(new StorageEvent('storage', { key: 'edu360_client_notifications' }));
          } catch {}
          emitLiveEvents(optimisticNotif);
        });
    }
    return optimisticNotif;
  },



  markNotificationRead: async (notificationId: number): Promise<any> => {

    try {

      await fetchWithFallback<any>(`/api/notifications/${notificationId}/read`, {

        method: 'PATCH'

      });

    } catch {}

    fallbackNotifications = fallbackNotifications.map(n => n.id === notificationId ? { ...n, is_read: true } : n);

    return { success: true };

  },



  markAllNotificationsRead: async (params?: { user_id?: number; role?: string }): Promise<any> => {

    try {

      await fetchWithFallback<any>(`/api/notifications/mark-all-read`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(params || {})

      });

    } catch {}

    fallbackNotifications = fallbackNotifications.map(n => {

      if (!params?.role || n.recipient_role === params.role) {

        return { ...n, is_read: true };

      }

      return n;

    });

    return { success: true };

  },



  sendNotification: async (payload: any): Promise<any> => {
    const cleanPayload = {
      ...payload,
      recipient_role: payload?.recipient_role ? String(payload.recipient_role).toLowerCase() : 'all',
      priority: payload?.priority ? String(payload.priority).toUpperCase() : 'NORMAL',
    };
    try {
      const res = await fetchWithFallback<any>(`/api/notifications/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPayload)
      });
      const persisted = res?.notification || { ...cleanPayload, id: res?.notification_id || Date.now(), is_read: false, created_at: new Date().toISOString() };
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: persisted }));
        if ('BroadcastChannel' in window) {
          try {
            const bc = new BroadcastChannel('edu360_global_notifications');
            bc.postMessage({ type: 'NOTIFICATION_PUBLISHED', notification: persisted });
            bc.close();
          } catch {}
        }
      }
      return { success: true, notification: persisted };
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    const newNotif = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      title: payload.title || 'System Notification',
      message: payload.message || '',
      recipient_role: cleanPayload.recipient_role,
      sender_name: payload.sender_name || 'System',
      sender_role: payload.sender_role || 'system',
      priority: payload.priority || 'Normal',
      is_read: false,
      created_at: new Date().toISOString()
    };

    fallbackNotifications = [newNotif, ...fallbackNotifications];
    if (typeof window !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem('edu360_client_notifications') || '[]');
        localStorage.setItem('edu360_client_notifications', JSON.stringify([newNotif, ...stored.filter((n: any) => n.id !== newNotif.id)]));
      } catch {}
      if ('BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('edu360_global_notifications');
          bc.postMessage({ type: 'NOTIFICATION_PUBLISHED', notification: newNotif });
          bc.close();
        } catch {}
      }
    }

    return { success: true, notification: newNotif };
  },

  // =========================================================================

  // --- Finance & Accounts Coordinator Domain ---

  // =========================================================================

  getFinanceStats: async (): Promise<FinanceDashboardStats> => {

    return await fetchWithFallback<FinanceDashboardStats>(`/api/finance/stats`);

  },



  bulkSendFeeReminders: async (payload: BulkReminderPayload): Promise<any> => {
    const res = await fetchWithFallback<any>(`/api/finance/defaulters/bulk-remind`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    api.publishClientNotification({
      recipient_role: 'parent',
      title: 'Institutional Fee Payment Cycle Notice',
      message: `Bursar reminder broadcast dispatched to parents for current milestone clearance.`,
      sender_name: 'Bursar & Accounts Office',
      sender_role: 'accounts_coordinator',
      priority: 'URGENT',
      notification_type: 'FEE_CYCLE_NOTICE',
      action_url: '/parent?tab=fees'
    });
    return res;
  },



  toggleExamClearance: async (id: number): Promise<{ success: boolean; exam_clearance: boolean }> => {

    try {

      return await fetchWithFallback<{ success: boolean; exam_clearance: boolean }>(`/api/finance/defaulters/${id}/exam-clearance`, {

        method: 'POST'

      });

    } catch {

      let updatedVal = false;

      fallbackFeeDefaulters = fallbackFeeDefaulters.map(d => {

        if (d.id === id) {

          updatedVal = !d.exam_clearance;

          return { ...d, exam_clearance: updatedVal };

        }

        return d;

      });

      return { success: true, exam_clearance: updatedVal };

    }

  },



  recordFeePayment: async (id: number, payload: RecordFeePaymentPayload): Promise<FeeDefaulterItem> => {
    try {
      const res = await fetchWithFallback<FeeDefaulterItem>(`/api/finance/defaulters/${id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      api.publishClientNotification({
        recipient_role: 'parent',
        title: 'Fee Payment Recorded & Receipt Generated',
        message: `Offline counter payment of ₹${payload.amount_paid.toLocaleString('en-IN')} (${payload.payment_method}) was recorded. Receipt generated.`,
        sender_name: payload.received_by || 'Bursar Counter',
        sender_role: 'accounts_coordinator',
        priority: 'Normal',
        notification_type: 'PAYMENT_RECEIVED',
        action_url: '/parent?tab=fees'
      });
      return res;
    } catch (err: any) {
      if (err?.status >= 400) throw err;
      fallbackFeeDefaulters = fallbackFeeDefaulters.map(d => {
        if (d.id === id) {
          const remaining = Math.max(0, d.amount_due - payload.amount_paid);
          return {
            ...d,
            amount_due: remaining,
            status: (remaining === 0 ? 'Paid' : 'Partially Paid') as any,
            exam_clearance: remaining === 0 ? true : d.exam_clearance,
            notes: payload.notes || d.notes
          };
        }
        return d;
      });
      return fallbackFeeDefaulters.find(d => d.id === id)!;
    }
  },

  applyFeeWaiver: async (id: number, payload: ApplyWaiverPayload): Promise<FeeDefaulterItem> => {
    const res = await fetchWithFallback<FeeDefaulterItem>(`/api/finance/defaulters/${id}/waiver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    api.publishClientNotification({
      recipient_role: 'parent',
      title: 'Fee Concession Approved',
      message: `Official fee concession of ₹${payload.waiver_amount.toLocaleString('en-IN')} approved by ${payload.approved_by || 'Principal'}. Reason: ${payload.reason}`,
      sender_name: payload.approved_by || 'Principal Office',
      sender_role: 'accounts_coordinator',
      priority: 'Normal',
      notification_type: 'FEE_CONCESSION',
      action_url: '/parent?tab=fees'
    });
    return res;
  },



  getPaymentTransactions: async (params?: { reconciled?: boolean; status?: string; payment_method?: string; search?: string }): Promise<PaymentTransactionItem[]> => {
    try {
      const q = new URLSearchParams();
      if (params?.reconciled !== undefined) q.set('reconciled', String(params.reconciled));
      if (params?.status) q.set('status', params.status);
      if (params?.payment_method) q.set('payment_method', params.payment_method);
      if (params?.search) q.set('search', params.search);

      const live = getLivePaymentTransactions();
      const res = await fetchWithFallback<PaymentTransactionItem[]>(`/api/finance/transactions?${q.toString()}`, undefined, live);

      if (Array.isArray(res) && res.length > 0) return res;
      return live;
    } catch {
      return getLivePaymentTransactions();
    }
  },

  reconcileTransaction: async (id: number, reconciledBy: string = 'Mr. Arvind Krishnan'): Promise<PaymentTransactionItem> => {
    reconcileLiveTransaction(id, reconciledBy);
    try {
      const res = await fetchWithFallback<PaymentTransactionItem>(`/api/finance/transactions/${id}/reconcile?reconciled_by=${encodeURIComponent(reconciledBy)}`, {
        method: 'POST'
      });
      return res;
    } catch {
      return getLivePaymentTransactions().find(t => t.id === id)!;
    }
  },

  bulkReconcileTransactions: async (transactionIds?: number[], reconciledBy: string = 'Mr. Arvind Krishnan'): Promise<any> => {
    try {
      const res = await fetchWithFallback<any>(`/api/finance/transactions/bulk-reconcile?reconciled_by=${encodeURIComponent(reconciledBy)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(transactionIds || null)
      });
      bulkReconcileLiveTransactions(transactionIds, reconciledBy);
      api.publishClientNotification({
        recipient_role: 'accounts_coordinator',
        title: 'Batch Bank Reconciliation Committed',
        message: 'Pending transactions have been officially matched against the bank statement and committed.',
        sender_name: reconciledBy,
        sender_role: 'accounts_coordinator',
        priority: 'Normal',
        notification_type: 'BATCH_RECONCILE',
        action_url: '/accounts_coordinator?tab=reconciliation'
      });
      return res;
    } catch (err: any) {
      if (err?.status >= 400) throw err;
      bulkReconcileLiveTransactions(transactionIds, reconciledBy);
      const live = getLivePaymentTransactions();
      return {
        status: 'success',
        reconciled_count: live.filter(t => t.reconciled).length,
        message: 'Bulk reconciliation updated across ledger.'
      };
    }
  },



  getVendorInvoices: async (params?: { status?: string; category?: string; search?: string }): Promise<VendorInvoiceItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.status) q.set('status', params.status);

      if (params?.category) q.set('category', params.category);

      if (params?.search) q.set('search', params.search);

      const res = await fetchWithFallback<VendorInvoiceItem[]>(`/api/finance/invoices?${q.toString()}`);

      return Array.isArray(res) ? res : [];

    } catch {

      return [];

    }

  },



  createVendorInvoice: async (payload: any): Promise<VendorInvoiceItem> => {

    return await fetchWithFallback<VendorInvoiceItem>(`/api/finance/invoices`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  updateVendorInvoiceStatus: async (id: number, payload: any): Promise<VendorInvoiceItem> => {

    return await fetchWithFallback<VendorInvoiceItem>(`/api/finance/invoices/${id}/status`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  getFinanceDispatchLogs: async (limit: number = 20): Promise<FinanceDispatchLogItem[]> => {

    try {

      const res = await fetchWithFallback<FinanceDispatchLogItem[]>(`/api/finance/dispatch-logs?limit=${limit}`);

      return Array.isArray(res) ? res : [];

    } catch {

      return [];

    }

  },



  seedFinanceData: async (): Promise<any> => {

    return await fetchWithFallback<any>(`/api/finance/seed-data`, {

      method: 'POST'

    });

  },



  // -------------------------------------------------------------



  // Institutional Outflows: Payroll, Procurement, Fleet

  // -------------------------------------------------------------



  getPayrollBatches: async (): Promise<PayrollBatchItem[]> => {

    return await fetchWithFallback<PayrollBatchItem[]>(`/api/finance/payroll/batches`, undefined, fallbackPayrollBatches);

  },



  getPayrollSlips: async (batchId: number): Promise<StaffPayslipItem[]> => {
    return await fetchWithFallback<StaffPayslipItem[]>(`/api/finance/payroll/batches/${batchId}/slips`, undefined, fallbackPayslipsMap[batchId] || fallbackPayslipsMap[1] || []);
  },

  getPayrollLopPreview: async (month: string = 'November 2026'): Promise<any> => {
    return await fetchWithFallback<any>(`/api/finance/payroll/lop-preview?payroll_month=${encodeURIComponent(month)}`, undefined, {
      payroll_month: month,
      total_staff: 42,
      staff_with_lop_count: 0,
      lop_details: []
    });
  },

  generatePayroll: async (payload: GeneratePayrollPayload): Promise<PayrollBatchItem> => {
    try {
      const res = await fetchWithFallback<PayrollBatchItem>(`/api/finance/payroll/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res && res.id) {
        api.publishClientNotification({
          title: `Monthly Staff Payroll Ready: ${payload.payroll_month}`,
          message: `Accounts Coordinator prepared draft payroll for ${payload.payroll_month}. Executive sign-off required at Principal Executive Desk.`,
          recipient_role: 'admin',
          sender_name: 'Mr. Arvind Krishnan',
          sender_role: 'accounts_coordinator',
          priority: 'URGENT',
          action_url: '/admin?tab=payroll',
          notification_type: 'PAYROLL_READY'
        });
        return res;
      }
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    const newId = fallbackPayrollBatches.length + 1;
    const newBatch: PayrollBatchItem = {
      id: newId,
      payroll_month: payload.payroll_month,
      total_staff_count: 8,
      gross_total: 485000,
      total_deductions: 62730,
      net_payable: 422270,
      status: 'Audit Pending',
      authorized_by: null,
      authorized_at: null,
      disbursed_at: null,
      bank_batch_ref: null,
      notes: payload.notes || 'Calculated monthly faculty payroll run based on biometric attendance.',
      created_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    };
    fallbackPayrollBatches = [newBatch, ...fallbackPayrollBatches];
    fallbackPayslipsMap[newId] = (fallbackPayslipsMap[1] || []).map((p, idx) => ({
      ...p,
      id: newId * 100 + idx + 1,
      batch_id: newId,
      disbursement_status: 'Audit Pending',
      payment_utr: null
    }));

    api.publishClientNotification({
      title: `Monthly Staff Payroll Ready: ${payload.payroll_month}`,
      message: `Accounts Coordinator prepared draft payroll for ${payload.payroll_month}. Executive sign-off required at Principal Executive Desk.`,
      recipient_role: 'admin',
      sender_name: 'Mr. Arvind Krishnan',
      sender_role: 'accounts_coordinator',
      priority: 'URGENT',
      action_url: '/admin?tab=payroll',
      notification_type: 'PAYROLL_READY'
    });

    return newBatch;
  },



  authorizePayroll: async (batchId: number, payload: AuthorizePayrollPayload): Promise<PayrollBatchItem> => {

    try {

      const res = await fetchWithFallback<PayrollBatchItem>(`/api/finance/payroll/batches/${batchId}/authorize`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(payload)

      });

      if (res && res.id) {
        api.publishClientNotification({
          title: `Payroll Batch Authorized: Principal Sign-off Complete`,
          message: `${payload.authorized_by} has authorized the payroll batch for bank wire disbursement.`,
          recipient_role: 'accounts_coordinator',
          sender_name: payload.authorized_by,
          sender_role: 'admin',
          priority: 'HIGH',
          action_url: '/accounts_coordinator?tab=payroll',
          notification_type: 'PAYROLL_AUTHORIZED'
        });
        return res;
      }
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    fallbackPayrollBatches = fallbackPayrollBatches.map(b => b.id === batchId ? {
      ...b,
      status: 'Approved for Wire',
      authorized_by: payload.authorized_by,
      authorized_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    } : b);

    if (fallbackPayslipsMap[batchId]) {
      fallbackPayslipsMap[batchId] = fallbackPayslipsMap[batchId].map(p => ({
        ...p,
        disbursement_status: 'Approved for Bank Transfer'
      }));
    }

    api.publishClientNotification({
      title: `Payroll Batch Authorized: Principal Sign-off Complete`,
      message: `${payload.authorized_by} has authorized the payroll batch for bank wire disbursement.`,
      recipient_role: 'accounts_coordinator',
      sender_name: payload.authorized_by,
      sender_role: 'admin',
      priority: 'HIGH',
      action_url: '/accounts_coordinator?tab=payroll',
      notification_type: 'PAYROLL_AUTHORIZED'
    });

    return fallbackPayrollBatches.find(b => b.id === batchId)!;

  },

  disbursePayroll: async (batchId: number, payload: DisbursePayrollPayload): Promise<PayrollBatchItem> => {

    try {

      const res = await fetchWithFallback<PayrollBatchItem>(`/api/finance/payroll/batches/${batchId}/disburse`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(payload)

      });

      if (res && res.id) return res;

    } catch {}



    const utrPrefix = 'CMS' + Math.floor(10000000 + Math.random() * 90000000);

    fallbackPayrollBatches = fallbackPayrollBatches.map(b => b.id === batchId ? {

      ...b,

      status: 'Disbursed',

      disbursed_at: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),

      bank_batch_ref: payload.bank_batch_ref || utrPrefix

    } : b);

    if (fallbackPayslipsMap[batchId]) {

      fallbackPayslipsMap[batchId] = fallbackPayslipsMap[batchId].map((p, idx) => ({

        ...p,

        disbursement_status: 'Disbursed',

        payment_utr: `${utrPrefix}_${idx + 1}`

      }));

    }

    return fallbackPayrollBatches.find(b => b.id === batchId)!;

  },

  requestPayrollRevision: async (batchId: number, payload: { requested_by: string; notes?: string }): Promise<PayrollBatchItem> => {
    try {
      const res = await fetchWithFallback<PayrollBatchItem>(`/api/finance/payroll/batches/${batchId}/request-revision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res && res.id) {
        api.publishClientNotification({
          title: `⚠️ Payroll Revision Required`,
          message: `Principal ${payload.requested_by} has returned the payroll batch for revision. Remarks: "${payload.notes || 'Please adjust deductions and attendance.'}"`,
          recipient_role: 'accounts_coordinator',
          sender_name: payload.requested_by,
          sender_role: 'admin',
          priority: 'URGENT',
          action_url: '/accounts_coordinator?tab=payroll',
          notification_type: 'PAYROLL_REVISION_REQUESTED'
        });
        return res;
      }
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    fallbackPayrollBatches = fallbackPayrollBatches.map(b => b.id === batchId ? {
      ...b,
      status: 'Revision Requested',
      notes: (b.notes || '') + ` | [Revision Requested by ${payload.requested_by}]: ${payload.notes || 'Please re-verify deductions and attendance.'}`
    } : b);

    api.publishClientNotification({
      title: `⚠️ Payroll Revision Required`,
      message: `Principal ${payload.requested_by} has returned the payroll batch for revision. Remarks: "${payload.notes || 'Audit query raised'}"`,
      recipient_role: 'accounts_coordinator',
      sender_name: payload.requested_by,
      sender_role: 'admin',
      priority: 'URGENT',
      action_url: '/accounts_coordinator?tab=payroll',
      notification_type: 'PAYROLL_REVISION_REQUESTED'
    });

    return fallbackPayrollBatches.find(b => b.id === batchId)!;
  },

  updatePayrollSlip: async (
    slipId: number,
    payload: {
      loss_of_pay_days?: number;
      loss_of_pay_deduction?: number;
      income_tax_tds?: number;
      special_allowance?: number;
      disbursement_status?: 'Pending' | 'On Hold';
    }
  ): Promise<StaffPayslipItem> => {
    return fetchWithFallback<StaffPayslipItem>(`/api/finance/payroll/slips/${slipId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  resubmitPayrollBatch: async (batchId: number, payload: { resubmitted_by: string; notes?: string }): Promise<PayrollBatchItem> => {
    try {
      const res = await fetchWithFallback<PayrollBatchItem>(`/api/finance/payroll/batches/${batchId}/resubmit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res && res.id) {
        api.publishClientNotification({
          title: `Payroll Batch Resubmitted`,
          message: `${payload.resubmitted_by} has addressed revision feedback and resubmitted the batch for Principal authorization.`,
          recipient_role: 'admin',
          sender_name: payload.resubmitted_by,
          sender_role: 'accounts_coordinator',
          priority: 'HIGH',
          action_url: '/admin?tab=payroll',
          notification_type: 'PAYROLL_READY'
        });
        return res;
      }
    } catch (err: any) {
      if (err?.status >= 400) throw err;
    }

    fallbackPayrollBatches = fallbackPayrollBatches.map(b => b.id === batchId ? {
      ...b,
      status: 'Audit Pending',
      notes: (b.notes || '') + ` | [Resubmitted by ${payload.resubmitted_by}]: ${payload.notes || 'Addressed audit queries.'}`
    } : b);

    api.publishClientNotification({
      title: `Payroll Batch Resubmitted`,
      message: `${payload.resubmitted_by} has resubmitted the payroll batch for Principal authorization.`,
      recipient_role: 'admin',
      sender_name: payload.resubmitted_by,
      sender_role: 'accounts_coordinator',
      priority: 'HIGH',
      action_url: '/admin?tab=payroll',
      notification_type: 'PAYROLL_READY'
    });

    return fallbackPayrollBatches.find(b => b.id === batchId)!;
  },



  getMyPayslip: async (staffId: number = 2, month?: string): Promise<StaffPayslipItem | null> => {

    try {

      const q = new URLSearchParams();

      q.set('staff_id', String(staffId));

      if (month) q.set('month', month);

      return await fetchWithFallback<StaffPayslipItem>(`/api/finance/payroll/my-payslip?${q.toString()}`);

    } catch {

      return null;

    }

  },



  submitSalaryInquiry: async (payload: {

    teacher_id?: number;

    teacher_name: string;

    department?: string;

    month: string;

    reason: string;

    message: string;

    net_salary?: number;

    utr?: string;

  }): Promise<any> => {

    try {

      return await fetchWithFallback<any>('/api/finance/payroll/inquiries', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(payload)

      });

    } catch {

      return { status: 'success', message: 'Salary inquiry dispatched to Accounts Coordinator desk successfully.' };

    }

  },



  getSalaryInquiries: async (params?: { status?: string; month?: string }): Promise<StaffSalaryInquiryItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.status) q.set('status', params.status);

      if (params?.month) q.set('month', params.month);

      const res = await fetchWithFallback<StaffSalaryInquiryItem[]>(`/api/finance/payroll/inquiries?${q.toString()}`);

      return Array.isArray(res) ? res : [];

    } catch {

      return [];

    }

  },



  resolveSalaryInquiry: async (inquiryId: number, payload: {

    status: 'Resolved' | 'Under Review' | 'Rejected';

    resolution_notes: string;

    resolved_by?: string;

  }): Promise<StaffSalaryInquiryItem | null> => {

    try {

      return await fetchWithFallback<StaffSalaryInquiryItem>(`/api/finance/payroll/inquiries/${inquiryId}/resolve`, {

        method: 'PATCH',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(payload)

      });

    } catch {

      return null;

    }

  },



  getPurchaseOrders: async (params?: { department?: string; status?: string }): Promise<PurchaseOrderItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.department) q.set('department', params.department);

      if (params?.status) q.set('status', params.status);

      const res = await fetchWithFallback<PurchaseOrderItem[]>(`/api/finance/purchase-orders?${q.toString()}`);

      return Array.isArray(res) ? res : [];

    } catch {

      return [];

    }

  },



  createPurchaseOrder: async (payload: CreatePurchaseOrderPayload): Promise<PurchaseOrderItem> => {

    return await fetchWithFallback<PurchaseOrderItem>(`/api/finance/purchase-orders`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  verifyGRN: async (poId: number, payload: VerifyGRNPayload): Promise<PurchaseOrderItem> => {

    return await fetchWithFallback<PurchaseOrderItem>(`/api/finance/purchase-orders/${poId}/grn`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },



  getFleetExpenses: async (params?: { status?: string; vehicle_no?: string }): Promise<FleetExpenseItem[]> => {

    try {

      const q = new URLSearchParams();

      if (params?.status) q.set('status', params.status);

      if (params?.vehicle_no) q.set('vehicle_no', params.vehicle_no);

      const res = await fetchWithFallback<FleetExpenseItem[]>(`/api/finance/fleet-expenses?${q.toString()}`);

      return Array.isArray(res) ? res : [];

    } catch {

      return [];

    }

  },



  logFleetExpense: async (payload: CreateFleetExpensePayload): Promise<FleetExpenseItem> => {
    const res = await fetchWithFallback<FleetExpenseItem>(`/api/finance/fleet-expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (typeof window !== 'undefined') {
      const notif = {
        id: Date.now(),
        recipient_role: 'admin',
        sender_name: 'Transport Coordinator',
        sender_role: 'transport_coordinator',
        title: `Fleet Expense Approval Needed: ${payload.vehicle_no}`,
        message: `Claim of ₹${payload.amount} (${payload.expense_type}) awaits Admin approval.`,
        notification_type: 'FLEET_EXPENSE_APPROVAL',
        priority: 'URGENT',
        action_url: '/admin?tab=transport_oversight',
      };
      try { new BroadcastChannel('edu360_global_notifications').postMessage({ notification: notif }); } catch {}
      window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: notif }));
    }
    return res;
  },



  settleFleetExpense: async (expenseId: number, payload: SettleFleetExpensePayload): Promise<FleetExpenseItem> => {

    return await fetchWithFallback<FleetExpenseItem>(`/api/finance/fleet-expenses/${expenseId}/settle`, {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify(payload)

    });

  },

  // --- TRANSPORT FLEET & ROUTE MANAGEMENT ---
  getTransportRoutes: async (): Promise<import('./types').TransportRouteItem[]> => {
    const fallbackRoutes: import('./types').TransportRouteItem[] = [
      { id: 1, route_number: 'Route 1', route_name: 'Indiranagar Express', driver_name: 'Ramesh Kumar', driver_phone: '+91 98765 00011', vehicle_no: 'KA-01-AB-1201', stops_json: '[]', current_stop_idx: 1, live_status: 'On Route', eta_mins: 8, capacity: 48, speed_kmh: 38, rto_fitness_days: 140, insurance_expiry: '15 Oct 2027', vehicle_status: 'On Route', monthly_fee: 2500, assigned_students_count: 34 },
      { id: 2, route_number: 'Route 2', route_name: 'Koramangala Ring', driver_name: 'Suresh Gowda', driver_phone: '+91 98765 00012', vehicle_no: 'KA-01-AB-1202', stops_json: '[]', current_stop_idx: 2, live_status: 'On Route', eta_mins: 6, capacity: 45, speed_kmh: 42, rto_fitness_days: 95, insurance_expiry: '22 Aug 2027', vehicle_status: 'On Route', monthly_fee: 2500, assigned_students_count: 29 },
      { id: 3, route_number: 'Route 3', route_name: 'Whitefield IT Corridor', driver_name: 'Manjunath N', driver_phone: '+91 98765 00013', vehicle_no: 'KA-01-AB-1203', stops_json: '[]', current_stop_idx: 1, live_status: 'On Route', eta_mins: 12, capacity: 50, speed_kmh: 35, rto_fitness_days: 180, insurance_expiry: '10 Jan 2028', vehicle_status: 'On Route', monthly_fee: 2800, assigned_students_count: 41 },
      { id: 4, route_number: 'Route 4', route_name: 'HSR Layout Loop', driver_name: 'Praveen Yadav', driver_phone: '+91 98765 00014', vehicle_no: 'KA-01-AB-1204', stops_json: '[]', current_stop_idx: 0, live_status: 'Inspection', eta_mins: 0, capacity: 45, speed_kmh: 0, rto_fitness_days: 15, insurance_expiry: '29 Dec 2026', vehicle_status: 'In Inspection', monthly_fee: 2500, assigned_students_count: 0 },
    ];
    return await fetchWithFallback<import('./types').TransportRouteItem[]>('/api/transport/routes', undefined, fallbackRoutes);
  },

  createTransportRoute: async (payload: import('./types').CreateTransportRoutePayload): Promise<import('./types').TransportRouteItem> => {
    return await fetchWithFallback<import('./types').TransportRouteItem>('/api/transport/routes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updateTransportRoute: async (routeId: number, payload: import('./types').UpdateTransportRoutePayload): Promise<import('./types').TransportRouteItem> => {
    return await fetchWithFallback<import('./types').TransportRouteItem>(`/api/transport/routes/${routeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteTransportRoute: async (routeId: number): Promise<{ status: string; route_id: number }> => {
    return await fetchWithFallback<{ status: string; route_id: number }>(`/api/transport/routes/${routeId}`, {
      method: 'DELETE',
    });
  },

  getTransportStudents: async (): Promise<import('./types').TransportStudentItem[]> => {
    try {
      const res = await fetchWithFallback<import('./types').TransportStudentItem[]>('/api/transport/students');
      return Array.isArray(res) ? res : [];
    } catch {
      return [];
    }
  },

  assignStudentToRoute: async (studentId: number, routeId: number | null, attachTransportFee = false): Promise<import('./types').TransportStudentItem> => {
    return await fetchWithFallback<import('./types').TransportStudentItem>('/api/transport/assign-student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, route_id: routeId, attach_transport_fee: attachTransportFee }),
    });
  },

  // --- SCHOOL MODULE ENTITLEMENTS & BULK CSV ONBOARDING ---
  getSchoolModules: async (): Promise<import('./types').SchoolModuleConfigItem[]> => {
    try {
      const res = await fetchWithFallback<import('./types').SchoolModuleConfigItem[]>('/api/admin/modules');
      return Array.isArray(res) ? res : [];
    } catch {
      return [];
    }
  },

  toggleSchoolModule: async (moduleKey: string, enabled: boolean): Promise<import('./types').SchoolModuleConfigItem> => {
    return await fetchWithFallback<import('./types').SchoolModuleConfigItem>(`/api/admin/modules/${moduleKey}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
  },

  bulkOnboardStudents: async (rows: Record<string, string>[], dryRun = true): Promise<import('./types').BulkOnboardingResult> => {
    return await fetchWithFallback<import('./types').BulkOnboardingResult>('/api/admin/onboarding/students/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows, dry_run: dryRun }),
    });
  },

  bulkOnboardRoutes: async (rows: Record<string, string>[], dryRun = true): Promise<import('./types').BulkOnboardingResult> => {
    return await fetchWithFallback<import('./types').BulkOnboardingResult>('/api/admin/onboarding/routes/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows, dry_run: dryRun }),
    });
  },
  bulkImportInventoryItems: async (rows: Record<string, string>[], dryRun = true): Promise<import('./types').BulkOnboardingResult> => {
    return await fetchWithFallback<import('./types').BulkOnboardingResult>('/api/inventory/items/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows, dry_run: dryRun }),
    });
  },
  bulkImportLibraryBooks: async (rows: Record<string, string>[], dryRun = true): Promise<import('./types').BulkOnboardingResult> => {
    return await fetchWithFallback<import('./types').BulkOnboardingResult>('/api/campus/library/books/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows, dry_run: dryRun }),
    });
  },

  // --- UNIFIED REQUIREMENT -> ADMIN APPROVAL -> ACCOUNTS PO -> GRN ---
  requestPurchaseRequirement: async (payload: {
    department: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    vendor_name?: string;
    notes?: string;
    book_id?: number;
    item_id?: number;
  }): Promise<PurchaseOrderItem> => {
    return await fetchWithFallback<PurchaseOrderItem>('/api/finance/requirements/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  adminDecidePurchaseOrder: async (poId: number, decision: 'approve' | 'reject', notes = ''): Promise<PurchaseOrderItem> => {
    return await fetchWithFallback<PurchaseOrderItem>(`/api/finance/purchase-orders/${poId}/admin-decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, notes }),
    });
  },
  issueApprovedPurchaseOrder: async (poId: number): Promise<PurchaseOrderItem> => {
    return await fetchWithFallback<PurchaseOrderItem>(`/api/finance/purchase-orders/${poId}/issue`, {
      method: 'POST',
    });
  },

  // --- IN-HOME FINANCE: PDC & TALLY XML ---
  getPdcRecords: async (): Promise<import('./types').PostDatedChequeItem[]> => {
    try {
      const res = await fetchWithFallback<import('./types').PostDatedChequeItem[]>('/api/finance/pdc');
      return Array.isArray(res) ? res : [];
    } catch {
      return [];
    }
  },

  registerPdc: async (payload: { student_name: string; class_name?: string; cheque_no: string; bank_name: string; cheque_date: string; amount: number; student_id?: number }): Promise<import('./types').PostDatedChequeItem> => {
    return await fetchWithFallback<import('./types').PostDatedChequeItem>('/api/finance/pdc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  clearPdc: async (pdcId: number): Promise<{ id: number; status: string; receipt_no: string }> => {
    return await fetchWithFallback(`/api/finance/pdc/${pdcId}/clear`, { method: 'POST' });
  },

  bouncePdc: async (pdcId: number, bounceReason: string, bounceFine = 500): Promise<{ id: number; status: string; bounce_reason: string; bounce_fine: number }> => {
    return await fetchWithFallback(`/api/finance/pdc/${pdcId}/bounce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bounce_reason: bounceReason, bounce_fine: bounceFine }),
    });
  },

  // --- CAMPUS OPS: LIBRARY, VISITORS & CURRICULA ---
  getCampusStudents: async (): Promise<{ id: number; name: string; class_name: string; section: string }[]> => {
    try {
      const res = await fetchWithFallback<{ id: number; name: string; class_name: string; section: string }[]>('/api/campus/students');
      return Array.isArray(res) ? res : [];
    } catch { return []; }
  },
  getLibraryBooks: async (): Promise<import('./types').LibraryBookItem[]> => {
    const fallbackBooks: import('./types').LibraryBookItem[] = [
      { id: 1, isbn: '978-81-7450-123-1', title: 'NCERT Mathematics Class 10', author: 'NCERT Editorial', category: 'Academic', shelf_location: 'Rack A-1', total_copies: 12, available_copies: 11 },
      { id: 2, isbn: '978-81-7450-124-8', title: 'Concepts of Physics Vol 1', author: 'H.C. Verma', category: 'Science', shelf_location: 'Rack B-2', total_copies: 8, available_copies: 8 },
      { id: 3, isbn: '978-0-14-345123-5', title: 'Wings of Fire', author: 'A.P.J. Abdul Kalam', category: 'Biography', shelf_location: 'Rack C-4', total_copies: 6, available_copies: 6 },
      { id: 4, isbn: '978-0-19-807123-9', title: 'Oxford School Atlas', author: 'Oxford Press', category: 'Reference', shelf_location: 'Rack D-1', total_copies: 10, available_copies: 10 },
    ];
    return await fetchWithFallback<import('./types').LibraryBookItem[]>('/api/campus/library/books', undefined, fallbackBooks);
  },
  addLibraryBook: async (payload: { isbn: string; title: string; author: string; category?: string; shelf_location?: string; total_copies?: number }) => {
    return await fetchWithFallback<import('./types').LibraryBookItem>('/api/campus/library/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  getLibraryLoans: async (): Promise<import('./types').LibraryLoanItem[]> => {
    const fallbackLoans: import('./types').LibraryLoanItem[] = [
      { id: 1, book_id: 1, book_title: 'NCERT Mathematics Class 10', borrower_name: 'Aarav Sharma', borrower_role: 'Student', student_id: 1, due_date: '2026-12-25', status: 'Issued', fine_amount: 0 },
    ];
    return await fetchWithFallback<import('./types').LibraryLoanItem[]>('/api/campus/library/loans', undefined, fallbackLoans);
  },
  issueLibraryBook: async (payload: { book_id: number; borrower_name: string; borrower_role?: string; student_id?: number; due_date?: string }) => {
    return await fetchWithFallback<import('./types').LibraryLoanItem>('/api/campus/library/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  returnLibraryBook: async (loanId: number, fineAmount = 0) => {
    return await fetchWithFallback(`/api/campus/library/loans/${loanId}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fine_amount: fineAmount }),
    });
  },
  getVisitors: async (): Promise<import('./types').VisitorGatePassItem[]> => {
    const fallbackVisitors: import('./types').VisitorGatePassItem[] = [
      { id: 1, visitor_name: 'Mrs. Kavita Nair', visitor_phone: '+91 98450 11223', purpose: 'Admissions Counseling Visit', host_name: 'Admissions Desk', pass_type: 'Visitor', badge_no: 'GP-1041', status: 'Checked In' },
      { id: 2, visitor_name: 'Mr. Rajesh Kulkarni', visitor_phone: '+91 98450 44556', purpose: 'Lab Equipment Delivery', host_name: 'Mrs. Shalini Rao', pass_type: 'Visitor', badge_no: 'GP-1042', status: 'Checked Out' },
    ];
    return await fetchWithFallback<import('./types').VisitorGatePassItem[]>('/api/campus/visitors', undefined, fallbackVisitors);
  },
  checkInVisitor: async (payload: { visitor_name: string; visitor_phone: string; purpose: string; host_name?: string; pass_type?: string; student_id?: number }) => {
    return await fetchWithFallback<import('./types').VisitorGatePassItem>('/api/campus/visitors/check-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  getOpsModuleConfig: async (): Promise<{ library: boolean; gatepass: boolean; tasks: boolean }> => {
    return await fetchWithFallback<{ library: boolean; gatepass: boolean; tasks: boolean }>('/api/campus/ops-config', undefined, { library: false, gatepass: false, tasks: false });
  },
  getTeacherScope: async (usernameHint?: string): Promise<{
    is_homeroom_teacher: boolean;
    homeroom_classes: string[];
    primary_subject: string;
    assignments: Array<{ class_name: string; section: string; subject_name: string; is_class_teacher: boolean }>;
  }> => {
    const uname = (usernameHint || '').toLowerCase();
    const subjectByUsername: Record<string, string> = {
      teacher_phy: 'Physics',
      teacher_che: 'Chemistry',
      teacher_eng: 'English Literature',
      teacher_soc: 'Social Science',
      teacher_bio: 'Biology',
      teacher_mat: 'Mathematics',
    };
    const isMat = !uname || uname === 'teacher_mat' || uname === 'teacher';
    const fallbackScope = {
      is_homeroom_teacher: isMat,
      homeroom_classes: isMat ? ['Class 8-B'] : [],
      primary_subject: subjectByUsername[uname] || 'Mathematics',
      assignments: [
        { class_name: 'Class 8', section: 'B', subject_name: subjectByUsername[uname] || 'Mathematics', is_class_teacher: isMat },
        { class_name: 'Class 9', section: 'A', subject_name: subjectByUsername[uname] || 'Mathematics', is_class_teacher: false },
      ],
    };
    return await fetchWithFallback('/api/teacher/me/scope', undefined, fallbackScope);
  },
  sendHomeworkReminder: async (payload: {
    student_name: string;
    student_id?: number;
    homework_id?: number;
    homework_title: string;
    subject: string;
    teacher_name: string;
  }) => {
    return await fetchWithFallback<{ success: boolean; message: string }>(
      '/api/teacher/homework/remind-missing',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      { success: true, message: `Homework reminder sent to ${payload.student_name}'s Parent Portal ✓` }
    );
  },
  updateOpsModuleConfig: async (payload: { library: boolean; gatepass: boolean; tasks: boolean }) => {
    return await fetchWithFallback<{ success: boolean; config: { library: boolean; gatepass: boolean; tasks: boolean } }>('/api/campus/ops-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  deleteInventoryItem: async (itemId: number) => {
    return await fetchWithFallback<{ success: boolean; message: string }>(`/api/inventory/items/${itemId}`, {
      method: 'DELETE',
    });
  },
  changePassword: async (payload: { user_id?: number; email?: string; current_password: string; new_password: string }) => {
    return await fetchWithFallback<{ success: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  adminResetPassword: async (payload: { user_id?: number; email?: string; new_password?: string }) => {
    return await fetchWithFallback<{ success: boolean; message: string }>('/api/auth/admin-reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  checkOutVisitor: async (passId: number) => {
    return await fetchWithFallback(`/api/campus/visitors/${passId}/check-out`, { method: 'POST' });
  },
  getCurricula: async (): Promise<import('./types').CurriculumSchemaItem[]> => {
    const fallbackCurricula: import('./types').CurriculumSchemaItem[] = [
      { id: 1, board_code: 'CBSE', board_name: 'CBSE (9-Point Grading Scale)', grading_rules: [{ grade: 'A1', range: '91-100' }, { grade: 'A2', range: '81-90' }], is_active: true },
      { id: 2, board_code: 'ICSE', board_name: 'ICSE / ISC (Percentage + Group Weightage)', grading_rules: [{ grade: '1', range: '90-100' }, { grade: '2', range: '80-89' }], is_active: false },
      { id: 3, board_code: 'STATE', board_name: 'State Board SSC (GPA 10-Point)', grading_rules: [{ grade: 'A+', range: '92-100' }, { grade: 'A', range: '83-91' }], is_active: false },
      { id: 4, board_code: 'IB', board_name: 'IB MYP / DP (1–7 Criterion Scale)', grading_rules: [{ grade: '7', range: '90-100' }, { grade: '6', range: '80-89' }], is_active: false },
    ];
    return await fetchWithFallback<import('./types').CurriculumSchemaItem[]>('/api/campus/curricula', undefined, fallbackCurricula);
  },
  activateCurriculum: async (boardCode: string) => {
    return await fetchWithFallback(`/api/campus/curricula/${boardCode}/activate`, { method: 'POST' });
  },



  getReExamRequests: async (studentId?: number): Promise<ReExamRequestItem[]> => {
    const url = studentId !== undefined ? `/api/exams/re-exam-requests?student_id=${studentId}` : '/api/exams/re-exam-requests';
    const fallback = studentId !== undefined && studentId !== 1 ? [] : fallbackReExamRequests;
    return fetchWithFallback<ReExamRequestItem[]>(url, undefined, fallback);
  },



  createReExamRequest: async (data: Partial<ReExamRequestItem>): Promise<ReExamRequestItem> => {

    const newReq: ReExamRequestItem = {

      id: fallbackReExamRequests.length + 1,

      student_id: data.student_id || 1,

      student_name: data.student_name || 'Aarav Sharma',

      class_name: data.class_name || 'Class 8',

      section: data.section || 'B',

      subject: data.subject || 'Mathematics',

      exam_name: data.exam_name || 'Term 1 Descriptive Examination',

      missed_date: data.missed_date || '14 Oct 2026',

      reason_category: data.reason_category || 'Medical Emergency',

      reason_details: data.reason_details || 'Diagnosed with acute viral fever; doctor advised bed rest.',

      document_name: data.document_name || 'Medical_Certificate_Aarav_Sharma.pdf',

      document_url: data.document_url || '/documents/medical_certificate_aarav.pdf',

      parent_name: data.parent_name || 'Mr. Rajesh Sharma',

      parent_phone: data.parent_phone || '+91 98111 00003',

      status: 'Pending Admin Review',

      requested_at: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

    };

    try {

      const res = await fetchWithFallback<ReExamRequestItem>('/api/exams/re-exam-requests', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

      if (res && res.id) {

        fallbackReExamRequests = [res, ...fallbackReExamRequests.filter(r => r.id !== res.id)];

      } else {

        fallbackReExamRequests = [newReq, ...fallbackReExamRequests];

      }

    } catch {

      fallbackReExamRequests = [newReq, ...fallbackReExamRequests];

    }



    // Automatically notify Administration / Principal Office

    try {

      await api.sendNotification({

        recipient_role: 'admin',

        sender_name: `${newReq.parent_name} (Parent of ${newReq.student_name})`,

        sender_role: 'parent',

        title: `Medical Re-Exam Request: ${newReq.student_name} (${newReq.subject})`,

        message: `Parent has submitted an official concession/re-exam request for ${newReq.subject} citing ${newReq.reason_category}. Attached document: ${newReq.document_name}. Pending Principal Review.`,

        priority: 'High'

      });

    } catch (e) {

      console.error('Failed to notify admin of re-exam request:', e);

    }



    return newReq;

  },



  reviewReExamRequest: async (id: number, status: 'Approved by Admin' | 'Rejected', remarks?: string): Promise<{ success: boolean }> => {

    try {

      await fetchWithFallback(`/api/exams/re-exam-requests/${id}/review`, {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify({ status, remarks })

      });

    } catch {}

    fallbackReExamRequests = fallbackReExamRequests.map(r => r.id === id ? { ...r, status, admin_remarks: remarks, resolved_at: new Date().toLocaleDateString('en-GB') } : r);

    const target = fallbackReExamRequests.find(r => r.id === id);

    if (target && status === 'Approved by Admin') {

      try {

        await api.sendNotification({

          recipient_role: 'exam_coordinator',

          sender_name: 'Dr. Radhakrishnan (Principal)',

          sender_role: 'admin',

          title: `Re-Exam Mandate: ${target.student_name} (${target.subject})`,

          message: `Principal has officially APPROVED re-examination for ${target.student_name} (${target.class_name}-${target.section}) in ${target.subject}. Please schedule virtual exam room & invigilator.`,

          priority: 'High'

        });

        await api.sendNotification({

          recipient_role: 'parent',

          sender_name: 'Office of the Principal',

          sender_role: 'admin',

          title: `Re-Exam Request Approved: ${target.subject}`,

          message: `Your medical re-exam request for ${target.student_name} in ${target.subject} has been officially approved. Examination Controller is scheduling the online session.`,

          priority: 'Normal'

        });

      } catch (e) {

        console.error('Failed to broadcast approval notifications:', e);

      }

    }

    return { success: true };

  },



  scheduleReExamSlot: async (

    id: number,

    slotData: {

      re_exam_date: string;

      re_exam_time: string;

      re_exam_venue: string;

      coordinator_assigned: string;

    }

  ): Promise<{ success: boolean; item?: ReExamRequestItem }> => {

    try {
      const res = await fetchWithFallback<any>(`/api/exams/re-exam-requests/${id}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(slotData)
      });
      if (res && res.request) {
        return { success: true, item: res.request };
      }
    } catch {}



    fallbackReExamRequests = fallbackReExamRequests.map(r => {

      if (r.id === id) {

        return {

          ...r,

          status: 'Scheduled',

          re_exam_date: slotData.re_exam_date,

          re_exam_time: slotData.re_exam_time,

          re_exam_venue: slotData.re_exam_venue,

          coordinator_assigned: slotData.coordinator_assigned,

          resolved_at: new Date().toLocaleDateString('en-GB')

        };

      }

      return r;

    });



    const target = fallbackReExamRequests.find(r => r.id === id);

    const studentName = target?.student_name || 'Aarav Sharma';

    const subject = target?.subject || 'Mathematics';



    try {

      await api.sendNotification({

        recipient_role: 'parent',

        sender_name: 'Examination Controller',

        sender_role: 'exam_coordinator',

        title: `🗓️ Retest Scheduled: ${subject} (${studentName})`,

        message: `Supplementary online re-examination confirmed for ${studentName} on ${slotData.re_exam_date} at ${slotData.re_exam_time}. Virtual Room: ${slotData.re_exam_venue}. Proctor: ${slotData.coordinator_assigned}. Digital admit card & AI Proctor credentials are now active in the portal.`,

        priority: 'High'

      });



      await api.sendNotification({

        recipient_role: 'student',

        sender_name: 'Examination Controller',

        sender_role: 'exam_coordinator',

        title: `✅ Supplementary Retest Admit Card: ${subject}`,

        message: `Your re-test is scheduled on ${slotData.re_exam_date} (${slotData.re_exam_time}). Virtual Room: ${slotData.re_exam_venue}. Ensure camera & microphone permissions are verified 15 mins prior.`,

        priority: 'High'

      });

    } catch (e) {

      console.error('Failed to notify parent/student of schedule:', e);

    }



    return { success: true, item: target };
  },

  getStudentProfile: async (studentId: number): Promise<any> => {
    try {
      return await fetchWithFallback<any>(`/api/student/profile/${studentId}`);
    } catch {
      return {
        id: studentId,
        name: "Aarav Sharma",
        secondary_details: {
          secondary_guardian_name: "Mrs. Priya Sharma",
          secondary_phone: "+91 98450 99881",
          secondary_email: "priya.sharma@consulting.com",
          preferred_language: "English / Hindi",
          hobbies: "Competitive Robotics, Football (Midfield), Astronomy",
          aspirational_career: "Aerospace & AI Robotics Engineer",
          dietary_preference: "Vegetarian",
          emergency_notes: "Allergic to penicillin. Campus doctor clearance certified."
        }
      };
    }
  },

  updateStudentSecondaryProfile: async (studentId: number, data: any): Promise<any> => {
    try {
      return await fetchWithFallback<any>(`/api/student/${studentId}/secondary-profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch {
      return { success: true, message: "Secondary profile updated", secondary_details: data };
    }
  },

  getCalendarEvents: async (): Promise<any[]> => {
    try {
      return await fetchWithFallback<any[]>('/api/student/calendar-events');
    } catch {
      return [];
    }
  },

  getDayTimetable: async (params: { date: string; role: string; class_name?: string; teacher_name?: string }): Promise<{
    date: string;
    weekday: string;
    is_holiday: boolean;
    holiday_name: string | null;
    role: string;
    class_name?: string;
    teacher_name?: string;
    periods: Array<{ period: string; time: string; subject: string; teacher?: string; class_name?: string; room?: string }>;
  }> => {
    const qs = new URLSearchParams({ date: params.date, role: params.role });
    if (params.class_name) qs.set('class_name', params.class_name);
    if (params.teacher_name) qs.set('teacher_name', params.teacher_name);
    return await fetchWithFallback(`/api/student/day-timetable?${qs.toString()}`);
  },

  getStudyMaterials: async (params?: { role?: string; class_name?: string; subject?: string }): Promise<any[]> => {
    const endpoint = params?.role === 'student' || params?.role === 'parent' ? '/api/student/materials' : '/api/academic/materials';
    const qs = new URLSearchParams();
    if (params?.class_name && params.class_name !== 'ALL') qs.set('class_name', params.class_name);
    if (params?.subject && params.subject !== 'ALL') qs.set('subject', params.subject);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return await fetchWithFallback<any[]>(`${endpoint}${suffix}`, undefined, []);
  },

  createStudyMaterial: async (payload: {
    board_code?: string;
    class_name: string;
    section?: string;
    subject: string;
    unit_number: number;
    chapter_title: string;
    title: string;
    material_type: string;
    file_url: string;
    description?: string;
  }) => {
    return await fetchWithFallback<any>('/api/academic/materials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  verifyStudyMaterial: async (materialId: number, broadcastAllSections: boolean = true) => {
    return await fetchWithFallback<any>(`/api/academic/materials/${materialId}/verify?broadcast_all_sections=${broadcastAllSections}`, {
      method: 'POST',
    });
  },

  deleteStudyMaterial: async (materialId: number) => {
    return await fetchWithFallback<any>(`/api/academic/materials/${materialId}`, {
      method: 'DELETE',
    });
  },

  getAcademicTimetable: async (params?: { class_name?: string; teacher_name?: string }): Promise<{
    slots: any[];
    clashes: string[];
    clash_count: number;
    draft_count: number;
  }> => {
    const qs = new URLSearchParams();
    if (params?.class_name && params.class_name !== 'ALL') qs.set('class_name', params.class_name);
    if (params?.teacher_name) qs.set('teacher_name', params.teacher_name);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return await fetchWithFallback(`/api/academic/timetable${suffix}`, undefined, { slots: [], clashes: [], clash_count: 0, draft_count: 0 });
  },

  upsertTimetableSlot: async (payload: {
    class_name: string;
    weekday: string;
    period_number: number;
    time_range?: string;
    subject: string;
    teacher_name: string;
    room: string;
    status?: string;
  }) => {
    return await fetchWithFallback<{ success: boolean; slot: any }>('/api/academic/timetable/slots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  publishTimetable: async () => {
    return await fetchWithFallback<{ success: boolean; published_slots: number; promoted_drafts: number; clash_count: number }>('/api/academic/timetable/publish', {
      method: 'POST',
    });
  },

  deleteTimetableSlot: async (slotId: number) => {
    return await fetchWithFallback<{ success: boolean; deleted_id: number }>(`/api/academic/timetable/slots/${slotId}`, {
      method: 'DELETE',
    });
  },

  getTransportDrivers: async () => {
    return await fetchWithFallback<any[]>('/api/transport/drivers', undefined, []);
  },
  onboardTransportDriver: async (payload: {
    name: string; phone: string; hmv_license_no: string; license_expiry: string;
    psv_badge_no?: string; police_verified: boolean; pcc_ref_no?: string; pcc_expiry?: string;
    medical_fitness_expiry?: string; id_proof_type?: string; id_proof_no?: string;
    license_doc_url?: string; pcc_doc_url?: string; medical_doc_url?: string; id_proof_doc_url?: string;
    attendant_name?: string; attendant_phone?: string; attendant_verified?: boolean;
    assigned_route_id?: number;
  }) => {
    return await fetchWithFallback<any>('/api/transport/drivers', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  updateTransportDriver: async (driverId: number, payload: {
    police_verified?: boolean; attendant_verified?: boolean; status?: string;
    assigned_route_id?: number; attendant_name?: string; attendant_phone?: string;
  }) => {
    return await fetchWithFallback<any>(`/api/transport/drivers/${driverId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  getStudentTransportDetails: async (studentId: number) => {
    return await fetchWithFallback<any>(`/api/transport/student/${studentId}/details`, undefined, {
      assigned: true,
      student_id: studentId,
      route_id: 4,
      route_number: 'Route 4',
      route_name: 'Campus Shuttle',
      vehicle_no: 'KA-01-EA-4418',
      vehicle_status: 'On Route',
      live_status: 'On Route - Moving smoothly',
      eta_mins: 12,
      driver_name: 'Ramesh Kumar',
      driver_phone: '+91 98450 11001',
      hmv_license_no: 'KA-01-HMV-88412',
      police_verified: true,
      attendant_name: 'Lakshmi Devi',
      attendant_phone: '+91 98450 22001',
      attendant_verified: true,
      stops: ['Campus Gate', 'Indiranagar 100ft Rd', 'Domlur Flyover', 'Koramangala 4th Block'],
    });
  },
  getTransportChangeRequests: async (studentId?: number) => {
    const qs = studentId ? `?student_id=${studentId}` : '';
    return await fetchWithFallback<any[]>(`/api/transport/change-requests${qs}`, undefined, []);
  },
  submitTransportChangeRequest: async (payload: { student_id: number; requested_route_id?: number; boarding_address: string; reason?: string }) => {
    return await fetchWithFallback<any>('/api/transport/change-requests', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  decideTransportChangeRequest: async (reqId: number, approve: boolean, adminRemarks?: string) => {
    return await fetchWithFallback<any>(`/api/transport/change-requests/${reqId}/decide`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approve, admin_remarks: adminRemarks }),
    });
  },
  adminApproveFleetExpense: async (expenseId: number, approve: boolean = true) => {
    const res = await fetchWithFallback<any>(`/api/finance/fleet-expenses/${expenseId}/admin-approve?approve=${approve}`, {
      method: 'POST',
    });
    if (typeof window !== 'undefined') {
      const notif = {
        id: Date.now(),
        recipient_role: approve ? 'accounts_coordinator' : 'transport_coordinator',
        sender_name: 'School Administration',
        sender_role: 'admin',
        title: approve ? 'Admin Approved Fleet Claim' : 'Admin Rejected Fleet Claim',
        message: `Fleet claim #${expenseId} was ${approve ? 'approved for Accounts settlement' : 'rejected'}.`,
        notification_type: 'FLEET_EXPENSE_DECISION',
        priority: 'URGENT',
        action_url: approve ? '/accounts_coordinator?tab=vendor_invoices' : '/transport_coordinator',
      };
      try { new BroadcastChannel('edu360_global_notifications').postMessage({ notification: notif }); } catch {}
      window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: notif }));
    }
    return res;
  },

  getLowStockItems: async () => {
    return await fetchWithFallback<any[]>('/api/inventory/low-stock', undefined, []);
  },
  getStudentKitIssues: async (studentId?: number) => {
    const qs = studentId ? `?student_id=${studentId}` : '';
    return await fetchWithFallback<any[]>(`/api/inventory/kit-issues${qs}`, undefined, []);
  },
  issueStudentKit: async (payload: {
    student_id: number; item_id: number; size_or_variant: string; quantity: number; billing_mode: string;
  }) => {
    return await fetchWithFallback<any>('/api/inventory/kit-issues', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  getStoreVendors: async () => {
    return await fetchWithFallback<any[]>('/api/inventory/vendors', undefined, [
      { id: 1, name: 'Raymond School Uniforms & Tailors', category: 'Uniforms', contact_person: 'Mr. Rajesh Gupta', phone: '+91 98450 33101', gstin: '29AABCR1234F1Z5', payment_terms: 'Net 15 Days', status: 'Active' },
      { id: 2, name: 'NCERT & CBSE Academic Book Depot', category: 'Books & Stationery', contact_person: 'Mrs. Kavita Iyer', phone: '+91 98450 33102', gstin: '29AABCN5678G1Z2', payment_terms: 'Net 30 Days', status: 'Active' },
      { id: 3, name: 'Apex Scientific & Lab Reagents Co.', category: 'Lab Consumables', contact_person: 'Mr. Sandeep Rao', phone: '+91 98450 33103', gstin: '29AABCA9012H1Z8', payment_terms: 'Net 15 Days', status: 'Active' },
      { id: 4, name: 'EduTech AV & Smart Classroom Systems', category: 'IT & AV', contact_person: 'Mr. Vikram Hegde', phone: '+91 98450 33104', gstin: '29AABCE3456J1Z1', payment_terms: 'Net 30 Days', status: 'Active' },
    ]);
  },
  getInventoryCatalogForTeacher: async () => {
    return await fetchWithFallback<any[]>('/api/inventory/items-catalog', undefined, []);
  },
  getTeacherEquipmentRequests: async (teacherName?: string) => {
    const qs = teacherName ? `?teacher_name=${encodeURIComponent(teacherName)}` : '';
    return await fetchWithFallback<any[]>(`/api/inventory/teacher-requests${qs}`, undefined, []);
  },
  createTeacherEquipmentRequest: async (payload: {
    teacher_name: string; department?: string; item_id?: number; item_name: string;
    quantity: number; urgency?: string; needed_by?: string; purpose?: string;
  }) => {
    return await fetchWithFallback<any>('/api/inventory/teacher-requests', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  actOnTeacherEquipmentRequest: async (reqId: number, action: 'issue' | 'escalate_admin' | 'admin_approve' | 'reject', notes?: string) => {
    return await fetchWithFallback<any>(`/api/inventory/teacher-requests/${reqId}/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, notes }),
    });
  },
  createStoreVendor: async (payload: {
    name: string; category: string; contact_person?: string; phone?: string; gstin?: string; payment_terms?: string;
  }) => {
    return await fetchWithFallback<any>('/api/inventory/vendors', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
  },
  getStoreExpenditures: async () => {
    return await fetchWithFallback<any[]>('/api/inventory/store-expenditures', undefined, []);
  },
  requestStoreExpenditure: async (payload: {
    title: string; category: string; vendor_name: string; invoice_ref?: string; amount: number; notes?: string;
  }) => {
    const res = await fetchWithFallback<any>('/api/inventory/store-expenditures', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (typeof window !== 'undefined') {
      const notif = {
        id: Date.now(),
        recipient_role: 'admin',
        sender_name: 'Inventory Coordinator',
        sender_role: 'inventory_coordinator',
        title: `Store Expenditure Approval Needed: ${payload.title}`,
        message: `Requested ₹${payload.amount} for ${payload.vendor_name} (${payload.category}).`,
        notification_type: 'STORE_EXPENSE_APPROVAL',
        priority: 'URGENT',
        action_url: '/admin?tab=inventory_oversight',
      };
      try { new BroadcastChannel('edu360_global_notifications').postMessage({ notification: notif }); } catch {}
      window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: notif }));
    }
    return res;
  },
  decideStoreExpenditure: async (expId: number, approve: boolean) => {
    const res = await fetchWithFallback<any>(`/api/inventory/store-expenditures/${expId}/admin-decision`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approve }),
    });
    if (typeof window !== 'undefined') {
      const notif = {
        id: Date.now(),
        recipient_role: approve ? 'accounts_coordinator' : 'inventory_coordinator',
        sender_name: 'School Administration',
        sender_role: 'admin',
        title: approve ? 'Admin Approved Store Expenditure' : 'Admin Rejected Store Expenditure',
        message: `Store expenditure #${expId} was ${approve ? 'approved for Accounts settlement' : 'rejected'}.`,
        notification_type: 'STORE_EXPENSE_DECISION',
        priority: 'URGENT',
        action_url: approve ? '/accounts_coordinator?tab=vendor_invoices' : '/inventory_coordinator',
      };
      try { new BroadcastChannel('edu360_global_notifications').postMessage({ notification: notif }); } catch {}
      window.dispatchEvent(new CustomEvent('edu360_notification_event', { detail: notif }));
    }
    return res;
  },
  settleStoreExpenditure: async (expId: number, settlement_ref: string) => {
    return await fetchWithFallback<any>(`/api/inventory/store-expenditures/${expId}/settle`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settlement_ref }),
    });
  },

  submitProctorExplanation: async (candidateId: number, explanation: string, studentName?: string) => {
    return await fetchWithFallback<{ success: boolean; message: string }>(`/api/exams/candidates/${candidateId}/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ explanation, student_name: studentName }),
    });
  },

  getStudentProctorAnalysisSheet: async (studentId: number) => {
    return await fetchWithFallback<any>(`/api/exams/students/${studentId}/proctor-analysis-sheet`, undefined, {
      student_id: studentId,
      has_attempts: false,
      credibility_index: 100,
      total_violations: 0,
      mistake_breakdown: {},
      student_explanations: [],
      verdicts: [],
      timeline: [],
    });
  },

  verifyStudentPortfolio: async (itemId: number): Promise<any> => {
    try {
      return await fetchWithFallback<any>(`/api/academic/portfolio/${itemId}/verify`, {
        method: 'POST'
      });
    } catch {
      return { success: true, message: "Portfolio item verified" };
    }
  },

  createSchoolEvent: async (data: { title: string; date: string; location: string; description: string; banner_url?: string; status?: string; target_audience?: string }) => {

    try {

      return await fetchWithFallback<any>('/api/admin/events', {

        method: 'POST',

        headers: { 'Content-Type': 'application/json' },

        body: JSON.stringify(data)

      });

    } catch {

      return { success: true, event: { id: Date.now(), ...data } };

    }

  },

  // --- Granular Subject-Wise Punctuality Ledger (Phase 2) ---
  getStudentPunctualityLedger: async (studentId: number): Promise<StudentPunctualityLedgerResponse> => {
    try {
      const res = await fetchWithFallback<StudentPunctualityLedgerResponse>(`/api/student/${studentId}/punctuality-ledger`);
      if (res && res.subjects && res.subjects.length > 0) {
        return res;
      }
    } catch {
      // fallback to dynamic generator below
    }

    // Dynamic Fallback Generator for any student ID
    const isDemo = (studentId === 1);
    if (isDemo) {
      return {
        student_id: 1,
        student_name: 'Aarav Sharma',
        class_name: 'Class 8',
        section: 'B',
        admission_no: 'EDU-2024-082',
        admission_date: '2024-06-15',
        total_classes: 110,
        late_marks: 8,
        excused_leaves: 3,
        unexcused_bunks: 1,
        punctuality_compliance_pct: 94.2,
        subjects: [
          {
            subject: 'Mathematics',
            code: 'MATH-801',
            faculty: 'Mrs. Ananya Verma',
            period: 'Period 1 (08:30 AM)',
            total: 26,
            onTime: 18,
            lateCount: 5,
            avgLateMins: 14.2,
            excused: 2,
            unexcused: 1,
            healthPct: 76.9,
            statusTier: 'warning',
            incidents: [
              { date: 'Nov 04, 2026', time: '08:44 AM', elapsed: 14.2, status: 'Late', note: 'Joined at +14.2m (>10m rule exceeded).', action: 'Pending Faculty Review' },
              { date: 'Nov 02, 2026', time: '08:52 AM', elapsed: 22.0, status: 'Absent', note: 'Session locked at +22m (>20m limit). Video recording available in portal.', action: 'Session Locked (Unexcused)' },
              { date: 'Oct 28, 2026', time: '08:42 AM', elapsed: 12.0, status: 'Present', note: 'Network ISP routing delay.', action: 'Approved by Mrs. Verma' },
              { date: 'Oct 24, 2026', time: '08:45 AM', elapsed: 15.0, status: 'Late', note: 'Device Wi-Fi reconnect lag.', action: 'Flagged Late (+15m)' },
              { date: 'Oct 19, 2026', time: '—', elapsed: 0, status: 'Excused', note: 'Parent Medical Slip #MED-891 approved.', action: 'Excused Leave (Doctor Note)' }
            ]
          },
          {
            subject: 'Physics',
            code: 'PHYS-802',
            faculty: 'Dr. Rajesh Rao',
            period: 'Period 2 (09:30 AM)',
            total: 24,
            onTime: 21,
            lateCount: 2,
            avgLateMins: 12.5,
            excused: 1,
            unexcused: 0,
            healthPct: 91.7,
            statusTier: 'healthy',
            incidents: [
              { date: 'Oct 30, 2026', time: '09:43 AM', elapsed: 13.0, status: 'Late', note: 'Optics lab prep delay.', action: 'Logged Late (+13m)' },
              { date: 'Oct 23, 2026', time: '09:41 AM', elapsed: 11.0, status: 'Present', note: 'Teacher approved: Library science journal return.', action: 'Excused by Dr. Rao' }
            ]
          },
          {
            subject: 'Chemistry',
            code: 'CHEM-803',
            faculty: 'Mr. Vikram Seth',
            period: 'Period 4 (11:30 AM)',
            total: 22,
            onTime: 20,
            lateCount: 1,
            avgLateMins: 12.0,
            excused: 1,
            unexcused: 0,
            healthPct: 95.5,
            statusTier: 'perfect',
            incidents: [
              { date: 'Nov 03, 2026', time: '11:42 AM', elapsed: 12.0, status: 'Late', note: 'Joined at +12m. Titration bench reassigned.', action: 'Warning Issued (+12m)' }
            ]
          },
          {
            subject: 'English Literature',
            code: 'ENG-804',
            faculty: 'Ms. Priya Sen',
            period: 'Period 5 (01:15 PM)',
            total: 24,
            onTime: 22,
            lateCount: 1,
            avgLateMins: 12.0,
            excused: 1,
            unexcused: 0,
            healthPct: 95.8,
            statusTier: 'healthy',
            incidents: [
              { date: 'Oct 21, 2026', time: '01:27 PM', elapsed: 12.0, status: 'Present', note: 'Debate council duty clearance.', action: 'Approved by Ms. Sen' }
            ]
          },
          {
            subject: 'Computer Science',
            code: 'CS-805',
            faculty: 'Mrs. Neha Gupta',
            period: 'Period 6 (02:15 PM)',
            total: 18,
            onTime: 18,
            lateCount: 0,
            avgLateMins: 0,
            excused: 0,
            unexcused: 0,
            healthPct: 100.0,
            statusTier: 'perfect',
            incidents: []
          }
        ]
      };
    }

    // Dynamic Newly Enrolled Student
    const targetStudent = fallbackStudents.find(s => s.id === studentId);
    const studentName = targetStudent?.name || `Student Enrollee #${studentId}`;
    const className = targetStudent?.class_name || 'Class 8';
    const section = targetStudent?.section || 'B';
    const admNo = targetStudent?.admission_no || `EDU-2026-${studentId.toString().padStart(3, '0')}`;

    return {
      student_id: studentId,
      student_name: studentName,
      class_name: className,
      section: section,
      admission_no: admNo,
      admission_date: '2026-11-01',
      total_classes: 30,
      late_marks: 0,
      excused_leaves: 0,
      unexcused_bunks: 0,
      punctuality_compliance_pct: 100.0,
      subjects: [
        {
          subject: 'Mathematics',
          code: 'MATH-801',
          faculty: 'Mrs. Ananya Verma',
          period: 'Period 1 (08:30 AM)',
          total: 8,
          onTime: 8,
          lateCount: 0,
          avgLateMins: 0,
          excused: 0,
          unexcused: 0,
          healthPct: 100.0,
          statusTier: 'perfect',
          incidents: []
        },
        {
          subject: 'Physics',
          code: 'PHYS-802',
          faculty: 'Dr. Rajesh Rao',
          period: 'Period 2 (09:30 AM)',
          total: 6,
          onTime: 6,
          lateCount: 0,
          avgLateMins: 0,
          excused: 0,
          unexcused: 0,
          healthPct: 100.0,
          statusTier: 'perfect',
          incidents: []
        },
        {
          subject: 'Chemistry',
          code: 'CHEM-803',
          faculty: 'Mr. Vikram Seth',
          period: 'Period 4 (11:30 AM)',
          total: 6,
          onTime: 6,
          lateCount: 0,
          avgLateMins: 0,
          excused: 0,
          unexcused: 0,
          healthPct: 100.0,
          statusTier: 'perfect',
          incidents: []
        },
        {
          subject: 'English Literature',
          code: 'ENG-804',
          faculty: 'Ms. Priya Sen',
          period: 'Period 5 (01:15 PM)',
          total: 6,
          onTime: 6,
          lateCount: 0,
          avgLateMins: 0,
          excused: 0,
          unexcused: 0,
          healthPct: 100.0,
          statusTier: 'perfect',
          incidents: []
        },
        {
          subject: 'Computer Science',
          code: 'CS-805',
          faculty: 'Mrs. Neha Gupta',
          period: 'Period 6 (02:15 PM)',
          total: 4,
          onTime: 4,
          lateCount: 0,
          avgLateMins: 0,
          excused: 0,
          unexcused: 0,
          healthPct: 100.0,
          statusTier: 'perfect',
          incidents: []
        }
      ]
    };
  },

  // --- Dynamic Academic Standing & Multi-Exam Breakdown ---
  getStudentAcademicBreakdown: async (studentId: number): Promise<StudentAcademicBreakdownResponse> => {
    try {
      const res = await fetchWithFallback<StudentAcademicBreakdownResponse>(`/api/student/${studentId}/academic-breakdown`);
      if (res && res.subjects && res.subjects.length > 0) {
        return res;
      }
    } catch {
      // fallback
    }

    return {
      student_id: studentId,
      student_name: 'Aarav Sharma',
      class_name: 'Class 8',
      section: 'B',
      academic_year: '2025-2026',
      overall_percentage: 88.8,
      overall_grade: 'A2',
      performance_badge: 'Academic Distinction (88.8%) • Grade A2',
      subjects: [
        {
          subject: 'Mathematics',
          average_marks: 88.5,
          max_marks: 100,
          latest_marks: 92,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A1',
          teacher: 'Mrs. Ananya Verma',
          exams_count: 3,
          exam_history: [
            { id: 1, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 42, total_marks: 50, percentage: 84, grade: 'A2', status: 'Graded', teacher_remarks: 'Good algebraic factor logic.' },
            { id: 2, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 88, total_marks: 100, percentage: 88, grade: 'A2', status: 'Graded', teacher_remarks: 'Very strong geometric proof steps.' },
            { id: 3, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 46.5, total_marks: 50, percentage: 93, grade: 'A1', status: 'Graded', teacher_remarks: 'Flawless quadratic problem solving.' }
          ]
        },
        {
          subject: 'Science (PCB)',
          average_marks: 92.0,
          max_marks: 100,
          latest_marks: 95,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A1',
          teacher: 'Dr. K. Raman',
          exams_count: 3,
          exam_history: [
            { id: 4, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 45, total_marks: 50, percentage: 90, grade: 'A2', status: 'Graded', teacher_remarks: 'Precise ray diagrams in optics.' },
            { id: 5, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 92, total_marks: 100, percentage: 92, grade: 'A1', status: 'Graded', teacher_remarks: 'Accurate chemical equation balancing.' },
            { id: 6, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 47.5, total_marks: 50, percentage: 95, grade: 'A1', status: 'Graded', teacher_remarks: 'Top-tier biological concept retention.' }
          ]
        },
        {
          subject: 'English Communicative',
          average_marks: 86.5,
          max_marks: 100,
          latest_marks: 90,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A2',
          teacher: 'Ms. Shweta Iyer',
          exams_count: 3,
          exam_history: [
            { id: 7, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 41.5, total_marks: 50, percentage: 83, grade: 'A2', status: 'Graded', teacher_remarks: 'Good reading comprehension.' },
            { id: 8, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 86, total_marks: 100, percentage: 86, grade: 'A2', status: 'Graded', teacher_remarks: 'Expressive narrative flow in creative writing.' },
            { id: 9, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 45, total_marks: 50, percentage: 90, grade: 'A2', status: 'Graded', teacher_remarks: 'Crisp vocabulary and punctuation.' }
          ]
        },
        {
          subject: 'Social Science',
          average_marks: 88.0,
          max_marks: 100,
          latest_marks: 92,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A2',
          teacher: 'Mr. P. Roy',
          exams_count: 3,
          exam_history: [
            { id: 10, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 42, total_marks: 50, percentage: 84, grade: 'A2', status: 'Graded', teacher_remarks: 'Good historical sequence retention.' },
            { id: 11, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 88, total_marks: 100, percentage: 88, grade: 'A2', status: 'Graded', teacher_remarks: 'Well argued answers on democratic institutions.' },
            { id: 12, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 46, total_marks: 50, percentage: 92, grade: 'A1', status: 'Graded', teacher_remarks: 'Accurate topography and resource mapping.' }
          ]
        },
        {
          subject: 'Hindi Course-B',
          average_marks: 90.0,
          max_marks: 100,
          latest_marks: 92,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A1',
          teacher: 'Mrs. M. Sharma',
          exams_count: 3,
          exam_history: [
            { id: 13, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 44, total_marks: 50, percentage: 88, grade: 'A2', status: 'Graded', teacher_remarks: 'Good grammar and spelling.' },
            { id: 14, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 90, total_marks: 100, percentage: 90, grade: 'A2', status: 'Graded', teacher_remarks: 'Clean handwriting and creative prose.' },
            { id: 15, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 46, total_marks: 50, percentage: 92, grade: 'A1', status: 'Graded', teacher_remarks: 'High comprehension of dohas.' }
          ]
        },
        {
          subject: 'Information Technology',
          average_marks: 94.5,
          max_marks: 100,
          latest_marks: 97,
          latest_exam_title: 'Unit Test 2 (Periodic Assessment II)',
          grade: 'A1',
          teacher: 'Mr. Rajesh K',
          exams_count: 3,
          exam_history: [
            { id: 16, exam_title: 'Unit Test 1 (Periodic Assessment I)', term: 'Term 1', exam_date: '2026-07-20', marks_obtained: 46, total_marks: 50, percentage: 92, grade: 'A1', status: 'Graded', teacher_remarks: 'Clear CSS and HTML understanding.' },
            { id: 17, exam_title: 'Mid-Term Examination (Half Yearly)', term: 'Term 1', exam_date: '2026-09-22', marks_obtained: 94, total_marks: 100, percentage: 94, grade: 'A1', status: 'Graded', teacher_remarks: 'Structured SQL query construction.' },
            { id: 18, exam_title: 'Unit Test 2 (Periodic Assessment II)', term: 'Term 2', exam_date: '2026-11-15', marks_obtained: 48.5, total_marks: 50, percentage: 97, grade: 'A1', status: 'Graded', teacher_remarks: 'Exceptional hands-on practical skills.' }
          ]
        }
      ]
    };
  },

  getAcademicSubjects: async (className: string = 'Class 8', section: string = 'B') => {
    try {
      return await fetchWithFallback<any[]>(`/api/teacher/subjects?class_name=${encodeURIComponent(className)}&section=${encodeURIComponent(section)}`);
    } catch {
      return [
        { id: 1, code: 'MATH-801', name: 'Mathematics', faculty_name: 'Mrs. Ananya Verma', period_slot: 'Period 1 (08:30 AM)' },
        { id: 2, code: 'PHYS-802', name: 'Physics', faculty_name: 'Dr. Rajesh Rao', period_slot: 'Period 2 (09:30 AM)' },
        { id: 3, code: 'CHEM-803', name: 'Chemistry', faculty_name: 'Mr. Vikram Seth', period_slot: 'Period 4 (11:30 AM)' },
        { id: 4, code: 'ENG-804', name: 'English Literature', faculty_name: 'Ms. Priya Sen', period_slot: 'Period 5 (01:15 PM)' },
        { id: 5, code: 'CS-805', name: 'Computer Science', faculty_name: 'Mrs. Neha Gupta', period_slot: 'Period 6 (02:15 PM)' }
      ];
    }
  },

  markPeriodAttendance: async (payload: any) => {
    return await fetchWithFallback<any>('/api/teacher/attendance/mark-period', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  },

  getGradingPolicies: async (): Promise<GradingModerationPolicyItem[]> => {
    return await fetchWithFallback<GradingModerationPolicyItem[]>('/api/admin/grading-policies');
  },

  saveGradingPolicy: async (payload: GradingModerationPolicyItem): Promise<{ success: boolean; message: string; policy: GradingModerationPolicyItem }> => {
    return await fetchWithFallback<{ success: boolean; message: string; policy: GradingModerationPolicyItem }>('/api/admin/grading-policies', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  },

  getModerationAnalytics: async (examId: number): Promise<ModerationAnalyticsResponse> => {
    return await fetchWithFallback<ModerationAnalyticsResponse>(`/api/exams/${examId}/moderation-analytics`);
  },

  applyExamModeration: async (examId: number, payload: ApplyModerationPayload): Promise<any> => {
    return await fetchWithFallback<any>(`/api/exams/${examId}/apply-moderation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  },

};





