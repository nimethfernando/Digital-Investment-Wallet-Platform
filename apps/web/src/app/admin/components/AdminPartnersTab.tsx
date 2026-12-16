'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { api, extractErrorMessage, resolveMediaUrl } from '../../../lib/api';
import {
  Building2,
  Plus,
  Upload,
  Eye,
  EyeOff,
  Trash2,
  Edit3,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  CheckCircle2,
  Loader2,
  X,
  Search,
  Images,
  RefreshCw,
  Globe,
  Sparkles,
} from 'lucide-react';

export interface AdminPartnerRecord {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string | null;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface BulkDraftItem {
  tempId: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  category: string;
}

interface AdminPartnersTabProps {
  onFeedback: (f: { text: string; type: 'success' | 'error' }) => void;
  onVisibilityChanged?: (enabled: boolean) => void;
}

const SUGGESTED_CATEGORIES = [
  'Banking & Liquidity Rail',
  'Payment & Card Network',
  'Custody & Security',
  'FX & Settlement Partner',
  'Venture & Institutional',
  'Technology & Cloud',
];

function formatPartnerNameFromFilename(filename: string): string {
  const withoutExt = String(filename || '')
    .replace(/\.[^/.]+$/, '')
    .replace(/(?:logo|icon|mark|badge|dark|light|white|black|transparent|final|v[0-9]+)$/gi, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!withoutExt) return 'Partner Organization';
  return withoutExt
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 120);
}

