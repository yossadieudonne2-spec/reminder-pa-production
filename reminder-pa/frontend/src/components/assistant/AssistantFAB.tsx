"use client";
import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth";
import { assistantApi } from "@/lib/api";

interface QuickMsg { role: "user" | "assistant"; text: string; }

export function AssistantFAB() {
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<QuickMsg[]>([
    { role: "assistant", text: "Bonjour ! Que souhaitez-vous faire ? 👋" },
  ]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const recogRef = useRef<SpeechRecognition | null>(null);

  const chatMutation = useMutation({
    mutationFn: (msg: string) =>
      assistantApi.chat({ message: msg, session_id: sessionId || undefined }),
    onMutate: () => setIsTyping(true),
    onSuccess: (res) => {
      if (!sessionId) setSessionId(res.data.session_id);
      setMessages(prev => [...prev, { role: "assistant", text: res.data.message }]);
      // Auto-execute non-destructive actions
      if (res.data.action?.type && !res.data.action.requires_confirmation) {
        assistantApi.executeAction(res.data.intent, res.data.action.data).catch(() => {});
      }
    },
    onSettled: () => setIsTyping(false),
  });

  const send = (text?: string) => {
    const msg = (text || input).trim();
    if (!msg) return;
    setInput("");
    setMessages(prev => [...prev, { role: "user", text: msg }]);
    chatMutation.mutate(msg);
  };

  const toggleMic = () => {
    if (isListening) {
      recogRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SR = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      // Demo simulation
      const demo = ["Rappelle-moi la réunion demain à 14h", "Montre mes rappels"][Math.floor(Math.random() * 2)];
      let i = 0;
      setIsListening(true);
      const iv = setInterval(() => {
        setInput(demo.slice(0, ++i));
        if (i >= demo.length) { clearInterval(iv); setIsListening(false); setTimeout(() => send(demo), 300); }
      }, 40);
      return;
    }
    const r = new SR();
    r.lang = "fr-FR";
    r.onresult = (e: SpeechRecognitionEvent) => {
      const t = Array.from(e.results).map(x => x[0].transcript).join("");
      setInput(t);
      if (e.results[e.results.length - 1].isFinal) {
        setIsListening(false);
        setTimeout(() => send(t), 200);
      }
    };
    r.onerror = () => setIsListening(false);
    r.start();
    recogRef.current = r;
    setIsListening(true);
  };

  if (!user?.is_premium) return null;

  return (
    <>
      {/* Popup */}
      {open && (
        <div className="fixed bottom-24 right-7 z-[150] w-80 rounded-2xl overflow-hidden border animate-fade-up"
          style={{ background: "var(--navy-mid)", borderColor: "var(--glass-border)", boxShadow: "0 8px 40px rgba(0,0,0,0.5)" }}>
          {/* Header */}
          <div className="flex items-center gap-2.5 px-4 py-3 border-b"
            style={{ borderColor: "var(--glass-border)" }}>
            <div className="w-2 h-2 rounded-full bg-emerald-400" style={{ boxShadow: "0 0 5px #10b981" }} />
            <span className="font-display font-bold text-sm flex-1">Assistant PA</span>
            <button onClick={() => setOpen(false)} className="text-slate-500 hover:text-white text-lg transition-colors">✕</button>
          </div>

          {/* Messages */}
          <div className="h-52 overflow-y-auto p-4 flex flex-col gap-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                  m.role === "user"
                    ? "bg-gradient-to-br from-violet-600 to-pink-500"
                    : "bg-gradient-to-br from-blue-600 to-cyan-400"
                }`}>
                  {m.role === "user" ? user.first_name[0] : "PA"}
                </div>
                <div className={`text-xs leading-relaxed rounded-xl px-3 py-2 max-w-[80%] ${
                  m.role === "user" ? "chat-bubble-user" : "chat-bubble-assistant"
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex gap-2">
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-600 to-cyan-400 flex items-center justify-center text-[10px] font-bold">PA</div>
                <div className="chat-bubble-assistant flex items-center gap-1">
                  <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="px-3 py-2.5 border-t flex gap-2"
            style={{ borderColor: "var(--glass-border)", background: "rgba(0,0,0,0.2)" }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && send()}
              placeholder="Tapez une commande…"
              className="form-input py-2 text-xs flex-1"
            />
            <button onClick={toggleMic}
              className={`w-9 h-9 rounded-lg flex items-center justify-center text-base flex-shrink-0 border transition-all ${
                isListening ? "bg-red-500/20 border-red-500" : "bg-white/5 border-white/10 hover:bg-white/10"
              }`}>
              {isListening ? "⏹️" : "🎙️"}
            </button>
            <button onClick={() => send()} disabled={!input.trim()}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-sm flex-shrink-0 text-white disabled:opacity-30 transition-opacity"
              style={{ background: "linear-gradient(135deg,#2563eb,#06b6d4)" }}>
              ➤
            </button>
          </div>
        </div>
      )}

      {/* FAB button */}
      <button
        onClick={() => setOpen(o => !o)}
        className="fixed bottom-7 right-7 z-[150] w-14 h-14 rounded-full text-2xl flex items-center justify-center
                   text-white border-none cursor-pointer transition-all hover:-translate-y-1"
        style={{
          background: "linear-gradient(135deg,#2563eb,#06b6d4)",
          boxShadow: "0 4px 20px rgba(37,99,235,0.5)",
          animation: "fabPulse 2.5s ease-in-out infinite",
        }}
      >
        {open ? "✕" : "🤖"}
      </button>

      <style>{`
        @keyframes fabPulse {
          0%,100% { box-shadow: 0 4px 20px rgba(37,99,235,0.5), 0 0 0 0 rgba(6,182,212,0.4); }
          50% { box-shadow: 0 4px 20px rgba(37,99,235,0.5), 0 0 0 10px rgba(6,182,212,0); }
        }
      `}</style>
    </>
  );
}
