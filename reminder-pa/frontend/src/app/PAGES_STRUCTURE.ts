// ════════════════════════════════════════════════════
// Reminder.PA — Next.js App Router Pages
// All pages use AppLayout and delegate to components
// ════════════════════════════════════════════════════

// ─── src/app/(app)/layout.tsx ─────────────────────
// "use client";
// import AppLayout from "@/components/layout/AppLayout";
// export default function Layout({ children }: { children: React.ReactNode }) {
//   return <AppLayout>{children}</AppLayout>;
// }

// ─── src/app/(app)/dashboard/page.tsx ─────────────
// import DashboardPage from "@/components/dashboard/DashboardPage";
// export default DashboardPage;

// ─── src/app/(app)/reminders/page.tsx ─────────────
// import RemindersListPage from "@/components/reminders/RemindersListPage";
// export default RemindersListPage;

// ─── src/app/(app)/reminders/new/page.tsx ─────────
// import CreateReminderForm from "@/components/reminders/CreateReminderForm";
// export default CreateReminderForm;

// ─── src/app/(app)/assistant/page.tsx ─────────────
// import AssistantPage from "@/components/assistant/AssistantPage";
// export default AssistantPage;

// All page files follow the same pattern.
// The full list of routes:
//
// /                     → redirect to /dashboard
// /login                → LoginPage
// /register             → RegisterPage
// /dashboard            → DashboardPage
// /reminders            → RemindersListPage
// /reminders/new        → CreateReminderForm
// /reminders/[id]       → ReminderDetailPage
// /calendar             → CalendarPage
// /messages             → MessagesPage
// /contacts             → ContactsPage
// /contacts/groups      → GroupsPage
// /organizations        → OrganizationsPage
// /assistant            → AssistantPage
// /automation/bills     → BillsPage
// /automation/orders    → OrdersPage
// /automation/calls     → CallsPage
// /feeds                → FeedsPage
// /subscription         → SubscriptionPage
// /history              → HistoryPage
// /settings             → SettingsPage

export {};
