const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = process.cwd();
const appPath = 'src/context/AppContext.tsx';
const indicatorPath = 'src/components/layout/SyncIndicator.tsx';
const marker = '// BRIO: recuperação de sincronização v1';

function once(source, search, replacement, label) {
  const matches = typeof search === 'string'
    ? source.split(search).length - 1
    : [...source.matchAll(new RegExp(search.source, search.flags.replace(/g/g, '') + 'g'))].length;
  if (matches !== 1) throw new Error(`${label}: esperava 1 trecho, encontrei ${matches}. Nenhum arquivo será alterado.`);
  return source.replace(search, () => replacement);
}

function patchApp(source) {
  if (source.includes(marker)) return source;
  let s = source.replace(/\r\n/g, '\n');
  s = once(s, '  syncStatus: SyncStatus;','  syncStatus: SyncStatus;\n  retrySync: () => void;', 'Interface AppContext');
  const retryStart = '  // Retenta a sincronização ao reconectar e periodicamente enquanto houver';
  const retryEnd = '  // Envia operações de tarefas pendentes ao iniciar, ao reconectar e periodicamente.';
  const start = s.indexOf(retryStart), end = s.indexOf(retryEnd);
  if (start < 0 || end <= start) throw new Error('Efeito de reconexão incompatível.');
  s = s.slice(0, start) + `  ${marker}
  // O carregamento inicial e a fila de tarefas têm estados independentes.
  const [loadStatus, setLoadStatus] = useState<SyncStatus>("syncing");
  const loadAttemptRef = useRef<symbol | null>(null);

  const retryLoad = useCallback((force = false) => {
    if (!userId || !navigator.onLine || loadAttemptRef.current) return;
    // Não recarregar todos os dados apenas porque uma tarefa está em conflito.
    if (loadStatus === "offline" || readPending(userId) > 0 || (force && !hasPendingTasks(userId))) {
      setRetryVersion((version) => version + 1);
    }
  }, [userId, loadStatus]);

  const retrySync = useCallback(() => {
    if (!userId || !navigator.onLine) return;
    retryLoad(true);
    window.dispatchEvent(new Event("brio:retry-tasks"));
  }, [userId, retryLoad]);

  useEffect(() => {
    if (!userId) return;
    const retry = () => retryLoad();
    const onVisible = () => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(retry, 30000);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [userId, retryLoad]);

` + s.slice(end);
  s = once(s, '    window.addEventListener("online", retryTasks);\n    const interval = window.setInterval(retryTasks, 30000);', `    const onVisible = () => {
      if (document.visibilityState === "visible") void retryTasks();
    };
    window.addEventListener("online", retryTasks);
    window.addEventListener("brio:retry-tasks", retryTasks);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(retryTasks, 30000);`, 'Eventos da fila');
  s = once(s, '      window.removeEventListener("online", retryTasks);\n      window.clearInterval(interval);', `      window.removeEventListener("online", retryTasks);
      window.removeEventListener("brio:retry-tasks", retryTasks);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);`, 'Limpeza dos eventos da fila');
  s = once(s, `    stateOwnerRef.current = userId;
    setStats(readLocalStats(userId));
    setTasks(readLocalTasks(userId));
    setMoodEntries(readLocalMood(userId));
    setQuizResults(readLocalQuiz(userId));
    setExamPlans(readLocalExamPlans(userId));

    if (!userId) {
      setSyncStatus("offline");
      return;
    }

    let cancelled = false;`, `    // Na mesma conta, não reiniciar o estado local em cada tentativa.
    if (stateOwnerRef.current !== userId) {
      stateOwnerRef.current = userId;
      setStats(readLocalStats(userId));
      setTasks(readLocalTasks(userId));
      setMoodEntries(readLocalMood(userId));
      setQuizResults(readLocalQuiz(userId));
      setExamPlans(readLocalExamPlans(userId));
    }

    if (!userId) {
      setLoadStatus("offline");
      setSyncStatus("offline");
      return;
    }

    let cancelled = false;
    const attempt = Symbol("brio-load");
    loadAttemptRef.current = attempt;
    setLoadStatus("syncing");

    const finishLoad = (status: SyncStatus) => {
      if (cancelled || loadAttemptRef.current !== attempt) return;
      loadAttemptRef.current = null;
      setLoadStatus(status);
    };
    const cancelLoad = () => {
      cancelled = true;
      if (loadAttemptRef.current === attempt) loadAttemptRef.current = null;
    };`, 'Inicialização do cache');

  s = once(s, '          if (statsErr) throw statsErr;', '          if (statsErr) throw statsErr;\n          if (cancelled) return;', 'Retorno do snapshot');
  for (const name of ['delErr', 'moodErr', 'quizErr', 'examErr']) {
    const target = `            if (${name}) throw ${name};`;
    s = once(s, target, target + '\n            if (cancelled) return;', `Cancelamento ${name}`);
  }
  s = once(s, '          if (!cancelled) setSyncStatus(remaining || hasPendingTasks(userId) ? "offline" : "synced");', `          if (!cancelled) setSyncStatus(remaining || hasPendingTasks(userId) ? "offline" : "synced");
          finishLoad("synced");`, 'Conclusão do snapshot');
  s = once(s, /          if \(!cancelled\) setSyncStatus\("offline"\);\n        \}\n      \}\)\(\);\n\n      return \(\) => \{\n        cancelled = true;\n      \};/, `          if (!cancelled) setSyncStatus("offline");
          finishLoad("offline");
        }
      })();

      return cancelLoad;`, 'Falha do snapshot');

  if (!s.includes('let resolvedStats = statsRow;')) {
    s = once(s, /        if \(statsRow\) \{[\s\S]*?\n        \}\n\n        const \{ data: taskRows, error: tasksError \}/, `        let resolvedStats = statsRow;
        if (!resolvedStats) {
          const seed = readLocalStats(userId);
          const { error: insertError } = await supabase
            .from("user_stats")
            .upsert({
              user_id: userId,
              ...seed,
              display_name: user?.name ?? null,
              avatar_color: user?.avatarColor ?? null,
              avatar_url: user?.avatarUrl ?? null,
            }, { onConflict: "user_id", ignoreDuplicates: true });
          if (insertError) throw insertError;
          if (cancelled) return;
          const { data: savedStats, error: reloadError } = await supabase
            .from("user_stats").select("*").eq("user_id", userId).single();
          if (reloadError) throw reloadError;
          if (cancelled) return;
          resolvedStats = savedStats;
        }
        if (!resolvedStats) throw new Error("Estatísticas não encontradas.");
        const {
          user_id: _uid, updated_at: _u, display_name: _dn,
          avatar_color: _ac, avatar_url: _au, ...rest
        } = resolvedStats as Record<string, unknown>;
        if (cancelled) return;
        setStats(rest as unknown as UserStats);

        const { data: taskRows, error: tasksError }`, 'Criação idempotente de estatísticas');
  } else if (!/ignoreDuplicates:\s*true/.test(s)) {
    throw new Error('A inicialização de estatísticas já foi modificada, mas não contém ignoreDuplicates.');
  }

  s = once(s, /        if \(!cancelled\) setSyncStatus\(readPending\(userId\) > 0 \|\| hasPendingTasks\(userId\) \? "offline" : "synced"\);\n      \} catch \(error\) \{[\s\S]*?\n    \}\)\(\);\n\n    return \(\) => \{\n      cancelled = true;\n    \};\n  \}, \[userId, retryVersion\]\);/, `        if (!cancelled) setSyncStatus(readPending(userId) > 0 || hasPendingTasks(userId) ? "offline" : "synced");
        finishLoad("synced");
      } catch (error) {
        if (cancelled) return;
        console.error("Falha ao carregar/sincronizar dados do Supabase:", error);
        setSyncStatus("offline");
        finishLoad("offline");
      }
    })();

    return cancelLoad;
  }, [userId, retryVersion]);`, 'Conclusão do carregamento');
  s = once(s, '        syncStatus,\n        addXP,', '        syncStatus: loadStatus === "synced" ? syncStatus : loadStatus,\n        retrySync,\n        addXP,', 'API do contexto');
  return s;
}

