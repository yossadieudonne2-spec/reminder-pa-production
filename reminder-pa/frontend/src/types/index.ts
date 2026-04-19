// ════════════════════════════════════════════════════
// Reminder.PA — TypeScript Domain Types
// ════════════════════════════════════════════════════

// ─── Auth ─────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  user_type: "individual" | "organization";
  language: "fr" | "en" | "es";
  timezone: string;
  is_premium: boolean;
  has_active_subscription: boolean;
  default_ai_tone: ToneType;
  notif_email: boolean;
  notif_sms: boolean;
  notif_push: boolean;
  email_verified: boolean;
  created_at: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface LoginResponse {
  tokens: AuthTokens;
  user: User;
}

// ─── Reminders ────────────────────────────────────────────────
export type ReminderType =
  | "birthday" | "wedding_anniversary" | "meeting"
  | "bill" | "medical" | "exam" | "order"
  | "church" | "sport" | "other";

export type ReminderStatus = "draft" | "active" | "sent" | "failed" | "cancelled";
export type RecurrenceFrequency = "none" | "daily" | "weekly" | "monthly" | "yearly";
export type ChannelType = "email" | "sms" | "call" | "whatsapp";
export type ToneType = "friendly" | "formal" | "spiritual" | "professional";
export type PriorityType = "high" | "normal" | "low";

export interface ReminderRecipient {
  id: string;
  user?: string;
  contact?: string;
  email: string;
  phone: string;
  name: string;
}

export interface Reminder {
  id: string;
  title: string;
  description: string;
  reminder_type: ReminderType;
  scheduled_at: string;
  timezone: string;
  status: ReminderStatus;
  priority: PriorityType;
  advance_notice_minutes: number;
  channels: ChannelType[];
  ai_message: string;
  ai_tone: ToneType;
  ai_language: string;
  has_automation: boolean;
  automation_type: string;
  is_recurring: boolean;
  recurrence_frequency: RecurrenceFrequency;
  next_occurrence?: string;
  recipients: ReminderRecipient[];
  owner_name: string;
  created_at: string;
  updated_at: string;
  sent_at?: string;
}

export interface CreateReminderInput {
  title: string;
  description?: string;
  reminder_type: ReminderType;
  scheduled_at: string;
  timezone?: string;
  priority?: PriorityType;
  advance_notice_minutes?: number;
  channels: ChannelType[];
  ai_message?: string;
  ai_tone?: ToneType;
  ai_language?: string;
  is_recurring?: boolean;
  recurrence_frequency?: RecurrenceFrequency;
  recipients_data?: Partial<ReminderRecipient>[];
}

// ─── Contacts ─────────────────────────────────────────────────
export type ContactType = "personal" | "professional" | "business";
export type CircleType = "private" | "inner" | "outer";
export type ConnectionType = "family" | "friend" | "colleague" | "spouse" | "classmate";

export interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string;
  contact_type: ContactType;
  language: string;
  notes: string;
  birthday?: string;
  created_at: string;
}

export interface Connection {
  id: string;
  contact: Contact;
  circle: CircleType;
  connection_types: ConnectionType[];
}

export interface MailingList {
  id: string;
  name: string;
  description: string;
  contacts: Contact[];
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  group_type?: { id: string; name: string };
  connections: Connection[];
}

// ─── Organizations ────────────────────────────────────────────
export type OrgType = "church" | "school" | "association" | "sme" | "administration" | "other";

export interface Organization {
  id: string;
  name: string;
  org_type: OrgType;
  description: string;
  logo_url: string;
  admin: string;
  admin_name: string;
  is_premium: boolean;
  member_count: number;
  user_role: "admin" | "moderator" | "member" | null;
  created_at: string;
}

export interface OrgMember {
  id: string;
  user?: string;
  user_name: string;
  email: string;
  phone: string;
  name: string;
  role: "admin" | "moderator" | "member";
  joined_at: string;
}

// ─── Subscriptions ────────────────────────────────────────────
export type PlanType = "free" | "premium_personal" | "premium_org" | "premium_enterprise";

export interface Plan {
  id: string;
  plan_type: PlanType;
  name: string;
  price_monthly: number;
  features: Record<string, unknown>;
  max_reminders: number;
  max_sms_per_month: number;
  has_ai: boolean;
  has_sms: boolean;
  has_calls: boolean;
  has_automation: boolean;
  has_assistant: boolean;
  has_organizations: boolean;
}

export interface Subscription {
  id: string;
  plan: Plan;
  status: "active" | "past_due" | "cancelled" | "trialing";
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  created_at: string;
}

export interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: "succeeded" | "pending" | "failed" | "refunded";
  description: string;
  stripe_invoice_id: string;
  created_at: string;
}

// ─── Automation ───────────────────────────────────────────────
export type BillType = "electricity" | "water" | "internet" | "phone" | "rent" | "insurance" | "other";

export interface Bill {
  id: string;
  name: string;
  bill_type: BillType;
  amount: number;
  currency: string;
  due_day: number;
  next_payment_date: string;
  is_active: boolean;
  last_paid_at?: string;
  notes: string;
  created_at: string;
}

export type OrderStatus = "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled" | "failed";

export interface Order {
  id: string;
  title: string;
  description: string;
  provider: string;
  provider_product_url: string;
  amount: number;
  currency: string;
  delivery_address: string;
  scheduled_delivery_at: string;
  status: OrderStatus;
  tracking_number: string;
  tracking_url: string;
  notes: string;
  created_at: string;
  executed_at?: string;
}

// ─── Feeds ────────────────────────────────────────────────────
export type FeedType = "car_for_sale" | "house_for_sale" | "apartment_rental" | "garage_sale" | "job_posting" | "colocation" | "local_opportunity";

export interface Feed {
  id: string;
  feed_type: FeedType;
  name: string;
  description: string;
  icon: string;
  subscriber_count: number;
  is_subscribed: boolean;
}

export interface FeedItem {
  id: string;
  feed_type: FeedType;
  title: string;
  description: string;
  price?: number;
  currency: string;
  location: string;
  source_url: string;
  image_url: string;
  published_at: string;
}

// ─── Assistant ────────────────────────────────────────────────
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  intent?: string;
  action_taken?: string;
  action_data?: Record<string, unknown>;
  created_at: string;
}

export interface AssistantAction {
  type: string;
  data: Record<string, unknown>;
  requires_confirmation: boolean;
}

export interface ChatResponse {
  session_id: string;
  message: string;
  intent: string;
  action: AssistantAction;
  action_result: Record<string, unknown>;
  message_id: string;
}

export interface ConversationSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  message_count: number;
  created_at: string;
  updated_at: string;
}

// ─── Messages ─────────────────────────────────────────────────
export interface MessageDelivery {
  id: string;
  channel: ChannelType;
  recipient_email: string;
  recipient_phone: string;
  recipient_name: string;
  status: "pending" | "sent" | "delivered" | "failed" | "retrying";
  error_message: string;
  sent_at?: string;
  created_at: string;
}

// ─── Dashboard ────────────────────────────────────────────────
export interface DashboardStats {
  upcoming_reminders: number;
  sent_this_month: number;
  contacts_count: number;
  active_automations: number;
}

// ─── API ──────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface APIError {
  detail?: string;
  [key: string]: unknown;
}
