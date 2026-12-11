import { useState, useMemo } from 'react';
import {
  Link2,
  Plus,
  ExternalLink,
  Search,
  Trash2,
  Edit2,
  Pin,
  X,
  Globe,
  RotateCw,
  PanelTop,
  Info,
  FolderOpen,
} from 'lucide-react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import ConfirmDialog from './ConfirmDialog';

type Person = 'partner1' | 'partner2' | 'both';

export interface SavedLink {
  id: string;
  title: string;
  url: string;
  category: string;
  note?: string;
  pinned?: boolean;
  createdAt: string;
  person: Person;
}

interface Props {
  activePerson: Person;
  partner1Name?: string;
  partner2Name?: string;
  accessToken: string | null;
  isReadOnly?: boolean;
}

const PRESET_CATEGORIES = ['General', 'Work', 'Finance', 'Learning', 'Shopping', 'Tools', 'Entertainment'];

function normalizeUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function getDomainName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

function getFaviconUrl(url: string): string {
  const domain = getDomainName(url);
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

/**
 * Converts common share URLs (like YouTube watch links) into embed-friendly URLs
 * when opened in the in-app viewer.
 */
function getEmbeddableUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '');
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    return url;
  } catch {
    return url;
  }
}

export default function Links({ activePerson, accessToken, isReadOnly = false }: Props) {
  const [links, setLinks] = useSupabasePersistedState<SavedLink[]>('saved_links', [], [], accessToken);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('General');
  const [noteInput, setNoteInput] = useState('');
  const [pinnedInput, setPinnedInput] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // In-app viewer modal state
  const [previewLink, setPreviewLink] = useState<SavedLink | null>(null);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeReloadKey, setIframeReloadKey] = useState(0);

  // Delete confirm state
  const [confirmDeleteLink, setConfirmDeleteLink] = useState<SavedLink | null>(null);

  const personLinks = useMemo(
    () => links.filter((item) => !item.person || item.person === activePerson),
    [links, activePerson]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    personLinks.forEach((l) => {
      if (l.category?.trim()) set.add(l.category.trim());
    });
    return Array.from(set);
  }, [personLinks]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return personLinks
      .filter((item) => {
        const matchesCat =
          selectedCategory === 'All' ||
          (item.category || 'General').toLowerCase() === selectedCategory.toLowerCase();
        if (!matchesCat) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.url.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q) ||
          (item.note || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [personLinks, selectedCategory, searchQuery]);

  const openAddModal = () => {
    setEditingLinkId(null);
    setTitleInput('');
    setUrlInput('');
    setCategoryInput(selectedCategory !== 'All' ? selectedCategory : 'General');
    setNoteInput('');
    setPinnedInput(false);
    setFormError(null);
    setShowFormModal(true);
  };

  const openEditModal = (link: SavedLink) => {
    setEditingLinkId(link.id);
    setTitleInput(link.title);
    setUrlInput(link.url);
    setCategoryInput(link.category || 'General');
    setNoteInput(link.note || '');
    setPinnedInput(Boolean(link.pinned));
    setFormError(null);
    setShowFormModal(true);
  };

  const handleSaveLink = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validUrl = normalizeUrl(urlInput);
    if (!validUrl) {
      setFormError('Please enter a valid website URL (e.g. https://wikipedia.org).');
      return;
    }

    const domainFallback = getDomainName(validUrl);
    const finalTitle = titleInput.trim() || domainFallback;
    const finalCategory = categoryInput.trim() || 'General';

    if (editingLinkId) {
      setLinks((prev) =>
        prev.map((item) =>
          item.id === editingLinkId
            ? {
                ...item,
                title: finalTitle,
                url: validUrl,
                category: finalCategory,
                note: noteInput.trim() || undefined,
                pinned: pinnedInput,
              }
            : item
        )
      );
    } else {
      const created: SavedLink = {
        id: Date.now().toString(),
        title: finalTitle,
        url: validUrl,
        category: finalCategory,
        note: noteInput.trim() || undefined,
        pinned: pinnedInput,
        createdAt: new Date().toISOString(),
        person: activePerson,
      };
      setLinks((prev) => [created, ...prev]);
    }

    setShowFormModal(false);
  };

  const togglePinLink = (id: string) => {
    if (isReadOnly) return;
    setLinks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item))
    );
  };

  const openInAppViewer = (link: SavedLink) => {
    setPreviewLink(link);
    setIframeLoading(true);
    setIframeReloadKey((k) => k + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
                Saved Links
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Save your favorite websites and view them inside the app or open in a new tab
              </p>
            </div>
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={openAddModal}
              className="w-full sm:w-auto px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Link</span>
            </button>
          )}
        </div>

        {/* Search + Category Filter Row */}
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search links, domains, notes..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-scroll pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Links Grid */}
      {filteredLinks.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-8 sm:p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <Globe className="w-6 h-6" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
            {personLinks.length === 0 ? 'No saved links yet' : 'No matching links found'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto">
            {personLinks.length === 0
              ? 'Save your frequently visited dashboards, docs, articles, or tools to launch them right from TrackMyDay.'
              : 'Try adjusting your search query or switching category filter.'}
          </p>
          {personLinks.length === 0 && !isReadOnly && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Link</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {filteredLinks.map((link) => {
            const domain = getDomainName(link.url);
            return (
              <div
                key={link.id}
                className={`bg-white dark:bg-gray-800 rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-3 ${
                  link.pinned
                    ? 'border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-100 dark:ring-indigo-900/40'
                    : 'border-gray-200 dark:border-gray-700 hover:border-indigo-300 dark:hover:border-indigo-700'
                }`}
              >
                {/* Top Card Content */}
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={getFaviconUrl(link.url)}
                          alt=""
                          className="w-5 h-5 object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate"
                          title={link.title}
                        >
                          {link.title}
                        </h3>
                        <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                          {domain}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isReadOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => togglePinLink(link.id)}
                            title={link.pinned ? 'Unpin link' : 'Pin link'}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              link.pinned
                                ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60'
                                : 'text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(link)}
                            title="Edit link"
                            className="p-1.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLink(link)}
                            title="Delete link"
                            className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80">
                      <FolderOpen className="w-2.5 h-2.5" />
                      <span>{link.category || 'General'}</span>
                    </span>
                    {link.note && (
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-full">
                        {link.note}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Action Buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => openInAppViewer(link)}
                    className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <PanelTop className="w-3.5 h-3.5" />
                    <span>View In-App</span>
                  </button>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open in new browser tab"
                    className="py-2 px-3 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>New Tab</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Link Modal */}
      {showFormModal && (
        <div
          onClick={() => setShowFormModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cursor-default bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-indigo-50/70 dark:bg-gray-900">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  {editingLinkId ? 'Edit Saved Link' : 'Add Website Link'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLink} className="p-5 space-y-3.5">
              {formError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Website URL *
                </label>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://en.wikipedia.org"
                  autoFocus
                  required
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Optional (defaults to site domain)"
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Category
                </label>
                <input
                  type="text"
                  list="links-category-presets"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder="General"
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <datalist id="links-category-presets">
                  {PRESET_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Short description or reminder..."
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={pinnedInput}
                  onChange={(e) => setPinnedInput(e.target.checked)}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Pin this link to the top</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm cursor-pointer"
                >
                  {editingLinkId ? 'Save Changes' : 'Save Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Website Viewer Modal */}
      {previewLink && (
        <div
          onClick={() => setPreviewLink(null)}
          className="fixed inset-0 z-[9999] bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cursor-default bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Viewer Header */}
            <div className="px-3.5 sm:px-4 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={getFaviconUrl(previewLink.url)}
                  alt=""
                  className="w-4 h-4 shrink-0"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                    {previewLink.title}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-gray-400 dark:text-gray-500 truncate">
                    {previewLink.url}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIframeLoading(true);
                    setIframeReloadKey((k) => k + 1);
                  }}
                  title="Reload page"
                  className="p-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${iframeLoading ? 'animate-spin' : ''}`} />
                </button>
                <a
                  href={previewLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Open in New Tab</span>
                  <span className="sm:hidden">Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewLink(null)}
                  title="Close viewer"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Browser Security Note Bar */}
            <div className="px-3.5 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/50 border-b border-indigo-100 dark:border-indigo-900 text-[11px] text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Info className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate">
                  Some sites (e.g., Google, banks, social apps) block in-app embedding. If blank or refused, use <strong>Open in New Tab</strong>.
                </span>
              </div>
            </div>

            {/* Iframe Container */}
            <div className="relative flex-1 bg-white dark:bg-gray-950">
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 dark:bg-gray-900/80 pointer-events-none z-10">
                  <RotateCw className="w-6 h-6 text-indigo-600 animate-spin" />
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                    Loading website preview...
                  </p>
                </div>
              )}
              <iframe
                key={`${previewLink.id}-${iframeReloadKey}`}
                src={getEmbeddableUrl(previewLink.url)}
                title={previewLink.title}
                onLoad={() => setIframeLoading(false)}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Link */}
      {confirmDeleteLink && (
        <ConfirmDialog
          title="Delete Saved Link"
          message={`Remove "${confirmDeleteLink.title}" from your saved links?`}
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={() => {
            setLinks((prev) => prev.filter((item) => item.id !== confirmDeleteLink.id));
            if (previewLink?.id === confirmDeleteLink.id) setPreviewLink(null);
            setConfirmDeleteLink(null);
          }}
          onCancel={() => setConfirmDeleteLink(null)}
        />
      )}
    </div>
  );
}
