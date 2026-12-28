import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';

/** Stores the language a signed-in user reads the site in, so emails come in the same one. */
export function useSaveLanguage() {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const saved = useRef(null);

  useEffect(() => {
    if (!user) {
      saved.current = null;
      return;
    }
    if ((saved.current ?? user.locale) === language) return;
    saved.current = language;
    api.patch('/profile/me', { locale: language });
  }, [user, language]);
}
