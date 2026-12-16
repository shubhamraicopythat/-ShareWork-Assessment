"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Heart, Loader2, X } from "lucide-react";
import GallerySitePreview from "@/components/app/GallerySitePreview";
import { galleryAssetUrl, galleryHost, type GalleryProject, type GalleryProvider } from "@/lib/gallery";
import { initials, publicProviderName } from "@/lib/express";

/** One project's full details, opened from a Live Projects card. */
export default function GalleryProjectModal({
  project,
  open,
  onClose,
  likeBusy = false,
  onToggleLike,
  onOpenProvider,
}: {
  project: GalleryProject | null;
  open: boolean;
  onClose: () => void;
  likeBusy?: boolean;
  onToggleLike?: (project: GalleryProject) => void;
  onOpenProvider?: (provider: GalleryProvider) => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleKey = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 0);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
      window.clearTimeout(timer);
    };
  }, [open, handleKey]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [project?.id]);

  if (!open || !project) return null;

  const provider = project.provider;
  const providerName = provider ? publicProviderName(provider.name) : "";
  const avatarUrl = provider ? galleryAssetUrl(provider.avatar) : null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-project-modal-title"
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-[860px] flex-col overflow-hidden rounded-t-[18px] border border-[#E4E5E7] bg-white shadow-[0_24px_60px_rgba(0,0,0,0.25)] outline-none sm:max-h-[88vh] sm:rounded-[18px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#EEEEEF] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#95979D]">
              Live project
            </p>
            <h2
              id="gallery-project-modal-title"
              className="mt-1 truncate text-[19px] font-bold tracking-[-0.02em] text-[#222325]"
            >
              {project.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] bg-white text-[#62646A] transition hover:bg-[#F7F7F8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-[#EEEEEF] bg-gradient-to-b from-[#F6F6F7] to-[#EDEDEF] px-3 py-3 sm:px-5 sm:py-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[12px] border border-[#E4E5E7] bg-white shadow-[0_8px_24px_rgba(17,24,39,0.08)]">
              <GallerySitePreview project={project} fit="contain" />
              <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex max-w-[65%] items-center gap-1.5 truncate rounded-full border border-black/5 bg-white/90 px-2.5 py-1 text-[10.5px] font-semibold text-[#62646A] shadow-sm backdrop-blur">
                {galleryHost(project.liveUrl)}
              </span>
            </div>
            <p className="mt-2 px-0.5 text-[10.5px] text-[#95979D]">
              Preview shown in full. Open the website for the live version.
            </p>
          </div>

          <div className="space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E5E7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#62646A]">
                {galleryHost(project.liveUrl)}
              </span>
              {(project.categories ?? []).map((category) => (
                <span
                  key={category}
                  className="rounded-full border border-[#E4E5E7] bg-[#F7F7F8] px-2.5 py-1 text-[11px] font-medium text-[#62646A]"
                >
                  {category}
                </span>
              ))}
            </div>

            {project.description ? (
              <p className="text-[13px] leading-6 text-[#62646A]">{project.description}</p>
            ) : null}

            <div className="flex flex-col gap-3 rounded-[12px] border border-[#EEEEEF] bg-[#FCFCFC] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2.5">
                {provider ? (
                  <>
                    {avatarUrl && !avatarFailed ? (
                      <button
                        type="button"
                        onClick={() => onOpenProvider?.(provider)}
                        aria-label={`View ${providerName} profile`}
                        className="shrink-0 rounded-full transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={avatarUrl}
                          alt={`${providerName} profile picture`}
                          onError={() => setAvatarFailed(true)}
                          className="h-10 w-10 rounded-full border border-[#E4E5E7] object-cover"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenProvider?.(provider)}
                        aria-label={`View ${providerName} profile`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                      >
                        {initials(providerName)}
                      </button>
                    )}
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#95979D]">
                        Built by
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenProvider?.(provider)}
                        className="max-w-[220px] truncate text-left text-[13.5px] font-semibold text-[#222325] transition hover:text-[#2563EB] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                      >
                        {providerName}
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="text-[12px] font-medium text-zinc-400">Provider unavailable</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onToggleLike ? (
                  <button
                    type="button"
                    onClick={() => onToggleLike(project)}
                    disabled={likeBusy}
                    aria-pressed={project.likedByMe}
                    aria-label={
                      project.likedByMe
                        ? `Unlike ${project.title}, ${project.likesCount} likes`
                        : `Like ${project.title}, ${project.likesCount} likes`
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E4E5E7] bg-white px-4 text-[12.5px] font-semibold text-[#62646A] transition hover:bg-[#F7F7F8] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                  >
                    {likeBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                    ) : (
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          project.likedByMe ? "fill-[#2563EB] text-[#2563EB]" : "text-red-500"
                        }`}
                      />
                    )}
                    {project.likesCount}
                  </button>
                ) : null}

                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#222325] px-5 text-[12.5px] font-semibold text-white transition hover:bg-[#0a0a0a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  Visit Website
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
