
import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { X, CalendarDays, Clock3 } from "lucide-react";
import type { Task } from "@/context/AppContext";

interface TaskFormProps {
  task?: Task | null;
  onSubmit: (
    data: Omit<Task, "id" | "created_at" | "status">
  ) => void;
  onCancel: () => void;
}

export default function TaskForm({
  task,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const [form, setForm] = useState({
    title: task?.title || "",
    description: task?.description || "",
    category: task?.category || "study" as Task["category"],
    priority: task?.priority || "medium" as Task["priority"],
    xp_reward: task?.xp_reward ?? 10,
    pomodoros_target: task?.pomodoros_target ?? 0,
    due_date: task?.due_date || "",
    planned_date: task?.planned_date || "",
    planned_time: task?.planned_time || "",
  });

  const inputClass =
    "w-full bg-secondary/50 border border-border rounded-xl " +
    "px-3 py-2 text-sm text-foreground " +
    "focus:outline-none focus:ring-2 focus:ring-primary/50";

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!form.title.trim()) return;

    onSubmit({
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      priority: form.priority,
      xp_reward: form.xp_reward,
      pomodoros_target: form.pomodoros_target,
      due_date: form.due_date || undefined,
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
      className="bg-card border border-border rounded-2xl p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-heading font-semibold text-foreground">
          {task ? "Editar Tarefa" : "Nova Tarefa"}
        </h3>

        <button
          type="button"
          onClick={onCancel}
          className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors"
          aria-label="Fechar formulário"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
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
              setForm({ ...form, title: e.target.value })
            }
            className={inputClass}
          />
        </div>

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
              setForm({ ...form, description: e.target.value })
            }
            className={`${inputClass} h-20 resize-none`}
          />
        </div>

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
                  category: e.target.value as Task["category"],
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
                  priority: e.target.value as Task["priority"],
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
                })
              }
              className={inputClass}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              É o prazo final da tarefa, não necessariamente
              o dia em que você vai realizá-la.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-sm font-semibold transition-colors"
          >
            {task ? "Salvar" : "Criar Tarefa"}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
