-- Secure 6-Digit Email OTP Password Recovery (3-minute expiration)
-- Replaces the insecure direct email-only reset_user_password function.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Remove the insecure direct reset RPC so nobody can change passwords without email OTP
DROP FUNCTION IF EXISTS public.reset_user_password(TEXT, TEXT);

-- 2. Locked-down OTP storage table (no public/anon RLS policies; service_role & SECURITY DEFINER only)
CREATE TABLE IF NOT EXISTS public.password_reset_otps (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('main_admin', 'sub_admin')),
  otp_hash TEXT NOT NULL,
  reset_token_hash TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email
  ON public.password_reset_otps (LOWER(email), created_at DESC);

ALTER TABLE public.password_reset_otps ENABLE ROW LEVEL SECURITY;

-- Explicitly ensure no client policies exist on password_reset_otps
DROP POLICY IF EXISTS "Deny all client access on password_reset_otps" ON public.password_reset_otps;

-- 3. Server-only function: store hashed 6-digit OTP valid for 3 minutes
CREATE OR REPLACE FUNCTION public.create_password_reset_otp(
  p_email TEXT,
  p_otp_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_account_type TEXT;
BEGIN
  IF v_clean_email = '' OR p_otp_code IS NULL OR p_otp_code !~ '^\d{6}$' THEN
    RETURN jsonb_build_object('exists', FALSE, 'error', 'Valid email and 6-digit code are required.');
  END IF;

  -- Check Main Admin (auth.users) first, then Sub-Admin (app_users)
  IF EXISTS (SELECT 1 FROM auth.users WHERE LOWER(email) = v_clean_email) THEN
    v_account_type := 'main_admin';
  ELSIF EXISTS (SELECT 1 FROM public.app_users WHERE LOWER(email) = v_clean_email) THEN
    v_account_type := 'sub_admin';
  ELSE
    RETURN jsonb_build_object('exists', FALSE);
  END IF;

  -- Invalidate previous unused OTPs for this email
  UPDATE public.password_reset_otps
  SET used = TRUE
  WHERE LOWER(email) = v_clean_email
    AND used = FALSE;

  -- Store new bcrypt-hashed OTP with strict 3-minute TTL
  INSERT INTO public.password_reset_otps (
    email,
    account_type,
    otp_hash,
    expires_at
  )
  VALUES (
    v_clean_email,
    v_account_type,
    crypt(p_otp_code, gen_salt('bf')),
    NOW() + INTERVAL '3 minutes'
  );

  RETURN jsonb_build_object('exists', TRUE, 'account_type', v_account_type);
END;
$$;

-- 4. Server-only function: verify 6-digit OTP within 3 minutes and bind one-time reset token
CREATE OR REPLACE FUNCTION public.verify_password_reset_otp(
  p_email TEXT,
  p_otp_code TEXT,
  p_reset_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_row public.password_reset_otps%ROWTYPE;
BEGIN
  IF v_clean_email = '' OR p_otp_code IS NULL OR p_otp_code !~ '^\d{6}$' THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Please enter a valid 6-digit recovery code.');
  END IF;

  SELECT *
  INTO v_row
  FROM public.password_reset_otps
  WHERE LOWER(email) = v_clean_email
    AND used = FALSE
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('valid', FALSE, 'error', 'No active recovery request found. Please send a new code.');
  END IF;

  IF NOW() > v_row.expires_at THEN
    UPDATE public.password_reset_otps SET used = TRUE WHERE id = v_row.id;
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Recovery code expired (3-minute limit). Please request a new code.');
  END IF;

  IF v_row.attempts >= 5 THEN
    UPDATE public.password_reset_otps SET used = TRUE WHERE id = v_row.id;
    RETURN jsonb_build_object('valid', FALSE, 'error', 'Too many incorrect attempts. Please request a new code.');
  END IF;

  IF v_row.otp_hash <> crypt(p_otp_code, v_row.otp_hash) THEN
    UPDATE public.password_reset_otps
    SET attempts = attempts + 1
    WHERE id = v_row.id;
    RETURN jsonb_build_object(
      'valid', FALSE,
      'error', CASE
        WHEN v_row.attempts + 1 >= 5 THEN 'Too many incorrect attempts. Please request a new code.'
        ELSE 'Invalid recovery code. Please check your email and try again.'
      END
    );
  END IF;

  -- Mark OTP verified and issue short-lived reset token (5 min window to submit new password)
  UPDATE public.password_reset_otps
  SET verified = TRUE,
      reset_token_hash = crypt(p_reset_token, gen_salt('bf')),
      token_expires_at = NOW() + INTERVAL '5 minutes'
  WHERE id = v_row.id;

  RETURN jsonb_build_object('valid', TRUE);
END;
$$;

-- 5. Server-only function: enforce password rules and update password ONLY with verified reset token
CREATE OR REPLACE FUNCTION public.complete_password_reset_with_token(
  p_email TEXT,
  p_reset_token TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_row public.password_reset_otps%ROWTYPE;
  v_user_id UUID;
BEGIN
  -- Enforce all password complexity rules server-side as well
  IF p_new_password IS NULL
     OR CHAR_LENGTH(p_new_password) < 8
     OR CHAR_LENGTH(p_new_password) > 25
     OR p_new_password !~ '[A-Z]'
     OR p_new_password !~ '[a-z]'
     OR p_new_password !~ '[0-9]'
     OR p_new_password ~ '[\s`$\\"]'
     OR p_new_password !~ '[^A-Za-z0-9\s`$\\"]' THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Password does not satisfy the required password rules.');
  END IF;

  SELECT *
  INTO v_row
  FROM public.password_reset_otps
  WHERE LOWER(email) = v_clean_email
    AND verified = TRUE
    AND used = FALSE
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_row.id IS NULL OR v_row.reset_token_hash IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Email verification session not found. Please start again.');
  END IF;

  IF v_row.token_expires_at IS NULL OR NOW() > v_row.token_expires_at THEN
    UPDATE public.password_reset_otps SET used = TRUE WHERE id = v_row.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Reset session expired. Please request a new recovery code.');
  END IF;

  IF v_row.reset_token_hash <> crypt(COALESCE(p_reset_token, ''), v_row.reset_token_hash) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid reset verification token.');
  END IF;

  -- Update target account password
  IF v_row.account_type = 'main_admin' THEN
    SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = v_clean_email LIMIT 1;
    IF v_user_id IS NULL THEN
      RETURN jsonb_build_object('success', FALSE, 'error', 'Account no longer exists.');
    END IF;
    UPDATE auth.users
    SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
        updated_at = NOW()
    WHERE id = v_user_id;
  ELSE
    UPDATE public.app_users
    SET password = p_new_password,
        updated_at = NOW()
    WHERE LOWER(email) = v_clean_email;
  END IF;

  -- Consume token immediately (single-use)
  UPDATE public.password_reset_otps
  SET used = TRUE
  WHERE id = v_row.id;

  RETURN jsonb_build_object('success', TRUE);
END;
$$;

-- Restrict OTP functions exclusively to service_role (never callable by anon/browser clients!)
REVOKE ALL ON FUNCTION public.create_password_reset_otp(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_password_reset_otp(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_password_reset_with_token(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_password_reset_otp(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_password_reset_otp(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_password_reset_with_token(TEXT, TEXT, TEXT) TO service_role;
