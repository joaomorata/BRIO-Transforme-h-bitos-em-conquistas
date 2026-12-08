import { useEffect, useState } from "react";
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
