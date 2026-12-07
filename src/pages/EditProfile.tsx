import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, User, Mail, Lock, CheckCircle2, AlertCircle, Camera,
  Loader2, X, ShieldCheck, Eye, EyeOff, Trash2, Check, ChevronRight
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { cn } from "@/lib/utils";
import UserAvatar from "@/components/ui/UserAvatar";

const AVATAR_COLORS = [
  "#7c3aed", "#2563eb", "#0891b2", "#059669",
  "#d97706", "#dc2626", "#db2777",
  "#6366f1", "#0ea5e9",
];

type Tab = "info" | "password";

const fieldClass = "w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50";
const panelClass = "rounded-xl border border-border bg-card p-5 sm:p-6";
const emptyPassword = { current: "", next: "", confirm: "" };
const hiddenPasswords = { current: false, next: false, confirm: false };


const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB — igual ao limite do bucket

export default function EditProfile() {
  const { user, updateProfile, changePassword } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("info");

  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    bio: user?.bio || "",
    avatarColor: user?.avatarColor || "#7c3aed",
  });

  // Foto: assim como os outros campos, a troca/remoção só fica guardada aqui
  // (preview local, nada enviado ainda) até o usuário apertar "Salvar
  // alterações" — "Cancelar" só precisa sair da tela, sem desfazer nada no
  // servidor, porque nada foi lá ainda.
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [pwForm, setPwForm] = useState({
    current: "",
    next: "",
    confirm: "",
  });

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const [visiblePasswords, setVisiblePasswords] = useState(hiddenPasswords);
  const validLength = pwForm.next.length >= 8;
  const matchingPasswords = pwForm.next.length > 0 && pwForm.next === pwForm.confirm;
  const validPassword = Boolean(pwForm.current) && validLength && matchingPasswords;


  // Evita vazar memória com blob URLs de preview que nunca foram usadas (se o
  // usuário trocar de foto várias vezes antes de salvar, ou sair da tela).
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  // Remove apenas a foto anterior, depois de salvar o novo perfil.
  // Nunca apaga outras fotos que possam estar sendo enviadas em outra aba.
  const cleanupOldPhoto = async (previousUrl?: string | null) => {
    if (!user || !previousUrl) return;
    const bucket = supabase.storage.from("avatars");
    const prefix = bucket.getPublicUrl(`${user.id}/`).data.publicUrl;
    if (!previousUrl.startsWith(prefix)) return;
    const filename = decodeURIComponent(previousUrl.slice(prefix.length).split(/[?#]/)[0]);
    if (!/^avatar-[a-zA-Z0-9-]+\.(jpg|jpeg|png|webp)$/.test(filename)) return;
    const { error } = await bucket.remove([`${user.id}/${filename}`]);
    if (error) console.warn("[BRIO] Falha ao remover foto anterior:", error);
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher o mesmo arquivo de novo depois
    if (!file) return;

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      setFeedback({ type: "err", msg: "Use uma imagem JPG, PNG ou WebP." });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setFeedback({ type: "err", msg: "A foto pode ter no máximo 2 MB." });
      return;
    }

    setPendingPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setRemovePhoto(false);
    setFeedback(null);
  };

  // Só marca a remoção como pendente — some da tela, mas só vira de verdade
  // no storage/perfil quando "Salvar alterações" for clicado.
  const handleStageRemovePhoto = () => {
    setPendingPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemovePhoto(true);
    setFeedback(null);
  };

  const handleUndoPhotoChange = () => {
    setPendingPhotoFile(null);
    setPhotoPreviewUrl(null);
    setRemovePhoto(false);
    setFeedback(null);
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || !user) return;
    if (!form.name.trim() || !form.email.trim()) {
      setFeedback({ type: "err", msg: "Informe seu nome e e-mail." });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    const previousUrl = user.avatarUrl;
    try {
      let avatarUrl: string | undefined;
      if (pendingPhotoFile) {
        const ext = ALLOWED_TYPES[pendingPhotoFile.type];
        const path = `${user.id}/avatar-${Date.now()}-${crypto.randomUUID()}.${ext}`;
        const bucket = supabase.storage.from("avatars");
        const { error } = await bucket.upload(path, pendingPhotoFile, {
          contentType: pendingPhotoFile.type, upsert: false,
        });
        if (error) throw new Error("Não foi possível enviar a foto. Tente novamente.");
        avatarUrl = bucket.getPublicUrl(path).data.publicUrl;
      } else if (removePhoto) {
        avatarUrl = "";
      }
      const result = await updateProfile({
        name: form.name.trim(),
        email: form.email.trim(),
        bio: form.bio.trim(),
        avatarColor: form.avatarColor,
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      });
      if (!result.success) throw new Error(result.error || "Erro ao atualizar perfil.");
      if (avatarUrl !== undefined && avatarUrl !== previousUrl) {
        try {
          await cleanupOldPhoto(previousUrl);
        } catch (error) {
          console.warn("[BRIO] Falha na limpeza da foto anterior:", error);
        }
      }
      setPendingPhotoFile(null);
      setPhotoPreviewUrl(null);
      setRemovePhoto(false);
      setFeedback({ type: "ok", msg: form.email.trim() !== user.email
        ? "Alterações salvas. Confira se há uma solicitação de confirmação do novo e-mail na sua caixa de entrada."
        : "Perfil atualizado com sucesso." });
    } catch (error) {
      setFeedback({ type: "err", msg: error instanceof Error ? error.message : "Não foi possível salvar as alterações." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || !validPassword) return;
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const result = await changePassword(pwForm.current, pwForm.next);
      if (!result.success) throw new Error(result.error || "Erro ao alterar senha.");
      setPwForm(emptyPassword);
      setVisiblePasswords(hiddenPasswords);
      setFeedback({ type: "ok", msg: "Senha alterada com sucesso!" });
    } catch (error) {
      setFeedback({ type: "err", msg: error instanceof Error ? error.message : "Não foi possível alterar a senha." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  function switchTab(next: Tab) {
    if (savingRef.current || next === tab) return;
    setTab(next);
    setFeedback(null);
    setPwForm(emptyPassword);
    setVisiblePasswords(hiddenPasswords);
  }

  const displayAvatarUrl = pendingPhotoFile ? photoPreviewUrl : (removePhoto ? null : user?.avatarUrl);
  const hasPendingPhotoChange = Boolean(pendingPhotoFile) || removePhoto;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      <header className="flex items-center gap-4">
        <button type="button" aria-label="Voltar ao perfil" disabled={saving}
          onClick={() => navigate("/profile")}
          className="w-10 h-10 shrink-0 rounded-lg border border-border bg-card flex items-center justify-center hover:bg-muted disabled:opacity-50">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Configurações da conta</h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie seu perfil e sua segurança.</p>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] gap-5 items-start">
        <nav aria-label="Configurações" className="rounded-xl border border-border bg-card p-2 space-y-1">
          {([
            { id: "info", label: "Informações pessoais", icon: User },
            { id: "password", label: "Segurança", icon: ShieldCheck },
          ] as const).map(item => (
            <button key={item.id} type="button" disabled={saving} aria-pressed={tab === item.id}
              onClick={() => switchTab(item.id)}
              className={cn("w-full flex items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition-colors disabled:opacity-60",
                tab === item.id ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-4">
          {feedback && (
            <div role={feedback.type === "err" ? "alert" : "status"}
              className={cn("flex items-center gap-3 rounded-lg border p-3.5 text-sm",
                feedback.type === "ok" ? "bg-accent/10 border-accent/20 text-accent" : "bg-destructive/10 border-destructive/20 text-destructive")}>
              {feedback.type === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span className="flex-1">{feedback.msg}</span>
              <button type="button" aria-label="Fechar mensagem" onClick={() => setFeedback(null)}><X className="w-4 h-4" /></button>
            </div>
          )}

          {tab === "info" && (
            <form onSubmit={handleSaveInfo} className="space-y-4">
              <section className={panelClass}>
                <h2 className="font-semibold text-foreground">Foto de perfil</h2>
                <p className="text-sm text-muted-foreground mt-1">Personalize sua identidade no BRIO.</p>
                <div className="flex flex-wrap items-center gap-5 mt-5">
                  <UserAvatar url={displayAvatarUrl} color={form.avatarColor} name={form.name || "Estudante"} size={88} className="rounded-full border-2 border-border shrink-0" />
                  <div className="flex-1 min-w-[160px] space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={saving} onClick={() => fileInputRef.current?.click()} className={secondaryButton}>
                        <Camera className="w-4 h-4" /> Alterar foto
                      </button>
                      {displayAvatarUrl && (
                        <button type="button" disabled={saving} onClick={handleStageRemovePhoto} className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-destructive disabled:opacity-50">
                          <Trash2 className="w-4 h-4" /> Remover
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">JPG, PNG ou WebP, até 2 MB.</p>
                    {hasPendingPhotoChange && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="text-primary">{removePhoto ? "Remoção pendente" : "Nova foto selecionada"}</span>
                        <button type="button" disabled={saving} onClick={handleUndoPhotoChange} className="text-muted-foreground underline">Desfazer</button>
                      </div>
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelected} className="hidden" disabled={saving} />
                </div>
              </section>

              <section className={cn(panelClass, "space-y-5")}>
                <div>
                  <h2 className="font-semibold text-foreground">Informações pessoais</h2>
                  <p className="text-sm text-muted-foreground mt-1">Atualize os dados da sua conta.</p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="text-sm font-medium block mb-2">Nome</label>
                    <input id="profile-name" type="text" autoComplete="name" required disabled={saving}
                      value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))} className={fieldClass} placeholder="Seu nome" />
                  </div>
                  <div>
                    <label htmlFor="profile-email" className="text-sm font-medium block mb-2">E-mail</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input id="profile-email" type="email" autoComplete="email" required disabled={saving}
                        value={form.email} onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))} className={cn(fieldClass, "pl-10")} />
                    </div>
                  </div>
                </div>
                <div>
                  <label htmlFor="profile-bio" className="text-sm font-medium block mb-2">Biografia</label>
                  <textarea id="profile-bio" rows={4} maxLength={160} disabled={saving} value={form.bio}
                    onChange={e => setForm(prev => ({ ...prev, bio: e.target.value }))} className={cn(fieldClass, "resize-none")} placeholder="Conte um pouco sobre você..." />
                  <div className="flex justify-between gap-2 mt-1 text-xs text-muted-foreground">
                    <span>Uma breve apresentação pessoal.</span><span>{form.bio.length}/160</span>
                  </div>
                </div>
                <div className="border-t border-border pt-5">
                  <p className="text-sm font-medium">Cor do avatar</p>
                  <p className="text-xs text-muted-foreground mt-1 mb-3">Utilizada na ausência de uma foto.</p>
                  <div className="flex flex-wrap gap-3">
                    {AVATAR_COLORS.map(color => (
                      <button key={color} type="button" disabled={saving} aria-label={`Selecionar cor ${color}`} aria-pressed={form.avatarColor === color}
                        onClick={() => setForm(prev => ({ ...prev, avatarColor: color }))}
                        className={cn("w-9 h-9 rounded-full flex items-center justify-center", form.avatarColor === color && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
                        style={{ backgroundColor: color }}>
                        {form.avatarColor === color && <Check className="w-4 h-4 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" disabled={saving} onClick={() => navigate("/profile")} className={secondaryButton}>Cancelar</button>
                <button type="submit" disabled={saving} className={primaryButton}>
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saving ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          )}

          {tab === "password" && (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <section className={panelClass}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-11 h-11 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center"><Lock className="w-5 h-5 text-primary" /></div>
                  <div>
                    <h2 className="font-semibold text-foreground">Alterar senha</h2>
                    <p className="text-sm text-muted-foreground mt-1">Mantenha sua conta protegida.</p>
                  </div>
                </div>
                <div className="space-y-5">
                  {([
                    { key: "current", label: "Senha atual", placeholder: "Informe sua senha atual", autocomplete: "current-password" },
                    { key: "next", label: "Nova senha", placeholder: "Crie uma nova senha", autocomplete: "new-password" },
                    { key: "confirm", label: "Confirmar nova senha", placeholder: "Repita a nova senha", autocomplete: "new-password" },
                  ] as const).map(field => (
                    <div key={field.key}>
                      <label htmlFor={`password-${field.key}`} className="text-sm font-medium block mb-2">{field.label}</label>
                      <div className="relative">
                        <input id={`password-${field.key}`} type={visiblePasswords[field.key] ? "text" : "password"} required disabled={saving}
                          autoComplete={field.autocomplete} value={pwForm[field.key]} onChange={e => setPwForm(prev => ({ ...prev, [field.key]: e.target.value }))}
                          placeholder={field.placeholder} className={cn(fieldClass, "pr-12")} />
                        <button type="button" disabled={saving} aria-label={`${visiblePasswords[field.key] ? "Ocultar" : "Mostrar"} ${field.label.toLowerCase()}`}
                          aria-pressed={visiblePasswords[field.key]} onClick={() => setVisiblePasswords(prev => ({ ...prev, [field.key]: !prev[field.key] }))}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                          {visiblePasswords[field.key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-lg border border-border bg-background p-4">
                  <p className="text-xs font-semibold text-foreground mb-3">Requisitos da nova senha</p>
                  <div className="space-y-2.5">
                    {[
                      { label: "Pelo menos 8 caracteres", valid: validLength },
                      { label: "As duas novas senhas coincidem", valid: matchingPasswords },
                    ].map(item => (
                      <div key={item.label} className={cn("flex items-center gap-2 text-xs", item.valid ? "text-accent" : "text-muted-foreground")}>
                        {item.valid ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <span className="w-4 h-4 rounded-full border border-current shrink-0" />}
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" disabled={saving} onClick={() => switchTab("info")} className={secondaryButton}>Cancelar</button>
                <button type="submit" disabled={saving || !validPassword} className={primaryButton}>
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saving ? "Alterando..." : "Atualizar senha"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
