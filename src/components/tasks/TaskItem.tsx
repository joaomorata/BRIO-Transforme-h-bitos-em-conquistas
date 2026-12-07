
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Circle,
  Pencil,
  Trash2,
  BookOpen,
  Briefcase,
  Heart,
  User,
  CalendarDays,
  Clock3,
  CalendarClock,
  BellRing,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/context/AppContext";

// ========================================
// CATEGORIAS
// ========================================

const categoryIcons = {
  study: BookOpen,
  work: Briefcase,
  health: Heart,
  personal: User,
};

const categoryLabels = {
  study: "Estudo",
  work: "Trabalho",
  health: "Saúde",
  personal: "Pessoal",
};

const categoryBadgeStyles = {
  study:
    "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25",

  work:
    "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",

  health:
    "bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/25",

  personal:
    "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
};

// ========================================
// PRIORIDADES
// ========================================

const priorityLabels = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

const priorityBadgeStyles = {
  low:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",

  medium:
    "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25",

  high:
    "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

const priorityStyles = {
  low: "border-l-emerald-500",
  medium: "border-l-amber-500",
  high: "border-l-rose-500",
};

const priorityDotStyles = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-rose-500",
};

// ========================================
// PROPRIEDADES
// ========================================

interface TaskItemProps {
  task: Task;
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function formatDate(value?: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "";
  }

  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}

function formatReminder(minutes?: number | null): string {
  switch (minutes) {
    case 15:
      return "15 min antes";

    case 30:
      return "30 min antes";

    case 60:
      return "1 hora antes";

    case 120:
      return "2 horas antes";

    case 1440:
      return "1 dia antes";

    default:
      return "";
  }
}

// ========================================
// COMPONENTE PRINCIPAL
// ========================================

