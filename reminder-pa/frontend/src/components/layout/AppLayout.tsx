"use client";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/store/auth";
import { AssistantFAB } from "@/components/assistant/AssistantFAB";

const navSections = [
  {
    label: "Principal",
    items: [
      { href: "/dashboard", icon: "🏠", label: "Accueil" },
      { href: "/reminders", icon: "⏰", label: "Rappels" },
      { href: "/reminders/new", icon: "➕", label: "Créer un rappel" },
      { href: "/calendar", icon: "📅", label: "Calendrier" },
      { href: "/messages", icon: "✉️", label: "Messages" },
    ],
  },
  {
    label: "Contacts",
    items: [
      { href: "/contacts", icon: "👥", label: "Contacts" },
      { href: "/contacts/groups", icon: "🫂", label: "Groupes & Listes" },
      { href: "/organizations", icon: "🏢", label: "Organisations", premium: true },
    ],
  },
  {
    label: "Assistant IA",
    items: [
      { href: "/assistant", icon: "🤖", label: "Assistant PA", premium: true },
    ],
  },
  {
    label: "Automatisation",
    items: [
      { href: "/automation/bills", icon: "⚡", label: "Paiements auto", premium: true, phase: "P2" },
      { href: "/automation/orders", icon: "🛒", label: "Commandes auto", premium: true, phase: "P2" },
      { href: "/automation/calls", icon: "📞", label: "Appels vocaux", premium: true, phase: "P2" },
      { href: "/feeds", icon: "📡", label: "Alertes & Veille" },
    ],
  },
  {
    label: "Compte",
    items: [
      { href: "/subscription", icon: "💳", label: "Abonnement" },
      { href: "/history", icon: "📜", label: "Historique" },
      { href: "/settings", icon: "⚙️", label: "Paramètres" },
    ],
  },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) router.replace("/login");
  }, [isAuthenticated, router]);

  if (!isAuthenticated || !user) return null;

  return (
    <div className="flex h-screen overflow-hidden">
      {/* ─── Sidebar ─────────────────────────────── */}
      <aside
        className="flex flex-col border-r flex-shrink-0"
        style={{
          width: "var(--sidebar-w)",
          background: "rgba(10,15,46,0.98)",
          borderColor: "var(--glass-border)",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-5 py-5 mb-4">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg"
            style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}
          >
            ⏰
          </div>
          <span className="font-display font-bold text-lg">
            Reminder<span className="text-cyan-400">.PA</span>
          </span>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto pb-4">
          {navSections.map((section) => (
            <div key={section.label}>
              <div className="px-5 py-1.5 text-[10px] font-semibold text-slate-600 uppercase tracking-widest mt-3">
                {section.label}
              </div>
              {section.items.map((item) => (
                <Link key={item.href} href={item.href}>
                  <div className={`nav-item ${pathname === item.href || pathname.startsWith(item.href + "/") ? "active" : ""}`}>
                    <span className="text-base w-5 text-center">{item.icon}</span>
                    <span className="flex-1">{item.label}</span>
                    {item.premium && !user.is_premium && (
                      <span className="text-[9px] font-bold text-amber-400 border border-amber-400/40 rounded px-1 py-0.5">
                        PRO
                      </span>
                    )}
                    {item.phase && (
                      <span className="text-[9px] font-bold text-cyan-400 border border-cyan-400/30 rounded px-1 py-0.5">
                        {item.phase}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        {/* User */}
        <div
          className="px-4 py-3 border-t flex items-center gap-2.5 cursor-pointer hover:bg-white/5 transition-colors"
          style={{ borderColor: "var(--glass-border)" }}
          onClick={() => router.push("/settings")}
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
            style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}
          >
            {user.first_name[0]}{user.last_name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold truncate">{user.full_name}</div>
            <div className="text-[10px] text-cyan-400">
              {user.is_premium ? "✨ Premium" : "Gratuit"}
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); logout(); router.replace("/login"); }}
            className="text-slate-600 hover:text-red-400 text-xs transition-colors"
            title="Déconnexion"
          >
            🚪
          </button>
        </div>
      </aside>

      {/* ─── Main ─────────────────────────────────── */}
      <main className="flex flex-col flex-1 overflow-hidden" style={{ background: "linear-gradient(160deg,#111a45 0%,#0a0f2e 100%)" }}>
        {/* Topbar */}
        <header
          className="h-[60px] flex items-center gap-4 px-7 flex-shrink-0 border-b"
          style={{ borderColor: "var(--glass-border)" }}
        >
          <div className="flex-1">
            <input
              placeholder="Rechercher rappels, contacts…"
              className="form-input max-w-[240px] py-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button className="text-xs px-3 py-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-white transition-colors">
              🌐 {user.language.toUpperCase()}
            </button>
            <button className="w-9 h-9 rounded-xl flex items-center justify-center text-base hover:bg-white/10 transition-colors border border-white/10">
              🔔
            </button>
          </div>
        </header>

        {/* Page content */}
        <div className="flex-1 overflow-y-auto p-7">
          {children}
        </div>
      </main>

      {/* ─── Floating Assistant Button ────────────── */}
      {user.is_premium && <AssistantFAB />}
    </div>
  );
}
