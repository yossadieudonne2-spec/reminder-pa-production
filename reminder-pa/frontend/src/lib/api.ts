// ════════════════════════════════════════════════════
// Reminder.PA — Axios API Client
// ════════════════════════════════════════════════════
import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import type {
  User, LoginResponse, AuthTokens,
  Reminder, CreateReminderInput, PaginatedResponse,
  Contact, MailingList, Group,
  Organization, OrgMember,
  Plan, Subscription, Payment,
  Bill, Order,
  Feed, FeedItem,
  ChatResponse, ConversationSession,
  DashboardStats, MessageDelivery,
} from "@/types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

// ─── Axios instance ────────────────────────────────────────────
export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

// ─── Token management ─────────────────────────────────────────
const getAccessToken = () =>
  typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
const getRefreshToken = () =>
  typeof window !== "undefined" ? localStorage.getItem("refresh_token") : null;
const setTokens = (tokens: AuthTokens) => {
  localStorage.setItem("access_token", tokens.access);
  localStorage.setItem("refresh_token", tokens.refresh);
};
const clearTokens = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
};

// ─── Request interceptor ──────────────────────────────────────
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Response interceptor (token refresh) ────────────────────
let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = [];

const processQueue = (error: unknown, token?: string) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }
      originalRequest._retry = true;
      isRefreshing = true;
      const refreshToken = getRefreshToken();
      if (!refreshToken) {
        clearTokens();
        window.location.href = "/login";
        return Promise.reject(error);
      }
      try {
        const { data } = await axios.post(`${BASE_URL}/auth/token/refresh/`, {
          refresh: refreshToken,
        });
        setTokens({ access: data.access, refresh: refreshToken });
        processQueue(null, data.access);
        originalRequest.headers.Authorization = `Bearer ${data.access}`;
        return api(originalRequest);
      } catch (err) {
        processQueue(err, undefined);
        clearTokens();
        window.location.href = "/login";
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

// ════════════════════════════════════════════════════
// API METHODS
// ════════════════════════════════════════════════════

// ─── Auth ─────────────────────────────────────────────────────
export const authApi = {
  register: (data: {
    email: string; password: string; password_confirm: string;
    first_name: string; last_name: string;
    user_type?: string; language?: string;
  }) => api.post<LoginResponse>("/auth/register/", data),

  login: (email: string, password: string) =>
    api.post<LoginResponse>("/auth/login/", { email, password }),

  logout: (refresh: string) => api.post("/auth/logout/", { refresh }),

  me: () => api.get<User>("/auth/me/"),

  updateMe: (data: Partial<User>) => api.patch<User>("/auth/me/", data),

  changePassword: (old_password: string, new_password: string) =>
    api.post("/auth/change-password/", { old_password, new_password }),

  verifyEmail: (token: string) => api.post(`/auth/verify-email/${token}/`),

  dashboardStats: () => api.get<DashboardStats>("/auth/dashboard/stats/"),

  setTokens,
  clearTokens,
  getAccessToken,
};

// ─── Reminders ────────────────────────────────────────────────
export const remindersApi = {
  list: (params?: Record<string, unknown>) =>
    api.get<PaginatedResponse<Reminder>>("/reminders/", { params }),

  upcoming: () => api.get<Reminder[]>("/reminders/upcoming/"),

  get: (id: string) => api.get<Reminder>(`/reminders/${id}/`),

  create: (data: CreateReminderInput) => api.post<Reminder>("/reminders/", data),

  update: (id: string, data: Partial<CreateReminderInput>) =>
    api.patch<Reminder>(`/reminders/${id}/`, data),

  delete: (id: string) => api.delete(`/reminders/${id}/`),

  generateAI: (id: string, params: { tone?: string; language?: string; recipient_name?: string }) =>
    api.post(`/reminders/${id}/generate-ai/`, params),
};

// ─── Contacts ─────────────────────────────────────────────────
export const contactsApi = {
  list: (params?: Record<string, unknown>) =>
    api.get<PaginatedResponse<Contact>>("/contacts/", { params }),

  get: (id: string) => api.get<Contact>(`/contacts/${id}/`),

  create: (data: Partial<Contact>) => api.post<Contact>("/contacts/", data),

  update: (id: string, data: Partial<Contact>) =>
    api.patch<Contact>(`/contacts/${id}/`, data),

  delete: (id: string) => api.delete(`/contacts/${id}/`),

  mailingLists: () => api.get<PaginatedResponse<MailingList>>("/contacts/mailing-lists/"),

  createMailingList: (data: Partial<MailingList>) =>
    api.post<MailingList>("/contacts/mailing-lists/", data),

  groups: () => api.get<PaginatedResponse<Group>>("/contacts/groups/"),

  createGroup: (data: { name: string; group_type_id?: string }) =>
    api.post<Group>("/contacts/groups/", data),
};

// ─── Organizations ────────────────────────────────────────────
export const orgsApi = {
  list: () => api.get<PaginatedResponse<Organization>>("/organizations/"),

  get: (id: string) => api.get<Organization>(`/organizations/${id}/`),

  create: (data: Partial<Organization>) => api.post<Organization>("/organizations/", data),

  update: (id: string, data: Partial<Organization>) =>
    api.patch<Organization>(`/organizations/${id}/`, data),

  members: (orgId: string) => api.get<OrgMember[]>(`/organizations/${orgId}/members/`),

  addMember: (orgId: string, data: Partial<OrgMember>) =>
    api.post<OrgMember>(`/organizations/${orgId}/members/`, data),

  broadcast: (orgId: string, data: { title: string; message: string; scheduled_at: string; channels: string[] }) =>
    api.post(`/organizations/${orgId}/broadcast/`, data),
};

// ─── Subscriptions ────────────────────────────────────────────
export const subscriptionsApi = {
  plans: () => api.get<Plan[]>("/subscriptions/plans/"),

  current: () => api.get<Subscription>("/subscriptions/current/"),

  payments: () => api.get<Payment[]>("/subscriptions/payments/"),

  createCheckout: (plan_type: string) =>
    api.post<{ checkout_url: string; session_id: string }>(
      "/subscriptions/checkout/", { plan_type }
    ),

  cancel: () => api.post("/subscriptions/cancel/"),

  portal: () => api.post<{ portal_url: string }>("/subscriptions/portal/"),
};

// ─── Automation ───────────────────────────────────────────────
export const automationApi = {
  bills: () => api.get<PaginatedResponse<Bill>>("/automation/bills/"),

  createBill: (data: Partial<Bill>) => api.post<Bill>("/automation/bills/", data),

  updateBill: (id: string, data: Partial<Bill>) =>
    api.patch<Bill>(`/automation/bills/${id}/`, data),

  deleteBill: (id: string) => api.delete(`/automation/bills/${id}/`),

  orders: () => api.get<PaginatedResponse<Order>>("/automation/orders/"),

  createOrder: (data: Partial<Order>) => api.post<Order>("/automation/orders/", data),

  updateOrder: (id: string, data: Partial<Order>) =>
    api.patch<Order>(`/automation/orders/${id}/`, data),

  summary: () => api.get("/automation/summary/"),
};

// ─── Feeds ────────────────────────────────────────────────────
export const feedsApi = {
  list: () => api.get<Feed[]>("/feeds/"),

  subscriptions: () => api.get("/feeds/subscriptions/"),

  toggle: (feed_type: string, filters?: Record<string, unknown>) =>
    api.post(`/feeds/subscribe/${feed_type}/`, { filters }),

  items: () => api.get<FeedItem[]>("/feeds/items/"),
};

// ─── Messages ─────────────────────────────────────────────────
export const messagesApi = {
  deliveries: (params?: Record<string, unknown>) =>
    api.get<PaginatedResponse<MessageDelivery>>("/messages/deliveries/", { params }),

  generateAI: (params: {
    event_type: string; tone: string; language: string;
    recipient_name?: string; context?: string; count?: number;
  }) => api.post<{ variants: string[]; language: string; tone: string }>(
    "/assistant/generate-message/", params
  ),
};

// ─── Assistant ────────────────────────────────────────────────
export const assistantApi = {
  chat: (data: {
    message: string;
    session_id?: string;
    execute_action?: boolean;
  }) => api.post<ChatResponse>("/assistant/chat/", data),

  executeAction: (intent: string, action_data: Record<string, unknown>) =>
    api.post("/assistant/execute/", { intent, action_data }),

  sessions: () => api.get<ConversationSession[]>("/assistant/sessions/"),

  session: (id: string) => api.get<ConversationSession>(`/assistant/sessions/${id}/`),

  deleteSession: (id: string) => api.delete(`/assistant/sessions/${id}/`),

  transcribeVoice: (audioBlob: Blob) => {
    const form = new FormData();
    form.append("audio", audioBlob, "voice.webm");
    return api.post<ChatResponse>("/assistant/voice/transcribe/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};
