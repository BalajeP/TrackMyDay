import { useState, useRef, useEffect } from 'react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import { Plus, Trash2, ChevronDown, ChevronRight, Edit2, Check, X, Bell, ChevronLeft, Save, Users, User, GripVertical, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths, isSameDay } from 'date-fns';
import type { TrackingReminder } from '../App';
import ConfirmDialog from './ConfirmDialog';

type Person = 'partner1' | 'partner2' | 'both';

interface TrackingColumn {
  id: string;
  name: string;
  type: 'date' | 'text' | 'number';
}

interface TrackingEntry {
  id: string;
  data: Record<string, string>;
  person: Person;
}

interface TrackingCategory {
  id: string;
  name: string;
  columns: TrackingColumn[];
  entries: TrackingEntry[];
  expanded: boolean;
  person: Person;
  status?: 'progress' | 'completed';
}

interface Props {
  activePerson: Person;
  partner1Name: string;
  partner2Name: string;
  reminders: TrackingReminder[];
  onAddReminder: (reminder: Omit<TrackingReminder, 'id' | 'completed'>) => void;
  onUpdateReminders: (reminders: TrackingReminder[]) => void;
  accessToken: string | null;
  onUnsavedChanges?: (hasChanges: boolean, save: () => void) => void;
}

// ── Reminder modal ────────────────────────────────────────────────────────────
function ReminderModal({
  categoryName,
  onSave,
  onClose,
  activePerson,
  partner1Name,
  partner2Name,
}: {
  categoryName: string;
  onSave: (reminder: Omit<TrackingReminder, 'id' | 'completed'>) => void;
  onClose: () => void;
  activePerson: Person;
  partner1Name: string;
  partner2Name: string;
}) {
  const [title, setTitle] = useState('');
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [time, setTime] = useState('12:00');
  const [person, setPerson] = useState<Person>(activePerson);
  const [viewMonth, setViewMonth] = useState(new Date());

  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(viewMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPadding = getDay(monthStart);

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({ categoryName, title, date: selectedDate, time, person });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100 dark:border-gray-700">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">Set Reminder</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">for {categoryName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
            <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Reminder Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g., Next ${categoryName} due...`}
              className="w-full px-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-sm"
              autoFocus
            />
          </div>

          {/* Calendar */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Select Date</label>
            <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 bg-white dark:bg-gray-900">
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => setViewMonth(subMonths(viewMonth, 1))}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
                >
                  <ChevronLeft className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                </button>
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {format(viewMonth, 'MMMM yyyy')}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
                >
                  <ChevronRight className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                  <div key={d} className="text-center text-xs font-medium text-gray-500 dark:text-gray-400 py-1">
                    {d}
                  </div>
                ))}
                {Array.from({ length: startPadding }).map((_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {days.map((day) => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const isSelected = dateStr === selectedDate;
                  const isToday = isSameDay(day, new Date());

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      className={`
                        aspect-square rounded-lg text-sm font-medium transition-colors
                        ${isSelected ? 'bg-indigo-600 text-white' : ''}
                        ${!isSelected && isToday ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400' : ''}
                        ${!isSelected && !isToday ? 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200' : ''}
                      `}
                    >
                      {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Time */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Select Time</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-sm"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-medium rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!title.trim()}
            className="flex-1 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save Reminder
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Visibility popover ────────────────────────────────────────────────────────
function VisibilityPopover({
  categoryId,
  currentPerson,
  partner1Name,
  partner2Name,
  onChange,
}: {
  categoryId: string;
  currentPerson: Person;
  partner1Name: string;
  partner2Name: string;
  onChange: (categoryId: string, person: Person) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const isBoth = currentPerson === 'both';

  const options: { value: Person; label: string }[] = [
    { value: 'partner1', label: partner1Name },
    { value: 'partner2', label: partner2Name },
    { value: 'both', label: `Both (${partner1Name} & ${partner2Name})` },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title={isBoth ? `Shared with both users` : `Visible to ${currentPerson === 'partner1' ? partner1Name : partner2Name} only`}
        className={`p-1.5 rounded-lg transition-colors ${
          isBoth
            ? 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'
            : 'text-gray-500 hover:bg-gray-100'
        }`}
      >
        {isBoth ? <Users className="w-4 h-4" /> : <User className="w-4 h-4" />}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 py-1 min-w-[210px] max-w-[calc(100vw-2.5rem)]">
          <p className="px-3 py-1.5 text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide border-b border-gray-100 dark:border-gray-700 mb-1">
            Category visible to
          </p>
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => { onChange(categoryId, opt.value); setOpen(false); }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-xs sm:text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                currentPerson === opt.value ? 'text-indigo-600 dark:text-indigo-400 font-medium' : 'text-gray-700 dark:text-gray-200'
              }`}
            >
              {opt.value === 'both' ? (
                <Users className="w-3.5 h-3.5 flex-shrink-0" />
              ) : (
                <User className="w-3.5 h-3.5 flex-shrink-0" />
              )}
              <span className="truncate">{opt.label}</span>
              {currentPerson === opt.value && <Check className="w-3.5 h-3.5 ml-auto flex-shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const DEFAULT_TRACKING_CATEGORIES: TrackingCategory[] = [
  {
    id: '1',
    name: 'Petrol',
    columns: [
      { id: 'date', name: 'Date', type: 'date' },
      { id: 'reading', name: 'Reading', type: 'number' },
      { id: 'amount', name: 'Amount', type: 'number' },
    ],
    entries: [],
    expanded: false,
    person: 'partner1',
    status: 'progress',
  },
];

export default function Tracking({ activePerson, partner1Name, partner2Name, onAddReminder, accessToken, onUnsavedChanges }: Props) {
  const [categories, setCategories, saveCategories, hasUnsavedChanges] = useSupabasePersistedState<TrackingCategory[]>('tracking_categories', DEFAULT_TRACKING_CATEGORIES, DEFAULT_TRACKING_CATEGORIES, accessToken);
  const [draggedCategoryId, setDraggedCategoryId] = useState<string | null>(null);
  const [canDragId, setCanDragId] = useState<string | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingColumn, setEditingColumn] = useState<{ categoryId: string; columnId: string } | null>(null);
  const [columnEditValue, setColumnEditValue] = useState('');
  const [showReminderModal, setShowReminderModal] = useState<string | null>(null);
  // entry IDs currently in edit mode
  const [editingEntries, setEditingEntries] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'category' | 'entry' | 'column';
    categoryId: string;
    categoryName?: string;
    entryId?: string;
    columnId?: string;
    columnName?: string;
  } | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [titleEditValue, setTitleEditValue] = useState('');

  const startEditingTitle = (categoryId: string, currentTitle: string) => {
    setEditingTitleId(categoryId);
    setTitleEditValue(currentTitle);
  };

  const saveCategoryTitle = (categoryId: string) => {
    if (!titleEditValue.trim()) return;
    setCategories(categories.map((c) => (c.id === categoryId ? { ...c, name: titleEditValue.trim() } : c)));
    setEditingTitleId(null);
    setTitleEditValue('');
  };

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  const toggleExpanded = (categoryId: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  const isCategoryExpanded = (categoryId: string) => {
    return Boolean(expandedCategories[categoryId]);
  };

  useEffect(() => {
    onUnsavedChanges?.(hasUnsavedChanges, () => { saveCategories(); });
  }, [hasUnsavedChanges]);

  const addCategory = () => {
    if (!newCategoryName.trim()) return;
    const newCategory: TrackingCategory = {
      id: Date.now().toString(),
      name: newCategoryName.trim(),
      columns: [
        { id: 'date', name: 'Date', type: 'date' },
        { id: 'amount', name: 'Amount/Reading', type: 'text' },
      ],
      entries: [],
      expanded: false,
      person: activePerson === 'both' ? 'both' : activePerson,
      status: 'progress',
    };
    setCategories([...categories, newCategory]);
    setExpandedCategories((prev) => ({ ...prev, [newCategory.id]: true }));
    setNewCategoryName('');
  };

  const toggleCategoryStatus = (categoryId: string) => {
    setCategories(
      categories.map((c) => {
        if (c.id !== categoryId) return c;
        const nextStatus: 'progress' | 'completed' = c.status === 'completed' ? 'progress' : 'completed';
        if (nextStatus === 'completed') {
          setExpandedCategories((prev) => ({ ...prev, [categoryId]: false }));
        }
        return { ...c, status: nextStatus };
      })
    );
  };

  const setCategoryPerson = (categoryId: string, person: Person) => {
    setCategories(categories.map((c) => c.id === categoryId ? { ...c, person } : c));
  };

  const deleteCategory = (categoryId: string) => {
    if (confirmDelete?.type === 'category' && confirmDelete.categoryId === categoryId) {
      setCategories(categories.filter((c) => c.id !== categoryId));
      setExpandedCategories((prev) => {
        const next = { ...prev };
        delete next[categoryId];
        return next;
      });
      setConfirmDelete(null);
    }
  };

  // New entry inserted at top, immediately in edit mode
  const addEntry = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;
    const newEntry: TrackingEntry = {
      id: Date.now().toString(),
      data: cat.columns.reduce((acc, col) => {
        acc[col.id] = col.type === 'date' ? format(new Date(), 'yyyy-MM-dd') : '';
        return acc;
      }, {} as Record<string, string>),
      person: activePerson,
    };
    setCategories(categories.map((c) => {
      if (c.id !== categoryId) return c;
      return { ...c, entries: [newEntry, ...c.entries] };
    }));
    setEditingEntries((prev) => new Set(prev).add(newEntry.id));
  };

  const saveEntry = (entryId: string) => {
    setEditingEntries((prev) => {
      const next = new Set(prev);
      next.delete(entryId);
      return next;
    });
  };

  const startEditEntry = (entryId: string) => {
    setEditingEntries((prev) => new Set(prev).add(entryId));
  };

  const deleteEntry = (categoryId: string, entryId: string) => {
    if (confirmDelete?.type === 'entry' && confirmDelete.categoryId === categoryId && confirmDelete.entryId === entryId) {
      setCategories(categories.map((c) => {
        if (c.id !== categoryId) return c;
        return { ...c, entries: c.entries.filter((e) => e.id !== entryId) };
      }));
      setEditingEntries((prev) => { const next = new Set(prev); next.delete(entryId); return next; });
      setConfirmDelete(null);
    }
  };

  const updateEntryData = (categoryId: string, entryId: string, columnId: string, value: string) => {
    setCategories(categories.map((c) => {
      if (c.id !== categoryId) return c;
      return {
        ...c,
        entries: c.entries.map((e) => {
          if (e.id !== entryId) return e;
          return { ...e, data: { ...e.data, [columnId]: value } };
        }),
      };
    }));
  };

  const addColumn = (categoryId: string) => {
    setCategories(categories.map((c) => {
      if (c.id !== categoryId) return c;
      const newColumn: TrackingColumn = { id: Date.now().toString(), name: 'New Column', type: 'text' };
      return {
        ...c,
        columns: [...c.columns, newColumn],
        entries: c.entries.map((e) => ({ ...e, data: { ...e.data, [newColumn.id]: '' } })),
      };
    }));
  };

  const deleteColumn = (categoryId: string, columnId: string) => {
    if (confirmDelete?.type === 'column' && confirmDelete.categoryId === categoryId && confirmDelete.columnId === columnId) {
      setCategories(categories.map((c) => {
        if (c.id !== categoryId) return c;
        return {
          ...c,
          columns: c.columns.filter((col) => col.id !== columnId),
          entries: c.entries.map((e) => {
            const newData = { ...e.data };
            delete newData[columnId];
            return { ...e, data: newData };
          }),
        };
      }));
      setConfirmDelete(null);
    }
  };

  const startEditingColumn = (categoryId: string, columnId: string, currentName: string) => {
    setEditingColumn({ categoryId, columnId });
    setColumnEditValue(currentName);
  };

  const saveColumnName = () => {
    if (!editingColumn || !columnEditValue.trim()) return;
    setCategories(categories.map((c) => {
      if (c.id !== editingColumn.categoryId) return c;
      return {
        ...c,
        columns: c.columns.map((col) =>
          col.id !== editingColumn.columnId ? col : { ...col, name: columnEditValue }
        ),
      };
    }));
    setEditingColumn(null);
    setColumnEditValue('');
  };

  const cancelEditingColumn = () => { setEditingColumn(null); setColumnEditValue(''); };

  const getPersonName = (person: Person) =>
    person === 'partner1' ? partner1Name : person === 'partner2' ? partner2Name : 'Both';

  // Entries visible per category: if category is shared, show all entries; otherwise show only owner's
  const filteredCategories = categories
    .filter((cat) => cat.person === activePerson || cat.person === 'both')
    .map((cat) => {
      let entries = cat.person === 'both'
        ? cat.entries  // show all entries from both partners
        : cat.entries.filter((e) => e.person === activePerson);

      const dateCol = cat.columns.find((c) => c.type === 'date');
      if (dateCol) {
        entries = [...entries].sort((a, b) => {
          const valA = a.data[dateCol.id] || '';
          const valB = b.data[dateCol.id] || '';
          return new Date(valB).getTime() - new Date(valA).getTime();
        });
      }

      return {
        ...cat,
        status: cat.status === 'completed' ? 'completed' : ('progress' as const),
        entries,
      };
    });

  const progressCategories = filteredCategories.filter((cat) => cat.status !== 'completed');
  const completedCategories = filteredCategories.filter((cat) => cat.status === 'completed');

  const renderCategoryCard = (category: TrackingCategory) => {
    const isCompleted = category.status === 'completed';
    return (
      <div
        key={category.id}
        draggable={canDragId === category.id}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move';
          setDraggedCategoryId(category.id);
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={() => {
          if (draggedCategoryId && draggedCategoryId !== category.id) {
            const draggedIdx = categories.findIndex((c) => c.id === draggedCategoryId);
            const targetIdx = categories.findIndex((c) => c.id === category.id);
            if (draggedIdx !== -1 && targetIdx !== -1) {
              const newCats = [...categories];
              const [removed] = newCats.splice(draggedIdx, 1);
              newCats.splice(targetIdx, 0, removed);
              setCategories(newCats);
            }
          }
          setDraggedCategoryId(null);
          setCanDragId(null);
        }}
        onDragEnd={() => {
          setDraggedCategoryId(null);
          setCanDragId(null);
        }}
        className={`bg-white dark:bg-gray-800 rounded-xl shadow-sm border overflow-hidden transition-all duration-200 ${
          draggedCategoryId === category.id
            ? 'opacity-40 border-dashed border-indigo-400'
            : isCompleted
            ? 'border-emerald-200/80 dark:border-emerald-800/70'
            : 'border-gray-200 dark:border-gray-700'
        }`}
      >
        {/* Category header */}
        <div
          onClick={() => toggleExpanded(category.id)}
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 sm:px-5 py-3 sm:py-4 border-b gap-2.5 sm:gap-3 group/header cursor-pointer select-none ${
            isCompleted
              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-800/60'
              : 'bg-gray-50 dark:bg-gray-900/80 border-gray-200 dark:border-gray-700'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div
              onMouseDown={(e) => {
                e.stopPropagation();
                setCanDragId(category.id);
              }}
              onMouseUp={(e) => {
                e.stopPropagation();
                setCanDragId(null);
              }}
              onClick={(e) => e.stopPropagation()}
              className="opacity-100 sm:opacity-0 sm:group-hover/header:opacity-100 transition-opacity cursor-grab flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
              title="Drag to reorder"
            >
              <GripVertical className="w-4 h-4" />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpanded(category.id);
              }}
              className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg text-gray-500 dark:text-gray-400 transition-colors flex-shrink-0 cursor-pointer"
            >
              {isCategoryExpanded(category.id) ? (
                <ChevronDown className="w-5 h-5" />
              ) : (
                <ChevronRight className="w-5 h-5" />
              )}
            </button>

            {editingTitleId === category.id ? (
              <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 min-w-0 flex-1">
                <input
                  type="text"
                  value={titleEditValue}
                  onChange={(e) => setTitleEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveCategoryTitle(category.id);
                    if (e.key === 'Escape') setEditingTitleId(null);
                  }}
                  className="px-2.5 py-1 border border-indigo-400 rounded-lg text-xs sm:text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 w-full max-w-[200px]"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => saveCategoryTitle(category.id)}
                  className="p-1 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/40 rounded-lg cursor-pointer"
                  title="Save title"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTitleId(null)}
                  className="p-1 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg cursor-pointer"
                  title="Cancel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0 group/title flex-wrap sm:flex-nowrap">
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditingTitle(category.id, category.name);
                  }}
                  className={`font-semibold text-sm sm:text-base transition-colors cursor-pointer truncate ${
                    isCompleted
                      ? 'text-emerald-900 dark:text-emerald-200 hover:text-emerald-700 dark:hover:text-emerald-300'
                      : 'text-gray-900 dark:text-gray-100 hover:text-indigo-600 dark:hover:text-indigo-400'
                  }`}
                  title="Click to edit title"
                >
                  {category.name}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditingTitle(category.id, category.name);
                  }}
                  className="opacity-100 sm:opacity-0 sm:group-hover/title:opacity-100 p-1 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer flex-shrink-0"
                  title="Edit Category Title"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-normal ml-0.5 sm:ml-1 flex-shrink-0">
                  ({category.entries.length} {category.entries.length === 1 ? 'entry' : 'entries'})
                </span>
              </div>
            )}
          </div>
          <div onClick={(e) => e.stopPropagation()} className="flex items-center flex-wrap gap-1.5 sm:gap-2 self-end sm:self-auto">
            {isCategoryExpanded(category.id) && (
              <>
                <button
                  type="button"
                  onClick={() => addEntry(category.id)}
                  className="px-2.5 sm:px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1 sm:gap-1.5 text-xs font-medium cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Entry
                </button>
                <button
                  type="button"
                  onClick={() => addColumn(category.id)}
                  className="px-2.5 sm:px-3 py-1.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors flex items-center gap-1 sm:gap-1.5 text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Column
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => toggleCategoryStatus(category.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer border ${
                isCompleted
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
              }`}
              title={isCompleted ? 'Move back to Progress' : 'Mark tracking as Completed'}
            >
              {isCompleted ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Progress</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Complete</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete({ type: 'category', categoryId: category.id, categoryName: category.name })}
              className="p-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
              title="Delete category"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expanded content */}
        {isCategoryExpanded(category.id) && (
          <div className="p-3 sm:p-5">
            {category.entries.length === 0 ? (
              <div className="text-center py-8 text-gray-400 dark:text-gray-500">
                <p className="text-sm">No entries yet. Click "Add Entry" to start tracking.</p>
              </div>
            ) : (
              <div className="overflow-x-auto touch-scroll">
                <table className="w-full min-w-[340px]">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700">
                      {category.columns.map((col) => (
                        <th key={col.id} className="px-3 py-2 text-left">
                          {editingColumn?.categoryId === category.id && editingColumn?.columnId === col.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={columnEditValue}
                                onChange={(e) => setColumnEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveColumnName();
                                  if (e.key === 'Escape') cancelEditingColumn();
                                }}
                                className="px-2 py-1 border border-indigo-400 dark:border-indigo-500 rounded text-xs font-medium w-24 bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                autoFocus
                              />
                              <button onClick={saveColumnName} className="p-1 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/40 rounded">
                                <Check className="w-3 h-3" />
                              </button>
                              <button onClick={cancelEditingColumn} className="p-1 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 group">
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-300">{col.name}</span>
                              <button
                                onClick={() => startEditingColumn(category.id, col.id, col.name)}
                                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer"
                                title="Rename column"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              {category.columns.length > 2 && (
                                <button
                                  onClick={() => setConfirmDelete({
                                    type: 'column',
                                    categoryId: category.id,
                                    categoryName: category.name,
                                    columnId: col.id,
                                    columnName: col.name,
                                  })}
                                  className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-red-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                                  title="Delete column"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </th>
                      ))}
                      {/* Actions column header */}
                      <th className="px-3 py-2 w-20 text-xs font-medium text-gray-500 dark:text-gray-400 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {category.entries.map((entry, entryIdx) => {
                      const isEditing = editingEntries.has(entry.id);
                      const isNew = entryIdx === 0 && isEditing;
                      const canEdit = entry.person === activePerson;

                      return (
                        <tr
                          key={entry.id}
                          className={`border-b border-gray-100 dark:border-gray-700/60 last:border-0 transition-colors ${
                            isEditing
                              ? 'bg-indigo-50/60 dark:bg-indigo-950/60'
                              : isNew
                              ? 'bg-indigo-50 dark:bg-indigo-950/40'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                          }`}
                        >
                          {/* Data cells */}
                          {category.columns.map((col) => (
                            <td key={col.id} className="px-3 py-2.5">
                              {isEditing && canEdit ? (
                                <input
                                  type={col.type}
                                  value={entry.data[col.id] || ''}
                                  onChange={(e) => updateEntryData(category.id, entry.id, col.id, e.target.value)}
                                  className="w-full min-w-[100px] px-2 py-1.5 border border-indigo-300 dark:border-indigo-600 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                />
                              ) : (
                                <span className="text-sm text-gray-800 dark:text-gray-200 block px-1 py-1">
                                  {entry.data[col.id]
                                    ? col.type === 'date' && entry.data[col.id]
                                      ? format(new Date(entry.data[col.id]), 'dd MMM yyyy')
                                      : entry.data[col.id]
                                    : <span className="text-gray-300 dark:text-gray-600 italic">—</span>}
                                </span>
                              )}
                            </td>
                          ))}

                          {/* Actions */}
                          <td className="px-3 py-2.5">
                            <div className="flex items-center justify-center gap-1">
                              {isEditing && canEdit ? (
                                <button
                                  onClick={() => saveEntry(entry.id)}
                                  title="Save entry"
                                  className="p-1.5 text-white bg-green-500 dark:bg-green-600 hover:bg-green-600 dark:hover:bg-green-500 rounded-lg transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              ) : canEdit ? (
                                <button
                                  onClick={() => startEditEntry(entry.id)}
                                  title="Edit entry"
                                  className="p-1.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-lg transition-colors"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              ) : null}
                              {canEdit && (
                                <button
                                  onClick={() => setConfirmDelete({
                                    type: 'entry',
                                    categoryId: category.id,
                                    categoryName: category.name,
                                    entryId: entry.id,
                                  })}
                                  title="Delete entry"
                                  className="p-1.5 text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Add new category */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3 sm:mb-4">Add New Tracking Category</h2>
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCategory()}
            placeholder="e.g., Cylinder, Haircut, Car Service..."
            className="flex-1 px-3.5 sm:px-4 py-2 sm:py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-xs sm:text-sm"
          />
          <button
            onClick={addCategory}
            className="px-4 sm:px-5 py-2 sm:py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm font-medium cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Category
          </button>
        </div>
      </div>

      {/* 1. In Progress Tracking Section (Top) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Progress</span>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              {progressCategories.length}
            </span>
          </h3>
        </div>

        <div className="space-y-4">
          {progressCategories.map((category) => renderCategoryCard(category))}

          {progressCategories.length === 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8 text-center">
              <p className="text-sm text-gray-400 dark:text-gray-500">
                No tracking categories in progress. Add one above to get started!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 2. Completed Tracking Section (Bottom) */}
      <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-gray-700/80">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Completed</span>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {completedCategories.length}
            </span>
          </h3>
        </div>

        <div className="space-y-4">
          {completedCategories.map((category) => renderCategoryCard(category))}

          {completedCategories.length === 0 && (
            <div className="bg-white/70 dark:bg-gray-800/60 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 p-6 text-center">
              <p className="text-xs sm:text-sm text-gray-400 dark:text-gray-500">
                No completed tracking categories yet. Tap <strong>Complete</strong> on any card above when finished.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Reminder modal */}
      {showReminderModal && (
        <ReminderModal
          categoryName={showReminderModal}
          onSave={(reminder) => { onAddReminder(reminder); setShowReminderModal(null); }}
          onClose={() => setShowReminderModal(null)}
          activePerson={activePerson}
          partner1Name={partner1Name}
          partner2Name={partner2Name}
        />
      )}

      {/* Confirm delete dialog */}
      {confirmDelete && (
        <ConfirmDialog
          title={
            confirmDelete.type === 'category' ? 'Delete Category'
            : confirmDelete.type === 'entry' ? 'Delete Entry'
            : 'Delete Column'
          }
          message={
            confirmDelete.type === 'category'
              ? `Do you want to delete the "${confirmDelete.categoryName}" category? All entries will be permanently deleted.`
              : confirmDelete.type === 'entry'
              ? `Do you want to delete this entry from "${confirmDelete.categoryName}"?`
              : `Do you want to delete the "${confirmDelete.columnName}" column from "${confirmDelete.categoryName}"?`
          }
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={() => {
            if (confirmDelete.type === 'category') deleteCategory(confirmDelete.categoryId);
            else if (confirmDelete.type === 'entry') deleteEntry(confirmDelete.categoryId, confirmDelete.entryId!);
            else if (confirmDelete.type === 'column') deleteColumn(confirmDelete.categoryId, confirmDelete.columnId!);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
