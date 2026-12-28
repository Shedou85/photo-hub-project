import { useTranslation } from 'react-i18next';
import { DEFAULT_COVER_FOCUS, focusPosition } from '../../../utils/coverFocus';

const FRAMES = [
  { id: 'coverDesktop', className: 'w-56 aspect-[16/9]' },
  { id: 'coverPhone', className: 'w-[59px] aspect-[375/800]' },
];

/** How the cover is cropped on a computer and on a phone. */
export function CoverFrames({ url, focus }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-end gap-4">
      {FRAMES.map(({ id, className }) => (
        <figure key={id} className="m-0">
          <div className={`${className} rounded-lg overflow-hidden bg-white/[0.06] border border-white/15`}>
            {url && <img src={url} alt="" className="w-full h-full object-cover" style={focusPosition(focus)} />}
          </div>
          <figcaption className="mt-1.5 text-xs text-white/60">{t(`publicProfile.${id}`)}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** The whole photo; a click marks the point that must stay visible. The sliders do the same from the keyboard. */
export function FocusPicker({ url, focus, onChange }) {
  const { t } = useTranslation();
  const point = focus || DEFAULT_COVER_FOCUS;

  const handleClick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const percent = (position, size) => Math.min(100, Math.max(0, Math.round((position / size) * 100)));
    onChange({ x: percent(e.clientX - box.left, box.width), y: percent(e.clientY - box.top, box.height) });
  };

  return (
    <div className="mt-6">
      <p className="m-0 text-sm font-semibold text-white/70">{t('publicProfile.focus')}</p>
      <p className="m-0 mt-1 mb-3 text-xs text-white/60">{t('publicProfile.focusHint')}</p>
      <div className="flex flex-col sm:flex-row gap-5 sm:items-center">
        <div className="relative w-fit cursor-crosshair" onClick={handleClick}>
          <img src={url} alt="" draggable={false} className="block max-w-full max-h-[280px] rounded-lg" />
          <span
            aria-hidden="true"
            className="absolute w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_2px_rgba(0,0,0,0.6)] pointer-events-none"
            style={{ left: `${point.x}%`, top: `${point.y}%` }}
          />
        </div>
        <div className="w-full sm:w-56 space-y-3">
          {[['x', 'focusX'], ['y', 'focusY']].map(([axis, label]) => (
            <label key={axis} className="block text-xs text-white/70">
              {t(`publicProfile.${label}`)}
              <input
                type="range"
                min="0"
                max="100"
                value={point[axis]}
                onChange={(e) => onChange({ ...point, [axis]: Number(e.target.value) })}
                className="block w-full h-8 accent-indigo-500 cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
