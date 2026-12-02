import type { Metadata } from "next";
import { Toaster } from "sonner";

import { AppProviders } from "@/components/providers";

import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "JustChat",
    template: "%s · JustChat",
  },
  description:
    "An open-source, self-hosted AI study workspace with TOML-configured providers, models, invites, and context limits.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-background text-foreground min-h-dvh font-sans antialiased">
        <AppProviders>
          {children}
          <Toaster closeButton position="top-center" richColors theme="system" />
        </AppProviders>
      </body>
    </html>
  );
}
