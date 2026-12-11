import { useState, useMemo } from 'react';
import {
  StickyNote,
  Plus,
  Search,
  Trash2,
  Edit2,
  Pin,
  X,
  Copy,
  Check,
  Table2,
  Columns3,
  Grid2x2,
  Grid3x3,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import ConfirmDialog from './ConfirmDialog';

type Person = 'partner1' | 'partner2' | 'both';
type NotePreset = '2x2' | '3x3' | 'custom';

export interface QuickNote {
  id: string;
  title: string;
  description?: string;
  preset: NotePreset;
  headers?: string[];
  rows: string[][];
  pinned?: boolean;
  createdAt: string;
  updatedAt?: string;
  person: Person;
}

interface Props {
  activePerson: Person;
  partner1Name?: string;
  partner2Name?: string;
  accessToken: string | null;
  isReadOnly?: boolean;
}

function createEmptyGrid(rowCount: number, colCount: number): string[][] {
  return Array.from({ length: rowCount }, () => Array.from({ length: colCount }, () => ''));
}

function resizeGrid(
  current: string[][],
  nextRows: number,
  nextCols: number
): string[][] {
  return Array.from({ length: nextRows }, (_, r) =>
    Array.from({ length: nextCols }, (_, c) => current[r]?.[c] ?? '')
  );
}

export default function QuickNotes({ activePerson, accessToken, isReadOnly = false }: Props) {
  const [notes, setNotes] = useSupabasePersistedState<QuickNote[]>(
    'saved_quick_notes',
    [],
    [],
    accessToken
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});

  // Add / Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [preset, setPreset] = useState<NotePreset>('2x2');
  const [headers, setHeaders] = useState<string[]>(['Key', 'Value']);
  const [rows, setRows] = useState<string[][]>(createEmptyGrid(2, 2));
  const [pinnedInput, setPinnedInput] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Confirm
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<QuickNote | null>(null);

  const personNotes = useMemo(
    () => notes.filter((n) => !n.person || n.person === activePerson),
    [notes, activePerson]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return personNotes
      .filter((note) => {
        if (!q) return true;
        if (note.title.toLowerCase().includes(q)) return true;
        if ((note.description || '').toLowerCase().includes(q)) return true;
        return note.rows.some((row) => row.some((cell) => cell.toLowerCase().includes(q)));
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      });
  }, [personNotes, searchQuery]);

  const applyPreset = (nextPreset: NotePreset) => {
    setPreset(nextPreset);
    if (nextPreset === '2x2') {
      setHeaders(['Key', 'Value']);
      setRows((prev) => resizeGrid(prev, 2, 2));
    } else if (nextPreset === '3x3') {
      setHeaders(['Column 1', 'Column 2', 'Column 3']);
      setRows((prev) => resizeGrid(prev, 3, 3));
    } else {
      // Keep current grid or default 2-col Key/Value for custom
      if (rows.length === 0 || (rows[0]?.length || 0) === 0) {
        setHeaders(['Key', 'Value']);
        setRows(createEmptyGrid(2, 2));
      }
    }
  };

  const openAddModal = () => {
    setEditingNoteId(null);
    setTitleInput('');
    setDescriptionInput('');
    setPreset('2x2');
    setHeaders(['Key', 'Value']);
    setRows(createEmptyGrid(2, 2));
    setPinnedInput(false);
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (note: QuickNote) => {
    const colCount = note.rows[0]?.length || 2;
    setEditingNoteId(note.id);
    setTitleInput(note.title);
    setDescriptionInput(note.description || '');
    setPreset(note.preset || (colCount === 2 && note.rows.length === 2 ? '2x2' : colCount === 3 && note.rows.length === 3 ? '3x3' : 'custom'));
    setHeaders(
      note.headers && note.headers.length === colCount
        ? [...note.headers]
        : colCount === 2
        ? ['Key', 'Value']
        : Array.from({ length: colCount }, (_, i) => `Column ${i + 1}`)
    );
    setRows(note.rows.map((r) => [...r]));
    setPinnedInput(Boolean(note.pinned));
    setFormError(null);
    setShowModal(true);
  };

  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    setRows((prev) =>
      prev.map((row, ri) => (ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? val : cell)) : row))
    );
  };

  const updateHeader = (cIdx: number, val: string) => {
    setHeaders((prev) => prev.map((h, ci) => (ci === cIdx ? val : h)));
  };

  const addTableRow = () => {
    const cols = rows[0]?.length || headers.length || 2;
    setPreset('custom');
    setRows((prev) => [...prev, Array.from({ length: cols }, () => '')]);
  };

  const removeTableRow = (rIdx: number) => {
    if (rows.length <= 1) return;
    setPreset('custom');
    setRows((prev) => prev.filter((_, ri) => ri !== rIdx));
  };

  const addTableColumn = () => {
    const nextIdx = (rows[0]?.length || headers.length) + 1;
    if (nextIdx > 6) return;
    setPreset('custom');
    setHeaders((prev) => [...prev, `Column ${nextIdx}`]);
    setRows((prev) => prev.map((row) => [...row, '']));
  };

  const removeTableColumn = (cIdx: number) => {
    const currentCols = rows[0]?.length || headers.length;
    if (currentCols <= 2) return;
    setPreset('custom');
    setHeaders((prev) => prev.filter((_, ci) => ci !== cIdx));
    setRows((prev) => prev.map((row) => row.filter((_, ci) => ci !== cIdx)));
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!titleInput.trim()) {
      setFormError('Please enter a note title.');
      return;
    }

    const colCount = rows[0]?.length || 2;
    const cleanedHeaders = Array.from({ length: colCount }, (_, i) =>
      (headers[i] || '').trim() || (colCount === 2 ? (i === 0 ? 'Key' : 'Value') : `Col ${i + 1}`)
    );

    const hasAnyValue = rows.some((row) => row.some((cell) => cell.trim() !== ''));
    if (!hasAnyValue) {
      setFormError('Please fill in at least one cell or key-value pair.');
      return;
    }

    const nowIso = new Date().toISOString();

    if (editingNoteId) {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === editingNoteId
            ? {
                ...n,
                title: titleInput.trim(),
                description: descriptionInput.trim() || undefined,
                preset,
                headers: cleanedHeaders,
                rows: rows.map((r) => r.map((c) => c.trim())),
                pinned: pinnedInput,
                updatedAt: nowIso,
              }
            : n
        )
      );
    } else {
      const created: QuickNote = {
        id: Date.now().toString(),
        title: titleInput.trim(),
        description: descriptionInput.trim() || undefined,
        preset,
        headers: cleanedHeaders,
        rows: rows.map((r) => r.map((c) => c.trim())),
        pinned: pinnedInput,
        createdAt: nowIso,
        updatedAt: nowIso,
        person: activePerson,
      };
      setNotes((prev) => [created, ...prev]);
    }

    setShowModal(false);
  };

  const togglePin = (id: string) => {
    if (isReadOnly) return;
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)));
  };

  const handleCopy = async (keyId: string, text: string) => {
    if (!text) return;
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        // Fallback below when clipboard API is blocked (e.g., non-HTTPS LAN IP)
      }
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedCellKey(keyId);
      setTimeout(() => {
        setCopiedCellKey((prev) => (prev === keyId ? null : prev));
      }, 1500);
    }
  };

  const colCount = rows[0]?.length || headers.length || 2;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <StickyNote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
                Quick Notes
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Save 2×2 key-value pairs, 3×3 grids, or custom editable tables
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
              <span>Add Notes</span>
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes by title, description, or cell value..."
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
        </div>
      </div>

      {/* Saved Notes List */}
      {filteredNotes.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-8 sm:p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
            <Table2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100">
            {personNotes.length === 0 ? 'No quick notes yet' : 'No matching notes found'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto">
            {personNotes.length === 0
              ? 'Create a 2×2 key-value note (e.g. username & password for exam), 3×3 table, or custom table.'
              : 'Try a different search keyword.'}
          </p>
          {personNotes.length === 0 && !isReadOnly && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Note</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNotes.map((note) => {
            const cols = note.rows[0]?.length || 2;
            const isKeyVal = cols === 2;
            return (
              <div
                key={note.id}
                className={`bg-white dark:bg-gray-800 rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all flex flex-col gap-3 ${
                  note.pinned
                    ? 'border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-100 dark:ring-indigo-900/40'
                    : 'border-gray-200 dark:border-gray-700'
                }`}
              >
                {/* Simplified Note Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 truncate">
                        {note.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80">
                        {note.rows.length}×{cols}
                      </span>
                    </div>
                    {note.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 break-words">
                        {note.description}
                      </p>
                    )}
                    {!expandedNotes[note.id] && (
                      <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5 truncate">
                        {isKeyVal
                          ? note.rows
                              .map((r) => (r[0] || '').trim())
                              .filter(Boolean)
                              .join(' • ') || `${note.rows.length} key-value pairs (hidden)`
                          : `${note.rows.length} rows × ${cols} columns (hidden)`}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedNotes((prev) => ({
                          ...prev,
                          [note.id]: !prev[note.id],
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer flex items-center gap-1"
                      title={expandedNotes[note.id] ? 'Hide saved table' : 'View saved table'}
                    >
                      {expandedNotes[note.id] ? (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>View</span>
                        </>
                      )}
                    </button>
                    {!isReadOnly && (
                      <>
                        <button
                          type="button"
                          onClick={() => togglePin(note.id)}
                          title={note.pinned ? 'Unpin note' : 'Pin note'}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            note.pinned
                              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60'
                              : 'text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(note)}
                          title="Edit note table"
                          className="p-1.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNote(note)}
                          title="Delete note"
                          className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Table View (Shows all saved keys & values clearly with 1-click Copy) */}
                {expandedNotes[note.id] && (
                <div className="overflow-x-auto touch-scroll rounded-xl border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-xs border-collapse">
                    {!isKeyVal && note.headers && note.headers.length > 0 && (
                      <thead>
                        <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                          {note.headers.map((h, ci) => (
                            <th
                              key={ci}
                              className="px-3 py-2 text-left font-bold text-gray-600 dark:text-gray-300 border-r border-gray-200 dark:border-gray-700 last:border-r-0"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
                      {note.rows.map((row, ri) => (
                        <tr
                          key={ri}
                          className="hover:bg-gray-50/70 dark:hover:bg-gray-700/40 transition-colors"
                        >
                          {row.map((cell, ci) => {
                            const cellKey = `${note.id}-${ri}-${ci}`;
                            const isValCol = isKeyVal ? ci === 1 : true;

                            return (
                              <td
                                key={ci}
                                className={`px-3 py-2 border-r border-gray-100 dark:border-gray-700/70 last:border-r-0 ${
                                  isKeyVal && ci === 0
                                    ? 'font-semibold text-gray-600 dark:text-gray-300 bg-gray-50/80 dark:bg-gray-900/50 w-2/5'
                                    : 'text-gray-900 dark:text-gray-100 font-medium'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="break-all">
                                    {cell || <span className="text-gray-300 dark:text-gray-600">—</span>}
                                  </span>
                                  {cell && isValCol && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(cellKey, cell)}
                                      title="Copy value"
                                      className="p-1 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded cursor-pointer shrink-0"
                                    >
                                      {copiedCellKey === cellKey ? (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                          <Check className="w-3 h-3" />
                                          <span>Copied</span>
                                        </span>
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Note Table Modal */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cursor-default bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-indigo-50/70 dark:bg-gray-900 shrink-0">
              <div className="flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  {editingNoteId ? 'Edit Quick Note' : 'Add Quick Note'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-medium">
                  {formError}
                </div>
              )}

              {/* Title + Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="e.g. Exam, WiFi, Bank..."
                    autoFocus
                    required
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    value={descriptionInput}
                    onChange={(e) => setDescriptionInput(e.target.value)}
                    placeholder="Short note or context..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                </div>
              </div>

              {/* Layout Size Presets: 2x2 Key-Value, 3x3 Table, Custom */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  Table Layout
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset('2x2')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      preset === '2x2'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                    }`}
                  >
                    <Grid2x2 className="w-3.5 h-3.5" />
                    <span>2×2 (Key-Value)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('3x3')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      preset === '3x3'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                    }`}
                  >
                    <Grid3x3 className="w-3.5 h-3.5" />
                    <span>3×3 Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('custom')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      preset === 'custom'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    <span>Custom ({rows.length}×{colCount})</span>
                  </button>
                </div>
              </div>

              {/* Editable Table Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    Table Data (Everything Editable)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={addTableRow}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Row</span>
                    </button>
                    <button
                      type="button"
                      onClick={addTableColumn}
                      disabled={colCount >= 6}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Col</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto touch-scroll rounded-xl border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                        {Array.from({ length: colCount }, (_, ci) => (
                          <th key={ci} className="p-1.5 border-r border-gray-200 dark:border-gray-700 last:border-r-0 min-w-[115px]">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={headers[ci] ?? ''}
                                onChange={(e) => updateHeader(ci, e.target.value)}
                                placeholder={colCount === 2 ? (ci === 0 ? 'Key' : 'Value') : `Column ${ci + 1}`}
                                className="w-full px-2 py-1 text-[11px] font-bold bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              />
                              {colCount > 2 && (
                                <button
                                  type="button"
                                  onClick={() => removeTableColumn(ci)}
                                  title="Remove column"
                                  className="p-1 text-red-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                        <th className="w-8 p-1"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="p-1.5 border-r border-gray-100 dark:border-gray-700">
                              <input
                                type="text"
                                value={cell}
                                onChange={(e) => updateCell(ri, ci, e.target.value)}
                                placeholder={
                                  colCount === 2
                                    ? ci === 0
                                      ? 'Key / Label'
                                      : 'Value'
                                    : `Row ${ri + 1}, Col ${ci + 1}`
                                }
                                className={`w-full px-2.5 py-1.5 text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                                  colCount === 2 && ci === 0 ? 'font-semibold' : ''
                                }`}
                              />
                            </td>
                          ))}
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() => removeTableRow(ri)}
                              disabled={rows.length <= 1}
                              title="Remove row"
                              className="p-1 text-red-400 hover:text-red-600 disabled:opacity-30 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinnedInput}
                  onChange={(e) => setPinnedInput(e.target.checked)}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Pin this note to the top</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm cursor-pointer"
                >
                  {editingNoteId ? 'Save Changes' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDeleteNote && (
        <ConfirmDialog
          title="Delete Quick Note"
          message={`Delete "${confirmDeleteNote.title}"? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={() => {
            setNotes((prev) => prev.filter((n) => n.id !== confirmDeleteNote.id));
            setConfirmDeleteNote(null);
          }}
          onCancel={() => setConfirmDeleteNote(null)}
        />
      )}
    </div>
  );
}
