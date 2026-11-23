
import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  Sparkles,
  CalendarClock,
  Flag,
  Lightbulb,
} from "lucide-react";
import { format } from "date-fns";
import { useApp } from "@/context/AppContext";
import { computeRoutineInsight } from "@/lib/routineInsights";
import WeeklyPlannerCard from "@/components/dashboard/WeeklyPlannerCard";

export default function SmartRoutineCard() {
  const { tasks, moodEntries } = useApp();

  const insight = useMemo(
    () => computeRoutineInsight(tasks, moodEntries),
    [tasks, moodEntries]
  );

  const recommendations = useMemo(() => {
    const items: {
      id: string;
      title: string;
      description: string;
    }[] = [];

    const pending = tasks.filter(
      (task) => task.status === "pending"
    );

    const today = format(new Date(), "yyyy-MM-dd");

    const withDeadline = pending
      .filter(
        (task) =>
          typeof task.due_date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(task.due_date)
      )
      .sort((a, b) =>
        a.due_date!.localeCompare(b.due_date!)
      );

    const urgent = withDeadline.find(
      (task) => task.due_date! <= today
    );

    if (urgent) {
      items.push({
        id: "deadline",
        title: "Prazo que merece atenção",
        description:
          urgent.due_date! < today
            ? `A tarefa "${urgent.title}" está atrasada. ` +
              "Considere reorganizar seu planejamento."
            : `A tarefa "${urgent.title}" vence hoje. ` +
              "Considere priorizá-la.",
      });
    } else if (withDeadline.length > 0) {
      const next = withDeadline[0];

      items.push({
        id: "deadline",
        title: "Próxima tarefa com prazo",
        description:
          `"${next.title}" possui prazo em ` +
          `${next.due_date}. Organize um horário para realizá-la.`,
      });
    }

    const highPriority = pending.find(
      (task) =>
        task.priority === "high" &&
        task.id !== urgent?.id &&
        task.id !== withDeadline[0]?.id
    );

    if (highPriority) {
      items.push({
        id: "priority",
        title: "Prioridade importante",
        description:
          `"${highPriority.title}" está marcada como ` +
          "prioridade alta. Considere incluí-la no próximo período de foco.",
      });
    }

    const cutoff = Date.now() - 14 * 86400000;

    const recentEnergy = moodEntries.filter((entry) => {
      const timestamp = new Date(entry.occurred_at).getTime();

      return (
        entry.context === "pre_focus" &&
        Number.isFinite(timestamp) &&
        timestamp >= cutoff &&
        timestamp <= Date.now()
      );
    });

    if (recentEnergy.length >= 5) {
      const average =
        recentEnergy.reduce(
          (sum, entry) => sum + entry.energy,
          0
        ) / recentEnergy.length;

      if (average <= 2.5) {
        items.push({
          id: "energy",
          title: "Ajuste seu ritmo",
          description:
            "Seus registros recentes indicam energia mais baixa. " +
            "Experimente sessões menores e pausas regulares.",
        });
      }
    }

    if (items.length === 0) {
      items.push({
        id: "progress",
        title: "Continue construindo sua rotina",
        description:
          "Registre atividades e sessões de foco para receber " +
          "recomendações cada vez mais personalizadas.",
      });
    }

    return items.slice(0, 3);
  }, [tasks, moodEntries]);

  return (
    <div className="bg-card border border-border rounded-2xl p-5">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">
          Sua rotina inteligente
        </h3>
      </div>

      {!insight.ready ? (
        <p className="mb-4 text-xs text-muted-foreground">
          Continue registrando atividades e sessões de foco
          ({insight.sampleSize}/{insight.minimumSample})
          para identificar seus horários de maior atividade.
        </p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            {insight.insightText}
          </p>

          <p className="mb-3 text-xs text-foreground">
            {insight.recommendation}
          </p>

          <p className="mb-3 text-[11px] text-muted-foreground">
            {insight.sampleSize} registros recentes ·
            Confiança {insight.confidence}
          </p>

          <div className="h-32 mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={insight.periodCounts}
                layout="vertical"
                margin={{ left: 8 }}
              >
                <XAxis type="number" hide />

                <YAxis
                  type="category"
                  dataKey="label"
                  width={112}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fontSize: 10,
                    fill: "hsl(var(--muted-foreground))",
                  }}
                />

                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "12px",
                    fontSize: 12,
                    color: "hsl(var(--foreground))",
                  }}
                />

                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {insight.periodCounts.map((entry) => (
                    <Cell
                      key={entry.period}
                      fill={
                        entry.period === insight.topPeriod
                          ? "hsl(250 85% 65%)"
                          : "hsl(250 85% 65% / 0.25)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      <div className="border-t border-border pt-4 space-y-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-primary" />
          <h4 className="text-xs font-semibold text-foreground">
            Recomendações para você
          </h4>
        </div>

        {recommendations.map((item) => (
          <div
            key={item.id}
            className="rounded-xl bg-muted/40 border border-border p-3"
          >
            <div className="flex items-center gap-2 mb-1">
              {item.id === "deadline" ? (
                <CalendarClock className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Flag className="h-3.5 w-3.5 text-primary" />
              )}

              <span className="text-xs font-medium text-foreground">
                {item.title}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              {item.description}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-4 text-[11px] text-muted-foreground">
        Sugestões baseadas nos registros disponíveis.
        Você pode adaptar sua rotina como preferir.
      </p>
    </div>
  );
}
