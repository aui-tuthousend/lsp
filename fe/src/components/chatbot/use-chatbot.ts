import { useCallback, useEffect, useRef, useState } from "react";
import {
  getOrCreateChatSessionId,
  loadStoredChatState,
  saveStoredChatState,
  sendChatMessage,
} from "./chatbot.api";
import {
  type ChatbotConfig,
  type ChatbotContextUpdate,
  type ChatMessage,
  resolveChatbotConfig,
} from "./chatbot.config";

function createMessageId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createWelcomeMessages(welcomeMessage: string): ChatMessage[] {
  return [{ id: "welcome", sender: "bot", text: welcomeMessage }];
}

export function useChatbot(overrides?: Partial<ChatbotConfig>) {
  const [config, setConfig] = useState<ChatbotConfig>(() =>
    resolveChatbotConfig(overrides),
  );
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState("ssr-session");
  const [limitReached, setLimitReached] = useState(false);
  const [lastQuestion, setLastQuestion] = useState("");
  const [aiReplyCount, setAiReplyCount] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  const [guestAiReplyCount, setGuestAiReplyCount] = useState(0);
  const [hydratedSource, setHydratedSource] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    createWelcomeMessages(resolveChatbotConfig(overrides).welcomeMessage),
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const configRef = useRef(config);
  const prevRoleRef = useRef(config.role.trim());
  const limitReachedRef = useRef(limitReached);
  const guestLimitReachedRef = useRef(guestLimitReached);
  const guestAiReplyCountRef = useRef(guestAiReplyCount);

  configRef.current = config;
  limitReachedRef.current = limitReached;
  guestLimitReachedRef.current = guestLimitReached;
  guestAiReplyCountRef.current = guestAiReplyCount;

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior });
    setShowScrollToBottom(false);
  }, []);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowScrollToBottom(distanceFromBottom > 72);
  }, []);

  // Clean chat for users login
  const resetSession = useCallback(() => {
    const current = configRef.current;
    if (!current.role.trim()) return;

    setLastQuestion("");
    setMessages(createWelcomeMessages(current.welcomeMessage));
  }, []);

  const applyContext = useCallback((nextCtx: ChatbotContextUpdate) => {
    const current = configRef.current;
    const updated = resolveChatbotConfig({
      ...current,
      ...nextCtx,
    });

    const prevRole = prevRoleRef.current;
    const incomingRole = (nextCtx.role ?? current.role).trim();

    setConfig(updated);

    // Login: open lock limit
    if (!prevRole && incomingRole) {
      if (limitReachedRef.current) {
        setLimitReached(false);
        setMessages((msgs) => [
          ...msgs,
          {
            id: createMessageId(),
            sender: "system",
            text: "Akses penuh akun aktif. Anda dapat melanjutkan percakapan tanpa batas.",
          },
        ]);
      }
    }

    // Logout: Back to limit guest
    if (prevRole && !incomingRole) {
      setLimitReached(guestLimitReachedRef.current);
      setAiReplyCount(guestAiReplyCountRef.current);
      setLastQuestion("");
      setMessages(createWelcomeMessages(updated.welcomeMessage));
    }

    prevRoleRef.current = incomingRole;
  }, []);

  // Hydrate sessionId daily & state from localStorage while mount
  useEffect(() => {
    const dailySessionId = getOrCreateChatSessionId(config.source);
    setSessionId(dailySessionId);

    const stored = loadStoredChatState(config.source);
    const isLoggedIn = Boolean(configRef.current.role.trim());

    if (stored && stored.messages.length > 0) {
      setMessages(stored.messages);
      setLastQuestion(stored.lastQuestion);
      setGuestLimitReached(stored.guestLimitReached);
      setGuestAiReplyCount(stored.guestAiReplyCount);
      setLimitReached(
        isLoggedIn ? false : stored.guestLimitReached || stored.limitReached,
      );
      setAiReplyCount(
        isLoggedIn ? stored.aiReplyCount : stored.guestAiReplyCount,
      );
    } else {
      setMessages(createWelcomeMessages(configRef.current.welcomeMessage));
      setLimitReached(false);
      setLastQuestion("");
      setAiReplyCount(0);
      setGuestLimitReached(false);
      setGuestAiReplyCount(0);
    }

    setHydratedSource(config.source);
  }, [config.source]);

  useEffect(() => {
    if (hydratedSource !== config.source) return;
    saveStoredChatState(config.source, {
      messages,
      limitReached,
      lastQuestion,
      aiReplyCount,
      guestLimitReached,
      guestAiReplyCount,
    });
  }, [
    hydratedSource,
    config.source,
    messages,
    limitReached,
    lastQuestion,
    aiReplyCount,
    guestLimitReached,
    guestAiReplyCount,
  ]);

  useEffect(() => {
    if (
      overrides?.role === undefined &&
      overrides?.company === undefined &&
      overrides?.source === undefined &&
      overrides?.botName === undefined &&
      overrides?.themeColor === undefined
    ) {
      return;
    }
    applyContext({
      role: overrides.role,
      company: overrides.company,
      source: overrides.source,
      botName: overrides.botName,
      themeColor: overrides.themeColor,
    });
  }, [
    overrides?.role,
    overrides?.company,
    overrides?.source,
    overrides?.botName,
    overrides?.themeColor,
    applyContext,
  ]);

  // Ekspos window.AlumadaChatWidget
  useEffect(() => {
    if (typeof window === "undefined") return;

    window.AlumadaChatWidget = {
      init: (nextConfig) => {
        if (nextConfig) {
          setConfig((prev) => resolveChatbotConfig({ ...prev, ...nextConfig }));
        }
      },
      setContext: applyContext,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      resetSession,
    };
  }, [applyContext, resetSession]);

  // Auto-scroll to button
  useEffect(() => {
    if (!isOpen) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 140 || isSending) {
      scrollToBottom("smooth");
    }
  }, [messages, isSending, isOpen, scrollToBottom]);

  // Fokus input & tutup dengan Escape
  useEffect(() => {
    if (!isOpen) return;
    if (!limitReached) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, limitReached]);

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || isSending || limitReached) return;

    // Check daily id
    const activeSessionId = getOrCreateChatSessionId(config.source);
    if (activeSessionId !== sessionId) {
      setSessionId(activeSessionId);
    }

    const isGuest = !config.role.trim();

    setLastQuestion(text);
    setMessages((prev) => [
      ...prev,
      { id: createMessageId(), sender: "user", text },
    ]);
    setInput("");
    setIsSending(true);

    const result = await sendChatMessage({
      webhookUrl: config.webhookUrl,
      sessionId: activeSessionId,
      message: text,
      source: config.source,
      company: config.company,
      role: config.role,
      timeoutMs: config.timeoutMs,
    });

    if (typeof result.aiReplyCount === "number") {
      setAiReplyCount(result.aiReplyCount);
      if (isGuest) setGuestAiReplyCount(result.aiReplyCount);
    } else if (result.ok && !result.limitReached) {
      setAiReplyCount((count) => count + 1);
      if (isGuest) setGuestAiReplyCount((count) => count + 1);
    }

    if (result.limitReached) {
      setLimitReached(true);
      if (isGuest) setGuestLimitReached(true);
      if (result.lastQuestion) setLastQuestion(result.lastQuestion);
    }

    setMessages((prev) => [
      ...prev,
      {
        id: createMessageId(),
        sender: "bot",
        text: result.reply,
        escalated: result.escalated,
        isError: !result.ok,
        retryText: !result.ok ? text : undefined,
      },
    ]);

    setIsSending(false);
    if (!result.limitReached) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }

  function retryMessage(retryText: string) {
    if (isSending || limitReached) return;
    void sendMessage(retryText);
  }

  return {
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
  };
}
