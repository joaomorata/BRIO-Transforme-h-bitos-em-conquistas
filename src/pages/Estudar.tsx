import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen, Trophy, RotateCcw, CheckCircle2, XCircle, Loader2, CalendarClock, Plus, Trash2, Play,
  Atom, Landmark, Globe2, Calculator, BookText, Monitor, Palette, Dumbbell,
  GraduationCap, BookMarked, Check, Target, Clock,
} from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useApp } from "@/context/AppContext";
import { STUDY_QUESTIONS } from "@/data/studyQuestions";
import EnemPractice from "@/components/estudar/EnemPractice";
import BluexPractice from "@/components/estudar/BluexPractice";
import { cn } from "@/lib/utils";

const SUBJECTS = [
  { id: 17, label: "Ciências", icon: Atom },
  { id: 23, label: "História", icon: Landmark },
  { id: 22, label: "Geografia", icon: Globe2 },
  { id: 19, label: "Matemática", icon: Calculator },
  { id: 10, label: "Literatura", icon: BookText },
  { id: 18, label: "Informática", icon: Monitor },
  { id: 25, label: "Arte", icon: Palette },
  { id: 21, label: "Esportes", icon: Dumbbell },
];

// Mesma lógica de "pontinho colorido" usada em Perfil/Dashboard — sem emoji,
// cores já definidas no design system.
const DIFFICULTIES = [
  { id: "easy", label: "Fácil", xp: 10, color: "hsl(175 80% 50%)" },
  { id: "medium", label: "Médio", xp: 20, color: "hsl(45 90% 60%)" },
  { id: "hard", label: "Difícil", xp: 30, color: "hsl(0 72% 55%)" },
];

const TABS = [
  { id: "practice", label: "Praticar", icon: BookOpen },
  { id: "enem", label: "ENEM", icon: GraduationCap },
  { id: "vestibular", label: "Vestibular", icon: BookMarked },
  { id: "examMode", label: "Modo Prova", icon: CalendarClock },
] as const;

const LETTERS = ["A", "B", "C", "D"];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function subjectAccuracy(
  quizResults: { subject_id: number; correct: number; total: number }[],
  subjectId: number
): number | null {
  const results = quizResults.filter((r) => r.subject_id === subjectId);
  if (!results.length) return null;
  const totalCorrect = results.reduce((sum, r) => sum + r.correct, 0);
  const totalQuestions = results.reduce((sum, r) => sum + r.total, 0);
  return totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : null;
}

function recommendPace(daysRemaining: number): string {
  if (daysRemaining < 0) return "A data marcada já passou — hora de atualizar o plano.";
  if (daysRemaining === 0) return "É hoje! Foque numa revisão rápida dos pontos que você mais erra.";
  if (daysRemaining <= 3) return "Reta final: pelo menos uma sessão por dia até a prova.";
  if (daysRemaining <= 7) return "Essa semana, tente 1 sessão por dia.";
  if (daysRemaining <= 14) return "Recomendo 3 a 4 sessões por semana.";
  return "2 sessões por semana já ajudam — vá aumentando conforme a data se aproximar.";
}

// Cor da faixa lateral do plano de prova, conforme a proximidade da data.
function urgencyColor(daysRemaining: number): string {
  if (daysRemaining <= 3) return "bg-destructive";
  if (daysRemaining <= 7) return "bg-[hsl(45_90%_60%)]";
  return "bg-primary";
}

interface Question {
  question: string;
  correct: string;
  options: string[];
}

type Screen = "select" | "loading" | "quiz" | "result";
type PageView = "practice" | "examMode" | "enem" | "vestibular";

