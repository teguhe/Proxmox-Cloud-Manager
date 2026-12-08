import { useState } from 'react';
import { Download, Eye, Printer, X } from 'lucide-react';
import { REPORT_FORMATS, REPORT_TYPES, type ReportFormat, type ReportType } from 'shared';
import { apiDownload } from '../lib/api';
import { auth } from '../lib/firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

interface PreviewData {
  type: ReportType;
  selectedFormat: ReportFormat;
  headers: string[];
  rows: string[][];
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  const [firstLine, ...restLines] = lines;
  if (!firstLine) {
    return { headers: [], rows: [] };
  }
  const headers = parseCsvLine(firstLine);
  const rows = restLines.map(parseCsvLine);
  return { headers, rows };
}

export function ReportsPage() {
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [loadingPreviewType, setLoadingPreviewType] = useState<ReportType | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePreview = async (type: ReportType, selectedFormat: ReportFormat = 'pdf') => {
    setLoadingPreviewType(type);
    setErrorMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`${API_BASE}/reports/export?type=${type}&format=csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Gagal memuat preview: ${res.statusText}`);
      }
      const csvText = await res.text();
      const { headers, rows } = parseCsv(csvText);
      setPreview({ type, selectedFormat, headers, rows });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat preview laporan');
    } finally {
      setLoadingPreviewType(null);
    }
  };

  const handleDownload = async (type: ReportType, fmt: ReportFormat) => {
    const key = `${type}:${fmt}`;
    setDownloadingKey(key);
    setErrorMsg(null);
    try {
      await apiDownload(
        `/reports/export?type=${type}&format=${fmt}`,
        `proxmox-${type}-report.${fmt}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh laporan');
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Reports & Export</h1>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/30 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {REPORT_TYPES.map((type) => {
          const isLoadingPreview = loadingPreviewType === type;
          return (
            <div
              key={type}
              className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] space-y-4"
            >
              <div>
                <h2 className="font-semibold capitalize">{type} Report</h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Preview laporan {type} sebelum mencetak atau mengunduh dalam format PDF, XLSX, atau CSV.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isLoadingPreview}
                  onClick={() => handlePreview(type, 'pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90 text-xs font-medium disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {isLoadingPreview ? 'Loading...' : 'Preview'}
                </button>
                {REPORT_FORMATS.map((fmt) => {
                  const key = `${type}:${fmt}`;
                  const isDownloading = downloadingKey === key;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isDownloading || isLoadingPreview}
                      onClick={() => handlePreview(type, fmt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-mono uppercase disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isDownloading ? '...' : fmt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {preview && (
        <div className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold capitalize">
                Preview: {preview.type} Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {preview.rows.length} baris data
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              {REPORT_FORMATS.map((fmt) => {
                const key = `${preview.type}:${fmt}`;
                const isDownloading = downloadingKey === key;
                const isSelected = preview.selectedFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    disabled={isDownloading}
                    onClick={() => handleDownload(preview.type, fmt)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase disabled:opacity-50 ${
                      isSelected
                        ? 'bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90'
                        : 'border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {isDownloading ? '...' : `Export ${fmt}`}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                className="inline-flex items-center p-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-zinc-900/50 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <tr>
                  {preview.headers.map((header, idx) => (
                    <th key={idx} className="px-3 py-2 font-semibold whitespace-nowrap">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {preview.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(preview.headers.length, 1)}
                      className="px-3 py-6 text-center text-slate-500 dark:text-zinc-400"
                    >
                      Tidak ada data untuk laporan {preview.type}.
                    </td>
                  </tr>
                ) : (
                  preview.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/30">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
