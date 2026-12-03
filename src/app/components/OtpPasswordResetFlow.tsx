import { useState, useEffect, useMemo } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Check,
  X,
  Clock,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { evaluatePasswordRules } from '../utils/passwordPolicy';

export interface OtpPasswordResetFlowProps {
  /** Pre-filled locked email when user is already authenticated; omit on login screen. */
  presetEmail?: string;
  initialEmail?: string;
  submitLabel?: string;
  onSendResetOtp: (
    email: string
  ) => Promise<{ success: boolean; expiresInSeconds?: number; message?: string; error?: string }>;
  onVerifyResetOtp: (
    email: string,
    code: string
  ) => Promise<{ valid: boolean; resetToken?: string; error?: string }>;
  onResetPassword: (
    email: string,
    resetToken: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<boolean>;
  onSuccess: () => void | Promise<void>;
  externalError?: string | null;
  clearExternalError?: () => void;
  onStepChange?: (step: 'email' | 'otp' | 'password') => void;
}

type ResetStep = 'email' | 'otp' | 'password';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OtpPasswordResetFlow({
  presetEmail,
  initialEmail = '',
  submitLabel = 'Reset Password',
  onSendResetOtp,
  onVerifyResetOtp,
  onResetPassword,
  onSuccess,
  externalError,
  clearExternalError,
  onStepChange,
}: OtpPasswordResetFlowProps) {
  const isPresetEmail = Boolean(presetEmail && presetEmail.trim());
  const [step, setStep] = useState<ResetStep>('email');
  const [emailInput, setEmailInput] = useState(presetEmail || initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeEmail = (isPresetEmail ? presetEmail! : emailInput).trim();
  const displayError = localError || externalError || null;

  const passwordEvaluation = useMemo(
    () => evaluatePasswordRules(password, confirmPassword),
    [password, confirmPassword]
  );

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);

  useEffect(() => {
    if (step !== 'otp' || !otpExpiresAt) {
      setRemainingSeconds(0);
      return;
    }

    const updateTimer = () => {
      const secs = Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };

    updateTimer();
    const intervalId = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(intervalId);
  }, [step, otpExpiresAt]);

  const resetToEmailStep = () => {
    setStep('email');
    setOtpCode('');
    setResetToken(null);
    setOtpExpiresAt(null);
    setRemainingSeconds(0);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setLocalError(null);
    setSuccessMessage(null);
    clearExternalError?.();
  };

  const handleRequestOtp = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    clearExternalError?.();

    if (!activeEmail) {
      setLocalError('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await onSendResetOtp(activeEmail);
      if (res.success) {
        const ttl = res.expiresInSeconds ?? 180;
        setOtpCode('');
        setResetToken(null);
        setOtpExpiresAt(Date.now() + ttl * 1000);
        setStep('otp');
        setSuccessMessage(
          res.message ||
            'A 6-digit recovery code has been sent to your email. Please enter it within 3 minutes.'
        );
      } else if (res.error) {
        setLocalError(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    clearExternalError?.();

    if (remainingSeconds <= 0) {
      setLocalError('Recovery code expired (3-minute limit). Please resend a new code.');
      return;
    }

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setLocalError('Please enter the 6-digit recovery code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await onVerifyResetOtp(activeEmail, otpCode.trim());
      if (res.valid && res.resetToken) {
        setResetToken(res.resetToken);
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setStep('password');
        setSuccessMessage('Recovery code verified! Please enter your new password below.');
      } else if (res.error) {
        setLocalError(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearExternalError?.();

    if (step === 'email') {
      await handleRequestOtp();
      return;
    }

    if (step === 'otp') {
      await handleVerifyOtp();
      return;
    }

    if (!resetToken) {
      setLocalError('Email verification expired. Please request a new recovery code.');
      setStep('email');
      return;
    }

    if (!passwordEvaluation.allPassed) {
      setLocalError('New password and confirm password must satisfy all password rules.');
      return;
    }

    setLoading(true);
    try {
      const success = await onResetPassword(activeEmail, resetToken, password, confirmPassword);
      if (success) {
        await onSuccess();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {displayError && (
        <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-xl">
          <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-red-700 dark:text-red-300">{displayError}</p>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2 p-3 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-800 rounded-xl">
          <Check className="w-4 h-4 text-green-500 dark:text-green-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-green-700 dark:text-green-300">{successMessage}</p>
        </div>
      )}

      {/* Step 1: Send Recovery Code */}
      {step === 'email' && (
        <>
          {isPresetEmail ? (
            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400 flex-shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 block">
                  Registered Mail ID
                </span>
                <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100 truncate block">
                  {activeEmail}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoFocus
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                />
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            A 6-digit recovery code will be sent to your email address. The code is valid for 3 minutes.
          </p>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 sm:py-3 bg-indigo-600 text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            <span>
              {isPresetEmail ? 'Send Recovery Code to Your Mail ID' : 'Send Recovery Code'}
            </span>
          </button>
        </>
      )}

      {/* Step 2: 6-Digit OTP Verification within 3 Minutes */}
      {step === 'otp' && (
        <>
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60">
            <div className="min-w-0">
              <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                Code sent to
              </span>
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate block">
                {activeEmail}
              </span>
            </div>
            {!isPresetEmail && (
              <button
                type="button"
                onClick={resetToEmailStep}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex-shrink-0 cursor-pointer"
              >
                Change Email
              </button>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                6-Digit Recovery Code
              </label>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold ${
                  remainingSeconds > 0
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {remainingSeconds > 0 ? `Valid for ${formatCountdown(remainingSeconds)}` : 'Expired'}
              </span>
            </div>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                required
                autoFocus
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-center text-lg font-bold tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              disabled={loading || otpCode.length !== 6 || remainingSeconds <= 0}
              className="w-full py-2.5 sm:py-3 bg-indigo-600 text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Verify Recovery Code</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleRequestOtp}
              className="w-full py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Resend 6-Digit Code</span>
            </button>
          </div>
        </>
      )}

      {/* Step 3: New Password & Confirm Password + Live Password Policy Rules */}
      {step === 'password' && (
        <>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New Password"
                required
                minLength={8}
                maxLength={25}
                autoFocus
                className="w-full pl-10 pr-10 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                aria-label={showPassword ? 'Hide new password' : 'Show new password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm New Password"
                required
                minLength={8}
                maxLength={25}
                className="w-full pl-10 pr-10 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <ul className="space-y-1.5 pt-1 text-xs">
            {passwordEvaluation.rules.map((rule) => (
              <li
                key={rule.id}
                className={`flex items-center gap-2 font-medium transition-colors ${
                  rule.passed
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {rule.passed ? (
                  <Check className="w-3.5 h-3.5 flex-shrink-0 stroke-[2.5]" />
                ) : (
                  <X className="w-3.5 h-3.5 flex-shrink-0 stroke-[2.5]" />
                )}
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>

          <button
            type="submit"
            disabled={loading || !passwordEvaluation.allPassed}
            className="w-full py-2.5 sm:py-3 bg-indigo-600 text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>{submitLabel}</span>
          </button>
        </>
      )}
    </form>
  );
}
