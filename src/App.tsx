import { useCallback, useEffect, useRef, useState } from 'react';
import { GiftOverlay } from './components/GiftOverlay';
import { Hud } from './components/Hud';
import { PodiumOverlay } from './components/PodiumOverlay';
import { StartMenu } from './components/StartMenu';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/Engine';
import type {
  EmoteId,
  GraphicsQuality,
  HudSnapshot,
  MatchDurationMode,
  TierId,
  VirtualInputState,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  matchState: 'menu',
  phase: 'dawn',
  phaseLabel: 'Dawn Forage',
  multiplier: 1,
  timeRemaining: 360,
  totalDuration: 360,
  tier: 'floor',
  tierLabel: 'Floor',
  elevation: 0,
  stamina: 100,
  score: 0,
  fps: 60,
  isSprinting: false,
  isGrounded: true,
  isExhausted: false,
  isStunned: false,
  isOnLadder: false,
  isInspecting: false,
  isTransitioning: false,
  goldenFlash: 0,
  hasMongooseCharm: false,
  decoyCount: 0,
  leaderboard: [],
  nameplates: [],
  speechBubbles: [],
  nearbyGift: null,
  popups: [],
  podium: null,
};

function detectInitialTouchMode(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = navigator.maxTouchPoints > 0;
  return coarse || (hasTouch && window.innerWidth <= 900);
}

function readStoredQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  try {
    return window.localStorage.getItem('cc_quality') === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

function readStoredShowFps(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('cc_show_fps') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [durationMode, setDurationMode] = useState<MatchDurationMode>('standard');
  const [botCount, setBotCount] = useState<number>(4);
  const [muted, setMuted] = useState(false);
  const [quality, setQuality] = useState<GraphicsQuality>(readStoredQuality);
  const [showFps, setShowFps] = useState<boolean>(readStoredShowFps);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(detectInitialTouchMode);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(
      mount,
      (snapshot) => setHud(snapshot),
      (lost) => setContextLost(lost),
      readStoredQuality(),
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartMatch = useCallback(() => {
    engineRef.current?.startMatch(durationMode, botCount);
  }, [durationMode, botCount]);

  const handleReturnToMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleTouchControls = useCallback(() => {
    setShowTouchControls((prev) => {
      const next = !prev;
      if (!next) {
        engineRef.current?.setVirtualInput({ moveX: 0, moveY: 0, sprint: false, jumpPressed: false });
      }
      return next;
    });
  }, []);

  const handleChangeQuality = useCallback((next: GraphicsQuality) => {
    setQuality(next);
    engineRef.current?.setQuality(next);
    try {
      window.localStorage.setItem('cc_quality', next);
    } catch {
      // Ignore storage restrictions in private WebViews
    }
  }, []);

  const handleToggleShowFps = useCallback(() => {
    setShowFps((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('cc_show_fps', next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  const handleSelectTier = useCallback((tier: TierId) => {
    engineRef.current?.teleportToTier(tier);
  }, []);

  const handleVirtualInput = useCallback((partial: Partial<VirtualInputState>) => {
    engineRef.current?.setVirtualInput(partial);
  }, []);

  const handleQuickOpen = useCallback(() => {
    engineRef.current?.triggerQuickOpen();
  }, []);

  const handleInspectChange = useCallback((held: boolean) => {
    engineRef.current?.setVirtualInput({ inspectHeld: held });
  }, []);

  const handleUseDecoy = useCallback(() => {
    engineRef.current?.useDecoyBox();
  }, []);

  const handleTriggerEmote = useCallback((emote: EmoteId) => {
    engineRef.current?.triggerEmote(emote);
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#0d2b36]">
      {/* Dedicated isolated WebGL canvas host */}
      <div
        ref={canvasMountRef}
        className="game-canvas-host absolute inset-0 h-full w-full"
        aria-label="Canopy Climb 3D Forest Arena"
      />

      {/* Subtle radial cinematic vignette framing the center view */}
      <div className="cinematic-vignette absolute inset-0 z-[2]" aria-hidden="true" />

      {/* Soft golden landing flash when arriving atop a Spirit Vine */}
      {hud.goldenFlash > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-[6]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(255, 224, 163, 0.55) 0%, rgba(255, 190, 118, 0.22) 55%, transparent 88%)',
            opacity: hud.goldenFlash,
          }}
          aria-hidden="true"
        />
      )}

      {/* Start Menu over live orbiting 3D forest */}
      {hud.matchState === 'menu' && (
        <StartMenu
          durationMode={durationMode}
          botCount={botCount}
          onChangeDuration={setDurationMode}
          onChangeBotCount={setBotCount}
          onStartMatch={handleStartMatch}
        />
      )}

      {/* Active Match HUD & World Overlays */}
      {hud.matchState === 'playing' && (
        <>
          <Hud
            hud={hud}
            muted={muted}
            showTouchControls={showTouchControls}
            quality={quality}
            showFps={showFps}
            onToggleMute={handleToggleMute}
            onToggleTouchControls={handleToggleTouchControls}
            onChangeQuality={handleChangeQuality}
            onToggleShowFps={handleToggleShowFps}
            onSelectTier={handleSelectTier}
            onUseDecoy={handleUseDecoy}
            onTriggerEmote={handleTriggerEmote}
          />

          <GiftOverlay
            nearbyGift={hud.nearbyGift}
            popups={hud.popups}
            nameplates={hud.nameplates}
            speechBubbles={hud.speechBubbles}
            showTouchControls={showTouchControls}
            onQuickOpen={handleQuickOpen}
            onInspectChange={handleInspectChange}
          />

          {showTouchControls && <TouchControls onInputChange={handleVirtualInput} />}
        </>
      )}

      {/* End-of-Match 3D Podium Overlay */}
      {hud.matchState === 'podium' && hud.podium && (
        <PodiumOverlay
          podium={hud.podium}
          onPlayAgain={handleStartMatch}
          onMainMenu={handleReturnToMenu}
        />
      )}

      {/* Optional lightweight FPS Counter */}
      {showFps && (
        <div
          className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 rounded border border-white/15 bg-[#08171b]/76 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums shadow"
          style={{
            top: 'max(3.55rem, calc(env(safe-area-inset-top) + 3.05rem))',
            color: hud.fps >= 50 ? '#00f5d4' : hud.fps >= 30 ? '#ffbe76' : '#ff7b7b',
          }}
        >
          {hud.fps} FPS
        </div>
      )}

      {/* Graceful WebGL context loss fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c1a15]/92 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-[#12261f] p-6 shadow-2xl">
            <h1 className="text-lg font-bold text-[#eef7f1]" style={{ fontFamily: 'var(--font-display)' }}>
              Graphics context paused
            </h1>
            <p className="mt-2 text-sm text-[#b4c9bc]">
              Your device temporarily reclaimed graphics memory. Tap below to reload if it does not resume automatically.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-lg border border-[#00f5d4]/45 bg-[#00f5d4]/18 px-4 py-2 text-xs font-bold text-[#d2fff6] transition-colors hover:bg-[#00f5d4]/28"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