const indicator = `import { useEffect, useState } from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

export default function SyncIndicator() {
  const { syncStatus, retrySync } = useApp();
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    update();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const pending = online && syncStatus === "offline";
  const syncing = online && syncStatus === "syncing";
  const label = !online ? "Modo offline" : syncing ? "Sincronizando" : pending ? "Sincronização pendente" : "Sincronizado";
  const Icon = !online ? CloudOff : syncing || pending ? RefreshCw : Cloud;
  const color = !online ? "text-muted-foreground" : syncing ? "text-primary animate-spin motion-reduce:animate-none" : pending ? "text-amber-500" : "text-accent";
  const hint = pending ? "Toque para tentar sincronizar novamente. Alterações pendentes serão preservadas." : !online ? "Sem conexão de rede." : syncing ? "Sincronizando com o Supabase." : "Última sincronização concluída.";

  return (
    <button
      type="button"
      onClick={retrySync}
      disabled={!pending}
      title={hint}
      aria-label={pending ? "Sincronização pendente. Sincronizar agora" : label}
      className={cn("flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", pending && "cursor-pointer hover:bg-secondary hover:text-foreground")}
    >
      <Icon className={cn("h-3.5 w-3.5 shrink-0", color)} aria-hidden="true" />
      <span className="min-w-0 leading-tight" role="status">{label}</span>
    </button>
  );
}
`;

