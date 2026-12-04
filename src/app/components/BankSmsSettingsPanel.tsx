import { useState, useEffect, useCallback } from 'react';
import {
  MessageSquareText,
  Copy,
  Check,
  RefreshCw,
  Send,
  Smartphone,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { parseBankTransactionSms } from '../utils/bankSmsParser';
import type { QueuedBankSmsAlert } from './BankSmsPromptModal';

interface BankSmsSettingsPanelProps {
  userId: string;
}

const SAMPLE_DEBIT_SMS = `INR 60.00 debited
A/c no. XX6159
04-12-26, 06:37:15
UPI/P2A/953204379766/RAJENDRAN .
Not you? SMS BLOCKUPI Cust ID to 919951860002
Axis Bank`;

const SAMPLE_CREDIT_SMS = `INR 14000.00 credited
A/c no. XX6159
03-12-26, 13:53:54 IST
UPI/P2A/633767346848/KONAR SAN/HDFC/UPI - Axis Bank`;

function generateRandomSyncToken(): string {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `tmd_sms_${hex}`;
}

export default function BankSmsSettingsPanel({ userId }: BankSmsSettingsPanelProps) {
  const [syncToken, setSyncToken] = useState<string>('');
  const [loadingToken, setLoadingToken] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [manualSms, setManualSms] = useState('');
  const [manualSender, setManualSender] = useState('AD-AXISBK-S');
  const [parseError, setParseError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const webhookUrl = `${origin}/api/bank-sms`;

  const loadOrCreateToken = useCallback(
    async (forceRegenerate = false) => {
      if (!userId) return;
      setLoadingToken(true);
      setTokenError(null);
      try {
        if (!forceRegenerate) {
          const { data, error } = await supabase
            .from('bank_sms_tokens')
            .select('token')
            .eq('user_id', userId)
            .maybeSingle();

          if (error) {
            if (error.message?.includes('bank_sms_tokens')) {
              setTokenError(
                'Run SQL migration 006_create_bank_sms_queue.sql in Supabase SQL Editor to enable background phone webhook sync.'
              );
            } else {
              setTokenError(error.message);
            }
            return;
          }

          if (data?.token) {
            setSyncToken(data.token);
            return;
          }
        }

        const freshToken = generateRandomSyncToken();
        const { error: upsertErr } = await supabase.from('bank_sms_tokens').upsert(
          {
            user_id: userId,
            token: freshToken,
            enabled: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );

        if (upsertErr) {
          setTokenError(
            upsertErr.message?.includes('bank_sms_tokens')
              ? 'Run SQL migration 006_create_bank_sms_queue.sql in Supabase SQL Editor to enable background phone webhook sync.'
              : upsertErr.message
          );
          return;
        }
        setSyncToken(freshToken);
      } finally {
        setLoadingToken(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    loadOrCreateToken(false);
  }, [loadOrCreateToken]);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const triggerPromptModal = (rawMessage: string, sender = 'AD-AXISBK-S') => {
    setParseError(null);
    const parsed = parseBankTransactionSms(rawMessage, sender);
    if (!parsed) {
      setParseError(
        'Could not find a valid "INR <amount> debited/credited" pattern in that message.'
      );
      return;
    }
    const alertPayload: QueuedBankSmsAlert = { ...parsed };
    window.dispatchEvent(new CustomEvent('tmd:open-bank-sms-alert', { detail: alertPayload }));
  };

  const sampleJsonBody = JSON.stringify(
    {
      token: syncToken || 'YOUR_SYNC_TOKEN',
      sender: '{sms_number}',
      message: '{sms_message}',
    },
    null,
    2
  );

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <MessageSquareText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>Bank SMS Auto Debit / Credit</span>
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Connect your Android phone (MacroDroid) to trigger the Yes/No Card Picker whenever an
          Axis Bank / bank SMS arrives.
        </p>
      </div>

      {/* Test / Paste Bank SMS (works immediately with zero setup) */}
      <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
            Quick Test / Paste Bank SMS
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerPromptModal(SAMPLE_DEBIT_SMS, 'AD-AXISBK-S')}
              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              Test Debit ₹60
            </button>
            <button
              type="button"
              onClick={() => triggerPromptModal(SAMPLE_CREDIT_SMS, 'AD-AXISBK-S')}
              className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              Test Credit ₹14,000
            </button>
          </div>
        </div>

        <input
          type="text"
          value={manualSender}
          onChange={(e) => setManualSender(e.target.value)}
          placeholder="Sender ID (e.g. AD-AXISBK-S)"
          className="w-full px-3 py-1.5 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
        />
        <textarea
          rows={3}
          value={manualSms}
          onChange={(e) => setManualSms(e.target.value)}
          placeholder="Paste bank SMS here (e.g. INR 60.00 debited A/c no. XX6159 ...)"
          className="w-full px-3 py-2 text-xs border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-400"
        />
        {parseError && (
          <div className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{parseError}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => triggerPromptModal(manualSms, manualSender)}
          disabled={!manualSms.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Parse &amp; Open Card Prompt</span>
        </button>
      </div>

      {/* Webhook Credentials */}
      <div className="p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-indigo-500" />
            <span>Phone Webhook Credentials</span>
          </span>
          <button
            type="button"
            onClick={() => loadOrCreateToken(true)}
            disabled={loadingToken}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loadingToken ? 'animate-spin' : ''}`} />
            <span>Regenerate Token</span>
          </button>
        </div>

        {tokenError && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
            {tokenError}
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">
            Webhook URL (POST)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="flex-1 px-3 py-1.5 text-xs font-mono border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
            />
            <button
              type="button"
              onClick={() => copyText('url', webhookUrl)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 cursor-pointer flex items-center gap-1"
            >
              {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'url' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">
            Your Personal Sync Token
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={loadingToken ? 'Loading...' : syncToken || 'Not generated yet'}
              className="flex-1 px-3 py-1.5 text-xs font-mono border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
            />
            <button
              type="button"
              disabled={!syncToken || loadingToken}
              onClick={() => copyText('token', syncToken)}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 cursor-pointer flex items-center gap-1 disabled:opacity-50"
            >
              {loadingToken ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : copiedKey === 'token' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'token' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Android MacroDroid Setup Guide */}
      <div className="p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 space-y-2.5 text-xs text-gray-600 dark:text-gray-300">
        <div className="font-bold text-gray-900 dark:text-gray-100">
          Android Automatic Popup Setup (MacroDroid App)
        </div>
        <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
          <li>
            <strong>Trigger:</strong> SMS Received → Sender contains{' '}
            <code className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">AXISBK</code> (or
            any <code className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">AD-</code> bank
            sender) with text matching{' '}
            <code className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">INR</code>.
          </li>
          <li>
            <strong>Action 1 (Background Queue):</strong> HTTP Request → <strong>POST</strong> to
            the Webhook URL above with <code className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">Content-Type: application/json</code> and body:
          </li>
        </ol>
        <div className="relative">
          <pre className="p-2.5 rounded-xl bg-gray-900 text-indigo-200 text-[11px] font-mono overflow-x-auto">
            {sampleJsonBody}
          </pre>
          <button
            type="button"
            onClick={() => copyText('json', sampleJsonBody)}
            className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-gray-800 text-gray-200 text-[10px] font-semibold hover:bg-gray-700 cursor-pointer flex items-center gap-1"
          >
            {copiedKey === 'json' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === 'json' ? 'Copied' : 'Copy JSON'}</span>
          </button>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
          <strong>Action 2 (Instant Popup):</strong> Add MacroDroid <em>Open Website</em> or{' '}
          <em>Display Notification</em> opening{' '}
          <code className="px-1 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">
            {origin}/?sms={'{sms_message}'}&amp;sender={'{sms_number}'}
          </code>{' '}
          so tapping the alert opens the Yes/No card picker directly.
        </p>
      </div>
    </div>
  );
}
