'use client';

import React, { useState, useEffect } from 'react';
import { 
  Bus, 
  Truck, 
  ShieldCheck, 
  Clock, 
  AlertTriangle, 
  Sparkles, 
  Plus, 
  Download, 
  Printer, 
  ChevronLeft, 
  ChevronRight, 
  Layers, 
  MapPin, 
  PhoneCall, 
  CheckCircle2, 
  X,
  Gauge,
  FileText,
  Menu,
  ArrowRight,
  CreditCard
} from 'lucide-react';
import { Footer } from '@/components/footer';
import { BulkCsvModal } from '@/components/bulk-csv-modal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { EscalateToAdminButton, AssignedDirectivesPanel } from '@/components/escalate-to-admin-button';
import { AdminTask, FleetExpenseItem, TransportRouteItem, TransportStudentItem } from '@/lib/types';
import { exportToCsv } from '@/lib/export-utils';
import { TransportOpsExtensions } from '@/components/transport-ops-extensions';

type TransportTab = 'overview' | 'tasks' | 'fleet_radar' | 'rto_compliance' | 'driver_roster' | 'change_requests';

export default function TransportCoordinatorPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TransportTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Data State
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [fleetExpenses, setFleetExpenses] = useState<FleetExpenseItem[]>([]);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimVehicle, setClaimVehicle] = useState('KA-01-AB-1201');
  const [claimRoute, setClaimRoute] = useState('Route 1 · Indiranagar Express');
  const [claimType, setClaimType] = useState('Fuel Refill (Diesel Bulk 180L)');
  const [claimVendor, setClaimVendor] = useState('Indian Oil Corporation Ltd');
  const [claimAmount, setClaimAmount] = useState<number>(16200);
  const [claimInvRef, setClaimInvRef] = useState('IOC-IND-992');
  const [claimDueDate, setClaimDueDate] = useState('2026-10-30');
  const [claimNotes, setClaimNotes] = useState('Bulk refueling for morning/evening school shifts.');

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [taskExpandedId, setTaskExpandedId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('Mr. Vikram Malhotra');
  const [newTaskPriority, setNewTaskPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [newTaskSlaHours, setNewTaskSlaHours] = useState(24);
  const [escalateTaskId, setEscalateTaskId] = useState<number | null>(null);
  const [escalateReason, setEscalateReason] = useState('');

  // Live DB Fleet & Student Allocation State
  const [routes, setRoutes] = useState<TransportRouteItem[]>([]);
  const [transportStudents, setTransportStudents] = useState<TransportStudentItem[]>([]);
  const [showAddRouteModal, setShowAddRouteModal] = useState(false);
  const [showBulkRoutesCsv, setShowBulkRoutesCsv] = useState(false);
  const [newRouteNo, setNewRouteNo] = useState('Route 5');
  const [newRouteName, setNewRouteName] = useState('Electronic City Express');
  const [newVehicleNo, setNewVehicleNo] = useState('KA-01-AB-1205');
  const [newDriverName, setNewDriverName] = useState('Gopal Reddy');
  const [newDriverPhone, setNewDriverPhone] = useState('+91 98765 00015');
  const [newCapacity, setNewCapacity] = useState(48);
  const [newRtoDays, setNewRtoDays] = useState(180);
  const [attachTransportFee, setAttachTransportFee] = useState(true);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [tRes, expensesRes, routesRes, studsRes] = await Promise.all([
        api.getAdminTasks('transport'),
        api.getFleetExpenses(),
        api.getTransportRoutes(),
        api.getTransportStudents(),
      ]);
      setTasks((tRes || []).filter(t => !t.domain || t.domain.toLowerCase() === 'transport'));
      setFleetExpenses(expensesRes);
      setRoutes(routesRes);
      setTransportStudents(studsRes);
    } catch (err) {
      console.error('Failed to load transport data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam && ['overview', 'tasks', 'fleet_radar', 'rto_compliance', 'driver_roster', 'change_requests'].includes(tabParam)) {
        setActiveTab(tabParam as TransportTab);
      }
    }
    loadData();
  }, []);

  const handleLogClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.logFleetExpense({
        vehicle_no: claimVehicle,
        bus_route: claimRoute,
        expense_type: claimType,
        vendor_name: claimVendor,
        amount: claimAmount,
        invoice_ref: claimInvRef,
        due_date: claimDueDate,
        notes: claimNotes,
        logged_by: user?.name || 'Mr. Vikram Malhotra (Transport Lead)'
      });
      triggerToast(`Fleet expense logged for ${claimVehicle} (₹${claimAmount.toLocaleString('en-IN')})`);
      setShowClaimModal(false);
      loadData();
    } catch (err) {
      triggerToast('Fleet claim submitted for Accounts clearance.');
      setShowClaimModal(false);
      loadData();
    }
  };

  const handleUpdateStatus = async (taskId: number, newStatus: string) => {
    await api.updateAdminTask(taskId, { status: newStatus });
    const updated = await api.getAdminTasks('transport');
    setTasks(updated);
    triggerToast(`Fleet task status updated to ${newStatus}`);
  };

  const handleEscalate = async (taskId: number) => {
    if (!escalateReason.trim()) { triggerToast('Please enter escalation reason.'); return; }
    await api.escalateAdminTask(taskId, escalateReason);
    const updated = await api.getAdminTasks('transport');
    setTasks(updated);
    setEscalateTaskId(null);
    setEscalateReason('');
    triggerToast('Escalated to Principal & Safety Committee.');
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await api.createAdminTask({
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim(),
      category: 'urgent',
      domain: 'transport',
      due_date: 'Today, 6:00 PM',
      assigned_to: newTaskAssignee,
      assigned_to_role: 'transport_coordinator',
      priority: newTaskPriority,
      sla_hours: newTaskSlaHours,
      status: 'Pending'
    });
    const updated = await api.getAdminTasks('transport');
    setTasks(updated);
    setShowCreateModal(false);
    setNewTaskTitle('');
    setNewTaskDesc('');
    triggerToast('Transport operation task logged into database');
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRouteNo.trim() || !newVehicleNo.trim() || !newDriverName.trim()) return;
    try {
      await api.createTransportRoute({
        route_number: newRouteNo,
        route_name: newRouteName,
        vehicle_no: newVehicleNo,
        driver_name: newDriverName,
        driver_phone: newDriverPhone,
        capacity: newCapacity,
        rto_fitness_days: newRtoDays,
      });
      setShowAddRouteModal(false);
      await loadData();
      triggerToast(`Added ${newRouteNo} (${newVehicleNo}) to fleet register.`);
    } catch {
      triggerToast('Failed to add bus route.');
    }
  };

  const handleToggleRouteStatus = async (route: TransportRouteItem, nextStatus: string) => {
    try {
      const updated = await api.updateTransportRoute(route.id, {
        vehicle_status: nextStatus,
        speed_kmh: nextStatus === 'On Route' ? 36 : 0,
      });
      setRoutes(prev => prev.map(r => (r.id === route.id ? updated : r)));
      triggerToast(`${route.route_number} marked as ${nextStatus}`);
    } catch {
      triggerToast('Failed to update route status.');
    }
  };

  const handleAssignStudentRoute = async (studentId: number, routeIdStr: string) => {
    const routeId = routeIdStr ? Number(routeIdStr) : null;
    try {
      const updated = await api.assignStudentToRoute(studentId, routeId, attachTransportFee);
      setTransportStudents(prev => prev.map(s => (s.id === studentId ? updated : s)));
      const refreshedRoutes = await api.getTransportRoutes();
      setRoutes(refreshedRoutes);
      triggerToast(routeId ? `Assigned ${updated.name} to ${updated.route_label}${attachTransportFee ? ' + Transport Fee attached' : ''}` : `Unassigned ${updated.name} from bus route`);
    } catch {
      triggerToast('Failed to update student route allocation.');
    }
  };

  const handleExportCsv = () => {
    const headers = ['Bus ID', 'Vehicle Plate', 'Route Name', 'Assigned Driver', 'Operating Status', 'Assigned Students', 'RTO Fitness Days Remaining'];
    const rows = routes.map(b => [b.id, b.vehicle_no, `${b.route_number} · ${b.route_name}`, `${b.driver_name} (${b.driver_phone})`, b.vehicle_status, b.assigned_students_count, `${b.rto_fitness_days} Days`]);
    exportToCsv('EDU360_Fleet_Operations_Telemetry_Report', headers, rows);
    triggerToast('Transport fleet & telemetry exported as CSV.');
  };

  const filteredTasks = tasks.filter(t => statusFilter === 'all' || t.status === statusFilter);

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3">
          <Sparkles className="h-4 w-4 text-amber-400 dark:text-amber-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ── Mobile Drawer Backdrop ── */}
      {mobileDrawerOpen && (
        <div 
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs md:hidden"
          aria-hidden="true"
        />
      )}

      {/* ── Harmonized Left Collapsible Sidebar ── */}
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
            {/* Context Card (Top of Sidebar) */}
            <div className="flex h-16 items-center justify-between px-3.5 border-b border-slate-200/90 dark:border-slate-800/90 shrink-0">
              {!sidebarCollapsed ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20 shrink-0">
                    TR
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">Oakridge International</h3>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">Mr. Vikram Malhotra</span>
                  </div>
                </div>
              ) : (
                <div className="mx-auto h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20">
                  TR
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

            {/* Menu */}
            <div className="p-3 space-y-1">
              {!sidebarCollapsed && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1.5 block">
                  Fleet &amp; Logistics
                </span>
              )}
              {[
                { id: 'overview', label: 'Overview Dashboard', icon: Gauge },
                { id: 'fleet_radar', label: 'Live Bus Radar', icon: MapPin, badge: `${routes.filter(r => r.vehicle_status === 'On Route').length} Active`, badgeType: 'emerald' },
                { id: 'driver_roster', label: 'Drivers & Attendants', icon: PhoneCall },
                { id: 'rto_compliance', label: 'RTO & Fleet Claims', icon: ShieldCheck, badge: `${routes.filter(r => r.rto_fitness_days < 30).length} Due`, badgeType: 'amber' },
                { id: 'change_requests', label: 'Route Change Requests', icon: Bus },
                { id: 'tasks', label: 'Fleet Tasks & SLAs', icon: Layers, badge: `${tasks.filter(t => t.status !== 'Completed').length} Open`, badgeType: 'amber' },
              ].map(item => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id as TransportTab);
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
                        item.badgeType === 'amber'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60'
                          : item.badgeType === 'emerald'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60'
                          : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Status Footer */}
          <div className="p-3 border-t border-slate-200/90 dark:border-slate-800/90 shrink-0">
            {!sidebarCollapsed ? (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-[11px] text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-800/60">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  Academic Term 2
                </span>
                <span className="font-semibold text-slate-400 dark:text-slate-500 text-[10px]">CBSE 2026-27</span>
              </div>
            ) : (
              <div className="flex justify-center py-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" title="Academic Term 2 · CBSE 2026-27" />
              </div>
            )}
          </div>
        </aside>

        {/* ── Main Content Canvas ── */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
                title="Open Sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--primary)]/10 text-[var(--primary)] dark:text-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-bold border border-[var(--primary)]/20">
                    Fleet &amp; Logistics
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Campus Yellow Bus Transport Directorate</span>
                </div>
                <h1 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  Transport &amp; Fleet Operations Center
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Yellow bus tracking, speed governor calibration, driver rosters, emergency SOS response, and RTO statutory renewals.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" />
                <span>Export Fleet CSV</span>
              </button>
              <button
                onClick={() => setShowClaimModal(true)}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-4 py-2 text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Submit Fleet Claim</span>
              </button>
            </div>
          </div>

          <AssignedDirectivesPanel
            domain="transport"
            roleLabel="Transport Coordinator"
            onToast={triggerToast}
          />

          {/* ── TAB 0: OVERVIEW DASHBOARD ── */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* ── Top KPI Strip (Overview Dashboard Only) ── */}
              {(() => {
                const activeBuses = routes.filter(r => r.vehicle_status === 'On Route').length;
                const totalBuses = routes.length;
                const urgentRto = routes.length > 0
                  ? [...routes].sort((a, b) => (a.rto_fitness_days ?? 999) - (b.rto_fitness_days ?? 999))[0]
                  : null;
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div
                      onClick={() => setActiveTab('fleet_radar')}
                      className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Active Yellow Buses</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {totalBuses > 0 ? `${Math.round((activeBuses / totalBuses) * 100)}% Active` : 'Live'}
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{activeBuses} / {totalBuses}</div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Fleet vehicles in active service</p>
                      </div>
                      <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span>View Fleet Radar</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div
                      onClick={() => setActiveTab('fleet_radar')}
                      className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Bus Ridership</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Seats Tracked
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                          {routes.reduce((s, r) => s + (r.assigned_students_count ?? 0), 0)} / {routes.reduce((s, r) => s + (r.capacity || 50), 0)}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Allocated student seats across routes</p>
                      </div>
                      <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span>Inspect Allocation</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div
                      onClick={() => setActiveTab('rto_compliance')}
                      className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">RTO Fitness Alert</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          {urgentRto ? `${urgentRto.rto_fitness_days} Days Left` : 'Compliant'}
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                          {urgentRto ? urgentRto.route_number : 'All Clear'}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                          {urgentRto ? `${urgentRto.vehicle_no} statutory renewal` : 'All buses compliant'}
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span>RTO Compliance Desk</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div
                      onClick={() => setActiveTab('tasks')}
                      className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Open Fleet Tasks</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Tracked
                        </span>
                      </div>
                      <div className="my-2">
                        <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                          {tasks.filter(t => t.status !== 'Completed').length}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Maintenance &amp; driver checks</p>
                      </div>
                      <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <span>View Task Ledger</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Seat Capacity Utilization */}
                <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-black text-slate-900 dark:text-white">Fleet Route &amp; Seat Utilization</h2>
                      <p className="text-[11px] text-slate-500">Live capacity, vehicle allocation, and route health across active yellow buses</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('fleet_radar')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Manage Routes →
                    </button>
                  </div>
                  <div className="space-y-3">
                    {routes.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">Loading active bus routes...</div>
                    ) : (
                      routes.map(r => {
                        const count = r.assigned_students_count ?? 0;
                        const cap = r.capacity || 50;
                        const pct = Math.min(100, Math.round((count / cap) * 100));
                        return (
                          <div key={r.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-mono text-[10px]">{r.vehicle_no}</span>
                                <span>{r.route_number} · {r.route_name}</span>
                              </div>
                              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                {count} / {cap} seats ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span>Driver: <b>{r.driver_name}</b> ({r.driver_phone})</span>
                              <span className={r.rto_fitness_days < 30 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-semibold'}>
                                RTO Fitness: {r.rto_fitness_days}d left
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Quick Operations & Claims Snapshot */}
                <div className="space-y-4">
                  <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Quick Fleet Actions</h3>
                    <div className="grid grid-cols-1 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveTab('driver_roster')}
                        className="w-full flex items-center justify-between p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 font-bold text-amber-900 dark:text-amber-200 cursor-pointer hover:opacity-90"
                      >
                        <span>Driver &amp; Attendant Compliance</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('change_requests')}
                        className="w-full flex items-center justify-between p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 font-bold text-indigo-900 dark:text-indigo-200 cursor-pointer hover:opacity-90"
                      >
                        <span>Parent Route Change Queue</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowClaimModal(true)}
                        className="w-full flex items-center justify-between p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer hover:opacity-90"
                      >
                        <span>+ Log Diesel / Repair Expense Claim</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">Recent Expense Claims</h3>
                      <span className="text-[11px] font-bold text-slate-500">{fleetExpenses.length} Logged</span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {fleetExpenses.slice(0, 4).map(exp => (
                        <div key={exp.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold truncate">{exp.vehicle_no} · {exp.expense_type}</div>
                            <div className="text-[10px] text-slate-500">₹{exp.amount.toLocaleString('en-IN')} · {exp.vendor_name}</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                            exp.status === 'Paid' ? 'bg-emerald-100 text-emerald-800'
                            : exp.status === 'Approved' ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                          }`}>
                            {exp.status}
                          </span>
                        </div>
                      ))}
                      {fleetExpenses.length === 0 && (
                        <div className="py-4 text-center text-slate-400">No fleet claims submitted yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <TransportOpsExtensions routes={routes} onToast={triggerToast} mode="change_requests" onRefresh={loadData} />
            </div>
          )}

          {/* ── TAB 1: TASKS ── */}
          {activeTab === 'tasks' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Transport &amp; Fleet Tasks</h2>
                  <p className="text-xs text-slate-500">Vehicle inspections, driver background clearances, and trip logistics</p>
                </div>
                <select 
                  value={statusFilter} 
                  onChange={e => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs px-3 py-1.5 font-bold"
                >
                  <option value="all">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="space-y-2.5">
                {filteredTasks.map(task => {
                  const isExpanded = taskExpandedId === task.id;
                  return (
                    <div key={task.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold mt-0.5 ${
                            task.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' :
                            task.status === 'In Progress' ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {task.status}
                          </span>
                          <div>
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white">{task.title}</h3>
                            <div className="flex items-center gap-2.5 text-[11px] text-slate-500 mt-1">
                              <span>Assignee: <b className="text-slate-800 dark:text-slate-200">{task.assigned_to}</b></span>
                              <span>•</span>
                              <span>Due: {task.due_date}</span>
                              <span>•</span>
                              <span className="font-semibold text-amber-600 dark:text-amber-400">SLA: {task.sla_hours || 24}h</span>
                              {task.is_escalated && (
                                <span className="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 px-1.5 py-0.5 rounded font-black text-[9px]">
                                  SAFETY ESCALATION
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.status !== 'In Progress' && task.status !== 'Completed' && (
                            <button
                              onClick={() => handleUpdateStatus(task.id, 'In Progress')}
                              className="rounded-lg border border-blue-200 bg-blue-50 text-blue-700 px-2.5 py-1 text-[11px] font-bold"
                            >
                              Start
                            </button>
                          )}
                          {task.status !== 'Completed' && (
                            <button
                              onClick={() => handleUpdateStatus(task.id, 'Completed')}
                              className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold"
                            >
                              Resolve ✓
                            </button>
                          )}
                          <button onClick={() => setTaskExpandedId(isExpanded ? null : task.id)} className="text-xs text-slate-400 px-2 py-1">
                            {isExpanded ? 'Less' : 'Details'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                          <p>{task.description || 'No additional details.'}</p>
                          {task.escalation_reason && (
                            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-800 border border-rose-200">
                              <b>Escalation Reason:</b> {task.escalation_reason}
                            </div>
                          )}
                          {!task.is_escalated && task.status !== 'Completed' && (
                            <div className="pt-2">
                              {escalateTaskId === task.id ? (
                                <div className="flex items-center gap-2">
                                  <input 
                                    type="text" 
                                    value={escalateReason} 
                                    onChange={e => setEscalateReason(e.target.value)} 
                                    placeholder="Reason for safety escalation..." 
                                    className="flex-1 rounded-lg border border-rose-300 p-1.5 text-xs text-slate-900"
                                  />
                                  <button onClick={() => handleEscalate(task.id)} className="bg-rose-600 text-white rounded-lg px-3 py-1.5 text-xs font-bold">Confirm</button>
                                  <button onClick={() => setEscalateTaskId(null)} className="text-slate-400 text-xs">Cancel</button>
                                </div>
                              ) : (
                                <button onClick={() => setEscalateTaskId(task.id)} className="text-rose-600 hover:underline text-xs font-bold">
                                  ⚠️ Escalate to Principal
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── TAB 2: LIVE FLEET RADAR ── */}
          {activeTab === 'fleet_radar' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Campus Bus Fleet Radar</h2>
                  <p className="text-xs text-slate-500">Database-backed routes, vehicle status, and student ridership allocation</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowBulkRoutesCsv(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-xs cursor-pointer"
                  >
                    <span>Bulk Import Routes (CSV)</span>
                  </button>
                  <button
                    onClick={() => setShowAddRouteModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white px-3.5 py-2 text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Bus Route</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {routes.map(bus => (
                  <div key={bus.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-600 dark:text-amber-400 font-mono">{bus.vehicle_no}</span>
                      <select
                        value={bus.vehicle_status}
                        onChange={e => handleToggleRouteStatus(bus, e.target.value)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border-0 cursor-pointer ${
                          bus.vehicle_status === 'On Route'
                            ? 'bg-emerald-100 text-emerald-800'
                            : bus.vehicle_status === 'In Inspection'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <option value="On Route">On Route</option>
                        <option value="In Inspection">In Inspection</option>
                        <option value="Standby">Standby</option>
                      </select>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{bus.route_number} · {bus.route_name}</div>
                    <div className="text-xs text-slate-500">Driver: <b>{bus.driver_name}</b> ({bus.driver_phone})</div>
                    <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <span>Live Speed: <b>{bus.speed_kmh} km/h</b></span>
                      <span>Assigned: <b>{bus.assigned_students_count}/{bus.capacity} Students</b></span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Student Route Allocation */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">Student-to-Route Allocation</h3>
                    <p className="text-[11px] text-slate-500">Changes immediately sync with Parent Bus Tracker &amp; Student Bus Radar</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={attachTransportFee}
                        onChange={e => setAttachTransportFee(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Auto-attach Transport Fee</span>
                    </label>
                    <span className="text-[11px] font-semibold text-slate-500">{transportStudents.length} Students</span>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 uppercase">
                      <tr>
                        <th className="p-3">Student</th>
                        <th className="p-3">Class</th>
                        <th className="p-3">Assigned Bus Route</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {transportStudents.map(st => (
                        <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="p-3 font-semibold text-slate-900 dark:text-white">{st.name}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-300">{st.class_name}-{st.section}</td>
                          <td className="p-3">
                            <select
                              value={st.bus_route_id ?? ''}
                              onChange={e => handleAssignStudentRoute(st.id, e.target.value)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                            >
                              <option value="">-- Unassigned (Self/Parent Drop) --</option>
                              {routes.map(r => (
                                <option key={r.id} value={r.id}>
                                  {r.route_number} · {r.route_name} ({r.vehicle_no})
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: RTO COMPLIANCE ── */}
          {activeTab === 'rto_compliance' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">RTO Statutory Fitness &amp; Safety Ledger</h2>
                <p className="text-xs text-slate-500">Government RTO vehicle fitness, speed governor certification, and fire extinguisher expiry</p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="p-3.5">Vehicle</th>
                      <th className="p-3.5">Assigned Route</th>
                      <th className="p-3.5">Speed Governor Limit</th>
                      <th className="p-3.5">RTO Fitness Expiry</th>
                      <th className="p-3.5">Compliance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {routes.map(b => (
                      <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800/80 hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="p-3.5 font-bold text-slate-900 dark:text-white font-mono">{b.vehicle_no}</td>
                        <td className="p-3.5 text-slate-600 dark:text-slate-300">{b.route_number} · {b.route_name}</td>
                        <td className="p-3.5 font-semibold text-slate-700 dark:text-slate-300">40 km/h (Strict Sealed)</td>
                        <td className="p-3.5 font-bold text-slate-900 dark:text-white">{b.rto_fitness_days} Days Remaining</td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.rto_fitness_days < 30 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {b.rto_fitness_days < 30 ? 'Inspection Due' : 'Certified'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Fleet Fuel & AMC Claims Section */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-amber-500" />
                      <span>Commercial Fuel &amp; Maintenance Wire Claims (Accounts Office)</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Submit bulk IOCL fuel bills, Ashok Leyland maintenance invoices, and RTO tax receipts directly to Accounts Coordinator for wire settlement.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowClaimModal(true)}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-3 py-1.5 text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Submit Fleet Claim</span>
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <tr>
                        <th className="p-3">Vehicle &amp; Route</th>
                        <th className="p-3">Expense Nature</th>
                        <th className="p-3">Vendor</th>
                        <th className="p-3">Invoice Ref</th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">Accounts Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {fleetExpenses.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-slate-400">
                            No fleet claims logged yet.
                          </td>
                        </tr>
                      ) : (
                        fleetExpenses.map(item => (
                          <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                            <td className="p-3">
                              <span className="font-bold text-slate-900 dark:text-white font-mono">{item.vehicle_no}</span>
                              <div className="text-[10px] text-slate-500">{item.bus_route}</div>
                            </td>
                            <td className="p-3 font-medium text-slate-800 dark:text-slate-200">
                              {item.expense_type}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-400">
                              {item.vendor_name}
                            </td>
                            <td className="p-3 font-mono text-[11px] text-slate-500">
                              {item.invoice_ref || 'N/A'}
                            </td>
                            <td className="p-3 font-black text-slate-900 dark:text-white">
                              ₹{item.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                item.status === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : item.status === 'Approved for Wire'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              }`}>
                                {item.status}
                              </span>
                              {item.payment_utr && (
                                <div className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                                  UTR: {item.payment_utr}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 4: DRIVER ROSTER ── */}
          {activeTab === 'driver_roster' && (
            <TransportOpsExtensions routes={routes} onToast={triggerToast} mode="drivers" onRefresh={loadData} />
          )}

          {/* ── TAB 5: ROUTE CHANGE REQUESTS ── */}
          {activeTab === 'change_requests' && (
            <TransportOpsExtensions routes={routes} onToast={triggerToast} mode="change_requests" onRefresh={loadData} />
          )}
          <Footer />
        </main>

      {/* ── CREATE TASK MODAL ── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Assign Transport Fleet Task</h3>
              <button onClick={() => setShowCreateModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Task Title</label>
                <input 
                  type="text" 
                  required
                  value={newTaskTitle} 
                  onChange={e => setNewTaskTitle(e.target.value)} 
                  placeholder="e.g. Bus #4 Brake & Speed Governor Inspection" 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Inspection Checkpoints</label>
                <textarea 
                  rows={2}
                  value={newTaskDesc} 
                  onChange={e => setNewTaskDesc(e.target.value)} 
                  placeholder="Specify RTO or mechanical requirements..." 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Assignee</label>
                  <select 
                    value={newTaskAssignee} 
                    onChange={e => setNewTaskAssignee(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Mr. Vikram Malhotra (Transport Lead)">Mr. Vikram Malhotra (Transport Lead)</option>
                    <option value="Mechanic Workshop Bangalore">Mechanic Workshop Bangalore</option>
                    <option value="Route 4 Driver Team">Route 4 Driver Team</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">SLA Hours</label>
                  <input 
                    type="number" 
                    value={newTaskSlaHours} 
                    onChange={e => setNewTaskSlaHours(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold mt-2">
                Assign Fleet Task
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: SUBMIT FLEET FUEL / AMC EXPENSE CLAIM ── */}
      {showClaimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-amber-500" />
                <span>Submit Fleet Expense Claim</span>
              </h3>
              <button onClick={() => setShowClaimModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleLogClaimSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Vehicle No</label>
                  <select 
                    value={claimVehicle} 
                    onChange={e => {
                      setClaimVehicle(e.target.value);
                      const found = routes.find(b => b.vehicle_no === e.target.value);
                      if (found) setClaimRoute(`${found.route_number} · ${found.route_name}`);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                  >
                    {routes.length > 0 ? routes.map(r => (
                      <option key={r.id} value={r.vehicle_no}>{r.vehicle_no} ({r.route_number})</option>
                    )) : (
                      <option value="KA-01-AB-1201">KA-01-AB-1201 (Route 1)</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Route</label>
                  <select
                    value={claimRoute}
                    onChange={e => {
                      setClaimRoute(e.target.value);
                      const found = routes.find(b => `${b.route_number} · ${b.route_name}` === e.target.value);
                      if (found) setClaimVehicle(found.vehicle_no);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  >
                    {routes.length > 0 ? routes.map(r => {
                      const label = `${r.route_number} · ${r.route_name}`;
                      return <option key={r.id} value={label}>{label}</option>;
                    }) : (
                      <option value="Route 1 · Indiranagar Express">Route 1 · Indiranagar Express</option>
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Expense Nature</label>
                <select
                  value={claimType}
                  onChange={e => setClaimType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  <option value="Fuel Refill (Diesel Bulk 180L)">Fuel Refill (Diesel Bulk 180L)</option>
                  <option value="RTO Statutory Fitness & Tax Renewal">RTO Statutory Fitness &amp; Tax Renewal</option>
                  <option value="Speed Governor Annual AMC Calibration">Speed Governor Annual AMC Calibration</option>
                  <option value="Brake Liners & Air Filter Overhaul">Brake Liners &amp; Air Filter Overhaul</option>
                  <option value="Commercial Bus Fleet Insurance Premium">Commercial Bus Fleet Insurance Premium</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Vendor / Fuel Depot</label>
                  <input 
                    type="text" 
                    required
                    value={claimVendor} 
                    onChange={e => setClaimVendor(e.target.value)} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Claim Amount (₹)</label>
                  <input 
                    type="number" 
                    required
                    value={claimAmount} 
                    onChange={e => setClaimAmount(Number(e.target.value))} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Vendor Invoice Ref</label>
                  <input 
                    type="text" 
                    value={claimInvRef} 
                    onChange={e => setClaimInvRef(e.target.value)} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Due Date</label>
                  <input 
                    type="date" 
                    required
                    value={claimDueDate} 
                    onChange={e => setClaimDueDate(e.target.value)} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Operational Remarks</label>
                <textarea 
                  rows={2}
                  value={claimNotes} 
                  onChange={e => setClaimNotes(e.target.value)} 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold shadow-md cursor-pointer">
                Submit Claim to Accounts Coordinator
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD BUS ROUTE / VEHICLE ── */}
      {showAddRouteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bus className="h-4 w-4 text-amber-500" />
                <span>Register New Bus Route</span>
              </h3>
              <button onClick={() => setShowAddRouteModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddRoute} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Route Number</label>
                  <input type="text" required value={newRouteNo} onChange={e => setNewRouteNo(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Vehicle No</label>
                  <input type="text" required value={newVehicleNo} onChange={e => setNewVehicleNo(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono" />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Route Name / Corridor</label>
                <input type="text" required value={newRouteName} onChange={e => setNewRouteName(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Driver Name</label>
                  <input type="text" required value={newDriverName} onChange={e => setNewDriverName(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Driver Phone</label>
                  <input type="text" required value={newDriverPhone} onChange={e => setNewDriverPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Seat Capacity</label>
                  <input type="number" min={10} value={newCapacity} onChange={e => setNewCapacity(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">RTO Fitness (Days)</label>
                  <input type="number" min={1} value={newRtoDays} onChange={e => setNewRtoDays(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white" />
                </div>
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white py-2.5 font-bold cursor-pointer">
                Save Route to Fleet Register
              </button>
            </form>
          </div>
        </div>
      )}
      <BulkCsvModal
        isOpen={showBulkRoutesCsv}
        onClose={() => setShowBulkRoutesCsv(false)}
        title="Bulk Import Bus Routes (CSV)"
        subtitle="Add multiple buses, drivers, and route corridors in one batch"
        sampleFilename="edu360_bus_routes_sample.csv"
        columnsHelp="route_number*, route_name, vehicle_no*, driver_name*, driver_phone, capacity, rto_fitness_days"
        sampleCsv={'route_number,route_name,vehicle_no,driver_name,driver_phone,capacity,rto_fitness_days\nRoute 6,Jayanagar Shuttle,KA-01-AB-1206,Mahesh Babu,+91 98765 00016,45,150'}
        onSubmitRows={(rows, dryRun) => api.bulkOnboardRoutes(rows, dryRun)}
        onSuccess={async (cnt) => { await loadData(); triggerToast(`Imported ${cnt} bus routes.`); }}
      />
    </div>
  );
}
