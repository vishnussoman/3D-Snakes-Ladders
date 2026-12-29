import { Crown, Eye, Gift } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type {
  FloatingPopup,
  NameplateInfo,
  NearbyGiftInfo,
  SpeechBubbleInfo,
} from '../game/types';

interface GiftOverlayProps {
  nearbyGift: NearbyGiftInfo | null;
  popups: FloatingPopup[];
  nameplates: NameplateInfo[];
  speechBubbles: SpeechBubbleInfo[];
  showTouchControls: boolean;
  onQuickOpen: () => void;
  onInspectChange: (held: boolean) => void;
}

const RING_RADIUS = 17;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function GiftOverlay({
  nearbyGift,
  popups,
  nameplates,
  speechBubbles,
  showTouchControls,
  onQuickOpen,
  onInspectChange,
}: GiftOverlayProps) {
  const inspectTouchId = useRef<number | null>(null);
  const lastTouchOpenAt = useRef<number>(0);

  // Release stuck touch hold if the Inspect button unmounts or swaps gifts mid-touch
  useEffect(() => {
    return () => {
      if (inspectTouchId.current !== null) {
        inspectTouchId.current = null;
        onInspectChange(false);
      }
    };
  }, [nearbyGift?.id, onInspectChange]);

  const tellHint =
    nearbyGift?.revealedOutcome === 'ladder'
      ? { text: 'Rising Breeze', color: 'text-[#5cf2ff]' }
      : nearbyGift?.revealedOutcome === 'snake'
        ? { text: 'Faint Hiss', color: 'text-[#7ef279]' }
        : nearbyGift?.revealedOutcome === 'points'
          ? { text: 'Warm Sparkle', color: 'text-[#ffd966]' }
          : null;

  const progress = nearbyGift?.inspectProgress ?? 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  // Clamp world-projected prompt cleanly inside viewport when on desktop
  const clampedX = nearbyGift
    ? Math.min(window.innerWidth - 130, Math.max(130, nearbyGift.screenX))
    : 0;
  const clampedY = nearbyGift
    ? Math.min(window.innerHeight - 170, Math.max(96, nearbyGift.screenY))
    : 0;

  return (
    <>
      {/* 3D-to-2D Projected Rival Nameplates */}
      <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
        {nameplates.map((np) => (
          <div
            key={np.id}
            className="absolute left-0 top-0 flex items-center gap-1.5 rounded-full border bg-[#061317]/84 px-2 py-0.5 text-[10px] font-bold text-[#f2faf5] shadow-md whitespace-nowrap will-change-transform"
            style={{
              transform: `translate3d(${np.screenX}px, ${np.screenY}px, 0) translate(-50%, -100%)`,
              opacity: np.opacity,
              borderColor: np.color,
            }}
          >
            {np.isLeader && <Crown className="h-2.5 w-2.5 shrink-0 text-[#ffd966]" />}
            <span
              className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white/40"
              style={{ backgroundColor: np.color }}
            />
            <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">{np.name}</span>
            <span className="rounded bg-black/45 px-1 font-mono text-[9px] tabular-nums text-[#ffd966]">
              {np.score}
            </span>
          </div>
        ))}
      </div>

      {/* 3D-to-2D Projected Emote Speech Bubbles */}
      <div className="pointer-events-none fixed inset-0 z-18 overflow-hidden">
        {speechBubbles.map((sb) => (
          <div
            key={sb.id}
            className={`absolute left-0 top-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold shadow-md whitespace-nowrap will-change-transform ${
              sb.isPlayer
                ? 'border-[#ffd966]/60 bg-[#fff8dc] text-[#17261f]'
                : 'border-white/30 bg-[#f4faf6] text-[#14241c]'
            }`}
            style={{
              transform: `translate3d(${sb.screenX}px, ${sb.screenY}px, 0) translate(-50%, -100%)`,
              opacity: sb.opacity,
            }}
          >
            {sb.text}
          </div>
        ))}
      </div>

      {/* 3D-to-2D Projected Floating Score Popups */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            className="absolute left-0 top-0 flex flex-col items-center whitespace-nowrap text-center will-change-transform"
            style={{
              transform: `translate3d(${p.screenX}px, ${p.screenY}px, 0) translate(-50%, -50%) scale(${p.scale})`,
              opacity: p.opacity,
            }}
          >
            <span
              className="text-2xl font-bold tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
              style={{ color: p.color, fontFamily: 'var(--font-display)' }}
            >
              {p.text}
            </span>
            {p.subtext && (
              <span className="mt-0.5 text-[11px] font-semibold tracking-wide text-[#f2f8f4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {p.subtext}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Contextual Gift Interaction Prompt (Open / Inspect with circular progress ring) */}
      {nearbyGift && (
        <div
          className={`pointer-events-auto fixed z-25 flex flex-col items-center gap-1.5 ${
            showTouchControls || !nearbyGift.inView ? 'bottom-28 left-1/2 -translate-x-1/2' : ''
          }`}
          style={
            !showTouchControls && nearbyGift.inView
              ? {
                  left: `${clampedX}px`,
                  top: `${clampedY}px`,
                  transform: 'translate(-50%, -100%)',
                }
              : undefined
          }
        >
          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c1d17]/90 px-3 py-2 shadow-xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#eef7f1] whitespace-nowrap">
              <span>{nearbyGift.label}</span>
              {tellHint && (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className={tellHint.color}>{tellHint.text}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Quick Accept Button */}
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  lastTouchOpenAt.current = Date.now();
                  onQuickOpen();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (Date.now() - lastTouchOpenAt.current < 400) return;
                  onQuickOpen();
                }}
                className="flex h-10 touch-none select-none cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffd966]/45 bg-[#ffd966]/18 px-3 text-xs font-semibold text-[#fff1be] transition-colors hover:bg-[#ffd966]/28 whitespace-nowrap"
              >
                <Gift className="h-3.5 w-3.5 text-[#ffd966]" />
                <span>Open</span>
                {!showTouchControls && (
                  <span className="font-mono text-[10px] text-[#ffd966]/85">[E]</span>
                )}
              </button>

              {/* Inspect Hold Button with Circular SVG Progress Ring (multi-touch safe) */}
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  if (inspectTouchId.current !== null) return;
                  const t = e.changedTouches[0];
                  if (!t) return;
                  inspectTouchId.current = t.identifier;
                  onInspectChange(true);
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  if (inspectTouchId.current === null) return;
                  for (let i = 0; i < e.changedTouches.length; i++) {
                    if (e.changedTouches[i].identifier === inspectTouchId.current) {
                      inspectTouchId.current = null;
                      onInspectChange(false);
                      break;
                    }
                  }
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  inspectTouchId.current = null;
                  onInspectChange(false);
                }}
                onPointerDown={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  e.stopPropagation();
                  (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                  onInspectChange(true);
                }}
                onPointerUp={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  e.stopPropagation();
                  onInspectChange(false);
                }}
                onPointerCancel={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  onInspectChange(false);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  onInspectChange(false);
                }}
                className="relative flex h-10 touch-none select-none cursor-pointer items-center gap-2 rounded-lg border border-[#5ceeff]/35 bg-[#123034]/85 pl-1.5 pr-3 text-xs font-semibold text-[#d2f9ff] transition-colors hover:bg-[#194046] whitespace-nowrap"
              >
                <span className="relative flex h-8 w-8 items-center justify-center">
                  <svg className="h-8 w-8 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
                    <circle
                      cx="20"
                      cy="20"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={progress > 0 ? '#5ceeff' : '#ffd966'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <Eye className="absolute h-3.5 w-3.5 text-[#88f2ff]" />
                </span>
                <span>Inspect</span>
                {!showTouchControls && (
                  <span className="font-mono text-[10px] text-[#88f2ff]/85">[F]</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
