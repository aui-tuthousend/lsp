import { MessageCircle, Phone, Send, X } from "lucide-react";
import type { FormEvent } from "react";
import { cn } from "@/lib/utils";
import { type ChatbotConfig, resolveChatbotConfig } from "./chatbot.config";
import { MarkdownText } from "./markdown-text";
import { useChatbot } from "./use-chatbot";

type ChatbotWidgetProps = {
  overrides?: Partial<ChatbotConfig>;
};

export function ChatbotWidget({ overrides }: ChatbotWidgetProps) {
  const config = resolveChatbotConfig(overrides);
  const {
    isOpen,
    setIsOpen,
    isSending,
    input,
    setInput,
    messages,
    messagesEndRef,
    inputRef,
    sendMessage,
  } = useChatbot(config);

  const waText = encodeURIComponent(
    `Halo Admin (${config.title}), saya ingin bertanya.`,
  );
  const waLink = `https://wa.me/${config.waNumber}?text=${waText}`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="fixed right-6 bottom-6 z-50">
      {isOpen ? (
        <section
          role="dialog"
          aria-label={config.title}
          className="mb-3 flex h-[540px] max-h-[calc(100vh-115px)] w-[380px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 bg-gradient-to-br from-slate-900 to-slate-800 px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-xs font-bold">
                {config.avatar}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">{config.title}</h2>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-white/85">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                  Online • {config.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                title="Lanjut via WhatsApp"
                aria-label="Lanjut via WhatsApp"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 transition hover:bg-emerald-600"
              >
                <Phone className="h-5 w-5" />
              </a>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup Chat"
                aria-label="Tutup Chat"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 transition hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words",
                  msg.sender === "user"
                    ? "self-end rounded-br-sm bg-slate-900 text-white"
                    : msg.isError
                      ? "self-start rounded-bl-sm border border-amber-200 bg-amber-50 text-amber-950 shadow-xs"
                      : "self-start rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-xs",
                )}
              >
                <MarkdownText content={msg.text} />
              </div>
            ))}

            {isSending ? (
              <div className="flex items-center gap-1 self-start rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
              </div>
            ) : null}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Replies */}
          {config.quickReplies.length > 0 ? (
            <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {config.quickReplies.map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendMessage(label)}
                  className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition duration-300 hover:border-slate-900 hover:bg-slate-100 hover:text-950 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Input Form */}
          <form
            onSubmit={handleSubmit}
            className="flex gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={isSending}
              placeholder="Ketik pertanyaan Anda..."
              autoComplete="off"
              className="flex-1 min-h-11 rounded-xl border border-slate-200  bg-white px-3 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-300 disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Kirim Pesan"
              className="flex min-h-11 min-w-11 h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        </section>
      ) : null}

      {/* Launcher */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? "Tutup Chat Bantuan" : "Buka Chat Bantuan"}
          className="flex h-13 items-center gap-2.5 rounded-full bg-slate-900 px-5 text-white shadow-lg ring-1 ring-slate-950/10 transition hover:-translate-y-0.5 hover:bg-slate-800 cursor-pointer"
        >
          <MessageCircle className="h-5 w-5" />
          <span className="text-sm font-semibold">{config.launcherText}</span>
          <span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400 animate-pulse" />
        </button>
      </div>
    </div>
  );
}
