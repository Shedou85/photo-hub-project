import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../../lib/api';
import Button from '../primitives/Button';

const POLL_DELAY = 3000;
const MAX_POLLS = 50; // The server calls an email failed after two minutes
const TEXT_COLORS = { SENT: 'text-emerald-400', FAILED: 'text-red-400', LIMIT: 'text-amber-400' };
const REFUSALS = {
  LINK_EXPIRED: 'clientEmail.linkExpired',
  CLIENT_EMAIL_SENDING: 'clientEmail.alreadySending',
  EMAIL_NOTIFICATIONS_PRO_ONLY: 'collection.emailNotificationsProOnly',
  'Collection not found.': 'clientEmail.notYours', // An administrator can open it, but not send
};

/**
 * Whether the client got an email with the link of the current stage, and a button to send it again.
 *
 * @param {(lastClientEmail: object|null) => void} props.onChange - the server's news about the email
 */
function ClientEmailStatus({ collection, onChange }) {
  const { t, i18n } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const [polls, setPolls] = useState(0);
  const { id, clientEmail, lastClientEmail: last } = collection;
  const isSending = last?.status === 'SENDING' && polls < MAX_POLLS;

  // The server sends the email after it has answered
  useEffect(() => {
    if (!isSending) return undefined;
    let isCurrent = true;
    const timer = setTimeout(async () => {
      const { data } = await api.get(`/collections/${id}`);
      if (!isCurrent) return;
      const news = data?.collection?.lastClientEmail;
      if (data?.status === 'OK' && news?.status !== 'SENDING') onChange(news);
      setPolls((count) => count + 1);
    }, POLL_DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isSending, id, onChange, polls]);

  const send = async () => {
    setIsAsking(true);
    const { data, error, status } = await api.post(`/collections/${id}/client-email`);
    setPolls(0);
    if (!error) {
      onChange(data.lastClientEmail);
    } else {
      toast.error(t(REFUSALS[data?.error] ?? 'clientEmail.sendError'));
      // Sent from another tab, or the connection was lost: the email may be on its way
      if (status === 409 || status === 0) {
        const now = await api.get(`/collections/${id}`);
        if (now.data?.status === 'OK') onChange(now.data.collection.lastClientEmail);
      }
    }
    setIsAsking(false);
  };

  if (!clientEmail && !last) {
    return <p className="m-0 text-xs text-white/60">{t('clientEmail.noAddress')}</p>;
  }

  const time = last && new Date(last.at).toLocaleString(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' });
  const isBusy = isAsking || isSending;

  return (
    <div className="flex flex-col items-center gap-2">
      <p role="status" className={`m-0 text-sm break-words max-w-full ${(!isBusy && TEXT_COLORS[last?.status]) || 'text-white/60'}`}>
        {isBusy ? t('clientEmail.SENDING') : last && t(`clientEmail.${last.status}`, { email: last.to, time })}
      </p>
      {clientEmail && (
        <Button variant="secondary" size="sm" onClick={send} disabled={isBusy}>
          {t(last ? 'clientEmail.sendAgain' : 'clientEmail.send')}
        </Button>
      )}
    </div>
  );
}

export default ClientEmailStatus;
