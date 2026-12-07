
import { useState } from "react";
import {
  Trophy,
  Target,
  Flame,
  Zap,
  Timer,
  Star,
  CheckCircle2,
  Lock,
  Clock,
  Crown,
  Award,
  ListChecks,
  TrendingUp,
  ChevronRight,
} from "lucide-react";

import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

// ========================================
// TIPOS
// ========================================

type AchievementType =
  | "tasks_completed"
  | "streak"
  | "pomodoros"
  | "focus_minutes"
  | "xp";

type Category =
  | "all"
  | "tasks"
  | "focus"
  | "streak"
  | "xp";

type Rarity =
  | "common"
  | "rare"
  | "epic"
  | "legendary";

type StatusFilter =
  | "all"
  | "unlocked"
  | "locked";

type SortOption =
  | "default"
  | "progress"
  | "rarity";

// ========================================
// CATEGORIAS
// ========================================

const CATEGORIES = [
  { key: "all", label: "Todas", icon: Trophy },
  { key: "tasks", label: "Tarefas", icon: ListChecks },
  { key: "focus", label: "Foco", icon: Timer },
  { key: "streak", label: "Constância", icon: Flame },
  { key: "xp", label: "XP", icon: Zap },
] as const;

// ========================================
// RARIDADES
// ========================================

const RARITIES = {
  common: {
    label: "Comum",
    color: "text-muted-foreground",
    order: 1,
  },

  rare: {
    label: "Rara",
    color: "text-blue-500",
    order: 2,
  },

  epic: {
    label: "Épica",
    color: "text-violet-500",
    order: 3,
  },

  legendary: {
    label: "Lendária",
    color: "text-amber-500",
    order: 4,
  },
};

// ========================================
// CATÁLOGO DE CONQUISTAS
// ========================================

interface Achievement {
  key: string;
  title: string;
  desc: string;
  icon: typeof Trophy;
  type: AchievementType;
  category: Exclude<Category, "all">;
  rarity: Rarity;
  value: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  // TAREFAS

  {
    key: "first_task",
    title: "Primeiro Passo",
    desc: "Complete sua primeira tarefa",
    icon: CheckCircle2,
    type: "tasks_completed",
    category: "tasks",
    rarity: "common",
    value: 1,
  },
  {
    key: "task_10",
    title: "Produtivo",
    desc: "Complete 10 tarefas",
    icon: Target,
    type: "tasks_completed",
    category: "tasks",
    rarity: "common",
    value: 10,
  },
  {
    key: "task_25",
    title: "Organizado",
    desc: "Complete 25 tarefas",
    icon: ListChecks,
    type: "tasks_completed",
    category: "tasks",
    rarity: "rare",
    value: 25,
  },
  {
    key: "task_50",
    title: "Imparável",
    desc: "Complete 50 tarefas",
    icon: Zap,
    type: "tasks_completed",
    category: "tasks",
    rarity: "rare",
    value: 50,
  },
  {
    key: "task_100",
    title: "Centurião",
    desc: "Complete 100 tarefas",
    icon: Award,
    type: "tasks_completed",
    category: "tasks",
    rarity: "epic",
    value: 100,
  },
  {
    key: "task_250",
    title: "Referência",
    desc: "Complete 250 tarefas",
    icon: Crown,
    type: "tasks_completed",
    category: "tasks",
    rarity: "legendary",
    value: 250,
  },

  // FOCO

  {
    key: "pomo_1",
    title: "Primeiro Foco",
    desc: "Complete seu primeiro Pomodoro",
    icon: Timer,
    type: "pomodoros",
    category: "focus",
    rarity: "common",
    value: 1,
  },
  {
    key: "pomo_10",
    title: "Focado",
    desc: "Complete 10 Pomodoros",
    icon: Target,
    type: "pomodoros",
    category: "focus",
    rarity: "rare",
    value: 10,
  },
  {
    key: "pomo_50",
    title: "Mestre do Foco",
    desc: "Complete 50 Pomodoros",
    icon: Trophy,
    type: "pomodoros",
    category: "focus",
    rarity: "epic",
    value: 50,
  },
  {
    key: "focus_60",
    title: "Tempo Bem Gasto",
    desc: "Acumule 1 hora de foco",
    icon: Clock,
    type: "focus_minutes",
    category: "focus",
    rarity: "common",
    value: 60,
  },
  {
    key: "focus_300",
    title: "Concentração",
    desc: "Acumule 5 horas de foco",
    icon: Clock,
    type: "focus_minutes",
    category: "focus",
    rarity: "rare",
    value: 300,
  },
  {
    key: "focus_600",
    title: "Mestre do Tempo",
    desc: "Acumule 10 horas de foco",
    icon: Award,
    type: "focus_minutes",
    category: "focus",
    rarity: "epic",
    value: 600,
  },