function main() {
  if (!fs.existsSync(path.join(root, 'package.json'))) throw new Error('Execute o script na pasta principal do BRIO.');
  const originals = [appPath, indicatorPath].map(file => ({ file, content: fs.readFileSync(path.join(root, file), 'utf8') }));
  const nextApp = patchApp(originals[0].content);
  // Não substituir um indicador local com implementação diferente sem revisão.
  const oldIndicator = originals[1].content;
  if (oldIndicator !== indicator && (!oldIndicator.includes('const CONFIG = {') || !oldIndicator.includes('const pendingWithInternet = syncStatus === "offline" && navigator.onLine;'))) {
    throw new Error('SyncIndicator.tsx em uma versão diferente; atualização interrompida.');
  }
  const changes = [nextApp, indicator].map((content, i) => ({ ...originals[i], next: content })).filter(x => x.content !== x.next);
  if (!changes.length) { console.log('Correção já aplicada. Nenhuma alteração necessária.'); return; }
  console.log('Arquivos compatíveis:');
  for (const item of changes) console.log('  ' + item.file);
  if (!process.argv.includes('--apply')) { console.log('Modo de verificação: nenhum arquivo alterado. Use --apply para aplicar.'); return; }
  const backup = fs.mkdtempSync(path.join(os.tmpdir(), 'brio-sync-backup-'));
  for (const item of changes) {
    const destination = path.join(backup, item.file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, item.content, 'utf8');
  }
  try {
    for (const item of changes) fs.writeFileSync(path.join(root, item.file), item.next, 'utf8');
  } catch (error) {
    for (const item of changes) fs.writeFileSync(path.join(root, item.file), item.content, 'utf8');
    throw error;
  }
  console.log('Correções aplicadas. Backup original: ' + backup);
  console.log('Execute npm run typecheck e npm run build antes de publicar.');
}

module.exports = { patchApp, indicator };
if (require.main === module) {
  try { main(); } catch (error) { console.error('[BRIO] ' + error.message); process.exitCode = 1; }
}
