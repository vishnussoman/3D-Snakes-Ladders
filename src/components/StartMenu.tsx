import { Check, Clock, Play, Share2, Users, X } from 'lucide-react';
import { useState } from 'react';
import type { MatchDurationMode } from '../game/types';

interface StartMenuProps {
  durationMode: MatchDurationMode;
  botCount: number;
  onChangeDuration: (mode: MatchDurationMode) => void;
  onChangeBotCount: (count: number) => void;
  onStartMatch: () => void;
}

const BOT_OPTIONS = [3, 4, 5];

export function StartMenu({
  durationMode,
  botCount,
  onChangeDuration,
  onChangeBotCount,
  onStartMatch,
}: StartMenuProps) {
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between safe-hud-pad py-8 sm:py-12">
      {/* Minimal floating glassmorphic title — zero solid background box */}
      <div className="mt-2 flex flex-col items-center text-center sm:mt-4">
        <h1
          className="text-4xl font-extrabold uppercase tracking-[0.14em] text-[#fff8ea] drop-shadow-[0_6px_26px_rgba(0,0,0,0.68)] sm:text-6xl md:text-7xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          CANOPY CLIMB
        </h1>
        <div
          className="mt-2 h-px w-24 bg-gradient-to-r from-transparent via-[#ffbe76]/85 to-transparent"
          aria-hidden="true"
        />
        <p className="mt-2 text-xs font-medium tracking-[0.26em] uppercase text-[#ffe0a3]/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] sm:text-sm">
          Forest Snakes &amp; Ladders
        </p>
      </div>

      {/* Minimal floating action pair — keeps the live sweeping 3D forest completely unobstructed */}
      <div className="pointer-events-auto mb-3 flex flex-col items-center gap-3 sm:mb-5">
        <button
          type="button"
          onClick={onStartMatch}
          className="play-btn-glow group flex h-14 min-w-[228px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-gradient-to-b from-[#ffd38f] to-[#ffbe76] px-10 text-base font-extrabold uppercase tracking-[0.18em] text-[#0d242c] transition-all duration-150 hover:scale-[1.03] active:scale-[0.98]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <Play className="h-5 w-5 fill-current transition-transform group-hover:translate-x-0.5" />
          <span>PLAY</span>
        </button>

        <button
          type="button"
          onClick={() => setFriendsOpen(true)}
          className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#ffe0a3]/38 bg-[#0d2b36]/48 px-6 text-xs font-semibold tracking-[0.08em] text-[#fff4dc] shadow-lg transition-all hover:border-[#00f5d4]/55 hover:bg-[#0d2b36]/68"
        >
          <Users className="h-3.5 w-3.5 text-[#00f5d4]" />
          <span>Play With Friends</span>
        </button>
      </div>

      {/* Minimal Match / Friends Sheet (only shown when explicitly opened) */}
      {friendsOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#061419]/58 p-4"
          onClick={() => setFriendsOpen(false)}
        >
          <div
            className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-[#ffe0a3]/30 bg-[#0d2b36]/84 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#00f5d4]" />
                <h2
                  className="text-sm font-bold uppercase tracking-[0.12em] text-[#fff4dc]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Match Setup &amp; Invite
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFriendsOpen(false)}
                aria-label="Close"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#d2e5df] hover:bg-white/12 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#d5e6e0]">
                <Clock className="h-3.5 w-3.5 text-[#ffbe76]" />
                Duration
              </span>
              <div className="flex items-center gap-1 rounded-full bg-black/30 p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeDuration('standard')}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    durationMode === 'standard'
                      ? 'bg-[#ffbe76]/28 text-[#fff3d6]'
                      : 'text-[#b2ccc4] hover:text-white'
                  }`}
                >
                  6 Min
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDuration('quick')}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    durationMode === 'quick'
                      ? 'bg-[#00f5d4]/24 text-[#c2fff4]'
                      : 'text-[#b2ccc4] hover:text-white'
                  }`}
                >
                  3 Min
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#d5e6e0]">
                <Users className="h-3.5 w-3.5 text-[#00f5d4]" />
                AI Rivals
              </span>
              <div className="flex items-center gap-1 rounded-full bg-black/30 p-0.5">
                {BOT_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onChangeBotCount(count)}
                    className={`min-w-[36px] cursor-pointer rounded-full px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                      botCount === count
                        ? 'bg-white/20 text-white'
                        : 'text-[#b2ccc4] hover:text-white'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#00f5d4]/42 bg-[#00f5d4]/14 text-xs font-semibold tracking-wide text-[#c8fff5] transition-colors hover:bg-[#00f5d4]/24"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              <span>{copied ? 'Invite Link Copied' : 'Copy Invite Link'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
