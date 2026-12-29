import { useCallback, useEffect, useRef, useState } from 'react';
import { GiftOverlay } from './components/GiftOverlay';
import { Hud } from './components/Hud';
import { PodiumOverlay } from './components/PodiumOverlay';
import { StartMenu } from './components/StartMenu';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/Engine';
import type {
  EmoteId,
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
  isSprinting: false,
  isGrounded: true,
  isExhausted: false,
  isStunned: false,
  isOnLadder: false,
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

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [durationMode, setDurationMode] = useState<MatchDurationMode>('standard');
  const [botCount, setBotCount] = useState<number>(4);
  const [muted, setMuted] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(detectInitialTouchMode);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(
      mount,
      (snapshot) => setHud(snapshot),
      (lost) => setContextLost(lost),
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
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e1b17]">
      {/* Dedicated isolated WebGL canvas host */}
      <div
        ref={canvasMountRef}
        className="game-canvas-host absolute inset-0 h-full w-full"
        aria-label="Canopy Climb 3D Forest Arena"
      />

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
            onToggleMute={handleToggleMute}
            onToggleTouchControls={handleToggleTouchControls}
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

      {/* Graceful WebGL context loss fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c1a15]/92 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-[#12261f] p-6 shadow-2xl">
            <h1 className="text-lg font-bold text-[#eef7f1]" style={{ fontFamily: 'var(--font-display)' }}>
              Graphics context paused
            </h1>
            <p className="mt-2 text-sm text-[#b4c9bc]">
              Your browser temporarily paused the 3D view. Refresh the page if it does not resume automatically.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
