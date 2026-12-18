import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Trash2,
  Save,
  Receipt,
  Plane,
  Search,
  Edit2,
  Check,
  X,
  Calendar,
  Tag,
  Filter,
  ChevronDown,
  ChevronUp,
  PieChart,
  AlertTriangle,
  FileText,
  Printer,
  Download,
  GripVertical,
  Clock,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  Eye,
  History,
} from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import { useSupabasePersistedState } from '../hooks/useSupabasePersistedState';
import { useTouchDragReorder } from '../hooks/useTouchDragReorder';
import TripExpense from './TripExpense';
import { format, startOfWeek, endOfWeek, isWithinInterval, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  UserAvatarProfile,
  sanitizePdfText,
  getLastAutoTableY,
  drawReportHeader,
  drawReportFooters,
} from '../utils/pdfReport';

type Person = 'partner1' | 'partner2' | 'both';
type ExpenseTab = 'daily' | 'trip';
type DailySubTab = 'debit' | 'credit';
type DateFilterType = 'today' | 'this_week' | 'this_month' | 'this_year' | 'custom';
type CardSortOption = 'custom' | 'a-z' | 'z-a' | 'amount-desc' | 'amount-asc';

export interface ExpenseItem {
  id: string;
  date: string;
  item: string;
  amount: number;
  customValues?: Record<string, string>;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  person: Person;
  date: string;
  icon?: string;
  items?: ExpenseItem[];
  customColumns?: string[];
  updatedAt?: string;
}

function formatLastUpdated(isoString?: string): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return format(d, 'MMM d, yyyy @ h:mm a');
  } catch (e) {
    return isoString || '';
  }
}

export function sortExpenseItems(items?: ExpenseItem[], order: 'asc' | 'desc' = 'desc'): ExpenseItem[] {
  if (!items || !Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const dateA = a.date || '';
    const dateB = b.date || '';
    const dateCompare = order === 'asc' ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
    if (dateCompare !== 0) return dateCompare;
    return (b.id || '').localeCompare(a.id || '');
  });
}

interface Props {
  activePerson: Person;
  partner1Name: string;
  partner2Name: string;
  userAvatarProfile?: UserAvatarProfile;
  accessToken: string | null;
  allowedTripIds?: string[];
  isReadOnly?: boolean;
  isMainAdmin?: boolean;
  onUnsavedChanges?: (hasChanges: boolean, save: () => void) => void;
}

const DEFAULT_CATEGORIES = [
  'Zomato',
  'Zepto',
  'Groceries',
  'Medicine',
  'Rapido',
  'Food',
  'Transport',
  'Shopping',
  'Utilities',
  'Healthcare',
  'Other',
];

const DEFAULT_CREDIT_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Refund',
  'Cashback',
  'Bonus',
  'Interest',
  'Dividend',
  'Gift',
  'Other',
];

const EMOJI_CATEGORIES = [
  {
    name: 'Food & Drinks',
    icon: '🍔',
    emojis: ['🍔', '🍕', '☕', '🍱', '🛒', '💊', '🥤', '🍰', '🍦', '🍎', '🍣', '🍩', '🥗', '🍲'],
  },
  {
    name: 'Income & Finance',
    icon: '💰',
    emojis: ['💰', '🏦', '🪙', '💼', '📈', '💎', '🤝', '🧾', '🏆', '💵', '💳', '🎁'],
  },
  {
    name: 'Vehicles & Travel',
    icon: '🚗',
    emojis: ['🚗', '🛵', '🚕', '✈️', '⛽', '🚆', '🚲', '🚖', '🚌', '🛴', '🚘', '🛺'],
  },
  {
    name: 'Buildings & Housing',
    icon: '🏢',
    emojis: ['🏢', '🏠', '🏬', '⚡', '🛋️', '🏨', '🏗️', '🚰', '🏡', '🔧', '🧹'],
  },
  {
    name: 'General & Letters',
    icon: '🔤',
    emojis: ['💵', '🛍️', '🎬', '🎁', '❤️', '⭐', '📱', '💻', '🎟️', '💳', '📦', '🎓', '📚', '🏋️'],
  },
];

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const CHART_COLORS = [
  '#6366F1', // Indigo
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EF4444', // Rose
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#F97316', // Orange
  '#14B8A6', // Teal
  '#EC4899', // Pink
  '#3B82F6', // Blue
];

const CREDIT_CHART_COLORS = [
  '#10B981', // Emerald
  '#14B8A6', // Teal
  '#06B6D4', // Cyan
  '#6366F1', // Indigo
  '#3B82F6', // Blue
  '#8B5CF6', // Purple
  '#F59E0B', // Amber
  '#84CC16', // Lime
  '#EC4899', // Pink
  '#0EA5E9', // Sky
];

const currentYearNum = new Date().getFullYear();
const YEARS = Array.from({ length: 7 }, (_, i) => (currentYearNum - 3 + i).toString());

const getEmojiForCategoryOrTitle = (text: string, isCredit = false): string => {
  const t = text.toLowerCase();
  if (t.includes('salary') || t.includes('wage') || t.includes('income') || t.includes('bonus') || t.includes('paycheck')) return '💰';
  if (t.includes('bank') || t.includes('interest') || t.includes('dividend') || t.includes('stock') || t.includes('invest') || t.includes('mutual')) return '🏦';
  if (t.includes('refund') || t.includes('cashback') || t.includes('reward') || t.includes('reimburse')) return '🪙';
  if (t.includes('freelance') || t.includes('client') || t.includes('business') || t.includes('project')) return '💼';
  if (t.includes('gift')) return '🎁';
  if (t.includes('zomato') || t.includes('food') || t.includes('dinner') || t.includes('lunch') || t.includes('pizza') || t.includes('burger') || t.includes('coffee')) return '🍔';
  if (t.includes('zepto') || t.includes('grocer') || t.includes('milk') || t.includes('market') || t.includes('blinkit') || t.includes('instamart')) return '🛒';
  if (t.includes('med') || t.includes('pharma') || t.includes('doctor') || t.includes('hospital') || t.includes('tablet')) return '💊';
  if (t.includes('rapido') || t.includes('uber') || t.includes('ola') || t.includes('taxi') || t.includes('transport') || t.includes('bike') || t.includes('auto')) return '🛵';
  if (t.includes('shop') || t.includes('dress') || t.includes('clothes') || t.includes('amazon') || t.includes('flipkart')) return '🛍️';
  if (t.includes('util') || t.includes('electric') || t.includes('water') || t.includes('gas') || t.includes('bill')) return '⚡';
  if (t.includes('movie') || t.includes('cinema') || t.includes('game') || t.includes('play')) return '🎬';
  return isCredit ? '💰' : '💵';
};

