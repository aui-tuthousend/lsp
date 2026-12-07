export type ChatbotSource =
  "web_tuk" | "company_profile" | "basic_app_hr" | "web_patrol_gis";

export type ChatSender = "user" | "bot";

export type ChatMessage = {
  id: string;
  sender: ChatSender;
  text: string;
  isError?: boolean;
};

export type ChatbotConfig = {
  webhookUrl: string;
  waNumber: string;
  source: ChatbotSource;
  company: string;
  title: string;
  subtitle: string;
  avatar: string;
  launcherText: string;
  welcomeMessage: string;
  quickReplies: string[];
  timeoutMs: number;
};

const PRESETS: Record<
  ChatbotSource,
  Omit<
    ChatbotConfig,
    "webhookUrl" | "waNumber" | "source" | "company" | "timeoutMs"
  >
> = {
  web_tuk: {
    title: "Asisten LSP",
    subtitle: "LSP Management System",
    avatar: "LSP",
    launcherText: "Tanya Admin",
    welcomeMessage:
      "Halo! Selamat datang di layanan informasi **LSP & Tempat Uji Kompetensi**.\n\nSilakan tanyakan seputar **skema sertifikasi BNSP, syarat berkas asesi, pra-asesmen,** atau **jadwal asesmen**.",
    quickReplies: [
      "Syarat pendaftaran uji kompetensi",
      "Alur pra-asesmen dan asesmen mandiri",
      "Dokumen yang harus diunggah",
      "Status verifikasi permohonan",
    ],
  },
  basic_app_hr: {
    title: "Asisten HR Basic App",
    subtitle: "PT Alumada Artha Prima",
    avatar: "HR",
    launcherText: "Tanya Admin HR",
    welcomeMessage:
      "Halo! Saya asisten virtual **Basic App HR**.\n\nSilakan tanyakan panduan seputar **rekrutmen pelamar, kelengkapan berkas, kualifikasi K1–K6,** atau **import data karyawan**.",
    quickReplies: [
      "Alur rekrutmen 13 langkah",
      "Syarat berkas pelamar",
      "Kualifikasi security K1–K6",
      "Cara import massal Excel & ZIP",
    ],
  },
  web_patrol_gis: {
    title: "Asisten Operasional GIS",
    subtitle: "Guard Information System",
    avatar: "GIS",
    launcherText: "Bantuan Web Patrol",
    welcomeMessage:
      "Halo! Saya asisten **Guard Information System (GIS)**.\n\nAda kendala terkait **patroli lapangan, laporan kejadian,** atau **jadwal shift**?",
    quickReplies: [
      "Cara lapor patroli lapangan",
      "Kendala absensi & shift",
      "Panduan Danru & Koordinator",
    ],
  },
  company_profile: {
    title: "Asisten Virtual Alumada",
    subtitle: "PT Alumada Artha Prima",
    avatar: "AAP",
    launcherText: "Konsultasi Layanan",
    welcomeMessage:
      "Halo! Selamat datang di website resmi kami.\n\nSilakan tanyakan informasi mengenai **layanan perusahaan, legalitas operasional,** atau **pengajuan kerja sama**.",
    quickReplies: [
      "Apa saja layanan perusahaan?",
      "Cara mengajukan kerja sama",
      "Legalitas & izin operasional",
    ],
  },
};

export function resolveChatbotConfig(
  overrides?: Partial<ChatbotConfig>,
): ChatbotConfig {
  const source: ChatbotSource = overrides?.source ?? "web_tuk";
  const preset = PRESETS[source];

  return {
    webhookUrl: import.meta.env.VITE_N8N_WEBHOOK_URL ?? "",
    waNumber: import.meta.env.VITE_CHAT_WA_NUMBER ?? "62895634862009",
    source,
    company: "alumada",
    timeoutMs: 25_000,
    ...preset,
    ...overrides,
  };
}
