import { Download, Smartphone } from 'lucide-react';

export const ANDROID_APK_DOWNLOAD_URL = '/downloads/VyaparCheque.apk';

interface AndroidAppDownloadCardProps {
  variant: 'auth' | 'sidebar' | 'drawer';
}

export function AndroidAppDownloadCard({ variant }: AndroidAppDownloadCardProps) {
  if (variant === 'auth') {
    return (
      <div className="mt-3.5 rounded-lg border border-[#CFD8E3] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[#EEF2FA] text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
              <Smartphone className="size-4.5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#111827]">
                VyaparCheque Android App
              </div>
              <div className="text-[11px] text-[#4B5563] tabular-nums">
                Native APK · ~34 MB
              </div>
            </div>
          </div>

          <a
            href={ANDROID_APK_DOWNLOAD_URL}
            download="VyaparCheque.apk"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#C7D2FE] bg-[#EEF2FA] px-3 text-xs font-semibold text-[#264182] transition-colors hover:bg-[#264182] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182]"
          >
            <Download className="size-3.5 shrink-0" />
            <span>Download APK</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <a
      href={ANDROID_APK_DOWNLOAD_URL}
      download="VyaparCheque.apk"
      className={`group flex w-full items-center justify-between gap-2 rounded-md border border-[#C7D2FE] bg-[#EEF2FA]/70 text-left transition-colors hover:bg-[#EEF2FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264182] ${
        variant === 'drawer' ? 'min-h-11 px-3 py-2.5' : 'px-3 py-2.5'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-[#264182] ring-1 ring-inset ring-[#C7D2FE]">
          <Smartphone className="size-3.5" />
        </span>
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[#111827] group-hover:text-[#264182]">
            Download Android App
          </div>
          <div className="truncate text-[11px] text-[#4B5563] tabular-nums">
            VyaparCheque.apk (~34 MB)
          </div>
        </div>
      </div>
      <Download className="size-4 shrink-0 text-[#264182]" />
    </a>
  );
}
