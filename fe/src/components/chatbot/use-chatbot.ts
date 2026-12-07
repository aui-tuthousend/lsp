import { useEffect, useRef, useState } from "react";
import { getOrCreateChatSessionId, sendChatMessage } from "./chatbot.api";
import type { ChatbotConfig, ChatMessage } from "./chatbot.config";

function createMessageId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useChatbot(config: ChatbotConfig) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState("web_pending");
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      sender: "bot",
      text: config.welcomeMessage,
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSessionId(getOrCreateChatSessionId(config.source, config.company));
  }, [config.source, config.company]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }

      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener;
    }
  }, [isOpen]);

  async function sendMessage(rawText: String) {
    const text = rawText.trim();
    if (!text || isSending) return;

    setMessages((prev) => [
      ...prev,
      { id: createMessageId(), sender: "user", text },
    ]);
    setInput("");
    setIsSending(true);

    const result = await sendChatMessage({
      webhookUrl: config.webhookUrl,
      message: text,
      sessionId,
      source: config.source,
      company: config.company,
      timeoutMs: config.timeoutMs,
    });

    setMessages((prev) => [
      ...prev,
      {
        id: createMessageId(),
        sender: "bot",
        text: result.reply,
        isError: !result.ok,
      },
    ]);
    setIsSending(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return {
    isOpen,
    setIsOpen,
    isSending,
    input,
    setInput,
    messages,
    messagesEndRef,
    inputRef,
    sendMessage,
  };
}
