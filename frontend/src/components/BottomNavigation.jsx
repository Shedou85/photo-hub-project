import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import FeedbackModal from './primitives/FeedbackModal';
import { UNLIMITED_ACCESS } from '../constants/accessMode';

/**
 * Mobile bottom tab navigation bar.
 *
 * Fixed position bottom navigation with the main pages.
 * Items share the width equally and are 56px high.
 * iOS safe area padding applied via env(safe-area-inset-bottom) for home indicator.
 *
 * Uses 24px SVG icons (NOT emoji for cross-platform consistency).
 * Active state: blue background + blue text. Inactive: gray text with hover effect.
 * Accessible: role="navigation", aria-label, aria-current on active link.
 *
 * @component
 * @example
 * <BottomNavigation />
 */

const BottomNavigation = () => {
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const navItems = [
    {
      to: '/collections',
      label: t('nav.collections'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      to: '/profile',
      label: t('nav.profile'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
    {
      to: '/public-profile',
      label: t('nav.publicProfileShort'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.5 3.75 5.5 3.75 9S14.5 18.5 12 21c-2.5-2.5-3.75-5.5-3.75-9S9.5 5.5 12 3Z" />
        </svg>
      ),
    },
    {
      to: '/payments',
      label: t('nav.payments'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
          <line x1="1" y1="10" x2="23" y2="10" />
        </svg>
      ),
    },
    {
      to: '/faq',
      label: t('nav.faq'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      ),
    },
  ];

  const allNavItems = navItems.filter(item => !UNLIMITED_ACCESS || item.to !== '/payments');
  if (user?.role === 'ADMIN') {
    allNavItems.push({
      to: '/admin',
      label: t('nav.admin'),
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    });
  }

  allNavItems.push({
    label: t('feedback.navLabel'),
    onClick: () => setFeedbackOpen(true),
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
  });

  return (
    <>
    <nav
      role="navigation"
      aria-label={t('nav.mainNavigation')}
      className="fixed bottom-0 left-0 right-0 header-glass border-t border-white/[0.06] z-40"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center justify-around">
        {allNavItems.map(({ to, label, icon, onClick }) => {
          if (onClick) {
            return (
              <button
                key={label}
                onClick={onClick}
                className="flex flex-col items-center justify-center gap-1 flex-1 min-w-0 min-h-[56px] px-0.5 py-2 rounded-lg transition-all duration-200 text-white/50 hover:bg-white/[0.05] bg-transparent border-none cursor-pointer"
              >
                {icon}
                <span className="text-[10px] font-semibold max-w-full truncate">{label}</span>
              </button>
            );
          }
          const isActive = location.pathname === to;
          return (
            <Link
              key={to}
              to={to}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 flex-1 min-w-0 min-h-[56px] px-0.5 py-2 rounded-lg transition-all duration-200 no-underline${
                isActive
                  ? ' text-indigo-400 bg-indigo-500/[0.1]'
                  : ' text-white/50 hover:bg-white/[0.05]'
              }`}
            >
              {icon}
              <span className="text-[10px] font-semibold max-w-full truncate">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
    {feedbackOpen && <FeedbackModal onClose={() => setFeedbackOpen(false)} />}
    </>
  );
};

export default BottomNavigation;
