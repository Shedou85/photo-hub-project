import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { api } from '../../lib/api';
import { readableTextColor } from '../../utils/brandingUtils';
import { plainDateIn } from '../../utils/plainDate';
import { BUTTON_CLASSES } from './LinkButtons';

// 16px text keeps iPhones from zooming in when a field is tapped
const FIELD_CLASSES = 'w-full min-h-[48px] px-4 py-3 text-base text-white bg-viewer-raised border border-white/40 rounded-sm [color-scheme:dark] focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-white';

function Field({ label, optional, as: Input = 'input', className, children, ...props }) {
  const id = useId();
  const { t } = useTranslation();
  return (
    // A label that takes two lines must not push its field below the one beside it
    <div className={clsx('min-w-0 flex flex-col justify-end', className)}>
      <label htmlFor={id} className="block mb-1.5 text-white/90">
        {label}
        {optional && <span className="text-viewer-muted"> ({t('inquiry.optional')})</span>}
      </label>
      <Input id={id} required={!optional} className={FIELD_CLASSES} {...props}>{children}</Input>
    </div>
  );
}

/** Message to the photographer, delivered by email. What was typed stays when sending fails. */
function InquiryForm({ username, sessionTypes, accentColor }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState('editing'); // 'editing' | 'sending' | 'sent'
  const [error, setError] = useState(null);
  const sentRef = useRef(null);

  // The form with the focused button is gone, so the focus moves to the confirmation
  useEffect(() => {
    if (state === 'sent') sentRef.current.focus();
  }, [state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    setError(null);
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const { status, error: code } = await api.post(`/u/${encodeURIComponent(username)}/inquiry`, {
      ...fields,
      locale: i18n.language?.slice(0, 2),
    });
    if (status === 200) {
      setState('sent');
    } else {
      setError(code);
      setState('editing');
    }
  };

  if (state === 'sent') {
    return (
      <div ref={sentRef} tabIndex={-1} role="status" className="border border-white/25 rounded-sm p-6 sm:p-8 outline-none">
        <p className="m-0 text-xl text-white">{t('inquiry.sentTitle')}</p>
        <p className="m-0 mt-2 text-white/90">{t('inquiry.sentText')}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-2">
      <Field label={t('inquiry.name')} name="name" autoComplete="name" maxLength={100} />
      <Field label={t('inquiry.email')} name="email" type="email" autoComplete="email" maxLength={191} />
      <Field label={t('inquiry.phone')} name="phone" type="tel" autoComplete="tel" maxLength={30} optional />
      <Field label={t('inquiry.date')} name="date" type="date" min={plainDateIn(0)} optional />
      {sessionTypes.length > 0 && (
        <Field label={t('inquiry.sessionType')} name="sessionType" as="select" optional className="sm:col-span-2">
          <option value="">{t('inquiry.notDecided')}</option>
          {sessionTypes.map(({ title }, index) => <option key={index} value={title}>{title}</option>)}
        </Field>
      )}
      <Field
        label={t('inquiry.message')}
        name="message"
        as="textarea"
        rows={5}
        maxLength={3000}
        placeholder={t('inquiry.messagePlaceholder')}
        className="sm:col-span-2"
      />
      {/* Only robots fill this in */}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <input name="extra" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="sm:col-span-2">
        {error && (
          <p role="alert" className="m-0 mb-4 text-red-300">
            {t([`inquiry.errors.${error}`, 'inquiry.errors.SEND_FAILED'])}
          </p>
        )}
        <button
          type="submit"
          disabled={state === 'sending'}
          className={clsx(BUTTON_CLASSES, 'max-sm:w-full disabled:opacity-60')}
          style={{ backgroundColor: accentColor, color: readableTextColor(accentColor) }}
        >
          {state === 'sending' ? t('inquiry.sending') : t('inquiry.send')}
        </button>
        <p className="m-0 mt-4 text-sm text-viewer-muted max-w-[60ch]">
          {t('inquiry.privacy')}{' '}
          <Link to="/privacy" target="_blank" className="text-white/90 underline underline-offset-4">{t('inquiry.privacyLink')}</Link>
        </p>
      </div>
    </form>
  );
}

export default InquiryForm;
