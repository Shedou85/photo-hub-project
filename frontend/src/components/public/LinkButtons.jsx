import clsx from 'clsx';
import { readableTextColor } from '../../utils/brandingUtils';

export const BUTTON_CLASSES = 'inline-flex items-center justify-center min-h-[48px] px-6 rounded-sm font-medium transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
export const OUTLINE_CLASSES = 'bg-black/40 text-white border border-white/40';

/** Links shown as buttons. With `accentColor` the first one stands out as the main action. */
function LinkButtons({ links, accentColor, className, buttonClassName }) {
  return (
    <div className={clsx('flex gap-3', className)}>
      {links.map(({ href, label, external }, index) => {
        const isMain = accentColor && index === 0;
        return (
          <a
            key={href}
            href={href}
            {...(external && { target: '_blank', rel: 'noopener noreferrer nofollow' })}
            className={clsx(BUTTON_CLASSES, !isMain && OUTLINE_CLASSES, buttonClassName)}
            style={isMain ? { backgroundColor: accentColor, color: readableTextColor(accentColor) } : undefined}
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}

export default LinkButtons;
