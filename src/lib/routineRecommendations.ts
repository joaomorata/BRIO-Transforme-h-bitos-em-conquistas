
import type {
  Task,
  MoodEntry,
} from "@/context/AppContext";

export interface RoutineRecommendation {
  id: string;
  title: string;
  description: string;
  confidence: "low" | "medium" | "high";
  type: "focus" | "priority" | "energy" | "progress";
}

export function getRoutineRecommendations(
  tasks: Task[],
  moodEntries: MoodEntry[]
): RoutineRecommendation[] {
  const recommendations: RoutineRecommendation[] = [];

  const now = new Date();
  const cutoff = now.getTime() - 60 * 24 * 60 * 60 * 1000;

  const completed = tasks.filter((task) => {
    if (task.status !== "completed" || !task.completed_at) {
      return false;
    }

    const time = new Date(task.completed_at).getTime();
    return Number.isFinite(time) && time >= cutoff && time <= now.getTime();
  });

  const pending = tasks.filter(
    (task) => task.status === "pending"
  );

  // Identificar períodos com mais tarefas concluídas
  const periods = {
    morning: 0,
    afternoon: 0,
    evening: 0,
  };

  completed.forEach((task) => {
    const hour = new Date(task.completed_at!).getHours();

    if (hour >= 5 && hour < 12) {
      periods.morning++;
    } else if (hour >= 12 && hour < 18) {
      periods.afternoon++;
    } else {
      periods.evening++;
    }
  });

  if (completed.length >= 5) {
    const [period, count] = Object.entries(periods)
      .sort((a, b) => b[1] - a[1])[0];

    const names: Record<string, string> = {
      morning: "pela manhã",
      afternoon: "à tarde",
      evening: "à noite",
    };

    if (count / completed.length >= 0.45) {
      recommendations.push({
        id: "focus-period",
        title: "Seu período de maior atividade",
        description:
          `Você concluiu ${count} de ${completed.length} tarefas ` +
          `${names[period]} nos últimos 60 dias. ` +
          "Experimente reservar esse período para atividades importantes.",
        confidence: completed.length >= 15 ? "high" : "medium",
        type: "focus",
      });
    }
  }

  // Prioridades e prazos
  const upcoming = pending
    .filter((task) => {
      if (!task.due_date) return false;
      const time = new Date(`${task.due_date}T12:00:00`).getTime();
      return Number.isFinite(time);
    })
    .sort((a, b) =>
      a.due_date!.localeCompare(b.due_date!)
    );

  if (upcoming.length > 0) {
    const task = upcoming[0];

    recommendations.push({
      id: "upcoming-task",
      title: "Uma tarefa merece atenção",
      description:
        `A tarefa "${task.title}" possui prazo em ` +
        `${task.due_date}. Considere incluí-la no próximo planejamento.`,
      confidence: "high",
      type: "priority",
    });
  } else {
    const highPriority = pending.find(
      (task) => task.priority === "high"
    );

    if (highPriority) {
      recommendations.push({
        id: "high-priority",
        title: "Priorize o que importa",
        description:
          `A tarefa "${highPriority.title}" está marcada ` +
          "como prioridade alta. Considere organizá-la primeiro.",
        confidence: "high",
        type: "priority",
      });
    }
  }

  // Avaliações de energia recentes
  const recentEnergy = moodEntries.filter((entry) => {
    const time = new Date(entry.occurred_at).getTime();
    return Number.isFinite(time) && time >= cutoff && time <= now.getTime();
  });

  if (recentEnergy.length >= 5) {
    const average =
      recentEnergy.reduce(
        (sum, entry) => sum + entry.energy,
        0
      ) / recentEnergy.length;

    if (average <= 2.5) {
      recommendations.push({
        id: "energy",
        title: "Ajuste o ritmo",
        description:
          "Seus registros recentes mostram níveis de energia " +
          "mais baixos. Considere sessões menores e pausas regulares.",
        confidence: "medium",
        type: "energy",
      });
    }
  }

  if (recommendations.length === 0) {
    recommendations.push({
      id: "starting",
      title: "Vamos conhecer sua rotina",
      description:
        "Continue registrando suas tarefas e sessões de foco. " +
        "Com mais informações, o BRIO poderá oferecer sugestões personalizadas.",
      confidence: "low",
      type: "progress",
    });
  }

  return recommendations.slice(0, 3);
}
