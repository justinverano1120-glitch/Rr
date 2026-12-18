import React from 'react';
import { Sparkles } from 'lucide-react';

export interface WorldTransitionState {
  phase: 'idle' | 'closing' | 'opening';
  label: string;
  accentHex: string;
}

/**
 * Full-screen GPU-composited iris/curtain wipe for smooth Lobby <-> Sanctuary <-> Arena transitions.
 * Uses pure transform/opacity/clip-path with zero backdrop-filter so WebGL never stalls.
 */
export const WorldTransitionOverlay: React.FC<{ state: WorldTransitionState }> = ({ state }) => {
  if (state.phase === 'idle') return null;
  const closing = state.phase === 'closing';

  return (
    <div
      data-testid="world-transition-overlay"
      aria-hidden="true"
      className={`world-transition-curtain pointer-events-none fixed inset-0 z-[120] flex flex-col items-center justify-center ${
        closing ? 'world-transition-closing' : 'world-transition-opening'
      }`}
      style={{
        background: `radial-gradient(circle at 50% 48%, ${state.accentHex}38 0%, #0b1120 42%, #050811 100%)`,
      }}
    >
      <div
        className={`flex flex-col items-center gap-2 transition-all duration-200 ${
          closing ? 'scale-100 opacity-100' : 'scale-110 opacity-0'
        }`}
      >
        <div
          style={{
            borderColor: state.accentHex,
            boxShadow: `0 0 36px ${state.accentHex}66`,
          }}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 bg-slate-950/90"
        >
          <Sparkles className="h-7 w-7" style={{ color: state.accentHex }} />
        </div>
        <span className="font-display text-lg font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          {state.label}
        </span>
      </div>
    </div>
  );
};
