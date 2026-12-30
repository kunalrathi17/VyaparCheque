import { useState, type ReactNode } from 'react';
import {
  Clock,
  Database,
  FileSpreadsheet,
  FileText,
  HardDrive,
  LayoutDashboard,
  Menu,
  Plus,
  ScrollText,
  Users,
  X,
} from 'lucide-react';
import type { AppView } from '../types/cheque';
import { formatDateIN } from '../utils/cashflow';

interface LayoutShellProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onOpenNewCheque: () => void;
  onOpenDataModal: () => void;
  todayISO: string;
  pendingCount: number;
  validityAlertCount: number;
  bouncedCount: number;
  children: ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  badgeTone?: 'neutral' | 'warning';
}

export function LayoutShell({
  activeView,
  onChangeView,
  onOpenNewCheque,
  onOpenDataModal,
  todayISO,
  pendingCount,
  validityAlertCount,
  bouncedCount,
  children,
}: LayoutShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const alertTotal = validityAlertCount + bouncedCount;

  const navItems: NavItem[] = [
    {
      id: 'overview',
      label: 'Cashflow Overview',
      shortLabel: 'Overview',
      icon: LayoutDashboard,
    },
    {
      id: 'register',
      label: 'Cheque Register',
      shortLabel: 'Register',
      icon: ScrollText,
      badge: pendingCount > 0 ? pendingCount : undefined,
      badgeTone: 'neutral',
    },
    {
      id: 'parties',
      label: 'Party Ledger',
      shortLabel: 'Parties',
      icon: Users,
    },
    {
      id: 'validity',
      label: '3-Month Validity',
      shortLabel: 'Validity',
      icon: Clock,
      badge: alertTotal > 0 ? alertTotal : undefined,
      badgeTone: 'warning',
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
    <div className="isolate min-h-dvh bg-[#F8F9FA] text-[#111827] flex flex-col">
      {/* Uncluttered sticky light-mode top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="relative inline-flex items-center justify-center rounded-md border border-[#E5E7EB] bg-white p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827] lg:hidden"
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
              className="flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] rounded-md"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#264182] text-white">
                <FileSpreadsheet className="size-4.5" />
              </div>
              <div>
                <div className="text-base/5 font-semibold tracking-tight text-[#111827] whitespace-nowrap">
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
              onClick={onOpenDataModal}
              className="hidden h-9 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-sm font-medium text-[#4B5563] select-none transition-colors hover:bg-[#F8F9FA] hover:text-[#111827] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:inline-flex"
            >
              <Database className="size-4 shrink-0 text-[#4B5563]" />
              <span>Backup &amp; Reset</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewCheque}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#264182] py-1.5 pr-2.5 pl-2 text-sm font-medium text-white select-none transition-colors hover:bg-[#1E3469] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] sm:pr-3 sm:pl-2.5"
            >
              <Plus className="size-4 shrink-0" />
              <span className="sm:hidden">New Cheque</span>
              <span className="hidden sm:inline">Record Cheque</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main layout shell: Desktop Left Rail + Fluid Work Area */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Clean Light Left Navigation Rail (Desktop) */}
        <aside
          aria-label="Primary navigation"
          className="no-print hidden w-56 shrink-0 flex-col justify-between border-r border-[#E5E7EB] bg-white px-3 py-5 lg:flex"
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
                        item.badgeTone === 'warning'
                          ? 'bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-200'
                          : isActive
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

          <div className="border-t border-[#E5E7EB] pt-4">
            <div className="rounded-md bg-[#F8F9FA] px-3 py-2.5 ring-1 ring-inset ring-[#E5E7EB]">
              <div className="flex items-center gap-2 text-xs font-medium text-[#111827]">
                <HardDrive className="size-3.5 shrink-0 text-[#4B5563]" />
                <span>Local ledger storage</span>
              </div>
              <p className="mt-1 text-xs/4 text-[#4B5563]">
                Saved automatically in this browser. Export JSON backups anytime.
              </p>
            </div>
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
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              className="relative flex w-72 max-w-[85vw] flex-col justify-between border-r border-[#E5E7EB] bg-white p-4"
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
                        {formatDateIN(todayISO)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-md p-2 text-[#4B5563] hover:bg-[#F8F9FA] hover:text-[#111827]"
                  >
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
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-base font-medium transition-colors ${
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
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ${
                              item.badgeTone === 'warning'
                                ? 'bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-200'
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
              </div>

              <div className="border-t border-[#E5E7EB] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenDataModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]"
                >
                  <Database className="size-4 text-[#4B5563]" />
                  <span>Backup, Restore &amp; Reset</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Surface */}
        <main className="print-clean min-w-0 flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-6 lg:py-6 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white lg:hidden"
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
                  <Icon className="size-4.5 shrink-0" />
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-semibold tabular-nums ${
                        item.badgeTone === 'warning'
                          ? 'bg-orange-600 text-white'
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
