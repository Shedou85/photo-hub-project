import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { languageAddress, parseLanguageAddress } from '../utils/languageAddress';

const LANGUAGES = [
  { value: 'lt', label: 'LT' },
  { value: 'en', label: 'EN' },
  { value: 'ru', label: 'RU' },
];

const ARROW_STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * @param {boolean} [keepAddress] - for the app menu: signed-in users have one address for all languages
 */
export default function LanguageSwitcher({ className, keepAddress = false }) {
  const { i18n } = useTranslation();
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();

  const choose = (language) => {
    i18n.changeLanguage(language);
    const address = parseLanguageAddress(pathname);
    if (address && !keepAddress) {
      navigate({ pathname: languageAddress(address.page, language), search, hash }, { replace: true });
    }
  };

  const activeIndex = LANGUAGES.findIndex((l) => l.value === i18n.language);

  // Like native radio buttons: Tab reaches the chosen language, arrows choose another one
  const handleKeyDown = (event, index) => {
    const step = ARROW_STEPS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const next = (index + step + LANGUAGES.length) % LANGUAGES.length;
    event.currentTarget.parentElement.querySelectorAll('[role="radio"]')[next].focus();
    choose(LANGUAGES[next].value);
  };

  return (
    <div
      role="radiogroup"
      aria-label="Language"
      className={`relative flex bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5 ${className || ''}`}
    >
      {/* Sliding active indicator */}
      <div
        className="absolute top-0.5 bottom-0.5 rounded-md segmented-active-bg transition-transform duration-200"
        style={{
          width: `${100 / LANGUAGES.length}%`,
          transform: `translateX(${(activeIndex < 0 ? 0 : activeIndex) * 100}%)`,
        }}
      />

      {LANGUAGES.map((lang, index) => {
        const isActive = i18n.language === lang.value;
        return (
          <button
            key={lang.value}
            role="radio"
            aria-checked={isActive}
            tabIndex={index === Math.max(activeIndex, 0) ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={() => choose(lang.value)}
            className={`relative z-10 px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer bg-transparent border-none transition-colors duration-200 ${
              isActive ? 'text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
}
