
import { useEffect, useState } from "react";
import {
  Crown,
  Search,
  Loader2,
  WifiOff,
  RefreshCw,
  Trophy,
  Users,
  Flame,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import UserAvatar from "@/components/ui/UserAvatar";
import { activeStreak } from "@/lib/streak";

interface LeaderboardRow {
  user_id: string;
  display_name: string | null;
  avatar_color: string | null;
  avatar_url: string | null;
  total_xp: number;
  level: number;
  current_streak: number;
  last_active_date: string | null;
}

const PODIUM = [
  {
    position: 1,
    color: "text-yellow-500",
    border: "border-yellow-500/40",
    background: "bg-yellow-500/5",
    order: "sm:order-2",
  },
  {
    position: 2,
    color: "text-slate-400",
    border: "border-slate-400/40",
    background: "bg-slate-400/5",
    order: "sm:order-1",
  },
  {
    position: 3,
    color: "text-amber-600",
    border: "border-amber-600/40",
    background: "bg-amber-600/5",
    order: "sm:order-3",
  },
];

const formatXP = (xp: number) =>
  xp.toLocaleString("pt-BR");

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export default function Ranking() {
  const { user } = useAuth();

  const [rows, setRows] = useState<
    LeaderboardRow[] | null
  >(null);

  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadRanking = async () => {
      setLoading(true);
      setError(false);

      try {
        const { data, error: fetchError } =
          await supabase.rpc("brio_get_ranking");

        if (cancelled) return;

        if (fetchError) throw fetchError;

        const sorted = [
          ...((data ?? []) as LeaderboardRow[]),
        ].sort(
          (a, b) => b.total_xp - a.total_xp
        );

        setRows(sorted);
      } catch (err) {
        if (cancelled) return;

        console.error(
          "[BRIO] Erro ao carregar ranking:",
          err
        );

        setError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadRanking();

    return () => {
      cancelled = true;
    };
  }, [refresh, user?.id]);

  const rankedRows = (rows ?? []).map(
    (row, index) => ({
      ...row,
      position: index + 1,
    })
  );

  const myPosition = rankedRows.find(
    (row) => row.user_id === user?.id
  );

  const podium = rankedRows.slice(0, 3);

  const isSearching = search.trim().length > 0;

  const visibleRows = isSearching
    ? rankedRows.filter((row) =>
        normalize(
          row.display_name || "Estudante"
        ).includes(normalize(search))
      )
    : rankedRows.slice(3);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">

      {/* CABEÇALHO */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
            <Crown className="w-6 h-6 text-yellow-500" />
            Ranking
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Acompanhe a evolução da comunidade BRIO.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRefresh((v) => v + 1)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
        >
          <RefreshCw
            className={cn(
              "w-4 h-4",
              loading && "animate-spin"
            )}
          />
          Atualizar
        </button>

      </header>

      {/* ERRO DE CONEXÃO */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-border bg-card p-8 text-center space-y-3"
        >
          <WifiOff className="w-7 h-7 mx-auto text-muted-foreground" />

          <h2 className="font-semibold text-foreground">
            Ranking indisponível
          </h2>

          <p className="text-sm text-muted-foreground">
            Não foi possível atualizar o ranking.
            Verifique sua conexão com a internet.
          </p>

          <button
            type="button"
            onClick={() =>
              setRefresh((v) => v + 1)
            }
            className="text-sm font-medium text-primary hover:underline"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* CARREGAMENTO */}
      {!error && loading && rows === null && (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="text-sm">
            Carregando ranking...
          </span>
        </div>
      )}

      {/* RANKING VAZIO */}
      {!error &&
        !loading &&
        rows !== null &&
        rows.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-10 text-center">
            <Trophy className="w-8 h-8 mx-auto mb-3 text-muted-foreground" />

            <p className="font-medium text-foreground">
              Nenhum participante no ranking
            </p>

            <p className="text-sm text-muted-foreground mt-1">
              Os participantes aparecerão aqui.
            </p>
          </div>
        )}

      {!error && rows !== null && rows.length > 0 && (
        <>

          {/* RESUMO DO USUÁRIO */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Trophy className="w-4 h-4" />
                Minha posição
              </div>

              <p className="text-2xl font-bold text-foreground mt-2">
                {myPosition
                  ? `${myPosition.position}º`
                  : "—"}
              </p>

              <p className="text-xs text-muted-foreground mt-1">
                {myPosition
                  ? "No ranking geral"
                  : "Ainda não classificado"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Crown className="w-4 h-4" />
                Meu XP
              </div>

              <p className="text-2xl font-bold text-primary mt-2">
                {myPosition
                  ? formatXP(myPosition.total_xp)
                  : "—"}
              </p>

              <p className="text-xs text-muted-foreground mt-1">
                {myPosition
                  ? `Nível ${myPosition.level}`
                  : "XP acumulado"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Users className="w-4 h-4" />
                Participantes
              </div>

              <p className="text-2xl font-bold text-foreground mt-2">
                {rows.length}
              </p>

              <p className="text-xs text-muted-foreground mt-1">
                Listados no ranking
              </p>
            </div>

          </section>

          {/* PÓDIO */}
          <section className="space-y-3">

            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">
                Destaques
              </h2>

              <span className="text-xs text-muted-foreground">
                Ranking geral
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:items-end">

              {podium.map((row, index) => {
                const medal = PODIUM[index];
                const name =
                  row.display_name || "Estudante";

                const isMe =
                  row.user_id === user?.id;

                return (
                  <div
                    key={row.user_id}
                    className={cn(
                      "relative flex flex-col items-center text-center rounded-xl border p-5 bg-card",
                      medal.border,
                      medal.background,
                      podium.length === 3 &&
                        medal.order,
                      index === 0
                        ? "sm:min-h-[236px]"
                        : "sm:min-h-[216px]"
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-1.5 text-sm font-semibold mb-4",
                        medal.color
                      )}
                    >
                      <Crown className="w-4 h-4" />
                      {row.position}º lugar
                    </div>

                    <UserAvatar
                      url={row.avatar_url}
                      color={row.avatar_color}
                      name={name}
                      size={index === 0 ? 68 : 56}
                      className="rounded-full"
                    />

                    <p className="mt-3 font-semibold text-foreground break-words max-w-full">
                      {name}

                      {isMe && (
                        <span className="ml-1 text-xs text-primary">
                          (você)
                        </span>
                      )}
                    </p>

                    <p className="text-xs text-muted-foreground mt-1">
                      Nível {row.level}
                      {" · "}
                      {activeStreak(
                        row.current_streak,
                        row.last_active_date
                      )} dias
                    </p>

                    <p className="mt-auto pt-3 text-xl font-bold text-primary">
                      {formatXP(row.total_xp)} XP
                    </p>

                  </div>
                );
              })}

            </div>

          </section>

          {/* CLASSIFICAÇÃO */}
          <section className="space-y-3">

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Classificação geral
                </h2>

                <p className="text-xs text-muted-foreground mt-1">
                  Ordenada pelo XP acumulado.
                </p>
              </div>

              {/* PESQUISA */}
              <div className="relative w-full sm:w-72">

                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />

                <input
                  type="search"
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  placeholder="Buscar usuário..."
                  aria-label="Buscar usuário"
                  className="w-full rounded-lg border border-border bg-card pl-9 pr-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Limpar busca"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

              </div>

            </div>

            <div className="rounded-xl border border-border bg-card overflow-hidden">

              {visibleRows.length > 0 ? (
                <div className="overflow-x-auto">

                  <table className="w-full text-sm text-left">

                    <thead className="bg-muted/40 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 w-14 font-medium">
                          #
                        </th>

                        <th className="px-3 py-3 font-medium">
                          Usuário
                        </th>

                        <th className="hidden sm:table-cell px-4 py-3 font-medium">
                          Nível
                        </th>

                        <th className="hidden md:table-cell px-4 py-3 font-medium">
                          Sequência
                        </th>

                        <th className="px-4 py-3 text-right font-medium">
                          XP
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-border">

                      {visibleRows.map((row) => {
                        const isMe =
                          row.user_id === user?.id;

                        const name =
                          row.display_name ||
                          "Estudante";

                        const streak = activeStreak(
                          row.current_streak,
                          row.last_active_date
                        );

                        return (
                          <tr
                            key={row.user_id}
                            className={cn(
                              "transition-colors hover:bg-muted/30",
                              isMe && "bg-primary/5"
                            )}
                          >

                            <td className="px-4 py-3 font-mono text-muted-foreground">
                              {row.position}
                            </td>

                            <td className="px-3 py-3">

                              <div className="flex items-center gap-3">

                                <UserAvatar
                                  url={row.avatar_url}
                                  color={row.avatar_color}
                                  name={name}
                                  size={36}
                                  className="rounded-full shrink-0"
                                />

                                <div className="min-w-0">

                                  <p className="font-medium text-foreground break-words">
                                    {name}

                                    {isMe && (
                                      <span className="text-xs text-primary ml-1">
                                        (você)
                                      </span>
                                    )}
                                  </p>

                                  <p className="sm:hidden text-xs text-muted-foreground mt-0.5">
                                    Nível {row.level}
                                    {" · "}
                                    {streak}d
                                  </p>

                                </div>

                              </div>

                            </td>

                            <td className="hidden sm:table-cell px-4 py-3 text-muted-foreground whitespace-nowrap">
                              Nível {row.level}
                            </td>

                            <td className="hidden md:table-cell px-4 py-3">

                              <span className="flex items-center gap-1.5 text-muted-foreground whitespace-nowrap">

                                <Flame
                                  className={cn(
                                    "w-4 h-4",
                                    streak > 0 &&
                                      "text-orange-500"
                                  )}
                                />

                                {streak} dias

                              </span>

                            </td>

                            <td className="px-4 py-3 text-right font-semibold text-primary whitespace-nowrap">
                              {formatXP(row.total_xp)}
                              {" XP"}
                            </td>

                          </tr>
                        );
                      })}

                    </tbody>

                  </table>

                </div>
              ) : (
                <div className="py-10 px-4 text-center text-sm text-muted-foreground">

                  {isSearching
                    ? "Nenhum usuário encontrado."
                    : "Todos os participantes estão no pódio."}

                </div>
              )}

              <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">

                {isSearching
                  ? `${visibleRows.length} resultado(s)`
                  : `${rows.length} participantes no ranking`}

              </div>

            </div>

          </section>

        </>
      )}

    </div>
  );
}
