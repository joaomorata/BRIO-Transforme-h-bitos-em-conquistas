
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";

import { useAuth } from "@/context/AuthContext";
import { useApp } from "@/context/AppContext";

// ========================================
// CONFIGURAÇÕES DO POMODORO
// ========================================

export const FOCUS_MODES = {
  focus: {
    label: "Foco",
    duration: 25 * 60,
  },

  shortBreak: {
    label: "Pausa Curta",
    duration: 5 * 60,
  },

  longBreak: {
    label: "Pausa Longa",
    duration: 15 * 60,
  },
} as const;

export type FocusModeKey = keyof typeof FOCUS_MODES;

// ========================================
// INTERFACES
// ========================================

interface FocusSession {
  mode: FocusModeKey;
  remainingAtStart: number;
  startedAt: number;
  isRunning: boolean;
  pomodoroCount: number;

  // Minutos desta sessão que já foram registrados.
  creditedMinutes: number;
}

interface FocusContextType {
  mode: FocusModeKey;
  timeLeft: number;
  isRunning: boolean;
  pomodoroCount: number;
  hasActiveSession: boolean;

  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  switchMode: (mode: FocusModeKey) => void;

  justCompletedFocus: boolean;
  dismissCompletion: () => void;
}

const FocusContext =
  createContext<FocusContextType | null>(null);

// ========================================
// ARMAZENAMENTO LOCAL
// ========================================

function sessionKey(userId: string | null) {
  return userId
    ? `brio_focus_session_${userId}`
    : "brio_focus_session_guest";
}

function createSession(): FocusSession {
  return {
    mode: "focus",
    remainingAtStart: FOCUS_MODES.focus.duration,
    startedAt: Date.now(),
    isRunning: false,
    pomodoroCount: 0,
    creditedMinutes: 0,
  };
}

function readSession(
  userId: string | null
): FocusSession {
  try {
    const raw = localStorage.getItem(
      sessionKey(userId)
    );

    if (!raw) {
      return createSession();
    }

    const saved = JSON.parse(raw);

    if (
      saved.mode !== "focus" &&
      saved.mode !== "shortBreak" &&
      saved.mode !== "longBreak"
    ) {
      return createSession();
    }

    const mode: FocusModeKey = saved.mode;
    const duration = FOCUS_MODES[mode].duration;

    if (
      !Number.isFinite(saved.remainingAtStart) ||
      !Number.isFinite(saved.startedAt)
    ) {
      return createSession();
    }

    return {
      mode,

      remainingAtStart: Math.max(
        0,
        Math.min(
          duration,
          Math.floor(saved.remainingAtStart)
        )
      ),

      startedAt: saved.startedAt,

      isRunning: saved.isRunning === true,

      pomodoroCount:
        Number.isSafeInteger(saved.pomodoroCount)
          ? Math.max(0, saved.pomodoroCount)
          : 0,

      creditedMinutes:
        mode === "focus" &&
        Number.isSafeInteger(saved.creditedMinutes)
          ? Math.max(
              0,
              Math.min(25, saved.creditedMinutes)
            )
          : 0,
    };
  } catch {
    return createSession();
  }
}

function saveSession(
  userId: string | null,
  session: FocusSession
) {
  try {
    localStorage.setItem(
      sessionKey(userId),
      JSON.stringify(session)
    );
  } catch (error) {
    console.warn(
      "[BRIO] Falha ao salvar sessão de foco:",
      error
    );
  }
}

// ========================================
// CÁLCULO DO TEMPO RESTANTE
// ========================================

function getRemainingTime(
  session: FocusSession,
  now: number
): number {
  if (!session.isRunning) {
    return session.remainingAtStart;
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor(
      (now - session.startedAt) / 1000
    )
  );

  return Math.max(
    0,
    session.remainingAtStart - elapsedSeconds
  );
}

// ========================================
// PROVIDER POR CONTA
// ========================================

export function FocusProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return (
    <FocusSessionProvider
      key={userId ?? "guest"}
      userId={userId}
    >
      {children}
    </FocusSessionProvider>
  );
}

// ========================================
// CONTROLE PRINCIPAL DO TEMPORIZADOR
// ========================================

function FocusSessionProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId: string | null;
}) {
  const { recordFocusProgress } = useApp();

  const [session, setSession] =
    useState<FocusSession>(
      () => readSession(userId)
    );

  const sessionRef = useRef(session);

  const [now, setNow] = useState(
    () => Date.now()
  );

  const [
    justCompletedFocus,
    setJustCompletedFocus,
  ] = useState(false);

  // Atualiza a sessão e seu armazenamento.
  const commitSession = useCallback(
    (next: FocusSession) => {
      sessionRef.current = next;

      saveSession(userId, next);

      setSession(next);
    },
    [userId]
  );

  // ========================================
  // CONTABILIZAÇÃO DOS MINUTOS
  // ========================================

  const advanceSession = useCallback(
    (timestamp: number): FocusSession => {
      const current = sessionRef.current;

      setNow(timestamp);

      if (!current.isRunning) {
        return current;
      }

      const remaining = getRemainingTime(
        current,
        timestamp
      );

      // Pausas não geram minutos de foco.
      if (current.mode !== "focus") {
        if (remaining === 0) {
          const next: FocusSession = {
            mode: "focus",

            remainingAtStart:
              FOCUS_MODES.focus.duration,

            startedAt: timestamp,

            isRunning: false,

            pomodoroCount:
              current.pomodoroCount,

            creditedMinutes: 0,
          };

          commitSession(next);

          return next;
        }

        return current;
      }

      // Tempo efetivamente estudado na sessão.
      const elapsedMinutes = Math.min(
        25,
        Math.floor(
          (
            FOCUS_MODES.focus.duration -
            remaining
          ) / 60
        )
      );

      // Registra somente os minutos novos.
      const newMinutes = Math.max(
        0,
        elapsedMinutes -
          current.creditedMinutes
      );

      // ========================================
      // CONCLUSÃO DA SESSÃO DE FOCO
      // ========================================

      if (remaining === 0) {
        const newCount =
          current.pomodoroCount + 1;

        const nextMode: FocusModeKey =
          newCount % 4 === 0
            ? "longBreak"
            : "shortBreak";

        const next: FocusSession = {
          mode: nextMode,

          remainingAtStart:
            FOCUS_MODES[nextMode].duration,

          startedAt: timestamp,

          isRunning: false,

          pomodoroCount: newCount,

          creditedMinutes: 0,
        };

        // Finaliza antes de disparar a recompensa
        // para impedir repetição no mesmo timer.
        commitSession(next);

        if (userId) {
          // Registra apenas os minutos restantes
          // e concede a recompensa de conclusão.
          recordFocusProgress(
            newMinutes,
            true
          );
        }

        setJustCompletedFocus(true);

        return next;
      }

      // ========================================
      // PROGRESSO DURANTE A SESSÃO
      // ========================================

      if (newMinutes > 0 && userId) {
        const next: FocusSession = {
          ...current,

          creditedMinutes:
            current.creditedMinutes +
            newMinutes,
        };

        commitSession(next);

        // Não concede XP nesta etapa.
        recordFocusProgress(
          newMinutes,
          false
        );

        return next;
      }

      return current;
    },
    [
      userId,
      commitSession,
      recordFocusProgress,
    ]
  );

  // ========================================
  // ATUALIZAÇÃO DO TEMPORIZADOR
  // ========================================

  useEffect(() => {
    if (!session.isRunning) {
      return;
    }

    const tick = () => {
      advanceSession(Date.now());
    };

    const interval = window.setInterval(
      tick,
      1000
    );

    // Atualiza ao retornar para a aba.
    document.addEventListener(
      "visibilitychange",
      tick
    );

    window.addEventListener(
      "focus",
      tick
    );

    return () => {
      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        tick
      );

      window.removeEventListener(
        "focus",
        tick
      );
    };
  }, [
    session.isRunning,
    advanceSession,
  ]);

  // ========================================
  // INICIAR / RETOMAR
  // ========================================

  const start = useCallback(() => {
    if (!userId) {
      return;
    }

    const current = sessionRef.current;

    if (current.isRunning) {
      return;
    }

    const timestamp = Date.now();

    setNow(timestamp);

    commitSession({
      ...current,
      startedAt: timestamp,
      isRunning: true,
    });
  }, [userId, commitSession]);

  const resume = start;

  // ========================================
  // PAUSAR
  // ========================================

  const pause = useCallback(() => {
    const timestamp = Date.now();

    // Registra os minutos completos antes
    // de interromper a sessão.
    const current =
      advanceSession(timestamp);

    if (!current.isRunning) {
      return;
    }

    const remaining = getRemainingTime(
      current,
      timestamp
    );

    commitSession({
      ...current,

      remainingAtStart: remaining,

      startedAt: timestamp,

      isRunning: false,
    });
  }, [advanceSession, commitSession]);

  // ========================================
  // REINICIAR
  // ========================================

  const reset = useCallback(() => {
    const timestamp = Date.now();

    // Preserva os minutos já estudados.
    const current =
      advanceSession(timestamp);

    commitSession({
      ...current,

      remainingAtStart:
        FOCUS_MODES[current.mode].duration,

      startedAt: timestamp,

      isRunning: false,

      creditedMinutes: 0,
    });
  }, [advanceSession, commitSession]);

  // ========================================
  // ALTERAR MODO
  // ========================================

  const switchMode = useCallback(
    (mode: FocusModeKey) => {
      const timestamp = Date.now();

      const current =
        advanceSession(timestamp);

      commitSession({
        ...current,

        mode,

        remainingAtStart:
          FOCUS_MODES[mode].duration,

        startedAt: timestamp,

        isRunning: false,

        creditedMinutes: 0,
      });
    },
    [advanceSession, commitSession]
  );

  // ========================================
  // ESTADOS DE EXIBIÇÃO
  // ========================================

  const timeLeft = getRemainingTime(
    session,
    now
  );

  const hasActiveSession =
    session.isRunning ||
    session.remainingAtStart <
      FOCUS_MODES[session.mode].duration;

  const dismissCompletion = useCallback(
    () => {
      setJustCompletedFocus(false);
    },
    []
  );

  // ========================================
  // CONTEXTO
  // ========================================

  return (
    <FocusContext.Provider
      value={{
        mode: session.mode,
        timeLeft,
        isRunning: session.isRunning,

        pomodoroCount:
          session.pomodoroCount,

        hasActiveSession,

        start,
        pause,
        resume,
        reset,
        switchMode,

        justCompletedFocus,
        dismissCompletion,
      }}
    >
      {children}
    </FocusContext.Provider>
  );
}

// ========================================
// HOOK
// ========================================

export function useFocus() {
  const context = useContext(FocusContext);

  if (!context) {
    throw new Error(
      "useFocus must be used within FocusProvider"
    );
  }

  return context;
}
