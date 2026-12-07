
import { useMemo, useState } from "react";
import { useApp } from "@/context/AppContext";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  ListTodo,
  CircleCheck,
  Clock3,
  CalendarDays,
} from "lucide-react";

import TaskForm from "@/components/tasks/TaskForm";
import TaskItem from "@/components/tasks/TaskItem";
import WeeklyPlannerCard from "@/components/dashboard/WeeklyPlannerCard";

import type { Task } from "@/context/AppContext";

type TaskFilter = "all" | "active" | "completed";

export default function Tasks() {
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [filter, setFilter] = useState<TaskFilter>("all");

  const {
    tasks,
    completeTask,
    addTask,
    updateTask,
    deleteTask,
  } = useApp();

  const handleSubmit = (
    data: Omit<Task, "id" | "created_at" | "status">
  ) => {
    if (editingTask) {
      updateTask(editingTask.id, data);
    } else {
      addTask(data);
    }

    setShowForm(false);
    setEditingTask(null);
  };

  const handleEdit = (task: Task) => {
    setEditingTask(task);
    setShowForm(true);
  };

  const handleNewTask = () => {
    const wasEditing = editingTask !== null;

    setEditingTask(null);
    setShowForm(wasEditing ? true : !showForm);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingTask(null);
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (filter === "active") {
        return task.status !== "completed";
      }

      if (filter === "completed") {
        return task.status === "completed";
      }

      return true;
    });
  }, [tasks, filter]);

  const summary = useMemo(() => {
    const completed = tasks.filter(
      (task) => task.status === "completed"
    ).length;

    const pending = tasks.length - completed;

    const withDeadline = tasks.filter(
      (task) =>
        task.status === "pending" &&
        Boolean(task.due_date)
    ).length;

    return {
      total: tasks.length,
      completed,
      pending,
      withDeadline,
    };
  }, [tasks]);

  const filters: {
    id: TaskFilter;
    label: string;
  }[] = [
    { id: "all", label: "Todas" },
    { id: "active", label: "Ativas" },
    { id: "completed", label: "Concluídas" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">
            Tarefas
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Organize suas atividades, planeje sua semana e ganhe XP.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewTask}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Nova Tarefa
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Total de tarefas",
            value: summary.total,
            icon: ListTodo,
          },
          {
            label: "Pendentes",
            value: summary.pending,
            icon: Clock3,
          },
          {
            label: "Concluídas",
            value: summary.completed,
            icon: CircleCheck,
          },
          {
            label: "Com prazo",
            value: summary.withDeadline,
            icon: CalendarDays,
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {item.label}
                </span>

                <Icon className="h-4 w-4 text-primary" />
              </div>

              <p className="text-2xl font-bold text-foreground">
                {item.value}
              </p>
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {showForm && (
          <TaskForm
            key={editingTask?.id ?? "new"}
            task={editingTask}
            onSubmit={handleSubmit}
            onCancel={handleCancel}
          />
        )}
      </AnimatePresence>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">
            Minhas atividades
          </h2>

          <div className="flex flex-wrap gap-2">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-all ${
                  filter === item.id
                    ? "bg-primary text-white"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 min-w-0 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:p-4">
          <AnimatePresence>
            {filteredTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onComplete={(selected) =>
                  completeTask(selected.id)
                }
                onEdit={handleEdit}
                onDelete={(selected) =>
                  deleteTask(selected.id)
                }
              />
            ))}
          </AnimatePresence>

          {filteredTasks.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-16 text-center"
            >
              <ListTodo className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

              <p className="text-sm text-muted-foreground">
                Nenhuma tarefa encontrada.
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Crie uma tarefa para começar a organizar sua rotina!
              </p>
            </motion.div>
          )}
        </div>
      </div>

      <div className="pt-2">
        <WeeklyPlannerCard />
      </div>
    </div>
  );
}
