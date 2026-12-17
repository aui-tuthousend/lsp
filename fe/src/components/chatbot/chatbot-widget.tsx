import {
  ArrowUp,
  ChevronDown,
  Headset,
  MessageCircle,
  Phone,
  RotateCcw,
  SquarePen,
} from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { cn } from "@/lib/utils";
import { buildWhatsAppUrl } from "./chatbot.api";
import type { ChatbotConfig } from "./chatbot.config";
import { MarkdownText } from "./markdown-text";
import { useChatbot } from "./use-chatbot";

type ChatbotWidgetProps = {
  overrides?: Partial<ChatbotConfig>;
};

export function ChatbotWidget({ overrides }: ChatbotWidgetProps) {
  const {
    config,
    isOpen,
    setIsOpen,
    isSending,
    input,
    setInput,
    messages,
    limitReached,
    lastQuestion,
    aiReplyCount,
    showScrollToBottom,
    scrollContainerRef,
    inputRef,
    handleScroll,
    scrollToBottom,
    sendMessage,
    retryMessage,
    resetSession,
  } = useChatbot(overrides);

  const isLoggedIn = Boolean(config.role.trim());
  const showHeaderWa = isLoggedIn || limitReached;
  const accentColor = config.themeColor || "#0f172a";

  const waUrl = buildWhatsAppUrl({
    whatsappNumber: config.whatsappNumber,
    source: config.source,
    lastQuestion,
    botName: config.title,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  function WhatsAppOutlineIcon({
    className = "w-5 h-5",
  }: {
    className?: string;
  }) {
    return (
      <svg
        xmlns="http://w3.org"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
        <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
      </svg>
    );
  }

  return (
    <div
      id="alumada-chatbot-root"
      style={{ "--chatbot-accent": accentColor } as CSSProperties}
      className="fixed right-3 bottom-3 z-50 sm:right-5 sm:bottom-5"
    >
      {isOpen ? (
        <section
          role="dialog"
          aria-label={config.title}
          className="mb-2.5 flex h-[min(510px,calc(100dvh-144px))] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] sm:h-[min(540px,calc(100dvh-156px))]"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-[linear-gradient(135deg,var(--chatbot-accent)_0%,color-mix(in_srgb,var(--chatbot-accent)_78%,#1e293b)_100%)] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[11px] font-bold tracking-tight text-white ring-1 ring-white/15">
                {config.avatar}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-sm font-semibold text-white">
                    {config.title}
                  </h2>
                  <span
                    title="Online"
                    className="h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                  />
                </div>
                <p className="truncate text-[12px] text-slate-300">
                  {isLoggedIn
                    ? `${config.subtitle} • ${config.role}`
                    : !limitReached && aiReplyCount > 0
                      ? `${config.subtitle} • Sisa chat ${Math.max(0, config.guestLimit - aiReplyCount)}/${config.guestLimit}`
                      : config.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {showHeaderWa ? (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Hubungi Admin via WhatsApp"
                  aria-label="Hubungi Admin via WhatsApp"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-emerald-300 transition hover:bg-emerald-500/40 hover:text-emerald-200"
                >
                  <Phone className="h-4 w-4" />
                </a>
              ) : null}

              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={resetSession}
                  title="Percakapan baru"
                  aria-label="Percakapan baru"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition hover:bg-white/15 hover:text-white"
                >
                  <SquarePen className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup chat"
                aria-label="Tutup chat"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Messages Container */}
          <div className="relative flex-1 overflow-hidden bg-slate-50/70">
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex h-full flex-col gap-3 overflow-y-auto px-4 py-4"
            >
              {messages.map((msg) => {
                if (msg.sender === "system") {
                  return (
                    <div
                      key={msg.id}
                      className="mx-auto max-w-[92%] rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-center text-[13px] font-medium text-emerald-800"
                    >
                      {msg.text}
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex max-w-[86%] flex-col gap-2",
                      msg.sender === "user" ? "self-end" : "self-start",
                    )}
                  >
                    {msg.escalated ? (
                      <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                        <Headset className="h-3 w-3" />
                        Dieskalasikan ke Tim Admin
                      </div>
                    ) : null}

                    <div
                      className={cn(
                        "rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words",
                        msg.sender === "user"
                          ? "rounded-br-sm bg-[var(--chatbot-accent)] text-white shadow-xs"
                          : msg.isError
                            ? "rounded-bl-sm border border-rose-200 bg-rose-50/80 text-rose-950"
                            : "rounded-bl-sm border border-slate-200/90 bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
                      )}
                    >
                      <MarkdownText content={msg.text} />

                      {msg.isError && msg.retryText ? (
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() => retryMessage(msg.retryText!)}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-800 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Coba Lagi
                        </button>
                      ) : null}

                      {msg.escalated ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-11 min-w-11 mt-2.5 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                        >
                          <WhatsAppOutlineIcon className="w-6 h-6 text-[#25D366]" />
                          <span className="text-white">
                            Hubungi via WhatsApp
                          </span>
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {isSending ? (
                <div className="flex w-fit items-center gap-1.5 self-start rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                </div>
              ) : null}
            </div>

            {/* Tombol Scroll ke Bawah */}
            {showScrollToBottom ? (
              <button
                type="button"
                onClick={() => scrollToBottom("smooth")}
                title="Ke pesan terbaru"
                aria-label="Ke pesan terbaru"
                className="absolute bottom-3 left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50 hover:text-slate-950"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {/* Quick Replies (hanya jika belum limit) */}
          {!limitReached && config.quickReplies.length > 0 ? (
            <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {config.quickReplies.map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendMessage(label)}
                  className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Footer: CTA WhatsApp saat limit tercapai atau Input Bar */}
          <div className="border-t border-slate-200/80 bg-white px-3.5 pt-2.5 pb-3">
            {limitReached ? (
              <div className="mb-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3">
                <p className="mb-2 text-[13px] font-medium text-emerald-950">
                  Batas percakapan tamu tercapai. Lanjutkan langsung dengan Tim
                  Admin kami:
                </p>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
                >
                  <WhatsAppOutlineIcon className="w-6 h-6 text-white" />
                  <span className="text-white">
                    Lanjutkan Chat via WhatsApp Admin
                  </span>
                </a>
              </div>
            ) : null}

            <form
              onSubmit={handleSubmit}
              className={cn(
                "flex items-center gap-2 rounded-2xl border bg-slate-50/70 p-1.5 pl-3.5 transition",
                limitReached
                  ? "border-slate-200 opacity-60"
                  : "border-slate-200 focus-within:border-slate-400 focus-within:bg-white",
              )}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                disabled={isSending || limitReached}
                placeholder={
                  limitReached
                    ? "Sesi tamu berakhir. Silakan lanjut via WhatsApp."
                    : "Ketik pesan Anda..."
                }
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={isSending || limitReached || !input.trim()}
                aria-label="Kirim Pesan"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--chatbot-accent)] text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-1.5 text-center text-[10.5px] text-slate-400">
              AI dapat membuat kesalahan. Periksa kembali informasi penting.
            </p>
          </div>
        </section>
      ) : null}

      {/* Launcher Button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? "Tutup Chat Bantuan" : "Buka Chat Bantuan"}
          className="flex h-12 cursor-pointer items-center gap-2.5 rounded-full bg-[var(--chatbot-accent)] px-4.5 text-white shadow-lg ring-1 ring-black/10 transition hover:-translate-y-0.5 hover:opacity-95 sm:h-13 sm:px-5"
        >
          {isOpen ? (
            <ChevronDown className="h-5 w-5" />
          ) : (
            <MessageCircle className="h-5 w-5" />
          )}
          <span className="text-sm font-semibold">{config.launcherText}</span>
          <span className="h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-white/80 animate-pulse" />
        </button>
      </div>
    </div>
  );
}
