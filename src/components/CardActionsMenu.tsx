import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

export interface CardActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  disabled?: boolean;
  tone?: 'default' | 'accent' | 'amber' | 'danger';
  active?: boolean;
}

interface CardActionsMenuProps {
  items: CardActionItem[];
  ariaLabel?: string;
}

/**
 * Compact three-dot overflow menu rendered via a portal so it is never clipped
 * by card overflow-hidden, CSS paint containment, or content-visibility: auto.
 */
export const CardActionsMenu: React.FC<CardActionsMenuProps> = ({
  items,
  ariaLabel = 'گزینه‌ها',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    originX: string;
    originY: string;
  }>({ top: 0, left: 0, originX: 'left', originY: 'top' });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const closeMenu = () => setIsOpen(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsVisible(true);
      return;
    } else {
      setIsVisible(false);
      const timer = window.setTimeout(() => {
        setShouldRender(false);
      }, 125);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!shouldRender || !isOpen) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const margin = 12;
      const gap = 6;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const tRect = trigger.getBoundingClientRect();
      const mWidth = menu.offsetWidth || 168;
      const mHeight = menu.offsetHeight || 160;

      // In RTL, the button sits on the left edge of the card, so align the menu's
      // left edge with the trigger's left edge and clamp inside the viewport.
      let left = tRect.left;
      if (left + mWidth > vw - margin) {
        left = vw - margin - mWidth;
      }
      if (left < margin) {
        left = margin;
      }

      const spaceBelow = vh - tRect.bottom - margin;
      const openUpward = spaceBelow < mHeight + gap && tRect.top - margin > spaceBelow;
      const top = openUpward
        ? Math.max(margin, tRect.top - mHeight - gap)
        : Math.min(vh - margin - mHeight, tRect.bottom + gap);

      const triggerCenterX = tRect.left + tRect.width / 2;
      const originX = `${Math.round(Math.max(0, Math.min(mWidth, triggerCenterX - left)))}px`;
      const originY = openUpward ? 'bottom' : 'top';

      setCoords({
        top: Math.round(top),
        left: Math.round(left),
        originX,
        originY,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [shouldRender, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const menuNode =
    shouldRender && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transformOrigin: `${coords.originX} ${coords.originY}`,
            }}
            className={`fixed z-[120] min-w-[164px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-neutral-200/85 dark:border-neutral-700/85 bg-white dark:bg-neutral-900 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.18)] dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.55)] p-1.5 motion-reduce:animate-none ${
              isVisible
                ? 'animate-ios-anchored-expand pointer-events-auto'
                : isOpen
                ? 'opacity-0 pointer-events-none'
                : 'animate-ios-anchored-collapse pointer-events-none'
            }`}
          >
            {items.map((item) => {
              const toneClass = item.disabled
                ? 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                : item.tone === 'danger'
                ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                : item.tone === 'amber' || (item.active && item.id === 'pin')
                ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                : item.active || item.tone === 'accent'
                ? 'text-neutral-950 dark:text-white bg-neutral-100/90 dark:bg-neutral-800/90 hover:bg-neutral-200/80 dark:hover:bg-neutral-700/80'
                : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800';

              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.disabled) return;
                    setIsOpen(false);
                    item.onClick(e);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-right transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400/50 ${toneClass}`}
                >
                  <span className="shrink-0 w-4 h-4 inline-flex items-center justify-center">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="shrink-0 -ml-1">
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400/50 ${
          isOpen
            ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
            : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {menuNode}
    </div>
  );
};
