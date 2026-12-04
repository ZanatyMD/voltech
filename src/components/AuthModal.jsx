import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, User, Mail, Phone, Lock, Loader, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../context/LanguageContext';
import { useOverlayBehavior } from '../hooks/useBodyScrollLock';
import './AuthModal.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidCustomerPhone(raw) {
  const cleaned = raw.replace(/[\s()-]/g, '');
  // Egyptian 11-digit mobile number (010/011/012/015...) or international +E.164 format
  return /^01[0125]\d{8}$/.test(cleaned) || /^\+[1-9]\d{7,14}$/.test(cleaned);
}

export default function AuthModal({ isOpen, onClose, onLoginSuccess }) {
  const {
    loginCustomer,
    registerCustomer,
    resendVerificationEmail,
    clearPendingVerification,
    loading,
  } = useAuth();
  const [isLoginView, setIsLoginView] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationSentTo, setVerificationSentTo] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const { t, isArabic } = useLanguage();

  const handleClose = useCallback(() => {
    clearPendingVerification();
    onClose();
  }, [clearPendingVerification, onClose]);

  useOverlayBehavior(isOpen, handleClose);

  // Reset transient form state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setError('');
      setPassword('');
      setNeedsVerification(false);
      setVerificationSentTo('');
      setResendMessage('');
    }
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResendMessage('');
    setNeedsVerification(false);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    if (isLoginView) {
      if (!cleanEmail || !password.trim()) {
        setError(t.auth_fill_fields);
        return;
      }
      if (!EMAIL_REGEX.test(cleanEmail)) {
        setError(t.auth_invalid_email);
        return;
      }

      const result = await loginCustomer({ email: cleanEmail, password });
      if (result.success) {
        setEmail('');
        setPassword('');
        if (onLoginSuccess) {
          onLoginSuccess();
        } else {
          onClose();
        }
      } else if (result.needsVerification) {
        setNeedsVerification(true);
        setError(t.auth_verify_required);
      } else {
        setError(result.error);
      }
      return;
    }

    // Registration validation: all 4 fields required
    if (!cleanName || !cleanEmail || !cleanPhone || !password.trim()) {
      setError(t.auth_fill_fields);
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError(t.auth_invalid_email);
      return;
    }
    if (!isValidCustomerPhone(cleanPhone)) {
      setError(t.auth_phone_digits);
      return;
    }
    if (password.length < 6) {
      setError(t.auth_password_min);
      return;
    }

    const result = await registerCustomer({
      name: cleanName,
      email: cleanEmail,
      password,
      phone: cleanPhone,
    });

    if (result.success) {
      setVerificationSentTo(cleanEmail);
      setName('');
      setPhone('');
      setPassword('');
    } else {
      setError(result.error);
    }
  };

  const handleResend = async () => {
    setError('');
    setResendMessage('');
    const result = await resendVerificationEmail();
    if (result.success) {
      setResendMessage(t.auth_verification_resent);
    } else {
      setError(result.error);
    }
  };

  const toggleView = () => {
    clearPendingVerification();
    setIsLoginView((prev) => !prev);
    setError('');
    setNeedsVerification(false);
    setVerificationSentTo('');
    setResendMessage('');
    setPassword('');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="auth-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={handleClose}
        >
          <motion.div
            className="auth-modal"
            role="dialog"
            aria-modal="true"
            dir={isArabic ? 'rtl' : 'ltr'}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="auth-modal-close" aria-label="Close" onClick={handleClose}>
              <X size={20} />
            </button>

            {verificationSentTo ? (
              <div className="auth-verification-panel">
                <div className="auth-verification-icon">
                  <CheckCircle2 size={36} />
                </div>
                <h2>{t.auth_verification_sent_title}</h2>
                <p className="auth-verification-email">{verificationSentTo}</p>
                <p className="auth-verification-text">{t.auth_verification_sent_desc}</p>
                <div className="auth-spam-note">{t.auth_check_spam}</div>
                <button
                  type="button"
                  className="btn btn-primary auth-btn"
                  onClick={() => {
                    setVerificationSentTo('');
                    setIsLoginView(true);
                  }}
                >
                  {t.auth_back_to_login}
                </button>
              </div>
            ) : (
              <>
                <h2>{isLoginView ? t.auth_welcome : t.auth_create}</h2>
                <p>{isLoginView ? t.auth_login_desc : t.auth_register_desc}</p>

                {error && (
                  <div className={`auth-error ${needsVerification ? 'auth-warning' : ''}`}>
                    {needsVerification && <AlertTriangle size={16} style={{ flexShrink: 0 }} />}
                    <span>{error}</span>
                  </div>
                )}

                {resendMessage && <div className="auth-success">{resendMessage}</div>}

                {needsVerification && (
                  <button
                    type="button"
                    className="btn btn-secondary auth-resend-btn"
                    onClick={handleResend}
                    disabled={loading}
                  >
                    <RefreshCw size={15} className={loading ? 'spin' : ''} />
                    <span>{t.auth_resend_verification}</span>
                  </button>
                )}

                <form className="auth-form" onSubmit={handleSubmit}>
                  {!isLoginView && (
                    <div className="auth-input-group">
                      <User size={18} className="auth-input-icon" />
                      <input
                        type="text"
                        placeholder={t.auth_name_placeholder}
                        className="auth-input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                        required
                      />
                    </div>
                  )}

                  <div className="auth-input-group">
                    <Mail size={18} className="auth-input-icon" />
                    <input
                      type="email"
                      placeholder={t.auth_email_placeholder}
                      className="auth-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </div>

                  {!isLoginView && (
                    <div className="auth-input-group">
                      <Phone size={18} className="auth-input-icon" />
                      <input
                        type="tel"
                        placeholder={t.auth_phone_placeholder}
                        className="auth-input"
                        value={phone}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9+\-\s()]/g, '');
                          if (val.length <= 18) setPhone(val);
                        }}
                        autoComplete="tel"
                        required
                      />
                    </div>
                  )}

                  <div className="auth-input-group">
                    <Lock size={18} className="auth-input-icon" />
                    <input
                      type="password"
                      placeholder={t.auth_password_placeholder}
                      className="auth-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={isLoginView ? 'current-password' : 'new-password'}
                      required
                    />
                  </div>

                  <button type="submit" className="btn btn-primary auth-btn" disabled={loading}>
                    {loading ? (
                      <Loader size={18} className="spin" />
                    ) : isLoginView ? (
                      t.auth_login_btn
                    ) : (
                      t.auth_register_btn
                    )}
                  </button>
                </form>

                <div className="auth-toggle">
                  {isLoginView ? t.auth_no_account : t.auth_have_account}
                  <button type="button" className="auth-toggle-btn" onClick={toggleView}>
                    {isLoginView ? t.auth_register_btn : t.auth_login_btn}
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
