import React from 'react';
import { Check, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface PasswordCriterion {
  id: string;
  label: string;
  met: boolean;
}

export interface PasswordStrengthMeterProps {
  password: string;
}

export function evaluatePassword(
  password: string,
  translate?: (key: string) => string
): {
  score: number;
  criteria: PasswordCriterion[];
  label: string;
  color: string;
} {
  const tr = translate || ((k: string) => {
    const fallbacks: Record<string, string> = {
      'auth.critLength': 'At least 8 characters',
      'auth.critUpper': 'At least one uppercase letter (A-Z)',
      'auth.critLower': 'At least one lowercase letter (a-z)',
      'auth.critNumber': 'At least one number (0-9)',
      'auth.critSpecial': 'At least one symbol (!@#$%^&*)',
      'auth.strengthEnter': 'Enter password',
      'auth.strengthWeak': 'Weak',
      'auth.strengthFair': 'Fair',
      'auth.strengthGood': 'Good',
      'auth.strengthStrong': 'Strong',
    };
    return fallbacks[k] || k;
  });

  const criteria: PasswordCriterion[] = [
    { id: 'length', label: tr('auth.critLength'), met: password.length >= 8 },
    { id: 'uppercase', label: tr('auth.critUpper'), met: /[A-Z]/.test(password) },
    { id: 'lowercase', label: tr('auth.critLower'), met: /[a-z]/.test(password) },
    { id: 'number', label: tr('auth.critNumber'), met: /[0-9]/.test(password) },
    { id: 'special', label: tr('auth.critSpecial'), met: /[^A-Za-z0-9]/.test(password) }
  ];

  const metCount = criteria.filter((c) => c.met).length;

  let score = 0;
  let label = tr('auth.strengthWeak');
  let color = '#94a3b8';

  if (password.length === 0) {
    score = 0;
    label = tr('auth.strengthEnter');
    color = '#cbd5e1';
  } else if (metCount <= 2) {
    score = 1;
    label = tr('auth.strengthWeak');
    color = '#ef4444';
  } else if (metCount === 3) {
    score = 2;
    label = tr('auth.strengthFair');
    color = '#f59e0b';
  } else if (metCount === 4) {
    score = 3;
    label = tr('auth.strengthGood');
    color = '#0284c7';
  } else {
    score = 4;
    label = tr('auth.strengthStrong');
    color = '#10b981';
  }

  return { score, criteria, label, color };
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  const { t } = useLanguage();

  if (!password) {
    return null;
  }

  const { score, criteria, label, color } = evaluatePassword(password, t);

  return (
    <div className="auth-password-strength-container" aria-live="polite">
      <div className="auth-strength-header">
        <span className="auth-strength-title">{t('auth.passwordStrengthLabel')}</span>
        <span className="auth-strength-badge" style={{ color }}>{label}</span>
      </div>

      <div className="auth-strength-bars" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={4}>
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className="auth-strength-segment"
            style={{
              backgroundColor: step <= score ? color : '#e2e8f0'
            }}
          />
        ))}
      </div>

      <ul className="auth-strength-criteria-list">
        {criteria.map((item) => (
          <li
            key={item.id}
            className={`auth-criterion-item ${item.met ? 'is-met' : 'is-unmet'}`}
          >
            {item.met ? (
              <Check size={13} className="auth-criterion-icon met" />
            ) : (
              <X size={13} className="auth-criterion-icon unmet" />
            )}
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
