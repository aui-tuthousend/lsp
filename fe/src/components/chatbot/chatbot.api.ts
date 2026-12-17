import type { ChatMessage } from "./chatbot.config";

export type SendChatPayload = {
  webhookUrl: string;
  sessionId: string;
  message: string;
  source: string;
  company: string;
  role: string;
  timeoutMs: number;
};

export type ChatReplyResult = {
  ok: boolean;
  reply: string;
  escalated: boolean;
  limitReached: boolean;
  aiReplyCount?: number;
  lastQuestion?: string;
};

export type StoredChatState = {
  date: string;
  messages: ChatMessage[];
  limitReached: boolean;
  lastQuestion: string;
  aiReplyCount: number;
  guestLimitReached: boolean;
  guestAiReplyCount: number;
};

type StoredSessionRecord = {
  id: string;
  date: string;
};

const FALLBACK_MESSAGES = {
  missingConfig:
    "Layanan asisten AI belum dikonfigurasi. Silakan coba lagi nanti.",
  timeout:
    "Waktu tunggu ke server AI habis karena antrean sedang padat. Silakan tekan **Coba Lagi**.",
  network:
    "Gagal terhubung ke server AI. Periksa koneksi internet Anda lalu tekan **Coba Lagi**.",
  serverError:
    "Server AI sedang mengalami gangguan sementara. Silakan tekan **Coba Lagi** beberapa saat lagi.",
  emptyReply:
    "Server tidak mengembalikan jawaban yang valid. Silakan tekan **Coba Lagi** atau ubah pertanyaan Anda.",
} as const;

export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function generateUuidV4(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function getOrCreateChatSessionId(source: string): string {
  if (typeof window === "undefined") return "ssr-session";

  const key = `alumada_chat_session_${source}`;
  const today = getTodayDateKey();
  const raw = window.localStorage.getItem(key);

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<StoredSessionRecord>;
      if (parsed.id && parsed.date === today) {
        return parsed.id;
      }
    } catch {
      const migrated: StoredSessionRecord = { id: raw, date: today };
      window.localStorage.setItem(key, JSON.stringify(migrated));
      return raw;
    }
  }

  const nextRecord: StoredSessionRecord = {
    id: generateUuidV4(),
    date: today,
  };
  window.localStorage.setItem(key, JSON.stringify(nextRecord));
  return nextRecord.id;
}

export function loadStoredChatState(source: string): StoredChatState | null {
  if (typeof window === "undefined") return null;

  const key = `alumada_chat_state_${source}`;
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<StoredChatState>;
    if (parsed.date !== getTodayDateKey() || !Array.isArray(parsed.messages)) {
      window.localStorage.removeItem(key);
      return null;
    }

    return {
      date: parsed.date,
      messages: parsed.messages,
      limitReached: Boolean(parsed.limitReached),
      lastQuestion:
        typeof parsed.lastQuestion === "string" ? parsed.lastQuestion : "",
      aiReplyCount:
        typeof parsed.aiReplyCount === "number" ? parsed.aiReplyCount : 0,
      guestLimitReached: Boolean(parsed.guestLimitReached),
      guestAiReplyCount:
        typeof parsed.guestAiReplyCount === "number"
          ? parsed.guestAiReplyCount
          : 0,
    };
  } catch {
    return null;
  }
}

export function saveStoredChatState(
  source: string,
  state: Omit<StoredChatState, "date">,
): void {
  if (typeof window === "undefined") return;
  const key = `alumada_chat_state_${source}`;
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...state, date: getTodayDateKey() }),
    );
  } catch {
    // Ignore if quota full
  }
}

export function buildWhatsAppUrl(params: {
  whatsappNumber: string;
  source: string;
  lastQuestion?: string;
  botName?: string;
}): string {
  const cleanNumber = params.whatsappNumber.replace(/[^\d]/g, "");
  const lines = [
    `Halo Admin ${params.botName || "LSP"}, saya ingin melanjutkan konsultasi dari portal *${params.source}*.`,
  ];
  if (params.lastQuestion?.trim()) {
    lines.push(
      "",
      `Pertanyaan terakhir saya:`,
      `"${params.lastQuestion.trim()}"`,
    );
  }
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export async function sendChatMessage(
  payload: SendChatPayload,
): Promise<ChatReplyResult> {
  if (!payload.webhookUrl) {
    return {
      ok: false,
      reply: FALLBACK_MESSAGES.missingConfig,
      escalated: false,
      limitReached: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), payload.timeoutMs);

  try {
    const response = await fetch(payload.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        sessionId: payload.sessionId,
        message: payload.message,
        source: payload.source,
        company: payload.company,
        role: payload.role,
      }),
    });

    if (!response.ok) {
      console.error(`[Chatbot] HTTP ${response.status} dari webhook n8n`);
      return {
        ok: false,
        reply: FALLBACK_MESSAGES.serverError,
        escalated: false,
        limitReached: false,
      };
    }

    const data: unknown = await response.json().catch(() => null);
    if (typeof data !== "object" || data === null) {
      return {
        ok: false,
        reply: FALLBACK_MESSAGES.emptyReply,
        escalated: false,
        limitReached: false,
      };
    }

    const record = data as Record<string, unknown>;
    const rawReply =
      record.reply ?? record.output ?? record.text ?? record.message;
    const reply = typeof rawReply === "string" ? rawReply.trim() : "";
    const limitReached = Boolean(record.limitReached);
    const escalated = Boolean(record.escalated);
    const aiReplyCount =
      typeof record.aiReplyCount === "number" ? record.aiReplyCount : undefined;
    const lastQuestion =
      typeof record.lastQuestion === "string"
        ? record.lastQuestion
        : payload.message;

    if (!reply && !limitReached) {
      return {
        ok: false,
        reply: FALLBACK_MESSAGES.emptyReply,
        escalated: false,
        limitReached: false,
      };
    }

    return {
      ok: true,
      reply:
        reply ||
        "Batas percakapan telah tercapai. Silakan lanjutkan melalui WhatsApp Admin.",
      escalated,
      limitReached,
      aiReplyCount,
      lastQuestion,
    };
  } catch (error) {
    console.error("[Chatbot] Gagal terhubung ke n8n:", error);
    const isTimeout =
      error instanceof DOMException && error.name === "AbortError";
    return {
      ok: false,
      reply: isTimeout ? FALLBACK_MESSAGES.timeout : FALLBACK_MESSAGES.network,
      escalated: false,
      limitReached: false,
    };
  } finally {
    clearTimeout(timer);
  }
}
