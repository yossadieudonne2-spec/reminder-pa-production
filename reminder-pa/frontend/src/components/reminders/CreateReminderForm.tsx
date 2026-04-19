"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { remindersApi, messagesApi, contactsApi } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import type { ChannelType, ToneType, ReminderRecipient } from "@/types";

// ─── Validation schema ────────────────────────────────────────
const schema = z.object({
  title: z.string().min(1, "Titre requis").max(255),
  description: z.string().optional(),
  reminder_type: z.string(),
  scheduled_at: z.string().min(1, "Date requise"),
  timezone: z.string().default("Europe/Paris"),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
  advance_notice_minutes: z.number().default(1440),
  is_recurring: z.boolean().default(false),
  recurrence_frequency: z.string().default("none"),
  ai_tone: z.string().default("friendly"),
  ai_language: z.string().default("fr"),
  ai_message: z.string().optional(),
});
type FormData = z.infer<typeof schema>;

// ─── Step components ─────────────────────────────────────────

function StepBar({ current, total }: { current: number; total: number }) {
  const steps = ["Informations", "Destinataires", "Message IA", "Canaux", "Validation"];
  return (
    <div className="flex items-center gap-0 mb-8">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <div key={n} className="flex items-center flex-1 last:flex-none">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                done ? "bg-emerald-500 text-white" : active
                  ? "text-white" : "bg-white/10 text-slate-500"
              }`} style={active ? { background: "linear-gradient(135deg,#2563eb,#06b6d4)" } : {}}>
                {done ? "✓" : n}
              </div>
              <span className={`text-xs font-medium whitespace-nowrap ${active ? "text-white" : "text-slate-500"}`}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-px mx-3 transition-colors ${done ? "bg-emerald-500" : "bg-white/10"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────
export default function CreateReminderForm() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [channels, setChannels] = useState<ChannelType[]>(["email"]);
  const [recipients, setRecipients] = useState<Partial<ReminderRecipient>[]>([]);
  const [aiVariants, setAiVariants] = useState<string[]>([]);
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      reminder_type: "birthday",
      priority: "normal",
      advance_notice_minutes: 1440,
      ai_tone: user?.default_ai_tone || "friendly",
      ai_language: user?.language || "fr",
      timezone: user?.timezone || "Europe/Paris",
    },
  });

  const { data: contactsData } = useQuery({
    queryKey: ["contacts"],
    queryFn: () => contactsApi.list().then(r => r.data.results),
  });

  const createMutation = useMutation({
    mutationFn: (data: FormData) =>
      remindersApi.create({
        ...data,
        channels,
        recipients_data: recipients,
        ai_message: watch("ai_message") || "",
      }),
    onSuccess: (res) => {
      toast.success("Rappel créé avec succès !");
      router.push(`/reminders/${res.data.id}`);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || "Erreur lors de la création.");
    },
  });

  const generateAI = async () => {
    setIsGenerating(true);
    try {
      const { data } = await messagesApi.generateAI({
        event_type: watch("reminder_type"),
        tone: watch("ai_tone"),
        language: watch("ai_language"),
        count: 3,
      });
      setAiVariants(data.variants);
      setValue("ai_message", data.variants[0]);
      setSelectedVariant(0);
    } catch {
      toast.error("Erreur de génération IA.");
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleChannel = (ch: ChannelType) => {
    if (!user?.is_premium && ["sms", "call", "whatsapp"].includes(ch)) {
      toast.error("Canal Premium requis.");
      return;
    }
    setChannels(prev =>
      prev.includes(ch) ? prev.filter(c => c !== ch) : [...prev, ch]
    );
  };

  const addRecipient = (r: Partial<ReminderRecipient>) => {
    if (!recipients.find(x => x.email === r.email && x.contact === r.contact)) {
      setRecipients(prev => [...prev, r]);
    }
  };

  const onSubmit = handleSubmit((data) => {
    if (step < 5) { setStep(s => s + 1); return; }
    createMutation.mutate(data);
  });

  const channelConfig = [
    { id: "email" as ChannelType, icon: "📧", name: "Email", sub: "Gratuit · Illimité", premium: false },
    { id: "sms" as ChannelType, icon: "📱", name: "SMS", sub: "Premium · Twilio", premium: true },
    { id: "call" as ChannelType, icon: "📞", name: "Appel vocal", sub: "Phase 2", premium: true },
    { id: "whatsapp" as ChannelType, icon: "💬", name: "WhatsApp", sub: "Phase 2", premium: true },
  ];

  return (
    <div className="max-w-3xl mx-auto animate-fade-up">
      <div className="mb-6">
        <h1 className="font-display font-extrabold text-2xl">Créer un rappel</h1>
        <p className="text-sm text-slate-400 mt-1">Configurez votre assistant en quelques étapes</p>
      </div>

      <StepBar current={step} total={5} />

      <form onSubmit={onSubmit}>
        {/* ── Step 1: Info ── */}
        {step === 1 && (
          <div className="card p-6 animate-fade-up">
            <h2 className="font-display font-bold text-base mb-5">📋 Informations générales</h2>
            <div className="space-y-4">
              <div>
                <label className="form-label">Titre *</label>
                <input {...register("title")} className="form-input" placeholder="Ex : Anniversaire de Marie" />
                {errors.title && <p className="text-red-400 text-xs mt-1">{errors.title.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Type d'événement *</label>
                  <select {...register("reminder_type")} className="form-input">
                    {[
                      ["birthday","🎂 Anniversaire"], ["wedding_anniversary","💍 Anniv. mariage"],
                      ["meeting","📋 Réunion"], ["bill","💳 Facture"],
                      ["medical","🏥 Médical"], ["exam","📚 Examen"],
                      ["church","⛪ Église"], ["sport","🏋️ Sport"], ["other","📌 Autre"],
                    ].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Priorité</label>
                  <select {...register("priority")} className="form-input">
                    <option value="high">🔴 Haute</option>
                    <option value="normal">🟡 Normale</option>
                    <option value="low">🟢 Basse</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Date & Heure *</label>
                  <input {...register("scheduled_at")} type="datetime-local" className="form-input"
                    style={{ colorScheme: "dark" }} />
                  {errors.scheduled_at && <p className="text-red-400 text-xs mt-1">{errors.scheduled_at.message}</p>}
                </div>
                <div>
                  <label className="form-label">Fuseau horaire</label>
                  <select {...register("timezone")} className="form-input">
                    <option value="Europe/Paris">🌍 Europe/Paris (UTC+1)</option>
                    <option value="America/New_York">🌎 New York (UTC-5)</option>
                    <option value="America/Chicago">🌎 Chicago (UTC-6)</option>
                    <option value="Africa/Abidjan">🌍 Abidjan (UTC+0)</option>
                    <option value="Asia/Tokyo">🌏 Tokyo (UTC+9)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label flex items-center gap-2">
                  🔄 Récurrence
                  {!user?.is_premium && (
                    <span className="badge-premium text-[9px]">Premium</span>
                  )}
                </label>
                <select {...register("recurrence_frequency")} className="form-input"
                  disabled={!user?.is_premium}>
                  <option value="none">Aucune (ponctuel)</option>
                  <option value="daily">Quotidien</option>
                  <option value="weekly">Hebdomadaire</option>
                  <option value="monthly">Mensuel</option>
                  <option value="yearly">Annuel</option>
                </select>
              </div>
              <div>
                <label className="form-label">Description (optionnel)</label>
                <textarea {...register("description")} className="form-input" rows={2}
                  placeholder="Détails supplémentaires…" />
              </div>
            </div>
          </div>
        )}

        {/* ── Step 2: Recipients ── */}
        {step === 2 && (
          <div className="card p-6 animate-fade-up">
            <h2 className="font-display font-bold text-base mb-5">👥 Destinataires</h2>
            <div className="flex gap-2 flex-wrap mb-4">
              <button type="button" className="btn-ghost text-xs py-1.5 px-3"
                onClick={() => addRecipient({ email: user?.email, name: user?.full_name, phone: user?.phone })}>
                👤 Moi-même
              </button>
              {contactsData?.slice(0, 4).map(c => (
                <button key={c.id} type="button" className="btn-ghost text-xs py-1.5 px-3"
                  onClick={() => addRecipient({ contact: c.id, email: c.email, phone: c.phone, name: c.full_name })}>
                  + {c.first_name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="form-label">Email (ajout manuel)</label>
                <input className="form-input" placeholder="email@exemple.com" id="recip-email" />
              </div>
              <div>
                <label className="form-label">Téléphone</label>
                <input className="form-input" placeholder="+33 6 00 00 00 00" id="recip-phone" />
              </div>
            </div>
            <button type="button" className="btn-ghost text-xs mb-4"
              onClick={() => {
                const email = (document.getElementById("recip-email") as HTMLInputElement)?.value;
                const phone = (document.getElementById("recip-phone") as HTMLInputElement)?.value;
                if (email || phone) addRecipient({ email, phone, name: email });
              }}>
              + Ajouter
            </button>
            <div className="space-y-2">
              {recipients.length === 0 && (
                <p className="text-sm text-slate-500">Aucun destinataire — vous serez le destinataire par défaut.</p>
              )}
              {recipients.map((r, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                    style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>
                    {(r.name || r.email || "?")[0].toUpperCase()}
                  </div>
                  <div className="flex-1 text-sm">{r.name || r.email}</div>
                  <button type="button" onClick={() => setRecipients(prev => prev.filter((_, j) => j !== i))}
                    className="text-slate-600 hover:text-red-400 text-lg transition-colors">✕</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Step 3: AI Message ── */}
        {step === 3 && (
          <div className="card p-6 animate-fade-up">
            <h2 className="font-display font-bold text-base mb-5">🤖 Message IA</h2>
            <div className="rounded-xl p-5 mb-5 border" style={{
              background: "linear-gradient(135deg,rgba(37,99,235,0.1),rgba(6,182,212,0.05))",
              borderColor: "rgba(37,99,235,0.3)",
            }}>
              <div className="font-display font-bold text-sm mb-4">✨ Générateur de message intelligent</div>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="form-label">Langue</label>
                  <select {...register("ai_language")} className="form-input">
                    <option value="fr">🇫🇷 Français</option>
                    <option value="en">🇺🇸 English</option>
                    <option value="es">🇪🇸 Español</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Ton</label>
                  <select {...register("ai_tone")} className="form-input">
                    <option value="friendly">😊 Amical</option>
                    <option value="formal">👔 Formel</option>
                    <option value="spiritual">🙏 Spirituel</option>
                    <option value="professional">💼 Professionnel</option>
                  </select>
                </div>
              </div>
              <button type="button" onClick={generateAI} disabled={isGenerating}
                className="btn-primary w-full justify-center mb-4">
                {isGenerating ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Génération en cours…
                  </span>
                ) : "✨ Générer avec l'IA"}
              </button>
              {aiVariants.length > 0 && (
                <>
                  <div className="rounded-xl p-4 mb-3 text-sm leading-relaxed border"
                    style={{ background: "rgba(0,0,0,0.3)", borderColor: "var(--glass-border)" }}>
                    {aiVariants[selectedVariant]}
                  </div>
                  <div className="flex gap-2">
                    {aiVariants.map((_, i) => (
                      <button key={i} type="button"
                        className={`text-xs px-3 py-1 rounded-lg border transition-all ${
                          i === selectedVariant
                            ? "bg-blue-500/20 border-blue-500 text-white"
                            : "bg-white/5 border-white/10 text-slate-400"
                        }`}
                        onClick={() => { setSelectedVariant(i); setValue("ai_message", aiVariants[i]); }}>
                        Variante {i + 1}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div>
              <label className="form-label">Message final (éditable)</label>
              <textarea {...register("ai_message")} className="form-input" rows={4}
                placeholder="Le message généré par l'IA apparaîtra ici, modifiable avant envoi…" />
            </div>
          </div>
        )}

        {/* ── Step 4: Channels ── */}
        {step === 4 && (
          <div className="card p-6 animate-fade-up">
            <h2 className="font-display font-bold text-base mb-5">📡 Canaux de notification</h2>
            <div className="grid grid-cols-4 gap-3 mb-6">
              {channelConfig.map(ch => {
                const locked = ch.premium && !user?.is_premium;
                const selected = channels.includes(ch.id);
                return (
                  <div key={ch.id}
                    onClick={() => toggleChannel(ch.id)}
                    className={`relative rounded-xl p-4 text-center cursor-pointer border transition-all ${
                      selected ? "border-blue-500 bg-blue-500/15" : "border-white/10 bg-white/5"
                    } ${locked ? "opacity-50" : "hover:-translate-y-0.5"}`}
                  >
                    {locked && <div className="absolute top-2 right-2 text-amber-400 text-xs">🔒</div>}
                    <div className="text-2xl mb-2">{ch.icon}</div>
                    <div className="text-xs font-bold">{ch.name}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{ch.sub}</div>
                  </div>
                );
              })}
            </div>
            <div>
              <label className="form-label">⏰ Rappel anticipé</label>
              <select {...register("advance_notice_minutes")} className="form-input"
                onChange={e => setValue("advance_notice_minutes", Number(e.target.value))}>
                <option value={15}>15 minutes avant</option>
                <option value={60}>1 heure avant</option>
                <option value={1440}>1 jour avant</option>
                <option value={4320}>3 jours avant</option>
                <option value={10080}>1 semaine avant</option>
              </select>
            </div>
            {!user?.is_premium && (
              <div className="mt-5 rounded-xl p-4 flex items-center gap-4 border"
                style={{ background: "rgba(245,158,11,0.08)", borderColor: "rgba(245,158,11,0.3)" }}>
                <span className="text-3xl">🔒</span>
                <div className="text-sm text-slate-300">
                  <strong className="text-amber-400">Fonctionnalité Premium</strong> — SMS, appels vocaux
                  et WhatsApp sont réservés aux abonnés Premium.{" "}
                  <a href="/subscription" className="text-cyan-400 underline">Voir les plans →</a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Step 5: Review ── */}
        {step === 5 && (
          <div className="card p-6 animate-fade-up">
            <h2 className="font-display font-bold text-base mb-5">✅ Récapitulatif</h2>
            <div className="space-y-3">
              {[
                { icon: "📋", title: watch("title"), sub: `${watch("reminder_type")} · ${watch("scheduled_at")} · ${watch("timezone")}` },
                { icon: "👥", title: "Destinataires", sub: recipients.length ? recipients.map(r => r.name || r.email).join(", ") : "Vous-même (par défaut)" },
                { icon: "📡", title: "Canaux", sub: channels.join(", ") + ` · ${watch("advance_notice_minutes") / 60 >= 1 ? watch("advance_notice_minutes") / 60 + "h avant" : "15min avant"}` },
                { icon: "✉️", title: "Message IA", sub: watch("ai_message") ? `Ton ${watch("ai_tone")} · ${watch("ai_language")}` : "Aucun message IA" },
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center text-lg flex-shrink-0">{item.icon}</div>
                  <div>
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Nav buttons */}
        <div className="flex justify-between mt-6">
          <button type="button" onClick={() => step > 1 ? setStep(s => s - 1) : router.back()}
            className="btn-ghost">
            ← {step > 1 ? "Retour" : "Annuler"}
          </button>
          <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
            {createMutation.isPending ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Création…
              </span>
            ) : step < 5 ? "Suivant →" : "🚀 Créer le rappel"}
          </button>
        </div>
      </form>
    </div>
  );
}