export default function Estudar() {
  const { addXP, logQuizResult, examPlans, quizResults, addExamPlan, deleteExamPlan } = useApp();

  const [pageView, setPageView] = useState<PageView>("practice");
  const [screen, setScreen] = useState<Screen>("select");
  const [selectedSubject, setSelectedSubject] = useState<typeof SUBJECTS[0] | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState(DIFFICULTIES[0]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [totalXP, setTotalXP] = useState(0);
  const [error, setError] = useState("");
  const [examSubjectId, setExamSubjectId] = useState<number | "">("");
  const [examDate, setExamDate] = useState("");

  const startQuiz = useCallback(
    async (subjectOverride?: typeof SUBJECTS[0]) => {
      const subject = subjectOverride ?? selectedSubject;
      if (!subject) return;
      setSelectedSubject(subject);
      setScreen("loading");
      setError("");
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      const subjectQuestions = STUDY_QUESTIONS.filter((question) => question.subjectId === subject.id);
      if (!subjectQuestions.length) {
        setError("Ainda não há questões disponíveis para essa matéria.");
        setScreen("select");
        return;
      }
      const mapped: Question[] = shuffle(subjectQuestions).map((question) => ({
        question: question.question,
        correct: question.correct,
        options: shuffle([question.correct, ...question.incorrect]),
      }));
      setQuestions(mapped);
      setCurrentIndex(0);
      setScore(0);
      setTotalXP(0);
      setSelected(null);
      setScreen("quiz");
    },
    [selectedSubject]
  );

  const practiceFromExamPlan = useCallback(
    (subjectId: number) => {
      const subject = SUBJECTS.find((s) => s.id === subjectId);
      if (!subject) return;
      setPageView("practice");
      startQuiz(subject);
    },
    [startQuiz]
  );

  const handleAnswer = useCallback(
    (option: string) => {
      if (selected !== null) return;
      setSelected(option);
      const isCorrect = option === questions[currentIndex].correct;
      if (isCorrect) {
        setScore((s) => s + 1);
        setTotalXP((x) => x + selectedDifficulty.xp);
        addXP(selectedDifficulty.xp);
      }
    },
    [selected, questions, currentIndex, selectedDifficulty, addXP]
  );

  const nextQuestion = useCallback(() => {
    if (currentIndex + 1 >= questions.length) {
      if (selectedSubject) {
        logQuizResult({
          subject_id: selectedSubject.id,
          subject_label: selectedSubject.label,
          correct: score,
          total: questions.length,
          difficulty: selectedDifficulty.id,
        });
      }
      setScreen("result");
    } else {
      setCurrentIndex((i) => i + 1);
      setSelected(null);
    }
  }, [currentIndex, questions.length, selectedSubject, selectedDifficulty, score, logQuizResult]);

  const reset = () => {
    setScreen("select");
    setSelected(null);
    setQuestions([]);
  };

  const current = questions[currentIndex];

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5 text-primary" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-heading font-bold text-foreground leading-tight">Estudar</h1>
          <p className="text-sm text-muted-foreground">Pratique em português e ganhe XP real.</p>
        </div>
      </div>

      {/* Abas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-secondary/50 border border-border rounded-2xl p-1">
        {TABS.map((tab) => {
          const active = pageView === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setPageView(tab.id)}
              className={cn(
                "relative min-h-11 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 px-2",
                active ? "text-white" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="estudar-tab"
                  className="absolute inset-0 rounded-xl bg-primary shadow-[0_4px_16px_hsl(250_85%_65%/0.3)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <tab.icon className="relative w-3.5 h-3.5 hidden sm:block" />
              <span className="relative">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {pageView === "enem" && <EnemPractice />}
      {pageView === "vestibular" && <BluexPractice />}

      {pageView === "examMode" ? (
        <div className="space-y-5">
          {/* Nova prova */}
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
                <Target className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Nova prova</p>
                <p className="text-xs text-muted-foreground">Marque a matéria e a data para receber um plano.</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={examSubjectId}
                onChange={(e) => setExamSubjectId(e.target.value ? Number(e.target.value) : "")}
                className="flex-1 min-w-0 h-11 rounded-xl border border-input bg-background px-3 text-base sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Selecione a matéria</option>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="min-w-0 max-w-full h-11 rounded-xl border border-input bg-background px-3 text-base sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <button
                onClick={() => {
                  if (!examSubjectId || !examDate) return;
                  const subject = SUBJECTS.find((s) => s.id === examSubjectId);
                  if (!subject) return;
                  addExamPlan({ subject_id: subject.id, subject_label: subject.label, exam_date: examDate });
                  setExamSubjectId("");
                  setExamDate("");
                }}
                disabled={!examSubjectId || !examDate}
                className="h-11 px-4 bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 transition-all shrink-0"
              >
                <Plus className="w-4 h-4" />
                Adicionar
              </button>
            </div>
          </div>

          {/* Planos */}
          {examPlans.length === 0 ? (
            <div className="flex flex-col items-center text-center gap-2 py-8">
              <CalendarClock className="w-6 h-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Nenhuma prova marcada ainda. Adicione uma matéria e uma data acima.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {examPlans
                .slice()
                .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
                .map((plan) => {
                  const daysRemaining = differenceInCalendarDays(new Date(`${plan.exam_date}T00:00:00`), new Date());
                  const accuracy = subjectAccuracy(quizResults, plan.subject_id);
                  const subject = SUBJECTS.find((s) => s.id === plan.subject_id);
                  return (
                    <div key={plan.id} className="relative bg-card border border-border rounded-2xl p-5 pl-6 overflow-hidden">
                      <span className={cn("absolute left-0 top-0 bottom-0 w-1", urgencyColor(daysRemaining))} />

                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-secondary/60 border border-border flex items-center justify-center shrink-0">
                            {subject && <subject.icon className="w-4 h-4 text-primary" />}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">{plan.subject_label}</p>
                            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                              <Clock className="w-3 h-3" />
                              {format(new Date(`${plan.exam_date}T00:00:00`), "d 'de' MMMM", { locale: ptBR })}
                              {" · "}
                              {daysRemaining < 0
                                ? "data já passou"
                                : daysRemaining === 0
                                ? "é hoje"
                                : `${daysRemaining} dia${daysRemaining === 1 ? "" : "s"} restante${daysRemaining === 1 ? "" : "s"}`}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => deleteExamPlan(plan.id)}
                          className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10"
                          aria-label="Remover plano"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-muted-foreground mt-3 leading-relaxed">{recommendPace(daysRemaining)}</p>

                      <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-border">
                        <span className="text-xs text-muted-foreground">
                          {accuracy === null ? (
                            "Sem histórico ainda nessa matéria"
                          ) : (
                            <>
                              Aproveitamento: <span className="font-semibold text-foreground">{accuracy}%</span>
                            </>
                          )}
                        </span>
                        <button
                          onClick={() => practiceFromExamPlan(plan.subject_id)}
                          className="h-9 px-3.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3 h-3" />
                          Praticar agora
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : pageView === "practice" ? (
      <AnimatePresence mode="wait">

        {/* ── SELEÇÃO ── */}
        {screen === "select" && (
          <motion.div
            key="select"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="space-y-4"
          >
            {error && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive text-sm px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            {/* 1. Matéria */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-widest">1 · Matéria</p>
                {selectedSubject && (
                  <span className="text-xs text-primary font-semibold">{selectedSubject.label}</span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SUBJECTS.map((s) => {
                  const active = selectedSubject?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setSelectedSubject(s)}
                      className={cn(
                        "relative flex flex-col items-center gap-2 p-4 rounded-xl border transition-all duration-200",
                        active
                          ? "border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(250_85%_65%/0.4)]"
                          : "border-border bg-secondary/30 hover:border-primary/40 hover:bg-secondary/60"
                      )}
                    >
                      {active && (
                        <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-white" />
                        </span>
                      )}
                      <s.icon className={cn("w-5 h-5", active ? "text-primary" : "text-muted-foreground")} />
                      <span className="text-xs font-semibold text-center leading-tight">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Dificuldade */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-widest">2 · Dificuldade</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DIFFICULTIES.map((d) => {
                  const active = selectedDifficulty.id === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => setSelectedDifficulty(d)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl border transition-all duration-200",
                        active
                          ? "border-primary bg-primary/10"
                          : "border-border bg-secondary/30 hover:border-primary/40 hover:bg-secondary/60"
                      )}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      <span className="text-sm font-semibold">{d.label}</span>
                      <span className="text-[11px] text-primary font-mono font-bold">+{d.xp} XP/acerto</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => startQuiz()}
              disabled={!selectedSubject}
              className="w-full h-12 bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-semibold flex items-center justify-center gap-2 transition-all shadow-[0_4px_20px_hsl(250_85%_65%/0.25)]"
            >
              <Play className="w-4 h-4" />
              {selectedSubject ? `Começar — ${selectedSubject.label}` : "Selecione uma matéria"}
            </button>
          </motion.div>
        )}

        {/* ── LOADING ── */}
        {screen === "loading" && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-40 gap-4"
          >
            <Loader2 className="w-10 h-10 text-primary animate-spin" />
            <p className="text-muted-foreground text-sm">Preparando questões em português...</p>
          </motion.div>
        )}

        {/* ── QUIZ ── */}
        {screen === "quiz" && current && (
          <motion.div
            key={`quiz-${currentIndex}`}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.25 }}
            className="space-y-4"
          >
            {/* Progresso */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  {selectedSubject && <selectedSubject.icon className="w-3.5 h-3.5" />}
                  {selectedSubject?.label}
                  <span className="text-muted-foreground/60">·</span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: selectedDifficulty.color }}
                    />
                    {selectedDifficulty.label}
                  </span>
                </span>
                <span className="font-mono text-primary font-bold">+{totalXP} XP</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-primary rounded-full"
                    animate={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
                <span className="text-xs text-muted-foreground font-mono shrink-0">
                  {currentIndex + 1}/{questions.length}
                </span>
              </div>
            </div>

            {/* Pergunta */}
            <div className="bg-card border border-border rounded-2xl p-6">
              <p className="text-[11px] font-mono text-primary uppercase tracking-widest mb-3">
                Questão {currentIndex + 1}
              </p>
              <p className="text-base font-semibold leading-relaxed text-foreground">{current.question}</p>
            </div>

            {/* Opções */}
            <div className="grid gap-2.5">
              {current.options.map((opt, i) => {
                const isCorrect = opt === current.correct;
                const isSelected = opt === selected;
                const revealed = selected !== null;

                return (
                  <motion.button
                    key={opt}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    onClick={() => handleAnswer(opt)}
                    disabled={revealed}
                    className={cn(
                      "w-full text-left p-3.5 rounded-xl border transition-all duration-200 flex items-center gap-3",
                      revealed && isCorrect && "border-accent bg-accent/10",
                      revealed && isSelected && !isCorrect && "border-destructive bg-destructive/10",
                      !revealed && "border-border bg-card hover:border-primary/50",
                      revealed && !isCorrect && !isSelected && "border-border bg-card opacity-50"
                    )}
                  >
                    <span
                      className={cn(
                        "w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-mono font-bold shrink-0",
                        revealed && isCorrect && "border-accent text-accent",
                        revealed && isSelected && !isCorrect && "border-destructive text-destructive",
                        !revealed && "border-border text-muted-foreground"
                      )}
                    >
                      {LETTERS[i]}
                    </span>
                    <span className="text-sm font-medium flex-1 leading-snug">{opt}</span>
                    {revealed && isCorrect && <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />}
                    {revealed && isSelected && !isCorrect && <XCircle className="w-4 h-4 text-destructive shrink-0" />}
                  </motion.button>
                );
              })}
            </div>

            {/* Feedback + próxima */}
            <AnimatePresence>
              {selected !== null && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex items-center justify-between gap-3 p-4 rounded-xl border",
                    selected === current.correct
                      ? "bg-accent/10 border-accent/20 text-accent"
                      : "bg-destructive/10 border-destructive/20 text-destructive"
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {selected === current.correct ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    {selected === current.correct
                      ? `Correto! +${selectedDifficulty.xp} XP`
                      : `Errou! Resposta: ${current.correct}`}
                  </span>
                  <button
                    onClick={nextQuestion}
                    className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors shrink-0"
                  >
                    {currentIndex + 1 >= questions.length ? "Ver resultado" : "Próxima"}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ── RESULTADO ── */}
        {screen === "result" && (
          <motion.div
            key="result"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card border border-border rounded-2xl p-4 sm:p-8 flex flex-col items-center gap-6 text-center"
          >
            <div className="w-20 h-20 rounded-2xl bg-primary/20 border border-primary/30 flex items-center justify-center">
              <Trophy className="w-10 h-10 text-primary" />
            </div>

            <div>
              <h2 className="text-2xl font-heading font-black">Quiz Concluído!</h2>
              <p className="flex items-center justify-center gap-1.5 text-muted-foreground text-sm mt-1">
                {selectedSubject && <selectedSubject.icon className="w-3.5 h-3.5" />}
                {selectedSubject?.label} · {selectedDifficulty.label}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full">
              <div className="bg-secondary/60 border border-border rounded-xl p-3 sm:p-4">
                <p className="text-lg sm:text-2xl font-heading font-black">
                  {score}/{questions.length}
                </p>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">Acertos</p>
              </div>
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 sm:p-4">
                <p className="text-lg sm:text-2xl font-heading font-black text-primary">+{totalXP}</p>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">XP ganho</p>
              </div>
              <div className="bg-secondary/60 border border-border rounded-xl p-3 sm:p-4">
                <p className="text-lg sm:text-2xl font-heading font-black">
                  {Math.round((score / questions.length) * 100)}%
                </p>
                <p className="text-[10px] sm:text-xs text-muted-foreground mt-1">Aproveit.</p>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              {score === questions.length
                ? "Perfeito! Mandou muito bem!"
                : score >= questions.length * 0.7
                ? "Ótimo resultado! Continue assim!"
                : score >= questions.length * 0.5
                ? "Bom esforço! Revise o conteúdo."
                : "Continue estudando! Você vai melhorar!"}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <button
                onClick={() => startQuiz()}
                className="flex-1 h-11 bg-primary hover:bg-primary/90 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                Jogar de novo
              </button>
              <button
                onClick={reset}
                className="flex-1 h-11 bg-secondary hover:bg-secondary/80 text-foreground rounded-xl font-semibold text-sm transition-all"
              >
                Trocar matéria
              </button>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
      ) : null}
    </div>
  );
}
