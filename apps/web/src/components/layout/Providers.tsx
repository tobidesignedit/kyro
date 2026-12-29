"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { useRef, useState } from "react";
import { WagmiProvider } from "wagmi";
import { AuthProvider } from "@/lib/web3/auth-context";
import { ThemeProvider } from "@/lib/theme";
import { wagmiConfig } from "@/lib/web3/wagmi-config";
import { AppShell } from "./AppShell";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );
  const openAuthModalRef = useRef<(() => void) | null>(null);

  return (
    <ThemeProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider onOpenAuthModalRef={openAuthModalRef}>
            <AppShell openAuthModalRef={openAuthModalRef}>{children}</AppShell>
          </AuthProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  );
}
