"use client";

import { useRef, useState } from "react";
import { cn } from "cn";

const REVEAL = 76;

export function SwipeEdit({ onEdit, className, children }: { onEdit: () => void; className?: string; children: React.ReactNode }) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; offset: number; dragging: boolean } | null>(null);
  const offsetRef = useRef(0);
  const open = offset > REVEAL / 2;

  function slide(next: number) {
    const clamped = Math.max(0, Math.min(REVEAL, next));
    offsetRef.current = clamped;
    setOffset(clamped);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    startRef.current = { x: event.clientX, y: event.clientY, offset: offsetRef.current, dragging: false };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.dragging) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        startRef.current = null;
        return;
      }
      start.dragging = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    slide(start.offset + dx);
  }

  function onPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    const start = startRef.current;
    startRef.current = null;
    if (!start?.dragging) return;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    slide(offsetRef.current > REVEAL / 2 ? REVEAL : 0);
  }

  return (
    <div className={cn("relative overflow-hidden rounded-[1.75rem]", className)}>
      <button
        type="button"
        className="absolute inset-y-0 left-0 flex w-[4.75rem] items-center justify-center bg-primary text-sm text-primary-foreground"
        tabIndex={open ? 0 : -1}
        onClick={onEdit}
      >
        更改
      </button>
      <div
        className={`relative z-10 touch-pan-y ${dragging ? "" : "transition-transform duration-200 ease-out"}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={() => {
          if (open) slide(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}
