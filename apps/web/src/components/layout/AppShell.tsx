"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatAddress, getChainById } from "@kyro/shared";
import { clsx } from "clsx";
import { LogOut, Menu, Wallet } from "lucide-react";
import { KyroLogo } from "@/components/brand/KyroLogo";
import { TierBadgeIcon, type TierLevel } from "@/components/brand/TierBadgeIcon";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { DEMO_SWITCHER_ENABLED } from "@/lib/web3/wagmi-config";
import { AuthModal } from "./AuthModal";

interface NavItem {
  href: string;
  label: string;
  matchPrefix?: string;
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/pools", label: "Markets", matchPrefix: "/pools" },
  { href: "/closed", label: "Closed" },
  { href: "/wallet", label: "Wallet" },
  { href: "/rewards", label: "Rewards" },
  { href: "/create", label: "Create" },
  { href: "/governance", label: "Govern" },
  { href: "/tiers", label: "Tiers" },
  { href: "/profile", label: "Profile" },
];

export interface AppShellProps {
  children: React.ReactNode;
  openAuthModalRef?: React.MutableRefObject<(() => void) | null>;
}

export function AppShell({ children, openAuthModalRef }: AppShellProps) {
  const pathname = usePathname();
  const {
    address,
    isConnected,
    chainId,
    mode,
    tierProfile,
    isAdmin,
    disconnect,
  } = useKyroAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLUListElement | null>(null);

  const openModal = useCallback(() => setAuthModalOpen(true), []);

  useEffect(() => {
    if (openAuthModalRef) {
      openAuthModalRef.current = openModal;
    }
    return () => {
      if (openAuthModalRef) {
        openAuthModalRef.current = null;
      }
    };
  }, [openAuthModalRef, openModal]);

  // Native Popover API is Baseline Newly Available (Chrome 116+, Safari 17+, Firefox 125+).
  // Avoid importing uninstalled polyfill packages so TypeScript builds cleanly.

  // Synchronize popover attribute with xl breakpoint per Modern Web Guidance
  useEffect(() => {
    const el = mobileMenuRef.current;
    if (!el || typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const syncPopover = () => {
      if (mq.matches) {
        el.removeAttribute("popover");
      } else {
        el.setAttribute("popover", "auto");
      }
    };
    syncPopover();
    mq.addEventListener("change", syncPopover);
    return () => mq.removeEventListener("change", syncPopover);
  }, []);

  const navItems: NavItem[] =
    isAdmin || DEMO_SWITCHER_ENABLED
      ? [...PRIMARY_NAV, { href: "/admin", label: isAdmin ? "Admin" : "Team" }]
      : PRIMARY_NAV;

  const isActiveRoute = (item: NavItem) => {
    if (item.href === "/dashboard" && pathname === "/dashboard") return true;
    if (item.matchPrefix && pathname?.startsWith(item.matchPrefix)) return true;
    return pathname === item.href;
  };

  const closeMobileMenu = () => {
    const el = mobileMenuRef.current;
    if (!el) return;
    try {
      if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      // Ignore if popover unsupported
    }
  };

  const chainName =
    mode === "preview"
      ? "Preview"
      : chainId === 31337
        ? "Anvil 31337"
        : getChainById(chainId)?.name.replace(" Chain ", " ") ?? `Chain ${chainId}`;

  const effectiveTier = (tierProfile?.effectiveTier ?? 1) as TierLevel;

  return (
    <div className="flex min-h-dvh flex-col bg-[#080A0D] text-[#F3F6F9]">
      <header className="sticky top-0 z-40 border-b border-[rgba(255,255,255,0.08)] bg-[#080A0D]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-4 md:px-6 lg:px-8">
          <div className="flex min-w-0 shrink-0 items-center gap-4 lg:gap-6">
            <Link
              href={isConnected ? "/dashboard" : "/"}
              className="shrink-0 rounded-[8px] py-1 focus-visible:outline-2 focus-visible:outline-[#00C805]"
            >
              <span className="inline-flex sm:hidden">
                <KyroLogo variant="full" size="sm" />
              </span>
              <span className="hidden sm:inline-flex">
                <KyroLogo variant="full" size="md" />
              </span>
            </Link>

            <nav aria-label="Primary" className="flex items-center">
              <ul
                id="kyro-mobile-nav"
                ref={mobileMenuRef}
                {...({ popover: "auto" } as Record<string, string>)}
                className="kyro-mobile-nav"
              >
                {navItems.map((item) => {
                  const active = isActiveRoute(item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeMobileMenu}
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          "relative flex min-h-[44px] items-center whitespace-nowrap rounded-[8px] px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#00C805] xl:min-h-[40px] xl:px-2.5",
                          active
                            ? "bg-[#151B22] text-[#F3F6F9] xl:bg-transparent"
                            : "text-[#94A3B8] hover:bg-[#151B22] hover:text-[#F3F6F9] xl:hover:bg-[#151B22]/70"
                        )}
                      >
                        {active ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#00C805] xl:inset-x-2 xl:inset-y-auto xl:bottom-[-11px] xl:h-[2px] xl:w-auto"
                          />
                        ) : null}
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
                {isConnected ? (
                  <li className="border-t border-[rgba(255,255,255,0.08)] pt-1 sm:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileMenu();
                        disconnect();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-[8px] px-3 text-[13px] font-semibold text-[#FF3C7E] hover:bg-[#151B22]"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </li>
                ) : null}
              </ul>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Network indicator pill */}
            <span
              className={clsx(
                "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap md:inline-flex",
                mode === "live"
                  ? "border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] text-[#00C805]"
                  : "border-[rgba(245,158,11,0.32)] bg-[rgba(245,158,11,0.12)] text-[#F59E0B]"
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "h-1.5 w-1.5 rounded-full",
                  mode === "live" ? "bg-[#00C805]" : "bg-[#F59E0B]"
                )}
              />
              <span className="font-mono">{chainName}</span>
            </span>

            {isConnected && address ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-2 text-[13px] font-medium text-[#F3F6F9] transition-colors hover:border-[rgba(255,255,255,0.14)] hover:bg-[#1B222C] focus-visible:outline-2 focus-visible:outline-[#00C805] sm:gap-2 sm:px-2.5"
                >
                  <TierBadgeIcon
                    tier={effectiveTier}
                    size={24}
                  />
                  {tierProfile?.isGranted ? (
                    <span className="hidden rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] leading-none text-[#00C805] sm:inline-flex">
                      Team
                    </span>
                  ) : null}
                  <span className="font-mono text-xs tabular-nums">
                    {formatAddress(address, 4)}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={disconnect}
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#94A3B8] transition-colors hover:border-[rgba(255,255,255,0.14)] hover:bg-[#1B222C] hover:text-[#F3F6F9] focus-visible:outline-2 focus-visible:outline-[#00C805] sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openModal}
                className="kyro-btn-primary whitespace-nowrap"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}

            {/* Mobile popover trigger placed cleanly on the far right */}
            <button
              type="button"
              popoverTarget="kyro-mobile-nav"
              popoverTargetAction="toggle"
              aria-controls="kyro-mobile-nav"
              aria-label="Open menu"
              className="inline-flex h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-2.5 text-sm font-semibold text-[#F3F6F9] hover:border-[rgba(255,255,255,0.14)] hover:bg-[#1B222C] focus-visible:outline-2 focus-visible:outline-[#00C805] sm:px-3 xl:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
        {children}
      </main>

      <footer className="border-t border-[rgba(255,255,255,0.08)] bg-[#080A0D]">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-4 py-6 text-[13px] text-[#7A899E] sm:flex-row sm:items-center md:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <KyroLogo variant="full" size="sm" />
            <span>Earnings prediction markets on Robinhood Chain.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/pools" className="hover:text-[#F3F6F9]">
              Markets
            </Link>
            <Link href="/tiers" className="hover:text-[#F3F6F9]">
              Tiers
            </Link>
            <Link href="/governance" className="hover:text-[#F3F6F9]">
              Governance
            </Link>
            <Link href="/signin" className="hover:text-[#F3F6F9]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
