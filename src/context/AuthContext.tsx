import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatarColor: string;
  avatarUrl?: string;
  /** Id do tema escolhido em Perfil > Temas (ex: "brio_classic", "alvo"). Separado
   *  de avatarColor porque vários temas cíclam pelas mesmas 5 cores do design
   *  system — sem o id próprio, não dá pra saber qual card marcar como selecionado
   *  quando dois temas caem na mesma cor. */
  theme?: string;
  /** Semana (ex: "2026-W43") em que o desafio semanal foi resgatado. Fica nos metadados
   *  da conta para valer em qualquer aparelho e sobreviver a limpar o navegador. */
  challengeClaimedWeek?: string;
  role: "user" | "admin";
  createdAt: string;
}

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  loading: boolean;
  /** true assim que já sabemos se o usuário atual é admin ou não (consulta na tabela `admins`). */
  roleResolved: boolean;
}

type AuthResult = { success: boolean; error?: string; confirmationRequired?: boolean };

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (name: string, email: string, password: string) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<Omit<UserProfile, "id" | "role" | "createdAt">>) => Promise<{ success: boolean; error?: string }>;
  changePassword: (currentPw: string, newPw: string) => Promise<{ success: boolean; error?: string }>;
  /** Dispara o e-mail de recuperação de senha do Supabase. Não exige estar logado. */
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  /**
   * Define uma nova senha a partir da sessão de recuperação que o Supabase
   * cria automaticamente quando o usuário clica no link do e-mail. Diferente
   * de `changePassword`, não pede a senha atual — ela é justamente o que foi
   * esquecido.
   */
  updatePasswordWithRecovery: (newPw: string) => Promise<{ success: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextType | null>(null);

// IMPORTANTE: o "role" NUNCA é lido dos metadados do usuário (user_metadata).
// Esse campo pode ser alterado pelo próprio usuário logado, então usá-lo pra
// decidir quem é admin permitiria que qualquer pessoa se autopromovesse pelo
// console do navegador. A tabela `admins` é a única fonte de verdade — e
// ninguém com a chave publicável consegue escrever nela (sem política de
// insert/update/delete).
function profileFromAuthUser(authUser: User): UserProfile {
  const metadata = authUser.user_metadata ?? {};

  return {
    id: authUser.id,
    name: metadata.name || metadata.full_name || authUser.email?.split("@")[0] || "Estudante",
    email: authUser.email || "",
    bio: metadata.bio || "Comece sua jornada de produtividade.",
    avatarColor: metadata.avatarColor || "#f5a623",
    avatarUrl: metadata.avatarUrl || undefined,
    theme: metadata.theme || "brio_classic",
    challengeClaimedWeek: metadata.challengeClaimedWeek || undefined,
    role: "user",
    createdAt: authUser.created_at,
  };
}

function translateAuthError(message: string) {
  const text = message.toLowerCase();
  if (text.includes("failed to fetch") || text.includes("network")) {
    return "Não foi possível conectar. Verifique sua internet e tente novamente.";
  }
  if (text.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (text.includes("user already registered")) return "Já existe uma conta com este e-mail.";
  if (text.includes("email rate limit exceeded") || text.includes("over_email_send_rate_limit") || text.includes("seconds before")) return "O limite de envio de e-mails foi atingido. Tente novamente mais tarde.";
  if (text.includes("error sending confirmation email")) return "Não foi possível enviar o e-mail de confirmação. Tente novamente mais tarde.";
  if (text.includes("email not confirmed")) return "Seu e-mail ainda não foi confirmado. Confirme o e-mail antes de entrar.";
  if (text.includes("password should be at least")) return "A senha deve ter pelo menos 8 caracteres.";
  if (text.includes("same password")) return "A nova senha precisa ser diferente da atual.";
  if (text.includes("auth session missing") || text.includes("session_not_found")) {
    return "O link expirou ou já foi usado. Peça um novo link de redefinição.";
  }
  return message;
}

function confirmationRedirect() {
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleResolved, setRoleResolved] = useState(false);

  // Evita que a checagem de admin de uma sessão antiga sobrescreva o estado
  // depois que o usuário já trocou de conta ou deslogou.
  const roleCheckToken = useRef(0);

  const checkAdmin = useCallback(async (userId: string) => {
    const token = ++roleCheckToken.current;
    const { data } = await supabase.from("admins").select("user_id").eq("user_id", userId).maybeSingle();
    if (roleCheckToken.current !== token) return; // resposta antiga, ignora
    setUser((prev) => (prev && prev.id === userId ? { ...prev, role: data ? "admin" : "user" } : prev));
    setRoleResolved(true);
  }, []);

  const currentUserIdRef = useRef<string | null>(null);

  const syncUser = useCallback(
    (authUser: User | null) => {
      // Eventos repetidos do mesmo usuário (token renovado, aba que volta ao foco)
      // não devem zerar o papel já resolvido: antes isso mandava roleResolved pra
      // false e a tela de Admin desmontava (em branco) a cada evento.
      if (authUser && currentUserIdRef.current === authUser.id) {
        setUser((prev) => (prev ? { ...profileFromAuthUser(authUser), role: prev.role } : prev));
        return;
      }
      currentUserIdRef.current = authUser?.id ?? null;
      roleCheckToken.current++; // invalida qualquer checagem de admin em andamento
      setRoleResolved(false);
      setUser(authUser ? profileFromAuthUser(authUser) : null);
      if (authUser) checkAdmin(authUser.id);
      else setRoleResolved(true);
    },
    [checkAdmin]
  );

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        syncUser(data.session?.user ?? null);
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) syncUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [syncUser]);

  const login = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) return {
      success: false,
      error: translateAuthError(error.message),
      confirmationRequired: error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message),
    };
    if (!data.session || !data.user) return { success: false, error: "Não foi possível iniciar a sessão." };
    syncUser(data.user);
    return { success: true };
  }, [syncUser]);

  const register = useCallback(async (name: string, email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: confirmationRedirect(),
        data: {
          name: name.trim(),
          full_name: name.trim(),
          bio: "Comece sua jornada de produtividade.",
          avatarColor: "#f5a623",
        },
      },
    });

    if (error) return { success: false, error: translateAuthError(error.message) };
    if (!data.user) return { success: false, error: "Não foi possível solicitar o cadastro." };

    // Com Confirm email habilitado, o Supabase não cria uma sessão antes da confirmação.
    // Não tente signInWithPassword novamente nem exponha se a conta já existe.
    if (!data.session) return { success: true, confirmationRequired: true };

    // A configuração de confirmação obrigatória é aplicada no servidor Supabase.
    // Mantém compatibilidade com uma sessão válida caso o projeto esteja sem confirmação.
    syncUser(data.session.user);
    return { success: true };
  }, [syncUser]);

  const resendConfirmation = useCallback(async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: confirmationRedirect() },
    });
    if (error) return { success: false, error: translateAuthError(error.message) };
    return { success: true };
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    currentUserIdRef.current = null;
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (
    data: Partial<Omit<UserProfile, "id" | "role" | "createdAt">>,
  ) => {
    if (!user) return { success: false, error: "Não autenticado." };

    const metadata: Record<string, string> = {};
    if (data.name !== undefined) metadata.name = data.name;
    if (data.bio !== undefined) metadata.bio = data.bio;
    if (data.avatarColor !== undefined) metadata.avatarColor = data.avatarColor;
    if (data.avatarUrl !== undefined) metadata.avatarUrl = data.avatarUrl;
    if (data.theme !== undefined) metadata.theme = data.theme;
    if (data.challengeClaimedWeek !== undefined) metadata.challengeClaimedWeek = data.challengeClaimedWeek;

    const { data: result, error } = await supabase.auth.updateUser({
      email: data.email && data.email !== user.email ? data.email : undefined,
      data: metadata,
    });

    if (error) return { success: false, error: translateAuthError(error.message) };
    // Preserva o role já resolvido — profileFromAuthUser sempre volta "user",
    // e updateUser não mexe na tabela admins.
    setUser((prev) => (prev ? { ...profileFromAuthUser(result.user), role: prev.role } : prev));
    return { success: true };
  }, [user]);

  const changePassword = useCallback(async (currentPw: string, newPw: string) => {
    if (!user) return { success: false, error: "Não autenticado." };

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPw,
    });

    if (loginError) return { success: false, error: "Senha atual incorreta." };

    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) return { success: false, error: translateAuthError(error.message) };

    return { success: true };
  }, [user]);

  const requestPasswordReset = useCallback(async (email: string) => {
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${base}/redefinir-senha`,
    });

    if (error) return { success: false, error: translateAuthError(error.message) };
    return { success: true };
  }, []);

  const updatePasswordWithRecovery = useCallback(async (newPw: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) return { success: false, error: translateAuthError(error.message) };
    return { success: true };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        loading,
        roleResolved,
        login,
        register,
        resendConfirmation,
        logout,
        updateProfile,
        changePassword,
        requestPasswordReset,
        updatePasswordWithRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
