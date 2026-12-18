import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseShiftLockOptions {
  /** Ref to the 3D viewport wrapper or canvas element. */
  targetRef: React.RefObject<HTMLElement | null>;
  /** When true (chat open, modal open, paused, placing a unit), Shift Lock automatically releases. */
  blocked?: boolean;
  /** Called with raw pointer deltas (dx, dy) whenever Shift Lock is active and the mouse moves. */
  onLookDelta: (dx: number, dy: number) => void;
  /** Optional callback fired when Shift Lock toggles on or off. */
  onToggle?: (active: boolean) => void;
}

export interface ShiftLockState {
  active: boolean;
  pointerLocked: boolean;
  hintText: string | null;
  toggle: () => void;
  unlock: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * Shared Roblox-style Shift Lock controller for Hub, Sanctuary, and Arena 3P Cam.
 * - Tap Shift to lock the cursor and steer the camera smoothly with zero button holding.
 * - Automatically suppresses browser right-click contextmenu on the 3D viewport.
 * - Gracefully falls back to unlocked delta steering if an iframe sandbox blocks Pointer Lock.
 * - Automatically releases on Esc, chat focus, modals, pause, or unit placement arming.
 */
export function useShiftLock({
  targetRef,
  blocked = false,
  onLookDelta,
  onToggle,
}: UseShiftLockOptions): ShiftLockState {
  const [active, setActive] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);

  const activeRef = useRef(false);
  const pointerLockedRef = useRef(false);
  const blockedRef = useRef(blocked);
  const onLookDeltaRef = useRef(onLookDelta);
  const onToggleRef = useRef(onToggle);
  const lastFallbackPos = useRef<{ x: number; y: number } | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  blockedRef.current = blocked;
  onLookDeltaRef.current = onLookDelta;
  onToggleRef.current = onToggle;

  const flashHint = useCallback((msg: string) => {
    setHintText(msg);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setHintText(null);
      hintTimerRef.current = null;
    }, 1700);
  }, []);

  const releasePointerLockIfOwned = useCallback(() => {
    if (typeof document === 'undefined') return;
    const lockedEl = document.pointerLockElement;
    const target = targetRef.current;
    if (lockedEl && (!target || lockedEl === target || target.contains(lockedEl))) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore sandbox errors
      }
    }
  }, [targetRef]);

  const unlock = useCallback(
    (showMessage = false) => {
      if (!activeRef.current && !pointerLockedRef.current) return;
      activeRef.current = false;
      lastFallbackPos.current = null;
      setActive(false);
      releasePointerLockIfOwned();
      onToggleRef.current?.(false);
      if (showMessage) flashHint('Shift Lock Off');
    },
    [releasePointerLockIfOwned, flashHint]
  );

  const lock = useCallback(() => {
    if (blockedRef.current) return;
    activeRef.current = true;
    lastFallbackPos.current = null;
    setActive(true);
    onToggleRef.current?.(true);
    flashHint('Shift Lock On · Esc or Shift to unlock');

    const el = targetRef.current;
    const lockTarget = el?.querySelector('canvas') || el;
    if (lockTarget && typeof (lockTarget as HTMLElement).requestPointerLock === 'function') {
      try {
        const res = (lockTarget as HTMLElement).requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Gracefully stay in fallback Shift Lock delta mode
          });
        }
      } catch {
        // Fallback delta steering remains active
      }
    }
  }, [targetRef, flashHint]);

  const toggle = useCallback(() => {
    if (activeRef.current) unlock(true);
    else lock();
  }, [lock, unlock]);

  // Auto-release when UI overlays / chat / pause / placement arming block camera lock
  useEffect(() => {
    if (blocked && activeRef.current) {
      unlock(false);
    }
  }, [blocked, unlock]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (isEditableElement(e.target)) return;
      if (e.key === 'Shift' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (blockedRef.current && !activeRef.current) return;
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && activeRef.current) {
        unlock(true);
      }
    };

    const onPointerLockChange = () => {
      const target = targetRef.current;
      const lockedEl = document.pointerLockElement;
      const isOurs = Boolean(lockedEl && (!target || lockedEl === target || target.contains(lockedEl)));
      const wasLocked = pointerLockedRef.current;
      pointerLockedRef.current = isOurs;
      setPointerLocked(isOurs);
      // If user hit Esc to exit native pointer lock, sync Shift Lock off
      if (wasLocked && !isOurs && activeRef.current) {
        activeRef.current = false;
        lastFallbackPos.current = null;
        setActive(false);
        onToggleRef.current?.(false);
        flashHint('Shift Lock Off');
      }
    };

    const onPointerLockError = () => {
      pointerLockedRef.current = false;
      setPointerLocked(false);
      // Keep fallback Shift Lock active so mouse steering still works cleanly
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!activeRef.current || blockedRef.current) return;
      if (pointerLockedRef.current) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        if (dx !== 0 || dy !== 0) {
          onLookDeltaRef.current(dx, dy);
        }
      } else {
        // Graceful fallback inside sandboxes where requestPointerLock is disallowed
        const prev = lastFallbackPos.current;
        lastFallbackPos.current = { x: e.clientX, y: e.clientY };
        if (!prev) return;
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        // Clamp huge jump deltas when entering the viewport
        if (Math.abs(dx) < 120 && Math.abs(dy) < 120 && (dx !== 0 || dy !== 0)) {
          onLookDeltaRef.current(dx, dy);
        }
      }
    };

    const onWindowBlur = () => {
      lastFallbackPos.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onWindowBlur);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      releasePointerLockIfOwned();
    };
  }, [targetRef, toggle, unlock, flashHint, releasePointerLockIfOwned]);

  // Suppress native right-click contextmenu cleanly inside the 3D viewport
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    const blockContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    el.addEventListener('contextmenu', blockContextMenu);
    return () => {
      el.removeEventListener('contextmenu', blockContextMenu);
    };
  }, [targetRef]);

  return { active, pointerLocked, hintText, toggle, unlock };
}
