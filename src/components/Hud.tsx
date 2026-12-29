import {
  Box,
  ChevronDown,
  ChevronUp,
  Crown,
  Gamepad2,
  MessageSquare,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type { EmoteId, HudSnapshot, TierId } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onSelectTier: (tier: TierId) => void;
  onUseDecoy: () => void;
  onTriggerEmote: (emote: EmoteId) => void;
}

const TIERS: { id: TierId; label: string; accent: string }[] = [
  { id: 'floor', label: 'Floor', accent: 'text-[#89f0ba]' },
  { id: 'canopy', label: 'Canopy', accent: 'text-[#4df2c5]' },
  { id: 'crown', label: 'Crown', accent: 'text-[#ffd966]' },
];

const EMOTES: { id: EmoteId; keyLabel: string; label: string }[] = [
  { id: 'over_here', keyLabel: '1', label: 'Over Here!' },
  { id: 'watch_out', keyLabel: '2', label: 'Watch Out!' },
  { id: 'haha', keyLabel: '3', label: 'Haha!' },
];

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function Hud({
  hud,
  muted,
  showTouchControls,
  onToggleMute,
  onToggleTouchControls,
  onSelectTier,
  onUseDecoy,
  onTriggerEmote,
}: HudProps) {
  const [controlsOpen, setControlsOpen] = useState(false);

  const staminaColor = hud.isExhausted
    ? 'bg-[#e3714d]'
    : hud.stamina < 30
      ? 'bg-[#f2b84b]'
      : 'bg-[#4be8b8]';

  const activeTierAccent =
    hud.tier === 'crown'
      ? 'text-[#ffd966]'
      : hud.tier === 'canopy'
        ? 'text-[#4df2c5]'
        : 'text-[#9ae8ba]';

  const phaseAccent =
    hud.phase === 'moonlit'
      ? 'text-[#73e8ff]'
      : hud.phase === 'twilight'
        ? 'text-[#ffb178]'
        : 'text-[#ffe699]';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-3.5">
      {/* Top Row: Left (Tier) · Center (Phase Timer) · Right (Leaderboard & Stamina) */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Title + Tier + Quick Jump */}
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-lg border border-white/15 bg-[#0c1d17]/86 px-2.5 py-2 shadow-lg sm:flex-row sm:items-center sm:gap-2.5 sm:px-3">
          <div className="flex flex-col leading-tight">
            <span
              className="text-xs font-bold tracking-tight text-[#f0f7f2] whitespace-nowrap sm:text-sm"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Canopy Climb
            </span>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[#b5c9bc]">
              <span className={activeTierAccent}>{hud.tierLabel}</span>
              <span aria-hidden="true" className="text-white/30">
                /
              </span>
              <span className="font-mono tabular-nums text-[#e3efe7]">
                {hud.elevation}m
              </span>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-white/12 sm:block" aria-hidden="true" />

          <div
            className="flex items-center gap-0.5 rounded-md bg-black/30 p-0.5"
            role="group"
            aria-label="Jump to tier"
          >
            {TIERS.map((t) => {
              const isActive = hud.tier === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTier(t.id)}
                  className={`whitespace-nowrap shrink-0 cursor-pointer rounded px-1.5 py-1 text-[10px] font-semibold transition-colors sm:px-2 sm:text-[11px] ${
                    isActive
                      ? `bg-white/16 ${t.accent}`
                      : 'text-[#a8beb0] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Top-Center: Phase Label + Countdown + 2x Multiplier */}
        <div className="flex flex-col items-center rounded-lg border border-white/15 bg-[#0c1d17]/86 px-3 py-1.5 shadow-lg">
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] font-semibold whitespace-nowrap ${phaseAccent}`}>
              {hud.phaseLabel}
            </span>
            {hud.multiplier > 1 && (
              <span className="rounded bg-[#73e8ff]/22 px-1 py-0.2 font-mono text-[10px] font-bold text-[#c9f7ff]">
                {hud.multiplier}x
              </span>
            )}
          </div>
          <span
            className="font-mono text-base font-bold leading-tight tabular-nums text-[#f4faf6] sm:text-lg"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatClock(hud.timeRemaining)}
          </span>
        </div>

        {/* Top-Right: Compact Live Leaderboard + Stamina + Toggles */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          {/* Stamina + Touch/Audio Toggles */}
          <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0c1d17]/86 px-2.5 py-1.5 shadow-lg">
            <div className="flex flex-col gap-0.5 min-w-[78px] sm:min-w-[104px]">
              <div className="flex items-center justify-between text-[10px] font-medium leading-none">
                <span className="text-[#b8cdc0]">Stamina</span>
                <span className="font-mono tabular-nums text-[#e7f2ea]">
                  {hud.stamina}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-black/45">
                <div
                  className={`h-full origin-left transition-[transform,background-color] duration-100 ${staminaColor}`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.stamina / 100))})` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleTouchControls}
              aria-label={showTouchControls ? 'Hide touch controls' : 'Show touch controls'}
              title={showTouchControls ? 'Hide touch controls' : 'Show touch controls'}
              className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors ${
                showTouchControls
                  ? 'border-[#4df2c5]/50 bg-[#4df2c5]/18 text-[#7ff7d5]'
                  : 'border-white/10 bg-white/5 text-[#b5c9bc] hover:bg-white/12 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/5 text-[#b5c9bc] transition-colors hover:bg-white/12 hover:text-white"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Live Compact Rank List */}
          <div className="w-[178px] rounded-lg border border-white/15 bg-[#0c1d17]/84 px-2 py-1.5 shadow-lg sm:w-[206px]">
            <div className="flex flex-col gap-0.5">
              {hud.leaderboard.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-1.5 rounded px-1.5 py-0.5 text-[11px] ${
                    entry.isPlayer ? 'bg-white/12 font-semibold' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-3 font-mono text-[10px] text-[#9eb5a7]">
                      {entry.rank}
                    </span>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate text-[#ebf5ef]">
                      {entry.isPlayer ? 'You' : entry.name}
                    </span>
                    {entry.rank === 1 && entry.score > 0 && (
                      <Crown className="h-2.5 w-2.5 shrink-0 text-[#ffd966]" />
                    )}
                    {entry.hasShield && (
                      <Shield className="h-2.5 w-2.5 shrink-0 text-[#66e0ff]" />
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="hidden text-[9px] text-[#9db6a7] sm:inline">
                      {entry.tierLabel}
                    </span>
                    <span className="min-w-[30px] text-right font-mono text-[11px] font-bold tabular-nums text-[#ffd966]">
                      {entry.score}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Area: Utility Items + Quick Emote Wheel + Collapsible Controls Legend */}
      <div className="flex flex-col items-center gap-1.5">
        {/* Utility & Emote bar (compact, positioned cleanly above touch controls when touch is active) */}
        <div
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 ${
            showTouchControls ? 'mb-1' : ''
          }`}
        >
          {/* Mongoose Charm Status Badge */}
          {hud.hasMongooseCharm && (
            <div className="flex h-8 items-center gap-1.5 rounded-lg border border-[#66e0ff]/45 bg-[#102d38]/90 px-2.5 text-[11px] font-semibold text-[#c9f4ff]">
              <Shield className="h-3.5 w-3.5 text-[#66e0ff]" />
              <span>Mongoose Charm</span>
            </div>
          )}

          {/* Decoy Box Button */}
          <button
            type="button"
            disabled={hud.decoyCount <= 0}
            onClick={onUseDecoy}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              hud.decoyCount > 0
                ? 'cursor-pointer border-[#e5a3ff]/45 bg-[#2d1a38]/90 text-[#f5dbff] hover:bg-[#3e244d]'
                : 'cursor-default border-white/10 bg-[#0c1d17]/75 text-[#7f9789]'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            <span>Decoy</span>
            <span className="font-mono text-[10px]">
              ×{hud.decoyCount}
            </span>
            {!showTouchControls && (
              <span className="font-mono text-[10px] opacity-75">[Q]</span>
            )}
          </button>

          <div className="hidden h-5 w-px bg-white/15 sm:block" aria-hidden="true" />

          {/* Quick Emote Buttons */}
          <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-[#0c1d17]/84 p-0.5">
            <MessageSquare className="ml-1.5 h-3 w-3 text-[#9fb8a9]" />
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => onTriggerEmote(em.id)}
                className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[10px] font-semibold text-[#e6f3ea] transition-colors hover:bg-white/14 whitespace-nowrap sm:text-[11px]"
              >
                {!showTouchControls && (
                  <span className="font-mono text-[10px] text-[#ffd966]">{em.keyLabel}</span>
                )}
                <span>{em.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Collapsible Compact Controls Legend on desktop */}
        {!showTouchControls && (
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => setControlsOpen((v) => !v)}
              className="pointer-events-auto flex cursor-pointer items-center gap-1 rounded-t-md border border-b-0 border-white/12 bg-[#0c1d17]/82 px-2.5 py-0.5 text-[10px] font-medium text-[#c0d4c7] transition-colors hover:text-white"
            >
              <span>Controls</span>
              {controlsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </button>

            {controlsOpen && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-white/15 bg-[#0c1d17]/86 px-3.5 py-1.5 text-[11px] text-[#cfe0d5] shadow-lg">
                <span>
                  <strong className="font-mono text-[#eef7f1]">WASD</strong> Move
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#eef7f1]">Space</strong> Jump
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#eef7f1]">Shift</strong> Sprint
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#ffd966]">E</strong> Open
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#5ceeff]">Hold F</strong> Inspect
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#e5a3ff]">Q</strong> Decoy
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#eef7f1]">1–3</strong> Emote
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  <strong className="font-mono text-[#eef7f1]">Drag</strong> Orbit
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
