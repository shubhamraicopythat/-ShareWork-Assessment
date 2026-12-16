"use client";

import { ExternalLink, Globe, X } from "lucide-react";
import { galleryFileUrl } from "@/lib/gallery";

export default function GalleryProjectPreview({ project, onClose }) {
  if (!project) return null;

  const thumbnail = galleryFileUrl(project.thumbnail?.url);
  const categories = project.categories ?? [];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 p-5">
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-semibold">{project.title}</h3>
            <p className="mt-1 truncate text-[12px] text-zinc-500">{project.liveUrl}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {categories.map((category) => (
                <span
                  key={category}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600"
                >
                  {category}
                </span>
              ))}
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  project.status === "published"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                {project.status === "published" ? "Published" : "Unpublished"}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="overflow-hidden rounded-[14px] border border-zinc-200 bg-zinc-50">
            {thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnail}
                alt={`${project.title} thumbnail`}
                className="aspect-[16/9] w-full object-cover"
              />
            ) : (
              <iframe
                src={project.liveUrl}
                title={`${project.title} live preview`}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                referrerPolicy="no-referrer"
                loading="lazy"
                className="aspect-[16/9] w-full bg-white"
              />
            )}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Globe className="h-3.5 w-3.5" />
            Some sites block embedding. Use the button below to open the live website in a new tab.
          </p>
          {project.description ? (
            <p className="mt-4 text-[13px] leading-relaxed text-zinc-600">{project.description}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
            <div className="text-[12px] text-zinc-600">
              Provider:{" "}
              <span className="font-medium text-zinc-900">
                {project.provider?.name ?? "Provider unavailable"}
              </span>
            </div>
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-[12px] font-medium text-white transition hover:bg-zinc-800"
            >
              Open website <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
