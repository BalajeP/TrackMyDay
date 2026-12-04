import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { parseBankTransactionSms } from '../src/app/utils/bankSmsParser';

interface BankSmsWebhookPayload {
  token?: string;
  sender?: string;
  message?: string;
  text?: string;
  sms?: string;
  body?: string;
}

interface HandlerResponse {
  status: number;
  body: Record<string, unknown>;
}

export async function handleBankSmsWebhook(
  reqUrl: string,
  authHeader: string | undefined,
  rawBody: string,
  contentType: string | undefined,
  parsedObj: BankSmsWebhookPayload | null,
  env: Record<string, string | undefined>
): Promise<HandlerResponse> {
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      status: 500,
      body: {
        error: 'Bank SMS webhook is not configured on the server (missing SUPABASE_SERVICE_ROLE_KEY).',
      },
    };
  }

  let payload: BankSmsWebhookPayload = parsedObj ? { ...parsedObj } : {};
  const urlObj = new URL(reqUrl || '/api/bank-sms', 'http://localhost');

  if (!parsedObj && rawBody) {
    if (contentType?.includes('application/x-www-form-urlencoded')) {
      const formParams = new URLSearchParams(rawBody);
      payload = {
        token: formParams.get('token') || undefined,
        sender: formParams.get('sender') || undefined,
        message: formParams.get('message') || formParams.get('text') || formParams.get('sms') || undefined,
      };
    } else {
      try {
        payload = JSON.parse(rawBody) as BankSmsWebhookPayload;
      } catch {
        payload = { message: rawBody };
      }
    }
  }

  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = urlObj.searchParams.get('token')?.trim() || '';
  const token = (payload.token || bearerToken || queryToken || '').trim();

  if (!token) {
    return { status: 401, body: { error: 'Missing Bank SMS sync token.' } };
  }

  const sender = (payload.sender || urlObj.searchParams.get('sender') || '').trim();
  const message = (
    payload.message ||
    payload.text ||
    payload.sms ||
    payload.body ||
    urlObj.searchParams.get('message') ||
    urlObj.searchParams.get('sms') ||
    ''
  ).trim();

  if (!message) {
    return { status: 400, body: { error: 'Missing SMS message content.' } };
  }

  const parsed = parseBankTransactionSms(message, sender);
  if (!parsed) {
    return {
      status: 200,
      body: {
        ignored: true,
        reason: 'Message did not match a bank debit/credit amount pattern.',
      },
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Validate user's sync token
  const { data: tokenRow, error: tokenErr } = await supabaseAdmin
    .from('bank_sms_tokens')
    .select('user_id, enabled')
    .eq('token', token)
    .maybeSingle();

  if (tokenErr) {
    const missingTable = tokenErr.message?.includes('bank_sms_tokens');
    return {
      status: 500,
      body: {
        error: missingTable
          ? 'Database migration 006_create_bank_sms_queue.sql has not been applied in Supabase yet.'
          : tokenErr.message,
      },
    };
  }

  if (!tokenRow || !tokenRow.enabled) {
    return { status: 401, body: { error: 'Invalid or disabled Bank SMS sync token.' } };
  }

  // 2. Deduplicate identical SMS received within last 2 minutes
  const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: recentDup } = await supabaseAdmin
    .from('bank_sms_queue')
    .select('id')
    .eq('user_id', tokenRow.user_id)
    .eq('raw_message', parsed.rawMessage)
    .gte('created_at', twoMinAgo)
    .limit(1)
    .maybeSingle();

  if (recentDup?.id) {
    return {
      status: 200,
      body: { success: true, duplicate: true, queuedId: recentDup.id, parsed },
    };
  }

  // 3. Queue pending transaction for popup/drawer approval
  const { data: inserted, error: insertErr } = await supabaseAdmin
    .from('bank_sms_queue')
    .insert({
      user_id: tokenRow.user_id,
      sender: parsed.sender,
      raw_message: parsed.rawMessage,
      tx_type: parsed.txType,
      amount: parsed.amount,
      merchant: parsed.merchant,
      tx_date: parsed.txDate,
      tx_time: parsed.txTime,
      account_last4: parsed.accountLast4,
      status: 'pending',
    })
    .select('id')
    .single();

  if (insertErr) {
    return { status: 500, body: { error: insertErr.message } };
  }

  return {
    status: 200,
    body: {
      success: true,
      queuedId: inserted.id,
      parsed,
    },
  };
}

async function readRawBody(req: IncomingMessage & { body?: unknown }): Promise<{
  raw: string;
  parsedObj: BankSmsWebhookPayload | null;
}> {
  if (req.body && typeof req.body === 'object') {
    return { raw: '', parsedObj: req.body as BankSmsWebhookPayload };
  }
  if (typeof req.body === 'string') {
    return { raw: req.body, parsedObj: null };
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return { raw: Buffer.concat(chunks).toString('utf8').trim(), parsedObj: null };
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed. Use POST.' }));
    return;
  }

  try {
    const { raw, parsedObj } = await readRawBody(req);
    const result = await handleBankSmsWebhook(
      req.url || '/api/bank-sms',
      req.headers.authorization,
      raw,
      req.headers['content-type'],
      parsedObj,
      process.env
    );
    res.statusCode = result.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result.body));
  } catch (err) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Invalid Bank SMS webhook payload.',
      })
    );
  }
}