export default function Expenditure({
  activePerson,
  partner1Name,
  partner2Name,
  userAvatarProfile,
  accessToken,
  allowedTripIds,
  isReadOnly,
  isMainAdmin = true,
  onUnsavedChanges,
}: Props) {
  const [expenseTab, setExpenseTab] = useState<ExpenseTab>(() => {
    return isMainAdmin === false ? 'trip' : 'daily';
  });
  const [dailySubTab, setDailySubTab] = useState<DailySubTab>('debit');
  const isCreditMode = dailySubTab === 'credit';

  useEffect(() => {
    if (isMainAdmin === false) {
      setExpenseTab('trip');
    }
  }, [isMainAdmin]);
  
  // Outer Confirmation Dialog State (for outside actions)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Supabase State: Debit (Existing Daily Expenses)
  const [expenses, setExpenses, saveExpenses, hasUnsavedExpenses] = useSupabasePersistedState<
    Expense[]
  >('expenses', [], [], accessToken);
  const [categories, setCategories, saveCategories, hasUnsavedCategories] =
    useSupabasePersistedState<string[]>(
      'expenses_custom_categories',
      DEFAULT_CATEGORIES,
      DEFAULT_CATEGORIES,
      accessToken
    );

  // Supabase State: Credit (Daily Credits / Income)
  const [credits, setCredits, saveCredits, hasUnsavedCredits] = useSupabasePersistedState<
    Expense[]
  >('credits', [], [], accessToken);
  const [creditCategories, setCreditCategories, saveCreditCategories, hasUnsavedCreditCategories] =
    useSupabasePersistedState<string[]>(
      'credits_custom_categories',
      DEFAULT_CREDIT_CATEGORIES,
      DEFAULT_CREDIT_CATEGORIES,
      accessToken
    );

  // Active dataset pointers based on Debit vs Credit subtopic
  const activeItemsList = isCreditMode ? credits : expenses;
  const setActiveItemsList = isCreditMode ? setCredits : setExpenses;
  const activeCategoriesList = isCreditMode ? creditCategories : categories;
  const setActiveCategoriesList = isCreditMode ? setCreditCategories : setCategories;

  const [showSaved, setShowSaved] = useState(false);

  // Date Navigation State
  const [dateFilterType, setDateFilterType] = useState<DateFilterType>('this_month');
  const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'MM'));
  const [selectedYear, setSelectedYear] = useState<string>(format(new Date(), 'yyyy'));

  // Multi-Select Category Filter State (separate selections for Debit and Credit)
  const [selectedDebitCategories, setSelectedDebitCategories] = useState<string[]>([]);
  const [selectedCreditCategories, setSelectedCreditCategories] = useState<string[]>([]);
  const selectedCategories = isCreditMode ? selectedCreditCategories : selectedDebitCategories;
  const setSelectedCategories = isCreditMode ? setSelectedCreditCategories : setSelectedDebitCategories;
  const [showCategoryDropdown, setShowCategoryDropdown] = useState<boolean>(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  const [categorySearch, setCategorySearch] = useState<string>('');
  const [newCategoryInput, setNewCategoryInput] = useState<string>('');
  const [editingCategory, setEditingCategory] = useState<{ original: string; text: string } | null>(
    null
  );

  // Hover state for circular chart segments
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

  // Selected Expense Detail Card ID for Modal View
  const [selectedExpenseDetailId, setSelectedExpenseDetailId] = useState<string | null>(null);

  // In-Modal Confirmation State
  const [confirmCardDeleteInModal, setConfirmCardDeleteInModal] = useState<boolean>(false);
  const [confirmColumnDeleteInModal, setConfirmColumnDeleteInModal] = useState<string | null>(null);
  const [confirmItemDeleteInModal, setConfirmItemDeleteInModal] = useState<string | null>(null);

  // PDF Report Generation Modal Preview State
  const [showPdfPreviewModal, setShowPdfPreviewModal] = useState<boolean>(false);

  // Saved History Modal State (replaces PDF inside Category Breakdown card)
  const [showSavedHistoryModal, setShowSavedHistoryModal] = useState<boolean>(false);
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyConfirmDeleteKey, setHistoryConfirmDeleteKey] = useState<string | null>(null);
  const [historyEditingItem, setHistoryEditingItem] = useState<{
    expenseId: string;
    itemId: string;
    date: string;
    item: string;
    amount: string;
    customValues: Record<string, string>;
  } | null>(null);

  // Dynamic Column Addition State for Modal View
  const [showAddColumnModal, setShowAddColumnModal] = useState<boolean>(false);
  const [newColumnName, setNewColumnName] = useState<string>('');
  const [editingColumn, setEditingColumn] = useState<{ original: string; text: string } | null>(
    null
  );



  // Show Add Entry Form state for Modal View
  const [showAddEntryModal, setShowAddEntryModal] = useState<boolean>(false);
  const [detailViewOnlyMode, setDetailViewOnlyMode] = useState<boolean>(false);

  // Inline Quick Action Menu on Category Card (auto-reverts after 4s)
  const [quickActionCardId, setQuickActionCardId] = useState<string | null>(null);
  const [quickActionNonce, setQuickActionNonce] = useState<number>(0);
  const quickActionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Standalone Quick Add Entry Modal (opened by "Add Entry" action inside card)
  const [quickAddOnlyExpenseId, setQuickAddOnlyExpenseId] = useState<string | null>(null);

  const clearCardActionMenu = useCallback(() => {
    if (quickActionTimerRef.current) {
      clearTimeout(quickActionTimerRef.current);
      quickActionTimerRef.current = null;
    }
    setQuickActionCardId(null);
  }, []);

  const openCardActionMenu = useCallback((expenseId: string) => {
    if (quickActionTimerRef.current) {
      clearTimeout(quickActionTimerRef.current);
    }
    setQuickActionCardId(expenseId);
    setQuickActionNonce((n) => n + 1);
    quickActionTimerRef.current = setTimeout(() => {
      setQuickActionCardId((prev) => (prev === expenseId ? null : prev));
      quickActionTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (quickActionTimerRef.current) {
        clearTimeout(quickActionTimerRef.current);
      }
    };
  }, []);

  // Inline line item form state per expense card
  const [itemForms, setItemForms] = useState<
    Record<
      string,
      { date: string; item: string; amount: string; customValues: Record<string, string> }
    >
  >({});

  // Editing existing item state
  const [editingItem, setEditingItem] = useState<{
    expenseId: string;
    itemId: string;
    date: string;
    item: string;
    amount: string;
    customValues: Record<string, string>;
  } | null>(null);

  // Drag & Drop Reordering State
  const [draggedExpenseId, setDraggedExpenseId] = useState<string | null>(null);
  const [canDragExpenseId, setCanDragExpenseId] = useState<string | null>(null);

  // Expense Card Sorting State (a-z, z-a, amount-desc, amount-asc, custom)
  const [cardSortOption, setCardSortOption] = useState<CardSortOption>('custom');

  const reorderExpenseCards = useCallback(
    (draggedId: string, targetId: string) => {
      if (!draggedId || draggedId === targetId) return;
      setActiveItemsList((prev) => {
        const draggedIdx = prev.findIndex((e) => e.id === draggedId);
        const targetIdx = prev.findIndex((e) => e.id === targetId);
        if (draggedIdx === -1 || targetIdx === -1) return prev;
        const newList = [...prev];
        const [removed] = newList.splice(draggedIdx, 1);
        newList.splice(targetIdx, 0, removed);
        return newList;
      });
      if (cardSortOption !== 'custom') {
        setCardSortOption('custom');
      }
    },
    [setActiveItemsList, cardSortOption]
  );

  const { touchDraggingId: touchDraggingExpenseId, startTouchDrag: startExpenseTouchDrag } =
    useTouchDragReorder(reorderExpenseCards);

  // Individual Category Date Sort Order State ('asc' | 'desc')
  const [categoryDateSortOrder, setCategoryDateSortOrder] = useState<Record<string, 'asc' | 'desc'>>({});

  const getCategorySortOrder = (categoryId: string): 'asc' | 'desc' => {
    return categoryDateSortOrder[categoryId] || 'desc';
  };

  const toggleCategoryDateSortOrder = (categoryId: string) => {
    setCategoryDateSortOrder((prev) => ({
      ...prev,
      [categoryId]: (prev[categoryId] || 'desc') === 'desc' ? 'asc' : 'desc',
    }));
  };

  // Expense Card Title & Icon Editing State
  const [editingExpense, setEditingExpense] = useState<{
    id: string;
    description: string;
    icon: string;
  } | null>(null);
  const [showEditIconPicker, setShowEditIconPicker] = useState<boolean>(false);
  const [editEmojiTab, setEditEmojiTab] = useState<number>(0);

  // Horizontal Scrolling for Modal Table
  const modalTableContainerRef = useRef<HTMLDivElement>(null);
  const scrollModalTable = (direction: 'left' | 'right') => {
    if (modalTableContainerRef.current) {
      const delta = direction === 'left' ? -350 : 350;
      modalTableContainerRef.current.scrollBy({ left: delta, behavior: 'smooth' });
    }
  };

  const getFloatingPopoverStyle = (
    anchorRect?: { top: number; left: number; bottom: number; right: number },
    width = 280
  ) => {
    if (!anchorRect) return {};
    if (typeof window !== 'undefined' && window.innerWidth < 640) return {};
    const padding = 12;
    const spaceBelow = typeof window !== 'undefined' ? window.innerHeight - anchorRect.bottom : 500;
    const top = spaceBelow > 280 ? anchorRect.bottom + 6 : Math.max(padding, anchorRect.top - 270);
    const left =
      typeof window !== 'undefined'
        ? Math.max(padding, Math.min(anchorRect.left, window.innerWidth - width - padding))
        : anchorRect.left;
    return {
      top: `${top}px`,
      left: `${left}px`,
    };
  };

  // Daily Expense Spender Picker State
  interface DailySpenderPickerState {
    target: 'add_form' | 'inline_edit';
    column: string;
    anchorRect: DOMRect;
  }
  const [dailySpenderPicker, setDailySpenderPicker] = useState<DailySpenderPickerState | null>(null);
  const [dailySpenderSearch, setDailySpenderSearch] = useState<string>('');
  const dailySpenderPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        dailySpenderPickerRef.current &&
        !dailySpenderPickerRef.current.contains(e.target as Node)
      ) {
        setDailySpenderPicker(null);
        setDailySpenderSearch('');
      }
    };
    if (dailySpenderPicker) {
      document.addEventListener('mousedown', handler);
    }
    return () => document.removeEventListener('mousedown', handler);
  }, [dailySpenderPicker]);

  const getDailySpenderCandidates = useCallback(
    (expense: Expense): string[] => {
      const list: string[] = [];
      if (partner1Name?.trim()) list.push(partner1Name.trim());
      if (partner2Name?.trim()) list.push(partner2Name.trim());
      (expense.customColumns || []).forEach((c) => {
        const trimmed = c.trim();
        if (
          trimmed &&
          !trimmed.toLowerCase().includes('amount') &&
          !trimmed.toLowerCase().includes('date') &&
          !trimmed.toLowerCase().includes('detail')
        ) {
          if (!list.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
            list.push(trimmed);
          }
        }
      });
      (expense.items || []).forEach((item) => {
        if (item.customValues) {
          Object.entries(item.customValues).forEach(([k, v]) => {
            const val = (v || '').trim();
            if (
              val &&
              val.length < 40 &&
              !list.some((s) => s.toLowerCase() === val.toLowerCase())
            ) {
              list.push(val);
            }
          });
        }
      });
      return list;
    },
    [partner1Name, partner2Name]
  );

  const handleSelectDailySpender = (
    expenseId: string,
    target: 'add_form' | 'inline_edit',
    column: string,
    spenderName: string
  ) => {
    if (target === 'add_form') {
      setItemForms((prev) => ({
        ...prev,
        [expenseId]: {
          ...(prev[expenseId] || {
            date: format(new Date(), 'yyyy-MM-dd'),
            item: '',
            amount: '',
            customValues: {},
          }),
          customValues: {
            ...(prev[expenseId]?.customValues || {}),
            [column]: spenderName,
          },
        },
      }));
    } else {
      setEditingItem((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          customValues: {
            ...(prev.customValues || {}),
            [column]: spenderName,
          },
        };
      });
    }
    setDailySpenderPicker(null);
    setDailySpenderSearch('');
  };

  // Click Outside Listener for Category Dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setShowCategoryDropdown(false);
      }
    };

    if (showCategoryDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showCategoryDropdown]);

  // Add Expense Modal State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newDescription, setNewDescription] = useState<string>('');
  const [newPerson, setNewPerson] = useState<Person>(activePerson);
  const [selectedIcon, setSelectedIcon] = useState<string>('🍔');
  const [activeEmojiTab, setActiveEmojiTab] = useState<number>(0);

  // Check if entered description matches an existing card in active subtopic (Debit or Credit)
  const isDuplicateTitle = useMemo(() => {
    const trimmed = newDescription.trim().toLowerCase();
    if (!trimmed) return false;
    return activeItemsList.some((exp) => exp.description.trim().toLowerCase() === trimmed);
  }, [newDescription, activeItemsList]);

  // Trip Expense State
  const [hasUnsavedTrip, setHasUnsavedTrip] = useState(false);
  const saveTripRef = useRef<() => void>(() => {});

  const handleTripStateChange = useCallback((hasUnsaved: boolean, saveFn: () => void) => {
    setHasUnsavedTrip(hasUnsaved);
    saveTripRef.current = saveFn;
  }, []);

  const hasUnsavedChanges =
    hasUnsavedExpenses ||
    hasUnsavedCategories ||
    hasUnsavedCredits ||
    hasUnsavedCreditCategories ||
    hasUnsavedTrip;

  useEffect(() => {
    onUnsavedChanges?.(hasUnsavedChanges, () => {
      saveExpenses();
      saveCategories();
      saveCredits();
      saveCreditCategories();
      saveTripRef.current();
    });
  }, [hasUnsavedChanges]);

  const handleSave = () => {
    saveExpenses();
    saveCategories();
    saveCredits();
    saveCreditCategories();
    saveTripRef.current();
  };

  // Partner Filter
  const partnerExpenses = useMemo(() => {
    return activeItemsList.filter((e) => e.person === activePerson);
  }, [activeItemsList, activePerson]);

  // Date Filter matching helper function
  const isDateMatchPeriod = useCallback(
    (dateStr: string) => {
      if (!dateStr) return true;
      const d = parseISO(dateStr);
      const now = new Date();
      const todayStr = format(now, 'yyyy-MM-dd');

      if (dateFilterType === 'today') {
        return dateStr === todayStr;
      }
      if (dateFilterType === 'this_week') {
        const start = startOfWeek(now, { weekStartsOn: 1 });
        const end = endOfWeek(now, { weekStartsOn: 1 });
        return isWithinInterval(d, { start, end });
      }
      if (dateFilterType === 'this_month') {
        return format(d, 'yyyy-MM') === format(now, 'yyyy-MM');
      }
      if (dateFilterType === 'this_year') {
        return format(d, 'yyyy') === format(now, 'yyyy');
      }
      if (dateFilterType === 'custom') {
        return format(d, 'yyyy-MM') === `${selectedYear}-${selectedMonth}`;
      }
      return true;
    },
    [dateFilterType, selectedMonth, selectedYear]
  );

  // State to toggle history view inside Expense Detail Modal
  const [showAllModalHistory, setShowAllModalHistory] = useState<boolean>(false);

  // Filtered Expenses (Shows all expense cards for active person, filtered by category selection if applied)
  const filteredExpenses = useMemo(() => {
    return partnerExpenses.filter((expense) => {
      // Multi-category filter check
      if (selectedCategories.length > 0) {
        if (!selectedCategories.includes(expense.category)) {
          return false;
        }
      }
      return true;
    });
  }, [partnerExpenses, selectedCategories]);

  // Helper to extract timestamp from item/expense id or date string
  const getItemOrExpenseTimestamp = useCallback((id: string, dateStr: string): number => {
    const num = Number(id);
    if (!isNaN(num) && num > 1000000000000) {
      return num;
    }
    if (dateStr) {
      const parsed = parseISO(dateStr).getTime();
      if (!isNaN(parsed)) return parsed;
    }
    return 0;
  }, []);

  // Format timestamp into clean date & time display string
  const formatLastUsedTimestamp = useCallback((maxTime: number): string => {
    if (!maxTime || maxTime <= 0) return 'Never used';
    const d = new Date(maxTime);
    if (isNaN(d.getTime())) return 'Never used';
    const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0 || d.getSeconds() !== 0;
    return hasTime ? format(d, 'MMM d, yyyy · h:mm a') : format(d, 'MMM d, yyyy');
  }, []);

  // Last updated info: find the most recently updated expense card & its last item in current filter
  const lastUpdatedInfo = useMemo(() => {
    let maxTime = 0;
    let bestExpenseName = '';
    let bestExpenseIcon = '';
    let bestItem: ExpenseItem | null = null;

    filteredExpenses.forEach((exp) => {
      if (exp.items && exp.items.length > 0) {
        exp.items.forEach((item) => {
          if (isDateMatchPeriod(item.date)) {
            const ts = getItemOrExpenseTimestamp(item.id, item.date);
            if (ts > maxTime) {
              maxTime = ts;
              bestExpenseName = exp.description;
              bestExpenseIcon = exp.icon || '';
              bestItem = item;
            }
          }
        });
      } else if (isDateMatchPeriod(exp.date)) {
        const ts = getItemOrExpenseTimestamp(exp.id, exp.date);
        if (ts > maxTime) {
          maxTime = ts;
          bestExpenseName = exp.description;
          bestExpenseIcon = exp.icon || '';
          bestItem = null;
        }
      }
    });

    if (!maxTime) return null;
    return {
      expenseName: bestExpenseName,
      expenseIcon: bestExpenseIcon,
      item: bestItem as ExpenseItem | null,
      time: formatLastUsedTimestamp(maxTime),
    };
  }, [filteredExpenses, isDateMatchPeriod, getItemOrExpenseTimestamp, formatLastUsedTimestamp]);

  // Last used time calculation for specific category in filter dropdown
  const getCategoryLastUsed = useCallback(
    (catName: string): string => {
      let maxTime = 0;
      partnerExpenses.forEach((exp) => {
        if (exp.category.toLowerCase() === catName.toLowerCase()) {
          if (exp.items && exp.items.length > 0) {
            exp.items.forEach((item) => {
              const ts = getItemOrExpenseTimestamp(item.id, item.date);
              if (ts > maxTime) maxTime = ts;
            });
          } else {
            const ts = getItemOrExpenseTimestamp(exp.id, exp.date);
            if (ts > maxTime) maxTime = ts;
          }
        }
      });
      return formatLastUsedTimestamp(maxTime);
    },
    [partnerExpenses, getItemOrExpenseTimestamp, formatLastUsedTimestamp]
  );

  // All filtered saved entries for the Saved History list (respects mode, person, category & date filters)
  const savedHistoryEntries = useMemo(() => {
    const entries: Array<{
      key: string;
      expenseId: string;
      itemId: string;
      cardTitle: string;
      cardIcon: string;
      category: string;
      date: string;
      timeLabel: string;
      itemText: string;
      amount: number;
      customColumns: string[];
      customValues: Record<string, string>;
      sortTs: number;
    }> = [];

    filteredExpenses.forEach((exp) => {
      (exp.items || []).forEach((item) => {
        if (!isDateMatchPeriod(item.date)) return;
        const ts = getItemOrExpenseTimestamp(item.id, item.date);
        const numericId = Number(item.id);
        let timeLabel = '—';
        if (!isNaN(numericId) && numericId > 1000000000000) {
          const d = new Date(numericId);
          if (!isNaN(d.getTime())) {
            timeLabel = format(d, 'h:mm a');
          }
        }
        entries.push({
          key: `${exp.id}::${item.id}`,
          expenseId: exp.id,
          itemId: item.id,
          cardTitle: exp.description,
          cardIcon: exp.icon || (isCreditMode ? '💰' : '🧾'),
          category: exp.category || 'General',
          date: item.date,
          timeLabel,
          itemText: item.item || 'Entry',
          amount: Number(item.amount) || 0,
          customColumns: exp.customColumns || [],
          customValues: item.customValues || {},
          sortTs: ts,
        });
      });
    });

    entries.sort((a, b) => b.sortTs - a.sortTs);
    return entries;
  }, [filteredExpenses, isDateMatchPeriod, getItemOrExpenseTimestamp, isCreditMode]);

  const displayedHistoryEntries = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return savedHistoryEntries;
    return savedHistoryEntries.filter((entry) => {
      if (
        entry.itemText.toLowerCase().includes(q) ||
        entry.cardTitle.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.date.toLowerCase().includes(q)
      ) {
        return true;
      }
      return Object.values(entry.customValues).some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [savedHistoryEntries, historySearch]);

  // Helper to compute expense total amount for the selected period
  const getExpenseTotal = useCallback(
    (expense: Expense): number => {
      if (expense.items && expense.items.length > 0) {
        return expense.items
          .filter((item) => isDateMatchPeriod(item.date))
          .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      }
      return isDateMatchPeriod(expense.date) ? Number(expense.amount) || 0 : 0;
    },
    [isDateMatchPeriod]
  );

  // Sorted Filtered Expenses Cards (A-Z, Z-A, High to Low spend, Low to High spend)
  const sortedFilteredExpenses = useMemo(() => {
    const list = [...filteredExpenses];
    if (cardSortOption === 'a-z') {
      return list.sort((a, b) => a.description.localeCompare(b.description));
    }
    if (cardSortOption === 'z-a') {
      return list.sort((a, b) => b.description.localeCompare(a.description));
    }
    if (cardSortOption === 'amount-desc') {
      return list.sort((a, b) => getExpenseTotal(b) - getExpenseTotal(a));
    }
    if (cardSortOption === 'amount-asc') {
      return list.sort((a, b) => getExpenseTotal(a) - getExpenseTotal(b));
    }
    return list;
  }, [filteredExpenses, cardSortOption, getExpenseTotal]);

  // Helper to get filtered & date-ordered items for an expense
  const getExpenseFilteredItems = useCallback(
    (expense: Expense): ExpenseItem[] => {
      if (!expense.items) return [];
      const filtered = expense.items.filter((item) => isDateMatchPeriod(item.date));
      return sortExpenseItems(filtered);
    },
    [isDateMatchPeriod]
  );

  // Calculate totals for Chart Dashboard
  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    filteredExpenses.forEach((exp) => {
      const amt = getExpenseTotal(exp);
      if (amt > 0) {
        map[exp.category] = (map[exp.category] || 0) + amt;
      }
    });
    return map;
  }, [filteredExpenses, getExpenseTotal]);

  const totalSpentAll = useMemo(() => {
    return Object.values(categoryTotals).reduce((sum, amt) => sum + amt, 0);
  }, [categoryTotals]);

  // Donut SVG Segments
  const chartSegments = useMemo(() => {
    const entries = Object.entries(categoryTotals).filter(([_, amt]) => amt > 0);
    const radius = 65;
    const circumference = 2 * Math.PI * radius; // ~408.4
    let accumulatedOffset = 0;
    const palette = isCreditMode ? CREDIT_CHART_COLORS : CHART_COLORS;

    return entries.map(([category, amount], idx) => {
      const percentage = totalSpentAll > 0 ? (amount / totalSpentAll) * 100 : 0;
      const segmentLength = (percentage / 100) * circumference;
      const strokeDasharray = `${segmentLength} ${circumference - segmentLength}`;
      const strokeDashoffset = -accumulatedOffset;
      accumulatedOffset += segmentLength;

      return {
        category,
        amount,
        percentage,
        color: palette[idx % palette.length],
        strokeDasharray,
        strokeDashoffset,
      };
    });
  }, [categoryTotals, totalSpentAll, isCreditMode]);

  // Period Totals for Debit vs Credit Summary Switcher
  const debitPeriodTotal = useMemo(() => {
    return expenses
      .filter((e) => e.person === activePerson)
      .reduce((sum, exp) => sum + getExpenseTotal(exp), 0);
  }, [expenses, activePerson, getExpenseTotal]);

  const creditPeriodTotal = useMemo(() => {
    return credits
      .filter((e) => e.person === activePerson)
      .reduce((sum, exp) => sum + getExpenseTotal(exp), 0);
  }, [credits, activePerson, getExpenseTotal]);

  const netPeriodBalance = creditPeriodTotal - debitPeriodTotal;

  // Toggle Category Filter (Multi-select)
  const toggleCategoryFilter = (cat: string) => {
    if (cat === 'all') {
      setSelectedCategories([]);
    } else {
      setSelectedCategories((prev) =>
        prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
      );
    }
  };

  // Switch between Debit and Credit cleanly
  const switchDailySubTab = (tab: DailySubTab) => {
    if (tab === dailySubTab) return;
    setDailySubTab(tab);
    setSelectedExpenseDetailId(null);
    setShowAddModal(false);
    setShowAddEntryModal(false);
    setShowAddColumnModal(false);
    setEditingExpense(null);
    setEditingItem(null);
    setHoveredCategory(null);
    setShowCategoryDropdown(false);
    setCategorySearch('');
    setNewCategoryInput('');
    setEditingCategory(null);
    setConfirmCardDeleteInModal(false);
    setConfirmColumnDeleteInModal(null);
    setConfirmItemDeleteInModal(null);
    setDailySpenderPicker(null);
  };

  // Category Filter items search
  const filteredCategoryList = useMemo(() => {
    if (!categorySearch.trim()) return activeCategoriesList;
    const q = categorySearch.toLowerCase();
    return activeCategoriesList.filter((cat) => cat.toLowerCase().includes(q));
  }, [activeCategoriesList, categorySearch]);

  // Handlers for Categories/Filters with Delete Confirmation Prompt
  const handleAddCategory = () => {
    const cat = newCategoryInput.trim();
    if (cat && !activeCategoriesList.includes(cat)) {
      setActiveCategoriesList([...activeCategoriesList, cat]);
      setNewCategoryInput('');
    }
  };

  const promptDeleteCategory = (cat: string) => {
    setConfirmDialog({
      title: 'Delete Category Menu Item',
      message: `Are you sure you want to delete the "${cat}" category menu item?`,
      onConfirm: () => {
        setActiveCategoriesList((prev) => prev.filter((c) => c !== cat));
        setSelectedCategories((prev) => prev.filter((c) => c !== cat));
        setConfirmDialog(null);
      },
    });
  };

  const handleStartEditCategory = (cat: string) => {
    setEditingCategory({ original: cat, text: cat });
  };

  const handleSaveEditCategory = () => {
    if (!editingCategory) return;
    const trimmed = editingCategory.text.trim();
    if (trimmed && trimmed !== editingCategory.original) {
      setActiveCategoriesList(
        activeCategoriesList.map((c) => (c === editingCategory.original ? trimmed : c))
      );
      setActiveItemsList(
        activeItemsList.map((e) =>
          e.category === editingCategory.original ? { ...e, category: trimmed } : e
        )
      );
      setSelectedCategories((prev) =>
        prev.map((c) => (c === editingCategory.original ? trimmed : c))
      );
    }
    setEditingCategory(null);
  };

  // Dynamic Custom Column Handlers
  const handleAddCustomColumn = (expenseId: string) => {
    const col = newColumnName.trim();
    if (!col) return;

    setActiveItemsList(
      activeItemsList.map((exp) => {
        if (exp.id === expenseId) {
          const currentCols = exp.customColumns || [];
          if (!currentCols.includes(col)) {
            return { ...exp, customColumns: [...currentCols, col], updatedAt: new Date().toISOString() };
          }
        }
        return exp;
      })
    );

    setNewColumnName('');
    setShowAddColumnModal(false);
  };

  const handleSaveEditColumn = (expenseId: string) => {
    if (!editingColumn) return;
    const trimmed = editingColumn.text.trim();
    if (trimmed && trimmed !== editingColumn.original) {
      setActiveItemsList(
        activeItemsList.map((exp) => {
          if (exp.id === expenseId) {
            const updatedCols = (exp.customColumns || []).map((c) =>
              c === editingColumn.original ? trimmed : c
            );
            const updatedItems = (exp.items || []).map((item) => {
              if (item.customValues && item.customValues[editingColumn.original]) {
                const newValues = { ...item.customValues };
                newValues[trimmed] = newValues[editingColumn.original];
                delete newValues[editingColumn.original];
                return { ...item, customValues: newValues };
              }
              return item;
            });
            return { ...exp, customColumns: updatedCols, items: updatedItems, updatedAt: new Date().toISOString() };
          }
          return exp;
        })
      );
    }
    setEditingColumn(null);
  };

  const executeRemoveCustomColumn = (expenseId: string, columnName: string) => {
    setActiveItemsList(
      activeItemsList.map((exp) => {
        if (exp.id === expenseId) {
          const updatedCols = (exp.customColumns || []).filter((c) => c !== columnName);
          const updatedItems = (exp.items || []).map((item) => {
            if (item.customValues) {
              const newValues = { ...item.customValues };
              delete newValues[columnName];
              return { ...item, customValues: newValues };
            }
            return item;
          });
          return { ...exp, customColumns: updatedCols, items: updatedItems, updatedAt: new Date().toISOString() };
        }
        return exp;
      })
    );
    setConfirmColumnDeleteInModal(null);
  };

  // Title Handler
  const handleTitleChange = (val: string) => {
    setNewDescription(val);
    const defaultFallback = isCreditMode ? '💰' : '💵';
    const suggestedEmoji = getEmojiForCategoryOrTitle(val, isCreditMode);
    if (suggestedEmoji !== defaultFallback) {
      setSelectedIcon(suggestedEmoji);
    }
  };

  const handleOpenAddModal = () => {
    setNewDescription('');
    setSelectedIcon(isCreditMode ? '💰' : '🍔');
    setActiveEmojiTab(isCreditMode ? 1 : 0);
    setShowAddModal(true);
  };

  // Handlers for Add Card (Common for Debit & Credit)
  const handleCreateExpense = () => {
    const title = newDescription.trim();
    if (!title || isDuplicateTitle) return;

    const matchedCat = activeCategoriesList.find((c) => c.toLowerCase() === title.toLowerCase());
    const finalCat = matchedCat || title;

    if (!activeCategoriesList.map((c) => c.toLowerCase()).includes(title.toLowerCase())) {
      setActiveCategoriesList([...activeCategoriesList, title]);
    }

    const created: Expense = {
      id: Date.now().toString(),
      description: title,
      amount: 0,
      category: finalCat,
      person: newPerson,
      date: format(new Date(), 'yyyy-MM-dd'),
      icon: selectedIcon,
      items: [],
      customColumns: [],
      updatedAt: new Date().toISOString(),
    };

    setActiveItemsList([created, ...activeItemsList]);
    setNewDescription('');
    setShowAddModal(false);
    // Open detail view for newly created card
    setDetailViewOnlyMode(false);
    setSelectedExpenseDetailId(created.id);
    setShowAddEntryModal(true);
  };

  // Line Item Handlers inside Card
  const handleAddLineItem = (expenseId: string) => {
    const form = itemForms[expenseId] || {
      date: format(new Date(), 'yyyy-MM-dd'),
      item: '',
      amount: '',
      customValues: {},
    };

    if (!form.item.trim() && !form.amount.trim() && Object.keys(form.customValues || {}).length === 0) return;

    const newItem: ExpenseItem = {
      id: Date.now().toString(),
      date: form.date || format(new Date(), 'yyyy-MM-dd'),
      item: form.item.trim() || 'Entry',
      amount: parseFloat(form.amount) || 0,
      customValues: form.customValues || {},
    };

    setActiveItemsList(
      activeItemsList.map((exp) => {
        if (exp.id === expenseId) {
          const updatedItems = sortExpenseItems([...(exp.items || []), newItem]);
          const newTotal = updatedItems.reduce((sum, i) => sum + i.amount, 0);
          return {
            ...exp,
            amount: newTotal,
            items: updatedItems,
            updatedAt: new Date().toISOString(),
          };
        }
        return exp;
      })
    );

    // Reset item form
    setItemForms((prev) => ({
      ...prev,
      [expenseId]: {
        date: format(new Date(), 'yyyy-MM-dd'),
        item: '',
        amount: '',
        customValues: {},
      },
    }));

    setShowAddEntryModal(false);
    setQuickAddOnlyExpenseId(null);
  };

  const executeDeleteLineItem = (expenseId: string, itemId: string) => {
    setActiveItemsList(
      activeItemsList.map((exp) => {
        if (exp.id === expenseId) {
          const updatedItems = sortExpenseItems((exp.items || []).filter((i) => i.id !== itemId));
          const newTotal = updatedItems.reduce((sum, i) => sum + i.amount, 0);
          return {
            ...exp,
            amount: newTotal,
            items: updatedItems,
            updatedAt: new Date().toISOString(),
          };
        }
        return exp;
      })
    );
    setConfirmItemDeleteInModal(null);
  };

  const saveEditedLineItemPayload = (payload: {
    expenseId: string;
    itemId: string;
    date: string;
    item: string;
    amount: string;
    customValues?: Record<string, string>;
  }) => {
    setActiveItemsList(
      activeItemsList.map((exp) => {
        if (exp.id === payload.expenseId) {
          const updatedItems = sortExpenseItems(
            (exp.items || []).map((i) =>
              i.id === payload.itemId
                ? {
                    ...i,
                    date: payload.date,
                    item: payload.item.trim(),
                    amount: parseFloat(payload.amount) || 0,
                    customValues: payload.customValues || {},
                  }
                : i
            )
          );
          const newTotal = updatedItems.reduce((sum, i) => sum + i.amount, 0);
          return { ...exp, amount: newTotal, items: updatedItems, updatedAt: new Date().toISOString() };
        }
        return exp;
      })
    );
  };

  const handleSaveEditItem = () => {
    if (!editingItem) return;
    saveEditedLineItemPayload(editingItem);
    setEditingItem(null);
  };

  const handleSaveHistoryEditItem = () => {
    if (!historyEditingItem) return;
    saveEditedLineItemPayload(historyEditingItem);
    setHistoryEditingItem(null);
  };

  const promptOutsideDeleteExpense = (expense: Expense) => {
    const cardLabel = isCreditMode ? 'Credit Card' : 'Expense Card';
    setConfirmDialog({
      title: `Delete ${cardLabel}`,
      message: `Are you sure you want to delete the "${expense.description}" ${cardLabel.toLowerCase()}?`,
      onConfirm: () => {
        setActiveItemsList((prev) => prev.filter((e) => e.id !== expense.id));
        setConfirmDialog(null);
        if (selectedExpenseDetailId === expense.id) {
          setSelectedExpenseDetailId(null);
        }
      },
    });
  };

  // Card Title & Icon Editing Handlers
  const handleStartEditExpense = (expense: Expense) => {
    setEditingExpense({
      id: expense.id,
      description: expense.description,
      icon: expense.icon || (isCreditMode ? '💰' : '🍔'),
    });
    setShowEditIconPicker(false);
  };

  const handleSaveEditExpense = () => {
    if (!editingExpense) return;
    const trimmed = editingExpense.description.trim();
    if (!trimmed) return;

    setActiveItemsList(
      activeItemsList.map((e) =>
        e.id === editingExpense.id
          ? {
              ...e,
              description: trimmed,
              icon: editingExpense.icon || (isCreditMode ? '💰' : '🍔'),
              updatedAt: new Date().toISOString(),
            }
          : e
      )
    );
    setEditingExpense(null);
    setShowEditIconPicker(false);
  };

  // Find currently active detail card object for Modal
  const activeDetailExpense = useMemo(() => {
    if (!selectedExpenseDetailId) return null;
    return activeItemsList.find((e) => e.id === selectedExpenseDetailId) || null;
  }, [activeItemsList, selectedExpenseDetailId]);

  const quickAddOnlyExpense = useMemo(() => {
    if (!quickAddOnlyExpenseId) return null;
    return activeItemsList.find((e) => e.id === quickAddOnlyExpenseId) || null;
  }, [activeItemsList, quickAddOnlyExpenseId]);

  const isViewOnlyDetail = detailViewOnlyMode || Boolean(isReadOnly);

  const openCategoryDetails = (expenseId: string, withAddEntryForm: boolean) => {
    clearCardActionMenu();
    setQuickAddOnlyExpenseId(null);
    setDetailViewOnlyMode(!withAddEntryForm || Boolean(isReadOnly));
    setSelectedExpenseDetailId(expenseId);
    setShowAddEntryModal(withAddEntryForm && !isReadOnly);
    setShowAddColumnModal(false);
    setConfirmCardDeleteInModal(false);
    setConfirmColumnDeleteInModal(null);
    setConfirmItemDeleteInModal(null);
  };

  const renderAddEntryFormFields = (
    targetExpense: Expense,
    onClose: () => void,
    stackVertically = false
  ) => (
    <div
      className={
        stackVertically
          ? 'space-y-3'
          : 'space-y-2.5 sm:space-y-0 sm:flex sm:flex-wrap sm:items-end sm:gap-2'
      }
    >
      <div className={stackVertically ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 gap-2 sm:contents'}>
        <div className="relative">
          <label className={stackVertically ? 'block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1' : 'sm:hidden block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-0.5'}>
            Date
          </label>
          <input
            type="date"
            value={itemForms[targetExpense.id]?.date || format(new Date(), 'yyyy-MM-dd')}
            onChange={(e) =>
              setItemForms((prev) => ({
                ...prev,
                [targetExpense.id]: {
                  ...(prev[targetExpense.id] || {
                    date: format(new Date(), 'yyyy-MM-dd'),
                    item: '',
                    amount: '',
                    customValues: {},
                  }),
                  date: e.target.value,
                },
              }))
            }
            className={`w-full ${stackVertically ? 'px-3 py-2' : 'sm:w-36 px-2.5 py-2 sm:py-1.5'} text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 shadow-2xs`}
          />
        </div>

        <div className="relative">
          <label className={stackVertically ? 'block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1' : 'sm:hidden block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-0.5'}>
            Amount (₹)
          </label>
          <input
            type="number"
            step="0.01"
            placeholder="Amount (₹)..."
            autoFocus={stackVertically}
            value={itemForms[targetExpense.id]?.amount || ''}
            onChange={(e) =>
              setItemForms((prev) => ({
                ...prev,
                [targetExpense.id]: {
                  ...(prev[targetExpense.id] || {
                    date: format(new Date(), 'yyyy-MM-dd'),
                    item: '',
                    amount: '',
                    customValues: {},
                  }),
                  amount: e.target.value,
                },
              }))
            }
            onKeyDown={(e) => e.key === 'Enter' && handleAddLineItem(targetExpense.id)}
            className={`w-full ${stackVertically ? 'px-3 py-2' : 'sm:w-28 px-2.5 py-2 sm:py-1.5'} text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 text-right font-bold shadow-2xs`}
          />
        </div>
      </div>

      <div className={stackVertically ? 'w-full' : 'w-full sm:flex-1 sm:min-w-[140px]'}>
        <label className={stackVertically ? 'block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1' : 'sm:hidden block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-0.5'}>
          Description
        </label>
        <input
          type="text"
          placeholder="Detail description..."
          value={itemForms[targetExpense.id]?.item || ''}
          onChange={(e) =>
            setItemForms((prev) => ({
              ...prev,
              [targetExpense.id]: {
                ...(prev[targetExpense.id] || {
                  date: format(new Date(), 'yyyy-MM-dd'),
                  item: '',
                  amount: '',
                  customValues: {},
                }),
                item: e.target.value,
              },
            }))
          }
          onKeyDown={(e) => e.key === 'Enter' && handleAddLineItem(targetExpense.id)}
          className={`w-full px-3 ${stackVertically ? 'py-2' : 'py-2 sm:py-1.5'} text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 shadow-2xs`}
        />
      </div>

      {(targetExpense.customColumns || []).map((col) => {
        const isSpenderCol =
          col.toLowerCase().includes('spender') ||
          col.toLowerCase().includes('paid') ||
          col.toLowerCase().includes('payer');
        return (
          <div
            key={col}
            className={stackVertically ? 'w-full relative' : 'w-full sm:w-auto relative flex flex-col sm:flex-row sm:items-center'}
          >
            <label className={stackVertically ? 'block text-[11px] font-bold text-gray-600 dark:text-gray-300 mb-1' : 'sm:hidden block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-0.5'}>
              {col}
            </label>
            <div className="relative w-full sm:w-auto">
              <input
                type="text"
                placeholder={col}
                value={itemForms[targetExpense.id]?.customValues?.[col] || ''}
                onChange={(e) =>
                  setItemForms((prev) => ({
                    ...prev,
                    [targetExpense.id]: {
                      ...(prev[targetExpense.id] || {
                        date: format(new Date(), 'yyyy-MM-dd'),
                        item: '',
                        amount: '',
                        customValues: {},
                      }),
                      customValues: {
                        ...(prev[targetExpense.id]?.customValues || {}),
                        [col]: e.target.value,
                      },
                    },
                  }))
                }
                className={`w-full px-3 ${stackVertically ? 'py-2' : 'py-2 sm:py-1.5'} text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 shadow-2xs ${
                  isSpenderCol ? (stackVertically ? 'pr-8' : 'sm:w-36 pr-7') : stackVertically ? '' : 'sm:w-28'
                }`}
              />
              {isSpenderCol && (
                <button
                  type="button"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setDailySpenderPicker({
                      target: 'add_form',
                      column: col,
                      anchorRect: rect,
                    });
                    setDailySpenderSearch('');
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                  title="Select spender from columns / members"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        );
      })}

      <div className={`flex items-center gap-2 ${stackVertically ? 'pt-2 justify-end' : 'pt-1 sm:pt-0 w-full sm:w-auto'}`}>
        {stackVertically && (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={() => handleAddLineItem(targetExpense.id)}
          className={`${
            stackVertically ? 'px-4 py-2' : 'flex-1 sm:flex-none px-4 py-2 sm:py-1.5'
          } bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Save Entry</span>
        </button>
        {!stackVertically && (
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  const closeDetailModal = () => {
    setSelectedExpenseDetailId(null);
    setQuickAddOnlyExpenseId(null);
    setDetailViewOnlyMode(false);
    setShowAddColumnModal(false);
    setShowAddEntryModal(false);
    setShowTimePlannerModal(false);
    setConfirmCardDeleteInModal(false);
    setEditingExpense(null);
    setShowEditIconPicker(false);
    setEditingItem(null);
    setDailySpenderPicker(null);
    setDailySpenderSearch('');
  };

  const displayUserName = userAvatarProfile?.name || partner1Name || activePerson || 'User';

  const formatPdfCurrency = (amount: number): string =>
    `Rs. ${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Generate clean standalone PDF report (Header: Date Left | Track My Day Center | User Logo & Name Right -> Expense Cards -> Detailed Details)
  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const exportNow = new Date();
    const exportDateLabel = format(exportNow, 'dd MMM yyyy, h:mm a');

    const accentRgb: [number, number, number] = isCreditMode ? [5, 150, 105] : [79, 70, 229];
    const accentLightRgb: [number, number, number] = isCreditMode ? [236, 253, 245] : [238, 242, 255];
    const accentBorderRgb: [number, number, number] = isCreditMode ? [167, 243, 208] : [199, 210, 254];
    const darkTextRgb: [number, number, number] = [30, 41, 59];
    const mutedTextRgb: [number, number, number] = [100, 116, 139];

    const kpiY = drawReportHeader(doc, {
      title: 'Track My Day',
      subtitle: isCreditMode ? 'Credit Report' : 'Daily Expense Report',
      periodLabel: activePeriodLabel,
      exportDateLabel,
      userName: displayUserName,
      userAvatarProfile,
      accentRgb,
      accentBorderRgb,
      margin,
    });

    // --- SECTION 1: Report Expense / Credit Cards Summary ---
    const totalEntriesCount = filteredExpenses.reduce(
      (sum, exp) => sum + getExpenseFilteredItems(exp).length,
      0
    );
    const kpiGap = 4;
    const kpiW = (contentWidth - kpiGap * 2) / 3;
    const kpiH = 16;

    const kpiItems = [
      {
        label: isCreditMode ? 'TOTAL CREDIT' : 'TOTAL EXPENSE',
        value: formatPdfCurrency(totalSpentAll),
        fill: accentLightRgb,
        border: accentBorderRgb,
        valColor: accentRgb,
      },
      {
        label: isCreditMode ? 'REPORT CREDIT CARDS' : 'REPORT EXPENSE CARDS',
        value: String(filteredExpenses.length),
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: darkTextRgb,
      },
      {
        label: 'TOTAL ENTRIES',
        value: String(totalEntriesCount),
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: darkTextRgb,
      },
    ];

    kpiItems.forEach((kpi, idx) => {
      const x = margin + idx * (kpiW + kpiGap);
      doc.setFillColor(...kpi.fill);
      doc.setDrawColor(...kpi.border);
      doc.setLineWidth(0.35);
      doc.roundedRect(x, kpiY, kpiW, kpiH, 2.5, 2.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(...mutedTextRgb);
      doc.text(kpi.label, x + kpiW / 2, kpiY + 5.5, { align: 'center' });
      doc.setFontSize(11.5);
      doc.setTextColor(...kpi.valColor);
      doc.text(kpi.value, x + kpiW / 2, kpiY + 12.2, { align: 'center' });
    });

    let currentY = kpiY + kpiH + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...darkTextRgb);
    doc.text(
      isCreditMode ? '1. Report Credit Cards' : '1. Report Expense Cards',
      margin,
      currentY
    );

    const cardOverviewRows =
      filteredExpenses.length === 0
        ? [
            [
              {
                content: isCreditMode
                  ? 'No credit cards recorded for this period.'
                  : 'No expense cards recorded for this period.',
                colSpan: 4,
                styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: mutedTextRgb },
              },
            ],
          ]
        : filteredExpenses.map((exp) => {
            const cardItems = getExpenseFilteredItems(exp);
            const cardTotal = getExpenseTotal(exp);
            return [
              sanitizePdfText(exp.description) || 'Untitled Card',
              sanitizePdfText(exp.category || 'General') || 'General',
              String(cardItems.length),
              formatPdfCurrency(cardTotal),
            ];
          });

    autoTable(doc, {
      startY: currentY + 3,
      margin: { left: margin, right: margin },
      head: [['Card Name', 'Category', 'Entries', 'Total Amount']],
      body: cardOverviewRows,
      foot:
        filteredExpenses.length > 0
          ? [['Total', '', String(totalEntriesCount), formatPdfCurrency(totalSpentAll)]]
          : undefined,
      theme: 'grid',
      headStyles: {
        fillColor: accentRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      footStyles: {
        fillColor: accentLightRgb,
        textColor: darkTextRgb,
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        textColor: darkTextRgb,
        lineColor: [226, 232, 240],
        lineWidth: 0.25,
      },
      columnStyles: {
        2: { halign: 'center' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
    });

    // --- SECTION 2: Detailed Details ---
    currentY = getLastAutoTableY(doc, currentY + 24) + 10;
    if (currentY > pageHeight - 36) {
      doc.addPage();
      currentY = 16;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...darkTextRgb);
    doc.text('2. Detailed Details', margin, currentY);
    currentY += 5;

    if (filteredExpenses.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(...mutedTextRgb);
      doc.text(
        isCreditMode
          ? 'No credit card details recorded for this period.'
          : 'No expense card details recorded for this period.',
        margin,
        currentY + 4
      );
    } else {
      filteredExpenses.forEach((exp) => {
        const cardSortOrder = getCategorySortOrder(exp.id);
        const items = sortExpenseItems(getExpenseFilteredItems(exp), cardSortOrder);
        const cardTotal = getExpenseTotal(exp);
        const customCols = exp.customColumns || [];

        if (currentY > pageHeight - 34) {
          doc.addPage();
          currentY = 16;
        }

        // Card sub-header bar
        doc.setFillColor(...accentLightRgb);
        doc.setDrawColor(...accentBorderRgb);
        doc.setLineWidth(0.3);
        doc.roundedRect(margin, currentY, contentWidth, 8, 1.8, 1.8, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...darkTextRgb);
        const cardLabel = sanitizePdfText(exp.description) || 'Card';
        doc.text(
          `${cardLabel} (${items.length} ${items.length === 1 ? 'entry' : 'entries'})`,
          margin + 3,
          currentY + 5.3
        );
        doc.setTextColor(...accentRgb);
        doc.text(formatPdfCurrency(cardTotal), pageWidth - margin - 3, currentY + 5.3, {
          align: 'right',
        });

        const tableHead = [['Date', 'Detail', ...customCols.map(sanitizePdfText), 'Amount']];
        const colCount = tableHead[0].length;
        const tableBody =
          items.length === 0
            ? [
                [
                  {
                    content: 'No entries recorded',
                    colSpan: colCount,
                    styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: mutedTextRgb },
                  },
                ],
              ]
            : items.map((item) => [
                item.date ? format(parseISO(item.date), 'dd MMM yyyy') : '-',
                sanitizePdfText(item.item) || '-',
                ...customCols.map((col) => sanitizePdfText(item.customValues?.[col] || '-') || '-'),
                formatPdfCurrency(item.amount),
              ]);

        autoTable(doc, {
          startY: currentY + 9.5,
          margin: { left: margin, right: margin },
          head: tableBody.length ? tableHead : undefined,
          body: tableBody,
          theme: 'striped',
          headStyles: {
            fillColor: [241, 245, 249],
            textColor: [71, 85, 105],
            fontStyle: 'bold',
            fontSize: 8,
          },
          styles: {
            fontSize: 8,
            cellPadding: 2.2,
            textColor: darkTextRgb,
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
          },
          columnStyles: {
            0: { cellWidth: 26 },
            [colCount - 1]: { halign: 'right', fontStyle: 'bold' },
          },
        });

        currentY = getLastAutoTableY(doc, currentY + 22) + 6;
      });
    }

    // --- Page Footers ---
    drawReportFooters(
      doc,
      `Track My Day • ${isCreditMode ? 'Credit' : 'Daily Expense'} Report • Exported ${exportDateLabel}`,
      margin
    );

    const fileTypeSlug = isCreditMode ? 'Credit' : 'Expense';
    doc.save(`TrackMyDay_${fileTypeSlug}_Report_${format(exportNow, 'yyyy-MM-dd')}.pdf`);
  };

  const activePeriodLabel = useMemo(() => {
    if (dateFilterType === 'today') return `Today (${format(new Date(), 'dd MMM yyyy')})`;
    if (dateFilterType === 'this_week') return 'This Week';
    if (dateFilterType === 'this_month') return `This Month (${format(new Date(), 'MMMM yyyy')})`;
    if (dateFilterType === 'this_year') return `This Year (${format(new Date(), 'yyyy')})`;
    return `Custom Period (${MONTHS.find((m) => m.value === selectedMonth)?.label} ${selectedYear})`;
  }, [dateFilterType, selectedMonth, selectedYear]);

  const activePeriodShortLabel = useMemo(() => {
    if (dateFilterType === 'today') return 'Today';
    if (dateFilterType === 'this_week') return 'This Week';
    if (dateFilterType === 'this_month') return format(new Date(), 'MMM yyyy');
    if (dateFilterType === 'this_year') return format(new Date(), 'yyyy');
    return `${MONTHS.find((m) => m.value === selectedMonth)?.label?.slice(0, 3)} ${selectedYear}`;
  }, [dateFilterType, selectedMonth, selectedYear]);

  return (
    <div className="space-y-6">
      {/* Top Sub-Tab Switcher Component */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 border-b border-gray-200 dark:border-gray-700 pb-3 sm:pb-4">
        <div className="flex items-center p-1 bg-gray-100/80 dark:bg-gray-800 rounded-xl border border-gray-200/60 dark:border-gray-700">
          {isMainAdmin !== false && (
            <button
              onClick={() => setExpenseTab('daily')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                expenseTab === 'daily'
                  ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Daily Expenses</span>
            </button>
          )}
          <button
            onClick={() => setExpenseTab('trip')}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              expenseTab === 'trip' || isMainAdmin === false
                ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
            }`}
          >
            <Plane className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Trip Expenses</span>
          </button>
        </div>

        {/* Top PDF Export Button (Daily Expenses only; Trip Expenses export per trip card) */}
        {expenseTab === 'daily' && isMainAdmin !== false && (
          <button
            type="button"
            onClick={() => setShowPdfPreviewModal(true)}
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl border border-red-200 dark:border-red-800/80 bg-red-50/90 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
            title={`Export ${isCreditMode ? 'Credit' : 'Daily Expense'} PDF`}
          >
            <FileText className="w-4 h-4 text-red-600 dark:text-red-400" />
            <span>PDF</span>
          </button>
        )}
      </div>

      {/* Daily Expenses View */}
      <div className={expenseTab === 'daily' && isMainAdmin !== false ? 'space-y-6' : 'hidden'}>
        {/* Daily Expense Subtopics: Debit & Credit */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xs">
          <div className="flex items-center p-1 bg-gray-100/80 dark:bg-gray-900/70 rounded-xl border border-gray-200/60 dark:border-gray-700 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => switchDailySubTab('debit')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                dailySubTab === 'debit'
                  ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 shadow-sm ring-1 ring-indigo-200 dark:ring-indigo-800'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              <ArrowUpRight className={`w-4 h-4 shrink-0 ${dailySubTab === 'debit' ? 'text-rose-500' : ''}`} />
              <span>Debit</span>
              <span
                className={`text-[10px] sm:text-[11px] font-extrabold px-1.5 py-0.5 rounded-md ${
                  dailySubTab === 'debit'
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                    : 'bg-gray-200/70 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                }`}
              >
                ₹{debitPeriodTotal.toFixed(0)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchDailySubTab('credit')}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                dailySubTab === 'credit'
                  ? 'bg-white dark:bg-gray-800 text-emerald-600 dark:text-emerald-400 shadow-sm ring-1 ring-emerald-200 dark:ring-emerald-800'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              <ArrowDownLeft className={`w-4 h-4 shrink-0 ${dailySubTab === 'credit' ? 'text-emerald-500' : ''}`} />
              <span>Credit</span>
              <span
                className={`text-[10px] sm:text-[11px] font-extrabold px-1.5 py-0.5 rounded-md ${
                  dailySubTab === 'credit'
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                    : 'bg-gray-200/70 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                }`}
              >
                ₹{creditPeriodTotal.toFixed(0)}
              </span>
            </button>
          </div>

          {/* Remaining Purse Balance (In Hand = Credit - Debit) */}
          <div className="flex items-center justify-between sm:justify-end gap-2 px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200/70 dark:border-gray-700 text-xs">
            <div className="flex items-center gap-1.5 font-bold">
              <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-gray-500 dark:text-gray-400">In Hand ({activePeriodShortLabel}):</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 font-extrabold">
                {netPeriodBalance < 0 ? '-' : ''}₹{Math.abs(netPeriodBalance).toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Date & Time Navigation Bar (Today, Weekly, Monthly, Yearly) */}
        <div className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm space-y-2.5 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-gray-100 dark:border-gray-700 pb-2.5 sm:pb-3">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <button
                onClick={() => setDateFilterType('today')}
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  dateFilterType === 'today'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                Today
              </button>
              <button
                onClick={() => setDateFilterType('this_week')}
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  dateFilterType === 'this_week'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                This week
              </button>
              <button
                onClick={() => setDateFilterType('this_month')}
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  dateFilterType === 'this_month'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                This month
              </button>
              <button
                onClick={() => setDateFilterType('this_year')}
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  dateFilterType === 'this_year'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                This year
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Month & Year Selectors */}
              <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                <select
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setDateFilterType('custom');
                  }}
                  className="bg-transparent font-medium text-gray-800 dark:text-gray-200 focus:outline-none cursor-pointer"
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value} className="dark:bg-gray-900 dark:text-white">
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setDateFilterType('custom');
                  }}
                  className="bg-transparent font-medium text-gray-800 dark:text-gray-200 focus:outline-none cursor-pointer border-l border-gray-200 dark:border-gray-700 pl-1.5"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y} className="dark:bg-gray-900 dark:text-white">
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* Unified Category Dropdown Menu Button */}
              <div ref={categoryDropdownRef} className="relative">
                <button
                  onClick={() => setShowCategoryDropdown((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors"
                >
                  <Filter className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Category Menu</span>
                  {selectedCategories.length > 0 && (
                    <span className="bg-indigo-600 dark:bg-indigo-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                      {selectedCategories.length}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-indigo-400 transition-transform ${
                      showCategoryDropdown ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Category Menu Items Dropdown Panel */}
                {showCategoryDropdown && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-72 max-w-[calc(100vw-2.5rem)] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl z-30 overflow-hidden space-y-2">
                    {/* Header */}
                    <div className="p-2.5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between bg-gray-50 dark:bg-gray-900/80">
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-200">Category Menu Items</span>
                      <button
                        onClick={() => toggleCategoryFilter('all')}
                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                      >
                        {selectedCategories.length === 0 ? 'All Selected' : 'Clear All'}
                      </button>
                    </div>

                    {/* Search Input Bar */}
                    <div className="px-2.5 pt-1">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                        <input
                          type="text"
                          placeholder="Search menu items..."
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          className="w-full pl-8 pr-7 py-1.5 text-xs border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-gray-50/50 dark:bg-gray-900 text-gray-900 dark:text-white"
                        />
                        {categorySearch && (
                          <button
                            onClick={() => setCategorySearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Add New Category Input Bar */}
                    <div className="px-2.5 flex gap-1.5">
                      <input
                        type="text"
                        placeholder={isCreditMode ? 'Add menu item (e.g. Salary)...' : 'Add menu item (e.g. Zomato)...'}
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                        className="flex-1 min-w-0 px-2.5 py-1 text-xs border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                      <button
                        onClick={handleAddCategory}
                        disabled={!newCategoryInput.trim()}
                        className="px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1 flex-shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>

                    {/* Category Items List with Checkbox + Inline Edit Spelling + Delete Confirmation */}
                    <div className="max-h-56 overflow-y-auto px-1 divide-y divide-gray-50 dark:divide-gray-700/50">
                      {filteredCategoryList.length === 0 ? (
                        <p className="px-3 py-3 text-xs text-gray-400 dark:text-gray-500 italic text-center">
                          No matching menu items
                        </p>
                      ) : (
                        filteredCategoryList.map((cat) => {
                          const isChecked = selectedCategories.includes(cat);
                          const isEditing = editingCategory?.original === cat;

                          return (
                            <div
                              key={cat}
                              className="flex items-center justify-between px-2 py-1.5 hover:bg-indigo-50/60 dark:hover:bg-gray-700/60 rounded-lg group text-xs transition-colors"
                            >
                              {isEditing ? (
                                <div className="flex items-center gap-1 flex-1 py-0.5">
                                  <input
                                    type="text"
                                    value={editingCategory.text}
                                    onChange={(e) =>
                                      setEditingCategory({
                                        ...editingCategory,
                                        text: e.target.value,
                                      })
                                    }
                                    onKeyDown={(e) =>
                                      e.key === 'Enter' && handleSaveEditCategory()
                                    }
                                    autoFocus
                                    className="flex-1 px-2 py-1 text-xs border border-indigo-300 dark:border-indigo-600 rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none"
                                  />
                                  <button
                                    onClick={handleSaveEditCategory}
                                    className="p-1 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/40 rounded"
                                    title="Save spelling"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setEditingCategory(null)}
                                    className="p-1 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                                    title="Cancel edit"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer py-0.5">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleCategoryFilter(cat)}
                                      className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-gray-900"
                                    />
                                    <span className="truncate text-gray-700 dark:text-gray-200 font-medium">{cat}</span>
                                  </label>

                                  <span className="text-[10px] text-gray-400 dark:text-gray-500 font-normal ml-auto mr-1.5 flex-shrink-0" title={`Last used: ${getCategoryLastUsed(cat)}`}>
                                    {getCategoryLastUsed(cat)}
                                  </span>

                                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStartEditCategory(cat);
                                      }}
                                      title="Edit spelling"
                                      className="p-1 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        promptDeleteCategory(cat);
                                      }}
                                      title="Remove category item"
                                      className="p-1 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Footer */}
                    <div className="p-2 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/80 flex items-center justify-between">
                      <span className="text-[11px] text-gray-400 dark:text-gray-500">
                        {selectedCategories.length} selected
                      </span>
                      <button
                        onClick={() => setShowCategoryDropdown(false)}
                        className="text-xs px-3 py-1 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 shadow-sm"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Active Filter Chips (Chipset) & Last Used Time Bar */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-gray-100 dark:border-gray-700 mt-1">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Selected Chipset:</span>
              </span>

              {selectedCategories.length === 0 ? (
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                  All Categories
                </span>
              ) : (
                <>
                  {selectedCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-600 text-white shadow-xs"
                    >
                      <span>{cat}</span>
                      <button
                        onClick={() => toggleCategoryFilter(cat)}
                        className="hover:bg-indigo-700 rounded-full p-0.5 transition-colors"
                        title={`Remove ${cat} filter`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}

                  <button
                    onClick={() => toggleCategoryFilter('all')}
                    className="text-[11px] text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 underline font-medium ml-1"
                  >
                    Clear All
                  </button>
                </>
              )}
            </div>

            {/* Last Updated Component Display under filter */}
            {lastUpdatedInfo ? (
              <div className="flex items-center gap-1.5 text-xs bg-indigo-50/70 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 px-3 py-1.5 rounded-lg shadow-2xs flex-wrap">
                <Clock className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 flex-shrink-0" />
                <span className="font-medium text-gray-500 dark:text-gray-400 flex-shrink-0">Last updated:</span>
                {lastUpdatedInfo.expenseIcon && (
                  <span className="text-sm leading-none">{lastUpdatedInfo.expenseIcon}</span>
                )}
                <span className="font-bold text-indigo-700 dark:text-indigo-300 flex-shrink-0">
                  {lastUpdatedInfo.expenseName}
                </span>
                {lastUpdatedInfo.item && (
                  <>
                    <span className="text-gray-300 dark:text-gray-600">·</span>
                    <span className="text-gray-500 dark:text-gray-400 font-normal">
                      {lastUpdatedInfo.item.date ? format(parseISO(lastUpdatedInfo.item.date), 'dd MMM yyyy') : ''}
                    </span>
                    <span className="text-gray-300 dark:text-gray-600">·</span>
                    <span className="font-semibold text-gray-700 dark:text-gray-200 truncate max-w-[150px]">
                      {lastUpdatedInfo.item.item}
                    </span>
                    <span className="text-gray-300 dark:text-gray-600">·</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(lastUpdatedInfo.item.amount || 0).toFixed(2)}
                    </span>
                  </>
                )}
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500">
                  ({lastUpdatedInfo.time})
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 bg-indigo-50/70 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 px-3 py-1 rounded-lg shadow-2xs">
                <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span className="font-medium text-gray-500 dark:text-gray-400">Last updated:</span>
                <span className="font-bold text-indigo-950 dark:text-indigo-200">Never used</span>
              </div>
            )}
          </div>
        </div>

        {/* SIDE-BY-SIDE ROW: Donut SVG Chart Dashboard on Left & Add Card Button on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
          {/* Dashboard Circle Chart Panel (3 cols) with Saved History Button in TOP RIGHT CORNER */}
          <div className="lg:col-span-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-3.5 sm:p-5 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 relative">
            {/* Saved History Button positioned cleanly in the Top Right Corner */}
            <button
              type="button"
              onClick={() => {
                setHistorySearch('');
                setHistoryEditingItem(null);
                setHistoryConfirmDeleteKey(null);
                setShowSavedHistoryModal(true);
              }}
              className={`absolute top-3 right-3 sm:top-3.5 sm:right-3.5 z-10 px-2.5 py-1.5 border rounded-lg transition-colors text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                isCreditMode
                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border-emerald-200 dark:border-emerald-800'
                  : 'text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border-indigo-200 dark:border-indigo-800'
              }`}
              title="View, edit & delete saved entries history"
            >
              <History className="w-3.5 h-3.5" />
              <span>History</span>
              {savedHistoryEntries.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/80 dark:bg-gray-900/80 text-[10px] font-bold">
                  {savedHistoryEntries.length}
                </span>
              )}
            </button>

            {/* Donut Chart SVG */}
            <div className="relative flex items-center justify-center flex-shrink-0">
              <svg viewBox="0 0 170 170" className="w-36 h-36 sm:w-[170px] sm:h-[170px] transform -rotate-90">
                <circle
                  cx="85"
                  cy="85"
                  r="65"
                  fill="transparent"
                  stroke="currentColor"
                  className="text-gray-100 dark:text-gray-700"
                  strokeWidth="20"
                />
                {chartSegments.map((segment) => (
                  <circle
                    key={segment.category}
                    cx="85"
                    cy="85"
                    r="65"
                    fill="transparent"
                    stroke={segment.color}
                    strokeWidth={hoveredCategory === segment.category ? '24' : '20'}
                    strokeDasharray={segment.strokeDasharray}
                    strokeDashoffset={segment.strokeDashoffset}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredCategory(segment.category)}
                    onMouseLeave={() => setHoveredCategory(null)}
                  />
                ))}
              </svg>

              {/* Center Text displaying overall total or hovered segment */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none p-2">
                {hoveredCategory ? (
                  <>
                    <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 truncate max-w-[110px]">
                      {hoveredCategory}
                    </span>
                    <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                      ₹{(categoryTotals[hoveredCategory] || 0).toFixed(2)}
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">
                      {((categoryTotals[hoveredCategory] / (totalSpentAll || 1)) * 100).toFixed(1)}%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                      {isCreditMode ? 'Total Credit' : 'Total Spent'}
                    </span>
                    <span className={`text-base font-extrabold ${isCreditMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-900 dark:text-gray-100'}`}>
                      ₹{totalSpentAll.toFixed(2)}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Chart Legend with Hover Tooltips */}
            <div className="flex-1 w-full min-w-0">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-2 mb-3 pr-24 sm:pr-28">
                <h4 className="text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5 min-w-0">
                  <PieChart className={`w-4 h-4 shrink-0 ${isCreditMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}`} />
                  <span className="truncate">{isCreditMode ? 'Category Credit Breakdown' : 'Category Expenses Breakdown'}</span>
                </h4>
              </div>

              {chartSegments.length === 0 ? (
                <p className="text-xs text-gray-400 dark:text-gray-500 italic py-4 text-center">
                  {isCreditMode
                    ? 'No credit data available for this period.'
                    : 'No expense data available for this period.'}
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto pr-1">
                  {chartSegments.map((segment) => (
                    <div
                      key={segment.category}
                      onMouseEnter={() => setHoveredCategory(segment.category)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        hoveredCategory === segment.category
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 shadow-sm scale-102'
                          : 'bg-gray-50/70 dark:bg-gray-900/60 border-gray-100 dark:border-gray-700/80 hover:bg-gray-100 dark:hover:bg-gray-700/60'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: segment.color }}
                        />
                        <span
                          className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate"
                          title={`${segment.category}: ₹${segment.amount.toFixed(2)}`}
                        >
                          {segment.category}
                        </span>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="text-xs font-bold text-gray-900 dark:text-gray-100 block">
                          ₹{segment.amount.toFixed(2)}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                          {segment.percentage.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Add Card Box (1 col) - Common with user customisation for Debit & Credit */}
          <button
            onClick={handleOpenAddModal}
            className={`lg:col-span-1 min-h-[110px] sm:min-h-[170px] border-2 border-dashed rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-all flex flex-row sm:flex-col items-center justify-center gap-3 sm:gap-0 text-left sm:text-center group cursor-pointer ${
              isCreditMode
                ? 'bg-gradient-to-br from-emerald-50/80 to-teal-50/80 dark:from-gray-800 dark:to-gray-800/80 hover:from-emerald-100 hover:to-teal-100 dark:hover:from-gray-750 dark:hover:to-gray-750 border-emerald-300 dark:border-emerald-700'
                : 'bg-gradient-to-br from-indigo-50/80 to-purple-50/80 dark:from-gray-800 dark:to-gray-800/80 hover:from-indigo-100 hover:to-purple-100 dark:hover:from-gray-750 dark:hover:to-gray-750 border-indigo-300 dark:border-indigo-700'
            }`}
          >
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform sm:mb-2 shrink-0 ${
              isCreditMode ? 'bg-emerald-600' : 'bg-indigo-600'
            }`}>
              <Plus className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <span className={`text-sm font-bold block ${isCreditMode ? 'text-emerald-950 dark:text-emerald-200' : 'text-indigo-950 dark:text-indigo-200'}`}>
                {isCreditMode ? 'Add Credit Card' : 'Add Expense Card'}
              </span>
              <span className={`text-[11px] font-medium mt-0.5 block ${isCreditMode ? 'text-emerald-600/80 dark:text-emerald-400/80' : 'text-indigo-600/80 dark:text-indigo-400/80'}`}>
                Click to add new
              </span>
            </div>
          </button>
        </div>

        {/* Overview Box Grid Section: Saved Cards (4 in a row) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide flex items-center gap-2">
              {isCreditMode ? (
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Receipt className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              )}
              <span>
                {isCreditMode ? 'Credit Cards' : 'Expense Cards'} ({sortedFilteredExpenses.length})
              </span>
            </h3>

            {/* Sorting Dropdown Control Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-1.5 shadow-2xs">
                <span className="text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Sort Cards:</span>
                </span>
                <select
                  value={cardSortOption}
                  onChange={(e) => setCardSortOption(e.target.value as CardSortOption)}
                  className="text-xs font-bold text-indigo-900 dark:text-indigo-300 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="custom" className="dark:bg-gray-900 dark:text-white">Default / Custom Drag Order</option>
                  <option value="a-z" className="dark:bg-gray-900 dark:text-white">A to Z (Name)</option>
                  <option value="z-a" className="dark:bg-gray-900 dark:text-white">Z to A (Name)</option>
                  <option value="amount-desc" className="dark:bg-gray-900 dark:text-white">
                    {isCreditMode ? 'High Credit → Low Credit' : 'High Money Spent → Low Money Spent'}
                  </option>
                  <option value="amount-asc" className="dark:bg-gray-900 dark:text-white">
                    {isCreditMode ? 'Low Credit → High Credit' : 'Low Money Spent → High Money Spent'}
                  </option>
                </select>
              </div>

              {selectedCategories.length > 0 && (
                <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-1.5 rounded-xl font-semibold border border-indigo-100 dark:border-indigo-900">
                  Filtered: {selectedCategories.join(', ')}
                </span>
              )}
            </div>
          </div>

          {/* Grid Layout: 2 Cards per row on mobile, 4 per row on desktop */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
            {/* Saved Expense Box Cards with Drag & Drop Reordering, Sorting, and Title/Icon Editing */}
            {sortedFilteredExpenses
              .map((expense) => {
                const totalSpent = getExpenseTotal(expense);
                const isDragging =
                  draggedExpenseId === expense.id || touchDraggingExpenseId === expense.id;
                const isEditingThisCard = editingExpense?.id === expense.id;
                const isQuickActionOpen = quickActionCardId === expense.id && !isEditingThisCard;

                return (
                  <div
                    key={expense.id}
                    data-reorder-id={expense.id}
                    draggable={canDragExpenseId === expense.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedExpenseId(expense.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                    }}
                    onDrop={() => {
                      if (draggedExpenseId && draggedExpenseId !== expense.id) {
                        reorderExpenseCards(draggedExpenseId, expense.id);
                      }
                      setDraggedExpenseId(null);
                      setCanDragExpenseId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedExpenseId(null);
                      setCanDragExpenseId(null);
                    }}
                    onClick={() => {
                      if (isEditingThisCard) return;
                      if (isReadOnly) {
                        openCategoryDetails(expense.id, false);
                        return;
                      }
                      openCardActionMenu(expense.id);
                    }}
                    className={`min-h-[146px] sm:min-h-[176px] bg-white dark:bg-gray-800 border rounded-2xl p-3 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col items-center justify-between text-center relative group ${
                      isDragging ? 'opacity-40 border-dashed border-indigo-400' : ''
                    } ${
                      isEditingThisCard || isQuickActionOpen
                        ? 'ring-2 ring-indigo-500 border-indigo-500 z-20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 cursor-pointer'
                    }`}
                  >
                    {/* Top Action Bar: Drag Grip (Left) & Edit / Delete Buttons (Right) */}
                    <div className="w-full flex items-center justify-between z-10 min-h-[24px]">
                      <div
                        onMouseDown={() => setCanDragExpenseId(expense.id)}
                        onMouseUp={() => setCanDragExpenseId(null)}
                        onTouchStart={(e) => {
                          if (!isReadOnly) startExpenseTouchDrag(expense.id, e);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing touch-none select-none text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 -m-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
                        title="Drag to reorder"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEditExpense(expense);
                          }}
                          className="p-1 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-lg transition-all"
                          title="Edit title & icon"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            promptOutsideDeleteExpense(expense);
                          }}
                          className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-all"
                          title="Delete card"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Card Body: Edit Mode vs Normal View */}
                    {isEditingThisCard ? (
                      <div
                        className="w-full space-y-2 py-1 z-20"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Icon selector button */}
                        <div className="relative flex justify-center">
                          <button
                            type="button"
                            onClick={() => setShowEditIconPicker((v) => !v)}
                            className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors shadow-xs"
                            title="Change icon"
                          >
                            {editingExpense.icon || '🍔'}
                          </button>

                          {/* Emoji Picker Popover */}
                          {showEditIconPicker && (
                            <div className="absolute top-12 left-1/2 -translate-x-1/2 z-50 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl p-3 space-y-2 text-left">
                              <div className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-200 border-b border-gray-100 dark:border-gray-700 pb-1.5">
                                <span>Choose Icon</span>
                                <button
                                  type="button"
                                  onClick={() => setShowEditIconPicker(false)}
                                  className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 p-0.5"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-1 border-b border-gray-100 dark:border-gray-700 pb-1.5 overflow-x-auto">
                                {EMOJI_CATEGORIES.map((cat, idx) => (
                                  <button
                                    key={cat.name}
                                    type="button"
                                    onClick={() => setEditEmojiTab(idx)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                                      editEmojiTab === idx
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                                    }`}
                                  >
                                    {cat.icon}
                                  </button>
                                ))}
                              </div>
                              <div className="grid grid-cols-5 gap-1 max-h-36 overflow-y-auto p-1">
                                {EMOJI_CATEGORIES[editEmojiTab].emojis.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      setEditingExpense({ ...editingExpense, icon: emoji });
                                      setShowEditIconPicker(false);
                                    }}
                                    className={`h-8 text-base rounded-lg flex items-center justify-center transition-transform hover:scale-110 ${
                                      editingExpense.icon === emoji
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
                                    }`}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Title input */}
                        <input
                          type="text"
                          value={editingExpense.description}
                          onChange={(e) =>
                            setEditingExpense({ ...editingExpense, description: e.target.value })
                          }
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveEditExpense()}
                          autoFocus
                          className="w-full px-2 py-1 text-xs border border-indigo-300 dark:border-indigo-600 rounded-lg text-center font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-gray-900"
                        />

                        {/* Save & Cancel buttons */}
                        <div className="flex items-center justify-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={handleSaveEditExpense}
                            className="px-2.5 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-[11px] font-bold shadow-2xs flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingExpense(null)}
                            className="px-2.5 py-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg text-[11px] font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : isQuickActionOpen ? (
                      <div
                        className="w-full flex-1 flex flex-col justify-between gap-1.5 pt-0.5 pb-0.5 z-20 animate-in fade-in duration-150"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Compact Category Header inside Action Menu */}
                        <div className="flex items-center justify-between gap-1.5 px-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm sm:text-base flex-shrink-0">{expense.icon || '🍔'}</span>
                            <span className="text-[11px] sm:text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                              {expense.description}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={clearCardActionMenu}
                            className="p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded cursor-pointer flex-shrink-0"
                            title="Close options"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Upward Triangle (△) Circle Action Icons with Tooltips */}
                        <div className="flex-1 flex flex-col items-center justify-center gap-2 py-1">
                          {/* Top Apex: Add Entry (+) */}
                          <div className="relative group/action">
                            <button
                              type="button"
                              onClick={() => {
                                clearCardActionMenu();
                                setQuickAddOnlyExpenseId(expense.id);
                              }}
                              title="Add Entry"
                              aria-label="Add Entry"
                              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 shadow-sm hover:scale-110 active:scale-95 transition-all flex items-center justify-center cursor-pointer ${
                                isCreditMode
                                  ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700'
                                  : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:border-indigo-300 dark:hover:border-indigo-700'
                              }`}
                            >
                              <Plus className="w-5 h-5 stroke-[2.5]" />
                            </button>
                            <span className="pointer-events-none opacity-0 group-hover/action:opacity-100 group-focus-within/action:opacity-100 transition-opacity absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md bg-gray-900 dark:bg-gray-700 text-white text-[10px] font-semibold shadow-md z-30">
                              Add Entry
                            </span>
                          </div>

                          {/* Bottom Row: View Details (Eye) and Add + View Details (+Eye) */}
                          <div className="flex items-center justify-center gap-5 sm:gap-6">
                            <div className="relative group/action">
                              <button
                                type="button"
                                onClick={() => openCategoryDetails(expense.id, false)}
                                title="View Details"
                                aria-label="View Details"
                                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 shadow-sm hover:scale-110 active:scale-95 transition-all flex items-center justify-center cursor-pointer ${
                                  isCreditMode
                                    ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700'
                                    : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:border-indigo-300 dark:hover:border-indigo-700'
                                }`}
                              >
                                <Eye className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                              </button>
                              <span className="pointer-events-none opacity-0 group-hover/action:opacity-100 group-focus-within/action:opacity-100 transition-opacity absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md bg-gray-900 dark:bg-gray-700 text-white text-[10px] font-semibold shadow-md z-30">
                                View Details
                              </span>
                            </div>

                            <div className="relative group/action">
                              <button
                                type="button"
                                onClick={() => openCategoryDetails(expense.id, true)}
                                title="Add + View Details"
                                aria-label="Add + View Details"
                                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 shadow-sm hover:scale-110 active:scale-95 transition-all flex items-center justify-center cursor-pointer ${
                                  isCreditMode
                                    ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700'
                                    : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:border-indigo-300 dark:hover:border-indigo-700'
                                }`}
                              >
                                <span className="inline-flex items-center justify-center">
                                  <Plus className="w-3.5 h-3.5 stroke-[2.75] -mr-0.5" />
                                  <Eye className="w-4 h-4" />
                                </span>
                              </button>
                              <span className="pointer-events-none opacity-0 group-hover/action:opacity-100 group-focus-within/action:opacity-100 transition-opacity absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md bg-gray-900 dark:bg-gray-700 text-white text-[10px] font-semibold shadow-md z-30">
                                Add + View Details
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 4s Auto-Revert Countdown Bar */}
                        <div className="w-full h-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                          <div
                            key={quickActionNonce}
                            className={`h-full rounded-full animate-shrink-countdown ${
                              isCreditMode ? 'bg-emerald-500' : 'bg-indigo-500'
                            }`}
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Icon */}
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-xl sm:text-2xl shadow-xs group-hover:scale-105 transition-transform my-0.5 sm:my-1">
                          {expense.icon || '🍔'}
                        </div>

                        {/* Title & Amount alone */}
                        <div className="w-full px-0.5 sm:px-1">
                          <h4
                            className="font-bold text-gray-900 dark:text-gray-100 text-xs sm:text-sm truncate"
                            title={expense.description}
                          >
                            {expense.description}
                          </h4>
                          <span
                            className={`text-sm sm:text-base font-extrabold block mt-0.5 ${
                              isCreditMode
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          >
                            ₹{totalSpent.toFixed(2)}
                          </span>
                        </div>

                        {/* Last Updated Date & Time */}
                        <div className="flex items-center justify-center gap-1 text-[9px] sm:text-[10px] text-gray-400 dark:text-gray-500 my-0.5 max-w-full">
                          <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-gray-400 dark:text-gray-500 flex-shrink-0" />
                          <span className="truncate">{formatLastUpdated(expense.updatedAt || expense.date)}</span>
                        </div>

                        <span className="text-[10px] text-indigo-500 dark:text-indigo-400 font-semibold group-hover:underline opacity-80 mb-1">
                          Click for options →
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Trip Expenses View (Untouched) */}
      <div className={expenseTab === 'trip' ? 'block' : 'hidden'}>
        <TripExpense
          activePerson={activePerson}
          partner1Name={partner1Name}
          partner2Name={partner2Name}
          accessToken={accessToken}
          allowedTripIds={allowedTripIds}
          isReadOnly={isReadOnly}
          onChangeState={handleTripStateChange}
        />
      </div>

      {/* Detail View Modal (Opens on card click; prompts deletions IN THE DETAILED VIEW ITSELF!) */}
      {activeDetailExpense && (
        <div
          className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeDetailModal();
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`cursor-default bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full ${(activeDetailExpense.customColumns || []).length > 2 ? 'max-w-6xl' : 'max-w-3xl'} max-h-[96vh] sm:max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200`}
          >
            {/* Screenshot Header Bar: Responsive layout for mobile and desktop */}
            <div className="p-3.5 sm:p-4 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 flex flex-col gap-2.5">
              {/* Main Top Header Row */}
              <div className="flex items-center justify-between gap-2">
                {/* Left Side: Chevron + Icon + Title + Edit Button */}
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <ChevronDown className="w-4 h-4 text-gray-400 dark:text-gray-500 flex-shrink-0" />

                  {editingExpense?.id === activeDetailExpense.id ? (
                    <div className="flex items-center gap-2 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                      <div className="relative flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowEditIconPicker((v) => !v)}
                          className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-base hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors shadow-2xs"
                          title="Change icon"
                        >
                          {editingExpense.icon || '🍔'}
                        </button>

                        {/* Emoji Picker Popover in Modal Header */}
                        {showEditIconPicker && (
                          <div className="absolute top-10 left-0 z-50 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl p-3 space-y-2 text-left">
                            <div className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-200 border-b border-gray-100 dark:border-gray-700 pb-1.5">
                              <span>Choose Icon</span>
                              <button
                                type="button"
                                onClick={() => setShowEditIconPicker(false)}
                                className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 p-0.5"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1 border-b border-gray-100 dark:border-gray-700 pb-1.5 overflow-x-auto no-scrollbar">
                              {EMOJI_CATEGORIES.map((cat, idx) => (
                                <button
                                  key={cat.name}
                                  type="button"
                                  onClick={() => setEditEmojiTab(idx)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                                    editEmojiTab === idx
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                                  }`}
                                >
                                  {cat.icon}
                                </button>
                              ))}
                            </div>
                            <div className="grid grid-cols-5 gap-1 max-h-36 overflow-y-auto p-1">
                              {EMOJI_CATEGORIES[editEmojiTab].emojis.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense({ ...editingExpense, icon: emoji });
                                    setShowEditIconPicker(false);
                                  }}
                                  className={`h-8 text-base rounded-lg flex items-center justify-center transition-transform hover:scale-110 ${
                                    editingExpense.icon === emoji
                                      ? 'bg-indigo-600 text-white shadow-xs'
                                      : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
                                  }`}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        value={editingExpense.description}
                        onChange={(e) =>
                          setEditingExpense({ ...editingExpense, description: e.target.value })
                        }
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveEditExpense()}
                        autoFocus
                        className="flex-1 min-w-0 px-2.5 py-1 text-sm border border-indigo-300 dark:border-indigo-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900 dark:text-white bg-white dark:bg-gray-900"
                      />

                      <button
                        type="button"
                        onClick={handleSaveEditExpense}
                        className="p-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors flex-shrink-0"
                        title="Save title & icon"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingExpense(null)}
                        className="p-1.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg transition-colors flex-shrink-0"
                        title="Cancel"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-base shadow-2xs flex-shrink-0">
                        {activeDetailExpense.icon || '🍔'}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 truncate">
                        {activeDetailExpense.description}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleStartEditExpense(activeDetailExpense)}
                        className="p-1 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-lg transition-colors flex-shrink-0"
                        title="Edit title & icon"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Right Side Action Buttons */}
                <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                  {(activeDetailExpense.customColumns || []).length > 2 && (
                    <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700/80 p-0.5 sm:p-1 rounded-lg border border-gray-200 dark:border-gray-600 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => scrollModalTable('left')}
                        className="p-1 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors cursor-pointer shadow-xs flex items-center justify-center"
                        title="Scroll table left (←)"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                      <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300 px-0.5 select-none hidden sm:inline">
                        cols
                      </span>
                      <button
                        type="button"
                        onClick={() => scrollModalTable('right')}
                        className="p-1 bg-purple-600 hover:bg-purple-700 text-white rounded transition-colors cursor-pointer shadow-xs flex items-center justify-center"
                        title="Scroll table right (→)"
                      >
                        <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isViewOnlyDetail}
                    onClick={() => !isViewOnlyDetail && setShowAddEntryModal((v) => !v)}
                    title={isViewOnlyDetail ? 'Disabled in View Only mode' : 'Add Entry'}
                    className="flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:hover:bg-indigo-600 text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Entry</span>
                  </button>

                  <button
                    type="button"
                    disabled={isViewOnlyDetail}
                    onClick={() => !isViewOnlyDetail && setShowAddColumnModal((v) => !v)}
                    title={isViewOnlyDetail ? 'Disabled in View Only mode' : 'Add Column'}
                    className="flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:hover:bg-gray-100 dark:disabled:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Add Column</span>
                    <span className="sm:hidden">Column</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmCardDeleteInModal((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      confirmCardDeleteInModal
                        ? 'bg-red-600 text-white'
                        : 'text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                    }`}
                    title="Delete card"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={closeDetailModal}
                    className="p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Sub-bar: Entries count, Last updated time, Period Filter Toggle */}
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 pt-1 border-t border-gray-100 dark:border-gray-750 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-gray-600 dark:text-gray-300">
                    {(showAllModalHistory
                      ? activeDetailExpense.items || []
                      : getExpenseFilteredItems(activeDetailExpense)
                    ).length}{' '}
                    entries
                  </span>
                  {formatLastUpdated(activeDetailExpense.updatedAt || activeDetailExpense.date) && (
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 font-medium flex items-center gap-1">
                      <Clock className="w-3 h-3 text-gray-400 dark:text-gray-500" />
                      <span>Updated: {formatLastUpdated(activeDetailExpense.updatedAt || activeDetailExpense.date)}</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllModalHistory((v) => !v)}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors flex-shrink-0 cursor-pointer ${
                    showAllModalHistory
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                  }`}
                  title="Toggle between current period entries and complete card history"
                >
                  {showAllModalHistory ? 'All History' : 'Period Filter'}
                </button>
              </div>
            </div>

            {/* In-Modal Card Deletion Prompt (Prompted INSIDE detailed view itself!) */}
            {confirmCardDeleteInModal && (
              <div className="p-3.5 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-1 duration-150">
                <div className="flex items-center gap-2 text-red-800 dark:text-red-200 font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  <span>
                    Delete the entire "{activeDetailExpense.description}" {isCreditMode ? 'credit' : 'expense'} card and all its entries?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveItemsList((prev) => prev.filter((e) => e.id !== activeDetailExpense.id));
                      setSelectedExpenseDetailId(null);
                      setConfirmCardDeleteInModal(false);
                    }}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
                  >
                    Yes, Delete Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCardDeleteInModal(false)}
                    className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 font-semibold text-xs rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Add Custom Column Drawer */}
            {showAddColumnModal && (
              <div className="p-3 bg-indigo-50/80 dark:bg-gray-900 border-b border-indigo-100 dark:border-gray-700 flex items-center gap-2 animate-in slide-in-from-top-1 duration-150">
                <input
                  type="text"
                  placeholder="Column header name (e.g. Time, Reading, Location)..."
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' && handleAddCustomColumn(activeDetailExpense.id)
                  }
                  autoFocus
                  className="flex-1 px-3 py-1.5 text-xs border border-indigo-300 dark:border-indigo-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => handleAddCustomColumn(activeDetailExpense.id)}
                  disabled={!newColumnName.trim()}
                  className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 disabled:opacity-40"
                >
                  Add Column
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddColumnModal(false)}
                  className="p-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}



            {/* Add New Entry Drawer - Fully Responsive Mobile Format */}
            {showAddEntryModal && (
              <div className="p-3 sm:p-4 bg-indigo-50/90 dark:bg-gray-900 border-b border-indigo-100 dark:border-gray-700 space-y-3 animate-in slide-in-from-top-1 duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Add New Entry</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddEntryModal(false)}
                    className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg sm:hidden cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {renderAddEntryFormFields(activeDetailExpense, () => setShowAddEntryModal(false), false)}
              </div>
            )}

            {/* Modal Body: Formatted Table with Horizontal Scrolling & Sticky Headers */}
            <div className="p-3 sm:p-6 space-y-4 flex-1 overflow-hidden flex flex-col">
              <div className="relative group/modal-table flex-1 min-h-0 flex flex-col">
                {/* Floating horizontal navigation buttons */}
                {(activeDetailExpense.customColumns || []).length > 2 && (
                  <>
                    <button
                      type="button"
                      onClick={() => scrollModalTable('left')}
                      className="absolute left-2 top-1/2 -translate-y-1/2 z-25 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/35 border-2 border-white dark:border-gray-800 ring-2 ring-blue-400/40 flex items-center justify-center transition-all hover:scale-115 active:scale-95 cursor-pointer"
                      title="Scroll columns left (←)"
                    >
                      <ChevronLeft className="w-4.5 h-4.5 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollModalTable('right')}
                      className="absolute right-24 top-1/2 -translate-y-1/2 z-25 w-8 h-8 rounded-full bg-purple-600 hover:bg-purple-700 text-white shadow-lg shadow-purple-500/35 border-2 border-white dark:border-gray-800 ring-2 ring-purple-400/40 flex items-center justify-center transition-all hover:scale-115 active:scale-95 cursor-pointer"
                      title="Scroll columns right (→)"
                    >
                      <ChevronRight className="w-4.5 h-4.5 stroke-[2.5]" />
                    </button>
                  </>
                )}

                <div
                  ref={modalTableContainerRef}
                  className="overflow-x-auto overflow-y-auto min-h-[280px] max-h-[58vh] relative border border-gray-100 dark:border-gray-700 rounded-xl scrollbar-thin"
                >
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-20 bg-white/95 dark:bg-gray-800/95 backdrop-blur-xs shadow-xs">
                      <tr className="border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 font-semibold text-xs">
                        <th className="py-2.5 px-3 bg-white/95 dark:bg-gray-800/95 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleCategoryDateSortOrder(activeDetailExpense.id)}
                            className="flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer select-none"
                            title={`Date Order: ${getCategorySortOrder(activeDetailExpense.id) === 'desc' ? 'Descending (Click to sort Ascending)' : 'Ascending (Click to sort Descending)'}`}
                          >
                            <span>Date</span>
                            {getCategorySortOrder(activeDetailExpense.id) === 'desc' ? (
                              <ArrowDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <ArrowUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            )}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 bg-white/95 dark:bg-gray-800/95 whitespace-nowrap min-w-[140px]">Detail</th>

                        {/* Dynamic Custom Column Headers */}
                        {(activeDetailExpense.customColumns || []).map((col) => {
                          const isEditingCol = editingColumn?.original === col;
                          const isDeletingCol = confirmColumnDeleteInModal === col;

                          return (
                            <th key={col} className="py-2.5 px-3 bg-white/95 dark:bg-gray-800/95 whitespace-nowrap min-w-[110px]">
                              {isDeletingCol ? (
                                <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/60 p-1 rounded">
                                  <span className="text-red-700 dark:text-red-300 font-bold text-[11px]">Delete {col}?</span>
                                  <button
                                    onClick={() =>
                                      executeRemoveCustomColumn(activeDetailExpense.id, col)
                                    }
                                    className="px-1.5 py-0.5 bg-red-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Yes
                                  </button>
                                  <button
                                    onClick={() => setConfirmColumnDeleteInModal(null)}
                                    className="px-1.5 py-0.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded text-[10px] cursor-pointer"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : isEditingCol ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={editingColumn.text}
                                    onChange={(e) =>
                                      setEditingColumn({
                                        ...editingColumn,
                                        text: e.target.value,
                                      })
                                    }
                                    onKeyDown={(e) =>
                                      e.key === 'Enter' &&
                                      handleSaveEditColumn(activeDetailExpense.id)
                                    }
                                    autoFocus
                                    className="w-24 px-1.5 py-0.5 border border-indigo-300 dark:border-indigo-600 rounded text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none normal-case"
                                  />
                                  <button
                                    onClick={() => handleSaveEditColumn(activeDetailExpense.id)}
                                    className="p-0.5 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-950/40 rounded cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => setEditingColumn(null)}
                                    className="p-0.5 text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 group/col">
                                  <span>{col}</span>
                                  <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover/col:opacity-100 transition-opacity">
                                    <button
                                      onClick={() => setEditingColumn({ original: col, text: col })}
                                      className="p-0.5 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 rounded cursor-pointer"
                                      title="Rename column"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={() => setConfirmColumnDeleteInModal(col)}
                                      className="p-0.5 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer"
                                      title="Remove column"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </th>
                          );
                        })}

                        <th className="py-2.5 px-3 text-right bg-white/95 dark:bg-gray-800/95 whitespace-nowrap min-w-[100px]">Amount (₹)</th>
                        <th className="py-2.5 px-3 text-right bg-white dark:bg-gray-800 sticky top-0 right-0 z-30 border-l border-gray-200 dark:border-gray-700 shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.08)] whitespace-nowrap w-24">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 dark:divide-gray-700/60 text-gray-700 dark:text-gray-200 font-medium">
                      {(() => {
                        const modalSortOrder = getCategorySortOrder(activeDetailExpense.id);
                        const modalItems = sortExpenseItems(
                          showAllModalHistory
                            ? activeDetailExpense.items || []
                            : getExpenseFilteredItems(activeDetailExpense),
                          modalSortOrder
                        );

                        if (modalItems.length === 0) {
                          return (
                            <tr>
                              <td
                                colSpan={4 + (activeDetailExpense.customColumns || []).length}
                                className="py-8 text-center text-gray-400 dark:text-gray-500 italic"
                              >
                                No entries found {showAllModalHistory ? 'in history' : 'for this period'}.{isViewOnlyDetail ? '' : ' Click "+ Add Entry" above to create an entry!'}
                              </td>
                            </tr>
                          );
                        }

                        return modalItems.map((item) => {
                          const isItemEditing =
                            editingItem?.expenseId === activeDetailExpense.id &&
                            editingItem?.itemId === item.id;
                          const isItemDeleting = confirmItemDeleteInModal === item.id;

                          if (isItemDeleting) {
                            return (
                              <tr key={item.id} className="bg-red-50/80 dark:bg-red-950/60">
                                <td
                                  colSpan={4 + (activeDetailExpense.customColumns || []).length}
                                  className="py-2.5 px-4"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-red-800 dark:text-red-200 font-bold text-xs">
                                      Delete entry "{item.item || 'this entry'}"?
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() =>
                                          executeDeleteLineItem(activeDetailExpense.id, item.id)
                                        }
                                        className="px-3 py-1 bg-red-600 text-white rounded-lg font-bold text-xs hover:bg-red-700 cursor-pointer"
                                      >
                                        Delete
                                      </button>
                                      <button
                                        onClick={() => setConfirmItemDeleteInModal(null)}
                                        className="px-3 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          if (isItemEditing) {
                            return (
                              <tr key={item.id} className="bg-indigo-50/50 dark:bg-indigo-950/50">
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <input
                                    type="date"
                                    value={editingItem.date}
                                    onChange={(e) =>
                                      setEditingItem({
                                        ...editingItem,
                                        date: e.target.value,
                                      })
                                    }
                                    className="px-2 py-1 border border-indigo-300 dark:border-indigo-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none"
                                  />
                                </td>
                                <td className="py-2 px-3 min-w-[140px]">
                                  <input
                                    type="text"
                                    value={editingItem.item}
                                    onChange={(e) =>
                                      setEditingItem({
                                        ...editingItem,
                                        item: e.target.value,
                                      })
                                    }
                                    className="w-full px-2 py-1 border border-indigo-300 dark:border-indigo-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none"
                                  />
                                </td>

                                {/* Custom Column Editing Inputs with Spender Selector */}
                                {(activeDetailExpense.customColumns || []).map((col) => {
                                  const isSpenderCol =
                                    col.toLowerCase().includes('spender') ||
                                    col.toLowerCase().includes('paid') ||
                                    col.toLowerCase().includes('payer');
                                  return (
                                    <td key={col} className="py-2 px-3 whitespace-nowrap min-w-[110px]">
                                      <div className="relative flex items-center">
                                        <input
                                          type="text"
                                          placeholder={col}
                                          value={editingItem.customValues[col] || ''}
                                          onChange={(e) =>
                                            setEditingItem({
                                              ...editingItem,
                                              customValues: {
                                                ...editingItem.customValues,
                                                [col]: e.target.value,
                                              },
                                            })
                                          }
                                          className={`w-full px-2 py-1 border border-indigo-300 dark:border-indigo-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none ${
                                            isSpenderCol ? 'pr-7' : ''
                                          }`}
                                        />
                                        {isSpenderCol && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              const rect = e.currentTarget.getBoundingClientRect();
                                              setDailySpenderPicker({
                                                target: 'inline_edit',
                                                column: col,
                                                anchorRect: rect,
                                              });
                                              setDailySpenderSearch('');
                                            }}
                                            className="absolute right-1.5 p-0.5 text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                                            title="Select spender from columns / members"
                                          >
                                            <ChevronDown className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  );
                                })}

                                <td className="py-2 px-3 text-right whitespace-nowrap min-w-[95px]">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={editingItem.amount}
                                    onChange={(e) =>
                                      setEditingItem({
                                        ...editingItem,
                                        amount: e.target.value,
                                      })
                                    }
                                    className="w-20 px-2 py-1 border border-indigo-300 dark:border-indigo-600 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-right focus:outline-none"
                                  />
                                </td>
                                <td className="py-2 px-3 text-right sticky right-0 z-10 bg-indigo-50/95 dark:bg-indigo-950/95 border-l border-indigo-200 dark:border-indigo-800 shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.08)] whitespace-nowrap w-24">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      onClick={handleSaveEditItem}
                                      className="p-1 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-950/40 rounded-lg cursor-pointer"
                                      title="Save detail"
                                    >
                                      <Check className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => setEditingItem(null)}
                                      className="p-1 text-gray-400 dark:text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg cursor-pointer"
                                      title="Cancel"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={item.id} className="hover:bg-gray-50/80 dark:hover:bg-gray-700/50 transition-colors group/row">
                              <td className="py-3 px-3 text-gray-600 dark:text-gray-400 font-normal whitespace-nowrap">
                                {item.date ? format(parseISO(item.date), 'dd MMM yyyy') : '-'}
                              </td>
                              <td className="py-3 px-3 font-semibold text-gray-800 dark:text-gray-200 min-w-[140px]">
                                {item.item}
                              </td>

                              {/* Dynamic Custom Column Values */}
                              {(activeDetailExpense.customColumns || []).map((col) => {
                                const isSpenderCol =
                                  col.toLowerCase().includes('spender') ||
                                  col.toLowerCase().includes('paid') ||
                                  col.toLowerCase().includes('payer');
                                const val = item.customValues?.[col] || '';
                                return (
                                  <td key={col} className="py-3 px-3 text-gray-700 dark:text-gray-300 whitespace-nowrap min-w-[110px]">
                                    {isSpenderCol && val ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                                        {val}
                                      </span>
                                    ) : (
                                      val || '-'
                                    )}
                                  </td>
                                );
                              })}

                              <td className="py-3 px-3 text-right font-bold text-gray-900 dark:text-gray-100 whitespace-nowrap min-w-[100px]">
                                ₹{item.amount.toFixed(2)}
                              </td>
                              <td className="py-3 px-3 text-right sticky right-0 z-10 bg-white dark:bg-gray-800 group-hover/row:bg-gray-50 dark:group-hover/row:bg-gray-750 border-l border-gray-100 dark:border-gray-700 shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.08)] whitespace-nowrap w-24">
                                <div className="flex items-center justify-end gap-1.5 opacity-60 hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() =>
                                      setEditingItem({
                                        expenseId: activeDetailExpense.id,
                                        itemId: item.id,
                                        date: item.date,
                                        item: item.item,
                                        amount: item.amount.toString(),
                                        customValues: item.customValues || {},
                                      })
                                    }
                                    className="p-1 text-gray-400 dark:text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-md cursor-pointer"
                                    title="Edit entry"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setConfirmItemDeleteInModal(item.id)}
                                    className="p-1 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer: Total Spent / Total Credit + Done Button */}
            <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 truncate">
                  {activeDetailExpense.description} {isCreditMode ? 'Total Credit' : 'Total Spent'}:
                </span>
                <span className={`text-base sm:text-lg font-extrabold ${isCreditMode ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                  ₹{getExpenseTotal(activeDetailExpense).toFixed(2)}
                </span>
              </div>
              <button
                type="button"
                onClick={closeDetailModal}
                className={`flex items-center gap-1.5 px-4 py-2 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer flex-shrink-0 ${
                  isCreditMode
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {isViewOnlyDetail ? (
                  <>
                    <X className="w-4 h-4" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Done</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Quick Add Entry Modal (without opening full details table) */}
      {quickAddOnlyExpense && (
        <div
          onClick={() => setQuickAddOnlyExpenseId(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cursor-default bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="px-4 py-3.5 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-gray-900 dark:to-gray-850 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-white dark:bg-gray-800 border border-indigo-100 dark:border-gray-700 flex items-center justify-center text-base shadow-2xs flex-shrink-0">
                  {quickAddOnlyExpense.icon || '🍔'}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Quick Add Entry
                  </p>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                    {quickAddOnlyExpense.description}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddOnlyExpenseId(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-white/70 dark:hover:bg-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4">
              {renderAddEntryFormFields(
                quickAddOnlyExpense,
                () => setQuickAddOnlyExpenseId(null),
                true
              )}
            </div>
          </div>
        </div>
      )}

      {/* Daily Expense Spender Picker Dropdown Popover */}
      {(() => {
        const spenderPickerExpense = activeDetailExpense || quickAddOnlyExpense;
        if (!dailySpenderPicker || !spenderPickerExpense) return null;

        const candidates = getDailySpenderCandidates(spenderPickerExpense);
        const searchLower = dailySpenderSearch.trim().toLowerCase();
        const filtered = searchLower
          ? candidates.filter((c) => c.toLowerCase().includes(searchLower))
          : candidates;
        const isExactMatch = candidates.some((c) => c.toLowerCase() === searchLower);

        return createPortal(
          <>
            <div
              className="fixed inset-0 z-[9998]"
              onClick={() => {
                setDailySpenderPicker(null);
                setDailySpenderSearch('');
              }}
            />
            <div
              ref={dailySpenderPickerRef}
              style={getFloatingPopoverStyle(dailySpenderPicker.anchorRect, 230)}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[9999] bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 p-2.5 text-left w-[230px] animate-in fade-in duration-100"
            >
              <div className="flex items-center gap-1.5 px-2 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg mb-2">
                <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Search or add spender..."
                  value={dailySpenderSearch}
                  onChange={(e) => setDailySpenderSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && dailySpenderSearch.trim()) {
                      handleSelectDailySpender(
                        spenderPickerExpense.id,
                        dailySpenderPicker.target,
                        dailySpenderPicker.column,
                        dailySpenderSearch.trim()
                      );
                    }
                  }}
                  autoFocus
                  className="w-full text-xs bg-transparent text-gray-800 dark:text-gray-200 focus:outline-none"
                />
                {dailySpenderSearch && (
                  <button
                    type="button"
                    onClick={() => setDailySpenderSearch('')}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Add new spender button if typed string is new */}
              {dailySpenderSearch.trim() && !isExactMatch && (
                <button
                  type="button"
                  onClick={() =>
                    handleSelectDailySpender(
                      spenderPickerExpense.id,
                      dailySpenderPicker.target,
                      dailySpenderPicker.column,
                      dailySpenderSearch.trim()
                    )
                  }
                  className="w-full text-left px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-lg flex items-center gap-1.5 mb-1 transition-colors cursor-pointer border border-dashed border-indigo-200 dark:border-indigo-800"
                >
                  <Plus className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">Add "{dailySpenderSearch.trim()}"</span>
                </button>
              )}

              <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
                {filtered.length === 0 && !dailySpenderSearch.trim() && (
                  <p className="text-[11px] text-gray-400 text-center py-2 italic">
                    No columns or spenders found
                  </p>
                )}
                {filtered.map((candidate) => (
                  <button
                    key={candidate}
                    type="button"
                    onClick={() =>
                      handleSelectDailySpender(
                        spenderPickerExpense.id,
                        dailySpenderPicker.target,
                        dailySpenderPicker.column,
                        candidate
                      )
                    }
                    className="w-full text-left px-2.5 py-1.5 text-xs text-gray-700 dark:text-gray-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-lg transition-colors cursor-pointer font-medium truncate flex items-center justify-between"
                  >
                    <span>{candidate}</span>
                  </button>
                ))}
              </div>

              <div className="pt-2 mt-1 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectDailySpender(
                      spenderPickerExpense.id,
                      dailySpenderPicker.target,
                      dailySpenderPicker.column,
                      ''
                    )
                  }
                  className="w-full text-center text-xs text-gray-400 hover:text-red-500 py-1 cursor-pointer transition-colors"
                >
                  Clear Spender
                </button>
              </div>
            </div>
          </>,
          document.body
        );
      })()}

      {/* Saved History Modal (Filtered list with Edit & Delete syncing back to category cards) */}
      {showSavedHistoryModal && (
        <div
          className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowSavedHistoryModal(false);
              setHistoryEditingItem(null);
              setHistoryConfirmDeleteKey(null);
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isCreditMode
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                      : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  <History className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-gray-900 dark:text-gray-100 truncate">
                    {isCreditMode ? 'Saved Credit History' : 'Saved Expense History'}
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    {activePeriodLabel} •{' '}
                    {selectedCategories.length > 0 ? selectedCategories.join(', ') : 'All Categories'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowSavedHistoryModal(false);
                  setHistoryEditingItem(null);
                  setHistoryConfirmDeleteKey(null);
                }}
                className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors cursor-pointer shrink-0"
                aria-label="Close history"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="px-4 sm:px-5 py-2.5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search saved items, category, or date..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
              <div className="flex items-center gap-2 text-xs shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-300">
                  {displayedHistoryEntries.length}{' '}
                  {displayedHistoryEntries.length === 1 ? 'item' : 'items'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-extrabold border ${
                    isCreditMode
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800'
                  }`}
                >
                  Total: ₹
                  {displayedHistoryEntries
                    .reduce((sum, e) => sum + e.amount, 0)
                    .toFixed(2)}
                </span>
              </div>
            </div>

            {/* Saved History Entries List */}
            <div className="flex-1 overflow-y-auto touch-scroll p-3 sm:p-5 space-y-2.5">
              {displayedHistoryEntries.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <History className="w-9 h-9 text-gray-300 dark:text-gray-600 mx-auto" />
                  <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                    No saved entries match the selected filters
                  </p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">
                    Try changing the period, category filter, or search text.
                  </p>
                </div>
              ) : (
                displayedHistoryEntries.map((entry) => {
                  const isEditing =
                    historyEditingItem?.expenseId === entry.expenseId &&
                    historyEditingItem?.itemId === entry.itemId;
                  const isConfirmingDelete = historyConfirmDeleteKey === entry.key;

                  if (isEditing && historyEditingItem) {
                    return (
                      <div
                        key={entry.key}
                        className="p-3 sm:p-3.5 rounded-2xl border-2 border-indigo-400 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                            <span>{entry.cardIcon}</span>
                            <span>{entry.cardTitle}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/70">
                              {entry.category}
                            </span>
                          </span>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400">
                            Editing entry
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="date"
                            value={historyEditingItem.date}
                            onChange={(e) =>
                              setHistoryEditingItem({
                                ...historyEditingItem,
                                date: e.target.value,
                              })
                            }
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-600 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none"
                          />
                          <input
                            type="text"
                            value={historyEditingItem.item}
                            onChange={(e) =>
                              setHistoryEditingItem({
                                ...historyEditingItem,
                                item: e.target.value,
                              })
                            }
                            placeholder="Saved item detail"
                            className="sm:col-span-6 px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-600 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={historyEditingItem.amount}
                            onChange={(e) =>
                              setHistoryEditingItem({
                                ...historyEditingItem,
                                amount: e.target.value,
                              })
                            }
                            placeholder="Amount"
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-600 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white text-right font-semibold focus:outline-none"
                          />
                        </div>

                        {entry.customColumns.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {entry.customColumns.map((col) => (
                              <input
                                key={col}
                                type="text"
                                placeholder={col}
                                value={historyEditingItem.customValues[col] || ''}
                                onChange={(e) =>
                                  setHistoryEditingItem({
                                    ...historyEditingItem,
                                    customValues: {
                                      ...historyEditingItem.customValues,
                                      [col]: e.target.value,
                                    },
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white focus:outline-none"
                              />
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setHistoryEditingItem(null)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveHistoryEditItem}
                            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={entry.key}
                      className="p-3 sm:p-3.5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/60 hover:border-indigo-200 dark:hover:border-indigo-800 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm">{entry.cardIcon}</span>
                          <span className="text-xs font-bold text-gray-900 dark:text-gray-100">
                            {entry.cardTitle}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                            {entry.category}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-200 break-words">
                          {entry.itemText}
                        </p>

                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>
                              {entry.date ? format(parseISO(entry.date), 'dd MMM yyyy') : '-'}
                            </span>
                          </span>
                          {entry.timeLabel !== '—' && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>{entry.timeLabel}</span>
                            </span>
                          )}
                          {entry.customColumns.map((col) => {
                            const val = entry.customValues[col];
                            if (!val) return null;
                            return (
                              <span
                                key={col}
                                className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[10px] text-gray-600 dark:text-gray-300"
                              >
                                {col}: {val}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-gray-800">
                        <span
                          className={`text-sm font-extrabold ${
                            isCreditMode
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          ₹{entry.amount.toFixed(2)}
                        </span>

                        {!isReadOnly && (
                          <div className="flex items-center gap-1">
                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    executeDeleteLineItem(entry.expenseId, entry.itemId);
                                    setHistoryConfirmDeleteKey(null);
                                  }}
                                  className="text-[10px] font-bold text-red-600 dark:text-red-300 cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHistoryConfirmDeleteKey(null)}
                                  className="text-[10px] text-gray-500 dark:text-gray-400 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHistoryConfirmDeleteKey(null);
                                    setHistoryEditingItem({
                                      expenseId: entry.expenseId,
                                      itemId: entry.itemId,
                                      date: entry.date,
                                      item: entry.itemText,
                                      amount: entry.amount.toString(),
                                      customValues: { ...entry.customValues },
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                                  title="Edit entry"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHistoryEditingItem(null);
                                    setHistoryConfirmDeleteKey(entry.key);
                                  }}
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                                  title="Delete entry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 border-t border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                Edits and deletions automatically update category totals.
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowSavedHistoryModal(false);
                  setHistoryEditingItem(null);
                  setHistoryConfirmDeleteKey(null);
                }}
                className="px-4 py-1.5 rounded-xl bg-gray-200/80 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-xs font-bold text-gray-800 dark:text-gray-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full PDF Report Document Preview & Download Modal */}
      {showPdfPreviewModal && (
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-md flex flex-col items-center justify-start p-3 sm:p-4 overflow-y-auto">
          {/* Action Control Bar */}
          <div className="w-full max-w-4xl bg-gray-900 text-white rounded-2xl p-3.5 sm:p-4 mb-4 flex flex-wrap items-center justify-between gap-3 shadow-2xl sticky top-2 z-50">
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm ${isCreditMode ? 'bg-emerald-600' : 'bg-indigo-600'}`}>
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">
                  {isCreditMode ? 'Credit PDF Report Preview' : 'Expense PDF Report Preview'}
                </h3>
                <span className="text-xs text-gray-400">
                  {activePeriodLabel} • {isCreditMode ? 'Report Credit Cards' : 'Report Expense Cards'} &amp; Detailed Details
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 ml-auto">
              <button
                onClick={handleDownloadPdf}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer ${
                  isCreditMode ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
              <button
                onClick={() => setShowPdfPreviewModal(false)}
                className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Printable Report Document Container */}
          <div className="w-full max-w-4xl bg-white rounded-2xl border border-gray-200 p-4 sm:p-8 shadow-2xl space-y-6 sm:space-y-8 text-gray-900">
            {/* Report Header Above Content: Export Date (Left) | Track My Day (Center) | User Name & Logo (Right) */}
            <div className={`border-b-2 pb-4 sm:pb-5 grid grid-cols-1 sm:grid-cols-3 items-center gap-4 ${isCreditMode ? 'border-emerald-600' : 'border-indigo-600'}`}>
              {/* Left: Date of Report Export */}
              <div className="text-left">
                <span className="text-[10px] text-gray-400 block font-bold uppercase tracking-wider">
                  Date of Export
                </span>
                <span className="text-xs sm:text-sm font-bold text-gray-800 block mt-0.5">
                  {format(new Date(), 'dd MMM yyyy, h:mm a')}
                </span>
                <span className={`text-[11px] font-semibold block mt-0.5 ${isCreditMode ? 'text-emerald-600' : 'text-indigo-600'}`}>
                  {activePeriodLabel}
                </span>
              </div>

              {/* Center: Track My Day */}
              <div className="text-left sm:text-center">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-indigo-950">
                  Track My Day
                </h1>
                <span className={`inline-block text-xs font-bold mt-0.5 ${isCreditMode ? 'text-emerald-600' : 'text-indigo-600'}`}>
                  {isCreditMode ? 'Credit Report' : 'Daily Expense Report'}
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

            {/* SECTION 1: Report Expense / Credit Cards */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className={`p-4 rounded-xl text-center border ${isCreditMode ? 'bg-emerald-50/70 border-emerald-100' : 'bg-indigo-50/70 border-indigo-100'}`}>
                  <span className="text-xs text-gray-500 font-bold uppercase block">
                    {isCreditMode ? 'Total Credit' : 'Total Expense'}
                  </span>
                  <span className={`text-2xl font-black mt-1 block ${isCreditMode ? 'text-emerald-600' : 'text-indigo-600'}`}>
                    ₹{totalSpentAll.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-center">
                  <span className="text-xs text-gray-500 font-bold uppercase block">
                    {isCreditMode ? 'Report Credit Cards' : 'Report Expense Cards'}
                  </span>
                  <span className="text-2xl font-black text-slate-800 mt-1 block">
                    {filteredExpenses.length}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-center">
                  <span className="text-xs text-gray-500 font-bold uppercase block">Total Entries</span>
                  <span className="text-2xl font-black text-slate-800 mt-1 block">
                    {filteredExpenses.reduce((sum, exp) => sum + getExpenseFilteredItems(exp).length, 0)}
                  </span>
                </div>
              </div>

              <h2 className="text-sm font-extrabold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-200 pb-2 pt-1">
                <PieChart className={`w-4 h-4 ${isCreditMode ? 'text-emerald-600' : 'text-indigo-600'}`} />
                <span>{isCreditMode ? '1. Report Credit Cards' : '1. Report Expense Cards'}</span>
              </h2>

              {/* Report Cards Summary Table */}
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-100 text-gray-600 font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-4">Card Name</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4 text-center">Entries</th>
                      <th className="py-2.5 px-4 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-gray-400 italic">
                          {isCreditMode
                            ? 'No credit cards recorded for this period.'
                            : 'No expense cards recorded for this period.'}
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((exp) => {
                        const cardItems = getExpenseFilteredItems(exp);
                        const cardTotal = getExpenseTotal(exp);
                        return (
                          <tr key={exp.id}>
                            <td className="py-2 px-4 font-semibold text-gray-800">
                              <span className="mr-1.5">{exp.icon || (isCreditMode ? '💰' : '🍔')}</span>
                              {exp.description}
                            </td>
                            <td className="py-2 px-4 text-gray-600">{exp.category || 'General'}</td>
                            <td className="py-2 px-4 text-center text-gray-500">{cardItems.length}</td>
                            <td className="py-2 px-4 text-right font-bold text-gray-900">
                              ₹{cardTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {filteredExpenses.length > 0 && (
                    <tfoot className={`font-bold ${isCreditMode ? 'bg-emerald-50/70 text-emerald-900' : 'bg-indigo-50/70 text-indigo-950'}`}>
                      <tr>
                        <td className="py-2.5 px-4" colSpan={2}>Total</td>
                        <td className="py-2.5 px-4 text-center">
                          {filteredExpenses.reduce((sum, exp) => sum + getExpenseFilteredItems(exp).length, 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          ₹{totalSpentAll.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* SECTION 2: Detailed Details */}
            <div className="space-y-5">
              <h2 className="text-sm font-extrabold text-gray-800 uppercase tracking-wider flex items-center gap-2 border-b border-gray-200 pb-2">
                {isCreditMode ? (
                  <Wallet className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Receipt className="w-4 h-4 text-indigo-600" />
                )}
                <span>2. Detailed Details</span>
              </h2>

              {filteredExpenses.length === 0 ? (
                <p className="text-xs text-gray-400 italic text-center py-4">
                  {isCreditMode
                    ? 'No credit cards recorded for this period.'
                    : 'No expense cards recorded for this period.'}
                </p>
              ) : (
                filteredExpenses.map((exp) => {
                  const cardSortOrder = getCategorySortOrder(exp.id);
                  const items = sortExpenseItems(getExpenseFilteredItems(exp), cardSortOrder);
                  const cardTotal = getExpenseTotal(exp);

                  return (
                    <div key={exp.id} className="border border-gray-200 rounded-xl overflow-hidden space-y-2 p-4 page-break-inside-avoid">
                      {/* Card Header */}
                      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{exp.icon || '🍔'}</span>
                          <h3 className="font-bold text-sm text-gray-900">{exp.description}</h3>
                          <span className="text-xs text-gray-400">({items.length} entries)</span>
                        </div>
                        <span className="text-sm font-extrabold text-indigo-600">
                          ₹{cardTotal.toFixed(2)}
                        </span>
                      </div>

                      {/* Itemized Table */}
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 text-gray-400 font-semibold uppercase">
                            <th className="py-1.5 px-2">
                              <button
                                type="button"
                                onClick={() => toggleCategoryDateSortOrder(exp.id)}
                                className="flex items-center gap-1 hover:text-indigo-600 transition-colors cursor-pointer select-none"
                                title={`Date Order: ${cardSortOrder === 'desc' ? 'Descending (Click to sort Ascending)' : 'Ascending (Click to sort Descending)'}`}
                              >
                                <span>Date</span>
                                {cardSortOrder === 'desc' ? (
                                  <ArrowDown className="w-3 h-3 text-indigo-600" />
                                ) : (
                                  <ArrowUp className="w-3 h-3 text-indigo-600" />
                                )}
                              </button>
                            </th>
                            <th className="py-1.5 px-2">Detail</th>
                            {(exp.customColumns || []).map((col) => (
                              <th key={col} className="py-1.5 px-2">
                                {col}
                              </th>
                            ))}
                            <th className="py-1.5 px-2 text-right">Amount (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={3 + (exp.customColumns || []).length}
                                className="py-3 text-center text-gray-400 italic"
                              >
                                No entries recorded
                              </td>
                            </tr>
                          ) : (
                            items.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2 px-2 text-gray-500">
                                  {item.date ? format(parseISO(item.date), 'dd MMM yyyy') : '-'}
                                </td>
                                <td className="py-2 px-2 font-semibold text-gray-800">
                                  {item.item}
                                </td>
                                {(exp.customColumns || []).map((col) => (
                                  <td key={col} className="py-2 px-2 text-gray-600">
                                    {item.customValues?.[col] || '-'}
                                  </td>
                                ))}
                                <td className="py-2 px-2 text-right font-bold text-gray-900">
                                  ₹{item.amount.toFixed(2)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-200 pt-4 text-center text-[11px] text-gray-400">
              End of TrackMyDay {isCreditMode ? 'Credit' : 'Expenditure'} Report • Generated on {format(new Date(), 'dd MMM yyyy HH:mm')}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Card with Title, Icon (Emoji Picker) - Common for Debit & Credit */}
      {showAddModal && (
        <div className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white dark:bg-gray-850 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className={`px-5 py-3.5 sm:px-6 sm:py-4 border-b border-gray-100 dark:border-gray-750 flex items-center justify-between ${
              isCreditMode
                ? 'bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-gray-800 dark:to-gray-850'
                : 'bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-gray-800 dark:to-gray-850'
            }`}>
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shadow-sm ${
                  isCreditMode ? 'bg-emerald-600' : 'bg-indigo-600'
                }`}>
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                  {isCreditMode ? 'Add New Credit Card' : 'Add New Expense Card'}
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-200/50 dark:hover:bg-gray-750 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Content */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {/* Title / Item Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Title / Item Name
                </label>
                <input
                  type="text"
                  placeholder={
                    isCreditMode
                      ? 'e.g. Salary, Freelance, Refund, Bonus...'
                      : 'e.g. Groceries, Rent, Gym, Travel, Food...'
                  }
                  value={newDescription}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newDescription.trim() && !isDuplicateTitle) {
                      handleCreateExpense();
                    }
                  }}
                  autoFocus
                  className={`w-full px-3.5 py-2.5 sm:py-2 text-sm border rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 transition-all ${
                    isDuplicateTitle
                      ? 'border-red-400 dark:border-red-500 focus:ring-red-400'
                      : 'border-gray-300 dark:border-gray-600 focus:ring-indigo-500'
                  }`}
                />
                {isDuplicateTitle ? (
                  <p className="text-xs text-red-500 dark:text-red-400 mt-1.5 flex items-center gap-1 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    A {isCreditMode ? 'credit' : 'expense'} card with this title already exists. Please choose a different title.
                  </p>
                ) : (
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                    Add a unique title for your new {isCreditMode ? 'credit' : 'expense'} category.
                  </p>
                )}
              </div>

              {/* Emoji Icon Picker */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1 flex items-center justify-between">
                  <span>Icon / Emoji</span>
                  <span className="text-gray-400 dark:text-gray-500 font-normal text-[11px]">Selected: {selectedIcon}</span>
                </label>

                {/* Category tabs */}
                <div className="flex items-center gap-1 border-b border-gray-200 dark:border-gray-700 mb-2 overflow-x-auto pb-1 no-scrollbar touch-scroll">
                  {EMOJI_CATEGORIES.map((cat, idx) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setActiveEmojiTab(idx)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                        activeEmojiTab === idx
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-gray-100 dark:bg-gray-750 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>

                {/* Emoji Grid */}
                <div className="grid grid-cols-6 sm:grid-cols-7 gap-1.5 p-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl">
                  {EMOJI_CATEGORIES[activeEmojiTab].emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setSelectedIcon(emoji)}
                      className={`h-9 text-lg rounded-lg flex items-center justify-center transition-transform hover:scale-125 cursor-pointer ${
                        selectedIcon === emoji
                          ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-400'
                          : 'hover:bg-white dark:hover:bg-gray-800'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-t border-gray-100 dark:border-gray-750 bg-gray-50 dark:bg-gray-900 flex items-center justify-end gap-3 flex-shrink-0">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white rounded-xl hover:bg-gray-200/60 dark:hover:bg-gray-750 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateExpense}
                disabled={!newDescription.trim() || isDuplicateTitle}
                className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                  isCreditMode ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {isCreditMode ? 'Save Credit Card' : 'Save Expense Card'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Confirmation Dialog for Outer Deletions */}
      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
    </div>
  );
}
