export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
}

export const FORBIDDEN_PASSWORD_CHARS_REGEX = /[\s`$\\"]/;
export const ALLOWED_SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s`$\\"]/;

/**
 * Evaluates password complexity and confirmation matching against all 6 security rules.
 */
export function evaluatePasswordRules(
  password: string,
  confirmPassword: string
): {
  rules: PasswordRuleResult[];
  allPassed: boolean;
} {
  const hasForbiddenChar = FORBIDDEN_PASSWORD_CHARS_REGEX.test(password);
  const hasAllowedSpecial = ALLOWED_SPECIAL_CHAR_REGEX.test(password);

  const rules: PasswordRuleResult[] = [
    {
      id: 'length',
      label: 'Between 8-25 characters',
      passed: password.length >= 8 && password.length <= 25,
    },
    {
      id: 'uppercase',
      label: '1 uppercase letter (A-Z)',
      passed: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      label: '1 lowercase letter (a-z)',
      passed: /[a-z]/.test(password),
    },
    {
      id: 'number',
      label: '1 number (0-9)',
      passed: /[0-9]/.test(password),
    },
    {
      id: 'special',
      label: '1 special character (Except spaces or `$\\")',
      passed: hasAllowedSpecial && !hasForbiddenChar,
    },
    {
      id: 'match',
      label: 'New and confirm passwords matches',
      passed: password.length > 0 && confirmPassword.length > 0 && password === confirmPassword,
    },
  ];

  return {
    rules,
    allPassed: rules.every((rule) => rule.passed),
  };
}

export function isPasswordPolicyValid(password: string, confirmPassword: string): boolean {
  return evaluatePasswordRules(password, confirmPassword).allPassed;
}
