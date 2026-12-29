import {
  Box,
  ChevronDown,
  ChevronUp,
  Crown,
  Gamepad2,
  MessageCircle,
  Settings,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import type { EmoteId, GraphicsQuality, HudSnapshot, TierId } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  quality: GraphicsQuality;
  showFps: boolean;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onChangeQuality: (quality: GraphicsQuality) => void;
  onToggleShowFps: () => void;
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
  quality,
  showFps,
  onToggleMute,
  onToggleTouchControls,
  onChangeQuality,
  onToggleShowFps,
  onSelectTier,
  onUseDecoy,
  onTriggerEmote,
}: HudProps) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);

  const playerEntry = hud.leaderboard.find((e) => e.isPlayer);
  const playerRank = playerEntry?.rank ?? hud.leaderboard.length + 1;
  const heightProgress = Math.max(0.04, Math.min(1, hud.elevation / 24));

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

  const phaseDotColor =
    hud.phase === 'moonlit'
      ? 'bg-[#73e8ff]'
      : hud.phase === 'twilight'
        ? 'bg-[#ffb178]'
        : 'bg-[#ffd966]';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-hud-pad transition-opacity duration-500 ${
        hud.isTransitioning ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Far-left edge: Super-thin vertical height meter showing progress to Canopy & Crown */}
      <div
        className="pointer-events-none fixed left-1.5 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-1 sm:left-2.5"
        aria-label={`Height ${hud.elevation} meters`}
      >
        <div className="relative h-28 w-1.5 overflow-hidden rounded-full border border-white/15 bg-[#08171b]/65 sm:h-36">
          {/* Canopy & Crown tick marks */}
          <div className="absolute inset-x-0 top-1/2 h-px bg-[#4df2c5]/60" />
          <div className="absolute inset-x-0 top-0 h-0.5 bg-[#ffd966]/80" />
          <div
            className="absolute inset-x-0 bottom-0 origin-bottom rounded-full bg-gradient-to-t from-[#5cb87a] via-[#4df2c5] to-[#ffd966] transition-transform duration-150"
            style={{ height: '100%', transform: `scaleY(${heightProgress})` }}
          />
        </div>
      </div>

      {/* Top Row: Left (Score + Tier) · Center (Compact Clock) · Right (Stamina Bar + Settings + Rank Pill) */}
      <div className="flex items-start justify-between gap-1.5 pl-2.5 sm:pl-3.5">
        {/* Top-Left: ONE slim pill with prominent live Score + tiny tier label */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[#ffe0a3]/26 bg-[#08171b]/70 px-3 py-1 shadow-md">
          <span className="font-mono text-sm font-extrabold leading-none tabular-nums text-[#ffd966] sm:text-base">
            {hud.score}
            <span className="ml-0.5 text-[10px] font-semibold text-[#ffe8b5]/85">pts</span>
          </span>
          <span aria-hidden="true" className="h-3 w-px bg-white/15" />
          <span className="flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold leading-none text-[#c6dacd]">
            <span className={activeTierAccent}>{hud.tierLabel}</span>
            <span aria-hidden="true" className="text-white/30">•</span>
            <span className="font-mono tabular-nums text-[#edf7f0]">{hud.elevation}m</span>
          </span>
        </div>

        {/* Top-Center: Super-compact Phase dot + Clock */}
        <div className="flex items-center gap-1.5 rounded-full border border-[#ffe0a3]/24 bg-[#08171b]/70 px-2.5 py-1 shadow-md">
          <span className={`h-2 w-2 shrink-0 rounded-full ${phaseDotColor}`} aria-hidden="true" />
          <span
            className="font-mono text-xs font-bold leading-none tabular-nums text-[#f4faf6] sm:text-sm"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatClock(hud.timeRemaining)}
          </span>
          {hud.multiplier > 1 && (
            <span className="rounded bg-[#00f5d4]/20 px-1 font-mono text-[9px] font-bold leading-tight text-[#c9f7ff]">
              {hud.multiplier}x
            </span>
          )}
        </div>

        {/* Top-Right: Slim Stamina Icon Bar + Settings Icon, with Tappable Rank Pill underneath */}
        <div className="pointer-events-auto relative flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 rounded-full border border-[#00f5d4]/22 bg-[#08171b]/70 px-2 py-1 shadow-md">
            <div className="flex items-center gap-1">
              <Zap
                className={`h-3 w-3 shrink-0 ${
                  hud.isExhausted ? 'text-[#e3714d]' : 'text-[#4be8b8]'
                }`}
              />
              <div className="h-1.5 w-12 overflow-hidden rounded-full bg-black/50 sm:w-16">
                <div
                  className={`h-full origin-left transition-[transform,background-color] duration-100 ${staminaColor}`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.stamina / 100))})` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v);
                setLeaderboardOpen(false);
              }}
              aria-label="Settings"
              title="Settings"
              className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                settingsOpen
                  ? 'border-[#ffe0a3]/60 bg-[#ffe0a3]/22 text-[#ffe0a3]'
                  : 'border-white/12 bg-white/8 text-[#cfe2d5] hover:bg-white/15 hover:text-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Tappable Compact Rank Pill below stamina */}
          <button
            type="button"
            onClick={() => {
              setLeaderboardOpen((v) => !v);
              setSettingsOpen(false);
            }}
            aria-expanded={leaderboardOpen}
            aria-label="Toggle leaderboard"
            className={`flex max-w-[calc(100vw-1rem)] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-md transition-colors ${
              leaderboardOpen
                ? 'border-[#ffd966]/55 bg-[#1b291f]/90 text-[#ffe899]'
                : 'border-[#ffe0a3]/20 bg-[#08171b]/68 text-[#f2f8f4] hover:border-[#ffd966]/40'
            }`}
          >
            <Trophy className="h-2.5 w-2.5 shrink-0 text-[#ffd966]" />
            <span className="font-mono tabular-nums text-[#ffd966]">#{playerRank}</span>
          </button>

          {/* Compact Expandable Leaderboard Drawer (strictly clamped inside viewport) */}
          {leaderboardOpen && (
            <div className="pointer-events-auto absolute right-0 top-full mt-1.5 w-[212px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-[#ffe0a3]/28 bg-[#08171b]/92 p-2.5 text-[#eef7f1] shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ffe0a3]">
                  Standings
                </span>
                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(false)}
                  aria-label="Close standings"
                  className="cursor-pointer rounded p-0.5 text-[#a9bfb2] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {hud.leaderboard.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[11px] ${
                      entry.isPlayer ? 'bg-[#00f5d4]/14 font-bold' : 'bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="w-3 shrink-0 font-mono text-[10px] text-[#9eb5a7]">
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
                    <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#ffd966]">
                      {entry.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Settings Popover: Quality, FPS, Sound, Touch Controls & Quick Tier Jump */}
          {settingsOpen && (
            <div className="pointer-events-auto absolute right-0 top-full mt-1.5 flex w-[204px] max-w-[calc(100vw-1.5rem)] flex-col gap-2 rounded-xl border border-[#ffe0a3]/28 bg-[#08171b]/92 p-2.5 text-[11px] text-[#eaf5ee] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ffe0a3]">
                  Settings
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                  className="cursor-pointer rounded p-0.5 text-[#a9bfb2] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#b8cdc0]">Quality</span>
                <div className="flex rounded-md border border-white/12 bg-black/35 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeQuality('low')}
                    className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      quality === 'low'
                        ? 'bg-[#ffe0a3]/25 text-[#ffe0a3]'
                        : 'text-[#9cb3a5] hover:text-white'
                    }`}
                  >
                    Low
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeQuality('high')}
                    className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      quality === 'high'
                        ? 'bg-[#00f5d4]/24 text-[#8afbe6]'
                        : 'text-[#9cb3a5] hover:text-white'
                    }`}
                  >
                    High
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleMute}
                className="flex cursor-pointer items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium transition-colors hover:bg-white/10"
              >
                <span className="flex items-center gap-1.5 text-[#c6dad0]">
                  {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  Sound
                </span>
                <span className={`font-mono font-bold ${muted ? 'text-[#e3714d]' : 'text-[#00f5d4]'}`}>
                  {muted ? 'OFF' : 'ON'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleTouchControls}
                className="flex cursor-pointer items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium transition-colors hover:bg-white/10"
              >
                <span className="flex items-center gap-1.5 text-[#c6dad0]">
                  <Gamepad2 className="h-3 w-3" />
                  Touch Pad
                </span>
                <span
                  className={`font-mono font-bold ${
                    showTouchControls ? 'text-[#00f5d4]' : 'text-[#8ea597]'
                  }`}
                >
                  {showTouchControls ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleShowFps}
                className="flex cursor-pointer items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium transition-colors hover:bg-white/10"
              >
                <span className="text-[#c6dad0]">FPS Counter</span>
                <span
                  className={`font-mono font-bold ${
                    showFps ? 'text-[#00f5d4]' : 'text-[#8ea597]'
                  }`}
                >
                  {showFps ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Quick Tier Jump moved cleanly into Settings */}
              <div className="border-t border-white/10 pt-1.5">
                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-[#9db4a7]">
                  Jump to Tier
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {TIERS.map((t) => {
                    const isActive = hud.tier === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onSelectTier(t.id);
                          setSettingsOpen(false);
                        }}
                        className={`cursor-pointer rounded border px-1 py-0.5 text-[10px] font-semibold transition-colors ${
                          isActive
                            ? `border-[#00f5d4]/45 bg-[#00f5d4]/14 ${t.accent}`
                            : 'border-white/10 bg-white/5 text-[#b5c9bc] hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mongoose Charm Shield Badge (shown only while active) */}
      {hud.hasMongooseCharm && (
        <div
          className="pointer-events-none fixed left-3.5 z-10 flex items-center gap-1 rounded-full border border-[#66e0ff]/45 bg-[#0c2832]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#c9f4ff] shadow-md"
          style={{ top: 'max(3.2rem, calc(env(safe-area-inset-top) + 2.7rem))' }}
        >
          <Shield className="h-3 w-3 text-[#66e0ff]" />
          <span>Charm Ready</span>
        </div>
      )}

      {/* Floating Right-Side Actions: Conditional Decoy Badge (above Jump) + Circular Chat Emote Bubble */}
      <div
        className={`pointer-events-auto fixed z-20 flex flex-col items-end gap-2 ${
          showTouchControls
            ? 'right-3 bottom-[110px] sm:right-5 sm:bottom-[124px]'
            : 'right-4 bottom-4'
        }`}
      >
        {/* Decoy badge appears ONLY when player owns at least 1 decoy */}
        {hud.decoyCount > 0 && (
          <button
            type="button"
            onClick={onUseDecoy}
            aria-label={`Use Decoy (${hud.decoyCount} left)`}
            className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#d666ff]/70 bg-[#2b1033]/85 text-[#f6ddff] shadow-lg transition-transform active:scale-95"
          >
            <Box className="h-4 w-4" />
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#d666ff] px-1 font-mono text-[9px] font-extrabold text-[#16051c]">
              {hud.decoyCount}
            </span>
          </button>
        )}

        {/* Compact Emote Popup */}
        {emoteOpen && (
          <div className="flex flex-col gap-1 rounded-xl border border-[#00f5d4]/28 bg-[#08171b]/92 p-1.5 shadow-xl">
            {EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onTriggerEmote(em.id);
                  setEmoteOpen(false);
                }}
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#eaf5ee] transition-colors hover:bg-white/12"
              >
                {!showTouchControls && (
                  <span className="font-mono text-[9px] text-[#ffe0a3]">{em.keyLabel}</span>
                )}
                <span>{em.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Single Circular Chat-Bubble Icon */}
        <button
          type="button"
          onClick={() => setEmoteOpen((v) => !v)}
          aria-label="Quick emotes"
          aria-expanded={emoteOpen}
          className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border shadow-md transition-colors ${
            emoteOpen
              ? 'border-[#00f5d4]/70 bg-[#0d3330]/88 text-[#8afbe6]'
              : 'border-[#ffe0a3]/28 bg-[#08171b]/65 text-[#e4f2e9] hover:bg-[#10292e]/82'
          }`}
        >
          <MessageCircle className="h-4 w-4" />
        </button>
      </div>

      {/* Collapsible Compact Controls Legend on Desktop only */}
      {!showTouchControls && (
        <div className="flex flex-col items-center self-center">
          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            className="pointer-events-auto flex cursor-pointer items-center gap-1 rounded-t-md border border-b-0 border-[#00f5d4]/16 bg-[#08171b]/56 px-2 py-0.5 text-[9px] font-medium text-[#c0d4c7] transition-colors hover:text-white"
          >
            <span>Controls</span>
            {controlsOpen ? <ChevronDown className="h-2.5 w-2.5" /> : <ChevronUp className="h-2.5 w-2.5" />}
          </button>

          {controlsOpen && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 rounded-lg border border-[#ffe0a3]/18 bg-[#08171b]/72 px-3 py-1 text-[10px] text-[#cfe0d5] shadow-md">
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
  );
}