export default function TaskItem({
  task,
  onComplete,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const isCompleted = task.status === "completed";

  const Icon = categoryIcons[task.category] || BookOpen;

  const plannedDate = formatDate(task.planned_date);
  const plannedTime = task.planned_time?.slice(0, 5);

  const dueDate = formatDate(task.due_date);
  const dueTime = task.due_time?.slice(0, 5);

  const reminder = formatReminder(
    task.email_reminder_minutes
  );

  const hasReminder =
    !isCompleted &&
    Boolean(reminder && dueDate && dueTime);

  // Verifica o prazo no fuso horário da tarefa.
  const today = new Date();

  let todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  let currentTime = [
    String(today.getHours()).padStart(2, "0"),
    String(today.getMinutes()).padStart(2, "0"),
    String(today.getSeconds()).padStart(2, "0"),
  ].join(":");

  if (task.due_timezone) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: task.due_timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).formatToParts(today);

      const getPart = (type: string) =>
        parts.find((part) => part.type === type)?.value || "";

      todayKey = [
        getPart("year"),
        getPart("month"),
        getPart("day"),
      ].join("-");

      currentTime = [
        getPart("hour"),
        getPart("minute"),
        getPart("second"),
      ].join(":");
    } catch {
      // Caso o fuso seja inválido, utiliza o horário local.
    }
  }

  const normalizedDueTime = dueTime
    ? `${dueTime}:00`
    : "";

  const isOverdue =
    !isCompleted &&
    Boolean(dueDate) &&
    (
      task.due_date! < todayKey ||
      (
        task.due_date === todayKey &&
        Boolean(normalizedDueTime) &&
        currentTime >= normalizedDueTime
      )
    );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
       "group relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3",
        "rounded-2xl border border-border border-l-4",
        "bg-card/80 p-3 md:p-4",
        "transition-colors duration-200",
        "hover:bg-secondary/30 hover:shadow-sm",

        priorityStyles[task.priority] ||
          "border-l-border",

        isCompleted && "opacity-65"
      )}
    >
      {/* CONCLUIR TAREFA */}

      <button
        type="button"
        onClick={() => !isCompleted && onComplete(task)}
        disabled={isCompleted}
        aria-label={
          isCompleted
            ? "Tarefa concluída"
            : "Concluir tarefa"
        }
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0",
          "items-center justify-center rounded-lg",
          "transition-colors",
          "focus-visible:outline-none",
          "focus-visible:ring-2 focus-visible:ring-primary",

          !isCompleted && "hover:bg-primary/10"
        )}
      >
        {isCompleted ? (
          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
        ) : (
          <Circle className="h-5 w-5 text-muted-foreground transition-colors hover:text-primary" />
        )}
      </button>

      {/* INFORMAÇÕES DA TAREFA */}

      <div className="min-w-0 flex-1 space-y-2">

        <div className="flex flex-col items-start gap-2 lg:flex-row lg:justify-between">

          {/* TÍTULO E DESCRIÇÃO */}

         <div className="min-w-0 w-full lg:flex-1">
            <p
              className={cn(
                "break-words text-sm font-semibold text-foreground",

                isCompleted &&
                  "line-through text-muted-foreground"
              )}
            >
              {task.title}
            </p>

            {task.description && (
              <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                {task.description}
              </p>
            )}
          </div>

          {/* BADGES DE CATEGORIA E PRIORIDADE */}

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">

            <span
              className={cn(
                "inline-flex items-center gap-1",
                "rounded-full border px-2.5 py-1",
                "text-[11px] font-medium",

                categoryBadgeStyles[task.category] ??
                  categoryBadgeStyles.personal
              )}
            >
              <Icon className="h-3 w-3" />

              {categoryLabels[task.category] ??
                "Pessoal"}
            </span>

            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                "rounded-full border px-2.5 py-1",
                "text-[11px] font-semibold",

                priorityBadgeStyles[task.priority] ??
                  priorityBadgeStyles.medium
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",

                  priorityDotStyles[task.priority] ??
                    priorityDotStyles.medium
                )}
              />

              {priorityLabels[task.priority] ??
                "Média"}
            </span>

          </div>

        </div>

        {/* PLANEJAMENTO, PRAZO E LEMBRETE */}

        {(plannedDate || dueDate || hasReminder) && (
          <div className="flex flex-wrap items-center gap-1.5">

            {/* PLANEJAMENTO */}

            {plannedDate && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  "rounded-lg border border-primary/20",
                  "bg-primary/10 px-2.5 py-1",
                  "text-[11px] font-medium text-primary"
                )}
              >
                <CalendarDays className="h-3 w-3" />

                Planejado: {plannedDate}

                {plannedTime && (
                  <>
                    <Clock3 className="ml-1 h-3 w-3" />
                    {plannedTime}
                  </>
                )}
              </span>
            )}

            {/* PRAZO DE ENTREGA */}

            {dueDate && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  "rounded-lg border px-2.5 py-1",
                  "text-[11px] font-medium",

                  isOverdue
                    ? "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                )}
              >
                <CalendarClock className="h-3 w-3" />

                {isOverdue ? "Atrasada:" : "Prazo:"}

                {dueDate}

                {dueTime && (
                  <>
                    <Clock3 className="ml-1 h-3 w-3" />
                    {dueTime}
                  </>
                )}
              </span>
            )}

            {/* LEMBRETE POR E-MAIL */}

            {hasReminder && (
              <span
                title="Lembrete por e-mail configurado"
                className={cn(
                  "inline-flex items-center gap-1.5",
                  "rounded-lg border border-violet-500/25",
                  "bg-violet-500/10 px-2.5 py-1",
                  "text-[11px] font-medium",
                  "text-violet-700 dark:text-violet-300"
                )}
              >
                <BellRing className="h-3 w-3" />

                {reminder}
              </span>
            )}

          </div>
        )}

        {/* STATUS DE CONCLUSÃO */}

        {isCompleted && (
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                "rounded-full border border-emerald-500/20",
                "bg-emerald-500/10 px-2.5 py-1",
                "text-[11px] font-medium",
                "text-emerald-700 dark:text-emerald-300"
              )}
            >
              <CheckCircle2 className="h-3 w-3" />

              Concluída
            </span>
          </div>
        )}

      </div>

      {/* BOTÕES DE AÇÃO */}

      <div className="col-start-2 flex items-center justify-end gap-2 border-t border-border pt-2 sm:col-start-3 sm:row-start-1 sm:border-0 sm:pt-0">

        <button
          type="button"
          onClick={() => onEdit(task)}
          aria-label={`Editar tarefa ${task.title}`}
          title="Editar tarefa"
          className={cn(
           "flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center",
            "rounded-lg border border-transparent",
            "text-muted-foreground transition-colors",
            "hover:border-primary/20 hover:bg-primary/10",
            "hover:text-primary",
            "focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-primary"
          )}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(task)}
          aria-label={`Excluir tarefa ${task.title}`}
          title="Excluir tarefa"
          className={cn(
            "flex h-8 w-8 items-center justify-center",
            "rounded-lg border border-transparent",
            "text-rose-600 dark:text-rose-400",
            "transition-colors",
            "hover:border-rose-500/20 hover:bg-rose-500/10",
            "focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-rose-500"
          )}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

      </div>

    </motion.div>
  );
}
