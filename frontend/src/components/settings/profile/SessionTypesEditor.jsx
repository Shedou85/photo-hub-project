import { useTranslation } from 'react-i18next';
import { TextField } from './formControls';

const MAX_SESSION_TYPES = 12;

/** List of photo sessions the photographer offers: a name and a short description each. */
function SessionTypesEditor({ value, onChange }) {
  const { t } = useTranslation();

  const update = (index, field) => (text) =>
    onChange(value.map((item, i) => (i === index ? { ...item, [field]: text } : item)));

  return (
    <>
      <ul className="list-none m-0 p-0 space-y-4">
        {value.map((item, index) => (
          // Rows have no id and are only added at the end or removed
          <li key={index} className="p-4 rounded-lg border border-white/10 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] md:items-start">
            <TextField
              id={`session-title-${index}`}
              label={t('publicProfile.sessionTitle')}
              placeholder={t('publicProfile.sessionTitlePlaceholder')}
              maxLength={80}
              value={item.title}
              onChange={update(index, 'title')}
            />
            <TextField
              id={`session-description-${index}`}
              label={t('publicProfile.sessionDescription')}
              placeholder={t('publicProfile.sessionDescriptionPlaceholder')}
              maxLength={300}
              multiline
              rows={2}
              value={item.description}
              onChange={update(index, 'description')}
            />
            <button
              type="button"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              aria-label={t('publicProfile.sessionRemove', { title: item.title || index + 1 })}
              className="justify-self-start md:mt-6 min-h-[44px] px-3 text-sm rounded-lg text-red-300 hover:bg-red-500/10 transition-colors"
            >
              {t('publicProfile.remove')}
            </button>
          </li>
        ))}
      </ul>
      {value.length < MAX_SESSION_TYPES && (
        <button
          type="button"
          onClick={() => onChange([...value, { title: '', description: '' }])}
          className="mt-4 min-h-[44px] px-4 text-sm font-semibold rounded-lg border border-white/20 text-white hover:bg-white/[0.08] transition-colors"
        >
          {t('publicProfile.sessionAdd')}
        </button>
      )}
    </>
  );
}

export default SessionTypesEditor;
