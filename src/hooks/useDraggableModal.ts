import { useRef, useState } from 'react';

export function useDraggableModal() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    // Only drag on primary button (left click)
    if (e.button !== 0) return;
    dragStart.current = {
      x: e.clientX - offset.x,
      y: e.clientY - offset.y,
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!dragStart.current) return;
      setOffset({
        x: moveEvent.clientX - dragStart.current.x,
        y: moveEvent.clientY - dragStart.current.y,
      });
    };

    const onPointerUp = () => {
      dragStart.current = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const resetPosition = () => setOffset({ x: 0, y: 0 });

  return {
    style: {
      transform: `translate(${offset.x}px, ${offset.y}px)`,
    },
    handleProps: {
      onPointerDown,
      style: { cursor: 'grab', userSelect: 'none' as const },
    },
    resetPosition,
  };
}