"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useAuthStore } from "@/store/auth";
import { authApi, remindersApi, feedsApi } from "@/lib/api";
import type { Reminder, FeedItem } from "@/types";

const STATUS_STYLES: Record<string, string> = {
  active:    "badge-upcoming",
  sent:      "badge-sent",
  pending:   "badge-pending",
  failed:    "badge-failed",
  cancelled: "badge-failed",
};

const CHANNEL_STYLES: Record<string, string> = {
  email:    "chip-email",
  sms:      "chip-sms",
  call:     "chip-call",
  whatsapp: "chip-whatsapp",
};

function KPICard({ label, value, sub, color }: {
  label: string; value: string | number; sub: string; color: string;
}) {
  return (
    <div className="card p-5">
      <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-2">{label}</div>
      <div className={`font-display font-extrabold text-4xl ${color}`}>{value}</div>
      <div className="text-xs text-slate-600 mt-1">{sub}</div>
    </div>
  );
}

function ReminderRow({ reminder }: { reminder: Reminder }) {
  const router = useRouter();
  return (
    <div
      className="flex items-center gap-3 py-3 border-b border-white/5 last:border-0 cursor-pointer hover:translate-x-1 transition-transform"
      onClick={() => router.push(`/reminders/${reminder.id}`)}
    >
      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{
        background: reminder.status === "active" ? "var(--blue-bright)"
          : reminder.status === "sent" ? "var(--green)"
          : "var(--orange)",
      }} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">{reminder.title}</div>
        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
          {reminder.channels.map(ch => (
            <span key={ch} className={CHANNEL_STYLES[ch]}>{ch}</span>
          ))}
          <span>·</span>
          <span>{format(new Date(reminder.scheduled_at), "d MMM HH:mm", { locale: fr })}</span>
        </div>
      </div>
      <span className={STATUS_STYLES[reminder.status] || "badge-pending"}>
        {reminder.status === "active" ? "À venir"
          : reminder.status === "sent" ? "Envoyé"
          : reminder.status}
      </span>
    </div>
  );
}

