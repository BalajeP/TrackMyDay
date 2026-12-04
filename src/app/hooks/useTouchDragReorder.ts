import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Shared mobile touch drag-and-drop reorder hook.
 * Uses window-level non-passive touch listeners so dragging keeps working even
 * as React re-renders cards into new positions during live reorder.
 */
export function useTouchDragReorder(
  onReorder: (draggedId: string, targetId: string) => void
) {
  const [touchDraggingId, setTouchDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const stopTouchDrag = useCallback(() => {
    draggingIdRef.current = null;
    setTouchDraggingId(null);
  }, []);

  const startTouchDrag = useCallback((id: string, e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    e.stopPropagation();
    draggingIdRef.current = id;
    setTouchDraggingId(id);
  }, []);

  useEffect(() => {
    if (!touchDraggingId) return;

    const handleTouchMove = (e: TouchEvent) => {
      const currentDraggedId = draggingIdRef.current;
      if (!currentDraggedId || e.touches.length === 0) return;

      e.preventDefault();
      const touch = e.touches[0];
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      const cardEl = el?.closest('[data-reorder-id]') as HTMLElement | null;
      const targetId = cardEl?.dataset?.reorderId;

      if (targetId && targetId !== currentDraggedId) {
        onReorderRef.current(currentDraggedId, targetId);
      }
    };

    const handleTouchEnd = () => {
      stopTouchDrag();
    };

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [touchDraggingId, stopTouchDrag]);

  return {
    touchDraggingId,
    startTouchDrag,
    stopTouchDrag,
  };
}
