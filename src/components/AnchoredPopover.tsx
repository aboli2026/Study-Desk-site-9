import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface AnchoredPopoverProps {
  isOpen: boolean;
  align?: 'right' | 'left';
  className?: string;
  children: React.ReactNode;
}

/**
 * Anchored popover that smoothly expands out from its trigger button
 * and collapses back into the exact same trigger position when closed,
 * while automatically clamping to stay inside the viewport on narrow screens.
 */
export const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  isOpen,
  align = 'right',
  className = '',
  children,
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [resolvedAlign, setResolvedAlign] = useState<'right' | 'left'>(align);
  const [offsetX, setOffsetX] = useState(0);
  const [originX, setOriginX] = useState<string>(align === 'left' ? 'left' : 'right');
  const popoverRef = useRef<HTMLDivElement | null>(null);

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

    const updatePlacement = () => {
      const el = popoverRef.current;
      const parent = el?.parentElement;
      if (!el || !parent) return;

      const margin = 12;
      const vw = window.innerWidth;
      const parentRect = parent.getBoundingClientRect();
      const popWidth = el.offsetWidth;

      // Determine whether left-aligned (expands rightward) or right-aligned (expands leftward) fits better
      const leftAlignedRightEdge = parentRect.left + popWidth;
      const rightAlignedLeftEdge = parentRect.right - popWidth;

      const leftFits = parentRect.left >= margin && leftAlignedRightEdge <= vw - margin;
      const rightFits = rightAlignedLeftEdge >= margin && parentRect.right <= vw - margin;

      let chosen: 'left' | 'right' = align;
      if (align === 'left' && !leftFits && rightFits) {
        chosen = 'right';
      } else if (align === 'right' && !rightFits && leftFits) {
        chosen = 'left';
      } else if (!leftFits && !rightFits) {
        // Choose whichever side leaves less overflow
        const leftOverflow = Math.max(0, leftAlignedRightEdge - (vw - margin)) + Math.max(0, margin - parentRect.left);
        const rightOverflow = Math.max(0, margin - rightAlignedLeftEdge) + Math.max(0, parentRect.right - (vw - margin));
        chosen = rightOverflow <= leftOverflow ? 'right' : 'left';
      }

      const rawLeft = chosen === 'left' ? parentRect.left : parentRect.right - popWidth;
      let shift = 0;
      if (rawLeft < margin) {
        shift = margin - rawLeft;
      } else if (rawLeft + popWidth > vw - margin) {
        shift = vw - margin - (rawLeft + popWidth);
      }

      const finalLeft = rawLeft + shift;
      const triggerCenterX = parentRect.left + parentRect.width / 2;
      const originPx = Math.max(0, Math.min(popWidth, triggerCenterX - finalLeft));

      setResolvedAlign(chosen);
      setOffsetX(Math.round(shift));
      setOriginX(`${Math.round(originPx)}px`);
    };

    updatePlacement();
    window.addEventListener('resize', updatePlacement);
    return () => window.removeEventListener('resize', updatePlacement);
  }, [shouldRender, isOpen, align]);

  if (!shouldRender) return null;

  const sideStyle: React.CSSProperties =
    resolvedAlign === 'left'
      ? { left: offsetX, right: 'auto' }
      : { right: -offsetX, left: 'auto' };

  return (
    <div
      ref={popoverRef}
      onClick={(e) => e.stopPropagation()}
      style={{
        ...sideStyle,
        transformOrigin: `${originX} top`,
      }}
      className={`absolute top-full mt-1.5 max-w-[calc(100vw-1.5rem)] z-50 motion-reduce:animate-none ${
        isVisible
          ? 'animate-ios-anchored-expand pointer-events-auto'
          : isOpen
          ? 'opacity-0 pointer-events-none'
          : 'animate-ios-anchored-collapse pointer-events-none'
      } ${className}`}
    >
      {children}
    </div>
  );
};
