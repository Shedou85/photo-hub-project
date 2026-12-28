import { useEffect, useState } from 'react';
import clsx from 'clsx';

/**
 * Narrow bar with links to the page sections, shown once the opening photo is scrolled away.
 * Phones have the contact bar at the bottom instead.
 */
function ProfileNav({ name, sections, headerRef, label, titleClassName }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting));
    observer.observe(headerRef.current);
    return () => observer.disconnect();
  }, [headerRef]);

  const scrollTo = (id) => (e) => {
    e.preventDefault();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  };

  return (
    <nav
      aria-label={label}
      className={clsx(
        'max-sm:hidden fixed inset-x-0 top-0 z-30 bg-viewer border-b border-white/15 motion-safe:transition duration-200',
        !visible && 'invisible -translate-y-full'
      )}
    >
      <div className="max-w-[1400px] mx-auto px-8 flex items-center justify-between gap-8">
        <span className={clsx('text-lg truncate', titleClassName)}>{name}</span>
        <ul className="list-none m-0 p-0 flex shrink-0 gap-6">
          {sections.map(({ id, title }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={scrollTo(id)}
                className="inline-flex items-center min-h-[52px] text-sm text-white/80 hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

export default ProfileNav;
