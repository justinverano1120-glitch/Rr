import React from 'react';
import { Lock, Unlock } from 'lucide-react';

interface ShiftLockHudProps {
  active: boolean;
  hintText: string | null;
  onToggle: () => void;
  /** Optional class override for positioning the compact toggle chip. */
  buttonClassName?: string;
}

/**
 * Centered minimalist Roblox-style Shift Lock reticle + subtle transient status text.
 */
export const ShiftLockCrosshair: React.FC<ShiftLockHudProps> = ({
  active,
  hintText,
  onToggle,
  buttonClassName = 'hidden lg:flex',
}) => {
  return (
    <>
      {active && (
        <div
          data-testid="shift-lock-crosshair"
          className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
        >
          <div className="relative flex h-7 w-7 items-center justify-center">
            <span className="absolute inset-0 rounded-full border-2 border-white/85 shadow-[0_0_6px_rgba(15,23,42,0.85)]" />
            <span className="h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_4px_rgba(15,23,42,0.95)]" />
            <span className="absolute left-[-6px] h-[2px] w-2 bg-white/85 shadow-[0_0_3px_rgba(15,23,42,0.9)]" />
            <span className="absolute right-[-6px] h-[2px] w-2 bg-white/85 shadow-[0_0_3px_rgba(15,23,42,0.9)]" />
            <span className="absolute top-[-6px] h-2 w-[2px] bg-white/85 shadow-[0_0_3px_rgba(15,23,42,0.9)]" />
            <span className="absolute bottom-[-6px] h-2 w-[2px] bg-white/85 shadow-[0_0_3px_rgba(15,23,42,0.9)]" />
          </div>
        </div>
      )}

      {hintText && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-40 -translate-x-1/2 animate-modal-in rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-1 text-[11px] font-extrabold tracking-wide text-slate-100 shadow-lg">
          {hintText}
        </div>
      )}

      <button
        type="button"
        data-sfx="tab"
        data-testid="shift-lock-toggle-btn"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        title="Toggle Shift Lock camera (Shift)"
        className={`pointer-events-auto hud-top-pill hud-pill items-center gap-1 whitespace-nowrap px-2 text-[10px] font-black transition active:scale-95 ${
          active
            ? 'border-emerald-300 bg-emerald-950/90 text-emerald-200'
            : 'text-slate-200 hover:bg-slate-800'
        } ${buttonClassName}`}
      >
        {active ? (
          <Lock className="h-3 w-3 shrink-0 text-emerald-300" />
        ) : (
          <Unlock className="h-3 w-3 shrink-0 text-slate-400" />
        )}
        <span>{active ? 'Lock ON' : 'Shift'}</span>
      </button>
    </>
  );
};
