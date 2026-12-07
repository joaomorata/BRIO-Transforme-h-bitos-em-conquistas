
import {
  Circle,
  ListTodo,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";

import { Link } from "react-router-dom";
import { format } from "date-fns";
import { useApp } from "@/context/AppContext";
import type { Task } from "@/context/AppContext";

interface TarefasDoDiaProps {
  tasks: Task[];
}

export default function TarefasDoDia({
  tasks,
}: TarefasDoDiaProps) {
  const { completeTask } = useApp();

  const today = format(new Date(), "yyyy-MM-dd");

  const pendingTasks = tasks.filter((task) => {
    if (task.status === "completed") {
      return false;
    }

    const overdue =
      task.due_date && task.due_date < today;

    return (
      overdue ||
      !task.planned_date ||
      task.planned_date <= today
    );
  });

  const visibleTasks = pendingTasks.slice(0, 5);

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">

      <div className="flex items-center justify-between gap-3 mb-4">

        <div className="flex items-center gap-2">
          <ListTodo className="w-4 h-4 text-primary shrink-0" />

          <h2 className="text-sm font-semibold text-foreground">
            Tarefas pendentes
          </h2>
        </div>

        <span className="text-xs text-muted-foreground">
          {pendingTasks.length}
        </span>

      </div>

      {pendingTasks.length === 0 ? (
        <div className="flex flex-col items-center text-center py-6 gap-2">

          <CheckCircle2 className="w-7 h-7 text-emerald-500" />

          <p className="text-sm font-medium text-foreground">
            Tudo em dia!
          </p>

          <p className="text-xs text-muted-foreground">
            Nenhuma tarefa pendente para hoje.
          </p>

        </div>
      ) : (
        <div className="space-y-2">

          {visibleTasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center gap-2 rounded-lg border border-border bg-secondary/20 p-2"
            >

              <button
                type="button"
                onClick={() => completeTask(task.id)}
                aria-label={`Concluir ${task.title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary"
              >
                <Circle className="w-5 h-5" />
              </button>

              <div className="flex-1 min-w-0">

                <p className="text-sm font-medium text-foreground break-words">
                  {task.title}
                </p>

                {task.due_date &&
                  task.due_date < today && (
                    <p className="text-xs text-destructive mt-1">
                      Prazo atrasado
                    </p>
                  )}

              </div>

            </div>
          ))}

        </div>
      )}

      <Link
        to="/tasks"
        className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-border text-sm font-medium text-primary"
      >
        {pendingTasks.length > 5
          ? `Ver todas as ${pendingTasks.length} pendências`
          : "Ver todas as tarefas"}

        <ChevronRight className="w-4 h-4 shrink-0" />
      </Link>

    </section>
  );
}
