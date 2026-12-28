import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../lib/api';

const KNOWN_ERRORS = ['PASSWORD_INCORRECT', 'EMAIL_MISMATCH', 'ADMIN_ACCOUNT', 'ACTIVE_SUBSCRIPTION', 'TOO_MANY_ATTEMPTS'];

/** Asks for the password, or for the email when the account has none, and deletes the account. */
function DeleteAccountModal({ user, onClose, onDeleted }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !deleting) onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [deleting, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!confirmation || deleting) return;
    setDeleting(true);
    setError(null);
    const { error: failure } = await api.delete('/profile/me', {
      body: user.hasPassword ? { password: confirmation } : { email: confirmation },
    });
    if (failure) {
      setError(t(`deleteAccount.errors.${KNOWN_ERRORS.includes(failure) ? failure : 'other'}`));
      setDeleting(false);
      return;
    }
    navigate('/', { replace: true });
    onDeleted();
    toast.success(t('deleteAccount.done'));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget && !deleting) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-surface-dark border border-white/10 rounded-[10px] shadow-xl w-full max-w-md mx-4 px-6 py-5"
      >
        <h3 id="delete-account-title" className="text-base font-semibold text-white mb-2">{t('deleteAccount.title')}</h3>
        <p className="text-sm text-white/70 leading-relaxed mb-4">{t('deleteAccount.warning')}</p>

        <label htmlFor="delete-account-confirmation" className="block mb-1 text-sm font-semibold text-white/70">
          {user.hasPassword ? t('deleteAccount.passwordLabel') : t('deleteAccount.emailLabel', { email: user.email })}
        </label>
        <input
          id="delete-account-confirmation"
          type={user.hasPassword ? 'password' : 'email'}
          autoComplete={user.hasPassword ? 'current-password' : 'off'}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          autoFocus
          aria-describedby={error ? 'delete-account-error' : undefined}
          className="w-full py-2.5 px-4 text-sm text-white bg-white/[0.06] border-[1.5px] border-white/[0.12] focus:border-red-500/70 rounded-lg outline-none transition-colors duration-150 font-sans"
        />
        {error && <p id="delete-account-error" role="alert" className="mt-2 mb-0 text-sm text-red-400">{error}</p>}

        <div className="flex gap-3 justify-end mt-6">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 text-sm rounded-lg border border-white/10 text-white/70 hover:bg-white/[0.06] transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={!confirmation || deleting}
            className="px-4 py-2 text-sm rounded-lg font-medium text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {deleting ? t('deleteAccount.deleting') : t('deleteAccount.confirm')}
          </button>
        </div>
      </form>
    </div>
  );
}

export default DeleteAccountModal;
