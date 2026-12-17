import * as React from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { QueryClientProvider } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { Toaster } from "sonner";
import type { Session } from "@/lib/auth/types";
import { getSessionFn } from "@/lib/auth/session";
import { ChatbotWidget } from "@/components/chatbot/chatbot-widget";
import "../styles.css";

export type RouterContext = {
  queryClient: QueryClient;
  auth: Session | null;
};

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async () => ({ auth: await getSessionFn() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "LSP Management System" },
    ],
    links: [{ rel: "icon", type: "image/svg+xml", href: "/logo.svg" }],
  }),
  component: RootComponent,
});

function RootComponent() {
  const { queryClient, auth } = Route.useRouteContext();
  return (
    <RootDocument>
      <QueryClientProvider client={queryClient}>
        <Outlet />
        <ChatbotWidget
          overrides={{
            source: "web_tuk",
            company: "alumada",
            role: auth?.role ?? "",
          }}
        />
        <Toaster richColors closeButton position="top-right" />
        <TanStackRouterDevtools position="bottom-left" />
      </QueryClientProvider>
    </RootDocument>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
