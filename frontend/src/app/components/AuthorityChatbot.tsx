import { useEffect, useRef, useState } from "react";
import type { User } from "../types/domain";
import { apiRequest } from "../utils/api";

type Message = { role: "user" | "assistant"; content: string };

const QUICK_PROMPTS = [
  "How do I escalate a case to investigation?",
  "What's the fine issuance process?",
  "When should I reject a report?",
  "How does the trust score work?",
];

type Props = { user: User };

export function AuthorityChatbot({ user }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Welcome message on first open
  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([
        {
          role: "assistant",
          content: `Hello Officer ${user.name?.split(" ")[0] || ""}! 🛡️ I'm **SentinelOps**, your enforcement assistant. I can help you with report review criteria, case escalation, task management, and enforcement procedures. How can I assist you today?`
        }
      ]);
    }
  }, [open]);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = { role: "user", content: trimmed };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const { reply } = await apiRequest<{ reply: string }>("/chat/authority", {
        method: "POST",
        body: JSON.stringify({ messages: updated })
      });
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  return (
    <>
      {/* Floating toggle button */}
      <button
        className={`chatbot-fab authority-fab ${open ? "chatbot-fab-open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title="SentinelOps Assistant"
        type="button"
        aria-label="Open enforcement assistant chat"
      >
        {open ? "✕" : "🛡️"}
        {!open && <span className="chatbot-fab-label">Ops Help</span>}
      </button>

      {/* Chat window */}
      {open && (
        <div className="chatbot-window authority-window">
          <div className="chatbot-header authority-header">
            <div className="chatbot-header-info">
              <span className="chatbot-avatar">🛡️</span>
              <div>
                <div className="chatbot-name">SentinelOps</div>
                <div className="chatbot-role-tag">Authority Operations Assistant</div>
              </div>
            </div>
            <button className="chatbot-close-btn" onClick={() => setOpen(false)} type="button">✕</button>
          </div>

          <div className="chatbot-messages">
            {messages.map((msg, i) => (
              <div key={i} className={`chatbot-bubble ${msg.role === "user" ? "bubble-user authority-user" : "bubble-bot"}`}>
                {msg.role === "assistant" && <span className="bubble-avatar">🛡️</span>}
                <div className="bubble-text" dangerouslySetInnerHTML={{ __html: msg.content.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br/>") }} />
              </div>
            ))}
            {loading && (
              <div className="chatbot-bubble bubble-bot">
                <span className="bubble-avatar">🛡️</span>
                <div className="bubble-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}
            {error && <p className="chatbot-error">⚠️ {error}</p>}
            <div ref={bottomRef} />
          </div>

          {/* Quick prompt chips – shown only at the start */}
          {messages.length <= 1 && (
            <div className="chatbot-quick-prompts">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  className="chatbot-chip authority-chip"
                  type="button"
                  onClick={() => send(q)}
                  disabled={loading}
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="chatbot-input-row">
            <textarea
              ref={inputRef}
              className="chatbot-input"
              rows={1}
              placeholder="Ask about cases, tasks, enforcement…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={loading}
            />
            <button
              className="chatbot-send-btn authority-send"
              type="button"
              onClick={() => send(input)}
              disabled={loading || !input.trim()}
            >
              ➤
            </button>
          </div>
        </div>
      )}
    </>
  );
}
