-- Bank SMS Auto Debit/Credit Queue & Personal Webhook Tokens

CREATE TABLE IF NOT EXISTS public.bank_sms_tokens (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE TABLE IF NOT EXISTS public.bank_sms_queue (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender TEXT DEFAULT '',
  raw_message TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('debit', 'credit')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  merchant TEXT DEFAULT '',
  tx_date TEXT NOT NULL,
  tx_time TEXT DEFAULT '',
  account_last4 TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'saved', 'dismissed')),
  saved_card_id TEXT,
  saved_card_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_bank_sms_queue_user_status
  ON public.bank_sms_queue (user_id, status, created_at DESC);

ALTER TABLE public.bank_sms_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_sms_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own sms tokens" ON public.bank_sms_tokens;
CREATE POLICY "Users manage own sms tokens"
  ON public.bank_sms_tokens
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own sms queue" ON public.bank_sms_queue;
CREATE POLICY "Users manage own sms queue"
  ON public.bank_sms_queue
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Enable Realtime on bank_sms_queue so open app tabs/phones receive incoming alerts immediately
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'bank_sms_queue'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bank_sms_queue;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;
