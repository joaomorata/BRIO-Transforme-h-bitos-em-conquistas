
import { useRef, useState } from "react";
import {
  UserRound, Pencil, Share2, Calendar,
  Trophy, Flame, Timer, CheckCircle2,
  Zap, Palette, Award, Lock, LogOut,
  Clock, X, Loader2, ChevronRight,
  AlertCircle, Shield,
} from "lucide-react";

import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

import {
  useApp,
  calculateLevel,
  xpProgress,
  xpForNextLevel,
} from "@/context/AppContext";

import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import UserAvatar from "@/components/ui/UserAvatar";
import { ACHIEVEMENTS } from "@/pages/Achievements";

// ========================================
// PERSONALIZAÇÃO
// ========================================

const COLORS = [
  "hsl(250 85% 65%)",
  "hsl(175 80% 50%)",
  "hsl(45 90% 60%)",
  "hsl(330 80% 60%)",
  "hsl(200 80% 55%)",
];

const THEMES = [
  { id: "brio2026_especial", label: "BRIO 2026 Especial", minLevel: 0 },
  { id: "brio2026", label: "BRIO 2026", minLevel: 0 },
  { id: "brio_classic", label: "Plataforma BRIO", minLevel: 0 },
  { id: "madeira", label: "Madeira", minLevel: 0 },
  { id: "alvo", label: "Alvo", minLevel: 5 },
  { id: "aviao", label: "Avião", minLevel: 10 },
  { id: "fogo", label: "Fogo", minLevel: 15 },
  { id: "gladiador", label: "Gladiador", minLevel: 20 },
  { id: "hoverboard", label: "Hoverboard", minLevel: 25 },
  { id: "foguete", label: "Foguete", minLevel: 30 },
];

const DIVISIONS = [
  { label: "Bronze", minLevel: 0, color: "#b98149" },
  { label: "Prata", minLevel: 5, color: "#94a3b8" },
  { label: "Ouro", minLevel: 10, color: "#eab308" },
  { label: "Platina", minLevel: 20, color: "#14b8a6" },
  { label: "Diamante", minLevel: 30, color: "#818cf8" },
];

const TABS = [
  { id: "overview", label: "Visão geral", icon: UserRound },
  { id: "themes", label: "Personalização", icon: Palette },
  { id: "achievements", label: "Conquistas", icon: Trophy },
  { id: "divisions", label: "Divisões", icon: Award },
] as const;

type Tab = typeof TABS[number]["id"];

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted";

const panelClass =
  "rounded-xl border border-border bg-card p-5";

const number = (value: number) =>
  value.toLocaleString("pt-BR");

function formatFocus(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;

  return hours > 0
    ? `${hours}h ${remaining}min`
    : `${remaining}min`;
}

// ========================================
// PÁGINA PRINCIPAL
// ========================================

