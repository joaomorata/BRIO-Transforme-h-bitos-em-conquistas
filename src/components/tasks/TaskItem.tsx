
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/context/AppContext";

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

const priorityLabels = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

const priorityBadgeStyles = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-[hsl(45_90%_60%/0.1)] text-[hsl(45_90%_60%)]",
  high: "bg-destructive/10 text-destructive",
};

const priorityStyles = {
  low: "border-l-muted-foreground/30",
  medium: "border-l-yellow-400",
  high: "border-l-destructive",
};

interface TaskItemProps {
  task: Task;
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

function formatDate(value?: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return "";
  }

  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export default function TaskItem({
  task,
  onComplete,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const isCompleted = task.status === "completed";
  const Icon = categoryIcons[task.category] || BookOpen;

  const plannedDate = formatDate(task.planned_date);
  const dueDate = formatDate(task.due_date);
  const plannedTime = task.planned_time?.slice(0, 5);

  const today = new Date();
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const isOverdue =
    !isCompleted &&
    Boolean(task.due_date) &&
    /^\d{4}-\d{2}-\d{2}$/.test(task.due_date!) &&
    task.due_date! < todayKey;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
        "group flex items-center gap-3 p-3 md:p-4 bg-card border border-border rounded-xl border-l-4 transition-all hover:bg-secondary/30",
        priorityStyles[task.priority] || "border-l-border",
        isCompleted && "opacity-60"
      )}
    >
      <button
        type="button"
        onClick={() => !isCompleted && onComplete(task)}
        className="flex-shrink-0"
        disabled={isCompleted}
        aria-label={isCompleted ? "Tarefa concluída" : "Concluir tarefa"}
      >
        {isCompleted ? (
          <CheckCircle2 className="w-5 h-5 text-accent" />
        ) : (
          <Circle className="w-5 h-5 text-muted-foreground hover:text-primary transition-colors" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm font-medium truncate text-foreground",
            isCompleted && "line-through text-muted-foreground"
          )}
        >
          {task.title}
        </p>

        {task.description && (
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {task.description}
          </p>
        )}

        {(plannedDate || dueDate) && (
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {plannedDate && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] text-primary">
                <CalendarDays className="w-3 h-3" />
                Planejado: {plannedDate}

                {plannedTime && (
                  <>
                    <Clock3 className="w-3 h-3 ml-1" />
                    {plannedTime}
                  </>
                )}
              </span>
            )}

            {dueDate && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]",
                  isOverdue
                    ? "bg-destructive/10 text-destructive"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                <CalendarClock className="w-3 h-3" />
                {isOverdue ? "Atrasada:" : "Prazo:"} {dueDate}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="text-[10px] bg-secondary text-muted-foreground px-2 py-0.5 rounded-full hidden md:flex items-center gap-1">
          <Icon className="w-3 h-3" />
          {categoryLabels[task.category]}
        </span>

        <span
          className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded-full",
            priorityBadgeStyles[task.priority] ??
              priorityBadgeStyles.medium
          )}
        >
          {priorityLabels[task.priority] ?? "Média"}
        </span>

        <div className="flex md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 items-center gap-1 transition-opacity">
          <button
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`Editar tarefa ${task.title}`}
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-secondary transition-colors"
          >
            <Pencil className="w-3 h-3 text-muted-foreground" />
          </button>

          <button
            type="button"
            onClick={() => onDelete(task)}
            aria-label={`Excluir tarefa ${task.title}`}
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-destructive/10 transition-colors"
          >
            <Trash2 className="w-3 h-3 text-destructive" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
