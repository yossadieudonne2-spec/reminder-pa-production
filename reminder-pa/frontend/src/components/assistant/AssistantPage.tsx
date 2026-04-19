"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthStore } from "@/store/auth";
import { assistantApi } from "@/lib/api";
import type { ChatMessage, AssistantAction } from "@/types";

// ─── Demo voice commands (shown when Web Speech API unavailable) ──
const DEMO_COMMANDS = [
  "Rappelle-moi l'anniversaire de Sophie le 15 avril",
  "Programme le paiement EDF de 85 euros le 1er avril",
  "Envoie un message d'anniversaire à Pierre",
  "Montre mes rappels de cette semaine",
  "Commande un bouquet de fleurs pour la fête des mères",
  "Programme un appel vocal pour maman demain matin",
];

const EXAMPLE_COMMANDS = [
  { icon: "🎂", text: "Rappelle-moi l'anniversaire de Marie le 22 mars" },
  { icon: "📅", text: "Crée un rappel réunion demain à 14h pour toute l'équipe" },
  { icon: "💳", text: "Programme le paiement EDF de 85€ pour le 1er avril" },
  { icon: "🛒", text: "Commande un bouquet de fleurs pour la fête des mères" },
  { icon: "✉️", text: "Envoie un message d'anniversaire formel à Thomas" },
  { icon: "📋", text: "Montre-moi mes rappels de cette semaine" },
  { icon: "🔄", text: "Active un rappel gym tous les lundis à 7h" },
  { icon: "📞", text: "Programme un appel vocal pour maman demain matin" },
];

// ─── Message bubble ──────────────────────────────────────────
function MessageBubble({
  msg, onConfirm,
}: {
  msg: ChatMessage & { action?: AssistantAction; action_result?: Record<string, unknown>; confirmed?: boolean };
  onConfirm?: (action: AssistantAction) => void;
}) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : ""} animate-fade-up`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
        isUser
          ? "bg-gradient-to-br from-violet-600 to-pink-500"
          : "bg-gradient-to-br from-blue-600 to-cyan-400"
      }`}>
        {isUser ? "JD" : "PA"}
      </div>
      <div className={`max-w-[78%] ${isUser ? "items-end" : "items-start"} flex flex-col`}>
        <div className={isUser ? "chat-bubble-user" : "chat-bubble-assistant"}
          dangerouslySetInnerHTML={{ __html: msg.content.replace(/\n/g, "<br/>") }} />
        {/* Action card */}
        {!isUser && msg.action && msg.action.type && (
          <div className="mt-2 rounded-xl p-3 w-full border"
            style={{
              background: "linear-gradient(135deg,rgba(16,185,129,0.08),rgba(6,182,212,0.04))",
              borderColor: "rgba(16,185,129,0.3)",
            }}>
            <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wide mb-2">
              {msg.action.type}
            </div>
            {Object.entries(msg.action.data || {}).slice(0, 4).map(([k, v]) => (
              <div key={k} className="text-xs text-slate-300 py-0.5">
                • <span className="text-slate-400">{k}:</span> {String(v)}
              </div>
            ))}
            {msg.action.requires_confirmation && !msg.confirmed && (
              <div className="flex gap-2 mt-3">
                <button onClick={() => onConfirm?.(msg.action!)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-400 transition-colors">
                  ✅ Confirmer
                </button>
                <button className="px-3 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs border border-white/10 hover:bg-white/15 transition-colors">
                  ✕ Annuler
                </button>
              </div>
            )}
            {msg.confirmed && (
              <div className="mt-2 text-xs text-emerald-400 font-semibold">✅ Action exécutée !</div>
            )}
          </div>
        )}
        <div className="text-[10px] text-slate-600 mt-1 px-1">
          {new Date(msg.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>
    </div>
  );
}

// ─── Typing indicator ────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-gradient-to-br from-blue-600 to-cyan-400">
        PA
      </div>
      <div className="chat-bubble-assistant flex items-center gap-1">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </div>
    </div>
  );
}

