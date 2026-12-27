import { useTranslation } from 'react-i18next';
import { PROFILE_LANGUAGES, languageName } from '../../../utils/languageName';

function LanguagePicker({ value, onChange }) {
  const { t, i18n } = useTranslation();

  const toggle = (code) =>
    onChange(PROFILE_LANGUAGES.filter((item) => (item === code ? !value.includes(code) : value.includes(item))));

  return (
    <fieldset className="border-0 p-0 m-0">
      <legend className="p-0 mb-2 text-sm font-semibold text-white/70">{t('publicProfile.languages')}</legend>
      <div className="flex flex-wrap gap-2">
        {PROFILE_LANGUAGES.map((code) => (
          <label key={code} className="cursor-pointer">
            <input type="checkbox" checked={value.includes(code)} onChange={() => toggle(code)} className="peer sr-only" />
            <span className="inline-flex items-center min-h-[40px] px-3.5 rounded-lg border border-white/20 text-sm text-white/80 transition-colors hover:bg-white/[0.06] peer-checked:bg-indigo-500/25 peer-checked:border-indigo-400 peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-white">
              {languageName(code, i18n.language)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default LanguagePicker;
