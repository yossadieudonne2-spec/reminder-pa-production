"use client";
import { useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { subscriptionsApi } from "@/lib/api";
import type { Plan } from "@/types";

function PlanCard({ plan, isCurrent, onSelect }: {
  plan: Plan; isCurrent: boolean; onSelect: (p: Plan) => void;
}) {
  const featured = plan.plan_type === "premium_personal";
  return (
    <div className={`card p-6 relative transition-all ${isCurrent ? "" : "hover:-translate-y-1"} ${featured ? "border-cyan-500" : ""}`}
      style={featured ? { borderColor: "var(--cyan)" } : {}}>
      {featured && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 badge-premium text-[10px] py-1 px-3 whitespace-nowrap">
          ⭐ Recommandé
        </div>
      )}
      <div className="font-display font-extrabold text-lg mb-1">{plan.name}</div>
      <div className="font-display font-extrabold text-4xl text-cyan-400 mb-4">
        €{Number(plan.price_monthly).toFixed(0)}
        <span className="text-base text-slate-500 font-normal font-body">/mois</span>
      </div>
      <ul className="space-y-1.5 mb-6 text-sm">
        {[
          { label: "Rappels illimités", ok: plan.max_reminders > 5 || plan.max_reminders === -1 },
          { label: "Notifications Email", ok: true },
          { label: "SMS illimités", ok: plan.has_sms },
          { label: "Messages IA", ok: plan.has_ai },
          { label: "Appels vocaux auto", ok: plan.has_calls },
          { label: "Paiements automatiques", ok: plan.has_automation },
          { label: "Assistant PA (Chat + Voix)", ok: plan.has_assistant },
          { label: "Gestion organisations", ok: plan.has_organizations },
        ].map((f, i) => (
          <li key={i} className={`flex items-center gap-2 ${f.ok ? "text-slate-200" : "text-slate-600"}`}>
            <span className={f.ok ? "text-emerald-400" : "text-slate-600"}>
              {f.ok ? "✓" : "✕"}
            </span>
            {f.label}
          </li>
        ))}
      </ul>
      {isCurrent ? (
        <button className="w-full py-2.5 rounded-xl text-sm font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default">
          ✓ Plan actuel
        </button>
      ) : (
        <button onClick={() => onSelect(plan)}
          className={`w-full py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 ${
            plan.plan_type === "free" ? "bg-white/10 !text-slate-300" : ""
          }`}
          style={plan.plan_type !== "free" ? { background: "linear-gradient(135deg,#2563eb,#06b6d4)" } : {}}>
          {plan.plan_type === "free" ? "Rester gratuit" : "Choisir ce plan"}
        </button>
      )}
    </div>
  );
}

