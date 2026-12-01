import { useState, useMemo, useEffect } from 'react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import { Plus, Trash2, ChevronDown, ChevronRight, Edit2, Check, X, Dumbbell, TrendingUp, Timer, Calendar, Save } from 'lucide-react';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO, isWithinInterval } from 'date-fns';
import ConfirmDialog from './ConfirmDialog';

type Person = 'partner1' | 'partner2' | 'both';
type TimeFrame = 'daily' | 'weekly' | 'monthly';

interface WorkoutColumn {
  id: string;
  name: string;
  type: 'date' | 'text' | 'number';
}

interface WorkoutEntry {
  id: string;
  data: Record<string, string>;
  person: Person;
}

interface WorkoutCategory {
  id: string;
  name: string;
  columns: WorkoutColumn[];
  entries: WorkoutEntry[];
  expanded: boolean;
}

interface WeightEntry {
  id: string;
  date: string;
  weight: string;
  person: Person;
}

interface Props {
  activePerson: Person;
  partner1Name: string;
  partner2Name: string;
  accessToken: string | null;
}

const DEFAULT_WORKOUT_CATEGORIES: WorkoutCategory[] = [
  { id: '1', name: 'Walking', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
  { id: '2', name: 'Upper Body Workout', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
  { id: '3', name: 'Lower Body Workout', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
  { id: '4', name: 'Cardio', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
  { id: '5', name: 'Meditation', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
  { id: '6', name: 'Running', columns: [{ id: 'date', name: 'Date', type: 'date' }, { id: 'min', name: 'Min', type: 'number' }], entries: [], expanded: false },
];

export default function WorkoutSchedule({ activePerson, accessToken, onUnsavedChanges }: Props) {
  const [timeFrame, setTimeFrame] = useState<TimeFrame>('daily');
  const [categories, setCategories, saveCategories, hasUnsavedCategories] = useSupabasePersistedState<WorkoutCategory[]>('workout_categories', DEFAULT_WORKOUT_CATEGORIES, DEFAULT_WORKOUT_CATEGORIES, accessToken);

  // Separate weight tracking
  const [weightEntries, setWeightEntries, saveWeights, hasUnsavedWeights] = useSupabasePersistedState<WeightEntry[]>('workout_weights', [], [], accessToken);
  const [newWeightDate, setNewWeightDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [newWeight, setNewWeight] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingColumn, setEditingColumn] = useState<{ categoryId: string; columnId: string } | null>(null);
  const [columnEditValue, setColumnEditValue] = useState('');
  const [showSaved, setShowSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'category' | 'entry' | 'column' | 'weight';
    categoryId?: string;
    categoryName?: string;
    entryId?: string;
    columnId?: string;
    columnName?: string;
    weightId?: string;
  } | null>(null);

  const hasUnsavedChanges = hasUnsavedCategories || hasUnsavedWeights;

  useEffect(() => {
    onUnsavedChanges?.(hasUnsavedChanges, () => { saveCategories(); saveWeights(); });
  }, [hasUnsavedChanges]);

  const handleSave = () => {
    saveCategories();
    saveWeights();
    setShowSaved(true);
    setTimeout(() => setShowSaved(false), 2000);
  };

  const addCategory = () => {
    if (!newCategoryName.trim()) return;
    const newCategory: WorkoutCategory = {
      id: Date.now().toString(),
      name: newCategoryName,
      columns: [
        { id: 'date', name: 'Date', type: 'date' },
        { id: 'min', name: 'Min', type: 'number' },
      ],
      entries: [],
      expanded: true,
    };
    setCategories([...categories, newCategory]);
    setNewCategoryName('');
  };

  const deleteCategory = (categoryId: string) => {
    if (confirmDelete?.type === 'category' && confirmDelete.categoryId === categoryId) {
      setCategories(categories.filter((c) => c.id !== categoryId));
      setConfirmDelete(null);
    }
  };

  const toggleExpanded = (categoryId: string) => {
    setCategories(
      categories.map((c) => (c.id === categoryId ? { ...c, expanded: !c.expanded } : c))
    );
  };

  const addEntry = (categoryId: string) => {
    setCategories(
      categories.map((c) => {
        if (c.id !== categoryId) return c;
        const newEntry: WorkoutEntry = {
          id: Date.now().toString(),
          data: c.columns.reduce((acc, col) => {
            acc[col.id] = col.type === 'date' ? format(new Date(), 'yyyy-MM-dd') : '';
            return acc;
          }, {} as Record<string, string>),
          person: activePerson,
        };
        return { ...c, entries: [...c.entries, newEntry] };
      })
    );
  };

  const deleteEntry = (categoryId: string, entryId: string) => {
    if (confirmDelete?.type === 'entry' && confirmDelete.categoryId === categoryId && confirmDelete.entryId === entryId) {
      setCategories(
        categories.map((c) => {
          if (c.id !== categoryId) return c;
          return { ...c, entries: c.entries.filter((e) => e.id !== entryId) };
        })
      );
      setConfirmDelete(null);
    }
  };

  const updateEntryData = (categoryId: string, entryId: string, columnId: string, value: string) => {
    setCategories(
      categories.map((c) => {
        if (c.id !== categoryId) return c;
        return {
          ...c,
          entries: c.entries.map((e) => {
            if (e.id !== entryId) return e;
            return { ...e, data: { ...e.data, [columnId]: value } };
          }),
        };
      })
    );
  };

  const addColumn = (categoryId: string) => {
    setCategories(
      categories.map((c) => {
        if (c.id !== categoryId) return c;
        const newColumn: WorkoutColumn = {
          id: Date.now().toString(),
          name: 'New Column',
          type: 'text',
        };
        return {
          ...c,
          columns: [...c.columns, newColumn],
          entries: c.entries.map((e) => ({
            ...e,
            data: { ...e.data, [newColumn.id]: '' },
          })),
        };
      })
    );
  };

  const deleteColumn = (categoryId: string, columnId: string) => {
    if (confirmDelete?.type === 'column' && confirmDelete.categoryId === categoryId && confirmDelete.columnId === columnId) {
      setCategories(
        categories.map((c) => {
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
        })
      );
      setConfirmDelete(null);
    }
  };

  const startEditingColumn = (categoryId: string, columnId: string, currentName: string) => {
    setEditingColumn({ categoryId, columnId });
    setColumnEditValue(currentName);
  };

  const saveColumnName = () => {
    if (!editingColumn || !columnEditValue.trim()) return;
    setCategories(
      categories.map((c) => {
        if (c.id !== editingColumn.categoryId) return c;
        return {
          ...c,
          columns: c.columns.map((col) => {
            if (col.id !== editingColumn.columnId) return col;
            return { ...col, name: columnEditValue };
          }),
        };
      })
    );
    setEditingColumn(null);
    setColumnEditValue('');
  };

  const cancelEditingColumn = () => {
    setEditingColumn(null);
    setColumnEditValue('');
  };

  // Weight entry functions
  const addWeightEntry = () => {
    if (!newWeight.trim() || !newWeightDate) return;
    const newEntry: WeightEntry = {
      id: Date.now().toString(),
      date: newWeightDate,
      weight: newWeight,
      person: activePerson,
    };
    setWeightEntries([...weightEntries, newEntry].sort((a, b) =>
      new Date(b.date).getTime() - new Date(a.date).getTime()
    ));
    setNewWeight('');
    setNewWeightDate(format(new Date(), 'yyyy-MM-dd'));
  };

  const deleteWeightEntry = (id: string) => {
    if (confirmDelete?.type === 'weight' && confirmDelete.weightId === id) {
      setWeightEntries(weightEntries.filter((e) => e.id !== id));
      setConfirmDelete(null);
    }
  };

  // Filter by active person
  const filteredCategories = categories.map((cat) => {
    let entries = cat.entries.filter((entry) => entry.person === activePerson);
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
      entries,
    };
  });

  // Calculate timeframe interval
  const getTimeInterval = () => {
    const today = new Date();
    switch (timeFrame) {
      case 'daily':
        return { start: startOfDay(today), end: endOfDay(today) };
      case 'weekly':
        return { start: startOfWeek(today, { weekStartsOn: 0 }), end: endOfWeek(today, { weekStartsOn: 0 }) };
      case 'monthly':
        return { start: startOfMonth(today), end: endOfMonth(today) };
    }
  };

  // Filter weight entries by active person
  const filteredWeightEntries = weightEntries.filter((entry) =>
    entry.person === activePerson
  );

  // Calculate statistics
  const stats = useMemo(() => {
    const interval = getTimeInterval();
    let totalMinutes = 0;
    let totalWorkouts = 0;
    const weightValues: number[] = [];

    filteredCategories.forEach((cat) => {
      cat.entries.forEach((entry) => {
        const entryDate = entry.data.date ? parseISO(entry.data.date) : null;
        if (!entryDate || !isWithinInterval(entryDate, interval)) return;

        const minutes = parseFloat(entry.data.min || '0');
        if (minutes > 0) {
          totalMinutes += minutes;
          totalWorkouts++;
        }
      });
    });

    // Process weight entries
    filteredWeightEntries.forEach((entry) => {
      const entryDate = parseISO(entry.date);
      if (isWithinInterval(entryDate, interval)) {
        const weight = parseFloat(entry.weight || '0');
        if (weight > 0) weightValues.push(weight);
      }
    });

    const avgWeight = weightValues.length > 0
      ? weightValues.reduce((a, b) => a + b, 0) / weightValues.length
      : 0;

    const latestWeight = filteredWeightEntries.length > 0
      ? parseFloat(filteredWeightEntries[0].weight || '0')
      : 0;

    return {
      totalMinutes,
      totalWorkouts,
      avgWeight: avgWeight.toFixed(1),
      latestWeight: latestWeight.toFixed(1),
      weightRecords: weightValues.length,
    };
  }, [filteredCategories, filteredWeightEntries, timeFrame]);

  return (
    <div className="space-y-6">
      {/* Header with Save */}
      <div className="flex items-center justify-between">
        <div />
        <button
          onClick={handleSave}
          disabled={!hasUnsavedChanges}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            showSaved
              ? 'bg-green-100 text-green-700 border border-green-300'
              : hasUnsavedChanges
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          <Save className="w-4 h-4" />
          {showSaved ? 'Saved!' : hasUnsavedChanges ? 'Save Workout' : 'All Saved'}
        </button>
      </div>

      {/* Time Frame Selector */}
      <div className="flex gap-1.5 sm:gap-2">
        <button
          onClick={() => setTimeFrame('daily')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-colors text-xs sm:text-sm font-medium cursor-pointer ${
            timeFrame === 'daily'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700'
          }`}
        >
          Daily
        </button>
        <button
          onClick={() => setTimeFrame('weekly')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-colors text-xs sm:text-sm font-medium cursor-pointer ${
            timeFrame === 'weekly'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700'
          }`}
        >
          Weekly
        </button>
        <button
          onClick={() => setTimeFrame('monthly')}
          className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-colors text-xs sm:text-sm font-medium cursor-pointer ${
            timeFrame === 'monthly'
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700'
          }`}
        >
          Monthly
        </button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
            <Timer className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400" />
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium">Total Time</p>
          </div>
          <p className="text-xl sm:text-3xl font-bold text-indigo-600 dark:text-indigo-400">{stats.totalMinutes}</p>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-1">minutes</p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
            <Dumbbell className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 dark:text-blue-400" />
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium">Workouts</p>
          </div>
          <p className="text-xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400">{stats.totalWorkouts}</p>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-1">sessions</p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
            <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 dark:text-green-400" />
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium">Latest Weight</p>
          </div>
          <p className="text-xl sm:text-3xl font-bold text-green-600 dark:text-green-400">{stats.latestWeight}</p>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-1">kg</p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-3 sm:p-5">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
            <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-orange-600 dark:text-orange-400" />
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium">Avg Weight</p>
          </div>
          <p className="text-xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400">{stats.avgWeight}</p>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-1">kg ({stats.weightRecords})</p>
        </div>
      </div>

      {/* Weight Tracking Section */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-gray-900 dark:to-gray-850 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />
              <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">Weight Tracking</h2>
            </div>
            <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">({filteredWeightEntries.length} records)</span>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {/* Quick Add Weight - Responsive Mobile Layout */}
          <div className="mb-5 p-3.5 sm:p-4 bg-gray-50 dark:bg-gray-900/60 rounded-xl border border-gray-200 dark:border-gray-700">
            <p className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300 mb-2.5">Add Today's Weight</p>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <div className="grid grid-cols-2 gap-2 sm:contents">
                <input
                  type="date"
                  value={newWeightDate}
                  onChange={(e) => setNewWeightDate(e.target.value)}
                  className="w-full sm:w-auto px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-400 text-xs sm:text-sm shadow-2xs"
                />
                <input
                  type="number"
                  step="0.1"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addWeightEntry()}
                  placeholder="Weight (kg)"
                  className="w-full sm:flex-1 px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-400 text-xs sm:text-sm shadow-2xs font-semibold"
                />
              </div>
              <button
                onClick={addWeightEntry}
                disabled={!newWeight.trim()}
                className="w-full sm:w-auto px-5 py-2.5 bg-green-600 dark:bg-green-700 text-white rounded-xl hover:bg-green-700 dark:hover:bg-green-600 transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Weight</span>
              </button>
            </div>
          </div>

          {/* Weight History */}
          {filteredWeightEntries.length > 0 && (
            <div>
              <p className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300 mb-2.5">Weight History</p>
              <div className="overflow-x-auto touch-scroll border border-gray-100 dark:border-gray-700/80 rounded-xl">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-850">
                      <th className="px-3.5 py-2.5 text-left text-xs font-semibold text-gray-600 dark:text-gray-400">Date</th>
                      <th className="px-3.5 py-2.5 text-left text-xs font-semibold text-gray-600 dark:text-gray-400">Weight</th>
                      <th className="px-3.5 py-2.5 w-12 text-right"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWeightEntries.slice(0, 10).map((entry) => (
                      <tr key={entry.id} className="border-b border-gray-100 dark:border-gray-700/60 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <td className="px-3.5 py-2.5 text-xs sm:text-sm text-gray-700 dark:text-gray-300 font-medium">
                          {format(parseISO(entry.date), 'MMM d, yyyy')}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100">
                          {entry.weight} kg
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            onClick={() => setConfirmDelete({ type: 'weight', weightId: entry.id })}
                            className="p-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                            title="Delete entry"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredWeightEntries.length > 10 && (
                  <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-2.5">
                    Showing latest 10 entries (total: {filteredWeightEntries.length})
                  </p>
                )}
              </div>
            </div>
          )}

          {filteredWeightEntries.length === 0 && (
            <div className="text-center py-8 text-gray-400 dark:text-gray-500">
              <p className="text-sm">No weight entries yet. Add your first entry above!</p>
            </div>
          )}
        </div>
      </div>

      {/* Add new workout category */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">Add New Workout Type</h2>
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCategory()}
            placeholder="e.g., Cycling, Swimming, Stretching..."
            className="flex-1 px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-xs sm:text-sm shadow-2xs"
          />
          <button
            onClick={addCategory}
            className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm font-bold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Workout Type</span>
          </button>
        </div>
      </div>

      {/* Workout categories list */}
      <div className="space-y-4">
        {filteredCategories.map((category) => (
          <div key={category.id} className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
            {/* Category header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-5 py-3 sm:py-4 bg-gray-50 dark:bg-gray-900/80 border-b border-gray-200 dark:border-gray-700 gap-2.5">
              <button
                onClick={() => toggleExpanded(category.id)}
                className="flex items-center gap-2 text-gray-900 dark:text-gray-100 font-semibold hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
              >
                {category.expanded ? (
                  <ChevronDown className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0" />
                )}
                <Dumbbell className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-sm sm:text-base font-bold">{category.name}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400 font-normal ml-1">
                  ({category.entries.length} {category.entries.length === 1 ? 'entry' : 'entries'})
                </span>
              </button>
              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 self-end sm:self-auto">
                {category.expanded && (
                  <>
                    <button
                      onClick={() => addEntry(category.id)}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-1.5 text-xs font-semibold shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Entry
                    </button>
                    {!category.isWeight && (
                      <button
                        onClick={() => addColumn(category.id)}
                        className="px-3 py-1.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Column
                      </button>
                    )}
                  </>
                )}
                <button
                  onClick={() => setConfirmDelete({ type: 'category', categoryId: category.id, categoryName: category.name })}
                  className="p-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                  title="Delete Category"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Expanded content */}
            {category.expanded && (
              <div className="p-3.5 sm:p-5">
                {category.entries.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 dark:text-gray-500">
                    <p className="text-sm">No entries yet. Click "Add Entry" to start tracking.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto touch-scroll border border-gray-100 dark:border-gray-700/80 rounded-xl">
                    <table className="w-full min-w-[360px]">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-850">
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
                                  <button
                                    onClick={saveColumnName}
                                    className="p-1 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/40 rounded cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={cancelEditingColumn}
                                    className="p-1 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 group">
                                  <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">{col.name}</span>
                                  <button
                                    onClick={() => startEditingColumn(category.id, col.id, col.name)}
                                    className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer"
                                    title="Edit Column Name"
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
                                        columnName: col.name
                                      })}
                                      className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-0.5 text-red-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                                      title="Delete Column"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </th>
                          ))}
                          <th className="px-3 py-2 w-12 text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {category.entries.map((entry) => (
                          <tr key={entry.id} className="border-b border-gray-100 dark:border-gray-700/60 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                            {category.columns.map((col) => (
                              <td key={col.id} className="px-3 py-2.5">
                                <input
                                  type={col.type}
                                  value={entry.data[col.id] || ''}
                                  onChange={(e) => updateEntryData(category.id, entry.id, col.id, e.target.value)}
                                  className="w-full min-w-[80px] px-2.5 py-1.5 border border-gray-200 dark:border-gray-700 rounded-lg text-xs sm:text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 shadow-2xs"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2.5 text-right">
                              <button
                                onClick={() => setConfirmDelete({
                                  type: 'entry',
                                  categoryId: category.id,
                                  categoryName: category.name,
                                  entryId: entry.id
                                })}
                                className="p-1.5 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                                title="Delete Entry"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Confirm delete dialog */}
      {confirmDelete && (
        <ConfirmDialog
          title={
            confirmDelete.type === 'category'
              ? 'Delete Workout Type'
              : confirmDelete.type === 'entry'
              ? 'Delete Entry'
              : confirmDelete.type === 'weight'
              ? 'Delete Weight Entry'
              : 'Delete Column'
          }
          message={
            confirmDelete.type === 'category'
              ? `Do you want to delete the "${confirmDelete.categoryName}" workout type? All entries will be permanently deleted.`
              : confirmDelete.type === 'entry'
              ? `Do you want to delete this entry from "${confirmDelete.categoryName}"?`
              : confirmDelete.type === 'weight'
              ? 'Do you want to delete this weight entry?'
              : `Do you want to delete the "${confirmDelete.columnName}" column from "${confirmDelete.categoryName}"?`
          }
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={() => {
            if (confirmDelete.type === 'category') {
              deleteCategory(confirmDelete.categoryId!);
            } else if (confirmDelete.type === 'entry') {
              deleteEntry(confirmDelete.categoryId!, confirmDelete.entryId!);
            } else if (confirmDelete.type === 'weight') {
              deleteWeightEntry(confirmDelete.weightId!);
            } else if (confirmDelete.type === 'column') {
              deleteColumn(confirmDelete.categoryId!, confirmDelete.columnId!);
            }
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
