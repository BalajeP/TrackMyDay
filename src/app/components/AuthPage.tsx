import { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Download,
  Smartphone,
  Check,
  X,
  ShieldCheck,
  WifiOff,
  Clock,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import { usePWA } from '../hooks/usePWA';
import { useNetworkStatus, isDeviceOnline, OFFLINE_ERROR_MESSAGE } from '../utils/networkStatus';
import { evaluatePasswordRules } from '../utils/passwordPolicy';
import OtpPasswordResetFlow from './OtpPasswordResetFlow';

interface Props {
  onLogin: (email: string, password: string) => Promise<boolean>;
  onSignup: (email: string, password: string, name: string) => Promise<boolean>;
  onSendSignupOtp: (
    email: string,
    password: string,
    confirmPassword: string,
    name: string
  ) => Promise<{
    success: boolean;
    expiresInSeconds?: number;
    challengeToken?: string;
    message?: string;
    error?: string;
  }>;
  onVerifySignupOtp: (
    email: string,
    password: string,
    confirmPassword: string,
    name: string,
    code: string,
    challengeToken: string
  ) => Promise<{ success: boolean; error?: string }>;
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
  error: string | null;
  clearError: () => void;
}

type AuthMode = 'login' | 'signup' | 'forgot_password';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function AuthPage({
  onLogin,
  onSendSignupOtp,
  onVerifySignupOtp,
  onSendResetOtp,
  onVerifyResetOtp,
  onResetPassword,
  error,
  clearError,
}: Props) {
  const { isInstallable, promptInstall } = usePWA();
  const { online } = useNetworkStatus();
  const [mode, setMode] = useState<AuthMode>('login');
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'password'>('email');
  const [signupStep, setSignupStep] = useState<'details' | 'otp'>('details');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [signupOtpCode, setSignupOtpCode] = useState('');
  const [signupChallengeToken, setSignupChallengeToken] = useState<string | null>(null);
  const [signupOtpExpiresAt, setSignupOtpExpiresAt] = useState<number | null>(null);
  const [signupRemainingSeconds, setSignupRemainingSeconds] = useState<number>(0);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const displayError = localError || error;

  const passwordEvaluation = useMemo(
    () => evaluatePasswordRules(password, confirmPassword),
    [password, confirmPassword]
  );

  useEffect(() => {
    if (mode !== 'signup' || signupStep !== 'otp' || !signupOtpExpiresAt) {
      setSignupRemainingSeconds(0);
      return;
    }
    const updateTimer = () => {
      setSignupRemainingSeconds(Math.max(0, Math.ceil((signupOtpExpiresAt - Date.now()) / 1000)));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [mode, signupStep, signupOtpExpiresAt]);

  const switchMode = (m: AuthMode) => {
    setMode(m);
    setForgotStep('email');
    setSignupStep('details');
    setSignupOtpCode('');
    setSignupChallengeToken(null);
    setSignupOtpExpiresAt(null);
    setSignupRemainingSeconds(0);
    setLocalError(null);
    setSuccessMessage(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    clearError();
  };

  const requestSignupOtpCode = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    clearError();

    if (!isDeviceOnline()) {
      setLocalError(OFFLINE_ERROR_MESSAGE);
      return;
    }

    if (!name.trim()) {
      setLocalError('Please enter your name.');
      return;
    }
    if (!passwordEvaluation.allPassed) {
      setLocalError('Please satisfy all 6 password rules above before continuing.');
      return;
    }

    setLoading(true);
    try {
      const res = await onSendSignupOtp(email, password, confirmPassword, name);
      if (!res.success || !res.challengeToken) {
        if (res.error) setLocalError(res.error);
        return;
      }
      setSignupChallengeToken(res.challengeToken);
      setSignupOtpCode('');
      setSignupOtpExpiresAt(Date.now() + (res.expiresInSeconds || 180) * 1000);
      setSignupStep('otp');
      setSuccessMessage(
        res.message || 'A 6-digit verification code has been sent to your email. Enter it within 3 minutes.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearError();

    if (!isDeviceOnline()) {
      setLocalError(OFFLINE_ERROR_MESSAGE);
      return;
    }

    if (mode === 'login') {
      setLoading(true);
      try {
        await onLogin(email, password);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (signupStep === 'details') {
        await requestSignupOtpCode();
        return;
      }

      if (!/^\d{6}$/.test(signupOtpCode.trim())) {
        setLocalError('Please enter the 6-digit verification code from your email.');
        return;
      }
      if (!signupChallengeToken) {
        setLocalError('Verification session expired. Please request a new 6-digit code.');
        return;
      }

      setLoading(true);
      try {
        const res = await onVerifySignupOtp(
          email,
          password,
          confirmPassword,
          name,
          signupOtpCode.trim(),
          signupChallengeToken
        );
        if (!res.success && res.error) {
          setLocalError(res.error);
        }
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex items-center justify-center p-4 transition-colors">
      <div className="w-full max-w-md">
        {/* Logo / Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-600 shadow-lg mb-4">
            <Users className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Track My Day</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Your shared life, organized together
          </p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
          {!online && (
            <div className="px-4 py-3 bg-red-50 dark:bg-red-950/70 border-b border-red-200 dark:border-red-800 flex items-start gap-2.5">
              <WifiOff className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                <span className="font-bold block">No Internet Connection</span>
                <span>Please turn on Wi-Fi or mobile data to sign in, create an account, or reset your password.</span>
              </div>
            </div>
          )}
          {/* Tab switcher */}
          {mode !== 'forgot_password' ? (
            <div className="flex border-b border-gray-100 dark:border-gray-700">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-4 text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600 dark:border-indigo-400'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`flex-1 py-4 text-sm font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'text-indigo-600 dark:text-indigo-400 border-b-2 border-indigo-600 dark:border-indigo-400'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Reset Your Password</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {forgotStep === 'email' && 'Step 1 of 3: Enter your registered email address'}
                  {forgotStep === 'otp' && 'Step 2 of 3: Enter the 6-digit recovery code'}
                  {forgotStep === 'password' && 'Step 3 of 3: Create your new password'}
                </p>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {forgotStep === 'email' ? '1 / 3' : forgotStep === 'otp' ? '2 / 3' : '3 / 3'}
              </span>
            </div>
          )}

          {mode === 'forgot_password' ? (
            <div className="p-6 space-y-4">
              <OtpPasswordResetFlow
                initialEmail={email.includes('@') ? email : ''}
                submitLabel="Reset Password"
                onSendResetOtp={onSendResetOtp}
                onVerifyResetOtp={onVerifyResetOtp}
                onResetPassword={onResetPassword}
                externalError={error}
                clearExternalError={clearError}
                onStepChange={setForgotStep}
                onSuccess={() => {
                  switchMode('login');
                  setSuccessMessage(
                    'Password reset successfully! You can now sign in with your new password.'
                  );
                }}
              />
              <p className="text-xs text-center text-gray-400 dark:text-gray-400">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                >
                  Back to Sign In
                </button>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {displayError && (
                displayError.toLowerCase().includes('confirmation link sent') ||
                displayError.toLowerCase().includes('confirm your account') ? (
                  <div className="flex items-start gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-emerald-800 dark:text-emerald-200">{displayError}</p>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg">
                    <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-700 dark:text-red-300">{displayError}</p>
                  </div>
                )
              )}

              {successMessage && (
                <div className="flex items-start gap-2 p-3 bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-800 rounded-lg">
                  <Check className="w-4 h-4 text-green-500 dark:text-green-400 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-green-700 dark:text-green-300">{successMessage}</p>
                </div>
              )}

              {mode === 'signup' && signupStep === 'otp' ? (
                <>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 text-xs">
                    <span className="text-gray-600 dark:text-gray-300 truncate">
                      Code sent to <strong className="text-gray-900 dark:text-white">{email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSignupStep('details');
                        setSignupOtpCode('');
                        setLocalError(null);
                        setSuccessMessage(null);
                        clearError();
                      }}
                      className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                        6-Digit Verification Code
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                          signupRemainingSeconds > 0
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {signupRemainingSeconds > 0
                            ? `Expires ${formatCountdown(signupRemainingSeconds)}`
                            : 'Expired'}
                        </span>
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={signupOtpCode}
                      onChange={(e) => setSignupOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      required
                      autoFocus
                      className="w-full px-4 py-3 text-center tracking-[0.45em] font-mono text-lg font-bold border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={loading || signupOtpCode.length !== 6 || signupRemainingSeconds <= 0}
                      className="w-full py-3 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      <span>Verify Code &amp; Sign In</span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={requestSignupOtpCode}
                      className="w-full py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Resend 6-Digit Code</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {mode === 'signup' && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
                        Your name
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Alex"
                          required
                          className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
                      {mode === 'login' ? 'Username or Email address' : 'Email address'}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                      <input
                        type={mode === 'login' ? 'text' : 'email'}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={
                          mode === 'login' ? 'Enter username or email address' : 'you@example.com'
                        }
                        required
                        className="w-full pl-10 pr-4 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot_password')}
                          className="text-xs text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={mode === 'signup' ? 8 : 4}
                        maxLength={mode === 'signup' ? 25 : undefined}
                        className="w-full pl-10 pr-10 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {mode === 'signup' && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1.5">
                          Confirm password
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
                          <input
                            type={showConfirmPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            required
                            minLength={8}
                            maxLength={25}
                            className="w-full pl-10 pr-10 py-2.5 border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Password Rules & Restrictions Checklist */}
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
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={loading || (mode === 'signup' && !passwordEvaluation.allPassed)}
                    className="w-full py-3 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 mt-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === 'login' ? 'Sign In' : 'Send 6-Digit Verification Code'}
                  </button>
                </>
              )}

              <p className="text-xs text-center text-gray-400 dark:text-gray-400">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                  className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                >
                  {mode === 'login' ? 'Create one' : 'Sign in'}
                </button>
              </p>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 dark:text-gray-500 mt-6">
          Your data is private and only accessible to you.
        </p>

        {/* Install app banner */}
        {isInstallable && (
          <div className="mt-6 bg-white dark:bg-gray-800 rounded-xl shadow-lg p-4 border border-indigo-100 dark:border-gray-700">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 flex items-center justify-center flex-shrink-0">
                <Smartphone className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Install Track My Day
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Add to your home screen for quick access - works like an app!
                </p>
                <button
                  onClick={promptInstall}
                  className="mt-3 w-full py-2 px-4 bg-indigo-600 text-white text-xs font-medium rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  Install Now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
