import { Award, Crown, Home, RotateCcw } from 'lucide-react';
import type { PodiumData } from '../game/types';

interface PodiumOverlayProps {
  podium: PodiumData;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

const RANK_STYLE = [
  { label: '1st', color: 'text-[#ffd966]', ring: 'border-[#ffd966]/50 bg-[#ffd966]/14' },
  { label: '2nd', color: 'text-[#d9e4ee]', ring: 'border-[#c8d8e6]/40 bg-[#c8d8e6]/12' },
  { label: '3rd', color: 'text-[#f0a875]', ring: 'border-[#e0925c]/45 bg-[#e0925c]/14' },
];

export function PodiumOverlay({ podium, onPlayAgain, onMainMenu }: PodiumOverlayProps) {
  const topThree = podium.standings.slice(0, 3);
  const winner = topThree[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-25 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Banner above the 3D Victory Podium */}
      <div className="flex flex-col items-center text-center">
        <div className="flex items-center gap-2 text-[#ffd966] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
          <Crown className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-[0.18em]">Match Complete</span>
        </div>
        <h2
          className="mt-1 text-3xl font-extrabold tracking-tight text-[#f4fbf6] drop-shadow-[0_4px_16px_rgba(0,0,0,0.75)] sm:text-4xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {winner ? `${winner.name} Wins` : 'Final Podium'}
        </h2>
      </div>

      {/* Bottom panel keeping the center 3D podium pedestals & characters clear */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-2xl border border-[#ffe0a3]/26 bg-[#08171b]/68 p-3.5 shadow-2xl sm:p-4">
        <div className="grid gap-3 md:grid-cols-2">
          {/* Standings */}
          <div className="flex flex-col gap-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#9db8a8]">
              Standings
            </h3>
            <div className="flex flex-col gap-1">
              {podium.standings.map((entry, idx) => {
                const style = RANK_STYLE[idx];
                return (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                      style
                        ? style.ring
                        : 'border-white/8 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`w-6 font-mono text-[11px] font-bold ${
                          style ? style.color : 'text-[#9ab2a4]'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="truncate font-semibold text-[#eef7f1]">
                        {entry.name}
                        {entry.isPlayer ? ' (You)' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-[10px] text-[#a6bfb0]">{entry.tierLabel}</span>
                      <span className="min-w-[44px] text-right font-mono font-bold tabular-nums text-[#ffd966]">
                        {entry.score}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Superlative Badges */}
          <div className="flex flex-col gap-1.5">
            <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9db8a8]">
              <Award className="h-3.5 w-3.5 text-[#4df2c5]" />
              <span>Superlatives</span>
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {podium.superlatives.map((badge) => (
                <div
                  key={badge.title}
                  className="flex flex-col gap-0.5 rounded-lg border border-white/10 bg-black/28 px-2.5 py-2"
                >
                  <span className="text-[11px] font-bold text-[#eef7f1]">{badge.title}</span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: badge.winnerColor }}
                    />
                    <span className="truncate text-[11px] text-[#cfe0d5]">{badge.winnerName}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#8fd9be]">{badge.statLabel}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={onMainMenu}
            className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3.5 text-xs font-semibold text-[#d7e6dc] transition-colors hover:bg-white/14"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Main Menu</span>
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffd966]/55 bg-[#ffd966] px-4 text-xs font-bold text-[#102018] transition-colors hover:bg-[#ffe28a]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
