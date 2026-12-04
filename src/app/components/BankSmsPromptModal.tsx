import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Check,
  ArrowUpRight,
  ArrowDownLeft,
  MessageSquareText,
  CreditCard,
  Plus,
  Loader2,
  Calendar,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { supabase } from '../../lib/supabaseClient';
import { ParsedBankSms } from '../utils/bankSmsParser';
import type { Expense, ExpenseItem } from './Expenditure';

export interface QueuedBankSmsAlert extends ParsedBankSms {
  queueId?: string;
}

interface BankSmsPromptModalProps {
  alert: QueuedBankSmsAlert;
  remainingCount: number;
  userId: string;
  activePerson?: 'partner1' | 'partner2' | 'both';
  onResolved: (queueId?: string, action?: 'saved' | 'dismissed') => void;
  onCloseAll: () => void;
}

export default function BankSmsPromptModal({
  alert,
  remainingCount,
  userId,
  activePerson = 'partner1',
  onResolved,
  onCloseAll,
}: BankSmsPromptModalProps) {
  const isCredit = alert.txType === 'credit';
  const dataKey = isCredit ? 'credits' : 'expenses';
  const categoryKey = isCredit ? 'credits_custom_categories' : 'expenses_custom_categories';

  const [step, setStep] = useState<'ask' | 'select_card'>('ask');
  const [detailText, setDetailText] = useState<string>(alert.merchant || 'Bank Transaction');
  const [txDate, setTxDate] = useState<string>(alert.txDate);

  const [cards, setCards] = useState<Expense[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showNewCardInput, setShowNewCardInput] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset modal state whenever the active SMS alert changes
  useEffect(() => {
    setStep('ask');
    setDetailText(alert.merchant || 'Bank Transaction');
    setTxDate(alert.txDate);
    setSelectedCardId(null);
    setShowNewCardInput(false);
    setNewCardTitle('');
    setErrorMsg(null);
  }, [alert]);

  // Load cards when user answers "Yes" (or preload immediately)
  useEffect(() => {
    if (!userId) return;
    let mounted = true;
    setLoadingCards(true);

    supabase
      .from('user_data')
      .select('data_value')
      .eq('user_id', userId)
      .eq('data_key', dataKey)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (!error && Array.isArray(data?.data_value)) {
          const list = (data.data_value as Expense[]).filter(
            (e) => !e.person || e.person === activePerson
          );
          setCards(list);
          // Auto-highlight card if title matches merchant keyword
          const lowerMerchant = (alert.merchant || '').toLowerCase();
          if (lowerMerchant) {
            const matched = list.find(
              (c) =>
                lowerMerchant.includes(c.description.toLowerCase()) ||
                c.description.toLowerCase().includes(lowerMerchant)
            );
            if (matched) setSelectedCardId(matched.id);
          }
        } else {
          setCards([]);
        }
        setLoadingCards(false);
      });

    return () => {
      mounted = false;
    };
  }, [userId, dataKey, activePerson, alert.merchant]);

  const sortedCards = useMemo(() => cards, [cards]);

  const handleDismiss = async () => {
    setSaving(true);
    try {
      if (alert.queueId) {
        await supabase
          .from('bank_sms_queue')
          .update({
            status: 'dismissed',
            resolved_at: new Date().toISOString(),
          })
          .eq('id', alert.queueId)
          .eq('user_id', userId);
      }
      onResolved(alert.queueId, 'dismissed');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSave = async () => {
    setErrorMsg(null);
    const trimmedNewTitle = newCardTitle.trim();
    if (!selectedCardId && !trimmedNewTitle) {
      setErrorMsg(
        `Please select a ${isCredit ? 'credit' : 'debit expense'} card or create a new card.`
      );
      return;
    }

    setSaving(true);
    try {
      // Fetch latest full list from Supabase so no concurrent card changes are lost
      const { data: existingRow } = await supabase
        .from('user_data')
        .select('data_value')
        .eq('user_id', userId)
        .eq('data_key', dataKey)
        .maybeSingle();

      const fullList: Expense[] = Array.isArray(existingRow?.data_value)
        ? [...(existingRow.data_value as Expense[])]
        : [];

      const newItem: ExpenseItem = {
        id: `${Date.now()}`,
        date: txDate || alert.txDate,
        item: detailText.trim() || alert.merchant || 'Bank Transaction',
        amount: alert.amount,
        customValues: {},
      };

      let savedCardId = selectedCardId || '';
      let savedCardName = '';
      let updatedList: Expense[];

      if (trimmedNewTitle) {
        const newCardId = `${Date.now()}_card`;
        savedCardId = newCardId;
        savedCardName = trimmedNewTitle;
        const createdCard: Expense = {
          id: newCardId,
          description: trimmedNewTitle,
          amount: newItem.amount,
          category: trimmedNewTitle,
          person: activePerson,
          date: newItem.date,
          icon: isCredit ? '💰' : '💵',
          items: [newItem],
          customColumns: [],
          updatedAt: new Date().toISOString(),
        };
        updatedList = [createdCard, ...fullList];

        // Also register category name if not present yet
        const { data: catRow } = await supabase
          .from('user_data')
          .select('data_value')
          .eq('user_id', userId)
          .eq('data_key', categoryKey)
          .maybeSingle();
        if (Array.isArray(catRow?.data_value) && !catRow.data_value.includes(trimmedNewTitle)) {
          const updatedCats = [...(catRow.data_value as string[]), trimmedNewTitle];
          await supabase.from('user_data').upsert(
            {
              user_id: userId,
              data_key: categoryKey,
              data_value: updatedCats,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,data_key' }
          );
          window.dispatchEvent(
            new CustomEvent('tmd:external-data-updated', {
              detail: { key: categoryKey, data: updatedCats },
            })
          );
        }
      } else {
        let found = false;
        updatedList = fullList.map((card) => {
          if (card.id !== selectedCardId) return card;
          found = true;
          savedCardName = card.description;
          const nextItems = [newItem, ...(card.items || [])].sort((a, b) =>
            (b.date || '').localeCompare(a.date || '')
          );
          const nextTotal = nextItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
          return {
            ...card,
            amount: nextTotal,
            items: nextItems,
            updatedAt: new Date().toISOString(),
          };
        });
        if (!found) {
          setErrorMsg('Selected card was not found. Please pick another card.');
          setSaving(false);
          return;
        }
      }

      const { error: upsertErr } = await supabase.from('user_data').upsert(
        {
          user_id: userId,
          data_key: dataKey,
          data_value: updatedList,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,data_key' }
      );

      if (upsertErr) {
        setErrorMsg(upsertErr.message);
        setSaving(false);
        return;
      }

      // Sync mounted Expenditure & Home Quick View immediately
      window.dispatchEvent(
        new CustomEvent('tmd:external-data-updated', {
          detail: { key: dataKey, data: updatedList },
        })
      );
      window.dispatchEvent(new CustomEvent('tmd:data-saved', { detail: { key: dataKey } }));

      if (alert.queueId) {
        await supabase
          .from('bank_sms_queue')
          .update({
            status: 'saved',
            saved_card_id: savedCardId,
            saved_card_name: savedCardName,
            resolved_at: new Date().toISOString(),
          })
          .eq('id', alert.queueId)
          .eq('user_id', userId);
      }

      onResolved(alert.queueId, 'saved');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  let formattedDateLabel = txDate;
  try {
    formattedDateLabel = format(parseISO(txDate), 'dd MMM yyyy');
  } catch {
    formattedDateLabel = txDate;
  }

  return (
    <div
      className="fixed inset-0 z-[10020] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCloseAll();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-gray-800 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden max-h-[92vh] flex flex-col animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        {/* Top Bar */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between ${
            isCredit
              ? 'bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/50 dark:to-gray-800'
              : 'bg-gradient-to-r from-rose-50 to-indigo-50 dark:from-rose-950/40 dark:to-gray-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm flex-shrink-0 ${
                isCredit ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            >
              {isCredit ? (
                <ArrowDownLeft className="w-5 h-5" />
              ) : (
                <ArrowUpRight className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-gray-100">
                  Bank SMS Detected
                </span>
                <span
                  className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                    isCredit
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                  }`}
                >
                  {isCredit ? 'Credited' : 'Debited'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                {alert.sender || 'Bank Alert'}
                {alert.accountLast4 ? ` • A/c ${alert.accountLast4}` : ''}
                {remainingCount > 1 ? ` • 1 of ${remainingCount} pending` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseAll}
            disabled={saving}
            className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-lg hover:bg-white/60 dark:hover:bg-gray-700 cursor-pointer"
            aria-label="Close popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Detected Amount & Transaction Summary Card */}
          <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200/80 dark:border-gray-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  {isCredit ? 'Amount Credited' : 'Amount Debited'}
                </span>
                <span
                  className={`text-2xl sm:text-3xl font-black tracking-tight ${
                    isCredit
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  ₹{alert.amount.toFixed(2)}
                </span>
              </div>
              <div className="text-right text-xs text-gray-500 dark:text-gray-400">
                <div className="inline-flex items-center gap-1 font-semibold text-gray-700 dark:text-gray-300">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{formattedDateLabel}</span>
                </div>
                {alert.txTime && <div className="text-[11px]">{alert.txTime}</div>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                  Detail / Merchant
                </label>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={detailText}
                    onChange={(e) => setDetailText(e.target.value)}
                    placeholder="e.g. Fruitshop"
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                  Transaction Date
                </label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
            </div>
          </div>

          {/* Step 1: Yes / No Prompt */}
          {step === 'ask' && (
            <div className="space-y-3 text-center pt-1">
              <div className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                <MessageSquareText className="w-3.5 h-3.5 text-indigo-500" />
                <span>
                  Save this transaction to your{' '}
                  <strong className="text-gray-800 dark:text-gray-200">
                    {isCredit ? 'Credit Card' : 'Debit Expense Card'}
                  </strong>
                  ?
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleDismiss}
                  disabled={saving}
                  className="py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-700/70 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setStep('select_card')}
                  disabled={saving}
                  className={`py-3 rounded-xl text-white text-sm font-bold shadow-md transition-colors cursor-pointer disabled:opacity-60 ${
                    isCredit
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  Yes, Choose Card
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Show All Expense / Credit Card Titles + Confirm */}
          {step === 'select_card' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-indigo-500" />
                  <span>
                    Select {isCredit ? 'Credit Card' : 'Expense Card'} ({sortedCards.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewCardInput((v) => !v);
                    if (!showNewCardInput) setSelectedCardId(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showNewCardInput ? 'Pick Existing' : 'New Card'}</span>
                </button>
              </div>

              {showNewCardInput ? (
                <input
                  type="text"
                  value={newCardTitle}
                  onChange={(e) => setNewCardTitle(e.target.value)}
                  placeholder={isCredit ? 'e.g. Salary, UPI Refunds...' : 'e.g. Fruitshop, Food...'}
                  autoFocus
                  className="w-full px-3 py-2.5 text-sm border border-indigo-300 dark:border-indigo-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              ) : loadingCards ? (
                <div className="py-6 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading cards...</span>
                </div>
              ) : sortedCards.length === 0 ? (
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900 text-center text-xs text-gray-500 space-y-2">
                  <p>No {isCredit ? 'credit' : 'debit expense'} cards found yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowNewCardInput(true)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-xs cursor-pointer"
                  >
                    + Create First Card
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-0.5">
                  {sortedCards.map((card) => {
                    const selected = selectedCardId === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setSelectedCardId(card.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-w-0 ${
                          selected
                            ? isCredit
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 ring-2 ring-emerald-400/50'
                              : 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 ring-2 ring-indigo-400/50'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-indigo-300'
                        }`}
                      >
                        <span className="text-lg flex-shrink-0">
                          {card.icon || (isCredit ? '💰' : '💵')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                            {card.description}
                          </div>
                          <div className="text-[10px] text-gray-400">
                            {(card.items || []).length} entries
                          </div>
                        </div>
                        {selected && (
                          <Check
                            className={`w-4 h-4 flex-shrink-0 ${
                              isCredit ? 'text-emerald-600' : 'text-indigo-600'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('ask')}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold hover:bg-gray-200 dark:hover:bg-gray-600 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSave}
                  disabled={saving || (!selectedCardId && !newCardTitle.trim())}
                  className={`flex-1 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    isCredit
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>Confirm &amp; Close</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
