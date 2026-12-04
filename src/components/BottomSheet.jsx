import React, { useRef, useState } from 'react';

export function BottomSheet({ onClose, children }) {
  const sheetRef = useRef(null);
  const dragStartYRef = useRef(null);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const onTouchStart = (e) => {
    const el = sheetRef.current;
    if (!el || el.scrollTop > 2) return;
    // Don't hijack drag when user is interacting inside a textarea/input
    if (e.target.closest('textarea, input, select')) return;
    // Don't hijack drag if a nested scrollable container (e.g. .custom-list-scroll) is scrolled down
    let node = e.target;
    while (node && node !== el) {
      if (node.scrollHeight > node.clientHeight + 2 && node.scrollTop > 2) {
        return;
      }
      node = node.parentElement;
    }
    dragStartYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const onTouchMove = (e) => {
    if (dragStartYRef.current === null) return;
    const dy = e.touches[0].clientY - dragStartYRef.current;
    if (dy > 0) {
      setDragY(dy);
    } else {
      setDragY(0);
    }
  };

  const onTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const finalY = dragY;
    dragStartYRef.current = null;
    setIsDragging(false);
    if (finalY > 85) {
      setDragY(0);
      onClose?.();
    } else {
      setDragY(0);
    }
  };

  const sheetStyle =
    dragY > 0
      ? {
          transform: `translateY(${dragY}px)`,
          transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : undefined;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}