function FeedItemRow({ item }: { item: FeedItem }) {
  const icons: Record<string, string> = {
    car_for_sale: "🚗",
    house_for_sale: "🏠",
    apartment_rental: "🏠",
    job_posting: "💼",
    garage_sale: "🏷️",
  };
  return (
    <div className="flex items-start gap-3 py-3 border-b border-white/5 last:border-0">
      <span className="text-xl mt-0.5">{icons[item.feed_type] ?? "📢"}</span>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">{item.title}</div>
        <div className="text-xs text-slate-500 mt-0.5 truncate">{item.description}</div>
        <div className="text-[10px] text-slate-600 mt-1">
          {item.location && <span>{item.location} · </span>}
          {item.price && <span className="text-cyan-400 font-semibold">
            {item.price.toLocaleString("fr-FR")} {item.currency}
          </span>}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: () => authApi.dashboardStats().then(r => r.data),
    refetchInterval: 60_000,
  });

  const { data: upcomingData } = useQuery({
    queryKey: ["reminders", "upcoming"],
    queryFn: () => remindersApi.upcoming().then(r => r.data),
  });

  const { data: feedItems } = useQuery({
    queryKey: ["feed-items"],
    queryFn: () => feedsApi.items().then(r => r.data),
    enabled: !!user?.is_premium,
  });

  const today = format(new Date(), "EEEE d MMMM yyyy", { locale: fr });

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl">
            Bonjour, {user?.first_name} 👋
          </h1>
          <p className="text-sm text-slate-400 mt-1 capitalize">{today}</p>
        </div>
        <button
          className="btn-primary text-sm"
          onClick={() => router.push("/reminders/new")}
        >
          ➕ Nouveau rappel
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <KPICard
          label="Rappels actifs"
          value={stats?.upcoming_reminders ?? "—"}
          sub="à venir"
          color="text-blue-400"
        />
        <KPICard
          label="Envoyés ce mois"
          value={stats?.sent_this_month ?? "—"}
          sub="98% délivrés"
          color="text-cyan-400"
        />
        <KPICard
          label="Contacts"
          value={stats?.contacts_count ?? "—"}
          sub="dans votre réseau"
          color="text-emerald-400"
        />
        <KPICard
          label="Automatisations"
          value={stats?.active_automations ?? "—"}
          sub="actions programmées"
          color="text-amber-400"
        />
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-2 gap-5 mb-5">
        {/* Upcoming reminders */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base">⏰ Rappels à venir</h2>
            <button
              className="text-xs text-cyan-400 hover:underline"
              onClick={() => router.push("/reminders")}
            >
              Voir tout →
            </button>
          </div>
          {upcomingData?.length ? (
            upcomingData.slice(0, 5).map(r => <ReminderRow key={r.id} reminder={r} />)
          ) : (
            <div className="text-center py-8 text-slate-600">
              <div className="text-3xl mb-2">⏰</div>
              <div className="text-sm">Aucun rappel à venir</div>
              <button
                className="text-xs text-cyan-400 mt-2 hover:underline"
                onClick={() => router.push("/reminders/new")}
              >
                Créer votre premier rappel
              </button>
            </div>
          )}
        </div>

        {/* AI suggestions */}
        <div className="card p-5">
          <h2 className="font-display font-bold text-base mb-4">
            🤖 Suggestions IA
            <span className="ml-2 badge-premium">Proactif</span>
          </h2>
          <div className="space-y-3">
            {[
              { icon: "🎂", title: "Anniversaire dans 5 jours", sub: "Créer un rappel avec message personnalisé ?", tag: "Suggestion" },
              { icon: "💳", title: "Facture EDF — échéance dans 3 jours", sub: "Automatiser le paiement mensuel ?", tag: "Paiement" },
              { icon: "🔄", title: "Gym hebdomadaire — Lundi 07:00", sub: "Activer le rappel récurrent ?", tag: "Récurrence" },
            ].map((s, i) => (
              <div
                key={i}
                className="rounded-xl p-3 cursor-pointer hover:-translate-y-0.5 transition-all border"
                style={{
                  background: "linear-gradient(135deg,rgba(37,99,235,0.12),rgba(6,182,212,0.06))",
                  borderColor: "rgba(37,99,235,0.25)",
                }}
                onClick={() => router.push("/assistant")}
              >
                <div className="text-[10px] font-bold text-cyan-400 mb-1">✨ {s.tag}</div>
                <div className="text-sm font-semibold">{s.icon} {s.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom grid */}
      <div className="grid grid-cols-2 gap-5">
        {/* Recent sends */}
        <div className="card p-5">
          <h2 className="font-display font-bold text-base mb-4">📊 Envois récents</h2>
          {[
            { icon: "📧", title: "Anniversaire — Pierre Martin", meta: "Email · Amical · FR", status: "sent" },
            { icon: "📱", title: "Réunion mensuelle équipe", meta: "SMS · Pro · 5 pers.", status: "sent" },
            { icon: "⛪", title: "Culte dimanche — Église", meta: "SMS · Spirituel · 42 pers.", status: "sent" },
            { icon: "📞", title: "Appel automatisé — Maman", meta: "Appel vocal · IA", status: "failed" },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3 py-2.5 border-b border-white/5 last:border-0">
              <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-base flex-shrink-0">
                {item.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{item.title}</div>
                <div className="text-xs text-slate-500">{item.meta}</div>
              </div>
              <span className={STATUS_STYLES[item.status] || "badge-pending"}>
                {item.status === "sent" ? "Envoyé" : "Échoué"}
              </span>
            </div>
          ))}
        </div>

        {/* Feed alerts */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base">📡 Alertes récentes</h2>
            <button
              className="text-xs text-cyan-400 hover:underline"
              onClick={() => router.push("/feeds")}
            >
              Gérer →
            </button>
          </div>
          {feedItems?.length ? (
            feedItems.slice(0, 3).map(item => <FeedItemRow key={item.id} item={item} />)
          ) : (
            <div className="text-center py-8 text-slate-600">
              <div className="text-3xl mb-2">📡</div>
              <div className="text-sm">Abonnez-vous à des alertes</div>
              <button
                className="text-xs text-cyan-400 mt-2 hover:underline"
                onClick={() => router.push("/feeds")}
              >
                Configurer les alertes
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
