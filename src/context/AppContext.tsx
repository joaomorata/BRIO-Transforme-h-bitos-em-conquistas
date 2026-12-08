import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { format, subDays } from "date-fns";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthContext";
import { enqueueTask, flushTaskQueue, hasPendingTasks, overlayPendingTasks } from "@/lib/taskSyncQueue";


export interface Task {
  id: string;
  title: string;
  description?: string;
  category: "study" | "work" | "health" | "personal";
  priority: "low" | "medium" | "high";
  status: "pending" | "completed";
  xp_reward: number;
  pomodoros_target: number;

  due_date?: string;
  due_time?: string | null;
  due_timezone?: string | null;
  email_reminder_minutes?: number | null;

  created_at: string;
  completed_at?: string;
  revision?: number;
  planned_date?: string | null;
  planned_time?: string | null;
}

// Converte campos de data vazios para NULL antes de enviar ao PostgreSQL.
// Uma string vazia ("") não é aceita em colunas DATE ou TIMESTAMP.

function taskForSupabase(task: Task, userId: string) {
  return {
    ...task,
    user_id: userId,
    due_date: task.due_date?.trim() || null,
    due_time: task.due_time?.trim() || null,
    due_timezone: task.due_timezone?.trim() || null,
    email_reminder_minutes: task.email_reminder_minutes ?? null,
    completed_at: task.completed_at?.trim() || null,
  };
}


// XP fixo por tarefa concluída. O campo "XP Recompensa" foi removido do formulário.
const TASK_XP_REWARD = 10;

export interface WeeklyXPEntry {
  date: string;
  xp: number;
}

export interface UserStats {
  total_xp: number;
  level: number;
  current_streak: number;
  best_streak: number;
  tasks_completed: number;
  pomodoros_completed: number;
  total_focus_minutes: number;
  last_active_date: string;
  weekly_xp_log: WeeklyXPEntry[];
}

export type SyncStatus = "offline" | "syncing" | "synced";

export interface MoodEntry {
  id: string;
  energy: 1 | 2 | 3 | 4 | 5;
  context: "pre_focus" | "post_focus";
  occurred_at: string;
}

export interface QuizResult {
  id: string;
  subject_id: number;
  subject_label: string;
  correct: number;
  total: number;
  difficulty: string;
  finished_at: string;
}

export interface ExamPlan {
  id: string;
  subject_id: number;
  subject_label: string;
  exam_date: string;
  created_at: string;
}

export const XP_PER_LEVEL = 200;

