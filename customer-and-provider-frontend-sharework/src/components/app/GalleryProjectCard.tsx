"use client";

import { useState } from "react";
import { ArrowUpRight, Heart, Loader2, Maximize2 } from "lucide-react";
import GallerySitePreview from "@/components/app/GallerySitePreview";
import GalleryProjectModal from "@/components/app/GalleryProjectModal";
import { galleryAssetUrl, type GalleryProject, type GalleryProvider } from "@/lib/gallery";
import { initials, publicProviderName } from "@/lib/express";

function ProviderAvatar({ provider }: { provider: GalleryProvider }) {
  const [failed, setFailed] = useState(false);
  const src = galleryAssetUrl(provider.avatar);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`${publicProviderName(provider.name)} profile picture`}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-8 w-8 rounded-full border border-[#E4E5E7] object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-white"
    >
      {initials(publicProviderName(provider.name))}
    </span>
  );
}

export default function GalleryProjectCard({
  project,
  likeBusy,
  onToggleLike,
  onOpenProvider,
}: {
  project: GalleryProject;
  likeBusy: boolean;
  onToggleLike: (project: GalleryProject) => void;
  onOpenProvider: (provider: GalleryProvider) => void;
}) {
  const provider = project.provider;
  const primaryCategory = project.categories?.[0];
  const [detailsOpen, setDetailsOpen] = useState(false);

  const openDetails = () => setDetailsOpen(true);

  return (
    <>
      <article
        role="button"
        tabIndex={0}
        aria-label={`View details for ${project.title}`}
        onClick={openDetails}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            if (event.target !== event.currentTarget) return;
            event.preventDefault();
            openDetails();
          }
        }}
        className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-[14px] border border-[#E4E5E7] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D6D7D9] hover:shadow-[0_14px_34px_rgba(0,0,0,0.10)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
      >
        <div className="relative aspect-[16/10] overflow-hidden border-b border-[#EEEEEF] bg-[#F7F7F7]">
          <GallerySitePreview project={project} />

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              openDetails();
            }}
            aria-label={`View details for ${project.title}`}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-[#222325]/90 text-white shadow-md backdrop-blur-sm transition hover:scale-105 hover:bg-[#0a0a0a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
          <h3 className="line-clamp-1 text-[15px] font-bold leading-snug tracking-[-0.01em] text-[#222325]">
            {project.title}
          </h3>
          {project.description ? (
            <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-[#7A7D85]">
              {project.description}
            </p>
          ) : null}

          <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-[#F0F0F1] pt-3.5">
            <div className="flex min-w-0 items-center gap-2">
              {provider ? (
                <>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenProvider(provider);
                    }}
                    aria-label={`View ${publicProviderName(provider.name)} profile`}
                    className="shrink-0 rounded-full transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                  >
                    <ProviderAvatar provider={provider} />
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenProvider(provider);
                    }}
                    className="max-w-[160px] truncate text-left text-[13px] font-semibold text-[#222325] transition hover:text-[#2563EB] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    title={`View ${publicProviderName(provider.name)} profile`}
                  >
                    {publicProviderName(provider.name)}
                  </button>
                </>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E4E5E7] bg-zinc-100 text-[10px] font-bold text-zinc-400"
                  >
                    ?
                  </span>
                  <span className="truncate text-[12px] font-medium text-zinc-400">
                    Provider unavailable
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleLike(project);
                }}
                disabled={likeBusy}
                aria-pressed={project.likedByMe}
                aria-label={
                  project.likedByMe
                    ? `Unlike ${project.title}, ${project.likesCount} likes`
                    : `Like ${project.title}, ${project.likesCount} likes`
                }
                className="ml-1 flex shrink-0 items-center gap-1 rounded-full px-1 py-0.5 text-[12px] font-semibold text-[#62646A] transition hover:text-[#222325] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-60"
              >
                {likeBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                ) : (
                  <Heart
                    className={`h-3.5 w-3.5 transition ${
                      project.likedByMe
                        ? "fill-[#2563EB] text-[#2563EB]"
                        : "fill-transparent text-red-500"
                    }`}
                  />
                )}
                {project.likesCount}
              </button>
            </div>

            {primaryCategory ? (
              <span className="hidden max-w-[110px] shrink-0 truncate rounded-full border border-[#E4E5E7] bg-[#F7F7F8] px-2 py-0.5 text-[10px] font-medium text-[#62646A] sm:inline-block">
                {primaryCategory}
              </span>
            ) : null}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#222325] transition group-hover:text-[#2563EB]">
              <Maximize2 className="h-3.5 w-3.5" />
              View project details
            </span>
            <span className="text-[10.5px] text-[#95979D]">
              {project.likedByMe ? "Saved to favourites" : ""}
            </span>
          </div>
        </div>
      </article>

      <GalleryProjectModal
        project={project}
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        likeBusy={likeBusy}
        onToggleLike={onToggleLike}
        onOpenProvider={(selected) => {
          setDetailsOpen(false);
          onOpenProvider(selected);
        }}
      />
    </>
  );
}
