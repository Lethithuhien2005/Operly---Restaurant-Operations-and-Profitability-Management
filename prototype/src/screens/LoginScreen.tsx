import React, { useState } from 'react';
import { Mail, Lock, LogIn, AlertCircle, Info, CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { AuthInput } from '../components/auth/AuthInput';
import { AuthCheckbox } from '../components/auth/AuthCheckbox';
import { ForgotPasswordModal } from '../components/auth/ForgotPasswordModal';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';
import { MockStoreHook } from '../types/store';

export interface LoginFormState {
  email: string;
  password: string;
  rememberMe: boolean;
}

type ErrorSpec = string | { apiError: any };

export interface LoginFormErrors {
  email?: string;
  password?: string;
  form?: ErrorSpec;
}

export const LoginScreen: React.FC = () => {
  const { navigate, loginUser } = useMockStore() as MockStoreHook & {
    loginUser: (identifier: string, password: string) => Promise<any>;
  };
  const { t, translateRole, translateApiError } = useLanguage();

  const [formValues, setFormValues] = useState<LoginFormState>({
    email: '',
    password: '',
    rememberMe: false
  });

  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [submissionUser, setSubmissionUser] = useState<{ fullName: string; role: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateField = (name: keyof LoginFormState, value: string | boolean): string | undefined => {
    if (name === 'email') {
      const emailVal = (value as string).trim();
      if (!emailVal) {
        return 'auth.emailOrPhoneRequired';
      }
      return undefined;
    }

    if (name === 'password') {
      const passwordVal = value as string;
      if (!passwordVal) {
        return 'auth.passwordRequired';
      }
      if (passwordVal.length < 6) {
        return 'auth.passwordMin6';
      }
      return undefined;
    }

    return undefined;
  };

  const validateForm = (): LoginFormErrors => {
    const newErrors: LoginFormErrors = {};
    const emailErr = validateField('email', formValues.email);
    if (emailErr) newErrors.email = emailErr;

    const passErr = validateField('password', formValues.password);
    if (passErr) newErrors.password = passErr;

    return newErrors;
  };

  const resolveFormError = (errSpec?: ErrorSpec): string | undefined => {
    if (!errSpec) return undefined;
    if (typeof errSpec === 'string') return t(errSpec);
    return translateApiError(errSpec.apiError);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const resolvedValue = type === 'checkbox' ? checked : value;

    setFormValues((prev) => ({
      ...prev,
      [name]: resolvedValue
    }));

    if (submissionUser) {
      setSubmissionUser(null);
    }

    // Live validation if the field was already touched
    if (touched[name]) {
      const fieldError = validateField(name as keyof LoginFormState, resolvedValue);
      setErrors((prev) => ({
        ...prev,
        [name]: fieldError
      }));
    }
  };

  const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const resolvedValue = type === 'checkbox' ? checked : value;

    setTouched((prev) => ({
      ...prev,
      [name]: true
    }));

    const fieldError = validateField(name as keyof LoginFormState, resolvedValue);
    setErrors((prev) => ({
      ...prev,
      [name]: fieldError
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setTouched({
      email: true,
      password: true
    });

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors({
        ...formErrors,
        form: 'auth.fixHighlightedErrors'
      });
      setSubmissionUser(null);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const data = await loginUser(formValues.email.trim(), formValues.password);
      setSubmissionUser({
        fullName: data.user.fullName,
        role: data.user.role,
      });
    } catch (err: any) {
      setErrors({
        form: { apiError: err }
      });
      setSubmissionUser(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolvedFormError = resolveFormError(errors.form);
  const submissionFeedback = submissionUser
    ? t('auth.signedInFeedback', {
        name: submissionUser.fullName,
        role: translateRole(submissionUser.role),
      })
    : null;

  return (
    <AuthLayout
      title={t('auth.welcomeBack')}
      subtitle={t('auth.enterCredentials')}
      badgeText={t('auth.staffCustomerPortalBadge')}
      onNavigateHome={() => navigate('prototype')}
    >
      <form onSubmit={handleSubmit} noValidate className="auth-form">
        {/* Error Banner */}
        {resolvedFormError && (
          <div className="auth-alert-banner is-error" role="alert">
            <AlertCircle size={18} className="auth-alert-icon" />
            <div>
              <strong>{t('auth.signInFailed')}</strong>
              <div style={{ fontSize: '12px', marginTop: '2px' }}>{resolvedFormError}</div>
            </div>
          </div>
        )}

        {/* Informative Post-Validation Banner */}
        {submissionFeedback && (
          <div className="auth-alert-banner is-success" role="status">
            <CheckCircle2 size={18} className="auth-alert-icon" />
            <div>
              <strong>{t('auth.validationSuccess')}</strong>
              <div style={{ fontSize: '12px', marginTop: '2px' }}>{submissionFeedback}</div>
            </div>
          </div>
        )}

        {/* Email Field */}
        <AuthInput
          id="login-email"
          name="email"
          label={t('auth.emailOrPhone')}
          type="email"
          value={formValues.email}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.emailOrPhonePlaceholder')}
          required
          autoComplete="email"
          icon={<Mail size={16} />}
          error={touched.email && errors.email ? t(errors.email) : undefined}
          disabled={isSubmitting}
        />

        {/* Password Field */}
        <AuthInput
          id="login-password"
          name="password"
          label={t('auth.password')}
          type="password"
          value={formValues.password}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.passwordPlaceholder')}
          required
          autoComplete="current-password"
          icon={<Lock size={16} />}
          showPasswordToggle
          isPasswordVisible={showPassword}
          onTogglePasswordVisibility={() => setShowPassword((prev) => !prev)}
          error={touched.password && errors.password ? t(errors.password) : undefined}
          disabled={isSubmitting}
        />

        {/* Remember Me & Forgot Password Row */}
        <div className="auth-options-row">
          <AuthCheckbox
            id="login-remember-me"
            name="rememberMe"
            checked={formValues.rememberMe}
            onChange={handleInputChange}
            label={t('auth.rememberMe')}
            disabled={isSubmitting}
          />

          <button
            type="button"
            onClick={() => setIsForgotPasswordOpen(true)}
            className="auth-link-button"
            disabled={isSubmitting}
          >
            {t('auth.forgotPassword')}
          </button>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          className="auth-btn-primary"
          disabled={isSubmitting}
        >
          <LogIn size={18} />
          <span>{isSubmitting ? t('auth.signingIn') : t('auth.signInToOperly')}</span>
        </button>

        {/* Switch to Sign Up */}
        <div className="auth-switch-prompt">
          <span>{t('auth.dontHaveAccount')}</span>{' '}
          <button
            type="button"
            onClick={() => navigate('signup')}
            className="auth-switch-link"
          >
            {t('auth.createAnAccount')}
          </button>
        </div>
      </form>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        isOpen={isForgotPasswordOpen}
        onClose={() => setIsForgotPasswordOpen(false)}
        initialEmail={formValues.email}
      />
    </AuthLayout>
  );
};
