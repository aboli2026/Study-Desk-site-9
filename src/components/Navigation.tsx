import React from 'react';
import {
  Edit3,
  BookOpen,
  ChevronLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { ActiveTab } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onTabHover?: (tab: ActiveTab) => void;
}

export const Navigation: React.FC<NavigationProps> = React.memo(({
  activeTab,
  onTabChange,
  onTabHover,
}) => {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    {
      id: 'notes',
      label: 'یادداشت‌ها',
      icon: Edit3,
    },
    {
      id: 'settings',
      label: 'تنظیمات',
      icon: SlidersHorizontal,
    },
  ];

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside className="hidden md:flex w-60 lg:w-64 h-full bg-white border border-neutral-200/80 dark:bg-neutral-900 dark:border-neutral-800 rounded-3xl shadow-[0_4px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_32px_-6px_rgba(0,0,0,0.5)] flex-col shrink-0 select-none overflow-hidden">
        {/* Brand Header */}
        <div className="mx-4 pt-4 pb-3.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-3 shrink-0">
          <div className="app-accent-bg w-9 h-9 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-xs transition-all duration-200">
            <BookOpen className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
              میز مطالعه
            </h1>
          </div>
        </div>

        {/* Navigation Items */}
        <nav aria-label="منوی اصلی" className="flex-1 p-3 space-y-1.5 overflow-y-auto custom-column-scroll">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onTabChange(item.id)}
                onPointerEnter={() => onTabHover?.(item.id)}
                onFocus={() => onTabHover?.(item.id)}
                className={`w-full text-right px-3 py-2.5 rounded-2xl cursor-pointer flex items-center justify-between group transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25 dark:focus-visible:ring-white/25 ${
                  isActive
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 shadow-xs'
                    : 'bg-transparent hover:bg-neutral-100/85 dark:hover:bg-neutral-800/75 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-white/15 text-white dark:bg-neutral-900/10 dark:text-neutral-950'
                        : 'bg-neutral-100/90 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 group-hover:bg-neutral-200/70 dark:group-hover:bg-neutral-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-xs md:text-sm font-bold truncate whitespace-nowrap ${
                        isActive ? 'text-white dark:text-neutral-950' : 'text-neutral-800 dark:text-neutral-100'
                      }`}
                    >
                      {item.label}
                    </div>
                  </div>
                </div>

                {isActive && (
                  <ChevronLeft className="w-4 h-4 shrink-0 text-white/70 dark:text-neutral-950/60" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom PWA Install Action (auto-hides when installed) */}
        <div className="px-3.5 pb-3.5 shrink-0 empty:hidden flex justify-center">
          <PWAInstallButton />
        </div>
      </aside>

      {/* Mobile & iPhone Floating Capsule Tab Bar */}
      <nav
        aria-label="ناوبری موبایل"
        className="flex md:hidden absolute left-1/2 -translate-x-1/2 bottom-[max(0.625rem,calc(env(safe-area-inset-bottom)*0.32))] w-fit max-w-[calc(100vw-1rem)] bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border border-neutral-300/80 dark:border-neutral-700/80 rounded-full shadow-[0_10px_28px_-6px_rgba(0,0,0,0.16),0_2px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.65)] shrink-0 p-1.5 gap-1.5 items-center justify-center z-40 select-none"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
              onPointerEnter={() => onTabHover?.(item.id)}
              onFocus={() => onTabHover?.(item.id)}
              className={`min-h-[44px] py-2 px-6 flex items-center justify-center gap-2 rounded-full cursor-pointer transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30 dark:focus-visible:ring-white/30 ${
                isActive
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold leading-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
});
