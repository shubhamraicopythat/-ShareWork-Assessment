"use client";

import { useId } from "react";
import { Camera, Loader2 } from "lucide-react";

/**
 * One consistent "choose profile photo" control: a rounded preview, a clear
 * action button and the accepted formats, used wherever an account picture is
 * uploaded (signup, provider onboarding and the profile editor).
 */
export default function AvatarUploader({
  imageUrl,
  fileName,
  error,
  hint = "JPG, PNG or WebP up to 5 MB.",
  title = "Profile photo",
  busy = false,
  disabled = false,
  required = false,
  onFile,
}: {
  imageUrl?: string | null;
  fileName?: string | null;
  error?: string | null;
  hint?: string;
  title?: string;
  busy?: boolean;
  disabled?: boolean;
  required?: boolean;
  onFile: (file?: File) => void;
}) {
  const inputId = useId();

  return (
    <div className="max-w-[560px] rounded-2xl border border-[#E4E5E7] bg-[#FCFCFD] p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-[#E4E5E7] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="Profile photo preview" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[#B5B6BB]">
              <Camera size={26} strokeWidth={1.6} />
            </span>
          )}
          {busy ? (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="h-5 w-5 animate-spin text-[#222325]" />
            </span>
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-[12.5px] font-semibold text-[#222325]">{title}</span>
            <span className="text-[11px] text-[#929292]">
              {required ? "Required" : "Optional"}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-[#62646A]">{hint}</p>

          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <label
              htmlFor={inputId}
              aria-disabled={disabled || busy}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold transition ${
                disabled || busy
                  ? "cursor-not-allowed bg-[#E9E9EB] text-[#929292]"
                  : "bg-[#222325] text-white hover:bg-black"
              }`}
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera size={13} />}
              {imageUrl ? "Change photo" : "Upload photo"}
            </label>
            <input
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={disabled || busy}
              onChange={(event) => {
                onFile(event.target.files?.[0]);
                event.target.value = "";
              }}
              className="sr-only"
            />
            {imageUrl && fileName ? (
              <span className="min-w-0 break-all text-[11px] font-medium text-emerald-700">
                {fileName}
              </span>
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="mt-1.5 text-[12px] text-red-600">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