// ─── Voice button ────────────────────────────────────────────
function VoiceButton({
  isListening, onToggle, large = false,
}: {
  isListening: boolean; onToggle: () => void; large?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`relative flex items-center justify-center rounded-full border-2 transition-all ${
        isListening
          ? "border-red-500 bg-red-500/20"
          : "border-blue-500/50 bg-white/5 hover:bg-white/10"
      } ${large ? "w-20 h-20 text-3xl" : "w-11 h-11 text-lg"}`}
    >
      {large && isListening && (
        <div className="absolute inset-[-10px] rounded-full border-2 border-red-500/40 animate-ping" />
      )}
      {isListening ? "⏹️" : "🎙️"}
    </button>
  );
}

// ════════════════════════════════════════════════════
// MAIN ASSISTANT PAGE
// ════════════════════════════════════════════════════
export default function AssistantPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<(ChatMessage & { action?: AssistantAction; confirmed?: boolean })[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Bonjour ${user?.first_name} ! 👋 Je suis votre Assistant PA. Je peux créer des rappels, programmer des paiements, envoyer des messages, gérer vos contacts et bien plus encore — en langage naturel ou par commande vocale.<br><br>Que puis-je faire pour vous aujourd'hui ?`,
      intent: "",
      action_taken: "",
      action_data: {},
      created_at: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [recentActions, setRecentActions] = useState([
    { icon: "✅", text: "Rappel créé — Anniversaire Pierre" },
    { icon: "✅", text: "SMS envoyé — Réunion équipe" },
    { icon: "⏳", text: "Paiement EDF programmé — 01/04" },
  ]);
  const [activeMediaRecorder, setActiveMediaRecorder] = useState<MediaRecorder | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // ─── Chat mutation ─────────────────────────────
  const chatMutation = useMutation({
    mutationFn: (data: { message: string; session_id?: string }) =>
      assistantApi.chat({ ...data, execute_action: false }),
    onSuccess: (res) => {
      const { data } = res;
      if (!sessionId) setSessionId(data.session_id);
      setMessages(prev => [
        ...prev,
        {
          id: data.message_id,
          role: "assistant",
          content: data.message,
          intent: data.intent,
          action_taken: data.action?.type || "",
          action_data: data.action_data || {},
          action: data.action?.type ? data.action : undefined,
          created_at: new Date().toISOString(),
        },
      ]);
    },
    onError: () => {
      toast.error("Erreur du service IA.");
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        content: "Désolé, une erreur est survenue. Réessayez dans quelques instants.",
        intent: "error",
        action_taken: "",
        action_data: {},
        created_at: new Date().toISOString(),
      }]);
    },
    onSettled: () => setIsTyping(false),
  });

  const executeMutation = useMutation({
    mutationFn: ({ intent, data }: { intent: string; data: Record<string, unknown> }) =>
      assistantApi.executeAction(intent, data),
    onSuccess: (_, variables) => {
      toast.success("Action exécutée avec succès !");
      setRecentActions(prev => [{ icon: "✅", text: `Action: ${variables.intent}` }, ...prev.slice(0, 4)]);
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
    onError: () => toast.error("Erreur lors de l'exécution."),
  });

  const sendMessage = useCallback((text?: string) => {
    const msg = (text || input).trim();
    if (!msg) return;
    setInput("");
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      role: "user",
      content: msg,
      intent: "",
      action_taken: "",
      action_data: {},
      created_at: new Date().toISOString(),
    }]);
    setIsTyping(true);
    chatMutation.mutate({ message: msg, session_id: sessionId || undefined });
  }, [input, sessionId, chatMutation]);

  const handleConfirm = (action: AssistantAction, msgId: string) => {
    executeMutation.mutate({ intent: action.type, data: action.data });
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, confirmed: true } : m));
  };

  // ─── Voice ──────────────────────────────────────
  const startVoice = () => {
    const SR = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR) {
      const r = new SR();
      r.lang = user?.language === "en" ? "en-US" : user?.language === "es" ? "es-ES" : "fr-FR";
      r.continuous = false;
      r.interimResults = true;
      r.onresult = (e: SpeechRecognitionEvent) => {
        const text = Array.from(e.results).map((r) => r[0].transcript).join("");
        setTranscript(text);
        setInput(text);
        if (e.results[e.results.length - 1].isFinal) {
          stopVoice();
          setTimeout(() => sendMessage(text), 300);
        }
      };
      r.onerror = () => simulateVoice();
      r.start();
      recognitionRef.current = r;
      setIsListening(true);
    } else {
      simulateVoice();
    }
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
    setTranscript("");
  };

  const toggleVoice = () => {
    if (isListening) stopVoice();
    else startVoice();
  };

  const simulateVoice = () => {
    const demo = DEMO_COMMANDS[Math.floor(Math.random() * DEMO_COMMANDS.length)];
    setIsListening(true);
    let i = 0;
    const interval = setInterval(() => {
      const partial = demo.slice(0, ++i);
      setTranscript(partial);
      setInput(partial);
      if (i >= demo.length) {
        clearInterval(interval);
        setIsListening(false);
        setTranscript("");
        setTimeout(() => sendMessage(demo), 400);
      }
    }, 35);
  };

  // ─── Voice transcription via Whisper ────────────
  const startWhisperRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        try {
          const { data } = await assistantApi.transcribeVoice(blob);
          setMessages(prev => [...prev, {
            id: data.message_id,
            role: "assistant",
            content: data.message,
            intent: data.intent,
            action_taken: "",
            action_data: {},
            action: data.action?.type ? data.action : undefined,
            created_at: new Date().toISOString(),
          }]);
        } catch { toast.error("Erreur de transcription."); }
        stream.getTracks().forEach(t => t.stop());
        setActiveMediaRecorder(null);
        setIsListening(false);
      };
      mr.start();
      setActiveMediaRecorder(mr);
      setIsListening(true);
    } catch {
      // Fallback to Web Speech API
      startVoice();
    }
  };

  if (!user?.is_premium) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="card p-10 text-center max-w-md animate-fade-up">
          <div className="text-6xl mb-4">🔒</div>
          <h2 className="font-display font-bold text-xl mb-3">Fonctionnalité Premium</h2>
          <p className="text-slate-400 text-sm mb-6 leading-relaxed">
            L'Assistant PA avec chat IA et commandes vocales est réservé aux abonnés Premium et Organisation.
          </p>
          <a href="/subscription" className="btn-primary justify-center">
            ✨ Voir les plans
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-3">
            🤖 Assistant PA
            <span className="badge-premium text-xs">PREMIUM</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Donnez des instructions en langage naturel ou par voix — Reminder agit pour vous
          </p>
        </div>
        <button className="btn-ghost text-xs" onClick={() => {
          setMessages([{
            id: "welcome",
            role: "assistant",
            content: "Conversation effacée. Comment puis-je vous aider ? 😊",
            intent: "",
            action_taken: "",
            action_data: {},
            created_at: new Date().toISOString(),
          }]);
          setSessionId(null);
        }}>
          🗑️ Effacer
        </button>
      </div>

      {/* Example commands */}
      <div className="card p-4 mb-5">
        <div className="font-display font-bold text-sm mb-3">💡 Exemples de commandes</div>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_COMMANDS.map((cmd, i) => (
            <button key={i}
              className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-white/5 text-slate-300
                         hover:bg-blue-500/20 hover:border-blue-500 hover:text-white transition-all"
              onClick={() => { setInput(cmd.text); textareaRef.current?.focus(); }}>
              {cmd.icon} {cmd.text}
            </button>
          ))}
        </div>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-[1fr_300px] gap-5">
        {/* Chat window */}
        <div className="card overflow-hidden flex flex-col" style={{ height: "540px" }}>
          {/* Header */}
          <div className="px-5 py-3.5 border-b flex items-center gap-2.5"
            style={{ borderColor: "var(--glass-border)" }}>
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" style={{ boxShadow: "0 0 6px #10b981" }} />
            <span className="text-sm font-semibold">Reminder PA — en ligne</span>
            <span className="ml-auto text-[10px] text-slate-600">Modèle: PA-v2 · Multilingue</span>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {messages.map(msg => (
              <MessageBubble
                key={msg.id}
                msg={msg}
                onConfirm={(action) => handleConfirm(action, msg.id)}
              />
            ))}
            {isTyping && <TypingIndicator />}
            <div ref={messagesEndRef} />
          </div>

          {/* Input area */}
          <div className="px-4 py-3 border-t" style={{
            borderColor: "var(--glass-border)", background: "rgba(0,0,0,0.2)"
          }}>
            <div className="flex gap-2 items-end">
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
                  }}
                  rows={2}
                  placeholder="Tapez une commande… ex: Crée un rappel anniversaire pour Marie le 25 mars"
                  className="form-input pr-10 resize-none leading-relaxed"
                  style={{ minHeight: "52px", maxHeight: "120px" }}
                />
                <button onClick={() => sendMessage()}
                  disabled={chatMutation.isPending || !input.trim()}
                  className="absolute right-2 bottom-2 w-7 h-7 rounded-lg flex items-center justify-center text-sm
                             text-white transition-all disabled:opacity-30"
                  style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>
                  ➤
                </button>
              </div>
              <VoiceButton isListening={isListening} onToggle={toggleVoice} />
            </div>
            {(isListening || transcript) && (
              <div className="mt-2 flex items-center gap-2 text-xs text-cyan-400">
                <span className="voice-wave" />
                <span className="voice-wave" />
                <span className="voice-wave" />
                <span className="italic">{transcript || "En écoute…"}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right panel */}
        <div className="flex flex-col gap-4">
          {/* Voice mode */}
          <div className="card p-5">
            <div className="font-display font-bold text-sm mb-4">🎙️ Commande vocale</div>
            <div className="flex flex-col items-center py-4 gap-3">
              <VoiceButton isListening={isListening} onToggle={toggleVoice} large />
              <div className={`text-xs font-medium ${isListening ? "text-red-400" : "text-slate-400"}`}>
                {isListening ? "En écoute… parlez maintenant" : "Appuyer pour parler"}
              </div>
              {transcript && (
                <div className="text-xs text-cyan-400 text-center italic">« {transcript} »</div>
              )}
            </div>
            <div className="text-[10px] text-slate-600 text-center">
              🔒 Fonctionnalité Premium uniquement
            </div>
          </div>

          {/* Recent actions */}
          <div className="card p-4">
            <div className="font-display font-bold text-sm mb-3">⚡ Actions récentes</div>
            <div className="space-y-2">
              {recentActions.map((a, i) => (
                <div key={i} className="flex items-center gap-2 p-2 rounded-lg text-xs"
                  style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(16,185,129,0.2)" }}>
                  <span>{a.icon}</span>
                  <span className="text-slate-300">{a.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Capabilities */}
          <div className="card p-4">
            <div className="font-display font-bold text-sm mb-3">🧠 Capacités PA</div>
            <div className="space-y-1.5">
              {[
                "⏰ Créer / modifier des rappels",
                "✉️ Générer et envoyer des messages IA",
                "💳 Programmer des paiements auto",
                "🛒 Commander des produits / cadeaux",
                "👥 Gérer contacts et groupes",
                "📅 Consulter le calendrier",
                "📞 Programmer des appels vocaux",
                "📊 Afficher stats et historique",
              ].map((cap, i) => (
                <div key={i} className="text-xs text-slate-400 px-2 py-1 rounded bg-white/5">{cap}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