export function calculateLevel(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function xpForNextLevel(xp: number): number {
  const level = calculateLevel(xp);
  return level * XP_PER_LEVEL;
}

export function xpProgress(xp: number): number {
  const level = calculateLevel(xp);
  const prevLevelXP = (level - 1) * XP_PER_LEVEL;
  const nextLevelXP = level * XP_PER_LEVEL;
  return ((xp - prevLevelXP) / (nextLevelXP - prevLevelXP)) * 100;
}

// Conteúdo inicial sugerido para quem acabou de criar a conta.
// É gravado no Supabase na primeira sincronização, não é "dado fake" permanente.
const sampleTasks: Task[] = [
  {
    id: crypto.randomUUID(),
    title: "Estudar React e TypeScript",
    description: "Revisar hooks e generics",
    category: "study",
    priority: "high",
    status: "pending",
    xp_reward: 30,
    pomodoros_target: 4,
    created_at: new Date().toISOString(),
  },
  {
    id: crypto.randomUUID(),
    title: "Fazer exercícios físicos",
    description: "30 minutos de caminhada",
    category: "health",
    priority: "medium",
    status: "pending",
    xp_reward: 20,
    pomodoros_target: 2,
    created_at: new Date().toISOString(),
  },
  {
    id: crypto.randomUUID(),
    title: "Revisar relatório do projeto",
    category: "work",
    priority: "high",
    status: "pending",
    xp_reward: 25,
    pomodoros_target: 3,
    created_at: new Date().toISOString(),
  },
];

const sampleStats: UserStats = {
  total_xp: 0,
  level: 1,
  current_streak: 0,
  best_streak: 0,
  tasks_completed: 0,
  pomodoros_completed: 0,
  total_focus_minutes: 0,
  last_active_date: format(new Date(), "yyyy-MM-dd"),
  weekly_xp_log: [],
};

interface AppContextType {
  stats: UserStats;
  tasks: Task[];
  moodEntries: MoodEntry[];
  quizResults: QuizResult[];
  examPlans: ExamPlan[];
  syncStatus: SyncStatus;
  retrySync: () => void;
  addXP: (amount: number) => void;
  completeTask: (taskId: string) => void;
  addTask: (task: Omit<Task, "id" | "created_at" | "status">) => void;
  updateTask: (id: string, data: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  addPomodoro: () => void;
  recordFocusProgress: (minutes: number, completed?: boolean) => void;
  /** Minutos de foco de hoje neste aparelho. */
  focusMinutesToday: number;
  /** Pomodoros concluídos HOJE neste aparelho (zera sozinho a cada dia). */
  pomodorosToday: number;
  logMood: (energy: MoodEntry["energy"], context: MoodEntry["context"]) => void;
  logQuizResult: (result: Omit<QuizResult, "id" | "finished_at">) => void;
  addExamPlan: (plan: Omit<ExamPlan, "id" | "created_at">) => void;
  deleteExamPlan: (id: string) => void;
}

const AppContext = createContext<AppContextType | null>(null);

function pomoTodayKey(userId: string | null) {
  return userId ? `brio_pomo_today_${userId}` : "brio_pomo_today_guest";
}

// Contadores diários locais. Preserva o formato anterior (count) e
// acrescenta os minutos efetivamente registrados (minutes).
function readDailyFocus(userId: string | null) {
  const today = format(new Date(), "yyyy-MM-dd");

  try {
    const raw = localStorage.getItem(pomoTodayKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as {
        date?: string;
        count?: number;
        minutes?: number;
      };

      if (parsed.date === today) {
        const count =
          typeof parsed.count === "number" &&
          Number.isSafeInteger(parsed.count)
            ? Math.max(0, parsed.count)
            : 0;

        const minutes =
          typeof parsed.minutes === "number" &&
          Number.isSafeInteger(parsed.minutes)
            ? Math.max(0, parsed.minutes)
            : count * 25;

        return { date: today, count, minutes };
      }
    }
  } catch {
    // Ignora armazenamento inválido.
  }

  return { date: today, count: 0, minutes: 0 };
}

function statsKey(userId: string | null) {
  return userId ? `brio_stats_${userId}` : "brio_stats_guest";
}

function tasksKey(userId: string | null) {
  return userId ? `brio_tasks_${userId}` : "brio_tasks_guest";
}

function moodKey(userId: string | null) {
  return userId ? `brio_mood_${userId}` : "brio_mood_guest";
}

function quizKey(userId: string | null) {
  return userId ? `brio_quiz_${userId}` : "brio_quiz_guest";
}

function examPlanKey(userId: string | null) {
  return userId ? `brio_examplans_${userId}` : "brio_examplans_guest";
}

// Contador de mutações feitas localmente que ainda não foram confirmadas no
// Supabase. Persistido no localStorage (não em memória) para sobreviver a um
// F5 no meio de uma sessão offline — é o que evita que uma sincronização
// futura sobrescreva mudanças locais mais novas com dados antigos da nuvem.
function pendingKey(userId: string | null) {
  return userId ? `brio_pending_${userId}` : "brio_pending_guest";
}

function readPending(userId: string | null): number {
  try {
    return parseInt(localStorage.getItem(pendingKey(userId)) || "0", 10) || 0;
  } catch {
    return 0;
  }
}

function bumpPending(userId: string | null, delta: number) {
  const next = Math.max(0, readPending(userId) + delta);
  try {
    localStorage.setItem(pendingKey(userId), String(next));
  } catch {
    // localStorage indisponível: segue sem persistir o contador.
  }
  return next;
}

// Fila de exclusões feitas offline. O reenvio do snapshot local (upsert) só
// consegue criar/atualizar linhas — sem esta fila, uma tarefa apagada sem
// internet continuava no banco e voltava para a lista no próximo carregamento.
type DeletableTable = "tasks" | "exam_plans";

function deleteQueueKey(userId: string | null) {
  return userId ? `brio_deleted_${userId}` : "brio_deleted_guest";
}

function readDeleteQueue(userId: string | null): Record<DeletableTable, string[]> {
  try {
    const raw = localStorage.getItem(deleteQueueKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<DeletableTable, string[]>>;
      return { tasks: parsed.tasks ?? [], exam_plans: parsed.exam_plans ?? [] };
    }
  } catch {
    // fila corrompida: recomeça vazia
  }
  return { tasks: [], exam_plans: [] };
}

function writeDeleteQueue(userId: string | null, queue: Record<DeletableTable, string[]>) {
  try {
    localStorage.setItem(deleteQueueKey(userId), JSON.stringify(queue));
  } catch {
    // localStorage indisponível: segue sem persistir a fila.
  }
}

function queueDelete(userId: string | null, table: DeletableTable, id: string) {
  const q = readDeleteQueue(userId);
  if (!q[table].includes(id)) q[table].push(id);
  writeDeleteQueue(userId, q);
}

function unqueueDelete(userId: string | null, table: DeletableTable, id: string) {
  const q = readDeleteQueue(userId);
  q[table] = q[table].filter((x) => x !== id);
  writeDeleteQueue(userId, q);
}

function readLocalStats(userId: string | null): UserStats {
  try {
    const raw = localStorage.getItem(statsKey(userId));
    return raw ? JSON.parse(raw) : sampleStats;
  } catch {
    return sampleStats;
  }
}

function readLocalTasks(userId: string | null): Task[] {
  try {
    const raw = localStorage.getItem(tasksKey(userId));
    return raw ? JSON.parse(raw) : sampleTasks;
  } catch {
    return sampleTasks;
  }
}

function readLocalMood(userId: string | null): MoodEntry[] {
  try {
    const raw = localStorage.getItem(moodKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function readLocalQuiz(userId: string | null): QuizResult[] {
  try {
    const raw = localStorage.getItem(quizKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function readLocalExamPlans(userId: string | null): ExamPlan[] {
  try {
    const raw = localStorage.getItem(examPlanKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [stats, setStats] = useState<UserStats>(() => readLocalStats(userId));
  const [dailyFocus, setDailyFocus] = useState(
    () => readDailyFocus(userId)
  );
  const pomodorosToday = dailyFocus.count;
  const focusMinutesToday = dailyFocus.minutes;

  const [focusSyncRequest, setFocusSyncRequest] =
    useState<{ userId: string } | null>(null);
  const lastFocusSyncRef =
    useRef<{ userId: string } | null>(null);

  useEffect(() => {
    const refresh = () => {
      const next = readDailyFocus(userId);
      setDailyFocus((prev) =>
        prev.date === next.date &&
        prev.count === next.count &&
        prev.minutes === next.minutes
          ? prev
          : next
      );
    };

    refresh();
    const interval = window.setInterval(refresh, 30000);
    return () => window.clearInterval(interval);
  }, [userId]);
  const [tasks, setTasks] = useState<Task[]>(() => readLocalTasks(userId));
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>(() => readLocalMood(userId));
  const [quizResults, setQuizResults] = useState<QuizResult[]>(() => readLocalQuiz(userId));
  const [examPlans, setExamPlans] = useState<ExamPlan[]>(() => readLocalExamPlans(userId));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("offline");
  const [retryVersion, setRetryVersion] = useState(0);

  // BRIO: recuperação de sincronização v1
  // O carregamento inicial e a fila de tarefas têm estados independentes.
  const [loadStatus, setLoadStatus] = useState<SyncStatus>("syncing");
  const loadAttemptRef = useRef<symbol | null>(null);

  const retryLoad = useCallback((force = false) => {
    if (!userId || !navigator.onLine || loadAttemptRef.current) return;
    // Não recarregar todos os dados apenas porque uma tarefa está em conflito.
    if (loadStatus === "offline" || readPending(userId) > 0 || (force && !hasPendingTasks(userId))) {
      setRetryVersion((version) => version + 1);
    }
  }, [userId, loadStatus]);

  const retrySync = useCallback(() => {
    if (!userId || !navigator.onLine) return;
    retryLoad(true);
    window.dispatchEvent(new Event("brio:retry-tasks"));
  }, [userId, retryLoad]);

  useEffect(() => {
    if (!userId) return;
    const retry = () => retryLoad();
    const onVisible = () => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(retry, 30000);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [userId, retryLoad]);

  // Envia operações de tarefas pendentes ao iniciar, ao reconectar e periodicamente.
  // Não reinicia os outros estados a cada tentativa.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const retryTasks = async () => {
      if (!navigator.onLine || !hasPendingTasks(userId)) return;
      if (active) setSyncStatus("syncing");
      const success = await flushTaskQueue(userId);
      if (!active) return;
      setSyncStatus(success && readPending(userId) === 0 && !hasPendingTasks(userId)
        ? "synced" : "offline");
    };
    void retryTasks();
    const onVisible = () => {
      if (document.visibilityState === "visible") void retryTasks();
    };
    window.addEventListener("online", retryTasks);
    window.addEventListener("brio:retry-tasks", retryTasks);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(retryTasks, 30000);
    return () => {
      active = false;
      window.removeEventListener("online", retryTasks);
      window.removeEventListener("brio:retry-tasks", retryTasks);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [userId]);

  // Apos confirmacao no servidor, atualiza a revisao sem modificar o conteudo
  // mais recente (inclusive quando houve edicao durante a requisicao).
  useEffect(() => {
    const onRevision = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; taskId: string; revision: number }>).detail;
      if (detail.userId !== userId) return;
      setTasks((current) => current.map((task) => task.id === detail.taskId
        ? { ...task, revision: detail.revision } : task));
    };
    window.addEventListener("brio:task-revision", onRevision);
    return () => window.removeEventListener("brio:task-revision", onRevision);
  }, [userId]);

  // Guarda o id do usuário atual sem precisar recriar os callbacks de push a cada troca.
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  // Marca a qual usuário os dados em `stats`/`tasks`/etc. pertencem de fato.
  // Evita uma corrida: ao trocar de conta, o efeito de "salvar no cache"
  // dispara antes do efeito de "carregar a nova conta" ter atualizado o
  // estado — sem essa trava, ele gravaria os dados da conta ANTIGA sob a
  // chave da conta NOVA.
  const stateOwnerRef = useRef(userId);

  // Cache local: sempre grava, funciona sem internet — mas só se o estado em
  // memória realmente já pertence ao usuário atual (ver stateOwnerRef acima).
  useEffect(() => {
    if (stateOwnerRef.current !== userId) return;
    localStorage.setItem(statsKey(userId), JSON.stringify(stats));
  }, [stats, userId]);

  useEffect(() => {
    if (stateOwnerRef.current !== userId) return;
    localStorage.setItem(tasksKey(userId), JSON.stringify(tasks));
  }, [tasks, userId]);

  useEffect(() => {
    if (stateOwnerRef.current !== userId) return;
    localStorage.setItem(moodKey(userId), JSON.stringify(moodEntries));
  }, [moodEntries, userId]);

  useEffect(() => {
    if (stateOwnerRef.current !== userId) return;
    localStorage.setItem(quizKey(userId), JSON.stringify(quizResults));
  }, [quizResults, userId]);

  useEffect(() => {
    if (stateOwnerRef.current !== userId) return;
    localStorage.setItem(examPlanKey(userId), JSON.stringify(examPlans));
  }, [examPlans, userId]);

  // Ao logar (ou trocar de conta no mesmo navegador), carrega o cache local
  // na hora e tenta buscar/gravar no Supabase em segundo plano.
  useEffect(() => {
    // Na mesma conta, não reiniciar o estado local em cada tentativa.
    if (stateOwnerRef.current !== userId) {
      stateOwnerRef.current = userId;
      setStats(readLocalStats(userId));
      setTasks(readLocalTasks(userId));
      setMoodEntries(readLocalMood(userId));
      setQuizResults(readLocalQuiz(userId));
      setExamPlans(readLocalExamPlans(userId));
    }

    if (!userId) {
      setLoadStatus("offline");
      setSyncStatus("offline");
      return;
    }

    let cancelled = false;
    const attempt = Symbol("brio-load");
    loadAttemptRef.current = attempt;
    setLoadStatus("syncing");

    const finishLoad = (status: SyncStatus) => {
      if (cancelled || loadAttemptRef.current !== attempt) return;
      loadAttemptRef.current = null;
      setLoadStatus(status);
    };
    const cancelLoad = () => {
      cancelled = true;
      if (loadAttemptRef.current === attempt) loadAttemptRef.current = null;
    };

    const pendingCount = readPending(userId);

    if (pendingCount > 0) {
      // Havia mudanças feitas offline na última sessão que ainda não foram
      // confirmadas no Supabase. Em vez de buscar a versão da nuvem (que
      // sobrescreveria essas mudanças com dados antigos), reenviamos o
      // snapshot local — upsert é idempotente, então é seguro tentar de novo.
      setSyncStatus("syncing");
      (async () => {
        try {
          const localStatsSnap = readLocalStats(userId);
          const { error: statsErr } = await supabase
            .from("user_stats")
            .upsert(
              {
                user_id: userId,
                ...localStatsSnap,
                display_name: user?.name ?? null,
                avatar_color: user?.avatarColor ?? null,
                avatar_url: user?.avatarUrl ?? null,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "user_id" }
            );
          if (statsErr) throw statsErr;
          if (cancelled) return;

          // Exclusões feitas offline vêm antes dos upserts.
          const queued = readDeleteQueue(userId);
          // Exclusões antigas de tarefas precisam passar pela fila nova.
          // Não executar uma segunda fila de exclusões em paralelo.
          if (queued.tasks.length > 0) {
            for (const id of queued.tasks) // Exclusoes da versao antiga nao tem revisao-base; manter a
              // fila antiga intacta e impedir exclusao insegura.
              console.warn("[BRIO] Exclusao antiga requer conciliacao manual:", id);
          }
          if (queued.exam_plans.length > 0) {
            const { error: delErr } = await supabase.from("exam_plans").delete().in("id", queued.exam_plans);
            if (delErr) throw delErr;
            if (cancelled) return;
          }
          writeDeleteQueue(userId, { tasks: queued.tasks, exam_plans: [] });

          // Nunca reenviar o snapshot completo de tarefas: poderia sobrescrever
          // edições feitas em outro aparelho. Só a fila individual deve gravá-las.
          // Pendências da versão antiga sem identificação de operação exigem
          // reconciliação manual; não descartá-las automaticamente.

          const localMoodSnap = readLocalMood(userId);
          if (localMoodSnap.length > 0) {
            const { error: moodErr } = await supabase
              .from("mood_entries")
              .upsert(localMoodSnap.map((m) => ({ ...m, user_id: userId })), { onConflict: "id" });
            if (moodErr) throw moodErr;
            if (cancelled) return;
          }

          const localQuizSnap = readLocalQuiz(userId);
          if (localQuizSnap.length > 0) {
            const { error: quizErr } = await supabase
              .from("quiz_results")
              .upsert(localQuizSnap.map((q) => ({ ...q, user_id: userId })), { onConflict: "id" });
            if (quizErr) throw quizErr;
            if (cancelled) return;
          }

          const localExamSnap = readLocalExamPlans(userId);
          if (localExamSnap.length > 0) {
            const { error: examErr } = await supabase
              .from("exam_plans")
              .upsert(localExamSnap.map((p) => ({ ...p, user_id: userId })), { onConflict: "id" });
            if (examErr) throw examErr;
            if (cancelled) return;
          }

          // Se houve novas edições durante o envio, não podemos declarar a
          // fila vazia. Isso exigirá outra rodada de sincronização.
          const remaining = Math.max(0, readPending(userId) - pendingCount);
          localStorage.setItem(pendingKey(userId), String(remaining));
          if (!cancelled) setSyncStatus(remaining || hasPendingTasks(userId) ? "offline" : "synced");
          finishLoad("synced");
        } catch (error) {
          console.error("Falha ao sincronizar dados pendentes:", error);
          // Ainda sem internet (ou Supabase fora do ar): mantém o contador
          // e segue 100% funcional com o cache local. Tenta de novo no
          // próximo carregamento ou na próxima mutação.
          if (!cancelled) setSyncStatus("offline");
          finishLoad("offline");
        }
      })();

      return cancelLoad;
    }

    setSyncStatus("syncing");

    (async () => {
      try {
        const { data: statsRow, error: statsError } = await supabase
          .from("user_stats")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();

        if (statsError) throw statsError;
        if (cancelled) return;

   
let resolvedStats = statsRow;

if (!resolvedStats) {
  const seed = readLocalStats(userId);

  const { error: insertError } = await supabase
    .from("user_stats")
    .upsert(
      {
        user_id: userId,
        ...seed,
        display_name: user?.name ?? null,
        avatar_color: user?.avatarColor ?? null,
        avatar_url: user?.avatarUrl ?? null,
      },
      {
        onConflict: "user_id",
        ignoreDuplicates: true,
      }
    );

  if (insertError) throw insertError;
  if (cancelled) return;

  const { data: savedStats, error: reloadError } =
    await supabase
      .from("user_stats")
      .select("*")
      .eq("user_id", userId)
      .single();

  if (reloadError) throw reloadError;
  if (cancelled) return;

  resolvedStats = savedStats;
}

if (!resolvedStats) {
  throw new Error("Estatísticas não encontradas.");
}

const {
  user_id: _uid,
  updated_at: _u,
  display_name: _dn,
  avatar_color: _ac,
  avatar_url: _au,
  ...rest
} = resolvedStats as Record<string, unknown>;

if (cancelled) return;

setStats(rest as unknown as UserStats);

        const { data: taskRows, error: tasksError } = await supabase
          .from("tasks")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (tasksError) throw tasksError;
        if (cancelled) return;

        const serverTasks = (taskRows ?? []).map((row: Record<string, unknown>) => {
          const { user_id: _uid, ...rest } = row;
          return rest as unknown as Task;
        });
        // Nunca sobrescrever no estado uma tarefa criada/editada offline.
        if (serverTasks.length > 0 || hasPendingTasks(userId)) {
          setTasks(overlayPendingTasks(userId, serverTasks));
        } else {
          // Banco vazio não significa conta nova: pode ter apagado as tarefas
          // em outro aparelho. Não restaurar dados de cache por engano.
          // Tarefas de exemplo, se necessárias, devem ser criadas num fluxo
          // de onboarding explícito após confirmar que a conta é nova.
          setTasks([]);
        }

        const { data: moodRows, error: moodError } = await supabase
          .from("mood_entries")
          .select("*")
          .eq("user_id", userId)
          .order("occurred_at", { ascending: false })
          .limit(200);

        if (moodError) throw moodError;
        if (cancelled) return;

        if (moodRows) {
          setMoodEntries(
            moodRows.map((row: Record<string, unknown>) => {
              const { user_id: _uid, ...rest } = row;
              return rest as unknown as MoodEntry;
            })
          );
        }

        const { data: quizRows, error: quizError } = await supabase
          .from("quiz_results")
          .select("*")
          .eq("user_id", userId)
          .order("finished_at", { ascending: false })
          .limit(300);

        if (quizError) throw quizError;
        if (cancelled) return;

        if (quizRows) {
          setQuizResults(
            quizRows.map((row: Record<string, unknown>) => {
              const { user_id: _uid, ...rest } = row;
              return rest as unknown as QuizResult;
            })
          );
        }

        const { data: examRows, error: examError } = await supabase
          .from("exam_plans")
          .select("*")
          .eq("user_id", userId)
          .order("exam_date", { ascending: true });

        if (examError) throw examError;
        if (cancelled) return;

        if (examRows) {
          setExamPlans(
            examRows.map((row: Record<string, unknown>) => {
              const { user_id: _uid, ...rest } = row;
              return rest as unknown as ExamPlan;
            })
          );
        }

        if (!cancelled) setSyncStatus(readPending(userId) > 0 || hasPendingTasks(userId) ? "offline" : "synced");
        finishLoad("synced");
      } catch (error) {
        if (cancelled) return;
        console.error("Falha ao carregar/sincronizar dados do Supabase:", error);
        setSyncStatus("offline");
        finishLoad("offline");
      }
    })();

    return cancelLoad;
  }, [userId, retryVersion]);

  const pushStats = useCallback((next: UserStats) => {
    const uid = userIdRef.current;
    if (!uid) return;
    bumpPending(uid, 1);
    setSyncStatus("syncing");
    supabase
      .from("user_stats")
      .upsert(
        {
          user_id: uid,
          ...next,
          display_name: user?.name ?? null,
          avatar_color: user?.avatarColor ?? null,
                avatar_url: user?.avatarUrl ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .then(({ error }) => {
        if (error) {
          console.error("[BRIO] Falha ao sincronizar estatísticas:", error.message);
        } else {
          bumpPending(uid, -1);
        }
        if (userIdRef.current !== uid) return;
        setSyncStatus(error || readPending(uid) > 0 || hasPendingTasks(uid) ? "offline" : "synced");
      });
  }, [user]);

  // O Ranking lê nome/cor/foto direto da tabela user_stats, mas esses campos só
  // eram gravados quando o usuário ganhava XP (pushStats). Resultado: trocar foto,
  // tema ou nome no perfil não aparecia no ranking até a próxima pontuação.
  // Aqui sincronizamos só essas colunas assim que elas mudam.
  const lastSyncedProfileRef = useRef<string | null>(null);
  useEffect(() => {
    if (!userId) {
      lastSyncedProfileRef.current = null;
      return;
    }
    const snapshot = JSON.stringify([userId, user?.name ?? null, user?.avatarColor ?? null, user?.avatarUrl ?? null]);
    if (lastSyncedProfileRef.current === null) {
      // primeira leitura da sessão: o sync inicial já grava esses campos
      lastSyncedProfileRef.current = snapshot;
      return;
    }
    if (lastSyncedProfileRef.current === snapshot) return;
    lastSyncedProfileRef.current = snapshot;
    supabase
      .from("user_stats")
      .update({
        display_name: user?.name ?? null,
        avatar_color: user?.avatarColor ?? null,
        avatar_url: user?.avatarUrl ?? null,
      })
      .eq("user_id", userId)
      .then(() => {});
  }, [userId, user?.name, user?.avatarColor, user?.avatarUrl]);

  const pushTaskUpsert = useCallback((task: Task) => {
    const uid = userIdRef.current;
    if (!uid) return;
    enqueueTask(uid, {
      type: "upsert", task,
      expectedRevision: task.revision ?? NaN,
    });
    setSyncStatus(navigator.onLine ? "syncing" : "offline");
    void flushTaskQueue(uid).then((success) => {
      if (userIdRef.current !== uid) return;
      setSyncStatus(success && !hasPendingTasks(uid) && readPending(uid) === 0
        ? "synced" : "offline");
    });
  }, []);

  const pushTaskDelete = useCallback((taskId: string, expectedRevision: number) => {
    const uid = userIdRef.current;
    if (!uid) return;
    enqueueTask(uid, { type: "delete", taskId, expectedRevision });
    setSyncStatus(navigator.onLine ? "syncing" : "offline");
    void flushTaskQueue(uid).then((success) => {
      if (userIdRef.current !== uid) return;
      setSyncStatus(success && !hasPendingTasks(uid) && readPending(uid) === 0
        ? "synced" : "offline");
    });
  }, []);

  const pushMoodEntry = useCallback((entry: MoodEntry) => {
    const uid = userIdRef.current;
    if (!uid) return;
    bumpPending(uid, 1);
    setSyncStatus("syncing");
    supabase
      .from("mood_entries")
      .upsert({ ...entry, user_id: uid }, { onConflict: "id" })
      .then(({ error }) => {
        if (!error) bumpPending(uid, -1);
        setSyncStatus(error || readPending(uid) > 0 || hasPendingTasks(uid) ? "offline" : "synced");
      });
  }, []);

  const pushQuizResult = useCallback((result: QuizResult) => {
    const uid = userIdRef.current;
    if (!uid) return;
    bumpPending(uid, 1);
    setSyncStatus("syncing");
    supabase
      .from("quiz_results")
      .upsert({ ...result, user_id: uid }, { onConflict: "id" })
      .then(({ error }) => {
        if (!error) bumpPending(uid, -1);
        setSyncStatus(error || readPending(uid) > 0 || hasPendingTasks(uid) ? "offline" : "synced");
      });
  }, []);

  const pushExamPlanInsert = useCallback((plan: ExamPlan) => {
    const uid = userIdRef.current;
    if (!uid) return;
    bumpPending(uid, 1);
    setSyncStatus("syncing");
    supabase
      .from("exam_plans")
      .upsert({ ...plan, user_id: uid }, { onConflict: "id" })
      .then(({ error }) => {
        if (!error) bumpPending(uid, -1);
        setSyncStatus(error || readPending(uid) > 0 || hasPendingTasks(uid) ? "offline" : "synced");
      });
  }, []);

  const pushExamPlanDelete = useCallback((id: string) => {
    const uid = userIdRef.current;
    if (!uid) return;
    queueDelete(uid, "exam_plans", id);
    bumpPending(uid, 1);
    setSyncStatus("syncing");
    supabase
      .from("exam_plans")
      .delete()
      .eq("id", id)
      .then(({ error }) => {
        if (!error) {
          unqueueDelete(uid, "exam_plans", id);
          bumpPending(uid, -1);
        }
        setSyncStatus(error || readPending(uid) > 0 || hasPendingTasks(uid) ? "offline" : "synced");
      });
  }, []);

  // Cálculo de XP/nível/streak isolado para poder ser reaproveitado
  // por addXP, completeTask e addPomodoro num único update atômico.
  const applyXP = useCallback((prev: UserStats, amount: number): UserStats => {
    const today = format(new Date(), "yyyy-MM-dd");
    const newXP = prev.total_xp + amount;
    const newLevel = calculateLevel(newXP);
    // Atualização imutável: mutar o objeto do dia direto (todayEntry.xp += ...)
    // alterava o estado anterior e, com o updater do setState rodando duas vezes
    // (StrictMode), contava o XP de hoje em dobro no gráfico semanal.
    const hasToday = prev.weekly_xp_log.some((e) => e.date === today);
    const weeklyLog = (hasToday
      ? prev.weekly_xp_log.map((e) => (e.date === today ? { ...e, xp: e.xp + amount } : e))
      : [...prev.weekly_xp_log, { date: today, xp: amount }]
    ).slice(-14);
    let streak = prev.current_streak;
    let bestStreak = prev.best_streak;
    if (prev.last_active_date !== today) {
      const yesterday = format(subDays(new Date(), 1), "yyyy-MM-dd");
      streak = prev.last_active_date === yesterday ? streak + 1 : 1;
      bestStreak = Math.max(bestStreak, streak);
    }
    return {
      ...prev,
      total_xp: newXP,
      level: newLevel,
      current_streak: streak,
      best_streak: bestStreak,
      last_active_date: today,
      weekly_xp_log: weeklyLog,
    };
  }, []);

  const addXP = useCallback(
    (amount: number) => {
      setStats((prev) => {
        const next = applyXP(prev, amount);
        pushStats(next);
        return next;
      });
    },
    [applyXP, pushStats]
  );

  const completeTask = useCallback(
    (taskId: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task || task.status === "completed") return;

      const updatedTask: Task = { ...task, status: "completed", completed_at: new Date().toISOString() };
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updatedTask : t)));
      pushTaskUpsert(updatedTask);

      setStats((prev) => {
        const withCount = { ...prev, tasks_completed: prev.tasks_completed + 1 };
        const next = applyXP(withCount, TASK_XP_REWARD);
        pushStats(next);
        return next;
      });
    },
    [tasks, applyXP, pushStats, pushTaskUpsert]
  );

  const addTask = useCallback(
    (data: Omit<Task, "id" | "created_at" | "status">) => {
      const newTask: Task = {
        ...data,
        id: crypto.randomUUID(),
        status: "pending",
        revision: 0,
        created_at: new Date().toISOString(),
      };
      setTasks((prev) => [newTask, ...prev]);
      pushTaskUpsert(newTask);
    },
    [pushTaskUpsert]
  );

  const updateTask = useCallback(
    (id: string, data: Partial<Task>) => {
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, ...data } : t));
        const updated = next.find((t) => t.id === id);
        if (updated) pushTaskUpsert(updated);
        return next;
      });
    },
    [pushTaskUpsert]
  );

  const deleteTask = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      setTasks((prev) => prev.filter((t) => t.id !== id));
      pushTaskDelete(id, task.revision ?? NaN);
    },
    [tasks, pushTaskDelete]
  );

  const logMood = useCallback(
    (energy: MoodEntry["energy"], context: MoodEntry["context"]) => {
      const entry: MoodEntry = {
        id: crypto.randomUUID(),
        energy,
        context,
        occurred_at: new Date().toISOString(),
      };
      setMoodEntries((prev) => [entry, ...prev].slice(0, 200));
      pushMoodEntry(entry);
    },
    [pushMoodEntry]
  );

  const logQuizResult = useCallback(
    (result: Omit<QuizResult, "id" | "finished_at">) => {
      const entry: QuizResult = {
        ...result,
        id: crypto.randomUUID(),
        finished_at: new Date().toISOString(),
      };
      setQuizResults((prev) => [entry, ...prev].slice(0, 300));
      pushQuizResult(entry);
    },
    [pushQuizResult]
  );

  const addExamPlan = useCallback(
    (plan: Omit<ExamPlan, "id" | "created_at">) => {
      const entry: ExamPlan = {
        ...plan,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
      };
      setExamPlans((prev) => [...prev, entry]);
      pushExamPlanInsert(entry);
    },
    [pushExamPlanInsert]
  );

  const deleteExamPlan = useCallback(
    (id: string) => {
      setExamPlans((prev) => prev.filter((p) => p.id !== id));
      pushExamPlanDelete(id);
    },
    [pushExamPlanDelete]
  );

  // Registra minutos independentemente da recompensa por conclusão.
  const recordFocusProgress = useCallback(
    (minutes: number, completed = false) => {
      const uid = userIdRef.current;
      if (!uid || stateOwnerRef.current !== uid) return;

      if (!Number.isSafeInteger(minutes) || minutes < 0) return;
      if (minutes === 0 && !completed) return;

      const previous = readDailyFocus(uid);
      const nextDaily = {
        date: format(new Date(), "yyyy-MM-dd"),
        count: previous.count + (completed ? 1 : 0),
        minutes: previous.minutes + minutes,
      };

      try {
        localStorage.setItem(
          pomoTodayKey(uid),
          JSON.stringify(nextDaily)
        );
      } catch (error) {
        console.warn("[BRIO] Falha ao salvar foco diário:", error);
      }

      setDailyFocus(nextDaily);

      setStats((prev) => {
        const next: UserStats = {
          ...prev,
          total_focus_minutes: (prev.total_focus_minutes ?? 0) + minutes,
          pomodoros_completed:
            (prev.pomodoros_completed ?? 0) + (completed ? 1 : 0),
        };

        return completed ? applyXP(next, 15) : next;
      });

      setFocusSyncRequest({ userId: uid });
    },
    [applyXP]
  );

  // Compatibilidade com o FocusContext atual.
  // Quando o temporizador registrar minutos parciais, deverá chamar
  // recordFocusProgress diretamente, sem adicionar 25 minutos de novo.
  const addPomodoro = useCallback(() => {
    recordFocusProgress(25, true);
  }, [recordFocusProgress]);

  // Sincroniza depois da atualização de estado, fora do updater do React.
  useEffect(() => {
    if (
      !focusSyncRequest ||
      focusSyncRequest.userId !== userId ||
      stateOwnerRef.current !== userId ||
      lastFocusSyncRef.current === focusSyncRequest
    ) {
      return;
    }

    lastFocusSyncRef.current = focusSyncRequest;
    pushStats(stats);
  }, [focusSyncRequest, userId, stats, pushStats]);

  // O streak só é recalculado quando o usuário ganha XP, então depois de dias sem
  // atividade o valor salvo continuava (ex: "5 dias seguidos" mesmo parado há uma
  // semana). Pra exibição, a sequência só conta se a última atividade foi hoje ou
  // ontem; o valor salvo não é alterado (applyXP já reinicia pra 1 na próxima vez).
  const displayStats = useMemo<UserStats>(() => {
    const today = format(new Date(), "yyyy-MM-dd");
    const yesterday = format(subDays(new Date(), 1), "yyyy-MM-dd");
    const alive = stats.last_active_date === today || stats.last_active_date === yesterday;
    return alive || stats.current_streak === 0 ? stats : { ...stats, current_streak: 0 };
  }, [stats]);

  return (
    <AppContext.Provider
      value={{
        stats: displayStats,
        tasks,
        moodEntries,
        quizResults,
        examPlans,
        syncStatus: loadStatus === "synced" ? syncStatus : loadStatus,
        retrySync,
        addXP,
        completeTask,
        addTask,
        updateTask,
        deleteTask,
        addPomodoro,
        recordFocusProgress,
        pomodorosToday,
        focusMinutesToday,
        logMood,
        logQuizResult,
        addExamPlan,
        deleteExamPlan,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
