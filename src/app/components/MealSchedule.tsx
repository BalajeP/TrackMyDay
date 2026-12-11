import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import { createPortal } from 'react-dom';
import { Check, Pencil, UtensilsCrossed, Plus, X, ChevronDown, ChevronLeft, ChevronRight, List, Trash2, Save, Search, FileText, Download, MoreHorizontal } from 'lucide-react';
import { format, startOfWeek, addDays, addWeeks, subWeeks, isToday } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  UserAvatarProfile,
  sanitizePdfText,
  drawReportHeader,
  drawReportFooters,
} from '../utils/pdfReport';

type Person = 'partner1' | 'partner2' | 'both';
type MealStatus = 'planned' | 'cooked' | 'changed' | 'ate-out';
type MealType = 'morningDrink' | 'breakfast' | 'snacks' | 'lunch' | 'fruit' | 'dinner';

interface MealEntry { planned: string; status: MealStatus; actual?: string; }
interface Props { activePerson: Person; partner1Name: string; partner2Name: string; userAvatarProfile?: UserAvatarProfile; accessToken: string | null; onUnsavedChanges?: (hasChanges: boolean, save: () => void) => void; }

const MEAL_COLUMNS: { key: MealType; label: string; color: string }[] = [
  { key: 'morningDrink', label: 'Morning Drink', color: 'sky' },
  { key: 'breakfast',    label: 'Breakfast',     color: 'amber' },
  { key: 'snacks',       label: 'Snacks',        color: 'lime' },
  { key: 'lunch',        label: 'Lunch',         color: 'orange' },
  { key: 'fruit',        label: 'Fruit',         color: 'pink' },
  { key: 'dinner',       label: 'Dinner',        color: 'violet' },
];

const COL_STYLES: Record<string, { header: string; badge: string }> = {
  sky:    { header: 'bg-sky-50 text-sky-800 border-sky-200',         badge: 'bg-sky-100 text-sky-700 border-sky-300' },
  amber:  { header: 'bg-amber-50 text-amber-800 border-amber-200',   badge: 'bg-amber-100 text-amber-700 border-amber-300' },
  lime:   { header: 'bg-lime-50 text-lime-800 border-lime-200',      badge: 'bg-lime-100 text-lime-700 border-lime-300' },
  orange: { header: 'bg-orange-50 text-orange-800 border-orange-200',badge: 'bg-orange-100 text-orange-700 border-orange-300' },
  pink:   { header: 'bg-pink-50 text-pink-800 border-pink-200',      badge: 'bg-pink-100 text-pink-700 border-pink-300' },
  violet: { header: 'bg-violet-50 text-violet-800 border-violet-200',badge: 'bg-violet-100 text-violet-700 border-violet-300' },
};

type OptionsByMeal = Record<MealType, string[]>;
type WeekPlan = Record<string, Record<MealType, MealEntry>>;

const emptyEntry = (): MealEntry => ({ planned: '', status: 'planned' });
const emptyDay = (): Record<MealType, MealEntry> => ({
  morningDrink: emptyEntry(), breakfast: emptyEntry(), snacks: emptyEntry(),
  lunch: emptyEntry(), fruit: emptyEntry(), dinner: emptyEntry(),
});

// Computes fixed position for a portal panel anchored relative to a trigger element, auto-flipping if needed
function usePortalPosition(
  btnRef: React.RefObject<HTMLButtonElement | null>,
  panelRef: React.RefObject<HTMLDivElement | null>,
  open: boolean
) {
  const [pos, setPos] = useState({ top: 0, left: 0, maxListHeight: 192 });

  const compute = useCallback(() => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const panelW = 220;
    const padding = 12;

    const measuredH = panelRef.current?.offsetHeight || 0;
    const panelH = measuredH > 0 ? measuredH : 280;

    const flipRight = r.left + panelW > window.innerWidth - padding;
    const left = flipRight ? Math.max(padding, r.right - panelW) : Math.max(padding, r.left);

    const spaceBelow = window.innerHeight - r.bottom - padding;
    const spaceAbove = r.top - padding;

    let top = 0;
    let availableSpace = spaceBelow;

    if (spaceBelow < panelH && spaceAbove > spaceBelow) {
      availableSpace = spaceAbove;
      const targetH = Math.min(panelH, spaceAbove);
      top = Math.max(padding, r.top - targetH - 6);
    } else {
      availableSpace = spaceBelow;
      top = r.bottom + 6;
    }

    const maxListHeight = Math.max(80, Math.min(220, availableSpace - 110));

    setPos({ top, left, maxListHeight });
  }, [btnRef, panelRef]);

  useEffect(() => {
    if (open) {
      compute();
      const raf = requestAnimationFrame(compute);
      return () => cancelAnimationFrame(raf);
    }
  }, [open, compute]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', compute, true);
    window.addEventListener('resize', compute);
    return () => {
      window.removeEventListener('scroll', compute, true);
      window.removeEventListener('resize', compute);
    };
  }, [open, compute]);

  return pos;
}

