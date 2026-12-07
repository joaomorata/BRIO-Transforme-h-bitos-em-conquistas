
import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  X,
  CalendarDays,
  Clock3,
  BellRing,
  CalendarClock,
  Mail,
} from "lucide-react";
import type { Task } from "@/context/AppContext";

interface TaskFormProps {
  task?: Task | null;
  onSubmit: (
    data: Omit<Task, "id" | "created_at" | "status">
  ) => void;
  onCancel: () => void;
}

const REMINDER_OPTIONS = [
  { value: 15, label: "15 minutos antes" },
  { value: 30, label: "30 minutos antes" },
  { value: 60, label: "1 hora antes" },
  { value: 120, label: "2 horas antes" },
  { value: 1440, label: "1 dia antes" },
];

export default function TaskForm({
  task,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const [form, setForm] = useState({
    title: task?.title || "",
    description: task?.description || "",
    category: task?.category || ("study" as Task["category"]),
    priority: task?.priority || ("medium" as Task["priority"]),
    xp_reward: task?.xp_reward ?? 10,
    pomodoros_target: task?.pomodoros_target ?? 0,

    due_date: task?.due_date || "",
    due_time: task?.due_time?.slice(0, 5) || "",
    due_timezone:
      task?.due_timezone ||
      Intl.DateTimeFormat().resolvedOptions().timeZone,

    email_reminder_minutes:
      task?.email_reminder_minutes ?? null,

    planned_date: task?.planned_date || "",
    planned_time: task?.planned_time?.slice(0, 5) || "",
  });

  const [error, setError] = useState("");

  const isCompleted = task?.status === "completed";

  const hasDeadline = Boolean(
    form.due_date && form.due_time
  );

  const reminderEnabled =
    form.email_reminder_minutes !== null;

  const inputClass =
    "w-full min-w-0 max-w-full bg-secondary/50 border border-border rounded-xl " +
    "min-h-11 px-3 py-2.5 text-base sm:text-sm text-foreground " +
    "focus:outline-none focus:ring-2 focus:ring-primary/50";

  const handleSubmit = (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setError("");

    if (!form.title.trim()) {
      setError("Informe o título da tarefa.");
      return;
    }

    if (reminderEnabled && !hasDeadline) {
      setError(
        "Informe a data e o horário de entrega para ativar o lembrete."
      );
      return;
    }

    if (
      reminderEnabled &&
      !REMINDER_OPTIONS.some(
        (option) =>
          option.value === form.email_reminder_minutes
      )
    ) {
      setError("Selecione uma antecedência válida.");
      return;
    }

    onSubmit({
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      priority: form.priority,
      xp_reward: form.xp_reward,
      pomodoros_target: form.pomodoros_target,

      due_date: form.due_date || undefined,

      due_time: form.due_date
        ? form.due_time || null
        : null,

      due_timezone: hasDeadline
        ? form.due_timezone
        : null,

      email_reminder_minutes:
        hasDeadline && !isCompleted
          ? form.email_reminder_minutes
          : null,

      planned_date: form.planned_date || null,

      planned_time: form.planned_date
        ? form.planned_time || null
        : null,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="bg-card border border-border rounded-2xl p-4 sm:p-5 min-w-0"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-heading font-semibold text-foreground">
          {task ? "Editar Tarefa" : "Nova Tarefa"}
        </h3>

        <button
          type="button"
          onClick={onCancel}
          className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors"
          aria-label="Fechar formulário"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {/* Título */}
        <div>
          <label
            htmlFor="task-title"
            className="text-xs text-muted-foreground block mb-1"
          >
            Título
          </label>

          <input
            id="task-title"
            type="text"
            required
            placeholder="O que precisa fazer?"
            value={form.title}
            onChange={(e) =>
              setForm({
                ...form,
                title: e.target.value,
              })
            }
            className={inputClass}
          />
        </div>

        {/* Descrição */}
        <div>
          <label
            htmlFor="task-description"
            className="text-xs text-muted-foreground block mb-1"
          >
            Descrição
          </label>

          <textarea
            id="task-description"
            placeholder="Detalhes opcionais..."
            value={form.description}
            onChange={(e) =>
              setForm({
                ...form,
                description: e.target.value,
              })
            }
            className={`${inputClass} h-20 resize-none`}
          />
        </div>

        {/* Categoria e prioridade */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="task-category"
              className="text-xs text-muted-foreground block mb-1"
            >
              Categoria
            </label>

            <select
              id="task-category"
              value={form.category}
              onChange={(e) =>
                setForm({
                  ...form,
                  category:
                    e.target.value as Task["category"],
                })
              }
              className={inputClass}
            >
              <option value="study">Estudo</option>
              <option value="work">Trabalho</option>
              <option value="health">Saúde</option>
              <option value="personal">Pessoal</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="task-priority"
              className="text-xs text-muted-foreground block mb-1"
            >
              Prioridade
            </label>

            <select
              id="task-priority"
              value={form.priority}
              onChange={(e) =>
                setForm({
                  ...form,
                  priority:
                    e.target.value as Task["priority"],
                })
              }
              className={inputClass}
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </div>
        </div>

        {/* Planejamento */}
        <div className="border-t border-border pt-4 space-y-4">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarDays className="w-4 h-4 text-primary" />
              Planejamento da tarefa
            </h4>

            <p className="text-xs text-muted-foreground mt-1">
              Escolha quando pretende realizar esta atividade.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="planned-date"
                className="text-xs text-muted-foreground block mb-1"
              >
                Dia planejado
              </label>

              <input
                id="planned-date"
                type="date"
                value={form.planned_date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    planned_date: e.target.value,
                    planned_time: e.target.value
                      ? form.planned_time
                      : "",
                  })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="planned-time"
                className="text-xs text-muted-foreground flex items-center gap-1 mb-1"
              >
                <Clock3 className="w-3 h-3" />
                Horário planejado
              </label>

              <input
                id="planned-time"
                type="time"
                value={form.planned_time}
                disabled={!form.planned_date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    planned_time: e.target.value,
                  })
                }
                className={`${inputClass} disabled:opacity-50`}
              />
            </div>
          </div>
        </div>

        {/* Prazo de entrega */}
        <div className="border-t border-border pt-4 space-y-3">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarClock className="w-4 h-4 text-primary" />
              Prazo de entrega
            </h4>

            <p className="text-xs text-muted-foreground mt-1">
              Defina a data e o horário limite da atividade.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-due-date"
                className="text-xs text-muted-foreground block mb-1"
              >
                Data-limite (opcional)
              </label>

              <input
                id="task-due-date"
                type="date"
                value={form.due_date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    due_date: e.target.value,

                    due_time: e.target.value
                      ? form.due_time
                      : "",

                    email_reminder_minutes: e.target.value
                      ? form.email_reminder_minutes
                      : null,
                  })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="task-due-time"
                className="text-xs text-muted-foreground block mb-1"
              >
                Horário limite
              </label>

              <input
                id="task-due-time"
                type="time"
                value={form.due_time}
                disabled={!form.due_date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    due_time: e.target.value,

                    email_reminder_minutes: e.target.value
                      ? form.email_reminder_minutes
                      : null,
                  })
                }
                className={`${inputClass} disabled:opacity-50`}
              />
            </div>
          </div>

          {hasDeadline && (
            <p className="text-[11px] text-muted-foreground">
              Fuso horário: {form.due_timezone}
            </p>
          )}
        </div>

        {/* Notificações */}
        <div className="rounded-xl border border-border bg-secondary/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-primary" />

            <h4 className="text-sm font-semibold text-foreground">
              Notificações por e-mail
            </h4>
          </div>

          <p className="text-xs text-muted-foreground">
            Configure um lembrete para não esquecer o prazo
            de entrega da tarefa.
          </p>

          <label className="flex items-center gap-3 text-sm text-foreground">
            <input
              type="checkbox"
              checked={reminderEnabled && !isCompleted}
              disabled={!hasDeadline || isCompleted}
              onChange={(e) => {
                setError("");

                setForm({
                  ...form,
                  email_reminder_minutes: e.target.checked
                    ? 60
                    : null,
                });
              }}
              className="h-4 w-4 accent-primary disabled:opacity-50"
            />

            Receber lembrete por e-mail
          </label>

          {!hasDeadline && (
            <p className="text-xs text-muted-foreground">
              Informe a data e o horário de entrega para
              habilitar os lembretes.
            </p>
          )}

          {isCompleted && (
            <p className="text-xs text-muted-foreground">
              Tarefas concluídas não recebem lembretes.
            </p>
          )}

          {reminderEnabled && hasDeadline && !isCompleted && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="reminder-minutes"
                  className="text-xs text-muted-foreground block mb-1"
                >
                  Quando deseja receber o lembrete?
                </label>

                <select
                  id="reminder-minutes"
                  value={form.email_reminder_minutes ?? 60}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      email_reminder_minutes: Number(
                        e.target.value
                      ),
                    })
                  }
                  className={inputClass}
                >
                  {REMINDER_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />

                <p className="text-xs text-muted-foreground">
                  O lembrete será enviado ao e-mail da
                  sua conta quando o serviço de
                  notificações estiver disponível.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Mensagem de erro */}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-500"
          >
            {error}
          </div>
        )}

        {/* Ações */}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="min-h-11 px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-sm font-semibold transition-colors"
          >
            {task ? "Salvar" : "Criar Tarefa"}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
