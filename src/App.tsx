import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckCircle2, X } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import { AppProvider } from "@/context/AppContext";
import { FocusProvider } from "@/context/FocusContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import AppLayout from "@/components/layout/AppLayout";
import ProtectedRoute, { AdminRoute } from "@/components/auth/ProtectedRoute";

import Dashboard from "@/pages/Dashboard";
import Tasks from "@/pages/Tasks";
import Pomodoro from "@/pages/Pomodoro";
import Achievements from "@/pages/Achievements";
import Profile from "@/pages/Profile";
import EditProfile from "@/pages/EditProfile";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import AdminLogin from "@/pages/AdminLogin";
import Admin from "@/pages/Admin";
import Estudar from "@/pages/Estudar";
import Assistente from "@/pages/Assistente";
import Ranking from "@/pages/Ranking";
import NotFound from "@/pages/NotFound";

const queryClient = new QueryClient();
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

function AuthLoading() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4"
      role="status"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary/20 border-t-primary motion-reduce:animate-none" />
      <p className="text-sm text-muted-foreground">Carregando BRIO...</p>
    </div>
  );
}

function RootRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <AuthLoading />;
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <Landing />;
}

function LoginRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <AuthLoading />;

  return isAuthenticated
    ? <Navigate to="/dashboard" replace state={{ welcome: true }} />
    : <Login />;
}

// A mensagem é apresentada depois de entrar, sem atrasar a navegação.
function DashboardRoute() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();

  const welcome = location.state?.welcome === true;
  const [showWelcome, setShowWelcome] = useState(welcome);

  useEffect(() => {
    if (!welcome) return;

    setShowWelcome(true);
    // Consome o sinal de boas-vindas para não repeti-lo ao atualizar a página.
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: null }
    );
  }, [welcome, navigate, location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (!showWelcome) return;
    const timer = window.setTimeout(() => setShowWelcome(false), 4500);
    return () => window.clearTimeout(timer);
  }, [showWelcome]);

  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <>
      <Dashboard />

      <AnimatePresence>
        {showWelcome && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="fixed inset-x-4 top-20 z-30 mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-emerald-500/30 bg-card p-3 text-foreground shadow-xl lg:inset-x-auto lg:right-6 lg:top-6 lg:mx-0 lg:w-[22rem]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1" role="status">
              <p className="break-words text-sm font-semibold">
                {firstName ? `Bem-vindo de volta, ${firstName}!` : "Bem-vindo de volta!"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tudo pronto para continuar sua jornada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWelcome(false)}
              aria-label="Fechar mensagem de boas-vindas"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppProvider>
          <FocusProvider>
            <BrowserRouter basename={base}>
              <Routes>
                <Route path="/" element={<RootRoute />} />
                <Route path="/login" element={<LoginRoute />} />
                <Route path="/esqueci-senha" element={<ForgotPassword />} />
                <Route path="/redefinir-senha" element={<ResetPassword />} />
                <Route path="/admin/login" element={<AdminLogin />} />

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route path="/dashboard" element={<DashboardRoute />} />
                    <Route path="/tasks" element={<Tasks />} />
                    <Route path="/pomodoro" element={<Pomodoro />} />
                    <Route path="/achievements" element={<Achievements />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/profile/edit" element={<EditProfile />} />
                    <Route path="/estudar" element={<Estudar />} />
                    <Route path="/assistente" element={<Assistente />} />
                    <Route path="/ranking" element={<Ranking />} />
                  </Route>

                  <Route element={<AdminRoute />}>
                    <Route element={<AppLayout />}>
                      <Route path="/admin" element={<Admin />} />
                    </Route>
                  </Route>
                </Route>

                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </FocusProvider>
        </AppProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
