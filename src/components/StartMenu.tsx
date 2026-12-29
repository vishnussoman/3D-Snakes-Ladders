import { Clock, Play, Users } from 'lucide-react';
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
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between p-5 sm:p-8">
      {/* Top title band floating over live orbiting forest */}
      <div className="flex flex-col items-center text-center">
        <h1
          className="text-4xl font-extrabold tracking-tight text-[#f4fbf6] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-5xl md:text-6xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Canopy Climb
        </h1>
        <p className="mt-1.5 text-sm font-medium tracking-wide text-[#ffd966] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] sm:text-base">
          Forest Snakes &amp; Ladders
        </p>
      </div>

      {/* Compact bottom-center launch card keeping the forest vista wide open */}
      <div className="pointer-events-auto flex w-full max-w-md flex-col gap-3.5 rounded-2xl border border-white/16 bg-[#0c1d17]/88 p-4 shadow-2xl sm:p-5">
        {/* Match Duration Mode */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#c5d9cc]">
            <Clock className="h-3.5 w-3.5 text-[#ffd966]" />
            <span>Match Length</span>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5" role="group" aria-label="Match length">
            <button
              type="button"
              onClick={() => onChangeDuration('standard')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                durationMode === 'standard'
                  ? 'bg-[#ffd966]/22 text-[#fff0b5]'
                  : 'text-[#a8beb0] hover:bg-white/8 hover:text-white'
              }`}
            >
              Standard 6m
            </button>
            <button
              type="button"
              onClick={() => onChangeDuration('quick')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                durationMode === 'quick'
                  ? 'bg-[#4df2c5]/22 text-[#b8ffea]'
                  : 'text-[#a8beb0] hover:bg-white/8 hover:text-white'
              }`}
            >
              Quick 3m
            </button>
          </div>
        </div>

        {/* AI Rivals Count */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#c5d9cc]">
            <Users className="h-3.5 w-3.5 text-[#4df2c5]" />
            <span>AI Rivals</span>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5" role="group" aria-label="AI rivals count">
            {BOT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => onChangeBotCount(count)}
                className={`min-w-[38px] cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  botCount === count
                    ? 'bg-white/18 text-[#f2faf5]'
                    : 'text-[#a8beb0] hover:bg-white/8 hover:text-white'
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onStartMatch}
          className="mt-0.5 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#ffd966]/55 bg-[#ffd966] text-sm font-bold text-[#102018] shadow-lg transition-colors hover:bg-[#ffe28a] active:bg-[#f0c74d]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Start Match</span>
        </button>

        <p className="text-center text-[11px] leading-relaxed text-[#a8c0b2]">
          <span className="font-mono text-[#e5f2ea]">WASD</span> Move ·{' '}
          <span className="font-mono text-[#e5f2ea]">Space</span> Jump ·{' '}
          <span className="font-mono text-[#e5f2ea]">Shift</span> Sprint ·{' '}
          <span className="font-mono text-[#ffd966]">E</span> Open ·{' '}
          <span className="font-mono text-[#5ceeff]">F</span> Inspect ·{' '}
          <span className="font-mono text-[#f3a6ff]">Q</span> Decoy ·{' '}
          <span className="font-mono text-[#e5f2ea]">1–3</span> Emote
        </p>
      </div>
    </div>
  );
}
