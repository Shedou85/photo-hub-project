import { useTranslation } from 'react-i18next';
import { SITE_LANGUAGES } from '../i18n';
import { languageName } from '../utils/languageName';
import Select from './primitives/Select';

/** Language of the emails that the client of a collection gets. */
export default function ClientLanguageSelect({ value, onChange, ...props }) {
  const { i18n } = useTranslation();

  return (
    <Select fullWidth value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      {SITE_LANGUAGES.map((code) => (
        <option key={code} value={code}>{languageName(code, i18n.resolvedLanguage)}</option>
      ))}
    </Select>
  );
}
