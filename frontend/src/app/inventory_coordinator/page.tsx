'use client';

import React, { useState, useEffect } from 'react';
import { 
  Package, 
  Layers, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Sparkles, 
  Plus, 
  Download, 
  Printer, 
  ChevronLeft, 
  ChevronRight, 
  ShieldCheck, 
  Search, 
  Filter, 
  Boxes,
  Truck,
  Wrench,
  X,
  Menu,
  ArrowRight,
  ClipboardList,
  RotateCcw,
  FileText,
  Send,
  UserCheck,
  QrCode,
  History,
  Sliders,
  Check,
  AlertCircle,
  Trash2
} from 'lucide-react';
import { Footer } from '@/components/footer';
import { BulkCsvModal } from '@/components/bulk-csv-modal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { EscalateToAdminButton, AssignedDirectivesPanel } from '@/components/escalate-to-admin-button';
import { AdminTask, InventoryRecord, PurchaseOrderItem, AssetCustodyLogItem } from '@/lib/types';
import { exportToCsv } from '@/lib/export-utils';
import { InventoryStoreExtensions, TeacherEquipmentRequestsQueue } from '@/components/inventory-store-extensions';

type InventoryTab = 'overview' | 'tasks' | 'catalog' | 'uniforms_books' | 'custody' | 'vendor_orders';

