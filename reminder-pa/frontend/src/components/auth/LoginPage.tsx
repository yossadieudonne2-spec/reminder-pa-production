
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";

const loginSchema = z.object({
  email: z.string().email("Email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

export default function LoginPage() {
  const { login, isLoading } = useAuthStore();
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "register">("login");

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      await login(data.email, data.password);
      toast.success("Connexion réussie !");
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Identifiants incorrects.");
    }
  });

  return (
    <div className="min-h-screen flex items-center justify-center px-6"
      style={{ background: "radial-gradient(ellipse 80% 60% at 50% -10%, #1a3a8f 0%, #0a0f2e 70%)" }}>
      <div className="w-full max-w-[400px] rounded-3xl p-12 animate-fade-up"
        style={{ background: "var(--glass)", border: "1px solid var(--glass-border)", backdropFilter: "blur(24px)", boxShadow: "var(--shadow), 0 0 80px rgba(37,99,235,0.15)" }}>
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl"
            style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>⏰</div>
          <span className="font-display font-bold text-xl">
            Reminder<span className="text-cyan-400">.PA</span>
          </span>
        </div>

        <div className="flex gap-1 rounded-xl p-1 mb-7"
          style={{ background: "rgba(0,0,0,0.25)" }}>
          {(["login", "register"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                tab === t ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}>
              {t === "login" ? "Connexion" : "Inscription"}
            </button>
          ))}
        </div>

        {tab === "login" ? (
          <>
            <h2 className="font-display font-bold text-2xl mb-1">Bon retour 👋</h2>
            <p className="text-slate-400 text-sm mb-6">Connectez-vous à votre assistant personnel</p>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="form-label">Email</label>
                <input {...register("email")} type="email" className="form-input"
                  placeholder="vous@exemple.com" />
                {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
              </div>
              <div>
                <label className="form-label">Mot de passe</label>
                <input {...register("password")} type="password" className="form-input"
                  placeholder="••••••••" />
                {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password.message}</p>}
              </div>
              <button type="submit" disabled={isLoading}
                className="w-full py-3.5 rounded-xl text-sm font-bold text-white mt-2 disabled:opacity-60 transition-all"
                style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Connexion…
                  </span>
                ) : "Se connecter"}
              </button>
            </form>
            <button className="mt-3 w-full py-3 rounded-xl text-sm text-slate-500 border border-dashed border-white/10 hover:border-cyan-400 hover:text-cyan-400 transition-all flex items-center justify-center gap-2">
              🔒 Connexion biométrique (empreinte)
            </button>
          </>
        ) : (
          <RegisterForm onSuccess={() => router.push("/dashboard")} />
        )}
      </div>
    </div>
  );
}

const registerSchema = z.object({
  first_name: z.string().min(1, "Prénom requis"),
  last_name: z.string().min(1, "Nom requis"),
  email: z.string().email("Email invalide"),
  password: z.string().min(8, "8 caractères minimum"),
  password_confirm: z.string(),
  user_type: z.enum(["individual", "organization"]).default("individual"),
  language: z.enum(["fr", "en", "es"]).default("fr"),
}).refine(d => d.password === d.password_confirm, {
  message: "Les mots de passe ne correspondent pas.",
  path: ["password_confirm"],
});

function RegisterForm({ onSuccess }: { onSuccess: () => void }) {
  const { register: authRegister, isLoading } = useAuthStore();
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      await authRegister(data);
      toast.success("Compte créé ! Bienvenue sur Reminder.PA 🎉");
      onSuccess();
    } catch (err: any) {
      const detail = err.response?.data;
      toast.error(
        typeof detail === "string" ? detail
        : detail?.email?.[0] || detail?.detail || "Erreur lors de l'inscription."
      );
    }
  });

  return (
    <>
      <h2 className="font-display font-bold text-2xl mb-1">Créer un compte</h2>
      <p className="text-slate-400 text-sm mb-6">Rejoignez Reminder.PA gratuitement</p>
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="form-label">Prénom</label>
            <input {...register("first_name")} className="form-input" placeholder="Jean" />
            {errors.first_name && <p className="text-red-400 text-xs mt-1">{errors.first_name.message}</p>}
          </div>
          <div>
            <label className="form-label">Nom</label>
            <input {...register("last_name")} className="form-input" placeholder="Dupont" />
          </div>
        </div>
        <div>
          <label className="form-label">Email</label>
          <input {...register("email")} type="email" className="form-input" placeholder="vous@exemple.com" />
          {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
        </div>
        <div>
          <label className="form-label">Mot de passe</label>
          <input {...register("password")} type="password" className="form-input" placeholder="Min. 8 caractères" />
          {errors.password && <p className="text-red-400 text-xs mt-1">{errors.password.message}</p>}
        </div>
        <div>
          <label className="form-label">Confirmer</label>
          <input {...register("password_confirm")} type="password" className="form-input" placeholder="••••••••" />
          {errors.password_confirm && <p className="text-red-400 text-xs mt-1">{errors.password_confirm.message}</p>}
        </div>
        <div>
          <label className="form-label">Type de compte</label>
          <select {...register("user_type")} className="form-input">
            <option value="individual">👤 Individuel</option>
            <option value="organization">🏢 Organisation</option>
          </select>
        </div>
        <div>
          <label className="form-label">Langue</label>
          <select {...register("language")} className="form-input">
            <option value="fr">🇫🇷 Français</option>
            <option value="en">🇺🇸 English</option>
            <option value="es">🇪🇸 Español</option>
          </select>
        </div>
        <button type="submit" disabled={isLoading}
          className="w-full py-3.5 rounded-xl text-sm font-bold text-white mt-1 disabled:opacity-60"
          style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>
          {isLoading ? "Création…" : "Créer mon compte"}
        </button>
      </form>
    </>
  );
}