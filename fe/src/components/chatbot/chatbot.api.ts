export type SendChatPayload = {
  webhookUrl: string;
  message: string;
  sessionId: string;
  source: string;
  company: string;
  timeoutMs: number;
};

export type ChatReplyResult = {
  ok: boolean;
  reply: string;
};

const FALLBACK_MESSAGES = {
  missingConfig:
    "Layanan asisten AI belum dikonfigurasi. Silakan hubungi admin melalui tombol **WhatsApp** di atas.",
  timeout:
    "Waktu tunggu server AI habis karena antrean sedang sibuk. Silakan kirim ulang pertanyaan Anda atau lanjutkan via **WhatsApp**.",
  network:
    "Tidak dapat terhubung ke server AI saat ini. Periksa koneksi Anda atau hubungi admin melalui **WhatsApp** di atas.",
  serverError:
    "Server AI sedang mengalami gangguan sementara. Silakan coba beberapa saat lagi atau klik ikon telepon untuk lanjut via **WhatsApp**.",
  emptyReply:
    "Server tidak mengembalikan jawaban. Silakan ulangi pertanyaan Anda dengan kalimat yang lebih spesifik.",
} as const;

export function getOrCreateChatSessionId(
  source: string,
  company: string,
): string {
  if (typeof window === "undefined") return "web_ssr";

  const storageKey = `alumada_chat_${source}_${company}`;
  const existing = window.localStorage.getItem(storageKey);
  if (existing) return existing;

  const randomId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const sessionId = `web_${randomId}`;
  window.localStorage.setItem(storageKey, sessionId);
  return sessionId;
}

function extractReplyText(payload: unknown): string | null {
  if (typeof payload === "string" && payload.trim()) return payload.trim();
  if (typeof payload !== "object" || payload === null) return null;

  const record = payload as Record<string, unknown>;
  const candidate =
    record.reply ?? record.output ?? record.text ?? record.message;
  return typeof candidate === "string" && candidate.trim()
    ? candidate.trim()
    : null;
}

export async function sendChatMessage(
  payload: SendChatPayload,
): Promise<ChatReplyResult> {
  if (!payload.webhookUrl) {
    return {
      ok: false,
      reply: FALLBACK_MESSAGES.missingConfig,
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
        message: payload.message,
        sessionId: payload.sessionId,
        source: payload.source,
        company: payload.company,
      }),
    });

    if (!response.ok) {
      console.error(`[Chatbot] HTTP ${response.status} dari webhook n8n`);
      return {
        ok: false,
        reply: FALLBACK_MESSAGES.serverError,
      };
    }

    const data: unknown = await response.json().catch(() => null);
    const reply = extractReplyText(data);

    if (!reply) {
      return {
        ok: false,
        reply: FALLBACK_MESSAGES.emptyReply,
      };
    }
    return { ok: true, reply };
  } catch (error) {
    console.error(`[Chatbot] Gagal mengirim pesan ke n8n:`, error);
    const isTimeout =
      error instanceof DOMException && error.name === "AbortError";
    return {
      ok: false,
      reply: isTimeout ? FALLBACK_MESSAGES.timeout : FALLBACK_MESSAGES.network,
    };
  } finally {
    clearTimeout(timer);
  }
}
