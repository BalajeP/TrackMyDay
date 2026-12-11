import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import { useTouchDragReorder } from '../hooks/useTouchDragReorder';
import { Plus, Trash2, ChevronDown, ChevronRight, ChevronLeft, Edit2, Check, X, Dumbbell, TrendingUp, Timer, Calendar, Save, Target, Trophy, Sparkles, GripVertical } from 'lucide-react';
import confetti from 'canvas-confetti';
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
  const WEIGHT_PAGE_SIZE = 15;
  const [weightEntries, setWeightEntries, saveWeights, hasUnsavedWeights] = useSupabasePersistedState<WeightEntry[]>('workout_weights', [], [], accessToken);
  const [targetWeights, setTargetWeights, saveTargetWeights, hasUnsavedTargets] = useSupabasePersistedState<Record<Person, string>>(
    'workout_target_weights',
    { partner1: '', partner2: '', both: '' },
    { partner1: '', partner2: '', both: '' },
    accessToken
  );
  const [targetWeightInput, setTargetWeightInput] = useState('');
  const [celebrationActive, setCelebrationActive] = useState(false);
  const prevTargetStateRef = useRef<{ person: Person; target: string; achieved: boolean } | null>(null);
  const [newWeightDate, setNewWeightDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [newWeight, setNewWeight] = useState('');
  const [weightHistoryExpanded, setWeightHistoryExpanded] = useState(false);
  const [weightPage, setWeightPage] = useState(1);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryEditValue, setCategoryEditValue] = useState('');
  const [draggedCategoryId, setDraggedCategoryId] = useState<string | null>(null);
  const [canDragId, setCanDragId] = useState<string | null>(null);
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

  const hasUnsavedChanges = hasUnsavedCategories || hasUnsavedWeights || hasUnsavedTargets;

  useEffect(() => {
    onUnsavedChanges?.(hasUnsavedChanges, () => { saveCategories(); saveWeights(); saveTargetWeights(); });
  }, [hasUnsavedChanges]);

  const handleSave = () => {
    saveCategories();
    saveWeights();
    saveTargetWeights();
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

  const startEditingCategory = (categoryId: string, currentName: string) => {
    setEditingCategoryId(categoryId);
    setCategoryEditValue(currentName);
  };

  const saveCategoryName = () => {
    const trimmed = categoryEditValue.trim();
    if (!editingCategoryId || !trimmed) return;
    setCategories(
      categories.map((c) => (c.id === editingCategoryId ? { ...c, name: trimmed } : c))
    );
    setEditingCategoryId(null);
    setCategoryEditValue('');
  };

  const cancelEditingCategory = () => {
    setEditingCategoryId(null);
    setCategoryEditValue('');
  };

  const reorderCategories = useCallback((sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setCategories((prev) => {
      const draggedIdx = prev.findIndex((c) => c.id === sourceId);
      const targetIdx = prev.findIndex((c) => c.id === targetId);
      if (draggedIdx === -1 || targetIdx === -1) return prev;
      const updated = [...prev];
      const [removed] = updated.splice(draggedIdx, 1);
      updated.splice(targetIdx, 0, removed);
      return updated;
    });
  }, [setCategories]);

  const { touchDraggingId, startTouchDrag } = useTouchDragReorder(reorderCategories);

  // Weight entry functions
  const commitTargetWeight = (rawValue: string) => {
    const cleaned = rawValue.trim();
    if (!cleaned) {
      if (currentTargetWeight !== '') {
        setTargetWeights({ ...targetWeights, [activePerson]: '' });
      }
      setTargetWeightInput('');
      return;
    }
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed) || parsed <= 0) {
      setTargetWeightInput(currentTargetWeight);
      return;
    }
    const normalized = parsed.toFixed(1).replace(/\.0$/, '');
    setTargetWeightInput(normalized);
    if (normalized !== currentTargetWeight) {
      setTargetWeights({ ...targetWeights, [activePerson]: normalized });
    }
  };

  const addWeightEntry = () => {
    commitTargetWeight(targetWeightInput);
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
    setWeightPage(1);
    setWeightHistoryExpanded(true);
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

  // Filter weight entries by active person (sorted newest first)
  const filteredWeightEntries = useMemo(
    () =>
      weightEntries
        .filter((entry) => entry.person === activePerson)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [weightEntries, activePerson]
  );

  const totalWeightPages = Math.max(1, Math.ceil(filteredWeightEntries.length / WEIGHT_PAGE_SIZE));
  const currentWeightPage = Math.min(weightPage, totalWeightPages);
  const weightStartIndex = (currentWeightPage - 1) * WEIGHT_PAGE_SIZE;
  const paginatedWeightEntries = filteredWeightEntries.slice(
    weightStartIndex,
    weightStartIndex + WEIGHT_PAGE_SIZE
  );

  const weightHighlights = useMemo(() => {
    const recentId = filteredWeightEntries[0]?.id ?? null;
    const valid = filteredWeightEntries
      .map((entry) => ({ entry, val: parseFloat(entry.weight) }))
      .filter((item) => !isNaN(item.val) && item.val > 0);

    if (valid.length === 0) {
      return {
        recentId,
        lowestVal: null as number | null,
        highestVal: null as number | null,
        hasRange: false,
      };
    }

    let lowestVal = valid[0].val;
    let highestVal = valid[0].val;
    for (const item of valid) {
      if (item.val < lowestVal) lowestVal = item.val;
      if (item.val > highestVal) highestVal = item.val;
    }

    return {
      recentId,
      lowestVal,
      highestVal,
      hasRange: valid.length >= 2 && highestVal - lowestVal >= 0.001,
    };
  }, [filteredWeightEntries]);

  const currentTargetWeight = targetWeights?.[activePerson] || '';

  const targetProgress = useMemo(() => {
    const targetVal = parseFloat(currentTargetWeight);
    if (!currentTargetWeight || isNaN(targetVal) || targetVal <= 0) return null;

    if (filteredWeightEntries.length === 0) {
      return {
        targetVal,
        latestVal: 0,
        startingVal: 0,
        hasLatest: false,
        achieved: false,
        progressPct: 0,
        remainingKg: 0,
        extraKg: 0,
        isLossGoal: true,
      };
    }

    const latestVal = parseFloat(filteredWeightEntries[0].weight || '0');
    const startingVal = parseFloat(filteredWeightEntries[filteredWeightEntries.length - 1].weight || '0');
    if (isNaN(latestVal) || latestVal <= 0) return null;

    const isLossGoal = targetVal < startingVal;
    const isGainGoal = targetVal > startingVal;

    let achieved = false;
    let progressPct = 0;
    let remainingKg = 0;
    let extraKg = 0;

    if (isLossGoal) {
      achieved = latestVal <= targetVal;
      const totalDelta = startingVal - targetVal;
      const doneDelta = startingVal - latestVal;
      progressPct = totalDelta > 0 ? Math.max(0, Math.min(100, (doneDelta / totalDelta) * 100)) : 100;
      remainingKg = Math.max(0, latestVal - targetVal);
      extraKg = achieved ? Math.max(0, targetVal - latestVal) : 0;
    } else if (isGainGoal) {
      achieved = latestVal >= targetVal;
      const totalDelta = targetVal - startingVal;
      const doneDelta = latestVal - startingVal;
      progressPct = totalDelta > 0 ? Math.max(0, Math.min(100, (doneDelta / totalDelta) * 100)) : 100;
      remainingKg = Math.max(0, targetVal - latestVal);
      extraKg = achieved ? Math.max(0, latestVal - targetVal) : 0;
    } else {
      achieved = Math.abs(latestVal - targetVal) < 0.05;
      progressPct = achieved ? 100 : 0;
      remainingKg = Math.abs(latestVal - targetVal);
    }

    return {
      targetVal,
      latestVal,
      startingVal,
      hasLatest: true,
      achieved,
      progressPct: achieved ? 100 : progressPct,
      remainingKg,
      extraKg,
      isLossGoal,
    };
  }, [currentTargetWeight, filteredWeightEntries]);

  const fireTargetCelebration = () => {
    setCelebrationActive(true);
    setTimeout(() => setCelebrationActive(false), 3000);
    try {
      confetti({
        particleCount: 80,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#10b981', '#f59e0b', '#6366f1', '#ec4899', '#14b8a6'],
      });
      setTimeout(() => {
        confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.65 },
        });
        confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.65 },
        });
      }, 220);
    } catch {
      // Ignore confetti canvas errors in restricted environments
    }
  };

  useEffect(() => {
    const achievedNow = Boolean(targetProgress?.achieved);
    const prev = prevTargetStateRef.current;

    if (
      prev &&
      prev.person === activePerson &&
      !prev.achieved &&
      achievedNow
    ) {
      fireTargetCelebration();
    }

    prevTargetStateRef.current = {
      person: activePerson,
      target: currentTargetWeight,
      achieved: achievedNow,
    };
  }, [activePerson, currentTargetWeight, targetProgress?.achieved]);

  useEffect(() => {
    setWeightPage(1);
  }, [activePerson]);

  useEffect(() => {
    setTargetWeightInput(currentTargetWeight);
  }, [activePerson, currentTargetWeight]);

  useEffect(() => {
    if (weightPage > totalWeightPages) {
      setWeightPage(totalWeightPages);
    }
  }, [weightPage, totalWeightPages]);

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
          <div className="flex items-center justify-between gap-1 mb-1 sm:mb-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 dark:text-green-400" />
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium">Latest Weight</p>
            </div>
            {targetProgress?.achieved && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                <Trophy className="w-2.5 h-2.5" />
                <span>Goal</span>
              </span>
            )}
          </div>
          <p className="text-xl sm:text-3xl font-bold text-green-600 dark:text-green-400">{stats.latestWeight}</p>
          <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 sm:mt-1">
            kg{targetProgress ? ` · Target: ${targetProgress.targetVal} kg` : ''}
          </p>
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
          {/* Quick Add Weight with Target Weight Column - Responsive Mobile Layout */}
          <div
            className={`mb-5 p-3.5 sm:p-4 rounded-xl border transition-all ${
              targetProgress?.achieved
                ? `bg-gradient-to-r from-amber-50 via-emerald-50 to-teal-50 dark:from-amber-950/35 dark:via-emerald-950/35 dark:to-teal-950/35 border-amber-300 dark:border-amber-600/60 shadow-sm ${
                    celebrationActive ? 'ring-2 ring-amber-400 dark:ring-amber-500 scale-[1.01]' : ''
                  }`
                : 'bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
              <p className="text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-300">Add Today's Weight</p>
              {targetProgress?.achieved && (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-400/90 text-amber-950 shadow-2xs">
                    <Trophy className="w-3 h-3" />
                    <span>Target Achieved!</span>
                  </span>
                  <button
                    type="button"
                    onClick={fireTargetCelebration}
                    className="px-2.5 py-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-lg transition-all flex items-center gap-1 text-[11px] font-bold shadow-xs cursor-pointer"
                    title="Replay celebration"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Celebrate</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-row gap-2 sm:gap-3 items-stretch">
              <input
                type="date"
                value={newWeightDate}
                onChange={(e) => setNewWeightDate(e.target.value)}
                aria-label="Weight date"
                className="w-full sm:w-auto px-3 sm:px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-400 text-xs sm:text-sm shadow-2xs"
              />
              <input
                type="number"
                step="0.1"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addWeightEntry()}
                placeholder="Weight (kg)"
                aria-label="Weight in kg"
                className="w-full sm:flex-1 px-3 sm:px-3.5 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-green-400 text-xs sm:text-sm shadow-2xs font-semibold"
              />
              <div className="relative w-full sm:w-44">
                {targetProgress?.achieved ? (
                  <Trophy className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : (
                  <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  value={targetWeightInput}
                  onChange={(e) => setTargetWeightInput(e.target.value)}
                  onBlur={() => commitTargetWeight(targetWeightInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTargetWeight(targetWeightInput);
                      e.currentTarget.blur();
                    }
                    if (e.key === 'Escape') {
                      setTargetWeightInput(currentTargetWeight);
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Target (kg)"
                  aria-label="Target weight in kg"
                  title="Target weight (kg)"
                  className={`w-full pl-9 pr-3 py-2.5 border rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none text-xs sm:text-sm shadow-2xs font-semibold ${
                    targetProgress?.achieved
                      ? 'border-amber-300 dark:border-amber-600 focus:ring-2 focus:ring-amber-400'
                      : 'border-emerald-200 dark:border-emerald-800/70 focus:ring-2 focus:ring-emerald-400'
                  }`}
                />
              </div>
              <button
                onClick={addWeightEntry}
                disabled={!newWeight.trim()}
                className="w-full sm:w-auto px-4 sm:px-5 py-2.5 bg-green-600 dark:bg-green-700 text-white rounded-xl hover:bg-green-700 dark:hover:bg-green-600 transition-colors flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Weight</span>
              </button>
            </div>

            {targetProgress && targetProgress.hasLatest && (
              <div className="mt-3">
                <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs mb-1.5">
                  <span className={targetProgress.achieved ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-gray-600 dark:text-gray-400'}>
                    {targetProgress.achieved
                      ? targetProgress.extraKg >= 0.05
                        ? `Congratulations! Reached ${targetProgress.latestVal} kg (${targetProgress.extraKg.toFixed(2)} kg past ${targetProgress.targetVal} kg goal)`
                        : `Congratulations! Hit your ${targetProgress.targetVal} kg target weight!`
                      : `${targetProgress.remainingKg.toFixed(2)} kg to go from ${targetProgress.latestVal} kg`}
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                    {Math.round(targetProgress.progressPct)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-gray-200/80 dark:bg-gray-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      targetProgress.achieved
                        ? 'bg-gradient-to-r from-amber-400 via-emerald-500 to-teal-500'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, targetProgress.progressPct))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Weight History (Collapsible & Paginated: 10 rows per page) */}
          {filteredWeightEntries.length > 0 && (
            <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setWeightHistoryExpanded((prev) => !prev)}
                aria-expanded={weightHistoryExpanded}
                className="w-full flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-gray-50 dark:bg-gray-900/70 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 min-w-0">
                  {weightHistoryExpanded ? (
                    <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 dark:text-gray-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 dark:text-gray-400 shrink-0" />
                  )}
                  <span className="text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-200">
                    Weight History
                  </span>
                  <span className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-medium">
                    ({filteredWeightEntries.length} {filteredWeightEntries.length === 1 ? 'entry' : 'entries'})
                  </span>
                  {!weightHistoryExpanded && filteredWeightEntries[0] && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 text-[11px] sm:text-xs font-semibold shrink-0">
                      <span>Recent: {filteredWeightEntries[0].weight} kg</span>
                      <span className="hidden sm:inline text-green-700/80 dark:text-green-400/80 font-normal">
                        ({format(parseISO(filteredWeightEntries[0].date), 'MMM d, yyyy')})
                      </span>
                    </span>
                  )}
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-green-700 dark:text-green-400 shrink-0">
                  {weightHistoryExpanded ? 'Collapse' : 'Expand'}
                </span>
              </button>

              {weightHistoryExpanded && (
                <div className="border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/90">
                  {weightHighlights.hasRange && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 bg-gray-50/70 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-700/70 text-[10px] sm:text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                        <span className="w-2 h-2 rounded-full bg-sky-500" />
                        <span>Recent</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>Lowest: {weightHighlights.lowestVal} kg</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span>Highest: {weightHighlights.highestVal} kg</span>
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-2.5">
                    {paginatedWeightEntries.map((entry) => {
                      const val = parseFloat(entry.weight);
                      const isRecent = entry.id === weightHighlights.recentId;
                      const isLowest =
                        weightHighlights.hasRange &&
                        !isNaN(val) &&
                        val === weightHighlights.lowestVal;
                      const isHighest =
                        weightHighlights.hasRange &&
                        !isNaN(val) &&
                        val === weightHighlights.highestVal;

                      const rowStyleClass = isLowest
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/80'
                        : isHighest
                        ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-300 dark:border-rose-700/80'
                        : isRecent
                        ? 'bg-sky-50/90 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700/80'
                        : 'bg-gray-50/80 dark:bg-gray-900/50 border-gray-100 dark:border-gray-700/70 hover:border-gray-200 dark:hover:border-gray-600';

                      const weightTextClass = isLowest
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : isHighest
                        ? 'text-rose-700 dark:text-rose-300'
                        : isRecent
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-gray-900 dark:text-gray-100';

                      return (
                        <div
                          key={entry.id}
                          className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border transition-colors ${rowStyleClass}`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs text-gray-700 dark:text-gray-200 font-medium truncate">
                              {format(parseISO(entry.date), 'MMM d, yyyy')}
                            </span>
                            {isRecent && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-sky-100 dark:bg-sky-900/70 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-700/70 shrink-0">
                                Recent
                              </span>
                            )}
                            {isLowest && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-700/70 shrink-0">
                                Lowest
                              </span>
                            )}
                            {isHighest && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 dark:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-700/70 shrink-0">
                                Highest
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`text-xs font-bold ${weightTextClass}`}>
                              {entry.weight} kg
                            </span>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'weight', weightId: entry.id })}
                              className="p-1 text-red-500/80 dark:text-red-400/80 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition-colors cursor-pointer"
                              title="Delete entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Compact Pagination Footer */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-gray-50/70 dark:bg-gray-900/50 border-t border-gray-200 dark:border-gray-700">
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                      {weightStartIndex + 1}–{Math.min(weightStartIndex + WEIGHT_PAGE_SIZE, filteredWeightEntries.length)} of {filteredWeightEntries.length} (Page {currentWeightPage}/{totalWeightPages})
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWeightPage((p) => Math.max(1, p - 1))}
                        disabled={currentWeightPage <= 1}
                        className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeightPage((p) => Math.min(totalWeightPages, p + 1))}
                        disabled={currentWeightPage >= totalWeightPages}
                        className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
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
          <div
            key={category.id}
            data-reorder-id={category.id}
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
                reorderCategories(draggedCategoryId, category.id);
              }
              setDraggedCategoryId(null);
              setCanDragId(null);
            }}
            onDragEnd={() => {
              setDraggedCategoryId(null);
              setCanDragId(null);
            }}
            className={`bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden transition-all duration-200 ${
              draggedCategoryId === category.id || touchDraggingId === category.id
                ? 'opacity-40 border-dashed border-indigo-400'
                : ''
            }`}
          >
            {/* Category header */}
            <div
              onClick={() => toggleExpanded(category.id)}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 sm:px-5 py-3 sm:py-4 bg-gray-50 dark:bg-gray-900/80 border-b border-gray-200 dark:border-gray-700 gap-2.5 sm:gap-3 group/header cursor-pointer select-none"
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
                  onTouchStart={(e) => startTouchDrag(category.id, e)}
                  onClick={(e) => e.stopPropagation()}
                  className="opacity-100 sm:opacity-0 sm:group-hover/header:opacity-100 transition-opacity cursor-grab active:cursor-grabbing flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 touch-none"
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
                  {category.expanded ? (
                    <ChevronDown className="w-5 h-5" />
                  ) : (
                    <ChevronRight className="w-5 h-5" />
                  )}
                </button>
                <Dumbbell className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />

                {editingCategoryId === category.id ? (
                  <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 min-w-0 flex-1">
                    <input
                      type="text"
                      value={categoryEditValue}
                      onChange={(e) => setCategoryEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveCategoryName();
                        if (e.key === 'Escape') cancelEditingCategory();
                      }}
                      placeholder="Workout title"
                      className="px-2.5 py-1 border border-indigo-400 rounded-lg text-xs sm:text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white dark:bg-gray-900 w-full max-w-[220px]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={saveCategoryName}
                      className="p-1 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/40 rounded-lg cursor-pointer shrink-0"
                      title="Save title"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditingCategory}
                      className="p-1 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg cursor-pointer shrink-0"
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
                        startEditingCategory(category.id, category.name);
                      }}
                      className="text-gray-900 dark:text-gray-100 font-bold text-sm sm:text-base hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer truncate"
                      title="Click to edit title"
                    >
                      {category.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditingCategory(category.id, category.name);
                      }}
                      className="opacity-100 sm:opacity-0 sm:group-hover/title:opacity-100 p-1 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer flex-shrink-0"
                      title="Edit Workout Title"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 font-normal ml-0.5 sm:ml-1 flex-shrink-0">
                      ({category.entries.length} {category.entries.length === 1 ? 'entry' : 'entries'})
                    </span>
                  </div>
                )}
              </div>
              <div onClick={(e) => e.stopPropagation()} className="flex items-center flex-wrap gap-1.5 sm:gap-2 self-end sm:self-auto shrink-0">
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
