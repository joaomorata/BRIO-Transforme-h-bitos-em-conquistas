import type { Task, MoodEntry } from "@/context/AppContext";

export type Period = "madrugada" | "manhã" | "tarde" | "noite";

const PERIOD_LABELS: Record<Period, string> = {
  madrugada: "Madrugada (0h–6h)",
  manhã: "Manhã (6h–12h)",
  tarde: "Tarde (12h–18h)",
  noite: "Noite (18h–24h)",
};

const PERIOD_PHRASE: Record<Period, string> = {
  madrugada: "de madrugada",
  manhã: "pela manhã",
  tarde: "à tarde",
  noite: "à noite",
};

const WEEKDAY_LABELS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

const MIN_SAMPLE = 8;
const MIN_SAMPLE_FOR_WEEKDAY = 12;
const WEEKDAY_SHARE_THRESHOLD = 0.28;

function periodFromHour(hour: number): Period {
  if (hour < 6) return "madrugada";
  if (hour < 12) return "manhã";
  if (hour < 18) return "tarde";
  return "noite";
}

export interface RoutineInsight {
  ready: boolean;
  sampleSize: number;
  periodCounts: { period: Period; label: string; count: number }[];
  topPeriod?: Period;
  topWeekday?: string;
  insightText?: string;
  recommendation?: string;
  confidence: "insuficiente" | "inicial" | "moderada";
  minimumSample: number;
}

/**
 * Analisa o comportamento real do usuário (tarefas concluídas + sessões de foco
 * bem avaliadas) para identificar os horários em que ele costuma render mais.
 * Não depende de nenhum serviço externo — é estatística simples sobre os dados
 * que o próprio BRIO já coleta.
 */
export function computeRoutineInsight(tasks: Task[], moodEntries: MoodEntry[]): RoutineInsight {
  const points: Date[] = [];
  const now = Date.now();
  const cutoff = now - 60 * 24 * 60 * 60 * 1000;
  const addPoint = (timestamp: string) => {
    const date = new Date(timestamp);
    if (Number.isFinite(date.getTime()) && date.getTime() <= now && date.getTime() >= cutoff) {
      points.push(date);
    }
  };

  tasks.forEach((t) => {
    if (t.status === "completed" && t.completed_at) addPoint(t.completed_at);
  });

  moodEntries.forEach((m) => {
    if (m.context === "post_focus" && m.energy >= 4) addPoint(m.occurred_at);
  });

  const periodCountMap: Record<Period, number> = { madrugada: 0, manhã: 0, tarde: 0, noite: 0 };
  const weekdayCountMap = [0, 0, 0, 0, 0, 0, 0];

  points.forEach((d) => {
    periodCountMap[periodFromHour(d.getHours())] += 1;
    weekdayCountMap[d.getDay()] += 1;
  });

  const periodCounts = (Object.keys(periodCountMap) as Period[]).map((p) => ({
    period: p,
    label: PERIOD_LABELS[p],
    count: periodCountMap[p],
  }));

  if (points.length < MIN_SAMPLE) {
    return { ready: false, sampleSize: points.length, periodCounts, confidence: "insuficiente", minimumSample: MIN_SAMPLE };
  }

  const topPeriodEntry = [...periodCounts].sort((a, b) => b.count - a.count)[0];
  const topPeriod = topPeriodEntry.count > 0 ? topPeriodEntry.period : undefined;

  let topWeekday: string | undefined;
  if (points.length >= MIN_SAMPLE_FOR_WEEKDAY) {
    const maxCount = Math.max(...weekdayCountMap);
    const share = maxCount / points.length;
    if (share >= WEEKDAY_SHARE_THRESHOLD) {
      topWeekday = WEEKDAY_LABELS[weekdayCountMap.indexOf(maxCount)];
    }
  }

  const confidence = points.length >= 20 ? "moderada" : "inicial";
  const dominantShare = (topPeriodEntry.count / points.length);
  let insightText = "Sua atividade ficou distribuída ao longo do dia nos últimos 60 dias.";
  let recommendation = "Experimente organizar uma tarefa importante no horário em que você se sente mais disposto.";
  if (topPeriod && dominantShare >= 0.35) {
    insightText = `Nos últimos 60 dias, você registrou mais conclusões e avaliações positivas de foco ${PERIOD_PHRASE[topPeriod]}`;
    if (topWeekday) insightText += `, com destaque para ${topWeekday}`;
    insightText += ".";
    recommendation = `Considere experimentar uma tarefa prioritária ${PERIOD_PHRASE[topPeriod]} e observe se esse horário funciona para você.`;
  }

  return { ready: true, sampleSize: points.length, periodCounts, topPeriod, topWeekday, insightText, recommendation, confidence, minimumSample: MIN_SAMPLE };
}
