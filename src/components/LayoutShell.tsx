import { useState, type ReactNode } from 'react';
import {
  CheckCircle2,
  Cloud,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  ScrollText,
  User,
  Users,
  X,
} from 'lucide-react';
import type { AppView } from '../types/cheque';
import { formatDateIN } from '../utils/cashflow';
import { AndroidAppDownloadCard } from './AndroidAppDownloadCard';
import { useDialogFocus } from './useDialogFocus';

interface LayoutShellProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onOpenNewCheque: () => void;
  onOpenProfileModal: () => void;
  onSignOut: () => Promise<void>;
  accountName: string;
  accountEmail: string;
  todayISO: string;
  pendingCount: number;
  clearedCount: number;
  ledgerReady?: boolean;
  children: ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

export function LayoutShell({
  activeView,
  onChangeView,
  onOpenNewCheque,
  onOpenProfileModal,
  onSignOut,
  accountName,
  accountEmail,
  todayISO,
  pendingCount,
  clearedCount,
  ledgerReady = true,
  children,
}: LayoutShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const mobileMenuRef = useDialogFocus({
    open: mobileDrawerOpen,
    onClose: () => setMobileDrawerOpen(false),
  });

  const navItems: NavItem[] = [
    {
      id: 'overview',
      label: 'Cashflow Overview',
      shortLabel: 'Overview',
      icon: LayoutDashboard,
    },
    {
      id: 'pending',
      label: 'Pending Cheques',
      shortLabel: 'Pending',
      icon: ScrollText,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      id: 'cleared',
      label: 'Cleared Cheques',
      shortLabel: 'Cleared',
      icon: CheckCircle2,
      badge: clearedCount > 0 ? clearedCount : undefined,
    },
    {
      id: 'parties',
      label: 'Party Ledger',
      shortLabel: 'Parties',
      icon: Users,
    },
    {
      id: 'reports',
      label: 'Reports & Export',
      shortLabel: 'Reports',
      icon: FileText,
    },
  ];

  const handleSelectNav = (view: AppView) => {
    onChangeView(view);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="isolate min-h-dvh bg-[#EDF1F7] text-[#111827] flex flex-col">
      {/* Uncluttered sticky light-mode top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#D5DCE6] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="relative inline-flex size-10 items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] lg:hidden"
            >
              <span
                className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                aria-hidden="true"
              />
              <Menu className="size-5 shrink-0" />
            </button>

            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                handleSelectNav('overview');
              }}
              aria-label="VyaparCheque Homepage"
              className="flex min-w-0 items-center gap-2 sm:gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] rounded-md"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#264182] text-white">
                <FileSpreadsheet className="size-4.5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-base/5 font-semibold tracking-tight text-[#111827]">
                  VyaparCheque
                </div>
                <div className="hidden text-xs/4 text-[#4B5563] whitespace-nowrap sm:block">
                  Cheque &amp; Cashflow Ledger
                </div>
              </div>
            </a>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <div className="hidden items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-1.5 text-xs font-medium text-[#4B5563] tabular-nums md:inline-flex">
              <span>As of</span>
              <span className="text-[#111827]">{formatDateIN(todayISO)}</span>
            </div>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="hidden h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm font-medium text-[#4B5563] select-none transition-colors hover:bg-[#F8F9FA] hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] lg:inline-flex"
            >
              <LogOut className="size-4 shrink-0 text-[#4B5563]" />
              <span>Sign Out</span>
            </button>

            <button
              type="button"
              disabled={!ledgerReady}
              onClick={onOpenNewCheque}
              aria-label="Record Cheque"
              className="relative inline-flex size-10 items-center justify-center rounded-md bg-[#264182] text-sm font-medium text-white select-none transition-colors hover:bg-[#1E3469] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] disabled:cursor-not-allowed disabled:opacity-45 sm:h-9 sm:w-auto sm:gap-1.5 sm:py-1.5 sm:pr-3 sm:pl-2.5"
            >
              <span
                className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                aria-hidden="true"
              />
              <Plus className="size-5 shrink-0 sm:size-4" />
              <span className="hidden sm:inline">Record Cheque</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main layout shell: Desktop Left Rail + Fluid Work Area */}
      <div className="flex w-full flex-1">
        {/* Clean Light Left Navigation Rail (Desktop) */}
        <aside
          aria-label="Primary navigation"
          className="no-print hidden w-56 shrink-0 flex-col justify-between overflow-y-auto border-r border-[#CFD8E3] bg-white px-3 py-5 lg:sticky lg:top-16 lg:flex lg:h-[calc(100dvh-4rem)]"
        >
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm font-medium select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] ${
                    isActive
                      ? 'bg-[#EEF2FA] text-[#264182]'
                      : 'text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`size-4 shrink-0 ${
                        isActive ? 'text-[#264182]' : 'text-[#4B5563]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${
                        isActive
                          ? 'bg-white text-[#264182] ring-1 ring-inset ring-[#C7D2FE]'
                          : 'bg-[#F8F9FA] text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5 border-t border-[#E5E7EB] pt-4">
            <AndroidAppDownloadCard variant="sidebar" />
            <button
              type="button"
              onClick={onOpenProfileModal}
              title="Edit business & account profile"
              className="group w-full rounded-md bg-[#F8FAFC] p-3 text-left ring-1 ring-inset ring-[#DCE3EC] transition-colors hover:bg-[#EEF2FA]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
                    <User className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#111827] group-hover:text-[#264182]">
                      {accountName}
                    </div>
                    {accountEmail && (
                      <div className="truncate text-[11px] text-[#4B5563]" title={accountEmail}>
                        {accountEmail}
                      </div>
                    )}
                  </div>
                </div>
                <Pencil className="size-3.5 shrink-0 text-[#4B5563] opacity-60 group-hover:text-[#264182] group-hover:opacity-100" />
              </div>
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-800">
                <Cloud className="size-3 shrink-0" />
                <span>Synced to your account</span>
              </div>
            </button>
          </div>
        </aside>

        {/* Responsive Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#111827]/25"
              aria-hidden="true"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div
              ref={mobileMenuRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              tabIndex={-1}
              className="relative flex h-dvh w-72 max-w-[85vw] flex-col justify-between overflow-y-auto overscroll-contain border-r border-[#CFD8E3] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none"
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-md bg-[#264182] text-white">
                      <FileSpreadsheet className="size-4.5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#111827]">VyaparCheque</div>
                      <div className="text-xs text-[#4B5563] tabular-nums">
                        As of {formatDateIN(todayISO)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="relative rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                  >
                    <span
                      className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
                      aria-hidden="true"
                    />
                    <X className="size-5" />
                  </button>
                </div>

                <nav className="mt-4 flex flex-col gap-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectNav(item.id)}
                        className={`flex min-h-11 w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-base font-medium transition-colors ${
                          isActive
                            ? 'bg-[#EEF2FA] text-[#264182]'
                            : 'text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="size-5 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span className="rounded-md bg-[#F8F9FA] px-2 py-0.5 text-xs font-medium text-[#4B5563] ring-1 ring-inset ring-[#E5E7EB] tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="mt-4 space-y-2.5 border-t border-[#E5E7EB] pt-3">
                <AndroidAppDownloadCard variant="drawer" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenProfileModal();
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-md bg-[#F8FAFC] px-3 py-2 text-left ring-1 ring-inset ring-[#DCE3EC] hover:bg-[#EEF2FA]/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
                      <User className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#111827]">
                        {accountName}
                      </div>
                      {accountEmail && (
                        <div className="truncate text-[11px] text-[#4B5563]">
                          {accountEmail}
                        </div>
                      )}
                    </div>
                  </div>
                  <Pencil className="size-3.5 shrink-0 text-[#4B5563]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    void onSignOut();
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm font-medium text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                >
                  <LogOut className="size-4 text-[#4B5563]" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Surface */}
        <main className="print-clean min-w-0 flex-1 px-3 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-6 lg:py-6 lg:pb-10">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#CFD8E3] bg-white shadow-[0_-1px_3px_rgba(15,23,42,0.05)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium select-none transition-colors ${
                  isActive ? 'text-[#264182]' : 'text-[#4B5563]'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-3 h-0.5 rounded-b bg-[#264182]"
                    aria-hidden="true"
                  />
                )}
                <div className="relative">
                  <Icon className="size-5 shrink-0 sm:size-4.5" />
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 -right-3 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#264182] text-white'
                          : 'bg-[#E5E7EB] text-[#111827]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
