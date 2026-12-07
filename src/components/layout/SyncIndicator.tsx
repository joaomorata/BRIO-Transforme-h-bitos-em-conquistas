import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

const CONFIG = {
  synced: { icon: Cloud, label: "Sincronizado", className: "text-accent" },
  syncing: { icon: RefreshCw, label: "Sincronizando", className: "text-primary animate-spin" },
  offline: { icon: CloudOff, label: "Modo offline", className: "text-muted-foreground" },
} as const;

export default function SyncIndicator() {
  const { syncStatus } = useApp();
  const pendingWithInternet = syncStatus === "offline" && navigator.onLine;
  const { icon: Icon, label, className } = pendingWithInternet
    ? { icon: RefreshCw, label: "Sincronização pendente", className: "text-amber-500" }
    : CONFIG[syncStatus];

  return (
    <div
      className="flex items-center gap-1.5 max-w-full text-xs text-muted-foreground bg-card border border-border rounded-full px-2.5 py-1.5"
      title={
        pendingWithInternet
          ? "Há alterações locais aguardando confirmação ou revisão no Supabase."
          : syncStatus === "offline"
          ? "Sem conexão com o Supabase — seus dados continuam salvos neste dispositivo."
          : "Seus dados estão salvos na nuvem."
      }
    >
      <Icon className={cn("w-3.5 h-3.5", className)} />
      <span className="inline leading-tight">{label}</span>
    </div>
  );
}
