export type ChatbotSource =
  "web_tuk" | "company_profile" | "basic_app_hr" | "web_patrol_gis";

export type ChatbotCompany = "alumada" | "bsw" | "iss" | "sks" | (string & {});

export type ChatSender = "user" | "bot" | "system";

export type ChatMessage = {
  id: string;
  sender: ChatSender;
  text: string;
  escalated?: boolean;
  isError?: boolean;
  retryText?: string;
};

export type ChatbotConfig = {
  webhookUrl: string;
  whatsappNumber: string;
  source: ChatbotSource;
  company: ChatbotCompany;
  role: string;
  botName?: string;
  themeColor?: string;
  title: string;
  subtitle: string;
  avatar: string;
  launcherText: string;
  welcomeMessage: string;
  quickReplies: string[];
  timeoutMs: number;
  guestLimit: number;
};

export type ChatbotContextUpdate = {
  role?: string;
  company?: ChatbotCompany;
  source?: ChatbotSource;
  botName?: string;
  themeColor?: string;
};

export type AlumadaChatWidgetAPI = {
  init: (config?: Partial<ChatbotConfig>) => void;
  setContext: (context: ChatbotContextUpdate) => void;
  open: () => void;
  close: () => void;
  resetSession: () => void;
};

declare global {
  interface Window {
    AlumadaChatWidget?: AlumadaChatWidgetAPI;
  }
}

const DEFAULT_WEBHOOK_URL =
  import.meta.env.VITE_N8N_WEBHOOK_URL ||
  "https://139-190-101-180.sslip.io/webhook/webchat";

const DEFAULT_WHATSAPP_NUMBER =
  import.meta.env.VITE_CHAT_WA_NUMBER || "6281930722177";

const TUK_PRESET = {
  title: "Asisten LSP",
  subtitle: "LSP & Tempat Uji Kompetensi",
  avatar: "LSP",
  launcherText: "Tanya Admin",
  welcomeMessage:
    "Halo! Selamat datang di layanan informasi **LSP & Tempat Uji Kompetensi**.\n\nSilakan tanyakan seputar:\n- **Skema sertifikasi BNSP** & persyaratan peserta\n- **Alur pendaftaran, pra-asesmen,** dan asesmen mandiri\n- **Kelengkapan berkas** & status permohonan",
  quickReplies: [
    "Syarat pendaftaran uji kompetensi",
    "Alur pra-asesmen & asesmen mandiri",
    "Dokumen yang harus diunggah",
    "Cek status verifikasi permohonan",
  ],
};

const COMPANY_BRANDING: Record<
  string,
  { botName?: string; subtitle?: string; avatar?: string; themeColor: string }
> = {
  alumada: {
    subtitle: "PT Alumada Artha Prima",
    themeColor: "#0f172a",
  },
  bsw: {
    botName: "Asisten BSW",
    subtitle: "PT Bhara Satya Waspada",
    avatar: "BSW",
    themeColor: "#1e293b",
  },
  iss: {
    botName: "Asisten ISS",
    subtitle: "Layanan Manpower, Cleaning & Parkir",
    avatar: "ISS",
    themeColor: "#134e4a",
  },
  sks: {
    botName: "Asisten SKS",
    subtitle: "PT Satria Kembar Solusi",
    avatar: "SKS",
    themeColor: "#27272a",
  },
};

export function resolveChatbotConfig(
  overrides?: Partial<ChatbotConfig>,
): ChatbotConfig {
  const source: ChatbotSource = overrides?.source ?? "web_tuk";
  const company: ChatbotCompany = (
    overrides?.company ?? "alumada"
  ).toLowerCase();
  const branding = COMPANY_BRANDING[company] ?? COMPANY_BRANDING.alumada;

  return {
    webhookUrl: overrides?.webhookUrl || DEFAULT_WEBHOOK_URL,
    whatsappNumber: overrides?.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
    source,
    company,
    role: overrides?.role ?? "",
    botName: overrides?.botName,
    themeColor: overrides?.themeColor || branding.themeColor,
    title:
      overrides?.botName ||
      overrides?.title ||
      branding.botName ||
      TUK_PRESET.title,
    subtitle: overrides?.subtitle || branding.subtitle || TUK_PRESET.subtitle,
    avatar: overrides?.avatar || branding.avatar || TUK_PRESET.avatar,
    launcherText: overrides?.launcherText || TUK_PRESET.launcherText,
    welcomeMessage: overrides?.welcomeMessage || TUK_PRESET.welcomeMessage,
    quickReplies: overrides?.quickReplies ?? TUK_PRESET.quickReplies,
    timeoutMs: overrides?.timeoutMs ?? 25_000,
    guestLimit: overrides?.guestLimit ?? 3,
  };
}
