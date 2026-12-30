"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatAddress } from "@kyro/shared";
import { clsx } from "clsx";
import {
  Award,
  BookOpen,
  CheckSquare,
  ChevronDown,
  FilePlus2,
  Gift,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Shield,
  ShieldCheck,
  TrendingUp,
  User,
  Vote,
  Wallet,
  X,
} from "lucide-react";
import { KyroLogo } from "@/components/brand/KyroLogo";
import { TierBadgeIcon, type TierLevel } from "@/components/brand/TierBadgeIcon";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { APP_CHAIN } from "@/lib/web3/wagmi-config";
import { AuthModal } from "./AuthModal";
import { TrustFooter } from "./TrustFooter";

interface NavItem {
  href: string;
  label: string;
  matchPrefix?: string;
}

const DESKTOP_PRIMARY_NAV: NavItem[] = [
  { href: "/pools", label: "Markets", matchPrefix: "/pools" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/rewards", label: "Rewards" },
  { href: "/tiers", label: "Tiers" },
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
    targetChainId,
    isWrongNetwork,
    switchToAppChain,
    contractsReady,
    mode,
    tierProfile,
    isAdmin,
    disconnect,
    accountUser,
    signOutAccount,
  } = useKyroAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const moreContainerRef = useRef<HTMLDivElement | null>(null);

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

  // Close menus on route change
  useEffect(() => {
    setMoreOpen(false);
    setMobileMoreOpen(false);
  }, [pathname]);

  // Close desktop More dropdown on outside click or Escape
  useEffect(() => {
    if (!moreOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        moreContainerRef.current &&
        !moreContainerRef.current.contains(e.target as Node)
      ) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreOpen]);

  // Close mobile More sheet on Escape
  useEffect(() => {
    if (!mobileMoreOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMoreOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMoreOpen]);

  const showTeamItem = isAdmin;

  const secondaryLinks = [
    { href: "/closed", label: "Closed", desc: "Settled results & claims", icon: CheckSquare },
    { href: "/create", label: "Create", desc: "List an earnings pool", icon: FilePlus2 },
    { href: "/governance", label: "Govern", desc: "Votes & ticker queue", icon: Vote },
    ...(showTeamItem
      ? [
          {
            href: "/admin",
            label: isAdmin ? "Team (Admin)" : "Team",
            desc: "Resolver, grants & pause",
            icon: Shield,
          },
        ]
      : []),
    { href: "/profile", label: "Profile", desc: "Badge & leaderboard", icon: User },
    { href: "/wallet", label: "Wallet", desc: "Balances, swap & locks", icon: Wallet },
  ];

  const utilityLinks = [
    { href: "/docs", label: "Protocol Docs & Rules", icon: BookOpen },
    { href: "/trust", label: "Trust Status & Audits", icon: ShieldCheck },
  ];

  const isActiveRoute = (item: NavItem) => {
    if (item.href === "/dashboard" && pathname === "/dashboard") return true;
    if (item.matchPrefix && pathname?.startsWith(item.matchPrefix)) return true;
    return pathname === item.href;
  };

  const isMoreActive =
    secondaryLinks.some((item) => pathname === item.href) ||
    pathname === "/docs" ||
    pathname === "/trust";

  const isMobileMoreActive = isMoreActive || pathname === "/tiers";

  const effectiveTier = (tierProfile?.effectiveTier ?? 1) as TierLevel;

  return (
    <div className="kyro-shell flex min-h-dvh flex-col bg-[#080A0D] text-[#F3F6F9]">
      <header className="kyro-header sticky top-0 z-40 border-b border-[rgba(255,255,255,0.08)] bg-[#080A0D]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-4 md:px-6 lg:px-8">
          <div className="flex min-w-0 shrink-0 items-center gap-6 lg:gap-8">
            <Link
              href={isConnected ? "/dashboard" : "/"}
              className="shrink-0 rounded-[8px] py-1"
            >
              <span className="inline-flex sm:hidden">
                <KyroLogo variant="full" size="sm" />
              </span>
              <span className="hidden sm:inline-flex">
                <KyroLogo variant="full" size="md" />
              </span>
            </Link>

            {/* Desktop top nav: strictly 5 items — Markets, Dashboard, Rewards, Tiers, More */}
            <nav aria-label="Primary" className="hidden md:flex md:items-center md:gap-1">
              {DESKTOP_PRIMARY_NAV.map((item) => {
                const active = isActiveRoute(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "kyro-navlink relative inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[8px] px-3 text-sm font-semibold transition-colors",
                      active
                        ? "text-[#F3F6F9]"
                        : "text-[#A5B4C8] hover:bg-[#151B22] hover:text-[#F3F6F9]"
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-1 h-[2px] rounded-full bg-[#F3F6F9]"
                      />
                    ) : null}
                    {item.label}
                  </Link>
                );
              })}

              <div ref={moreContainerRef} className="relative">
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  aria-controls="kyro-more-menu"
                  onClick={() => setMoreOpen((prev) => !prev)}
                  className={clsx(
                    "kyro-navlink relative inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-[8px] px-3 text-sm font-semibold transition-colors",
                    isMoreActive || moreOpen
                      ? "bg-[#151B22] text-[#F3F6F9]"
                      : "text-[#A5B4C8] hover:bg-[#151B22] hover:text-[#F3F6F9]"
                  )}
                >
                  {isMoreActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-1 h-[2px] rounded-full bg-[#F3F6F9]"
                    />
                  ) : null}
                  <span>More</span>
                  <ChevronDown
                    className={clsx(
                      "h-4 w-4 text-[#8A9AB0] transition-transform",
                      moreOpen && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                </button>

                {moreOpen ? (
                  <div
                    id="kyro-more-menu"
                    role="menu"
                    aria-label="More navigation"
                    className="kyro-popover-panel absolute left-0 top-[calc(100%+8px)] z-50 w-72 p-2"
                  >
                    <div className="space-y-0.5">
                      {secondaryLinks.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setMoreOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={clsx(
                              "flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 py-2 transition-colors",
                              active
                                ? "bg-[#1B222C] text-[#F3F6F9]"
                                : "text-[var(--text-primary)] hover:bg-[#151B22]"
                            )}
                          >
                            <Icon className="h-4 w-4 shrink-0 text-[#A5B4C8]" aria-hidden="true" />
                            <div className="min-w-0">
                              <span className="block text-sm font-semibold leading-tight">
                                {item.label}
                              </span>
                              <span className="block text-xs text-[#8A9AB0]">
                                {item.desc}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="my-2 border-t border-[rgba(255,255,255,0.08)]" />

                    <div className="space-y-0.5">
                      {utilityLinks.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setMoreOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={clsx(
                              "flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium transition-colors",
                              active
                                ? "bg-[#1B222C] text-[#F3F6F9]"
                                : "text-[#A5B4C8] hover:bg-[#151B22] hover:text-[#F3F6F9]"
                            )}
                          >
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isConnected && address ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[rgba(255,255,255,0.12)] bg-[#151B22] px-2.5 text-sm font-medium text-[#F3F6F9] transition-colors hover:border-[rgba(255,255,255,0.22)] hover:bg-[#1B222C] sm:gap-2"
                >
                  <TierBadgeIcon tier={effectiveTier} size={24} />
                  {tierProfile?.isGranted ? (
                    <span className="hidden text-xs font-semibold uppercase tracking-[0.04em] leading-none text-[#7DD3FC] sm:inline-flex">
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
                  className="hidden h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.12)] bg-[#151B22] text-[#A5B4C8] transition-colors hover:border-[rgba(255,255,255,0.22)] hover:bg-[#1B222C] hover:text-[#F3F6F9] sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : accountUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openModal}
                  className="inline-flex min-h-[44px] max-w-[180px] items-center gap-2 rounded-[10px] border border-[rgba(255,255,255,0.12)] bg-[#151B22] px-3 text-xs font-medium text-[#F3F6F9] transition-colors hover:border-[rgba(255,255,255,0.22)] hover:bg-[#1B222C]"
                >
                  <span className="truncate">
                    {accountUser.name || accountUser.email}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOutAccount()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.12)] bg-[#151B22] text-[#A5B4C8] transition-colors hover:border-[rgba(255,255,255,0.22)] hover:bg-[#1B222C] hover:text-[#F3F6F9] sm:inline-flex"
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
          </div>
        </div>
      </header>

      {isWrongNetwork ? (
        <div
          role="alert"
          className="border-b border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.10)]"
        >
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm md:px-6 lg:px-8">
            <p className="text-[#F4C46B]">
              Wrong network connected (chain <span className="font-mono font-semibold">{chainId}</span>). Switch to{" "}
              <span className="font-semibold text-[#F3F6F9]">
                {APP_CHAIN.name} ({targetChainId})
              </span>{" "}
              to interact with kyro.
            </p>
            <button
              type="button"
              onClick={() => void switchToAppChain()}
              className="kyro-btn-secondary min-h-[44px] border-[rgba(240,178,74,0.4)] px-4 text-xs text-[#F4C46B] hover:border-[#F4C46B]"
            >
              Switch network
            </button>
          </div>
        </div>
      ) : null}

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-8">
        {children}
      </main>

      <TrustFooter mode={mode} chainId={chainId} contractsReady={contractsReady} />

      {/* Mobile Bottom Navigation Bar: 4 items (>= 44px touch targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[rgba(255,255,255,0.12)] bg-[#080A0D]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4">
          <Link
            href="/pools"
            aria-current={pathname?.startsWith("/pools") ? "page" : undefined}
            className={clsx(
              "flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-xs font-semibold transition-colors",
              pathname?.startsWith("/pools") ? "text-[#F3F6F9]" : "text-[#8A9AB0]"
            )}
          >
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
            <span>Markets</span>
          </Link>
          <Link
            href="/dashboard"
            aria-current={pathname === "/dashboard" ? "page" : undefined}
            className={clsx(
              "flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-xs font-semibold transition-colors",
              pathname === "/dashboard" ? "text-[#F3F6F9]" : "text-[#8A9AB0]"
            )}
          >
            <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/rewards"
            aria-current={pathname === "/rewards" ? "page" : undefined}
            className={clsx(
              "flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-xs font-semibold transition-colors",
              pathname === "/rewards" ? "text-[#F3F6F9]" : "text-[#8A9AB0]"
            )}
          >
            <Gift className="h-5 w-5" aria-hidden="true" />
            <span>Rewards</span>
          </Link>
          <button
            type="button"
            aria-expanded={mobileMoreOpen}
            aria-controls="kyro-mobile-more-sheet"
            onClick={() => setMobileMoreOpen((prev) => !prev)}
            className={clsx(
              "flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 text-xs font-semibold transition-colors",
              isMobileMoreActive || mobileMoreOpen
                ? "text-[#F3F6F9]"
                : "text-[#8A9AB0]"
            )}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Sheet */}
      {mobileMoreOpen ? (
        <div
          id="kyro-mobile-more-sheet"
          role="dialog"
          aria-label="More navigation menu"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-xs md:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="max-h-[82dvh] overflow-y-auto rounded-t-[18px] border-t border-[rgba(255,255,255,0.16)] bg-[#0F1318] p-4 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-base font-bold text-[#F3F6F9]">More</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMoreOpen(false)}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.12)] bg-[#151B22] text-[#E2E8F0]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1">
              <Link
                href="/tiers"
                onClick={() => setMobileMoreOpen(false)}
                className={clsx(
                  "flex min-h-[48px] items-center gap-3 rounded-[10px] px-3 py-2",
                  pathname === "/tiers"
                    ? "bg-[#1B222C] text-[#F3F6F9]"
                    : "text-[var(--text-primary)] hover:bg-[#151B22]"
                )}
              >
                <Award className="h-4 w-4 text-[#A5B4C8]" aria-hidden="true" />
                <div>
                  <span className="block text-[15px] font-semibold leading-tight">
                    Tiers
                  </span>
                  <span className="block text-xs text-[#8A9AB0]">
                    Ladder &amp; fee savings
                  </span>
                </div>
              </Link>

              {secondaryLinks.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    className={clsx(
                      "flex min-h-[48px] items-center gap-3 rounded-[10px] px-3 py-2",
                      active
                        ? "bg-[#1B222C] text-[#F3F6F9]"
                        : "text-[var(--text-primary)] hover:bg-[#151B22]"
                    )}
                  >
                    <Icon className="h-4 w-4 text-[#A5B4C8]" aria-hidden="true" />
                    <div>
                      <span className="block text-[15px] font-semibold leading-tight">
                        {item.label}
                      </span>
                      <span className="block text-xs text-[#8A9AB0]">
                        {item.desc}
                      </span>
                    </div>
                  </Link>
                );
              })}

              <div className="my-2 border-t border-[rgba(255,255,255,0.08)]" />

              {utilityLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    className="flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium text-[#A5B4C8] hover:bg-[#151B22] hover:text-[#F3F6F9]"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {isConnected ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    disconnect();
                  }}
                  className="mt-2 flex min-h-[48px] w-full items-center gap-3 rounded-[10px] border border-[rgba(220,38,38,0.35)] bg-[rgba(220,38,38,0.12)] px-3 text-[15px] font-semibold text-[#F87171]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
