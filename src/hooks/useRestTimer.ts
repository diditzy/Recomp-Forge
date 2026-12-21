import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../db/dexie';
import {
  playRestCompleteChime,
  triggerHapticVibration,
  unlockAudioContext,
} from '../lib/timerAudio';

export interface RestTimerState {
  active: boolean;
  exerciseName: string;
  baseDurationSec: number;
  durationSec: number;
  endTimeMs: number | null;
  remainingSec: number;
  finishedNotice: boolean;
}

const META_KEY = 'active_timer_state';

export function useRestTimer(soundEnabled = true, vibrationEnabled = true) {
  const [state, setState] = useState<RestTimerState>({
    active: false,
    exerciseName: '',
    baseDurationSec: 90,
    durationSec: 90,
    endTimeMs: null,
    remainingSec: 0,
    finishedNotice: false,
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const completedFiredRef = useRef(false);
  const userInteractedRef = useRef(false);

  const persistMeta = useCallback(
    async (next: {
      exerciseName: string;
      baseDurationSec: number;
      durationSec: number;
      endTimeMs: number | null;
    }) => {
      try {
        await db.sync_meta.put({ key: META_KEY, value: JSON.stringify(next) });
      } catch {
        // ignore
      }
    },
    [],
  );

  // Restore timer if app reloaded mid-rest (only if user hasn't already started/stopped a timer)
  useEffect(() => {
    let mounted = true;
    db.sync_meta.get(META_KEY).then((meta) => {
      if (!mounted || !meta || userInteractedRef.current) return;
      try {
        const parsed = JSON.parse(meta.value) as {
          exerciseName?: unknown;
          baseDurationSec?: unknown;
          durationSec?: unknown;
          endTimeMs?: unknown;
        };
        if (
          typeof parsed.endTimeMs === 'number' &&
          Number.isFinite(parsed.endTimeMs) &&
          parsed.endTimeMs > Date.now()
        ) {
          const durationSec =
            typeof parsed.durationSec === 'number' &&
            Number.isFinite(parsed.durationSec) &&
            parsed.durationSec > 0
              ? parsed.durationSec
              : 90;
          const baseDurationSec =
            typeof parsed.baseDurationSec === 'number' &&
            Number.isFinite(parsed.baseDurationSec) &&
            parsed.baseDurationSec > 0
              ? parsed.baseDurationSec
              : durationSec;
          const rem = Math.max(0, Math.ceil((parsed.endTimeMs - Date.now()) / 1000));
          completedFiredRef.current = false;
          setState({
            active: true,
            exerciseName: typeof parsed.exerciseName === 'string' ? parsed.exerciseName : 'Istirahat',
            baseDurationSec,
            durationSec,
            endTimeMs: parsed.endTimeMs,
            remainingSec: rem,
            finishedNotice: false,
          });
        } else {
          persistMeta({
            exerciseName: '',
            baseDurationSec: 90,
            durationSec: 90,
            endTimeMs: null,
          });
        }
      } catch {
        // ignore invalid meta
      }
    });
    return () => {
      mounted = false;
    };
  }, [persistMeta]);

  useEffect(() => {
    if (!state.active || !state.endTimeMs) return;

    const tick = () => {
      const rem = Math.max(0, Math.ceil((state.endTimeMs! - Date.now()) / 1000));
      if (rem <= 0 && !completedFiredRef.current) {
        completedFiredRef.current = true;
        if (soundEnabled) playRestCompleteChime();
        if (vibrationEnabled) triggerHapticVibration();
        persistMeta({
          exerciseName: '',
          baseDurationSec: state.baseDurationSec,
          durationSec: state.baseDurationSec,
          endTimeMs: null,
        });
        setState((prev) => ({
          ...prev,
          active: false,
          endTimeMs: null,
          remainingSec: 0,
          finishedNotice: true,
        }));
      } else if (rem > 0) {
        setState((prev) => (prev.remainingSec === rem ? prev : { ...prev, remainingSec: rem }));
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [state.active, state.endTimeMs, state.baseDurationSec, soundEnabled, vibrationEnabled, persistMeta]);

  const startTimer = useCallback(
    (seconds: number, exerciseName: string) => {
      if (seconds <= 0) return;
      userInteractedRef.current = true;
      unlockAudioContext();
      const endTimeMs = Date.now() + seconds * 1000;
      completedFiredRef.current = false;
      setState({
        active: true,
        exerciseName,
        baseDurationSec: seconds,
        durationSec: seconds,
        endTimeMs,
        remainingSec: seconds,
        finishedNotice: false,
      });
      persistMeta({
        exerciseName,
        baseDurationSec: seconds,
        durationSec: seconds,
        endTimeMs,
      });
    },
    [persistMeta],
  );

  const adjustTimer = useCallback(
    (deltaSec: number) => {
      const curr = stateRef.current;
      if (!curr.active || !curr.endTimeMs) return;
      userInteractedRef.current = true;
      const nextEnd = Math.max(Date.now() + 1000, curr.endTimeMs + deltaSec * 1000);
      const rem = Math.max(1, Math.ceil((nextEnd - Date.now()) / 1000));
      const nextDuration = Math.max(rem, curr.durationSec + deltaSec);
      setState({
        ...curr,
        durationSec: nextDuration,
        endTimeMs: nextEnd,
        remainingSec: rem,
      });
      persistMeta({
        exerciseName: curr.exerciseName,
        baseDurationSec: curr.baseDurationSec,
        durationSec: nextDuration,
        endTimeMs: nextEnd,
      });
    },
    [persistMeta],
  );

  const resetTimer = useCallback(() => {
    const curr = stateRef.current;
    userInteractedRef.current = true;
    completedFiredRef.current = false;
    const endTimeMs = Date.now() + curr.baseDurationSec * 1000;
    setState({
      ...curr,
      active: true,
      durationSec: curr.baseDurationSec,
      endTimeMs,
      remainingSec: curr.baseDurationSec,
      finishedNotice: false,
    });
    persistMeta({
      exerciseName: curr.exerciseName,
      baseDurationSec: curr.baseDurationSec,
      durationSec: curr.baseDurationSec,
      endTimeMs,
    });
  }, [persistMeta]);

  const stopTimer = useCallback(() => {
    const curr = stateRef.current;
    userInteractedRef.current = true;
    completedFiredRef.current = true;
    setState({
      ...curr,
      active: false,
      endTimeMs: null,
      remainingSec: 0,
      finishedNotice: false,
    });
    persistMeta({
      exerciseName: '',
      baseDurationSec: 90,
      durationSec: 90,
      endTimeMs: null,
    });
  }, [persistMeta]);

  const dismissNotice = useCallback(() => {
    setState((prev) => ({ ...prev, finishedNotice: false }));
  }, []);

  return {
    timer: state,
    startTimer,
    adjustTimer,
    resetTimer,
    stopTimer,
    dismissNotice,
  };
}