// ── Column header list manager (portal) ──────────────────────────────────────
function ColumnListManager({ label, color, options, onAdd, onDelete }: {
  label: string; color: string; options: string[];
  onAdd: (v: string) => void; onDelete: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = usePortalPosition(btnRef, panelRef, open);
  const styles = COL_STYLES[color];

  useEffect(() => {
    if (!open) {
      setInput('');
      setSearchQuery('');
      return;
    }
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleAdd = () => {
    const t = input.trim();
    if (t && !options.includes(t)) { onAdd(t); setInput(''); }
  };

  const filteredOptions = options.filter((opt) =>
    opt.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <>
      <button
        ref={btnRef}
        onClick={() => setOpen((o) => !o)}
        title={`Manage ${label} list`}
        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium border transition-colors mt-1.5 ${styles.badge} hover:opacity-80`}
      >
        <List className="w-3 h-3 flex-shrink-0" />
        <span>Manage list</span>
        {options.length > 0 && (
          <span className="ml-0.5 bg-white/70 px-1 rounded-full">{options.length}</span>
        )}
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: 220, zIndex: 9999 }}
          className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className={`px-3 py-2 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between ${styles.header}`}>
            <p className="text-xs font-semibold">{label} options</p>
            <button onClick={() => setOpen(false)} className="p-0.5 hover:opacity-60 rounded">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Search bar */}
          <div className="p-2 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search options…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-7 pr-6 py-1 text-xs border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Add input */}
          <div className="p-2 border-b border-gray-100 dark:border-gray-700 flex gap-1.5 bg-white dark:bg-gray-800">
            <input
              type="text"
              placeholder="Add option…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <button
              onClick={handleAdd}
              disabled={!input.trim()}
              className="flex-shrink-0 px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* List */}
          <div style={{ maxHeight: pos.maxListHeight }} className="overflow-y-auto bg-white dark:bg-gray-800">
            {filteredOptions.length === 0 && (
              <p className="px-3 py-4 text-xs text-gray-400 dark:text-gray-500 italic text-center">
                {options.length === 0 ? 'No items yet' : 'No matching items'}
              </p>
            )}
            {filteredOptions.map((opt) => (
              <div key={opt} className="flex items-center justify-between px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 group">
                <span className="text-xs text-gray-700 dark:text-gray-200 flex-1 min-w-0 truncate" title={opt}>{opt}</span>
                <button
                  onClick={() => onDelete(opt)}
                  className="flex-shrink-0 ml-2 p-1 text-red-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function isSkippedMealValue(val?: string): boolean {
  const normalized = (val || '').trim().toLowerCase();
  return normalized === '##skip##' || normalized === 'skip' || normalized === 'skipped';
}

// ── Cell meal dropdown (portal) ───────────────────────────────────────────────
function MealDropdown({ value, options, placeholder, status, onChange, onAddOption, onDeleteOption }: {
  value: string; options: string[]; placeholder?: string; status?: MealStatus;
  onChange: (v: string) => void; onAddOption: (v: string) => void; onDeleteOption?: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pos = usePortalPosition(btnRef, panelRef, open);

  const isSkipped = isSkippedMealValue(value) && (!status || status === 'planned');

  const buttonToneClass = !value
    ? 'bg-gray-50 dark:bg-gray-900 border-dashed border-gray-300 dark:border-gray-700 text-gray-400 dark:text-gray-500 hover:border-indigo-400'
    : status === 'cooked'
    ? 'bg-green-50/90 dark:bg-green-900/50 border-green-300 dark:border-green-700 text-green-950 dark:text-green-100 font-medium hover:border-green-500'
    : status === 'changed'
    ? 'bg-orange-50/90 dark:bg-orange-900/50 border-orange-300 dark:border-orange-700 text-orange-950 dark:text-orange-100 font-medium hover:border-orange-500'
    : status === 'ate-out'
    ? 'bg-red-50/90 dark:bg-red-900/50 border-red-300 dark:border-red-700 text-red-950 dark:text-red-100 font-medium hover:border-red-500'
    : isSkipped
    ? 'bg-yellow-50/90 dark:bg-yellow-900/50 border-yellow-300 dark:border-yellow-700 text-yellow-950 dark:text-yellow-100 font-medium hover:border-yellow-500'
    : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:border-indigo-400';

  useEffect(() => {
    if (!open) {
      setNewItem('');
      setSearchQuery('');
      return;
    }
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleAdd = () => {
    const t = newItem.trim();
    if (t && !options.includes(t)) { onAddOption(t); onChange(t); setNewItem(''); setOpen(false); }
  };

  const filteredOptions = options.filter((opt) =>
    opt.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-1 px-2.5 py-2 text-xs rounded-lg border transition-colors text-left ${buttonToneClass}`}
      >
        <span className="truncate">{value || placeholder || 'Select…'}</span>
        <ChevronDown className={`w-3 h-3 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: 220, zIndex: 9999 }}
          className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden"
        >
          {/* Search bar */}
          <div className="p-2 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search menu items…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                className="w-full pl-7 pr-6 py-1 text-xs border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div style={{ maxHeight: pos.maxListHeight }} className="overflow-y-auto bg-white dark:bg-gray-800">
            {value && !searchQuery && (
              <button
                onClick={() => { onChange(''); setOpen(false); }}
                className="w-full text-left px-3 py-2 text-xs text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 border-b border-gray-100 dark:border-gray-700 flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
            {filteredOptions.length === 0 && (
              <p className="px-3 py-3 text-xs text-gray-400 dark:text-gray-500 italic text-center">
                {options.length === 0 ? 'No items — add below' : 'No matching items'}
              </p>
            )}
            {filteredOptions.map((opt) => (
              <div
                key={opt}
                className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors group ${
                  opt === value
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                    : 'text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-gray-700 hover:text-indigo-700 dark:hover:text-indigo-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => { onChange(opt); setOpen(false); }}
                  className="flex-1 text-left truncate pr-2 py-0.5"
                >
                  {opt}
                </button>
                {onDeleteOption && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOption(opt);
                    }}
                    className="flex-shrink-0 p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                    title={`Delete ${opt}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 dark:border-gray-700 p-2 flex gap-1.5 bg-gray-50 dark:bg-gray-900/60">
            <input
              type="text"
              placeholder="Add new item…"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
            />
            <button
              onClick={handleAdd}
              disabled={!newItem.trim()}
              className="flex-shrink-0 px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Meal cell ─────────────────────────────────────────────────────────────────
function getMealCellSurfaceClass(entry: MealEntry): string {
  if (!entry.planned) return '';
  if (entry.status === 'cooked') {
    return 'bg-green-100/80 dark:bg-green-950/60';
  }
  if (entry.status === 'changed') {
    return 'bg-orange-100/80 dark:bg-orange-950/60';
  }
  if (entry.status === 'ate-out') {
    return 'bg-red-100/80 dark:bg-red-950/60';
  }
  if (isSkippedMealValue(entry.planned)) {
    return 'bg-yellow-100/85 dark:bg-yellow-950/55';
  }
  return '';
}

function getMealPdfPreviewCellClass(entry: MealEntry): string {
  if (!entry.planned) return '';
  if (entry.status === 'cooked') return 'bg-green-100/85 text-green-950';
  if (entry.status === 'changed') return 'bg-orange-100/85 text-orange-950';
  if (entry.status === 'ate-out') return 'bg-red-100/85 text-red-950';
  if (isSkippedMealValue(entry.planned)) return 'bg-yellow-100/90 text-yellow-950';
  return '';
}

function getMealPdfCellColors(
  entry: MealEntry
): { fillColor: [number, number, number]; textColor: [number, number, number] } | null {
  if (!entry.planned) return null;
  if (entry.status === 'cooked') {
    return { fillColor: [220, 252, 231], textColor: [20, 83, 45] };
  }
  if (entry.status === 'changed') {
    return { fillColor: [255, 237, 213], textColor: [124, 45, 18] };
  }
  if (entry.status === 'ate-out') {
    return { fillColor: [254, 226, 226], textColor: [127, 29, 29] };
  }
  if (isSkippedMealValue(entry.planned)) {
    return { fillColor: [254, 249, 195], textColor: [113, 63, 18] };
  }
  return null;
}

function MealCell({ entry, options, onAddOption, onDeleteOption, onChange }: {
  entry: MealEntry; options: string[];
  onAddOption: (v: string) => void; onDeleteOption: (v: string) => void; onChange: (e: MealEntry) => void;
}) {
  const [touchMenuOpen, setTouchMenuOpen] = useState(false);
  const cellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!touchMenuOpen) return;
    const closeOnOutside = (e: Event) => {
      if (cellRef.current && !cellRef.current.contains(e.target as Node)) {
        setTouchMenuOpen(false);
      }
    };
    document.addEventListener('touchstart', closeOnOutside);
    document.addEventListener('mousedown', closeOnOutside);
    return () => {
      document.removeEventListener('touchstart', closeOnOutside);
      document.removeEventListener('mousedown', closeOnOutside);
    };
  }, [touchMenuOpen]);

  const setStatus = (s: MealStatus) => {
    onChange({ ...entry, status: s === entry.status ? 'planned' : s, actual: s === 'changed' ? entry.actual : undefined });
    setTouchMenuOpen(false);
  };

  return (
    <div
      ref={cellRef}
      className="flex flex-col gap-1.5 p-2 min-w-[148px]"
    >
      <div className="flex items-center gap-1.5">
        <div className="flex-1 min-w-0">
          <MealDropdown
            value={entry.planned} options={options} placeholder="— none —" status={entry.status}
            onChange={(v) => onChange({ ...entry, planned: v, status: 'planned', actual: undefined })}
            onAddOption={onAddOption}
            onDeleteOption={onDeleteOption}
          />
        </div>
        {entry.planned && (
          <button
            type="button"
            onClick={() => setTouchMenuOpen((v) => !v)}
            aria-label="Choose meal status"
            aria-expanded={touchMenuOpen}
            title="Tap to set Cooked / Changed / Ate Out"
            className={`sm:hidden w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              entry.status === 'cooked'
                ? 'bg-green-500 text-white border-green-600'
                : entry.status === 'changed'
                ? 'bg-orange-500 text-white border-orange-600'
                : entry.status === 'ate-out'
                ? 'bg-red-500 text-white border-red-600'
                : 'bg-white/90 dark:bg-gray-800 text-gray-500 dark:text-gray-300 border-gray-300 dark:border-gray-700'
            }`}
          >
            {entry.status === 'cooked' ? (
              <Check className="w-3.5 h-3.5" />
            ) : entry.status === 'changed' ? (
              <Pencil className="w-3.5 h-3.5" />
            ) : entry.status === 'ate-out' ? (
              <UtensilsCrossed className="w-3.5 h-3.5" />
            ) : (
              <MoreHorizontal className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {entry.planned && (
        <>
          <div
            className={`flex items-center gap-1 transition-all duration-150 ${
              touchMenuOpen
                ? 'opacity-100 max-h-10 mt-0.5 pointer-events-auto'
                : 'opacity-0 max-h-0 overflow-hidden pointer-events-none sm:group-hover/meal:opacity-100 sm:group-hover/meal:max-h-10 sm:group-hover/meal:mt-0.5 sm:group-hover/meal:pointer-events-auto sm:group-focus-within/meal:opacity-100 sm:group-focus-within/meal:max-h-10 sm:group-focus-within/meal:mt-0.5 sm:group-focus-within/meal:pointer-events-auto'
            }`}
          >
            <button title="Cooked as planned" onClick={() => setStatus('cooked')}
              className={`flex-1 flex items-center justify-center py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                entry.status === 'cooked' ? 'bg-green-500 text-white shadow-2xs' : 'bg-white/90 dark:bg-gray-800 text-gray-500 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-green-100 hover:text-green-700 dark:hover:bg-green-900/60 dark:hover:text-green-300'
              }`}>
              <Check className="w-3.5 h-3.5" />
            </button>
            <button title="Had something different" onClick={() => setStatus('changed')}
              className={`flex-1 flex items-center justify-center py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                entry.status === 'changed' ? 'bg-orange-500 text-white shadow-2xs' : 'bg-white/90 dark:bg-gray-800 text-gray-500 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-orange-100 hover:text-orange-700 dark:hover:bg-orange-900/60 dark:hover:text-orange-300'
              }`}>
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button title="Ate out / ordered" onClick={() => setStatus('ate-out')}
              className={`flex-1 flex items-center justify-center py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                entry.status === 'ate-out' ? 'bg-red-500 text-white shadow-2xs' : 'bg-white/90 dark:bg-gray-800 text-gray-500 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/60 dark:hover:text-red-300'
              }`}>
              <UtensilsCrossed className="w-3.5 h-3.5" />
            </button>
          </div>

          {entry.status === 'changed' && (
            <MealDropdown
              value={entry.actual || ''} options={options} placeholder="What did you have?" status="changed"
              onChange={(v) => onChange({ ...entry, actual: v })}
              onAddOption={onAddOption}
              onDeleteOption={onDeleteOption}
            />
          )}
        </>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
const EMPTY_OPTIONS: OptionsByMeal = { morningDrink: [], breakfast: [], snacks: [], lunch: [], fruit: [], dinner: [] };

export default function MealSchedule({ activePerson, partner1Name, partner2Name, userAvatarProfile, accessToken, onUnsavedChanges }: Props) {
  const [weekStart, setWeekStart] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [plan, setPlan, savePlan, hasUnsavedPlan] = useSupabasePersistedState<WeekPlan>('meals_plan', {}, {}, accessToken);
  const [optionsByMeal, setOptionsByMeal, saveOptions, hasUnsavedOptions] = useSupabasePersistedState<OptionsByMeal>('meals_options', EMPTY_OPTIONS, EMPTY_OPTIONS, accessToken);
  const [showSaved, setShowSaved] = useState(false);
  const [showPdfPreviewModal, setShowPdfPreviewModal] = useState<boolean>(false);

  const hasUnsavedChanges = hasUnsavedPlan || hasUnsavedOptions;

  useEffect(() => {
    onUnsavedChanges?.(hasUnsavedChanges, () => { savePlan(); saveOptions(); });
  }, [hasUnsavedChanges]);

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekLabel = `${format(weekStart, 'MMM d')} – ${format(addDays(weekStart, 6), 'MMM d, yyyy')}`;

  const getEntry = useCallback(
    (dateStr: string, meal: MealType) => plan[dateStr]?.[meal] ?? emptyEntry(),
    [plan]
  );

  // Compute Weekly Meal Stats for Report
  const weekStats = useMemo(() => {
    let totalPlanned = 0;
    let totalCooked = 0;
    let totalChanged = 0;
    let totalAteOut = 0;

    weekDays.forEach((day) => {
      const dateStr = format(day, 'yyyy-MM-dd');
      MEAL_COLUMNS.forEach((col) => {
        const entry = getEntry(dateStr, col.key);
        if (entry.planned || entry.actual) {
          totalPlanned++;
          if (entry.status === 'cooked') totalCooked++;
          else if (entry.status === 'changed') totalChanged++;
          else if (entry.status === 'ate-out') totalAteOut++;
        }
      });
    });

    return { totalPlanned, totalCooked, totalChanged, totalAteOut };
  }, [weekDays, getEntry]);

  const displayUserName = userAvatarProfile?.name || partner1Name || activePerson || 'User';

  const formatMealText = (val?: string): string => {
    if (!val) return '';
    return val === '##SKIP##' ? 'Skipped' : val;
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const exportNow = new Date();
    const exportDateLabel = format(exportNow, 'dd MMM yyyy, h:mm a');

    const accentRgb: [number, number, number] = [79, 70, 229];
    const accentBorderRgb: [number, number, number] = [199, 210, 254];
    const darkTextRgb: [number, number, number] = [30, 41, 59];
    const mutedTextRgb: [number, number, number] = [100, 116, 139];

    const startY = drawReportHeader(doc, {
      title: 'Track My Day : Meal Tracker',
      subtitle: 'Weekly Meal Schedule & Nutrition Report',
      periodLabel: `Week of ${weekLabel}`,
      exportDateLabel,
      userName: displayUserName,
      userAvatarProfile,
      accentRgb,
      accentBorderRgb,
      margin,
    });

    // Weekly Summary KPI Strip
    const kpiGap = 4;
    const kpiW = (contentWidth - kpiGap * 3) / 4;
    const kpiH = 15;
    const kpis = [
      {
        label: 'TOTAL ITEMS',
        value: String(weekStats.totalPlanned),
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: darkTextRgb,
      },
      {
        label: 'HOME COOKED',
        value: String(weekStats.totalCooked),
        fill: [240, 253, 244] as [number, number, number],
        border: [187, 247, 208] as [number, number, number],
        valColor: [21, 128, 61] as [number, number, number],
      },
      {
        label: 'CHANGED MEALS',
        value: String(weekStats.totalChanged),
        fill: [255, 247, 237] as [number, number, number],
        border: [254, 215, 170] as [number, number, number],
        valColor: [194, 65, 12] as [number, number, number],
      },
      {
        label: 'ATE OUT',
        value: String(weekStats.totalAteOut),
        fill: [254, 242, 242] as [number, number, number],
        border: [254, 202, 202] as [number, number, number],
        valColor: [185, 28, 28] as [number, number, number],
      },
    ];

    kpis.forEach((kpi, idx) => {
      const x = margin + idx * (kpiW + kpiGap);
      doc.setFillColor(...kpi.fill);
      doc.setDrawColor(...kpi.border);
      doc.setLineWidth(0.35);
      doc.roundedRect(x, startY, kpiW, kpiH, 2.2, 2.2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...mutedTextRgb);
      doc.text(kpi.label, x + kpiW / 2, startY + 5.2, { align: 'center' });
      doc.setFontSize(12);
      doc.setTextColor(...kpi.valColor);
      doc.text(kpi.value, x + kpiW / 2, startY + 11.5, { align: 'center' });
    });

    // Color legend strip inside exported PDF
    const legendY = startY + kpiH + 4.5;
    const pdfLegendItems: { label: string; fill: [number, number, number]; border: [number, number, number]; text: [number, number, number] }[] = [
      { label: 'Cooked', fill: [220, 252, 231], border: [134, 239, 172], text: [20, 83, 45] },
      { label: 'Changed', fill: [255, 237, 213], border: [253, 186, 116], text: [124, 45, 18] },
      { label: 'Ate Out', fill: [254, 226, 226], border: [252, 165, 165], text: [127, 29, 29] },
      { label: 'Skip', fill: [254, 249, 195], border: [253, 224, 71], text: [113, 63, 18] },
    ];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedTextRgb);
    doc.text('Box Color:', margin, legendY + 3.2);
    let legendX = margin + 18;
    pdfLegendItems.forEach((item) => {
      doc.setFillColor(...item.fill);
      doc.setDrawColor(...item.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(legendX, legendY, 3.6, 3.6, 0.8, 0.8, 'FD');
      doc.setTextColor(...item.text);
      doc.text(item.label, legendX + 5, legendY + 3.1);
      legendX += 24;
    });

    const tableHead = [['Day', ...MEAL_COLUMNS.map((c) => c.label)]];
    const tableBody = weekDays.map((day) => {
      const dateStr = format(day, 'yyyy-MM-dd');
      const dayCell = `${format(day, 'EEEE')}\n${format(day, 'MMM d')}`;
      const mealCells = MEAL_COLUMNS.map((col) => {
        const entry = getEntry(dateStr, col.key);
        const plannedText = sanitizePdfText(formatMealText(entry.planned));
        const actualText = sanitizePdfText(formatMealText(entry.actual));
        if (!plannedText && !actualText) return '-';

        const lines: string[] = [];
        if (plannedText) lines.push(plannedText);
        if (entry.status === 'cooked') lines.push('[Cooked]');
        else if (entry.status === 'changed') lines.push(`Actual: ${actualText || 'Changed'}`);
        else if (entry.status === 'ate-out') lines.push(`Ate Out: ${actualText || 'Restaurant'}`);
        return lines.join('\n');
      });
      return [dayCell, ...mealCells];
    });

    autoTable(doc, {
      startY: legendY + 7,
      margin: { left: margin, right: margin },
      head: tableHead,
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: accentRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 3,
        valign: 'top',
        textColor: darkTextRgb,
        lineColor: [226, 232, 240],
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: 32, fontStyle: 'bold', fillColor: [248, 250, 252] },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index > 0) {
          const day = weekDays[data.row.index];
          const col = MEAL_COLUMNS[data.column.index - 1];
          if (!day || !col) return;
          const entry = getEntry(format(day, 'yyyy-MM-dd'), col.key);
          const colors = getMealPdfCellColors(entry);
          if (colors) {
            data.cell.styles.fillColor = colors.fillColor;
            data.cell.styles.textColor = colors.textColor;
          }
        }
      },
    });

    drawReportFooters(doc, `Track My Day : Meal Tracker • Exported ${exportDateLabel}`, margin);
    doc.save(`TrackMyDay_Meal_Report_${format(weekStart, 'yyyy-MM-dd')}.pdf`);
  };

  const handleSave = () => {
    savePlan();
    saveOptions();
    setShowSaved(true);
    setTimeout(() => setShowSaved(false), 2000);
  };

  const setEntry = (dateStr: string, meal: MealType, entry: MealEntry) =>
    setPlan((prev) => ({ ...prev, [dateStr]: { ...(prev[dateStr] ?? emptyDay()), [meal]: entry } }));

  const addOption = (meal: MealType, v: string) =>
    setOptionsByMeal((prev) => ({
      ...prev,
      [meal]: prev[meal].includes(v) ? prev[meal] : [...prev[meal], v].sort(),
    }));

  const deleteOption = (meal: MealType, v: string) =>
    setOptionsByMeal((prev) => ({ ...prev, [meal]: prev[meal].filter((o) => o !== v) }));

  return (
    <div className="space-y-4">
      {/* Header with Export pdf on right corner */}
      <div className="flex items-center justify-end">
        <button
          onClick={() => setShowPdfPreviewModal(true)}
          className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 shadow-sm transition-all cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 dark:text-indigo-400" />
          <span>Export pdf</span>
        </button>
      </div>

      {/* Week nav */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        <button onClick={() => setWeekStart(subWeeks(weekStart, 1))}
          className="p-1.5 sm:p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-700 transition-colors cursor-pointer">
          <ChevronLeft className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        </button>
        <span className="text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-200 min-w-[140px] sm:min-w-[180px] text-center">{weekLabel}</span>
        <button onClick={() => setWeekStart(addWeeks(weekStart, 1))}
          className="p-1.5 sm:p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-700 transition-colors cursor-pointer">
          <ChevronRight className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        </button>
        <button onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
          className="px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer">
          This week
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-gray-600 dark:text-gray-300 mr-1">Box Color:</span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-5 bg-green-500 rounded-md flex items-center justify-center shadow-2xs">
              <Check className="w-3 h-3 text-white" />
            </span>
            <span className="text-green-700 dark:text-green-400 font-medium">Cooked</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-5 bg-orange-500 rounded-md flex items-center justify-center shadow-2xs">
              <Pencil className="w-3 h-3 text-white" />
            </span>
            <span className="text-orange-700 dark:text-orange-400 font-medium">Changed</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-5 bg-red-500 rounded-md flex items-center justify-center shadow-2xs">
              <UtensilsCrossed className="w-3 h-3 text-white" />
            </span>
            <span className="text-red-700 dark:text-red-400 font-medium">Ate Out</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-5 bg-yellow-400 rounded-md flex items-center justify-center shadow-2xs text-[10px] font-bold text-yellow-950">
              –
            </span>
            <span className="text-yellow-700 dark:text-yellow-400 font-medium">Skip</span>
          </span>
        </div>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">
          Hover meal (desktop) or tap status button (mobile)
        </span>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto touch-scroll">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 z-20 bg-gray-50 dark:bg-gray-900 border-r border-b border-gray-200 dark:border-gray-700 px-2.5 sm:px-4 py-2.5 sm:py-3 text-left text-[11px] sm:text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide min-w-[82px] sm:min-w-[100px] align-top">
                  Day
                </th>
                {MEAL_COLUMNS.map((col) => {
                  const styles = COL_STYLES[col.color];
                  return (
                    <th key={col.key}
                      className={`border-b border-r border-gray-200 dark:border-gray-700 px-2.5 sm:px-3 py-2 text-left text-[11px] sm:text-xs font-semibold uppercase tracking-wide min-w-[138px] sm:min-w-[160px] align-top ${styles.header}`}>
                      <span>{col.label}</span>
                      <ColumnListManager
                        label={col.label} color={col.color}
                        options={optionsByMeal[col.key]}
                        onAdd={(v) => addOption(col.key, v)}
                        onDelete={(v) => deleteOption(col.key, v)}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {weekDays.map((day, i) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const todayRow = isToday(day);
                const rowBg = todayRow ? 'bg-indigo-50/50 dark:bg-indigo-950/40' : i % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50/40 dark:bg-gray-800/60';
                const stickyBg = todayRow ? 'bg-indigo-50 dark:bg-indigo-950/80' : i % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-900';
                return (
                  <tr key={dateStr} className={`${rowBg} hover:bg-indigo-50/30 dark:hover:bg-gray-700/50 transition-colors`}>
                    <td className={`sticky left-0 z-10 border-r border-b border-gray-100 dark:border-gray-700 px-2.5 sm:px-4 py-2.5 sm:py-3 align-top ${stickyBg}`}>
                      <div className={`font-semibold text-xs sm:text-sm ${todayRow ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-800 dark:text-gray-200'}`}>
                        {format(day, 'EEEE')}
                      </div>
                      <div className={`text-xs mt-0.5 ${todayRow ? 'text-indigo-500 dark:text-indigo-400' : 'text-gray-400 dark:text-gray-500'}`}>
                        {format(day, 'MMM d')}
                      </div>
                      {todayRow && (
                        <span className="mt-1 inline-block text-[10px] bg-indigo-600 text-white px-1.5 py-0.5 rounded-full font-medium">
                          Today
                        </span>
                      )}
                    </td>
                    {MEAL_COLUMNS.map((col) => {
                      const cellEntry = getEntry(dateStr, col.key);
                      const cellBgClass = getMealCellSurfaceClass(cellEntry);
                      return (
                        <td
                          key={col.key}
                          className={`group/meal border-r border-b border-gray-100 dark:border-gray-700 align-top transition-colors ${cellBgClass}`}
                        >
                          <MealCell
                            entry={cellEntry}
                            options={optionsByMeal[col.key]}
                            onAddOption={(v) => addOption(col.key, v)}
                            onDeleteOption={(v) => deleteOption(col.key, v)}
                            onChange={(e) => setEntry(dateStr, col.key, e)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* PDF Report Export Modal */}
      {showPdfPreviewModal && (
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-md flex flex-col items-center justify-start p-2.5 sm:p-4 overflow-y-auto">
          {/* Action Control Bar */}
          <div className="w-full max-w-5xl bg-gray-900 text-white rounded-2xl p-3 sm:p-4 mb-4 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl sticky top-2 z-50">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <FileText className="w-5 h-5 text-indigo-400 shrink-0" />
              <div>
                <h3 className="font-semibold text-xs sm:text-sm text-white">Meal Schedule Report Preview</h3>
                <p className="text-[11px] sm:text-xs text-gray-400">Week of {weekLabel}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 ml-auto">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-1.5 sm:py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors shadow-lg shadow-indigo-600/30 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPdfPreviewModal(false)}
                className="p-1.5 sm:p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
                title="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Printable Document Body */}
          <div className="w-full max-w-5xl bg-white rounded-2xl border border-gray-200 p-4 sm:p-8 shadow-2xl space-y-5 sm:space-y-6 text-gray-900">
            {/* Report Header: Date of Export (Left) | Track My Day : Meal Tracker (Center) | User Name & Logo (Right) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-4 border-b-2 border-indigo-600 pb-4 sm:pb-5">
              {/* Left: Date of Report Export */}
              <div className="text-left">
                <span className="text-[10px] text-gray-400 block font-bold uppercase tracking-wider">
                  Date of Export
                </span>
                <span className="text-xs sm:text-sm font-bold text-gray-800 block mt-0.5">
                  {format(new Date(), 'dd MMM yyyy, h:mm a')}
                </span>
                <span className="text-[11px] font-semibold text-indigo-600 block mt-0.5">
                  Week of {weekLabel}
                </span>
              </div>

              {/* Center: Track My Day : Meal Tracker */}
              <div className="text-left sm:text-center">
                <h1 className="text-lg sm:text-xl font-black text-indigo-950 tracking-tight">
                  Track My Day : Meal Tracker
                </h1>
                <span className="inline-block text-xs font-bold text-indigo-600 mt-0.5">
                  Weekly Meal Schedule &amp; Nutrition Report
                </span>
              </div>

              {/* Right: User Name & Logo */}
              <div className="flex items-center sm:justify-end gap-2.5">
                <div className="text-left sm:text-right order-2 sm:order-1">
                  <span className="text-[10px] text-gray-400 block font-bold uppercase tracking-wider">
                    User
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-gray-800 block">
                    {displayUserName}
                  </span>
                </div>
                <div
                  className="order-1 sm:order-2 w-10 h-10 rounded-full flex items-center justify-center overflow-hidden shadow-sm ring-2 ring-white border border-gray-200 flex-shrink-0 text-white font-bold text-sm"
                  style={{ backgroundColor: userAvatarProfile?.bgColor || '#4F46E5' }}
                >
                  {userAvatarProfile?.avatarType === 'photo' && userAvatarProfile.photo ? (
                    <img
                      src={userAvatarProfile.photo}
                      alt={displayUserName}
                      className="w-full h-full object-cover"
                    />
                  ) : userAvatarProfile?.avatarType === 'emoji' && userAvatarProfile.emoji ? (
                    <span className="text-lg leading-none">{userAvatarProfile.emoji}</span>
                  ) : (
                    <span>{(userAvatarProfile?.letter || displayUserName[0] || 'U').toUpperCase()}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Weekly Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
              <div className="bg-gray-50 p-3 sm:p-4 rounded-xl border border-gray-200 text-center">
                <span className="block text-xl sm:text-2xl font-bold text-gray-800">{weekStats.totalPlanned}</span>
                <span className="text-[10px] sm:text-xs font-medium text-gray-500 uppercase tracking-wider">Total Items</span>
              </div>
              <div className="bg-green-50 p-3 sm:p-4 rounded-xl border border-green-200 text-center">
                <span className="block text-xl sm:text-2xl font-bold text-green-700">{weekStats.totalCooked}</span>
                <span className="text-[10px] sm:text-xs font-medium text-green-600 uppercase tracking-wider">Home Cooked</span>
              </div>
              <div className="bg-orange-50 p-3 sm:p-4 rounded-xl border border-orange-200 text-center">
                <span className="block text-xl sm:text-2xl font-bold text-orange-700">{weekStats.totalChanged}</span>
                <span className="text-[10px] sm:text-xs font-medium text-orange-600 uppercase tracking-wider">Changed Meals</span>
              </div>
              <div className="bg-red-50 p-3 sm:p-4 rounded-xl border border-red-200 text-center">
                <span className="block text-xl sm:text-2xl font-bold text-red-700">{weekStats.totalAteOut}</span>
                <span className="text-[10px] sm:text-xs font-medium text-red-600 uppercase tracking-wider">Ate Out</span>
              </div>
            </div>

            {/* Preview Color Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs bg-gray-50 border border-gray-200 rounded-xl px-4 py-2">
              <span className="font-semibold text-gray-600">Box Color:</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-green-800">
                <span className="w-3.5 h-3.5 rounded bg-green-200 border border-green-400 inline-block" /> Cooked
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-orange-800">
                <span className="w-3.5 h-3.5 rounded bg-orange-200 border border-orange-400 inline-block" /> Changed
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-red-800">
                <span className="w-3.5 h-3.5 rounded bg-red-200 border border-red-400 inline-block" /> Ate Out
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-yellow-800">
                <span className="w-3.5 h-3.5 rounded bg-yellow-200 border border-yellow-400 inline-block" /> Skip
              </span>
            </div>

            {/* Report Table */}
            <div className="border border-gray-200 rounded-xl overflow-x-auto touch-scroll">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 text-gray-700 font-semibold border-b border-gray-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3 border-r border-gray-200 w-28">Day</th>
                    {MEAL_COLUMNS.map((col) => (
                      <th key={col.key} className="p-3 border-r border-gray-200 last:border-r-0">{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 text-gray-800">
                  {weekDays.map((day) => {
                    const dateStr = format(day, 'yyyy-MM-dd');
                    return (
                      <tr key={dateStr} className="hover:bg-gray-50/50">
                        <td className="p-3 font-semibold border-r border-gray-200 bg-gray-50/50">
                          <div>{format(day, 'EEEE')}</div>
                          <div className="text-[11px] text-gray-500 font-normal">{format(day, 'MMM d')}</div>
                        </td>
                        {MEAL_COLUMNS.map((col) => {
                          const entry = getEntry(dateStr, col.key);
                          const hasContent = entry.planned || entry.actual;
                          const previewCellClass = getMealPdfPreviewCellClass(entry);
                          return (
                            <td key={col.key} className={`p-2.5 border-r border-gray-200 last:border-r-0 align-top ${previewCellClass}`}>
                              {hasContent ? (
                                <div className="space-y-1">
                                  <div className="font-medium text-gray-900">{formatMealText(entry.planned) || '—'}</div>
                                  {entry.status === 'cooked' && (
                                    <span className="inline-block px-1.5 py-0.5 text-[10px] bg-green-100 text-green-800 rounded font-semibold border border-green-200">
                                      ✓ Cooked
                                    </span>
                                  )}
                                  {entry.status === 'changed' && (
                                    <div className="text-[10px] bg-orange-50 text-orange-800 p-1 rounded border border-orange-200">
                                      <span className="font-semibold">Actual:</span> {formatMealText(entry.actual) || 'Changed'}
                                    </div>
                                  )}
                                  {entry.status === 'ate-out' && (
                                    <div className="text-[10px] bg-red-50 text-red-800 p-1 rounded border border-red-200">
                                      <span className="font-semibold">Ate Out:</span> {formatMealText(entry.actual) || 'Restaurant'}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-300 font-normal">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="pt-4 border-t border-gray-200 flex items-center justify-between text-xs text-gray-400">
              <p>TrackMyDay Meal Schedule Export</p>
              <p>Page 1 of 1</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
