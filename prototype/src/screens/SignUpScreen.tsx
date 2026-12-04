import React, { useState } from 'react';
import { User, Mail, Phone, Lock, UserPlus, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { AuthInput } from '../components/auth/AuthInput';
import { AuthCheckbox } from '../components/auth/AuthCheckbox';
import { PasswordStrengthMeter, evaluatePassword } from '../components/auth/PasswordStrengthMeter';
import { TermsModal } from '../components/auth/TermsModal';
import { useMockStore } from '../store/mockStore';
import { MockStoreHook } from '../types/store';
import { useLanguage } from '../context/LanguageContext';

export interface SignUpFormState {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  agreeToTerms: boolean;
}

type ErrorSpec = string | { apiError: any };

export interface SignUpFormErrors {
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  password?: string;
  confirmPassword?: string;
  agreeToTerms?: string;
  form?: ErrorSpec;
}

export const SignUpScreen: React.FC = () => {
  const { navigate, registerUser } = useMockStore() as MockStoreHook & {
    registerUser: (payload: any) => Promise<any>;
  };
  const { t, translateApiError } = useLanguage();

  const [formValues, setFormValues] = useState<SignUpFormState>({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
    agreeToTerms: false
  });

  const [errors, setErrors] = useState<SignUpFormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [submissionUserName, setSubmissionUserName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateField = (name: keyof SignUpFormState, value: string | boolean): string | undefined => {
    switch (name) {
      case 'fullName': {
        const str = (value as string).trim();
        if (!str) return 'auth.fullNameRequired';
        if (str.length < 2) return 'auth.fullNameMin2';
        return undefined;
      }

      case 'email': {
        const str = (value as string).trim();
        if (!str) return 'auth.emailRequired';
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(str)) {
          return 'auth.emailInvalid';
        }
        return undefined;
      }

      case 'phoneNumber': {
        const str = (value as string).trim();
        if (!str) return 'auth.phoneRequired';
        // Match standard Vietnamese & international phone patterns (9 to 15 digits)
        const digitsOnly = str.replace(/[\s\-.()]/g, '');
        const phoneRegex = /^\+?[0-9]{9,15}$/;
        if (!phoneRegex.test(digitsOnly)) {
          return 'auth.phoneInvalid';
        }
        return undefined;
      }

      case 'password': {
        const str = value as string;
        if (!str) return 'auth.passwordRequired';
        if (str.length < 8) return 'auth.passwordMin8';
        const { score } = evaluatePassword(str, t);
        if (score < 2) {
          return 'auth.passwordTooWeak';
        }
        return undefined;
      }

      case 'confirmPassword': {
        const str = value as string;
        if (!str) return 'auth.confirmPasswordRequired';
        if (str !== formValues.password) {
          return 'auth.passwordsDoNotMatch';
        }
        return undefined;
      }

      case 'agreeToTerms': {
        const checked = Boolean(value);
        if (!checked) {
          return 'auth.mustAcceptTerms';
        }
        return undefined;
      }

      default:
        return undefined;
    }
  };

  const validateForm = (): SignUpFormErrors => {
    const newErrors: SignUpFormErrors = {};

    const fnErr = validateField('fullName', formValues.fullName);
    if (fnErr) newErrors.fullName = fnErr;

    const emailErr = validateField('email', formValues.email);
    if (emailErr) newErrors.email = emailErr;

    const phoneErr = validateField('phoneNumber', formValues.phoneNumber);
    if (phoneErr) newErrors.phoneNumber = phoneErr;

    const passErr = validateField('password', formValues.password);
    if (passErr) newErrors.password = passErr;

    const confErr = validateField('confirmPassword', formValues.confirmPassword);
    if (confErr) newErrors.confirmPassword = confErr;

    const termsErr = validateField('agreeToTerms', formValues.agreeToTerms);
    if (termsErr) newErrors.agreeToTerms = termsErr;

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

    setFormValues((prev) => {
      const updated = { ...prev, [name]: resolvedValue };
      return updated;
    });

    if (submissionUserName) {
      setSubmissionUserName(null);
    }

    if (touched[name]) {
      const fieldError = validateField(name as keyof SignUpFormState, resolvedValue);
      setErrors((prev) => ({
        ...prev,
        [name]: fieldError
      }));
    }

    // Special case: if changing password, re-check confirmPassword if touched
    if (name === 'password' && touched.confirmPassword) {
      if (formValues.confirmPassword && formValues.confirmPassword !== value) {
        setErrors((prev) => ({
          ...prev,
          confirmPassword: 'auth.passwordsDoNotMatch'
        }));
      } else if (formValues.confirmPassword && formValues.confirmPassword === value) {
        setErrors((prev) => ({
          ...prev,
          confirmPassword: undefined
        }));
      }
    }
  };

  const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const resolvedValue = type === 'checkbox' ? checked : value;

    setTouched((prev) => ({
      ...prev,
      [name]: true
    }));

    const fieldError = validateField(name as keyof SignUpFormState, resolvedValue);
    setErrors((prev) => ({
      ...prev,
      [name]: fieldError
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setTouched({
      fullName: true,
      email: true,
      phoneNumber: true,
      password: true,
      confirmPassword: true,
      agreeToTerms: true
    });

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors({
        ...formErrors,
        form: 'auth.reviewHighlightedErrors'
      });
      setSubmissionUserName(null);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const data = await registerUser({
        fullName: formValues.fullName.trim(),
        email: formValues.email.trim(),
        phoneNumber: formValues.phoneNumber.trim(),
        password: formValues.password,
        confirmPassword: formValues.confirmPassword,
      });
      setSubmissionUserName(data.user.fullName);
    } catch (err: any) {
      setErrors({
        form: { apiError: err }
      });
      setSubmissionUserName(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolvedFormError = resolveFormError(errors.form);
  const submissionFeedback = submissionUserName
    ? t('auth.welcomeAccountCreated', { name: submissionUserName })
    : null;

  return (
    <AuthLayout
      title={t('auth.createAccountTitle')}
      subtitle={t('auth.createAccountSubtitle')}
      badgeText={t('auth.staffCustomerRegBadge')}
      onNavigateHome={() => navigate('prototype')}
    >
      <form onSubmit={handleSubmit} noValidate className="auth-form">
        {/* Error Banner */}
        {resolvedFormError && (
          <div className="auth-alert-banner is-error" role="alert">
            <AlertCircle size={18} className="auth-alert-icon" />
            <div>
              <strong>{t('auth.formValidationIncomplete')}</strong>
              <div style={{ fontSize: '12px', marginTop: '2px' }}>{resolvedFormError}</div>
            </div>
          </div>
        )}

        {/* Informative Post-Validation Banner */}
        {submissionFeedback && (
          <div className="auth-alert-banner is-success" role="status">
            <CheckCircle2 size={18} className="auth-alert-icon" />
            <div>
              <strong>{t('auth.accountDataValidated')}</strong>
              <div style={{ fontSize: '12px', marginTop: '2px' }}>{submissionFeedback}</div>
            </div>
          </div>
        )}

        {/* Full Name Field */}
        <AuthInput
          id="signup-fullname"
          name="fullName"
          label={t('auth.fullNameLabel')}
          type="text"
          value={formValues.fullName}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.fullNamePlaceholder')}
          required
          autoComplete="name"
          icon={<User size={16} />}
          error={touched.fullName && errors.fullName ? t(errors.fullName) : undefined}
          disabled={isSubmitting}
        />

        {/* Email Field */}
        <AuthInput
          id="signup-email"
          name="email"
          label={t('auth.emailLabel')}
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

        {/* Phone Number Field */}
        <AuthInput
          id="signup-phone"
          name="phoneNumber"
          label={t('auth.phoneLabel')}
          type="tel"
          value={formValues.phoneNumber}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.phonePlaceholder')}
          required
          autoComplete="tel"
          icon={<Phone size={16} />}
          helperText={t('auth.phoneHelper')}
          error={touched.phoneNumber && errors.phoneNumber ? t(errors.phoneNumber) : undefined}
          disabled={isSubmitting}
        />

        {/* Password Field */}
        <AuthInput
          id="signup-password"
          name="password"
          label={t('auth.password')}
          type="password"
          value={formValues.password}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.createStrongPasswordPlaceholder')}
          required
          autoComplete="new-password"
          icon={<Lock size={16} />}
          showPasswordToggle
          isPasswordVisible={showPassword}
          onTogglePasswordVisibility={() => setShowPassword((prev) => !prev)}
          error={touched.password && errors.password ? t(errors.password) : undefined}
          disabled={isSubmitting}
        />

        {/* Password Strength Indicator */}
        <PasswordStrengthMeter password={formValues.password} />

        {/* Confirm Password Field */}
        <AuthInput
          id="signup-confirm-password"
          name="confirmPassword"
          label={t('auth.confirmPasswordLabel')}
          type="password"
          value={formValues.confirmPassword}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={t('auth.confirmPasswordPlaceholder')}
          required
          autoComplete="new-password"
          icon={<Lock size={16} />}
          showPasswordToggle
          isPasswordVisible={showConfirmPassword}
          onTogglePasswordVisibility={() => setShowConfirmPassword((prev) => !prev)}
          error={touched.confirmPassword && errors.confirmPassword ? t(errors.confirmPassword) : undefined}
          disabled={isSubmitting}
        />

        {/* Terms and Conditions Checkbox */}
        <AuthCheckbox
          id="signup-terms"
          name="agreeToTerms"
          checked={formValues.agreeToTerms}
          onChange={handleInputChange}
          required
          disabled={isSubmitting}
          label={
            <span>
              {t('auth.agreePrefix')}{' '}
              <button
                type="button"
                onClick={() => setIsTermsModalOpen(true)}
                className="auth-inline-link"
              >
                {t('auth.termsAndConditions')}
              </button>{' '}
              {t('auth.andPrivacyPolicy')}
            </span>
          }
          error={touched.agreeToTerms && errors.agreeToTerms ? t(errors.agreeToTerms) : undefined}
        />

        {/* Submit Button */}
        <button
          type="submit"
          className="auth-btn-primary"
          disabled={isSubmitting}
        >
          <UserPlus size={18} />
          <span>{isSubmitting ? t('auth.creatingAccount') : t('auth.createAccountBtn')}</span>
        </button>

        {/* Switch to Login */}
        <div className="auth-switch-prompt">
          <span>{t('auth.alreadyHaveAccount')}</span>{' '}
          <button
            type="button"
            onClick={() => navigate('login')}
            className="auth-switch-link"
          >
            {t('auth.signIn')}
          </button>
        </div>
      </form>

      {/* Terms and Conditions Modal */}
      <TermsModal
        isOpen={isTermsModalOpen}
        onClose={() => setIsTermsModalOpen(false)}
        onAccept={() => {
          setFormValues((prev) => ({ ...prev, agreeToTerms: true }));
          setErrors((prev) => ({ ...prev, agreeToTerms: undefined }));
        }}
      />
    </AuthLayout>
  );
};