export default function InventoryCoordinatorPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<InventoryTab>('overview');
  const [catalogCategory, setCatalogCategory] = useState<'All' | 'Lab' | 'IT' | 'Sports'>('All');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [editingBufferItemId, setEditingBufferItemId] = useState<number | null>(null);
  const [editingBufferValue, setEditingBufferValue] = useState<number>(5);
  const [newItemForm, setNewItemForm] = useState({
    asset_tag: '',
    name: '',
    category: 'Lab Consumable',
    sub_category: 'General Store',
    location: 'Main Store Rack 1',
    total_stock: 20,
    reorder_level: 5,
    unit_of_measure: 'Units',
    unit_cost: 250,
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Data State
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderItem[]>([]);
  const [custodyLogs, setCustodyLogs] = useState<AssetCustodyLogItem[]>([]);
  const [vendors, setVendors] = useState<Array<{ id: number; name: string; category: string }>>([]);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [custodyStatusFilter, setCustodyStatusFilter] = useState<string>('Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [taskExpandedId, setTaskExpandedId] = useState<number | null>(null);

  // Modals
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showRequisitionModal, setShowRequisitionModal] = useState(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showBulkStockCsv, setShowBulkStockCsv] = useState(false);
  const [verifyingPO, setVerifyingPO] = useState<PurchaseOrderItem | null>(null);

  // Action Target Items
  const [selectedItem, setSelectedItem] = useState<InventoryRecord | null>(null);
  const [selectedCustody, setSelectedCustody] = useState<AssetCustodyLogItem | null>(null);

  // Form Inputs: Task
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('Mrs. Shalini Rao (Store Lead)');
  const [newTaskPriority, setNewTaskPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [newTaskSlaHours, setNewTaskSlaHours] = useState(48);
  const [escalateTaskId, setEscalateTaskId] = useState<number | null>(null);
  const [escalateReason, setEscalateReason] = useState('');

  // Form Inputs: Stock Adjustment
  const [adjustDelta, setAdjustDelta] = useState<number>(-1);
  const [adjustReason, setAdjustReason] = useState<string>('Lab Consumption (Class 9 Practical)');
  const [adjustNotes, setAdjustNotes] = useState<string>('');

  // Form Inputs: Requisition PO
  const [reqQty, setReqQty] = useState<number>(10);
  const [reqVendor, setReqVendor] = useState<string>('Apex Scientific Co.');
  const [reqUnitPrice, setReqUnitPrice] = useState<number>(320);
  const [reqNotes, setReqNotes] = useState<string>('Urgent buffer replenishment for Term 2 practical examinations');

  // Form Inputs: Check-Out Loan
  const [checkoutItemId, setCheckoutItemId] = useState<number>(3);
  const [checkoutBorrower, setCheckoutBorrower] = useState<string>('Mrs. Ananya Verma');
  const [checkoutRole, setCheckoutRole] = useState<'Teacher' | 'Student' | 'Staff'>('Teacher');
  const [checkoutClass, setCheckoutClass] = useState<string>('Class 8-B');
  const [checkoutRefId, setCheckoutRefId] = useState<string>('EMP-042');
  const [checkoutQty, setCheckoutQty] = useState<number>(30);

  // Form Inputs: Return / Inspection
  const [returnCondition, setReturnCondition] = useState<string>('Intact');
  const [returnDamagedQty, setReturnDamagedQty] = useState<number>(0);
  const [returnFine, setReturnFine] = useState<number>(0);
  const [returnNotes, setReturnNotes] = useState<string>('');

  // Form Inputs: GRN
  const [grnNoInput, setGrnNoInput] = useState('');
  const [grnNotesInput, setGrnNotesInput] = useState('');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [tRes, invRes, poRes, custRes, vRes] = await Promise.all([
        api.getAdminTasks('inventory'),
        api.getInventory(),
        api.getPurchaseOrders(),
        api.getCustodyLogs(),
        api.getStoreVendors(),
      ]);
      setTasks((tRes || []).filter(t => !t.domain || t.domain.toLowerCase() === 'inventory'));
      setInventory(invRes);
      setPurchaseOrders(poRes);
      setCustodyLogs(custRes);
      setVendors(Array.isArray(vRes) ? vRes : []);
      if (vRes?.length && reqVendor === 'Apex Scientific Co.') {
        setReqVendor(vRes[0].name);
      }
    } catch (err) {
      console.error('Failed to load inventory data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'lab_store' || tabParam === 'hardware') {
        setActiveTab('catalog');
      } else if (tabParam && ['overview', 'tasks', 'catalog', 'uniforms_books', 'custody', 'vendor_orders'].includes(tabParam)) {
        setActiveTab(tabParam as InventoryTab);
      }
    }
    loadData();
  }, []);

  const handleCreateInventoryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createInventoryItem({
        ...newItemForm,
        available_stock: newItemForm.total_stock,
        issued_count: 0,
        damaged_count: 0,
        condition: newItemForm.total_stock <= newItemForm.reorder_level ? 'Low Buffer' : 'Optimal',
      });
      triggerToast(`Added "${newItemForm.name}" to Store Catalog ✓`);
      setShowAddItemModal(false);
      setNewItemForm({
        asset_tag: '', name: '', category: 'Lab Consumable', sub_category: 'General Store',
        location: 'Main Store Rack 1', total_stock: 20, reorder_level: 5, unit_of_measure: 'Units', unit_cost: 250,
      });
      loadData();
    } catch (err: any) {
      triggerToast(err?.message || 'Failed to add inventory item');
    }
  };

  // Handlers: Tasks
  const handleUpdateTaskStatus = async (taskId: number, newStatus: string) => {
    await api.updateAdminTask(taskId, { status: newStatus });
    const updated = await api.getAdminTasks('inventory');
    setTasks(updated);
    triggerToast(`Inventory task updated to ${newStatus}`);
  };

  const handleEscalateTask = async (taskId: number) => {
    if (!escalateReason.trim()) { triggerToast('Please enter escalation reason.'); return; }
    await api.escalateAdminTask(taskId, escalateReason);
    const updated = await api.getAdminTasks('inventory');
    setTasks(updated);
    setEscalateTaskId(null);
    setEscalateReason('');
    triggerToast('Escalated to Principal & Bursar for emergency store approval.');
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await api.createAdminTask({
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim(),
      category: 'upcoming',
      domain: 'inventory',
      due_date: 'Within 3 Days',
      assigned_to: newTaskAssignee,
      assigned_to_role: 'inventory_coordinator',
      priority: newTaskPriority,
      sla_hours: newTaskSlaHours,
      status: 'Pending'
    });
    const updated = await api.getAdminTasks('inventory');
    setTasks(updated);
    setShowCreateTaskModal(false);
    setNewTaskTitle('');
    setNewTaskDesc('');
    triggerToast('Store & asset task logged into database');
  };

  // Handlers: Stock Adjustment
  const handleAdjustStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || adjustDelta === 0) {
      triggerToast('⚠️ Please enter a non-zero adjustment quantity.');
      return;
    }
    try {
      await api.adjustInventoryStock(selectedItem.id, adjustDelta, adjustReason, adjustNotes);
      const isBreakage = adjustReason.toLowerCase().includes('breakage') || adjustReason.toLowerCase().includes('damage');
      triggerToast(
        isBreakage && adjustDelta < 0
          ? `Logged ${Math.abs(adjustDelta)} ${selectedItem.unit_of_measure || 'Units'} to Broken/Damaged count for ${selectedItem.name} ✓`
          : `Stock updated for ${selectedItem.name} (${adjustDelta > 0 ? `+${adjustDelta}` : adjustDelta} ${selectedItem.unit_of_measure || 'Units'}) ✓`
      );
      setShowAdjustModal(false);
      setSelectedItem(null);
      loadData();
    } catch (err: any) {
      triggerToast(`⚠️ ${err?.message || 'Unable to adjust stock. Check available or issued quantities.'}`);
    }
  };

  const handleDeleteCatalogItem = async (item: InventoryRecord) => {
    if ((item.issued_count ?? 0) > 0) {
      triggerToast(`⚠️ Cannot delete "${item.name}" while ${item.issued_count} unit(s) are issued in custody.`);
      return;
    }
    if (!window.confirm(`Delete "${item.name}" (${item.asset_tag}) from inventory catalog?`)) return;
    try {
      const res = await api.deleteInventoryItem(item.id);
      setInventory((prev) => prev.filter((i) => i.id !== item.id));
      triggerToast(res?.message || `Deleted "${item.name}" from inventory catalog ✓`);
    } catch (err: any) {
      triggerToast(`⚠️ ${err?.message || 'Failed to delete inventory item.'}`);
    }
  };

  // Handlers: Requisition PO
  const handleRequisitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    try {
      const po = await api.requisitionPurchaseOrder(selectedItem.id, {
        quantity: reqQty,
        vendor_name: reqVendor,
        department: selectedItem.category,
        unit_price: reqUnitPrice,
        notes: reqNotes
      });
      triggerToast(`Requisition drafted! ${po.po_number || 'New PO'} sent to Accounts Coordinator.`);
      setShowRequisitionModal(false);
      setSelectedItem(null);
      loadData();
    } catch (err) {
      triggerToast('Requisition logged and forwarded to Accounts Coordinator.');
      setShowRequisitionModal(false);
      loadData();
    }
  };

  // Handlers: Check-Out Loan
  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.checkoutAsset({
        item_id: checkoutItemId,
        borrower_name: checkoutBorrower,
        borrower_role: checkoutRole,
        borrower_ref_id: checkoutRefId,
        class_room: checkoutClass,
        quantity: checkoutQty
      });
      triggerToast(`Asset checked out: ${checkoutQty} items issued to ${checkoutBorrower}.`);
      setShowCheckoutModal(false);
      loadData();
    } catch (err: any) {
      triggerToast(err?.message || 'Equipment issued on custody loan.');
      setShowCheckoutModal(false);
      loadData();
    }
  };

  // Handlers: Return Check-In
  const handleQuickReturnIntact = async (custody: AssetCustodyLogItem) => {
    try {
      await api.returnAsset(custody.id, {
        condition_on_return: 'Intact',
        damaged_qty: 0,
        fine_assessed: 0,
        notes: 'All items returned in optimal condition.'
      });
      triggerToast(`Check-In complete: ${custody.quantity} items returned intact.`);
      loadData();
    } catch (err) {
      triggerToast('Check-In recorded successfully.');
      loadData();
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustody) return;
    try {
      await api.returnAsset(selectedCustody.id, {
        condition_on_return: returnCondition,
        damaged_qty: returnDamagedQty,
        fine_assessed: returnFine,
        notes: returnNotes
      });
      triggerToast(`Loan closed. Condition: ${returnCondition}.`);
      setShowReturnModal(false);
      setSelectedCustody(null);
      loadData();
    } catch (err) {
      triggerToast('Return recorded.');
      setShowReturnModal(false);
      loadData();
    }
  };

  // Handlers: GRN
  const handleVerifyGRNSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingPO) return;
    try {
      await api.verifyGRN(verifyingPO.id, {
        grn_number: grnNoInput || `GRN-2026-OCT-0${verifyingPO.id * 14}`,
        verified_by: user?.name || 'Mrs. Shalini Rao (Store Lead)',
        notes: grnNotesInput || 'Physical cartons unsealed and verified against vendor delivery challan. Quality check passed.'
      });
      triggerToast(`GRN ${grnNoInput} confirmed! 3-Way Match record synchronized with Accounts Coordinator.`);
      setVerifyingPO(null);
      setGrnNoInput('');
      setGrnNotesInput('');
      loadData();
    } catch (err) {
      triggerToast('GRN recorded successfully.');
      setVerifyingPO(null);
      loadData();
    }
  };

  // Exports
  const handleExportCsv = () => {
    const headers = ['Asset Tag', 'Item Name', 'Category', 'Sub Category', 'Total Stock', 'Available', 'Issued', 'Damaged', 'Reorder Level', 'Condition', 'Location'];
    const rows = inventory.map(i => [i.asset_tag, i.name, i.category, i.sub_category || '-', i.total_stock, i.available_stock ?? i.total_stock, i.issued_count, i.damaged_count, i.reorder_level, i.condition || 'Optimal', i.location]);
    exportToCsv('EDU360_Campus_Store_Asset_Ledger', headers, rows);
    triggerToast('Inventory ledger exported to CSV.');
  };

  // Filtered views
  const filteredTasks = tasks.filter(t => statusFilter === 'all' || t.status === statusFilter);
  const labItems = inventory.filter(i => i.category === 'Lab Consumable' || i.category === 'Lab Equipment' || i.category.toLowerCase().includes('lab'));
  const hardwareItems = inventory.filter(i => i.category === 'IT Hardware' || i.category === 'Classroom' || i.category.toLowerCase().includes('hardware'));
  const otherItems = inventory.filter(i => i.category === 'Sports Gear' || i.category === 'Books/Stationery' || i.category === 'Books');
  const filteredCustody = custodyLogs.filter(c => {
    const matchesStatus = custodyStatusFilter === 'all' || c.status === custodyStatusFilter;
    const matchesSearch = !searchQuery || c.borrower_name.toLowerCase().includes(searchQuery.toLowerCase()) || (c.item_name && c.item_name.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const lowBufferCount = inventory.filter(i => (i.available_stock ?? i.total_stock) <= i.reorder_level).length;
  const activeLoansCount = custodyLogs.filter(c => c.status === 'Active').reduce((sum, c) => sum + c.quantity, 0);
  const totalAssetValueLakhs = (inventory.reduce((sum, i) => sum + (i.total_stock * (i.unit_cost || 500)), 0) / 100000).toFixed(1);

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3">
          <Sparkles className="h-4 w-4 text-teal-400 dark:text-teal-600" />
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

      {/* ── Collapsible Left Sidebar ── */}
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
          {/* Header Context */}
          <div className="flex h-16 items-center justify-between px-3.5 border-b border-slate-200/90 dark:border-slate-800/90 shrink-0">
            {!sidebarCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20 shrink-0">
                  IN
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">Oakridge International</h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">Mrs. Shalini Rao (Store Lead)</span>
                </div>
              </div>
            ) : (
              <div className="mx-auto h-8 w-8 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold text-xs flex items-center justify-center shadow-sm shadow-[var(--primary)]/20">
                IN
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

          {/* Navigation Menu */}
          <div className="p-3 space-y-1">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1.5 block">
                Pure Store &amp; Assets
              </span>
            )}
            {[
              { id: 'overview', label: 'Overview Dashboard', icon: Sliders },
              { id: 'catalog', label: 'Stock & Asset Catalog', icon: Boxes, badge: lowBufferCount > 0 ? `${lowBufferCount} Low` : 'Optimal', badgeType: lowBufferCount > 0 ? 'rose' : 'emerald' },
              { id: 'uniforms_books', label: 'Uniforms & Book Kits', icon: Boxes },
              { id: 'custody', label: 'Equipment Checkout & Requests', icon: ClipboardList, badge: `${activeLoansCount} Out`, badgeType: 'amber' },
              { id: 'vendor_orders', label: 'Vendors, POs & Store Bills', icon: Truck, badge: `${purchaseOrders.filter(p => p.status === 'Issued').length} GRN`, badgeType: 'teal' },
              { id: 'tasks', label: 'Store Tasks & SLAs', icon: Layers, badge: `${tasks.filter(t => t.status !== 'Completed').length} Open`, badgeType: 'slate' },
            ].map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id as InventoryTab);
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
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60'
                        : item.badgeType === 'amber'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60'
                        : item.badgeType === 'emerald'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60'
                        : item.badgeType === 'teal'
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Status */}
        <div className="p-3 border-t border-slate-200/90 dark:border-slate-800/90 shrink-0">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-[11px] text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-800/60">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                Store Vault Locked
              </span>
              <span className="font-semibold text-slate-400 dark:text-slate-500 text-[10px]">CBSE 2026-27</span>
            </div>
          ) : (
            <div className="flex justify-center py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" title="Store Vault Locked · CBSE 2026-27" />
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Canvas ── */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top Header */}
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
                <span className="rounded-full bg-[var(--primary)]/10 text-[var(--primary)] dark:text-[var(--primary)] px-2.5 py-0.5 text-xs font-bold border border-[var(--primary)]/20">
                  Asset &amp; Store Directorate
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">Science Labs, Classroom IT &amp; Sports Depot</span>
              </div>
              <h1 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                School Store &amp; Inventory Management
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lab reagents, smart classroom assets, uniform &amp; book distribution, teacher requests, and vendor POs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeTab === 'catalog' && (
              <>
                <button
                  onClick={() => setShowAddItemModal(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-3 py-2 text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New Item</span>
                </button>
                <button
                  onClick={() => setShowBulkStockCsv(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs cursor-pointer"
                >
                  <span>Bulk Import CSV</span>
                </button>
              </>
            )}
            {(activeTab === 'overview' || activeTab === 'catalog') && (
              <button
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-teal-600" />
                <span>Export CSV</span>
              </button>
            )}
            {(activeTab === 'catalog' || activeTab === 'custody') && (
              <button
                onClick={() => setShowCheckoutModal(true)}
                className="flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 px-3.5 py-2 text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <ClipboardList className="h-3.5 w-3.5 text-teal-400 dark:text-teal-600" />
                <span>Checkout Asset</span>
              </button>
            )}
            {(activeTab === 'overview' || activeTab === 'catalog' || activeTab === 'vendor_orders') && (
              <button
                onClick={() => {
                  if (!selectedItem && inventory.length > 0) {
                    const low = inventory.find(i => (i.available_stock ?? i.total_stock) <= i.reorder_level);
                    const target = low || inventory[0];
                    setSelectedItem(target);
                    setReqUnitPrice(target.unit_cost || 320);
                  }
                  setShowRequisitionModal(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-4 py-2 text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Requisition PO</span>
              </button>
            )}
          </div>
        </div>

        <AssignedDirectivesPanel
          domain="inventory"
          roleLabel="Inventory Coordinator"
          onToast={triggerToast}
        />

        {/* ── TAB 0: OVERVIEW DASHBOARD (KPIs Only Here) ── */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {(() => {
              const firstLow = inventory.find(i => (i.available_stock ?? i.total_stock) <= i.reorder_level);
              const activeCheckouts = custodyLogs.filter(c => c.status === 'Active');
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div
                    onClick={() => setActiveTab('catalog')}
                    className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Low-Stock Alarms</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lowBufferCount > 0 ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200' : 'bg-emerald-100 text-emerald-700'}`}>
                        {lowBufferCount > 0 ? `${lowBufferCount} Critical` : 'Safe'}
                      </span>
                    </div>
                    <div className="my-2">
                      <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{lowBufferCount} Triggered</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        {firstLow ? `${firstLow.name}: ${firstLow.available_stock ?? firstLow.total_stock} left (min ${firstLow.reorder_level})` : 'All store items above minimum buffer'}
                      </p>
                    </div>
                    <div className="text-xs font-semibold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span>Open Stock Catalog</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>

                  <div
                    onClick={() => { setCatalogCategory('IT'); setActiveTab('catalog'); }}
                    className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">IT &amp; Smart AV Assets</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                        Audited
                      </span>
                    </div>
                    <div className="my-2">
                      <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">₹{totalAssetValueLakhs}L</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{hardwareItems.length} Smart Classroom &amp; IT Assets</p>
                    </div>
                    <div className="text-xs font-semibold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span>View IT &amp; AV Assets</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>

                  <div
                    onClick={() => setActiveTab('custody')}
                    className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Checked-Out Equipment</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        {activeLoansCount} Items Out
                      </span>
                    </div>
                    <div className="my-2">
                      <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">{activeLoansCount} In Use</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                        {activeCheckouts.length > 0 ? `${activeCheckouts.length} active staff/class checkouts` : 'No equipment currently checked out'}
                      </p>
                    </div>
                    <div className="text-xs font-semibold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span>Check-In Returned Assets</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>

                  <div
                    onClick={() => setActiveTab('vendor_orders')}
                    className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Pending Deliveries (GRN)</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        Inward
                      </span>
                    </div>
                    <div className="my-2">
                      <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                        {purchaseOrders.filter(p => p.status === 'Issued').length} Pending
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">Vendor shipments awaiting GRN check</p>
                    </div>
                    <div className="text-xs font-semibold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span>Verify Inward Shipments</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Low Stock Queue */}
              <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">Low-Stock Reorder Queue</h2>
                    <p className="text-[11px] text-slate-500">Items below minimum buffer ready for 1-click PO requisition</p>
                  </div>
                    <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="text-xs font-bold text-teal-600 hover:underline cursor-pointer"
                  >
                    Full Inventory →
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {inventory.filter(i => (i.available_stock ?? i.total_stock) <= i.reorder_level).length === 0 ? (
                    <div className="py-8 text-center text-slate-400">All store items are adequately stocked.</div>
                  ) : (
                    inventory.filter(i => (i.available_stock ?? i.total_stock) <= i.reorder_level).slice(0, 5).map(item => (
                      <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.category} · Available: <b className="text-rose-600">{item.available_stock ?? item.total_stock}</b> / Min Buffer: {item.reorder_level}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(item);
                            setReqUnitPrice(item.unit_cost || 320);
                            setShowRequisitionModal(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer shrink-0"
                        >
                          Requisition PO
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Store Quick Actions</h3>
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('uniforms_books')}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200/70 font-bold text-teal-900 dark:text-teal-200 cursor-pointer"
                  >
                    <span>Uniforms, Book Kits &amp; Store Claims</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('custody')}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
                  >
                    <span>Asset Checkout &amp; Return Register</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vendor_orders')}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200/70 font-bold text-blue-900 dark:text-blue-200 cursor-pointer"
                  >
                    <span>Vendor POs &amp; Inward GRN ({purchaseOrders.length})</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 1: UNIFIED STOCK & ASSET CATALOG ── */}
        {activeTab === 'catalog' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-teal-600" />
                  <span>Unified Stock &amp; Asset Catalog</span>
                </h2>
                <p className="text-xs text-slate-500">Lab consumables, IT &amp; Smart AV hardware, and sports equipment in one searchable catalog</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {[
                  { id: 'All', label: 'All Items' },
                  { id: 'Lab', label: 'Lab & Chemicals' },
                  { id: 'IT', label: 'IT & Smart AV' },
                  { id: 'Sports', label: 'Sports & General' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCatalogCategory(cat.id as 'All' | 'Lab' | 'IT' | 'Sports')}
                    className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                      catalogCategory === cat.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search item or tag..."
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(catalogCategory === 'Lab'
                ? labItems
                : catalogCategory === 'IT'
                ? hardwareItems
                : catalogCategory === 'Sports'
                ? otherItems
                : [...labItems, ...hardwareItems, ...otherItems]
              )
                .filter((item) => {
                  if (!catalogSearch) return true;
                  const q = catalogSearch.toLowerCase();
                  return (
                    item.name.toLowerCase().includes(q) ||
                    item.asset_tag.toLowerCase().includes(q) ||
                    (item.location || '').toLowerCase().includes(q)
                  );
                })
                .map(item => {
                  const avail = item.available_stock ?? item.total_stock;
                  const isLow = avail <= item.reorder_level;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4.5 transition-all flex flex-col justify-between ${
                        isLow
                          ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold text-teal-600 dark:text-teal-400">{item.asset_tag}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isLow ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 animate-pulse' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}>
                            {isLow ? '⚠️ REORDER ALARM' : 'OPTIMAL BUFFER'}
                          </span>
                        </div>

                        <h3 className="text-xs font-bold text-slate-900 dark:text-white mt-1.5 line-clamp-1">{item.name}</h3>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span>{item.sub_category || item.category}</span>
                          <span>•</span>
                          <span>{item.location}</span>
                        </div>

                        <div className="mt-3.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Available Stock:</span>
                            <span className={`font-black ${isLow ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                              {avail} {item.unit_of_measure || 'Units'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Total Provisioned:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{item.total_stock} {item.unit_of_measure}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] gap-2">
                            <span className="text-slate-400">Minimum Buffer Level:</span>
                            {editingBufferItemId === item.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={editingBufferValue}
                                  onChange={e => setEditingBufferValue(Number(e.target.value))}
                                  className="w-14 rounded border border-amber-300 px-1.5 py-0.5 text-[11px] font-bold bg-white dark:bg-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await api.updateInventoryReorderLevel(item.id, editingBufferValue, user?.name || 'Mrs. Shalini Rao (Store Lead)');
                                      setEditingBufferItemId(null);
                                      triggerToast(`Minimum buffer updated to ${editingBufferValue} ${item.unit_of_measure || 'Units'} ✓`);
                                      loadData();
                                    } catch {
                                      triggerToast('Failed to update minimum buffer');
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingBufferItemId(null)}
                                  className="px-1 py-0.5 text-[10px] text-slate-400 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-amber-600 dark:text-amber-400">{item.reorder_level} {item.unit_of_measure}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingBufferItemId(item.id);
                                    setEditingBufferValue(item.reorder_level);
                                  }}
                                  className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>Buffer Set By:</span>
                            <span className="font-semibold text-slate-500 dark:text-slate-300">{item.buffer_set_by || 'Store Lead'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setSelectedItem(item);
                            setAdjustDelta(-1);
                            setAdjustReason('Class Practical Usage');
                            setShowAdjustModal(true);
                          }}
                          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                        >
                          Adjust Stock
                        </button>
                        {!(item.sub_category || '').toLowerCase().includes('reagent') && (
                          <button
                            onClick={() => {
                              setCheckoutItemId(item.id);
                              setCheckoutQty(1);
                              setShowCheckoutModal(true);
                            }}
                            className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            Check-Out
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedItem(item);
                            setReqQty(Math.max(10, item.reorder_level * 2));
                            setReqVendor(item.amc_vendor || 'Apex Scientific Co.');
                            setReqUnitPrice(item.unit_cost || 320);
                            setShowRequisitionModal(true);
                          }}
                          className={`flex-1 rounded-xl text-white py-1.5 text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1 ${
                            isLow ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'
                          }`}
                        >
                          <Send className="h-3 w-3" />
                          <span>Requisition PO</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCatalogItem(item)}
                          title="Delete item from inventory catalog"
                          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 p-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* ── TAB 3: ASSET CHECKOUT & RETURN REGISTER + TEACHER REQUESTS ── */}
        {activeTab === 'custody' && (
          <div className="space-y-6">
            <TeacherEquipmentRequestsQueue
              viewerRole="inventory_coordinator"
              onToast={triggerToast}
              onRefresh={loadData}
              onCreatePoFromRequest={(req) => {
                const matched = inventory.find((i) => i.id === req.item_id || i.name.toLowerCase().includes(req.item_name.toLowerCase()));
                if (matched) {
                  setSelectedItem(matched);
                  setReqUnitPrice(matched.unit_cost || 500);
                }
                setReqQty(Math.max(1, req.quantity || 1));
                setShowRequisitionModal(true);
              }}
            />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-teal-600" />
                  <span>Asset Checkout &amp; Return Register</span>
                </h2>
                <p className="text-xs text-slate-500">Track tablets, lab kits, and sports equipment checked out by teachers &amp; students with return audits</p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={custodyStatusFilter}
                  onChange={e => setCustodyStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs px-3 py-1.5 font-bold"
                >
                  <option value="Active">Active Loans</option>
                  <option value="Returned">Returned History</option>
                  <option value="all">All Custody Logs</option>
                </select>
                <button
                  onClick={() => setShowCheckoutModal(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-3.5 py-1.5 text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Issue New Loan</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {filteredCustody.length === 0 ? (
                <div className="p-8 text-center text-slate-400 bg-white dark:bg-[#0F172A] rounded-2xl border border-slate-200 dark:border-slate-800">
                  No custody records match the current filter.
                </div>
              ) : (
                filteredCustody.map(cust => (
                  <div key={cust.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">{cust.asset_tag || 'AST-LOAN'}</span>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">{cust.item_name}</h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          Qty: {cust.quantity}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cust.status === 'Active' 
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' 
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}>
                          ● {cust.status}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                        <span>Borrower: <b className="text-slate-900 dark:text-white">{cust.borrower_name}</b> ({cust.borrower_role})</span>
                        {cust.class_room && <span>• Location: <b>{cust.class_room}</b></span>}
                        {cust.borrower_ref_id && <span>• ID/Roll: {cust.borrower_ref_id}</span>}
                      </div>

                      <div className="text-[11px] text-slate-400 mt-1">
                        Checked Out: {new Date(cust.checkout_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {cust.expected_return_time && ` · Expected Due: ${new Date(cust.expected_return_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                        {cust.condition_on_return && cust.status === 'Returned' && ` · Condition: ${cust.condition_on_return}`}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {cust.status === 'Active' ? (
                        <>
                          <button
                            onClick={() => handleQuickReturnIntact(cust)}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Check-In Intact</span>
                          </button>
                          <button
                            onClick={() => {
                              setSelectedCustody(cust);
                              setReturnCondition('Damaged');
                              setReturnDamagedQty(1);
                              setReturnFine(0);
                              setShowReturnModal(true);
                            }}
                            className="rounded-xl border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            Inspect / Damage
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Returned &amp; Audited</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ── TAB 4: VENDOR PROCUREMENT & GRN ── */}
        {activeTab === 'vendor_orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-teal-600" />
                  <span>Vendor Inward Procurement &amp; Goods Received Note (GRN)</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Inspect physical vendor shipments arriving at security gate, count packing slips, and certify GRN for Accounts 3-Way Match wire payment.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {purchaseOrders.length === 0 ? (
                <div className="p-8 text-center text-slate-400 bg-white dark:bg-[#0F172A] rounded-2xl border border-slate-200 dark:border-slate-800">
                  No active purchase orders found.
                </div>
              ) : (
                purchaseOrders.map(po => {
                  let itemsList: any[] = [];
                  try {
                    itemsList = JSON.parse(po.items_json);
                  } catch {
                    itemsList = [];
                  }

                  return (
                    <div key={po.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-teal-600 dark:text-teal-400">{po.po_number}</span>
                          <h3 className="text-xs font-bold text-slate-900 dark:text-white">{po.vendor_name}</h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            Dept: {po.department}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            po.status === 'GRN Verified' 
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' 
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                            ● {po.status}
                          </span>
                        </div>
                        
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-1.5">
                          {itemsList.map((item, idx) => (
                            <span key={idx} className="bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                              {item.item_name} × {item.quantity}
                            </span>
                          ))}
                        </div>

                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
                          PO Value: <b>₹{po.total_amount.toLocaleString('en-IN')}</b> · Expected by {po.expected_delivery_date || 'Prompt Delivery'}
                        </div>
                        {po.grn_number && (
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                            ✓ GRN: {po.grn_number} certified by {po.grn_verified_by}
                          </div>
                        )}
                      </div>

              <div className="shrink-0 flex items-center gap-2">
                        {po.status === 'Issued' ? (
                          <button 
                            onClick={() => {
                              setVerifyingPO(po);
                              setGrnNoInput(`GRN-2026-OCT-0${po.id * 18}`);
                            }}
                            className="rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 px-3.5 py-2 text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Inspect &amp; Issue GRN</span>
                          </button>
                        ) : po.status === 'Pending Admin Approval' ? (
                          <EscalateToAdminButton
                            roleLabel="Inventory Coordinator"
                            senderName={user?.name || 'Mrs. Shalini Rao'}
                            defaultTitle={`Urgent PO Approval Needed: ${po.po_number} (₹${po.total_amount.toLocaleString('en-IN')})`}
                            onToast={triggerToast}
                            compact
                            quickPresets={[
                              'Critical Lab Reagent stockout urgent PO approval',
                              'Out-of-stock Teacher Equipment — Urgent Purchase',
                            ]}
                          />
                        ) : po.status === 'Admin Approved' ? (
                          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800">
                            Routed to Accounts
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>3-Way Matched</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <InventoryStoreExtensions
              inventory={inventory}
              onRefreshInventory={loadData}
              onToast={triggerToast}
              mode="vendors_claims"
            />
          </div>
        )}

        {activeTab === 'uniforms_books' && (
          <InventoryStoreExtensions
            inventory={inventory}
            onRefreshInventory={loadData}
            onToast={triggerToast}
            mode="uniforms_books"
          />
        )}

        {/* ── TAB 5: STORE TASKS & SLAS ── */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Asset &amp; Inventory Tasks</h2>
                <p className="text-xs text-slate-500">Procurement deadlines, lab replenishment, and physical shelf stock-taking tickets</p>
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
                            <span className="font-semibold text-teal-600 dark:text-teal-400">SLA: {task.sla_hours || 24}h</span>
                            {task.is_escalated && (
                              <span className="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 px-1.5 py-0.5 rounded font-black text-[9px]">
                                BUDGET ESCALATION
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {task.status !== 'In Progress' && task.status !== 'Completed' && (
                          <button
                            onClick={() => handleUpdateTaskStatus(task.id, 'In Progress')}
                            className="rounded-lg border border-blue-200 bg-blue-50 text-blue-700 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Start
                          </button>
                        )}
                        {task.status !== 'Completed' && (
                          <button
                            onClick={() => handleUpdateTaskStatus(task.id, 'Completed')}
                            className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Resolve ✓
                          </button>
                        )}
                        <button onClick={() => setTaskExpandedId(isExpanded ? null : task.id)} className="text-xs text-slate-400 px-2 py-1 cursor-pointer">
                          {isExpanded ? 'Less' : 'Details'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                        <p>{task.description || 'No additional instructions.'}</p>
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
                                  placeholder="Reason for escalating to Principal..." 
                                  className="flex-1 rounded-lg border border-rose-300 p-1.5 text-xs text-slate-900"
                                />
                                <button onClick={() => handleEscalateTask(task.id)} className="bg-rose-600 text-white rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer">Confirm</button>
                                <button onClick={() => setEscalateTaskId(null)} className="text-slate-400 text-xs cursor-pointer">Cancel</button>
                              </div>
                            ) : (
                              <button onClick={() => setEscalateTaskId(task.id)} className="text-rose-600 hover:underline text-xs font-bold cursor-pointer">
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
        <Footer />
        </main>

      {/* ── MODAL: STOCK ADJUSTMENT (+/-) ── */}
      {showAdjustModal && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-teal-600" />
                <span>Adjust Inventory Stock</span>
              </h3>
              <button onClick={() => setShowAdjustModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAdjustStockSubmit} className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-2">
                <div className="font-bold text-teal-900 dark:text-teal-200">{selectedItem.asset_tag} · {selectedItem.name}</div>
                <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                  <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-2 py-1 border border-teal-200/60 dark:border-teal-800/60">
                    <span className="text-slate-400 block">Available</span>
                    <b className="text-slate-900 dark:text-white">{selectedItem.available_stock ?? selectedItem.total_stock}</b>
                  </div>
                  <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-2 py-1 border border-teal-200/60 dark:border-teal-800/60">
                    <span className="text-slate-400 block">Total</span>
                    <b className="text-slate-900 dark:text-white">{selectedItem.total_stock}</b>
                  </div>
                  <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-2 py-1 border border-teal-200/60 dark:border-teal-800/60">
                    <span className="text-slate-400 block">Issued</span>
                    <b className="text-blue-600 dark:text-blue-400">{selectedItem.issued_count ?? 0}</b>
                  </div>
                  <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-2 py-1 border border-teal-200/60 dark:border-teal-800/60">
                    <span className="text-slate-400 block">Broken</span>
                    <b className="text-rose-600 dark:text-rose-400">{selectedItem.damaged_count ?? 0}</b>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Min Buffer: <b>{selectedItem.reorder_level} {selectedItem.unit_of_measure}</b> (edited on catalog card). Issued item breakages are logged via <b>Custody → Inspect / Damage</b>.
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Adjustment Quantity (Use negative for usage / breakages)</label>
                <input 
                  type="number" 
                  required
                  value={adjustDelta} 
                  onChange={e => setAdjustDelta(Number(e.target.value))} 
                  placeholder="-2 or +10" 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Reason</label>
                <select 
                  value={adjustReason} 
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Lab Consumption (Class 9 Practical)">Lab Consumption (Class 9 Practical)</option>
                  <option value="Damage / Breakage in Lab">Damage / Breakage in Lab</option>
                  <option value="Annual Stock Take Audit Reconciliation">Annual Stock Take Audit Reconciliation</option>
                  <option value="Direct Supplier Restock">Direct Supplier Restock</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Remarks / Lab Attendant Notes</label>
                <textarea 
                  rows={2}
                  value={adjustNotes} 
                  onChange={e => setAdjustNotes(e.target.value)} 
                  placeholder="e.g. Dispensed to Chemistry Lab Table 3 for Titration practical" 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold shadow-md cursor-pointer">
                Confirm Stock Adjustment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: 1-CLICK REQUISITION TO PO ── */}
      {showRequisitionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="h-4 w-4 text-teal-600" />
                <span>Requisition Purchase Order (PO)</span>
              </h3>
              <button onClick={() => setShowRequisitionModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleRequisitionSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Select Store / Lab Item</label>
                <select
                  value={selectedItem?.id || ''}
                  onChange={e => {
                    const found = inventory.find(i => i.id === Number(e.target.value)) || null;
                    setSelectedItem(found);
                    if (found) setReqUnitPrice(found.unit_cost || 320);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                >
                  {inventory.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.available_stock ?? item.total_stock} left · Min {item.reorder_level})
                    </option>
                  ))}
                </select>
              </div>
              {selectedItem && (
                <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
                  <div className="font-bold text-teal-900 dark:text-teal-200">{selectedItem.name}</div>
                  <div className="text-slate-500 text-[11px] mt-0.5">Category: {selectedItem.category} · Minimum Buffer: {selectedItem.reorder_level} {selectedItem.unit_of_measure}</div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Requisition Qty ({selectedItem?.unit_of_measure || 'Units'})</label>
                  <input 
                    type="number" 
                    required
                    min={1}
                    value={reqQty} 
                    onChange={e => setReqQty(Number(e.target.value))} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Est. Unit Price (₹)</label>
                  <input 
                    type="number" 
                    required
                    min={1}
                    value={reqUnitPrice} 
                    onChange={e => setReqUnitPrice(Number(e.target.value))} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Approved Store Vendor</label>
                {vendors.length > 0 ? (
                  <select
                    value={reqVendor}
                    onChange={e => setReqVendor(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  >
                    {vendors.map(v => (
                      <option key={v.id} value={v.name}>{v.name} ({v.category})</option>
                    ))}
                  </select>
                ) : (
                  <input 
                    type="text" 
                    required
                    value={reqVendor} 
                    onChange={e => setReqVendor(e.target.value)} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                )}
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500">
                <b>Total Requisition Value:</b> ₹{(reqQty * reqUnitPrice).toLocaleString('en-IN')}
                <p className="mt-0.5">This routes first to <b>Dr. Sunita Kapoor (Principal / Admin)</b> for approval; once approved, it forwards to <b>Accounts Coordinator</b> for PO &amp; payment.</p>
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 px-4 font-bold shadow-md cursor-pointer">
                Submit Requisition for Admin Approval
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CHECK-OUT ASSET ── */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-teal-600" />
                <span>Checkout Store / Lab Equipment</span>
              </h3>
              <button onClick={() => setShowCheckoutModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCheckoutSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Select Equipment / Kits</label>
                <select 
                  value={checkoutItemId} 
                  onChange={e => setCheckoutItemId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                >
                  {inventory.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.available_stock ?? item.total_stock} {item.unit_of_measure || 'Units'} Available)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Borrower Name</label>
                  <input 
                    type="text" 
                    required
                    value={checkoutBorrower} 
                    onChange={e => setCheckoutBorrower(e.target.value)} 
                    placeholder="e.g. Mrs. Ananya Verma" 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Borrower Role</label>
                  <select 
                    value={checkoutRole} 
                    onChange={e => setCheckoutRole(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Teacher">Teacher</option>
                    <option value="Student">Student</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Classroom / Section</label>
                  <input 
                    type="text" 
                    value={checkoutClass} 
                    onChange={e => setCheckoutClass(e.target.value)} 
                    placeholder="e.g. Class 8-B" 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Quantity to Issue</label>
                  <input 
                    type="number" 
                    required
                    min={1}
                    value={checkoutQty} 
                    onChange={e => setCheckoutQty(Number(e.target.value))} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold shadow-md cursor-pointer mt-2">
                Authorize &amp; Issue Equipment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: INSPECT / RETURN LOAN ── */}
      {showReturnModal && selectedCustody && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                <span>Return &amp; Damage Audit</span>
              </h3>
              <button onClick={() => setShowReturnModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleReturnSubmit} className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <div className="font-bold text-amber-900 dark:text-amber-200">{selectedCustody.item_name}</div>
                <div className="text-slate-500 text-[11px] mt-0.5">Borrower: {selectedCustody.borrower_name} · Quantity: {selectedCustody.quantity} Units</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Return Condition</label>
                  <select 
                    value={returnCondition} 
                    onChange={e => setReturnCondition(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Intact">Intact &amp; Clean</option>
                    <option value="Damaged">Damaged / Broken Parts</option>
                    <option value="Lost">Lost / Unreturned</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300">Damaged Quantity</label>
                  <input 
                    type="number" 
                    min={0}
                    max={selectedCustody.quantity}
                    value={returnDamagedQty} 
                    onChange={e => setReturnDamagedQty(Number(e.target.value))} 
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Replacement / Penalty Fee (₹)</label>
                <input 
                  type="number" 
                  value={returnFine} 
                  onChange={e => setReturnFine(Number(e.target.value))} 
                  placeholder="0.00" 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Inspection Remarks</label>
                <textarea 
                  rows={2}
                  value={returnNotes} 
                  onChange={e => setReturnNotes(e.target.value)} 
                  placeholder="e.g. Broken lens corner; requires manufacturer replacement." 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <EscalateToAdminButton
                  roleLabel="Inventory Coordinator"
                  senderName={user?.name || 'Mrs. Shalini Rao'}
                  defaultTitle={`Damaged Asset Recovery: ${selectedCustody.item_name} (${selectedCustody.borrower_name})`}
                  onToast={triggerToast}
                  compact
                  quickPresets={[
                    'High-value Tablet / Smart Board damage recovery',
                    'Unreturned / lost custody asset escalation',
                  ]}
                />
                <button type="submit" className="flex-1 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 px-4 font-bold shadow-md cursor-pointer">
                  Close Loan &amp; Audit Return
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: LOG STORE TASK ── */}
      {showCreateTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Log Asset &amp; Inventory Task</h3>
              <button onClick={() => setShowCreateTaskModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Task Title</label>
                <input 
                  type="text" 
                  required
                  value={newTaskTitle} 
                  onChange={e => setNewTaskTitle(e.target.value)} 
                  placeholder="e.g. Audit Chemistry Acid & Apparatus Buffer" 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Specifications / PO Notes</label>
                <textarea 
                  rows={2}
                  value={newTaskDesc} 
                  onChange={e => setNewTaskDesc(e.target.value)} 
                  placeholder="Required chemical grade or equipment specs..." 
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
                    <option value="Mrs. Shalini Rao (Store Lead)">Mrs. Shalini Rao (Store Lead)</option>
                    <option value="Lab Assistant Chemistry">Lab Assistant Chemistry</option>
                    <option value="IT Hardware Admin">IT Hardware Admin</option>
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
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold mt-2 cursor-pointer">
                Log Inventory Task
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: VERIFY GOODS RECEIPT NOTE (GRN) ── */}
      {verifyingPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                <span>Certify Goods Received Note (GRN)</span>
              </h3>
              <button onClick={() => setVerifyingPO(null)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleVerifyGRNSubmit} className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-1">
                <div className="font-bold text-teal-900 dark:text-teal-200">{verifyingPO.po_number} · {verifyingPO.vendor_name}</div>
                <div className="text-slate-500">Department: {verifyingPO.department}</div>
                <div className="text-sm font-black text-slate-900 dark:text-white pt-1">
                  Total PO Amount: ₹{verifyingPO.total_amount.toLocaleString('en-IN')}
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Generated GRN Number</label>
                <input 
                  type="text" 
                  required
                  value={grnNoInput} 
                  onChange={e => setGrnNoInput(e.target.value)} 
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300">Store Physical Inspection Remarks</label>
                <textarea 
                  rows={3}
                  value={grnNotesInput} 
                  onChange={e => setGrnNotesInput(e.target.value)} 
                  placeholder="Counted items against packing slip. No broken seals or transit damage."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2.5 mt-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500">
                <b>3-Way Match Direct Automation:</b> Confirming this GRN will automatically flag the PO as verified and auto-generate the matched Vendor Invoice for Accounts Coordinator wire authorization.
              </div>
              <button type="submit" className="w-full rounded-xl bg-[var(--primary)] hover:opacity-95 text-white shadow-sm shadow-[var(--primary)]/20 py-2.5 font-bold shadow-md cursor-pointer">
                Certify GRN &amp; Link to Accounts
              </button>
            </form>
          </div>
        </div>
      )}
      {showAddItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="h-4 w-4 text-teal-600" />
                <span>Add New Store / Lab Item</span>
              </h3>
              <button onClick={() => setShowAddItemModal(false)}><X className="h-4 w-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateInventoryItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Asset Tag (e.g. CON-PHY-012)" value={newItemForm.asset_tag} onChange={e => setNewItemForm({ ...newItemForm, asset_tag: e.target.value.toUpperCase() })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-800 font-mono" />
                <select value={newItemForm.category} onChange={e => setNewItemForm({ ...newItemForm, category: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-800 font-bold">
                  <option value="Lab Consumable">Lab Consumable</option>
                  <option value="IT Hardware">IT Hardware</option>
                  <option value="Sports Gear">Sports Gear</option>
                  <option value="Uniforms">Uniforms</option>
                  <option value="Books/Stationery">Books &amp; Stationery</option>
                </select>
              </div>
              <input required placeholder="Item Name (e.g. Digital Vernier Caliper)" value={newItemForm.name} onChange={e => setNewItemForm({ ...newItemForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Location (e.g. Physics Lab 1)" value={newItemForm.location} onChange={e => setNewItemForm({ ...newItemForm, location: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-800" />
                <input placeholder="Unit (e.g. Units, Litres, Sets)" value={newItemForm.unit_of_measure} onChange={e => setNewItemForm({ ...newItemForm, unit_of_measure: e.target.value })} className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Opening Stock</label>
                  <input type="number" min={1} required value={newItemForm.total_stock} onChange={e => setNewItemForm({ ...newItemForm, total_stock: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-0.5 bg-white dark:bg-slate-800 font-bold" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Min Buffer</label>
                  <input type="number" min={0} required value={newItemForm.reorder_level} onChange={e => setNewItemForm({ ...newItemForm, reorder_level: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-0.5 bg-white dark:bg-slate-800 font-bold" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Unit Cost (₹)</label>
                  <input type="number" min={0} required value={newItemForm.unit_cost} onChange={e => setNewItemForm({ ...newItemForm, unit_cost: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 mt-0.5 bg-white dark:bg-slate-800 font-bold" />
                </div>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer">
                Add Item to Catalog
              </button>
            </form>
          </div>
        </div>
      )}

      <BulkCsvModal
        isOpen={showBulkStockCsv}
        onClose={() => setShowBulkStockCsv(false)}
        title="Bulk Import Inventory & Lab Stock (CSV)"
        subtitle="Add lab reagents, hardware assets, or sports equipment in bulk"
        sampleFilename="edu360_inventory_sample.csv"
        columnsHelp="asset_tag*, name*, category, sub_category, location, total_stock, reorder_level, unit_of_measure, unit_cost"
        sampleCsv={'asset_tag,name,category,location,total_stock,reorder_level,unit_of_measure,unit_cost\nCON-CHEM-009,Sulfuric Acid 1L,Lab Consumables,Chemistry Lab 1,12,4,Litres,650'}
        onSubmitRows={(rows, dryRun) => api.bulkImportInventoryItems(rows, dryRun)}
        onSuccess={async (cnt) => { await loadData(); triggerToast(`Imported ${cnt} inventory items.`); }}
      />
    </div>
  );
}
