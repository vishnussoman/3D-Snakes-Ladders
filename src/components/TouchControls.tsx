import { ArrowUp, Zap } from 'lucide-react';
import { useRef, useState } from 'react';
import type { VirtualInputState } from '../game/types';

interface TouchControlsProps {
  onInputChange: (partial: Partial<VirtualInputState>) => void;
}

const STICK_MAX_RADIUS = 38;

export function TouchControls({ onInputChange }: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintActive, setSprintActive] = useState(false);
  const [jumpActive, setJumpActive] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_MAX_RADIUS) {
      dx = (dx / dist) * STICK_MAX_RADIUS;
      dy = (dy / dist) * STICK_MAX_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    onInputChange({
      moveX: dx / STICK_MAX_RADIUS,
      moveY: -dy / STICK_MAX_RADIUS,
    });
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onInputChange({ moveX: 0, moveY: 0 });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-5 pb-6">
      {/* Left: Virtual Analog Joystick */}
      <div
        ref={baseRef}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/20 bg-[#0c1d17]/72 shadow-xl"
        onPointerDown={(e) => {
          e.stopPropagation();
          stickPointerId.current = e.pointerId;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          resetStick();
        }}
        aria-label="Movement joystick"
      >
        <div className="pointer-events-none h-20 w-20 rounded-full border border-white/10" />
        <div
          className="pointer-events-none absolute h-12 w-12 rounded-full border border-[#72f5cd]/70 bg-[#43d9ad]/45 shadow-md"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right: Sprint & Jump Action Buttons */}
      <div className="pointer-events-auto flex items-end gap-3.5">
        <button
          type="button"
          className={`flex h-14 w-14 touch-none cursor-pointer flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-colors ${
            sprintActive
              ? 'border-[#ffd966]/80 bg-[#ffd966]/35 text-[#fff4cc]'
              : 'border-white/20 bg-[#0c1d17]/76 text-[#d2e5d9]'
          }`}
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            setSprintActive(true);
            onInputChange({ sprint: true });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setSprintActive(false);
            onInputChange({ sprint: false });
          }}
          onPointerCancel={() => {
            setSprintActive(false);
            onInputChange({ sprint: false });
          }}
          aria-label="Sprint"
        >
          <Zap className="h-4 w-4" />
          <span>Run</span>
        </button>

        <button
          type="button"
          className={`flex h-20 w-20 touch-none cursor-pointer flex-col items-center justify-center rounded-full border text-xs font-bold transition-colors ${
            jumpActive
              ? 'border-[#7ff7d5]/85 bg-[#4be8b8]/45 text-white'
              : 'border-[#5af2c5]/45 bg-[#123328]/82 text-[#b8fae5]'
          }`}
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            setJumpActive(true);
            onInputChange({ jumpPressed: true });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setJumpActive(false);
            onInputChange({ jumpPressed: false });
          }}
          onPointerCancel={() => {
            setJumpActive(false);
            onInputChange({ jumpPressed: false });
          }}
          aria-label="Jump"
        >
          <ArrowUp className="h-6 w-6" />
          <span>Jump</span>
        </button>
      </div>
    </div>
  );
}
