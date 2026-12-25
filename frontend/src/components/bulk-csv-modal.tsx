'use client';

import React, { useState } from 'react';
import { Upload, Download, X, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { BulkOnboardingResult } from '@/lib/types';

export interface BulkCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  sampleFilename: string;
  sampleCsv: string;
  columnsHelp: string;
  onSubmitRows: (rows: Record<string, string>[], dryRun: boolean) => Promise<BulkOnboardingResult>;
  onSuccess?: (insertedCount: number) => void;
}

export function BulkCsvModal({
  isOpen,
  onClose,
  title,
  subtitle,
  sampleFilename,
  sampleCsv,
  columnsHelp,
  onSubmitRows,
  onSuccess,
}: BulkCsvModalProps) {
  const [csvText, setCsvText] = useState(sampleCsv);
  const [preview, setPreview] = useState<BulkOnboardingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const parseCsvRows = (raw: string): Record<string, string>[] => {
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).map(line => {
      const vals = line.split(',').map(v => v.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
      return obj;
    });
  };

  const handleDownloadSample = () => {
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sampleFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = String(ev.target?.result || '');
      if (text) {
        setCsvText(text);
        setPreview(null);
        setErrorMsg(null);
      }
    };
    reader.readAsText(file);
  };

  const handleRun = async (dryRun: boolean) => {
    const rows = parseCsvRows(csvText);
    if (rows.length === 0) {
      setErrorMsg('Please provide a CSV header row and at least one data row.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await onSubmitRows(rows, dryRun);
      setPreview(res);
      if (!dryRun && res.inserted_count > 0) {
        onSuccess?.(res.inserted_count);
      }
    } catch {
      setErrorMsg('Bulk CSV request failed. Check required columns and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              <span>{title}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-1.5 text-[11px]">
          <div className="font-bold text-slate-700 dark:text-slate-200">Expected CSV Format:</div>
          <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">{columnsHelp}</div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-blue-600 cursor-pointer"
            >
              <Download className="h-3 w-3" /> Download Sample CSV
            </button>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <Upload className="h-3 w-3" /> Upload .csv File
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={e => { setCsvText(e.target.value); setPreview(null); setErrorMsg(null); }}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-3 font-mono text-[11px] bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
        />

        {errorMsg && <div className="text-xs font-semibold text-rose-600">{errorMsg}</div>}

        {preview && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1 bg-slate-50 dark:bg-slate-800/50">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {preview.dry_run ? 'Dry-Run Validation:' : 'Import Complete:'} {preview.valid_count} valid · {preview.duplicate_count} duplicates · {preview.error_count} errors
                {!preview.dry_run && ` · ${preview.inserted_count} inserted`}
              </span>
            </div>
            {preview.errors.length > 0 && (
              <ul className="text-[11px] text-rose-600 list-disc pl-4">
                {preview.errors.map((err, i) => <li key={i}>{err}</li>)}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleRun(true)}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Dry-Run Validate
          </button>
          <button
            type="button"
            disabled={busy || !preview || preview.valid_count === 0}
            onClick={() => handleRun(false)}
            className="px-4 py-2 rounded-xl bg-blue-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            Commit Import
          </button>
        </div>
      </div>
    </div>
  );
}
