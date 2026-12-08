import React, { useRef, useState, useCallback } from 'react';

export interface UseSwipeBackGestureOptions {
  enabled?: boolean;
  onBack?: () => void;
  thresholdPx?: number;
}

function shouldIgnoreSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;

  if (
    target.closest(
      'input, textarea, select, option, [contenteditable="true"], [data-no-swipe="true"], video, audio, [data-pinch-zoomed="true"]'
    )
  ) {
    return true;
  }

  let el: HTMLElement | null = target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 6
    ) {
      return true;
    }
    el = el.parentElement;
  }

  return false;
}

export function useSwipeBackGesture({
  enabled = true,
  onBack,
  thresholdPx = 82
}: UseSwipeBackGestureOptions) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isLeaving, setIsLeaving] = useState<'left' | 'right' | null>(null);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lockRef = useRef<'none' | 'horizontal' | 'rejected'>('none');
  const activeRef = useRef(false);

  const resetGesture = useCallback(() => {
    activeRef.current = false;
    lockRef.current = 'none';
    setIsDragging(false);
    setOffsetX(0);
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || !onBack || isLeaving) return;
      if (e.touches.length !== 1) {
        lockRef.current = 'rejected';
        return;
      }
      if (shouldIgnoreSwipeTarget(e.target)) {
        lockRef.current = 'rejected';
        return;
      }

      const touch = e.touches[0];
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      startTimeRef.current = Date.now();
      lockRef.current = 'none';
      activeRef.current = true;
    },
    [enabled, onBack, isLeaving]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || !onBack || !activeRef.current || isLeaving) return;
      if (e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startXRef.current;
      const dy = touch.clientY - startYRef.current;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (lockRef.current === 'rejected') return;

      if (lockRef.current === 'none') {
        if (absDx < 14 && absDy < 14) return;
        if (absDy >= absDx * 0.85) {
          lockRef.current = 'rejected';
          return;
        }
        if (absDx > 16 && absDx > absDy * 1.35) {
          lockRef.current = 'horizontal';
          setIsDragging(true);
        } else {
          return;
        }
      }

      if (lockRef.current === 'horizontal') {
        const damped = Math.max(-220, Math.min(220, dx * 0.88));
        setOffsetX(damped);
      }
    },
    [enabled, onBack, isLeaving, resetGesture]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled || !onBack || !activeRef.current) {
        resetGesture();
        return;
      }

      const wasHorizontal = lockRef.current === 'horizontal';
      const touch = e.changedTouches?.[0];
      const finalDx = touch ? touch.clientX - startXRef.current : offsetX;
      const elapsed = Math.max(1, Date.now() - startTimeRef.current);
      const velocity = Math.abs(finalDx) / elapsed;

      activeRef.current = false;
      lockRef.current = 'none';
      setIsDragging(false);

      if (!wasHorizontal) {
        setOffsetX(0);
        return;
      }

      const shouldTrigger =
        Math.abs(finalDx) >= thresholdPx ||
        (Math.abs(finalDx) >= 48 && velocity >= 0.45);

      if (shouldTrigger) {
        const dir: 'left' | 'right' = finalDx < 0 ? 'left' : 'right';
        setIsLeaving(dir);
        setOffsetX(dir === 'left' ? -240 : 240);
        try {
          navigator.vibrate?.(10);
        } catch {}

        window.setTimeout(() => {
          setIsLeaving(null);
          setOffsetX(0);
          onBack();
        }, 145);
      } else {
        setOffsetX(0);
      }
    },
    [enabled, onBack, offsetX, thresholdPx, resetGesture]
  );

  const onTouchCancel = useCallback(() => {
    resetGesture();
  }, [resetGesture]);

  const progress = Math.min(1, Math.abs(offsetX) / Math.max(1, thresholdPx));
  const direction: 'left' | 'right' | null =
    offsetX < -8 ? 'left' : offsetX > 8 ? 'right' : null;

  const gestureStyle: React.CSSProperties =
    offsetX !== 0 || isLeaving
      ? {
          transform: `translate3d(${offsetX}px, 0, 0)`,
          opacity: isLeaving ? 0 : Math.max(0.72, 1 - progress * 0.25),
          transition: isDragging
            ? 'none'
            : 'transform 165ms cubic-bezier(0.22, 1, 0.36, 1), opacity 165ms ease',
          willChange: 'transform, opacity'
        }
      : {
          transition: isDragging
            ? 'none'
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
        };

  return {
    gestureHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel
    },
    gestureStyle,
    offsetX,
    isDragging,
    isLeaving,
    progress,
    direction
  };
}