export default function Profile() {
  const { stats } = useApp();
  const { user, logout, updateProfile } = useAuth();

  const navigate = useNavigate();
  const cardRef = useRef<HTMLDialogElement>(null);

  const [tab, setTab] = useState<Tab>("overview");
  const [savingTheme, setSavingTheme] = useState<string | null>(null);
  const [themeError, setThemeError] = useState("");
  const [themeSuccess, setThemeSuccess] = useState("");

  const name = user?.name || "Estudante";
  const level = calculateLevel(stats.total_xp);
  const progress = Math.min(100, Math.max(0, xpProgress(stats.total_xp)));
  const nextLevelXP = xpForNextLevel(stats.total_xp);
  const missingXP = Math.max(0, nextLevelXP - stats.total_xp);

  const division =
    [...DIVISIONS].reverse().find(
      (item) => level >= item.minLevel
    ) || DIVISIONS[0];

  const nextDivision = DIVISIONS.find(
    (item) => item.minLevel > level
  );

  const createdAt = user?.createdAt
    ? new Date(user.createdAt)
    : null;

  const memberSince =
    createdAt && !Number.isNaN(createdAt.getTime())
      ? format(createdAt, "MMMM 'de' yyyy", { locale: ptBR })
      : null;

  const metrics: Record<string, number> = {
    tasks_completed: stats.tasks_completed ?? 0,
    pomodoros: stats.pomodoros_completed ?? 0,
    focus_minutes: stats.total_focus_minutes ?? 0,
    streak: stats.best_streak ?? 0,
    xp: stats.total_xp ?? 0,
  };

  const achievements = ACHIEVEMENTS.map((item) => {
    const current = metrics[item.type] ?? 0;

    return {
      ...item,
      current,
      done: current >= item.value,
      progress: Math.min(
        100,
        Math.max(0, current / item.value * 100)
      ),
    };
  });

  const unlocked = achievements.filter((item) => item.done);

  const nextAchievement = achievements
    .filter((item) => !item.done)
    .sort((a, b) => b.progress - a.progress)[0];

  const statistics = [
    {
      label: "Tarefas concluídas",
      value: number(stats.tasks_completed),
      icon: CheckCircle2,
      color: "text-emerald-500",
    },
    {
      label: "Tempo de foco",
      value: formatFocus(stats.total_focus_minutes),
      icon: Clock,
      color: "text-primary",
    },
    {
      label: "Pomodoros",
      value: number(stats.pomodoros_completed),
      icon: Timer,
      color: "text-blue-500",
    },
    {
      label: "Melhor sequência",
      value: `${stats.best_streak} dias`,
      icon: Flame,
      color: "text-orange-500",
    },
  ];

  // ========================================
  // ALTERAR TEMA
  // ========================================

  async function handleSelectTheme(
    themeId: string,
    color: string
  ) {
    if (savingTheme) return;

    const theme = THEMES.find(
      (item) => item.id === themeId
    );

    if (!theme || level < theme.minLevel) return;

    setThemeError("");
    setThemeSuccess("");
    setSavingTheme(themeId);

    try {
      const result = await updateProfile({
        avatarColor: color,
        theme: themeId,
      });

      if (!result.success) {
        setThemeError(
          result.error || "Não foi possível aplicar o tema."
        );
      } else {
        setThemeSuccess("Tema atualizado com sucesso.");
      }
    } catch {
      setThemeError("Erro ao atualizar o tema.");
    } finally {
      setSavingTheme(null);
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">

      {/* TÍTULO */}
      <header>
        <h1 className="text-2xl font-heading font-bold text-foreground">
          Meu perfil
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Acompanhe sua evolução e personalize sua experiência.
        </p>
      </header>

      {/* IDENTIDADE DO USUÁRIO */}
      <section className="rounded-xl border border-border bg-card overflow-hidden">

        <div
          className="h-24 sm:h-28 border-b border-border"
          style={{
            background: `linear-gradient(110deg, color-mix(in srgb, ${user?.avatarColor || COLORS[0]} 21%, transparent), transparent)`,
          }}
        />

        <div className="px-5 sm:px-7 pb-6">

          <div className="flex flex-wrap items-start justify-between gap-4">

            <div className="-mt-10 relative">
              <UserAvatar
                url={user?.avatarUrl}
                color={user?.avatarColor}
                name={name}
                size={84}
                className="rounded-full border-4 border-card shadow-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-4">
              <button
                type="button"
                onClick={() => cardRef.current?.showModal()}
                className={buttonClass}
              >
                <Share2 className="w-4 h-4" />
                Cartão
              </button>

              <Link
                to="/profile/edit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                <Pencil className="w-4 h-4" />
                Editar perfil
              </Link>
            </div>

          </div>

          <div className="mt-4">

            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-heading font-bold text-foreground break-words">
                {name}
              </h2>

              <span
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium"
                style={{ color: division.color }}
              >
                <Shield className="w-3.5 h-3.5" />
                {division.label}
              </span>
            </div>

            <p className="text-sm text-muted-foreground mt-1 break-all">
              {user?.email}
            </p>

            {user?.bio && (
              <p className="text-sm text-foreground mt-3 max-w-2xl whitespace-pre-wrap break-words">
                {user.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-xs text-muted-foreground">

              {memberSince && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  Membro desde {memberSince}
                </span>
              )}

              <span className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-orange-500" />
                {stats.current_streak} dias de sequência atual
              </span>

            </div>

          </div>
        </div>
      </section>

      {/* ESTATÍSTICAS */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">

        {statistics.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="flex items-center gap-2">
              <item.icon className={cn("w-4 h-4 shrink-0", item.color)} />
              <span className="text-xs text-muted-foreground">
                {item.label}
              </span>
            </div>

            <p className="mt-3 text-xl sm:text-2xl font-heading font-bold text-foreground">
              {item.value}
            </p>
          </div>
        ))}

      </section>

      {/* NAVEGAÇÃO DO PERFIL */}
      <nav
        aria-label="Seções do perfil"
        className="flex gap-2 overflow-x-auto border-b border-border"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-medium whitespace-nowrap transition-colors",
              tab === item.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <item.icon className="w-4 h-4" />
            {item.label}
          </button>
        ))}
      </nav>

      {/* VISÃO GERAL */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* PROGRESSÃO */}
          <section className={panelClass}>

            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              Progressão
            </h3>

            <div className="flex items-center gap-4 mt-5">
              <div className="w-16 h-16 rounded-xl border border-primary/20 bg-primary/10 flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] text-primary">NÍVEL</span>
                <span className="text-2xl font-bold text-primary">
                  {level}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {number(stats.total_xp)} XP
                  </span>
                  <span className="text-muted-foreground">
                    {number(nextLevelXP)} XP
                  </span>
                </div>

                <div
                  className="h-2 rounded-full bg-muted overflow-hidden mt-2"
                  role="progressbar"
                  aria-label="Progresso para o próximo nível"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  Faltam {number(missingXP)} XP para o nível {level + 1}
                </p>
              </div>
            </div>

            <div className="border-t border-border mt-5 pt-4 flex items-center justify-between gap-3">

              <div>
                <p className="text-xs text-muted-foreground">
                  Divisão atual
                </p>
                <p
                  className="font-semibold mt-1"
                  style={{ color: division.color }}
                >
                  {division.label}
                </p>
              </div>

              {nextDivision && (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">
                    Próxima divisão
                  </p>
                  <p className="text-sm font-medium text-foreground mt-1">
                    {nextDivision.label} · Nível {nextDivision.minLevel}
                  </p>
                </div>
              )}

            </div>

          </section>

          {/* RESUMO DAS CONQUISTAS */}
          <section className={panelClass}>

            <div className="flex justify-between items-center gap-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Trophy className="w-4 h-4 text-yellow-500" />
                Conquistas
              </h3>

              <Link
                to="/achievements"
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                Ver todas
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex items-end justify-between mt-5">
              <p className="text-3xl font-heading font-bold text-foreground">
                {unlocked.length}
                <span className="text-lg text-muted-foreground">
                  /{achievements.length}
                </span>
              </p>
              <span className="text-xs text-muted-foreground">
                Desbloqueadas
              </span>
            </div>

            <div className="h-2 rounded-full bg-muted overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-primary"
                style={{
                  width: `${unlocked.length / achievements.length * 100}%`,
                }}
              />
            </div>

            {nextAchievement ? (
              <div className="flex items-center gap-3 mt-5 pt-4 border-t border-border">

                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <nextAchievement.icon className="w-5 h-5 text-muted-foreground" />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">
                    Próxima conquista
                  </p>
                  <p className="text-sm font-medium text-foreground mt-1">
                    {nextAchievement.title}
                  </p>
                </div>

                <span className="text-sm font-semibold text-primary">
                  {Math.floor(nextAchievement.progress)}%
                </span>

              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-5">
                Coleção completa!
              </p>
            )}

          </section>

          {/* CONQUISTAS DESBLOQUEADAS */}
          <section className={cn(panelClass, "lg:col-span-2")}>

            <h3 className="font-semibold text-foreground">
              Minhas medalhas
            </h3>

            <p className="text-xs text-muted-foreground mt-1 mb-4">
              Conquistas que você já desbloqueou.
            </p>

            {unlocked.length > 0 ? (
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">

                {unlocked.slice(0, 4).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center gap-3 p-3 rounded-lg border border-border"
                  >
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <item.icon className="w-5 h-5 text-primary" />
                    </div>

                    <p className="text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                  </div>
                ))}

              </div>
            ) : (
              <p className="text-sm text-muted-foreground py-4">
                Você ainda não desbloqueou conquistas.
              </p>
            )}

          </section>

        </div>
      )}

      {/* PERSONALIZAÇÃO */}
      {tab === "themes" && (
        <section className={panelClass}>

          <h3 className="font-semibold text-foreground">
            Temas do perfil
          </h3>

          <p className="text-sm text-muted-foreground mt-1 mb-5">
            Escolha a cor que representa você no BRIO.
          </p>

          {themeError && (
            <div
              role="alert"
              className="flex items-center gap-2 bg-destructive/10 text-destructive rounded-lg p-3 mb-4 text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {themeError}
            </div>
          )}

          {themeSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 text-emerald-500 text-sm mb-4"
            >
              <CheckCircle2 className="w-4 h-4" />
              {themeSuccess}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">

            {THEMES.map((theme, index) => {
              const color = COLORS[index % COLORS.length];
              const locked = level < theme.minLevel;
              const selected =
                (user?.theme || "brio_classic") === theme.id;
              const saving = savingTheme === theme.id;

              return (
                <button
                  key={theme.id}
                  type="button"
                  disabled={locked || savingTheme !== null}
                  aria-pressed={selected}
                  onClick={() => handleSelectTheme(theme.id, color)}
                  className={cn(
                    "relative rounded-xl border overflow-hidden text-left transition-colors",
                    selected
                      ? "border-primary ring-1 ring-primary/30"
                      : "border-border",
                    locked
                      ? "opacity-60 cursor-not-allowed"
                      : "hover:border-primary/50"
                  )}
                >

                  <div
                    className="h-20 flex items-center justify-center"
                    style={{ backgroundColor: `${color.slice(0, -1)} / 0.12)` }}
                  >
                    <UserAvatar
                      name={name}
                      color={color}
                      size={40}
                      className="rounded-full"
                    />
                  </div>

                  <div className="p-3">

                    <p className="text-sm font-medium text-foreground">
                      {theme.label}
                    </p>

                    <p className="text-xs text-muted-foreground mt-1">
                      {locked
                        ? `Nível ${theme.minLevel}`
                        : selected
                          ? "Em uso"
                          : "Disponível"}
                    </p>

                  </div>

                  <div className="absolute top-2 right-2">

                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    ) : selected ? (
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    ) : locked ? (
                      <Lock className="w-4 h-4 text-muted-foreground" />
                    ) : null}

                  </div>

                </button>
              );
            })}

          </div>

        </section>
      )}

      {/* CONQUISTAS */}
      {tab === "achievements" && (
        <section className={panelClass}>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">

            <div>
              <h3 className="font-semibold text-foreground">
                Coleção de conquistas
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {unlocked.length} de {achievements.length} desbloqueadas
              </p>
            </div>

            <Link
              to="/achievements"
              className={buttonClass}
            >
              Ver detalhes
              <ChevronRight className="w-4 h-4" />
            </Link>

          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">

            {[...achievements]
              .sort((a, b) => Number(b.done) - Number(a.done))
              .map((item) => (
                <div
                  key={item.key}
                  className={cn(
                    "rounded-lg border p-4",
                    item.done
                      ? "border-primary/30 bg-primary/5"
                      : "border-border"
                  )}
                >

                  <div className="flex justify-between items-start">
                    <item.icon
                      className={cn(
                        "w-6 h-6",
                        item.done
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    />

                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                  </div>

                  <p className="text-sm font-medium text-foreground mt-3">
                    {item.title}
                  </p>

                  <div className="h-1.5 bg-muted rounded-full overflow-hidden mt-3">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>

                  <p className="text-xs text-muted-foreground mt-2">
                    {item.done
                      ? "Desbloqueada"
                      : `${Math.floor(item.progress)}% concluído`}
                  </p>

                </div>
              ))}

          </div>
        </section>
      )}

      {/* DIVISÕES */}
      {tab === "divisions" && (
        <section className={panelClass}>

          <h3 className="font-semibold text-foreground">
            Sua divisão
          </h3>

          <p className="text-sm text-muted-foreground mt-1 mb-5">
            Conheça as divisões disponíveis no BRIO.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">

            {DIVISIONS.map((item) => {
              const active = item.label === division.label;
              const locked = level < item.minLevel;

              return (
                <div
                  key={item.label}
                  className={cn(
                    "rounded-xl border p-5 text-center",
                    active
                      ? "border-primary/50 bg-primary/5"
                      : "border-border"
                  )}
                >

                  <Shield
                    className="w-10 h-10 mx-auto"
                    style={{ color: item.color }}
                  />

                  <p className="font-semibold text-foreground mt-3">
                    {item.label}
                  </p>

                  <p className="text-xs text-muted-foreground mt-1">
                    Nível {Math.max(1, item.minLevel)}+
                  </p>

                  <div className="mt-3 text-xs">

                    {active ? (
                      <span className="font-medium text-primary">
                        Divisão atual
                      </span>
                    ) : locked ? (
                      <span className="flex items-center justify-center gap-1 text-muted-foreground">
                        <Lock className="w-3 h-3" />
                        Bloqueada
                      </span>
                    ) : (
                      <span className="text-emerald-500">
                        Alcançada
                      </span>
                    )}

                  </div>
                </div>
              );
            })}

          </div>
        </section>
      )}

      {/* CONTA */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">

        <div>
          <p className="text-sm font-medium text-foreground">
            Minha conta
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Gerencie sua sessão no BRIO.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-muted-foreground hover:text-destructive hover:border-destructive/30 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sair da conta
        </button>

      </section>

      {/* CARTÃO COMPARTILHÁVEL */}
      <dialog
        ref={cardRef}
        aria-labelledby="profile-card-title"
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-sm max-h-[90vh] overflow-auto rounded-2xl border border-border bg-card text-foreground p-0 backdrop:bg-black/70"
      >

        <div className="p-6">

          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold tracking-widest">
              BRIO
            </span>

            <button
              type="button"
              aria-label="Fechar cartão"
              onClick={() => cardRef.current?.close()}
              className="p-2 rounded-lg hover:bg-muted"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-center text-center mt-5">

            <UserAvatar
              url={user?.avatarUrl}
              color={user?.avatarColor}
              name={name}
              size={76}
              className="rounded-full"
            />

            <h2
              id="profile-card-title"
              className="text-xl font-bold mt-3"
            >
              {name}
            </h2>

            <p
              className="text-sm mt-1"
              style={{ color: division.color }}
            >
              Divisão {division.label}
            </p>

          </div>

          <div className="grid grid-cols-3 gap-2 mt-6">

            {[
              { label: "Nível", value: level },
              { label: "XP", value: number(stats.total_xp) },
              { label: "Conquistas", value: unlocked.length },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-muted p-3 text-center"
              >
                <p className="text-lg font-bold">
                  {item.value}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {item.label}
                </p>
              </div>
            ))}

          </div>

          <p className="text-center text-xs text-muted-foreground mt-6">
            BRIO — Transforme hábitos em conquistas.
          </p>

          <p className="text-center text-xs text-muted-foreground mt-3">
            Capture a tela para compartilhar seu cartão.
          </p>

        </div>
      </dialog>

    </div>
  );
}
