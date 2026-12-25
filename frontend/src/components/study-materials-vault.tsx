'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  FileText,
  Plus,
  CheckCircle2,
  ExternalLink,
  Trash2,
  Search,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { api } from '@/lib/api';

export interface StudyMaterialItem {
  id: number;
  board_code: string;
  class_name: string;
  section: string;
  subject: string;
  unit_number: number;
  chapter_title: string;
  title: string;
  material_type: string;
  file_url: string;
  description?: string;
  uploaded_by_name: string;
  uploaded_by_role: string;
  is_verified_by_academic: boolean;
  created_at?: string;
}

interface StudyMaterialsVaultProps {
  role: 'teacher' | 'academic_coordinator' | 'student' | 'parent';
  defaultClass?: string;
}

const MATERIAL_TYPES = [
  { value: 'CLASS_NOTES', label: 'Class Notes (PDF)' },
  { value: 'TEXTBOOK_REF', label: 'Board Textbook Ref' },
  { value: 'SLIDES', label: 'Lecture Slides' },
  { value: 'WORKSHEET', label: 'Practice Worksheet' },
  { value: 'VIDEO_LINK', label: 'Video / Resource Link' },
];

export function StudyMaterialsVault({ role, defaultClass = 'Class 8' }: StudyMaterialsVaultProps) {
  const canUpload = role === 'teacher' || role === 'academic_coordinator';
  const canVerify = role === 'academic_coordinator';

  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    board_code: 'CBSE',
    class_name: defaultClass,
    section: 'ALL',
    subject: 'Mathematics',
    unit_number: 1,
    chapter_title: '',
    title: '',
    material_type: 'CLASS_NOTES',
    file_url: '',
    description: '',
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadMaterials = async () => {
    setLoading(true);
    try {
      const data = await api.getStudyMaterials({ role });
      setMaterials(Array.isArray(data) ? data : []);
    } catch {
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, [role]);

  const subjects = useMemo(() => {
    const s = new Set<string>(['Mathematics', 'Science', 'English', 'Social Science']);
    materials.forEach((m) => s.add(m.subject));
    return ['ALL', ...Array.from(s)];
  }, [materials]);

  const filtered = useMemo(() => {
    return materials.filter((m) => {
      if (subjectFilter !== 'ALL' && m.subject.toLowerCase() !== subjectFilter.toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.title.toLowerCase().includes(q) ||
          m.chapter_title.toLowerCase().includes(q) ||
          m.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [materials, subjectFilter, searchQuery]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createStudyMaterial(form);
      setForm({
        board_code: 'CBSE',
        class_name: defaultClass,
        section: 'ALL',
        subject: 'Mathematics',
        unit_number: 1,
        chapter_title: '',
        title: '',
        material_type: 'CLASS_NOTES',
        file_url: '',
        description: '',
      });
      setShowUpload(false);
      notify(
        role === 'academic_coordinator'
          ? 'Master study material published & verified ✓'
          : 'Notes uploaded & sent to Academic Coordinator for verification ✓'
      );
      loadMaterials();
    } catch (err: any) {
      notify(err?.message || 'Failed to upload study material');
    }
  };

  const handleVerify = async (id: number) => {
    try {
      await api.verifyStudyMaterial(id, true);
      notify('Material verified & broadcast to all sections ✓');
      loadMaterials();
    } catch (err: any) {
      notify(err?.message || 'Verification failed');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteStudyMaterial(id);
      notify('Material removed ✓');
      loadMaterials();
    } catch (err: any) {
      notify(err?.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-4 right-4 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-[11px] font-bold">
              Subject &amp; Chapter-Wise Content Repository
            </span>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-indigo-600" />
              <span>Study Materials, Notes &amp; Reference Vault</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {canVerify
                ? 'Audit teacher-uploaded chapter notes, verify quality, and broadcast official packs across all sections.'
                : canUpload
                ? 'Upload chapter-wise notes, slides, and worksheets mapped to your syllabus units.'
                : 'Access verified chapter notes, NCERT references, slides, and practice worksheets.'}
            </p>
          </div>
          {canUpload && (
            <button
              type="button"
              onClick={() => setShowUpload(!showUpload)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{role === 'academic_coordinator' ? 'Publish Master Material' : 'Upload Chapter Notes'}</span>
            </button>
          )}
        </div>

        {/* Upload Form */}
        {canUpload && showUpload && (
          <form onSubmit={handleUpload} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <select value={form.class_name} onChange={(e) => setForm({ ...form, class_name: e.target.value })} className="rounded-xl border p-2.5 bg-white dark:bg-slate-900 font-bold">
              <option value="Class 8">Class 8</option>
              <option value="Class 9">Class 9</option>
              <option value="Class 10">Class 10</option>
              <option value="Class 3-A">Class 3-A</option>
            </select>
            <input required placeholder="Subject (e.g. Mathematics)" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
            <div className="flex gap-2">
              <input type="number" min={1} max={30} required placeholder="Unit #" value={form.unit_number} onChange={(e) => setForm({ ...form, unit_number: Number(e.target.value) })} className="w-24 rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
              <input required placeholder="Chapter Title" value={form.chapter_title} onChange={(e) => setForm({ ...form, chapter_title: e.target.value })} className="flex-1 rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
            </div>
            <input required placeholder="Material Title (e.g. Ch-2 Formula Sheet)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
            <select value={form.material_type} onChange={(e) => setForm({ ...form, material_type: e.target.value })} className="rounded-xl border p-2.5 bg-white dark:bg-slate-900">
              {MATERIAL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <input required placeholder="File / Resource URL (https://...)" value={form.file_url} onChange={(e) => setForm({ ...form, file_url: e.target.value })} className="rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
            <input placeholder="Short Description / Study Tips" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2 lg:col-span-2 rounded-xl border p-2.5 bg-white dark:bg-slate-900" />
            <button type="submit" className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
              Save &amp; Publish
            </button>
          </form>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubjectFilter(sub)}
                className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  subjectFilter === sub
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {sub === 'ALL' ? 'All Subjects' : sub}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              placeholder="Search chapter or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Materials Grid */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">Loading study materials...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
          No study materials found for this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3 shadow-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    {m.subject} · Unit {m.unit_number}
                  </span>
                  {m.is_verified_by_academic ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                      <Clock className="h-3 w-3" /> Pending Review
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-400">
                    {m.class_name} ({m.section === 'ALL' ? 'All Sections' : `Sec ${m.section}`}) · {m.chapter_title}
                  </div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5 flex items-start gap-1.5">
                    <FileText className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                    <span>{m.title}</span>
                  </h3>
                </div>
                {m.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{m.description}</p>
                )}
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>By {m.uploaded_by_name}</span>
                  <span className="font-mono">{m.material_type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={m.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    <span>Open Material</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {canVerify && !m.is_verified_by_academic && (
                    <button
                      type="button"
                      onClick={() => handleVerify(m.id)}
                      title="Verify & Broadcast to All Sections"
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                    </button>
                  )}
                  {canUpload && (
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      title="Remove Material"
                      className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
