
import { useMemo, useState } from "react";
import {
  CalendarDays,
  Clock3,
  Sparkles,
  Check,
  X,
  RefreshCw,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useApp, type Task } from "@/context/AppContext";

const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

type Suggestion = {
  task: Task;
  dateKey: string;
};

type Draft = {
  date: string;
  time: string;
};

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getWeekStart(offset = 0): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const day = (today.getDay() + 6) % 7;
  today.setDate(today.getDate() - day + offset * 7);

  return today;
}

function getWeekDates(offset: number): Date[] {
  const monday = getWeekStart(offset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

function generatePlan(
  tasks: Task[],
  availableDates: string[]
): Suggestion[] {
  const priorityScore = {
    high: 3,
    medium: 2,
    low: 1,
  };

  const pending = tasks
    .filter(
      (task) =>
        task.status === "pending" &&
        !task.planned_date
    )
    .sort((a, b) => {
      const aDate = a.due_date || "9999-12-31";
      const bDate = b.due_date || "9999-12-31";

      const deadline = aDate.localeCompare(bDate);

      if (deadline !== 0) return deadline;

      return (
        priorityScore[b.priority] -
        priorityScore[a.priority]
      );
    });

  const remaining = [...availableDates];
  const suggestions: Suggestion[] = [];

  for (const task of pending) {
    if (remaining.length === 0) break;

    const index = task.due_date
      ? remaining.findIndex(
          (day) => day <= task.due_date!
        )
      : 0;

    const selectedIndex = index >= 0 ? index : 0;
    const [selectedDate] = remaining.splice(selectedIndex, 1);

    suggestions.push({
      task,
      dateKey: selectedDate,
    });
  }

  return suggestions;
}

export default function WeeklyPlannerCard() {
  const { tasks, updateTask, completeTask, syncStatus } = useApp();

  const [weekOffset, setWeekOffset] = useState(0);
  const [defaultTime, setDefaultTime] = useState("14:00");

  const [customTimes, setCustomTimes] = useState<
    Record<string, string>
  >({});

  const [ignored, setIgnored] = useState<string[]>([]);

  const [drafts, setDrafts] = useState<
    Record<string, Draft>
  >({});

  const [message, setMessage] = useState("");

  const weekDates = useMemo(
    () => getWeekDates(weekOffset),
    [weekOffset]
  );

  const todayKey = dateKey(new Date());

  const scheduledTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status === "pending" &&
          Boolean(task.planned_date)
      ),
    [tasks]
  );

  const availableDates = useMemo(
    () =>
      weekDates
        .map(dateKey)
        .filter(
          (day) =>
            day >= todayKey &&
            !scheduledTasks.some(
              (task) => task.planned_date === day
            )
        ),
    [weekDates, scheduledTasks, todayKey]
  );

  const suggestions = useMemo(
    () => generatePlan(tasks, availableDates),
    [tasks, availableDates]
  );

  const changeWeek = (offset: number) => {
    setWeekOffset((current) => current + offset);
    setIgnored([]);
    setMessage("");
  };

  const acceptSuggestion = (
    task: Task,
    plannedDate: string
  ) => {
    const time = customTimes[task.id] ?? defaultTime;

    if (!time) {
      setMessage("Selecione um horário válido.");
      return;
    }

    updateTask(task.id, {
      planned_date: plannedDate,
      planned_time: time,
    });

    setMessage(
      "Agendamento registrado localmente. Aguarde a sincronização."
    );
  };

  const getDraft = (task: Task): Draft => {
    return drafts[task.id] ?? {
      date: task.planned_date || "",
      time: task.planned_time?.slice(0, 5) || "",
    };
  };

  const changeDraft = (
    task: Task,
    values: Partial<Draft>
  ) => {
    setDrafts((previous) => ({
      ...previous,
      [task.id]: {
        ...getDraft(task),
        ...values,
      },
    }));
  };

  const saveReschedule = (task: Task) => {
    const draft = getDraft(task);

    if (!draft.date) {
      setMessage("Selecione uma data para a tarefa.");
      return;
    }

    if (draft.date < todayKey) {
      setMessage(
        "Escolha uma data de hoje em diante."
      );
      return;
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) ||
      (draft.time && !/^\d{2}:\d{2}$/.test(draft.time))
    ) {
      setMessage("Data ou horário inválido.");
      return;
    }

    updateTask(task.id, {
      planned_date: draft.date,
      planned_time: draft.time || null,
    });

    setDrafts((previous) => {
      const next = { ...previous };
      delete next[task.id];
      return next;
    });

    setMessage(
      "Reagendamento registrado. Aguarde a sincronização."
    );
  };

  const removePlanning = (task: Task) => {
    updateTask(task.id, {
      planned_date: null,
      planned_time: null,
    });

    setMessage(
      "Agendamento removido. Aguarde a sincronização."
    );
  };

  const finishTask = (task: Task) => {
    if (task.status !== "pending") return;

    completeTask(task.id);

    setMessage(
      "Tarefa concluída! O progresso e o XP foram atualizados."
    );
  };

  const resetSuggestions = () => {
    setIgnored([]);
    setCustomTimes({});
    setMessage("");
  };

  const formatPeriod = () => {
    const first = weekDates[0];
    const last = weekDates[6];

    return (
      `${first.toLocaleDateString("pt-BR")} — ` +
      `${last.toLocaleDateString("pt-BR")}`
    );
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-3 sm:p-5 min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" />

            <h2 className="font-semibold text-foreground">
              Planejador semanal inteligente
            </h2>
          </div>

          <p className="mt-1 text-xs text-muted-foreground">
            Planeje suas atividades e acompanhe sua rotina.
          </p>
        </div>

        <button
          type="button"
          onClick={resetSuggestions}
          className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-foreground hover:bg-muted"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Restaurar sugestões
        </button>
      </div>

      <div className="mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 sm:gap-3 rounded-xl border border-border bg-muted/30 p-2 sm:p-3">
        <button
          type="button"
          onClick={() => changeWeek(-1)}
          aria-label="Semana anterior"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border p-2 hover:bg-muted"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">
            {formatPeriod()}
          </p>

          <button
            type="button"
            onClick={() => {
              setWeekOffset(0);
              setIgnored([]);
            }}
            className="text-xs text-primary hover:underline"
          >
            Voltar para esta semana
          </button>
        </div>

        <button
          type="button"
          onClick={() => changeWeek(1)}
          aria-label="Próxima semana"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border p-2 hover:bg-muted"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 p-3">
        <Clock3 className="h-4 w-4 text-primary" />

        <label htmlFor="preferred-time" className="text-xs">
          Horário preferido:
        </label>

        <select
          id="preferred-time"
          value={defaultTime}
          onChange={(event) =>
            setDefaultTime(event.target.value)
          }
          className="min-h-11 min-w-0 max-w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground"
        >
          <option value="08:00">08:00 — Manhã</option>
          <option value="10:00">10:00 — Manhã</option>
          <option value="14:00">14:00 — Tarde</option>
          <option value="16:00">16:00 — Tarde</option>
          <option value="19:00">19:00 — Noite</option>
          <option value="20:00">20:00 — Noite</option>
        </select>
      </div>

      {message && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary"
        >
          {message}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {weekDates.map((date, index) => {
          const key = dateKey(date);

          const planned = scheduledTasks.filter(
            (task) => task.planned_date === key
          );

          const suggestion = suggestions.find(
            (item) => item.dateKey === key
          );

          const task = suggestion?.task;
          const isIgnored = task
            ? ignored.includes(task.id)
            : false;

          return (
            <div
              key={key}
              className="min-w-0 rounded-xl border border-border bg-muted/20 p-3 sm:min-h-40"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {DAYS[index]}
                </span>

                <span className="text-xs text-muted-foreground">
                  {date.toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                  })}
                </span>
              </div>

              <div className="space-y-3">
                {planned.map((plannedTask) => {
                  const draft = getDraft(plannedTask);

                  return (
                    <div
                      key={plannedTask.id}
                      className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3"
                    >
                      <div className="flex items-start gap-2">
                        <CalendarCheck2 className="h-4 w-4 shrink-0 text-primary" />

                        <p className="min-w-0 [overflow-wrap:anywhere] text-sm sm:text-xs font-medium">
                          {plannedTask.title}
                        </p>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        <Clock3 className="mr-1 inline h-3 w-3" />
                        {plannedTask.planned_time?.slice(0, 5) ||
                          "Sem horário"}
                      </p>

                      <div className="space-y-2 border-t border-border pt-2">
                        <p className="text-[11px] font-medium">
                          Reagendar
                        </p>

                        <input
                          type="date"
                          aria-label="Nova data"
                          min={todayKey}
                          value={draft.date}
                          onChange={(event) =>
                            changeDraft(plannedTask, {
                              date: event.target.value,
                            })
                          }
                          className="w-full min-w-0 max-w-full min-h-11 rounded-lg border border-border bg-background px-2 py-2 text-base sm:text-xs"
                        />

                        <input
                          type="time"
                          aria-label="Novo horário"
                          value={draft.time}
                          onChange={(event) =>
                            changeDraft(plannedTask, {
                              time: event.target.value,
                            })
                          }
                          className="w-full min-w-0 max-w-full min-h-11 rounded-lg border border-border bg-background px-2 py-2 text-base sm:text-xs"
                        />

                        <button
                          type="button"
                          onClick={() => saveReschedule(plannedTask)}
                          className="w-full min-h-11 rounded-lg bg-primary px-2 py-2 text-sm sm:text-xs text-primary-foreground"
                        >
                          Salvar horário
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => finishTask(plannedTask)}
                          className="inline-flex items-center gap-1 rounded-lg bg-green-600/10 px-2 py-1.5 text-[11px] text-green-500"
                        >
                          <Check className="h-3 w-3" />
                          Concluir tarefa
                        </button>

                        <button
                          type="button"
                          onClick={() => removePlanning(plannedTask)}
                          className="text-[11px] text-muted-foreground hover:text-destructive"
                        >
                          Remover agendamento
                        </button>
                      </div>
                    </div>
                  );
                })}

                {task && !isIgnored && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                      <div>
                        <p className="min-w-0 [overflow-wrap:anywhere] text-sm sm:text-xs font-medium">
                          {task.title}
                        </p>

                        <span className="text-[11px] text-muted-foreground">
                          Prioridade:{" "}
                          {task.priority === "high"
                            ? "Alta"
                            : task.priority === "medium"
                              ? "Média"
                              : "Baixa"}
                        </span>
                      </div>
                    </div>

                    <input
                      type="time"
                      aria-label={`Horário para ${task.title}`}
                      value={customTimes[task.id] ?? defaultTime}
                      onChange={(event) =>
                        setCustomTimes((previous) => ({
                          ...previous,
                          [task.id]: event.target.value,
                        }))
                      }
                      className="w-full min-w-0 max-w-full min-h-11 rounded-lg border border-border bg-background px-2 py-2 text-base sm:text-sm"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          acceptSuggestion(task, key)
                        }
                        className="flex min-h-11 items-center gap-1 rounded-lg bg-primary px-2 py-2 text-xs text-primary-foreground"
                      >
                        <Check className="h-3 w-3" />
                        Aceitar
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setIgnored((previous) => [
                            ...previous,
                            task.id,
                          ])
                        }
                        className="flex min-h-11 items-center gap-1 rounded-lg border border-border px-2 py-2 text-xs text-muted-foreground"
                      >
                        <X className="h-3 w-3" />
                        Ignorar
                      </button>
                    </div>
                  </div>
                )}

                {!planned.length && (!task || isIgnored) && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Nenhuma atividade planejada.
                    </p>

                    {task && isIgnored && (
                      <button
                        type="button"
                        onClick={() =>
                          setIgnored((previous) =>
                            previous.filter(
                              (id) => id !== task.id
                            )
                          )
                        }
                        className="text-xs text-primary"
                      >
                        Restaurar sugestão
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Os agendamentos utilizam a sincronização existente
        do BRIO. Status atual:{" "}
        {syncStatus === "synced"
          ? "Sincronizado"
          : syncStatus === "syncing"
            ? "Sincronizando"
            : "Pendente ou offline"}
        .
      </p>
    </section>
  );
}
