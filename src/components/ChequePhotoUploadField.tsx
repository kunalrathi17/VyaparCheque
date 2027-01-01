import { useRef, type ChangeEvent } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { compressChequePhoto } from '../utils/imageCompression';

interface ChequePhotoUploadFieldProps {
  photoDataUrl?: string;
  photoName?: string;
  loadingExistingPhoto: boolean;
  photoBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (msg: string | null) => void;
  onChange: (next: { dataUrl?: string; name?: string }) => void;
}

export function ChequePhotoUploadField({
  photoDataUrl,
  photoName,
  loadingExistingPhoto,
  photoBusy,
  onBusyChange,
  onError,
  onChange,
}: ChequePhotoUploadFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    onError(null);
    onBusyChange(true);
    try {
      const result = await compressChequePhoto(file);
      onChange({ dataUrl: result.dataUrl, name: file.name });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to attach photo.');
    } finally {
      onBusyChange(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-[#111827]">
          Cheque Leaf Photo (Optional)
        </label>
        <span className="text-xs text-[#4B5563]">Auto-compressed for fast upload</span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        aria-label="Upload cheque leaf photo"
        onChange={(e) => void handlePhotoSelect(e)}
        className="sr-only"
      />

      {photoDataUrl ? (
        <div className="mt-1.5 rounded-md border border-[#CFD8E3] bg-[#F8F9FA] p-2.5">
          <img
            src={photoDataUrl}
            alt="Cheque leaf preview"
            className="max-h-40 w-full rounded border border-[#E5E7EB] bg-white object-contain"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-xs text-[#4B5563]">
              {photoName || 'Attached cheque leaf'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-md border border-[#8492A6] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={() => onChange({ dataUrl: undefined, name: undefined })}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100"
              >
                <Trash2 className="size-3" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      ) : loadingExistingPhoto ? (
        <div className="mt-1.5 rounded-md border border-[#CFD8E3] bg-[#F8F9FA] px-4 py-4 text-center text-xs text-[#4B5563]">
          Loading attached cheque leaf photo…
        </div>
      ) : (
        <button
          type="button"
          disabled={photoBusy}
          onClick={() => fileInputRef.current?.click()}
          className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#8492A6] bg-[#F8F9FA] px-4 py-4 text-sm text-[#4B5563] transition-colors hover:border-[#264182] hover:bg-[#EEF2FA]/50 hover:text-[#111827]"
        >
          <Camera className="size-4 shrink-0" />
          <span>{photoBusy ? 'Compressing photo…' : 'Attach cheque leaf photo (JPG / PNG)'}</span>
        </button>
      )}
    </div>
  );
}