  // CONSTÂNCIA

  {
    key: "streak_3",
    title: "Constância",
    desc: "Mantenha 3 dias seguidos de atividade",
    icon: Flame,
    type: "streak",
    category: "streak",
    rarity: "common",
    value: 3,
  },
  {
    key: "streak_7",
    title: "Semana de Fogo",
    desc: "Mantenha 7 dias seguidos de atividade",
    icon: Flame,
    type: "streak",
    category: "streak",
    rarity: "rare",
    value: 7,
  },
  {
    key: "streak_30",
    title: "Lenda",
    desc: "Alcance uma sequência de 30 dias",
    icon: Star,
    type: "streak",
    category: "streak",
    rarity: "legendary",
    value: 30,
  },

  // EXPERIÊNCIA

  {
    key: "xp_500",
    title: "Meio Milhar",
    desc: "Acumule 500 XP",
    icon: Zap,
    type: "xp",
    category: "xp",
    rarity: "common",
    value: 500,
  },
  {
    key: "xp_1000",
    title: "Em Ascensão",
    desc: "Acumule 1.000 XP",
    icon: TrendingUp,
    type: "xp",
    category: "xp",
    rarity: "rare",
    value: 1000,
  },
  {
    key: "xp_2000",
    title: "Veterano",
    desc: "Acumule 2.000 XP",
    icon: Award,
    type: "xp",
    category: "xp",
    rarity: "rare",
    value: 2000,
  },
  {
    key: "xp_5000",
    title: "Elite",
    desc: "Acumule 5.000 XP",
    icon: Star,
    type: "xp",
    category: "xp",
    rarity: "epic",
    value: 5000,
  },
  {
    key: "xp_10000",
    title: "Lenda BRIO",
    desc: "Acumule 10.000 XP",
    icon: Crown,
    type: "xp",
    category: "xp",
    rarity: "legendary",
    value: 10000,
  },
];

// ========================================
// FORMATAÇÃO
// ========================================

function formatNumber(value: number) {
  return value.toLocaleString("pt-BR");
}

function getUnit(type: AchievementType) {
  switch (type) {
    case "tasks_completed":
      return "tarefas";
    case "pomodoros":
      return "sessões";
    case "streak":
      return "dias";
    case "focus_minutes":
      return "min";
    case "xp":
      return "XP";
  }
}

// ========================================
// PÁGINA PRINCIPAL
// ========================================

