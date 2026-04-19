"use client";
import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { authApi } from "@/lib/api";

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <div onClick={onToggle} className={`w-11 h-6 rounded-full cursor-pointer relative transition-all flex-shrink-0 ${
      on ? "bg-cyan-500" : "bg-white/15"
    }`}>
      <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? "left-5" : "left-0.5"}`} />
    </div>
  );
}

export default function SettingsPage() {
  const { user, updateUser, logout } = useAuthStore();
  const { register, handleSubmit, formState: { isDirty } } = useForm({
    defaultValues: {
      first_name: user?.first_name || "",
      last_name: user?.last_name || "",
      phone: user?.phone || "",
      language: user?.language || "fr",
      timezone: user?.timezone || "Europe/Paris",
      default_ai_tone: user?.default_ai_tone || "friendly",
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => authApi.updateMe(data),
    onSuccess: ({ data }) => { updateUser(data); toast.success("Profil mis à jour."); },
    onError: () => toast.error("Erreur lors de la sauvegarde."),
  });

  return (
    <div className="max-w-4xl mx-auto animate-fade-up">
      <h1 className="font-display font-extrabold text-2xl mb-6">Paramètres</h1>
      <div className="grid grid-cols-2 gap-6">
        {/* Left column */}
        <div className="space-y-6">
          {/* Profile */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>👤 Profil</h2>
            <form onSubmit={handleSubmit(d => updateMutation.mutate(d))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Prénom</label>
                  <input {...register("first_name")} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Nom</label>
                  <input {...register("last_name")} className="form-input" />
                </div>
              </div>
              <div>
                <label className="form-label">Email</label>
                <input value={user?.email || ""} disabled className="form-input opacity-50 cursor-not-allowed" />
              </div>
              <div>
                <label className="form-label">Téléphone</label>
                <input {...register("phone")} className="form-input" placeholder="+33 6 00 00 00 00" />
              </div>
              <div>
                <label className="form-label">Langue</label>
                <select {...register("language")} className="form-input">
                  <option value="fr">🇫🇷 Français</option>
                  <option value="en">🇺🇸 English</option>
                  <option value="es">🇪🇸 Español</option>
                </select>
              </div>
              <div>
                <label className="form-label">Fuseau horaire</label>
                <select {...register("timezone")} className="form-input">
                  <option value="Europe/Paris">🌍 Europe/Paris</option>
                  <option value="America/New_York">🌎 New York</option>
                  <option value="America/Chicago">🌎 Chicago</option>
                  <option value="Africa/Abidjan">🌍 Abidjan</option>
                </select>
              </div>
              <button type="submit" disabled={updateMutation.isPending}
                className="btn-primary text-sm w-full justify-center">
                {updateMutation.isPending ? "Sauvegarde…" : "💾 Sauvegarder"}
              </button>
            </form>
          </div>

          {/* Security */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>🔐 Sécurité</h2>
            {[
              { icon: "🔑", label: "Changer le mot de passe", action: () => toast("Fonctionnalité à venir.") },
              { icon: "🛡️", label: "Double authentification (2FA)", action: () => toast("2FA à venir.") },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 py-3 border-b border-white/5 last:border-0">
                <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center">{item.icon}</div>
                <div className="flex-1 text-sm font-medium">{item.label}</div>
                <button className="btn-ghost text-xs py-1.5" onClick={item.action}>Configurer</button>
              </div>
            ))}
            <div className="flex items-center gap-3 py-3">
              <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center">🔒</div>
              <div className="flex-1">
                <div className="text-sm font-medium">Connexion biométrique</div>
                <div className="text-xs text-slate-500">Empreinte / Face ID</div>
              </div>
              <Toggle on={true} onToggle={() => toast("Biométrie configurée dans l'app mobile.")} />
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Notifications */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>🔔 Notifications</h2>
            {[
              { icon: "📧", label: "Notifications email", key: "notif_email" as const },
              { icon: "📱", label: "SMS (Premium)", key: "notif_sms" as const },
              { icon: "🔔", label: "Push notifications", key: "notif_push" as const },
            ].map(item => (
              <div key={item.key} className="flex items-center gap-3 py-3 border-b border-white/5 last:border-0">
                <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center">{item.icon}</div>
                <div className="flex-1 text-sm font-medium">{item.label}</div>
                <Toggle
                  on={user?.[item.key] ?? false}
                  onToggle={() => {
                    const val = !user?.[item.key];
                    authApi.updateMe({ [item.key]: val });
                    updateUser({ [item.key]: val });
                  }}
                />
              </div>
            ))}
          </div>

          {/* AI preferences */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>🤖 Préférences IA</h2>
            <div className="space-y-3">
              <div>
                <label className="form-label">Ton par défaut</label>
                <select {...register("default_ai_tone")} className="form-input"
                  onChange={e => {
                    authApi.updateMe({ default_ai_tone: e.target.value });
                    updateUser({ default_ai_tone: e.target.value as any });
                  }}>
                  <option value="friendly">😊 Amical</option>
                  <option value="formal">👔 Formel</option>
                  <option value="spiritual">🙏 Spirituel</option>
                  <option value="professional">💼 Professionnel</option>
                </select>
              </div>
              <div className="flex items-center gap-3 py-2">
                <div className="flex-1">
                  <div className="text-sm font-medium">Suggestions proactives IA</div>
                  <div className="text-xs text-slate-500">Recommandations automatiques basées sur votre activité</div>
                </div>
                <Toggle on={true} onToggle={() => {}} />
              </div>
            </div>
          </div>

          {/* Integrations */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>🔗 Intégrations</h2>
            {[
              { icon: "📅", name: "Google Calendar", status: "connected" as const },
              { icon: "📆", name: "Apple Calendar", status: "disconnected" as const },
              { icon: "📊", name: "Outlook / Office 365", status: "disconnected" as const },
              { icon: "📦", name: "Amazon (commandes)", status: "disconnected" as const },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 py-3 rounded-xl bg-white/5 border border-white/10 px-3 mb-2 last:mb-0">
                <div className="text-2xl w-8 text-center">{item.icon}</div>
                <div className="flex-1 text-sm font-medium">{item.name}</div>
                {item.status === "connected" ? (
                  <span className="text-xs text-emerald-400 font-semibold">● Connecté</span>
                ) : (
                  <button className="btn-ghost text-xs py-1.5">Connecter</button>
                )}
              </div>
            ))}
          </div>

          {/* RGPD */}
          <div className="card p-5">
            <h2 className="font-display font-bold text-sm text-slate-300 border-b pb-3 mb-4 uppercase tracking-wide"
              style={{ borderColor: "var(--glass-border)" }}>🛡️ Confidentialité & RGPD</h2>
            <div className="space-y-2">
              <button className="btn-ghost text-xs w-full justify-start">📥 Exporter mes données</button>
              <button className="btn-ghost text-xs w-full justify-start">📋 Politique de confidentialité</button>
              <button className="btn-danger text-xs w-full justify-start" onClick={() => {
                if (confirm("Êtes-vous sûr de vouloir supprimer votre compte ? Cette action est irréversible.")) {
                  toast.error("Contactez support@reminder-pa.com pour supprimer votre compte.");
                }
              }}>
                🗑️ Supprimer mon compte
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Logout */}
      <div className="mt-6 flex justify-end">
        <button className="btn-danger" onClick={() => {
          if (confirm("Voulez-vous vous déconnecter ?")) {
            logout();
            window.location.href = "/login";
          }
        }}>
          🚪 Se déconnecter
        </button>
      </div>
    </div>
  );
}
