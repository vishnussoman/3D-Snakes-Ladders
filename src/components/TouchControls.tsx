import { ArrowUp, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { VirtualInputState } from '../game/types';

interface TouchControlsProps {
  onInputChange: (partial: Partial<VirtualInputState>) => void;
}

const STICK_MAX_RADIUS = 36;

export function TouchControls({ onInputChange }: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const stickTouchId = useRef<number | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const sprintTouchId = useRef<number | null>(null);
  const jumpTouchId = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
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

  const resetAll = () => {
    stickTouchId.current = null;
    stickPointerId.current = null;
    sprintTouchId.current = null;
    jumpTouchId.current = null;
    setStickActive(false);
    setSprintActive(false);
    setJumpActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onInputChange({ moveX: 0, moveY: 0, sprint: false, jumpPressed: false });
  };

  // Reset stuck virtual thumb states cleanly when Android backgrounds the app
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) resetAll();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const findTouch = (list: React.TouchList, id: number): React.Touch | null => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between safe-touch-pad pt-1"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left: Multi-touch Virtual Analog Joystick tracked by touch.identifier */}
      <div
        ref={baseRef}
        className={`pointer-events-auto relative flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border border-[#ffe0a3]/28 bg-[#0d2b36]/45 shadow-lg transition-opacity duration-150 sm:h-28 sm:w-28 ${
          stickActive ? 'opacity-100' : 'opacity-45'
        }`}
        onTouchStart={(e) => {
          e.stopPropagation();
          if (stickTouchId.current !== null) return;
          const t = e.changedTouches[0];
          if (!t) return;
          stickTouchId.current = t.identifier;
          setStickActive(true);
          updateStick(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          e.stopPropagation();
          if (stickTouchId.current === null) return;
          const t = findTouch(e.changedTouches, stickTouchId.current);
          if (t) updateStick(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          if (stickTouchId.current === null) return;
          if (findTouch(e.changedTouches, stickTouchId.current)) {
            stickTouchId.current = null;
            setStickActive(false);
            setKnobOffset({ x: 0, y: 0 });
            onInputChange({ moveX: 0, moveY: 0 });
          }
        }}
        onTouchCancel={(e) => {
          e.stopPropagation();
          if (stickTouchId.current === null) return;
          if (findTouch(e.changedTouches, stickTouchId.current)) {
            stickTouchId.current = null;
            setStickActive(false);
            setKnobOffset({ x: 0, y: 0 });
            onInputChange({ moveX: 0, moveY: 0 });
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') return;
          e.stopPropagation();
          stickPointerId.current = e.pointerId;
          setStickActive(true);
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== 'mouse' || stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          stickPointerId.current = null;
          setStickActive(false);
          setKnobOffset({ x: 0, y: 0 });
          onInputChange({ moveX: 0, moveY: 0 });
        }}
        onPointerCancel={(e) => {
          if (e.pointerType !== 'mouse' || stickPointerId.current !== e.pointerId) return;
          stickPointerId.current = null;
          setStickActive(false);
          setKnobOffset({ x: 0, y: 0 });
          onInputChange({ moveX: 0, moveY: 0 });
        }}
        aria-label="Movement joystick"
      >
        <div className="pointer-events-none h-16 w-16 rounded-full border border-white/15 sm:h-20 sm:w-20" />
        <div
          className="pointer-events-none absolute h-11 w-11 rounded-full border border-[#00f5d4]/80 bg-[#00f5d4]/35 shadow-md sm:h-12 sm:w-12"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right: Independent Multi-touch Sprint & Jump Buttons */}
      <div className="pointer-events-auto flex items-end gap-2.5 sm:gap-3.5">
        <button
          type="button"
          className={`flex h-12 w-12 touch-none select-none cursor-pointer flex-col items-center justify-center rounded-full border text-[9px] font-bold tracking-wide transition-all duration-150 sm:h-14 sm:w-14 sm:text-[10px] ${
            sprintActive
              ? 'opacity-100 border-[#ffbe76]/90 bg-[#ffbe76]/35 text-[#fff6df] scale-95'
              : 'opacity-48 border-[#ffe0a3]/30 bg-[#0d2b36]/52 text-[#e8f5f0]'
          }`}
          onTouchStart={(e) => {
            e.stopPropagation();
            if (sprintTouchId.current !== null) return;
            const t = e.changedTouches[0];
            if (!t) return;
            sprintTouchId.current = t.identifier;
            setSprintActive(true);
            onInputChange({ sprint: true });
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            if (sprintTouchId.current !== null && findTouch(e.changedTouches, sprintTouchId.current)) {
              sprintTouchId.current = null;
              setSprintActive(false);
              onInputChange({ sprint: false });
            }
          }}
          onTouchCancel={(e) => {
            e.stopPropagation();
            if (sprintTouchId.current !== null && findTouch(e.changedTouches, sprintTouchId.current)) {
              sprintTouchId.current = null;
              setSprintActive(false);
              onInputChange({ sprint: false });
            }
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse') return;
            e.stopPropagation();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            setSprintActive(true);
            onInputChange({ sprint: true });
          }}
          onPointerUp={(e) => {
            if (e.pointerType !== 'mouse') return;
            e.stopPropagation();
            setSprintActive(false);
            onInputChange({ sprint: false });
          }}
          onPointerCancel={(e) => {
            if (e.pointerType !== 'mouse') return;
            setSprintActive(false);
            onInputChange({ sprint: false });
          }}
          aria-label="Sprint"
        >
          <Zap className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span>Run</span>
        </button>

        <button
          type="button"
          className={`flex h-16 w-16 touch-none select-none cursor-pointer flex-col items-center justify-center rounded-full border text-[11px] font-extrabold tracking-wide transition-all duration-150 sm:h-20 sm:w-20 sm:text-xs ${
            jumpActive
              ? 'opacity-100 border-[#00f5d4]/95 bg-[#00f5d4]/38 text-white scale-95'
              : 'opacity-52 border-[#00f5d4]/42 bg-[#0d2b36]/58 text-[#c4fff3]'
          }`}
          onTouchStart={(e) => {
            e.stopPropagation();
            if (jumpTouchId.current !== null) return;
            const t = e.changedTouches[0];
            if (!t) return;
            jumpTouchId.current = t.identifier;
            setJumpActive(true);
            onInputChange({ jumpPressed: true });
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            if (jumpTouchId.current !== null && findTouch(e.changedTouches, jumpTouchId.current)) {
              jumpTouchId.current = null;
              setJumpActive(false);
              onInputChange({ jumpPressed: false });
            }
          }}
          onTouchCancel={(e) => {
            e.stopPropagation();
            if (jumpTouchId.current !== null && findTouch(e.changedTouches, jumpTouchId.current)) {
              jumpTouchId.current = null;
              setJumpActive(false);
              onInputChange({ jumpPressed: false });
            }
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse') return;
            e.stopPropagation();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            setJumpActive(true);
            onInputChange({ jumpPressed: true });
          }}
          onPointerUp={(e) => {
            if (e.pointerType !== 'mouse') return;
            e.stopPropagation();
            setJumpActive(false);
            onInputChange({ jumpPressed: false });
          }}
          onPointerCancel={(e) => {
            if (e.pointerType !== 'mouse') return;
            setJumpActive(false);
            onInputChange({ jumpPressed: false });
          }}
          aria-label="Jump"
        >
          <ArrowUp className="h-5 w-5 sm:h-6 sm:w-6" />
          <span>Jump</span>
        </button>
      </div>
    </div>
  );
}