export default function Achievements() {
  const { stats } = useApp();

  const [category, setCategory] =
    useState<Category>("all");

  const [status, setStatus] =
    useState<StatusFilter>("all");

  const [sort, setSort] =
    useState<SortOption>("default");

  // Utiliza exclusivamente as estatísticas reais.
  function getCurrent(type: AchievementType) {
    switch (type) {
      case "tasks_completed":
        return stats.tasks_completed ?? 0;

      case "pomodoros":
        return stats.pomodoros_completed ?? 0;

      case "focus_minutes":
        return stats.total_focus_minutes ?? 0;

      case "streak":
        return stats.best_streak ?? 0;

      case "xp":
        return stats.total_xp ?? 0;
    }
  }

  const achievements = ACHIEVEMENTS.map((achievement) => {
    const current = Math.max(
      0,
      getCurrent(achievement.type)
    );

    const progress = Math.min(
      (current / achievement.value) * 100,
      100
    );

    return {
      ...achievement,
      current,
      progress,
      done: current >= achievement.value,
    };
  });

  const unlocked = achievements.filter(
    (achievement) => achievement.done
  ).length;

  const total = achievements.length;

  const overallProgress = Math.round(
    (unlocked / total) * 100
  );

  const nextAchievement = achievements
    .filter((achievement) => !achievement.done)
    .sort((a, b) => b.progress - a.progress)[0];

  // ========================================
  // FILTROS
  // ========================================

  const visibleAchievements = achievements.filter(
    (achievement) => {
      if (
        category !== "all" &&
        achievement.category !== category
      ) {
        return false;
      }

      if (
        status === "unlocked" &&
        !achievement.done
      ) {
        return false;
      }

      if (
        status === "locked" &&
        achievement.done
      ) {
        return false;
      }

      return true;
    }
  );

  if (sort === "progress") {
    visibleAchievements.sort(
      (a, b) => b.progress - a.progress
    );
  }

  if (sort === "rarity") {
    visibleAchievements.sort(
      (a, b) =>
        RARITIES[b.rarity].order -
        RARITIES[a.rarity].order
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">

      {/* CABEÇALHO */}
      <header className="flex flex-wrap items-center justify-between gap-3">

        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
            <Trophy className="w-6 h-6 text-yellow-500" />
            Conquistas
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Acompanhe os marcos da sua jornada de produtividade.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">

          <Trophy className="w-4 h-4 text-yellow-500" />

          <span className="text-sm font-semibold text-foreground">
            {unlocked}/{total}
          </span>

        </div>

      </header>

      {/* RESUMO */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* PROGRESSO GERAL */}
        <div className="rounded-xl border border-border bg-card p-5 flex items-center gap-5">

          <div className="relative w-20 h-20 shrink-0">

            <svg
              viewBox="0 0 100 100"
              className="w-full h-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="text-muted"
              />

              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 42}
                strokeDashoffset={
                  2 * Math.PI * 42 *
                  (1 - overallProgress / 100)
                }
                className="text-primary"
              />
            </svg>

            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-lg font-bold text-foreground">
                {overallProgress}%
              </span>
            </div>

          </div>

          <div className="flex-1 min-w-0">

            <h2 className="font-semibold text-foreground">
              Seu progresso
            </h2>

            <p className="text-sm text-muted-foreground mt-1">
              {unlocked} de {total} conquistas desbloqueadas
            </p>

            <div
              className="h-2 bg-muted rounded-full overflow-hidden mt-4"
              role="progressbar"
              aria-label="Progresso geral"
              aria-valuenow={overallProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{
                  width: `${overallProgress}%`,
                }}
              />
            </div>

          </div>

        </div>

        {/* PRÓXIMA CONQUISTA */}
        <div className="rounded-xl border border-border bg-card p-5">

          {nextAchievement ? (
            <div className="flex items-center gap-4 h-full">

              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">

                <nextAchievement.icon className="w-7 h-7 text-primary" />

              </div>

              <div className="flex-1 min-w-0">

                <p className="text-xs text-muted-foreground mb-1">
                  Próxima conquista
                </p>

                <h2 className="font-semibold text-foreground">
                  {nextAchievement.title}
                </h2>

                <p className="text-xs text-muted-foreground mt-1">
                  {nextAchievement.desc}
                </p>

                <div className="h-1.5 rounded-full bg-muted overflow-hidden mt-3">

                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{
                      width: `${nextAchievement.progress}%`,
                    }}
                  />

                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  {formatNumber(nextAchievement.current)}
                  {" de "}
                  {formatNumber(nextAchievement.value)}
                  {" "}
                  {getUnit(nextAchievement.type)}
                </p>

              </div>

              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />

            </div>
          ) : (
            <div className="flex items-center gap-4 h-full">

              <Trophy className="w-10 h-10 text-yellow-500 shrink-0" />

              <div>
                <h2 className="font-semibold text-foreground">
                  Coleção completa
                </h2>

                <p className="text-sm text-muted-foreground">
                  Todas as conquistas foram desbloqueadas.
                </p>
              </div>

            </div>
          )}

        </div>

      </section>

      {/* CATEGORIAS */}
      <nav
        aria-label="Categorias de conquistas"
        className="flex flex-wrap items-center gap-2"
      >

        {CATEGORIES.map((item) => {
          const count =
            item.key === "all"
              ? total
              : achievements.filter(
                  (a) => a.category === item.key
                ).length;

          const selected = category === item.key;

          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setCategory(item.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                selected
                  ? "bg-primary/10 border-primary/40 text-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >

              <item.icon className="w-4 h-4" />

              {item.label}

              <span className="text-xs opacity-70">
                {count}
              </span>

            </button>
          );
        })}

      </nav>

      {/* FILTROS E ORDENAÇÃO */}
      <section className="space-y-4">

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

          <div>
            <h2 className="font-semibold text-foreground">
              {category === "all"
                ? "Todas as conquistas"
                : CATEGORIES.find(
                    (item) => item.key === category
                  )?.label}
            </h2>

            <p className="text-xs text-muted-foreground mt-1">
              {visibleAchievements.length} conquistas
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">

            <select
              value={status}
              aria-label="Filtrar por situação"
              onChange={(e) =>
                setStatus(
                  e.target.value as StatusFilter
                )
              }
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
            >

              <option value="all">
                Todas
              </option>

              <option value="unlocked">
                Desbloqueadas
              </option>

              <option value="locked">
                Bloqueadas
              </option>

            </select>

            <select
              value={sort}
              aria-label="Ordenar conquistas"
              onChange={(e) =>
                setSort(
                  e.target.value as SortOption
                )
              }
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
            >

              <option value="default">
                Ordem padrão
              </option>

              <option value="progress">
                Maior progresso
              </option>

              <option value="rarity">
                Raridade
              </option>

            </select>

          </div>

        </div>

        {/* CARTÕES */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">

          {visibleAchievements.map((achievement) => {
            const rarity =
              RARITIES[achievement.rarity];

            return (
              <article
                key={achievement.key}
                className={cn(
                  "rounded-xl border bg-card p-4 transition-colors",
                  achievement.done
                    ? "border-primary/40"
                    : "border-border hover:border-muted-foreground/30"
                )}
              >

                {/* ÍCONE E TÍTULO */}
                <div className="flex items-start gap-3">

                  <div
                    className={cn(
                      "w-11 h-11 rounded-xl flex items-center justify-center shrink-0",
                      achievement.done
                        ? "bg-primary/15"
                        : "bg-muted"
                    )}
                  >

                    <achievement.icon
                      className={cn(
                        "w-5 h-5",
                        achievement.done
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    />

                  </div>

                  <div className="flex-1 min-w-0">

                    <h3 className="text-sm font-semibold text-foreground">
                      {achievement.title}
                    </h3>

                    <p className="text-xs text-muted-foreground mt-1">
                      {achievement.desc}
                    </p>

                  </div>

                  {achievement.done ? (
                    <CheckCircle2
                      className="w-4 h-4 text-teal-500 shrink-0"
                      aria-label="Desbloqueada"
                    />
                  ) : (
                    <Lock
                      className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                      aria-label="Bloqueada"
                    />
                  )}

                </div>

                {/* RARIDADE */}
                <p
                  className={cn(
                    "text-xs font-medium mt-3",
                    rarity.color
                  )}
                >
                  {rarity.label}
                </p>

                {/* PROGRESSO */}
                <div className="mt-3">

                  <div
                    className="h-1.5 w-full rounded-full bg-muted overflow-hidden"
                    role="progressbar"
                    aria-label={achievement.title}
                    aria-valuenow={Math.floor(
                      achievement.progress
                    )}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >

                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        achievement.done
                          ? "bg-primary"
                          : "bg-muted-foreground/40"
                      )}
                      style={{
                        width: `${achievement.progress}%`,
                      }}
                    />

                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2">

                    <span className="text-xs text-muted-foreground">

                      {achievement.done
                        ? "Desbloqueada"
                        : `${formatNumber(achievement.current)} de ${formatNumber(achievement.value)} ${getUnit(achievement.type)}`}

                    </span>

                    <span
                      className={cn(
                        "text-xs font-medium",
                        achievement.done
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {Math.floor(achievement.progress)}%
                    </span>

                  </div>

                </div>

              </article>
            );
          })}

        </div>

        {/* FILTRO SEM RESULTADOS */}
        {visibleAchievements.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-10 text-center">

            <Trophy className="w-8 h-8 mx-auto text-muted-foreground mb-3" />

            <h3 className="font-semibold text-foreground">
              Nenhuma conquista encontrada
            </h3>

            <p className="text-sm text-muted-foreground mt-1">
              Experimente selecionar outro filtro.
            </p>

            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setStatus("all");
                setSort("default");
              }}
              className="mt-4 text-sm font-medium text-primary hover:underline"
            >
              Limpar filtros
            </button>

          </div>
        )}

      </section>

      <footer className="text-xs text-muted-foreground text-center py-2">
        As conquistas são calculadas automaticamente
        com base nas suas atividades no BRIO.
      </footer>

    </div>
  );
}
