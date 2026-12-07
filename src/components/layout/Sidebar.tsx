
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ListTodo,
  Trophy,
  Timer,
  User,
  Menu,
  X,
  LogOut,
  Shield,
  BookOpen,
  Crown,
  MessageSquare,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import UserAvatar from "@/components/ui/UserAvatar";

const navItems = [
  { path: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { path: "/tasks", icon: ListTodo, label: "Tarefas" },
  { path: "/pomodoro", icon: Timer, label: "Foco" },
  { path: "/estudar", icon: BookOpen, label: "Estudar" },
  { path: "/assistente", icon: MessageSquare, label: "Assistente" },
  { path: "/achievements", icon: Trophy, label: "Conquistas" },
  { path: "/ranking", icon: Crown, label: "Ranking" },
  { path: "/profile", icon: User, label: "Perfil" },
];

interface SidebarProps {
  mobileOpen: boolean;
  onMobileToggle: (open: boolean) => void;
}

export default function Sidebar({
  mobileOpen,
  onMobileToggle,
}: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Aguarda o logout antes de voltar à página inicial.
  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const sidebarContent = (
    <div className="flex flex-col min-h-full items-center py-4">

      {/* LOGO OFICIAL DO BRIO */}

      <div className="mb-6 flex flex-col items-center">
        <Link
          to="/dashboard"
          onClick={() => onMobileToggle(false)}
          title="BRIO — Dashboard"
          aria-label="BRIO — Página inicial"
          className="flex items-center justify-center rounded-xl overflow-hidden transition-all duration-200 hover:opacity-90"
        >
          <img
            src="/brio-logo.jpeg"
            alt="Logo oficial BRIO"
            className="w-14 h-14 rounded-xl object-contain"
          />
        </Link>
      </div>

      {/* MENU PRINCIPAL */}

      <nav className="flex-1 flex flex-col items-center gap-1 w-full px-3 lg:px-2">
        {navItems.map((item) => {
          const isActive =
            location.pathname === item.path ||
            location.pathname.startsWith(`${item.path}/`);

          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => onMobileToggle(false)}
              className={cn(
                "flex items-center gap-3 min-h-11 px-3 py-2.5 rounded-xl w-full transition-colors lg:flex-col lg:gap-1 lg:px-2",
                isActive
                  ? "bg-primary/20 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              <item.icon className="w-5 h-5" />

              <span className="text-sm font-medium leading-none lg:text-[10px]">
                {item.label}
              </span>
            </Link>
          );
        })}

        {/* MENU ADMINISTRATIVO */}

        {user?.role === "admin" && (
          <Link
            to="/admin"
            onClick={() => onMobileToggle(false)}
            className={cn(
              "flex items-center gap-3 min-h-11 px-3 py-2.5 rounded-xl w-full transition-colors lg:flex-col lg:gap-1 lg:px-2",
              location.pathname === "/admin"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            <Shield className="w-5 h-5" />

            <span className="text-sm font-medium leading-none lg:text-[10px]">
              Admin
            </span>
          </Link>
        )}
      </nav>

      {/* PERFIL E LOGOUT */}

      <div className="flex flex-col items-center gap-2 w-full px-2 mt-2">
        <Link
          to="/profile"
          onClick={() => onMobileToggle(false)}
          title={user?.name}
          className="hover:opacity-90 transition-opacity"
        >
          <UserAvatar
            url={user?.avatarUrl}
            color={user?.avatarColor}
            name={user?.name}
            size={36}
            className="rounded-xl"
          />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          title="Sair"
          className="flex items-center justify-center gap-2 min-h-11 px-3 py-2 rounded-xl w-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors lg:flex-col lg:gap-1"
        >
          <LogOut className="w-4 h-4" />

          <span className="text-sm font-medium leading-none lg:text-[10px]">
            Sair
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* SIDEBAR DESKTOP */}

      <aside className="hidden lg:flex w-16 bg-card flex-shrink-0 flex-col h-dvh overflow-y-auto border-r border-border">
        {sidebarContent}
      </aside>

      {/* BOTÃO MENU MOBILE */}

      <button
        type="button"
        onClick={() => onMobileToggle(!mobileOpen)}
        aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
        aria-expanded={mobileOpen}
        className="lg:hidden fixed top-2.5 left-3 z-50 h-11 w-11 flex items-center justify-center rounded-lg bg-card border border-border"
      >
        {mobileOpen ? (
          <X className="w-5 h-5 text-foreground" />
        ) : (
          <Menu className="w-5 h-5 text-foreground" />
        )}
      </button>

      {/* SIDEBAR MOBILE */}

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="lg:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-black/50"
              onClick={() => onMobileToggle(false)}
            />

            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{
                type: "spring",
                damping: 25,
                stiffness: 300,
              }}
            className="lg:hidden fixed left-0 top-16 bottom-0 z-40 w-64 max-w-[85vw] bg-card flex flex-col overflow-y-auto overscroll-y-contain border-r border-border"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