export default function AdminPartnersTab({
  onFeedback,
  onVisibilityChanged,
}: AdminPartnersTabProps) {
  const [partners, setPartners] = useState<AdminPartnerRecord[]>([]);
  const [sectionEnabled, setSectionEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [togglingSection, setTogglingSection] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');

  // Single add form state
  const [singleName, setSingleName] = useState('');
  const [singleLogoUrl, setSingleLogoUrl] = useState('');
  const [singleWebsiteUrl, setSingleWebsiteUrl] = useState('');
  const [singleCategory, setSingleCategory] = useState('');
  const [singleActive, setSingleActive] = useState(true);
  const [uploadingSingleLogo, setUploadingSingleLogo] = useState(false);
  const [savingSingle, setSavingSingle] = useState(false);
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);

  // Bulk upload state (for 20-25+ logos at once)
  const [bulkItems, setBulkItems] = useState<BulkDraftItem[]>([]);
  const [bulkDefaultCategory, setBulkDefaultCategory] = useState('');
  const [uploadingBulkProgress, setUploadingBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [savingBulk, setSavingBulk] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit modal state
  const [editingPartner, setEditingPartner] = useState<AdminPartnerRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editLogoUrl, setEditLogoUrl] = useState('');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Per-row action spinners
  const [busyPartnerId, setBusyPartnerId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const loadPartners = async () => {
    setLoading(true);
    try {
      const res = await api.get('/cms/admin/partners');
      if (res.data?.success) {
        const nextEnabled = Boolean(res.data.enabled);
        setSectionEnabled(nextEnabled);
        setPartners(Array.isArray(res.data.partners) ? res.data.partners : []);
        onVisibilityChanged?.(nextEnabled);
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to load partners.'), type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPartners();
  }, []);

  const uploadLogoFile = async (file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append('partner_logo', file);
    const res = await api.post('/upload/partner-logo', fd);
    if (res.data?.success && res.data?.url) {
      return String(res.data.url);
    }
    throw new Error(res.data?.message || 'Upload did not return an image URL');
  };

  const handleToggleSectionVisibility = async () => {
    const next = !sectionEnabled;
    setTogglingSection(true);
    try {
      const res = await api.put('/cms/admin/partners/visibility', { enabled: next });
      if (res.data?.success) {
        setSectionEnabled(next);
        onVisibilityChanged?.(next);
        onFeedback({
          text: res.data.message || (next ? 'Partners showcase enabled on public website.' : 'Partners showcase hidden.'),
          type: 'success',
        });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to toggle partners visibility.'), type: 'error' });
    } finally {
      setTogglingSection(false);
    }
  };

  const handleSingleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSingleLogo(true);
    try {
      const url = await uploadLogoFile(file);
      if (url) {
        setSingleLogoUrl(url);
        if (!singleName.trim()) {
          setSingleName(formatPartnerNameFromFilename(file.name));
        }
        onFeedback({ text: `Uploaded "${file.name}".`, type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to upload partner logo.'), type: 'error' });
    } finally {
      setUploadingSingleLogo(false);
      e.target.value = '';
    }
  };

  const handleAddSinglePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleName.trim()) {
      onFeedback({ text: 'Please enter the partner name.', type: 'error' });
      return;
    }
    if (!singleLogoUrl.trim()) {
      onFeedback({ text: 'Please upload a partner logo image or paste a logo URL.', type: 'error' });
      return;
    }
    setSavingSingle(true);
    try {
      const res = await api.post('/cms/admin/partners', {
        name: singleName.trim(),
        logoUrl: singleLogoUrl.trim(),
        websiteUrl: singleWebsiteUrl.trim() || null,
        category: singleCategory.trim() || null,
        isActive: singleActive,
      });
      if (res.data?.success && res.data?.partner) {
        setPartners((prev) => [...prev, res.data.partner]);
        setSingleName('');
        setSingleLogoUrl('');
        setSingleWebsiteUrl('');
        setSingleCategory('');
        setSingleActive(true);
        onFeedback({ text: res.data.message || 'Partner added!', type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to add partner.'), type: 'error' });
    } finally {
      setSavingSingle(false);
    }
  };

  const handleBulkFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setUploadingBulkProgress({ done: 0, total: fileList.length });
    const uploadedDrafts: BulkDraftItem[] = [];
    let failCount = 0;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      try {
        const url = await uploadLogoFile(file);
        if (url) {
          uploadedDrafts.push({
            tempId: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            name: formatPartnerNameFromFilename(file.name),
            logoUrl: url,
            websiteUrl: '',
            category: bulkDefaultCategory.trim(),
          });
        }
      } catch {
        failCount += 1;
      } finally {
        setUploadingBulkProgress({ done: i + 1, total: fileList.length });
      }
    }

    setUploadingBulkProgress(null);
    if (uploadedDrafts.length > 0) {
      setBulkItems((prev) => [...prev, ...uploadedDrafts]);
      onFeedback({
        text: `Uploaded ${uploadedDrafts.length} logo${uploadedDrafts.length === 1 ? '' : 's'}${failCount ? ` (${failCount} failed)` : ''}. Review names below and click Save All Partners.`,
        type: failCount && uploadedDrafts.length === 0 ? 'error' : 'success',
      });
    } else if (failCount > 0) {
      onFeedback({ text: `Failed to upload ${failCount} image(s). Ensure valid PNG/JPG/WEBP/SVG files.`, type: 'error' });
    }
  };

  const handleSaveBulkPartners = async () => {
    const valid = bulkItems.filter((item) => item.name.trim() && item.logoUrl.trim());
    if (valid.length === 0) {
      onFeedback({ text: 'Add at least one valid partner name and logo before saving.', type: 'error' });
      return;
    }
    setSavingBulk(true);
    try {
      const res = await api.post('/cms/admin/partners/bulk', {
        partners: valid.map((item) => ({
          name: item.name.trim(),
          logoUrl: item.logoUrl.trim(),
          websiteUrl: item.websiteUrl.trim() || null,
          category: item.category.trim() || null,
          isActive: true,
        })),
      });
      if (res.data?.success && Array.isArray(res.data?.partners)) {
        setPartners((prev) => [...prev, ...res.data.partners]);
        setBulkItems([]);
        onFeedback({ text: res.data.message || `Saved ${res.data.partners.length} partners!`, type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to save partners batch.'), type: 'error' });
    } finally {
      setSavingBulk(false);
    }
  };

  const handleTogglePartnerActive = async (partner: AdminPartnerRecord) => {
    setBusyPartnerId(partner.id);
    try {
      const res = await api.patch(`/cms/admin/partners/${partner.id}`, {
        isActive: !partner.isActive,
      });
      if (res.data?.success && res.data?.partner) {
        setPartners((prev) => prev.map((p) => (p.id === partner.id ? res.data.partner : p)));
        onFeedback({
          text: `${partner.name} is now ${!partner.isActive ? 'visible' : 'hidden'}.`,
          type: 'success',
        });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to toggle partner status.'), type: 'error' });
    } finally {
      setBusyPartnerId(null);
    }
  };

  const handleMovePartner = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= partners.length) return;
    const nextOrder = [...partners];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);
    setPartners(nextOrder);
    setReordering(true);
    try {
      await api.put('/cms/admin/partners/reorder', {
        orderedIds: nextOrder.map((p) => p.id),
      });
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to save partner order.'), type: 'error' });
      void loadPartners();
    } finally {
      setReordering(false);
    }
  };

  const handleDeletePartner = async (partner: AdminPartnerRecord) => {
    if (!confirm(`Remove "${partner.name}" from the Partners list?`)) return;
    setBusyPartnerId(partner.id);
    try {
      const res = await api.delete(`/cms/admin/partners/${partner.id}`);
      if (res.data?.success) {
        setPartners((prev) => prev.filter((p) => p.id !== partner.id));
        onFeedback({ text: `Deleted "${partner.name}".`, type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to delete partner.'), type: 'error' });
    } finally {
      setBusyPartnerId(null);
    }
  };

  const openEditModal = (p: AdminPartnerRecord) => {
    setEditingPartner(p);
    setEditName(p.name);
    setEditLogoUrl(p.logoUrl);
    setEditWebsiteUrl(p.websiteUrl || '');
    setEditCategory(p.category || '');
    setEditActive(p.isActive);
  };

  const handleEditLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingEditLogo(true);
    try {
      const url = await uploadLogoFile(file);
      if (url) {
        setEditLogoUrl(url);
        onFeedback({ text: `Uploaded replacement logo "${file.name}".`, type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to upload logo.'), type: 'error' });
    } finally {
      setUploadingEditLogo(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    if (!editName.trim() || !editLogoUrl.trim()) {
      onFeedback({ text: 'Partner name and logo are required.', type: 'error' });
      return;
    }
    setSavingEdit(true);
    try {
      const res = await api.put(`/cms/admin/partners/${editingPartner.id}`, {
        name: editName.trim(),
        logoUrl: editLogoUrl.trim(),
        websiteUrl: editWebsiteUrl.trim() || null,
        category: editCategory.trim() || null,
        isActive: editActive,
      });
      if (res.data?.success && res.data?.partner) {
        setPartners((prev) => prev.map((p) => (p.id === editingPartner.id ? res.data.partner : p)));
        setEditingPartner(null);
        onFeedback({ text: res.data.message || 'Partner updated.', type: 'success' });
      }
    } catch (err) {
      onFeedback({ text: extractErrorMessage(err, 'Failed to update partner.'), type: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.websiteUrl || '').toLowerCase().includes(q)
    );
  }, [partners, searchQuery]);

  const activeCount = useMemo(() => partners.filter((p) => p.isActive).length, [partners]);

  return (
    <div className="space-y-6">
      {/* Header + Public Section Visibility Toggle */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-extrabold text-lg text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-400" />
              <span>Strategic Partners &amp; Brand Logos Manager</span>
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                sectionEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {sectionEnabled ? 'LIVE ON WEBSITE' : 'HIDDEN ON WEBSITE'}
            </span>
          </div>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Upload your partner names and brand logos (supports single or batch upload of 20–25+ logos at once). Nothing is hardcoded—the Partners showcase renders on the Home and About pages only when toggled <strong className="text-slate-200">ON</strong> with active partners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadPartners()}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSectionVisibility}
            disabled={togglingSection || loading}
            className={`px-4 py-2.5 rounded-xl text-xs font-black border transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-lg ${
              sectionEnabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/50 shadow-emerald-600/20'
                : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            {togglingSection ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : sectionEnabled ? (
              <Eye className="w-4 h-4" />
            ) : (
              <EyeOff className="w-4 h-4" />
            )}
            <span>
              {sectionEnabled
                ? 'Partners Showcase: SHOWN (Click to Hide)'
                : 'Partners Showcase: HIDDEN (Click to Show)'}
            </span>
          </button>
        </div>
      </div>

      {sectionEnabled && activeCount === 0 && !loading && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            The Partners section toggle is currently <strong>ON</strong>, but no active partners have been uploaded yet. Upload your first partner logo below to make the section appear publicly.
          </span>
        </div>
      )}

      {/* Upload / Add Partners Panel */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h4 className="font-bold text-white text-sm">Add Partner Names &amp; Logos</h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Choose single entry or bulk upload multiple PNG, SVG, WEBP, or JPG logos at once.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setAddMode('single')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                addMode === 'single'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Single Partner</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode('bulk')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                addMode === 'bulk'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              <span>Bulk Upload Logos (20–25+)</span>
            </button>
          </div>
        </div>

        {addMode === 'single' ? (
          <form onSubmit={handleAddSinglePartner} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Logo Uploader Box */}
            <div className="lg:col-span-4 space-y-2.5">
              <label className="text-[11px] font-bold text-slate-400 uppercase font-mono block">
                Partner Logo *
              </label>
              <div className="p-4 rounded-2xl bg-slate-950 border border-dashed border-slate-700 flex flex-col items-center justify-center gap-3 min-h-[152px]">
                {singleLogoUrl ? (
                  <div className="relative w-full flex flex-col items-center gap-2">
                    <div className="w-full h-24 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-slate-700/50 p-2 flex items-center justify-center overflow-hidden">
                      <img
                        src={resolveMediaUrl(singleLogoUrl)}
                        alt={singleName || 'Partner logo preview'}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setSingleLogoUrl('')}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-emerald-400" />
                    <button
                      type="button"
                      onClick={() => singleFileInputRef.current?.click()}
                      disabled={uploadingSingleLogo}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {uploadingSingleLogo ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Choose Logo Image</span>
                        </>
                      )}
                    </button>
                    <p className="text-[10px] text-slate-500 text-center">PNG, SVG, WEBP, JPG (max 10 MB)</p>
                  </>
                )}
                <input
                  ref={singleFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif"
                  onChange={handleSingleFileChange}
                  className="hidden"
                />
              </div>
              <input
                type="text"
                value={singleLogoUrl}
                onChange={(e) => setSingleLogoUrl(e.target.value)}
                placeholder="Or paste hosted logo URL (https://...)"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-mono outline-none focus:border-emerald-500"
              />
            </div>

            {/* Partner Metadata Inputs */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                  Partner Organization Name *
                </label>
                <input
                  type="text"
                  required
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="e.g. Standard Custody Partner Ltd."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                  Category / Badge (Optional)
                </label>
                <input
                  type="text"
                  list="partner-category-suggestions"
                  value={singleCategory}
                  onChange={(e) => setSingleCategory(e.target.value)}
                  placeholder="e.g. Banking & Liquidity Rail"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                />
                <datalist id="partner-category-suggestions">
                  {SUGGESTED_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                  Website Link (Optional)
                </label>
                <input
                  type="text"
                  value={singleWebsiteUrl}
                  onChange={(e) => setSingleWebsiteUrl(e.target.value)}
                  placeholder="https://partner-website.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={singleActive}
                    onChange={(e) => setSingleActive(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span>Publish immediately as Active</span>
                </label>

                <button
                  type="submit"
                  disabled={savingSingle || uploadingSingleLogo}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/25 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingSingle ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>Add Partner</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-slate-950 border border-dashed border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <Images className="w-4 h-4 text-emerald-400" />
                  <span>Select Multiple Partner Logo Files at Once</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Select 5, 10, or 25+ logo files together. Partner names will auto-fill from filenames so you can tweak them cleanly before saving.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <input
                  type="text"
                  list="partner-category-suggestions"
                  value={bulkDefaultCategory}
                  onChange={(e) => setBulkDefaultCategory(e.target.value)}
                  placeholder="Default category (optional)"
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => bulkFileInputRef.current?.click()}
                  disabled={Boolean(uploadingBulkProgress)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {uploadingBulkProgress ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Uploading {uploadingBulkProgress.done}/{uploadingBulkProgress.total}...
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Select Logos</span>
                    </>
                  )}
                </button>
              </div>
              <input
                ref={bulkFileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif"
                onChange={handleBulkFilesSelected}
                className="hidden"
              />
            </div>

            {bulkItems.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">
                    Staged Batch ({bulkItems.length} partner{bulkItems.length === 1 ? '' : 's'} ready to review &amp; save)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkItems([])}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Clear Batch
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBulkPartners}
                      disabled={savingBulk}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {savingBulk ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>Save All {bulkItems.length} Partners</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {bulkItems.map((item) => (
                    <div
                      key={item.tempId}
                      className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-3"
                    >
                      <div className="w-16 h-14 rounded-xl bg-white/95 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={resolveMediaUrl(item.logoUrl)}
                          alt={item.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            setBulkItems((prev) =>
                              prev.map((x) => (x.tempId === item.tempId ? { ...x, name: e.target.value } : x))
                            )
                          }
                          placeholder="Partner name *"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-bold outline-none focus:border-emerald-500"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={item.category}
                            onChange={(e) =>
                              setBulkItems((prev) =>
                                prev.map((x) => (x.tempId === item.tempId ? { ...x, category: e.target.value } : x))
                              )
                            }
                            placeholder="Category (optional)"
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-[11px] outline-none"
                          />
                          <input
                            type="text"
                            value={item.websiteUrl}
                            onChange={(e) =>
                              setBulkItems((prev) =>
                                prev.map((x) => (x.tempId === item.tempId ? { ...x, websiteUrl: e.target.value } : x))
                              )
                            }
                            placeholder="Website URL (optional)"
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-[11px] outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBulkItems((prev) => prev.filter((x) => x.tempId !== item.tempId))}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 cursor-pointer shrink-0"
                        title="Remove from batch"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Saved Partners List */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="font-bold text-white text-sm">Saved Partners Directory ({partners.length})</h4>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-mono font-bold">
              {activeCount} Active
            </span>
            {partners.length - activeCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-mono font-bold">
                {partners.length - activeCount} Hidden
              </span>
            )}
            {reordering && (
              <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Saving order...
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter partners..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
            <span>Loading uploaded partners...</span>
          </div>
        ) : filteredPartners.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-800 rounded-2xl bg-slate-950/60">
            <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-xs font-bold text-slate-300">
              {partners.length === 0
                ? 'No partners uploaded yet.'
                : 'No partners match your search filter.'}
            </p>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Use the Single Partner form or Bulk Upload Logos above to add your partner names and brand logos without any hardcoding.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredPartners.map((partner) => {
              const globalIdx = partners.findIndex((p) => p.id === partner.id);
              const isBusy = busyPartnerId === partner.id;
              return (
                <div
                  key={partner.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    partner.isActive
                      ? 'bg-slate-950 border-slate-800 hover:border-emerald-500/40'
                      : 'bg-slate-950/50 border-slate-800/60 opacity-65'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="h-24 w-full rounded-xl bg-white/95 border border-slate-800/40 p-3 flex items-center justify-center overflow-hidden">
                      <img
                        src={resolveMediaUrl(partner.logoUrl)}
                        alt={partner.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h5 className="font-bold text-white text-sm leading-snug break-words">
                          {partner.name}
                        </h5>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase shrink-0 ${
                            partner.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {partner.isActive ? 'Active' : 'Hidden'}
                        </span>
                      </div>
                      {partner.category && (
                        <div className="text-[10px] font-mono text-emerald-400/90 truncate">
                          {partner.category}
                        </div>
                      )}
                      {partner.websiteUrl && (
                        <a
                          href={partner.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-300 truncate max-w-full"
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          <span className="truncate">{partner.websiteUrl.replace(/^https?:\/\//i, '')}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-1.5">
                    {!searchQuery.trim() ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={globalIdx <= 0 || reordering}
                          onClick={() => void handleMovePartner(globalIdx, -1)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-30 cursor-pointer"
                          title="Move earlier"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={globalIdx >= partners.length - 1 || reordering}
                          onClick={() => void handleMovePartner(globalIdx, 1)}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-30 cursor-pointer"
                          title="Move later"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-mono">#{globalIdx + 1}</span>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePartnerActive(partner)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer disabled:opacity-40"
                        title={partner.isActive ? 'Hide this partner' : 'Show this partner'}
                      >
                        {partner.isActive ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(partner)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-blue-400 cursor-pointer disabled:opacity-40"
                        title="Edit partner"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeletePartner(partner)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 text-rose-400 cursor-pointer disabled:opacity-40"
                        title="Delete partner"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Partner Modal */}
      {editingPartner && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-slate-950 border border-slate-800 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="font-bold text-white text-base">Edit Partner</h4>
              <button
                type="button"
                onClick={() => setEditingPartner(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-28 h-20 rounded-xl bg-white/95 border border-slate-700 p-2 flex items-center justify-center overflow-hidden shrink-0">
                  {editLogoUrl ? (
                    <img
                      src={resolveMediaUrl(editLogoUrl)}
                      alt={editName}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <Building2 className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer">
                    {uploadingEditLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploadingEditLogo ? 'Uploading...' : 'Replace Logo Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif"
                      onChange={handleEditLogoFile}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={editLogoUrl}
                    onChange={(e) => setEditLogoUrl(e.target.value)}
                    placeholder="Logo URL"
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-[11px] font-mono outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                  Partner Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                    Category (Optional)
                  </label>
                  <input
                    type="text"
                    list="partner-category-suggestions"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 uppercase font-mono">
                    Website URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={editWebsiteUrl}
                    onChange={(e) => setEditWebsiteUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                />
                <span>Active (shown publicly when Partners Showcase toggle is ON)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPartner(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || uploadingEditLogo}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