export default function SubscriptionPage() {
  const { user } = useAuthStore();

  const { data: plans } = useQuery({
    queryKey: ["plans"],
    queryFn: () => subscriptionsApi.plans().then(r => r.data),
  });

  const { data: currentSub } = useQuery({
    queryKey: ["subscription"],
    queryFn: () => subscriptionsApi.current().then(r => r.data).catch(() => null),
  });

  const { data: payments } = useQuery({
    queryKey: ["payments"],
    queryFn: () => subscriptionsApi.payments().then(r => r.data),
  });

  const checkoutMutation = useMutation({
    mutationFn: (plan_type: string) => subscriptionsApi.createCheckout(plan_type),
    onSuccess: ({ data }) => { window.location.href = data.checkout_url; },
    onError: () => toast.error("Erreur lors de la création du paiement."),
  });

  const portalMutation = useMutation({
    mutationFn: () => subscriptionsApi.portal(),
    onSuccess: ({ data }) => { window.location.href = data.portal_url; },
    onError: () => toast.error("Erreur lors de l'accès au portail."),
  });

  const cancelMutation = useMutation({
    mutationFn: () => subscriptionsApi.cancel(),
    onSuccess: () => toast.success("Abonnement annulé à la fin de la période."),
    onError: () => toast.error("Erreur lors de l'annulation."),
  });

  const handleSelect = (plan: Plan) => {
    if (plan.plan_type === "free") return;
    checkoutMutation.mutate(plan.plan_type);
  };

  return (
    <div className="max-w-5xl mx-auto animate-fade-up">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Abonnement & Plans</h1>
          <p className="text-slate-400 text-sm mt-1">
            Plan actuel :{" "}
            {user?.is_premium
              ? <span className="text-cyan-400 font-semibold">✨ {currentSub?.plan?.name || "Premium"}</span>
              : <span className="text-slate-400">Gratuit</span>}
          </p>
        </div>
        {user?.is_premium && (
          <button
            onClick={() => portalMutation.mutate()}
            disabled={portalMutation.isPending}
            className="btn-ghost text-sm"
          >
            {portalMutation.isPending ? "…" : "🔗 Gérer la facturation"}
          </button>
        )}
      </div>

      {/* Plans grid */}
      <div className="grid grid-cols-3 gap-5 mb-8">
        {plans?.map(plan => (
          <PlanCard
            key={plan.id}
            plan={plan}
            isCurrent={currentSub?.plan?.plan_type === plan.plan_type || (!user?.is_premium && plan.plan_type === "free")}
            onSelect={handleSelect}
          />
        ))}
        {!plans && (
          /* Skeleton */
          [1,2,3].map(i => (
            <div key={i} className="card p-6 animate-pulse">
              <div className="h-6 bg-white/10 rounded mb-3 w-2/3" />
              <div className="h-10 bg-white/10 rounded mb-4 w-1/2" />
              {[1,2,3,4,5].map(j => <div key={j} className="h-4 bg-white/5 rounded mb-2" />)}
            </div>
          ))
        )}
      </div>

      {/* Active subscription info */}
      {currentSub && user?.is_premium && (
        <div className="card p-5 mb-6 flex items-center gap-4">
          <div className="flex-1">
            <div className="font-semibold text-sm">{currentSub.plan?.name}</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Renouvellement le{" "}
              {new Date(currentSub.current_period_end).toLocaleDateString("fr-FR")}
              {currentSub.cancel_at_period_end && (
                <span className="ml-2 text-amber-400 font-semibold">· Annulation prévue</span>
              )}
            </div>
          </div>
          {!currentSub.cancel_at_period_end && (
            <button
              onClick={() => {
                if (confirm("Voulez-vous annuler votre abonnement à la fin de la période ?")) {
                  cancelMutation.mutate();
                }
              }}
              disabled={cancelMutation.isPending}
              className="btn-danger text-xs">
              Annuler l'abonnement
            </button>
          )}
        </div>
      )}

      {/* Payment history */}
      <div className="card p-5">
        <h2 className="font-display font-bold text-base mb-4">📊 Historique de facturation</h2>
        {payments?.length ? (
          <table className="w-full">
            <thead>
              <tr className="text-left border-b" style={{ borderColor: "var(--glass-border)" }}>
                {["Date", "Description", "Montant", "Statut", "Facture"].map(h => (
                  <th key={h} className="pb-3 text-[10px] font-semibold text-slate-500 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payments.map(p => (
                <tr key={p.id} className="border-b border-white/5 last:border-0 hover:bg-white/5">
                  <td className="py-3 text-sm text-slate-400">
                    {new Date(p.created_at).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="py-3 text-sm">{p.description || "Abonnement"}</td>
                  <td className="py-3 text-sm font-semibold text-cyan-400">
                    {p.currency} {Number(p.amount).toFixed(2)}
                  </td>
                  <td className="py-3">
                    <span className={p.status === "succeeded" ? "badge-sent" : "badge-failed"}>
                      {p.status === "succeeded" ? "Payé" : p.status}
                    </span>
                  </td>
                  <td className="py-3">
                    {p.stripe_invoice_id && (
                      <button className="btn-ghost text-xs py-1">📄</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-center py-8 text-slate-600">
            <div className="text-3xl mb-2">📄</div>
            <div className="text-sm">Aucune transaction</div>
          </div>
        )}
      </div>
    </div>
  );
}
