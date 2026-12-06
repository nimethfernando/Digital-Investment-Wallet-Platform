'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export interface PaginationControlsProps {
  currentPage?: number;
  totalItems?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pagination?: {
    page: number;
    totalItems: number;
    pageSize: number;
    setPage: (page: number) => void;
    setPageSize?: (size: number) => void;
    totalPages?: number;
  };
  pageSizeOptions?: number[];
  itemLabel?: string;
  theme?: 'dark' | 'auto';
  className?: string;
}

/**
 * Reusable client-side pagination state helper that safely clamps the active
 * page whenever filtered item counts shrink or pageSize changes.
 */
export function usePagination<T>(items: T[], defaultPageSize = 25) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    totalItems,
    totalPages,
    pagedItems,
    pageItems: pagedItems,
  };
}

/**
 * Build a clear numbered page sequence that always shows up to 5 consecutive
 * numbered pages (e.g. 1, 2, 3, 4, 5 ... 120) so admins can browse across
 * 100+ pages cleanly without losing context.
 */
export function buildPaginationSequence(
  safePage: number,
  totalPages: number
): Array<number | 'ellipsis-start' | 'ellipsis-end'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  // Near the start: 1, 2, 3, 4, 5, ..., totalPages
  if (safePage <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-end', totalPages];
  }

  // Near the end: 1, ..., N-4, N-3, N-2, N-1, N
  if (safePage >= totalPages - 3) {
    return [
      1,
      'ellipsis-start',
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  // Middle window: 1, ..., p-2, p-1, p, p+1, p+2, ..., totalPages
  return [
    1,
    'ellipsis-start',
    safePage - 2,
    safePage - 1,
    safePage,
    safePage + 1,
    safePage + 2,
    'ellipsis-end',
    totalPages,
  ];
}

export default function PaginationControls(props: PaginationControlsProps) {
  const currentPage = props.pagination ? props.pagination.page : (props.currentPage ?? 1);
  const totalItems = props.pagination ? props.pagination.totalItems : (props.totalItems ?? 0);
  const pageSize = props.pagination ? props.pagination.pageSize : (props.pageSize ?? 25);
  const onPageChange = props.pagination ? props.pagination.setPage : (props.onPageChange ?? (() => {}));
  const onPageSizeChange = props.pagination?.setPageSize || props.onPageSizeChange;
  const rawOptions = props.pageSizeOptions || [10, 25, 50, 100];
  const pageSizeOptions = useMemo(() => {
    const set = new Set<number>(rawOptions);
    if (Number.isFinite(pageSize) && pageSize > 0) set.add(pageSize);
    return Array.from(set).sort((a, b) => a - b);
  }, [rawOptions, pageSize]);
  const itemLabel = props.itemLabel || 'records';
  const theme = props.theme || 'auto';
  const className = props.className || '';

  const [jumpInput, setJumpInput] = useState('');

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  if (totalItems === 0) return null;

  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);

  const pageNumbers = buildPaginationSequence(safePage, totalPages);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(Math.max(1, parsed), totalPages);
    onPageChange(clamped);
    setJumpInput('');
  };

  const isDark = theme === 'dark';
  const containerText = isDark ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400';
  const borderClass = isDark ? 'border-slate-800' : 'border-slate-200 dark:border-slate-800';
  const btnBase = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';
  const activeBtn = isDark
    ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm shadow-emerald-600/30'
    : 'bg-slate-900 dark:bg-emerald-600 border-slate-900 dark:border-emerald-500 text-white shadow-sm';
  const strongText = isDark ? 'text-white' : 'text-slate-900 dark:text-white';
  const selectClass = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-200'
    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200';

  return (
    <div
      className={`flex flex-col lg:flex-row items-center justify-between gap-3 pt-4 border-t ${borderClass} text-xs ${containerText} ${className}`}
    >
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
        <span>
          Showing <strong className={`font-mono ${strongText}`}>{startIndex.toLocaleString()}</strong>–
          <strong className={`font-mono ${strongText}`}>{endIndex.toLocaleString()}</strong> of{' '}
          <strong className={`font-mono ${strongText}`}>{totalItems.toLocaleString()}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className={`px-2 py-1 rounded-lg border font-mono text-[11px] font-bold outline-none cursor-pointer ${selectClass}`}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} / page
                </option>
              ))}
            </select>
          </label>
        )}

        <span className="font-mono text-[11px] whitespace-nowrap">
          Page <strong className={strongText}>{safePage.toLocaleString()}</strong> of{' '}
          <strong className={strongText}>{totalPages.toLocaleString()}</strong>
        </span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        {totalPages > 5 && (
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            title="First page"
            className={`px-2 py-1.5 rounded-lg border font-bold inline-flex items-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors ${btnBase}`}
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className={`px-2.5 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap ${btnBase}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Previous</span>
        </button>

        {pageNumbers.map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === safePage ? 'page' : undefined}
              className={`min-w-[30px] px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                item === safePage ? activeBtn : btnBase
              }`}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="px-1 font-mono text-slate-500 select-none">
              …
            </span>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className={`px-2.5 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap ${btnBase}`}
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {totalPages > 5 && (
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            title="Last page"
            className={`px-2 py-1.5 rounded-lg border font-bold inline-flex items-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors ${btnBase}`}
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        )}

        {totalPages > 5 && (
          <form onSubmit={handleJumpSubmit} className="inline-flex items-center gap-1 ml-1">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="Page #"
              aria-label="Go to page number"
              className={`w-16 px-2 py-1 rounded-lg border font-mono text-[11px] font-bold outline-none focus:border-emerald-500 ${selectClass}`}
            />
            <button
              type="submit"
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${btnBase}`}
            >
              Go
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
