"use client";

import { Eye, Globe, Heart, Pencil, Trash2 } from "lucide-react";
import { galleryFileUrl } from "@/lib/gallery";

function StatusPill({ status }) {
  const published = status === "published";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        published
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${published ? "bg-emerald-500" : "bg-amber-500"}`} />
      {published ? "Published" : "Unpublished"}
    </span>
  );
}

function ProviderCell({ project }) {
  const provider = project.provider;
  const avatar = galleryFileUrl(provider?.avatar);
  return (
    <div className="flex items-center gap-2">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatar}
          alt={`${provider.name} profile`}
          className="h-7 w-7 rounded-full border border-zinc-200 object-cover"
        />
      ) : (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-[10px] font-bold text-white">
          {(provider?.name ?? "?").slice(0, 1).toUpperCase()}
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate text-[12px] font-medium text-zinc-900">
          {provider?.name ?? "Provider unavailable"}
        </div>
        {provider && provider.available === false ? (
          <div className="text-[10px] text-amber-600">Not publicly available</div>
        ) : null}
      </div>
    </div>
  );
}

export default function GalleryProjectTable({
  projects,
  busy,
  onPreview,
  onEdit,
  onToggleStatus,
  onDelete,
}) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-zinc-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left">
          <thead className="border-b border-zinc-200 bg-zinc-50">
            <tr className="text-[11px] uppercase tracking-widest text-zinc-500">
              <th className="px-5 py-3 font-medium">Project</th>
              <th className="px-5 py-3 font-medium">Categories</th>
              <th className="px-5 py-3 font-medium">Provider</th>
              <th className="px-5 py-3 font-medium">Likes</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {projects.map((project) => {
              const thumbnail = galleryFileUrl(project.thumbnail?.url);
              const host = (() => {
                try {
                  return new URL(project.liveUrl).hostname;
                } catch {
                  return project.liveUrl;
                }
              })();

              return (
                <tr key={project.id} className="align-middle transition hover:bg-zinc-50/70">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-zinc-200 bg-zinc-100">
                        {thumbnail ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumbnail}
                            alt={`${project.title} thumbnail`}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Globe className="h-4 w-4 text-zinc-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="max-w-[240px] truncate text-[13px] font-medium text-zinc-900">
                          {project.title}
                        </div>
                        <div className="max-w-[240px] truncate text-[11px] text-zinc-500">{host}</div>
                        {project.featured ? (
                          <span className="mt-1 inline-flex rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-blue-700">
                            Featured
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex max-w-[190px] flex-wrap gap-1">
                      {(project.categories ?? []).map((category) => (
                        <span
                          key={category}
                          className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-600"
                        >
                          {category}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <ProviderCell project={project} />
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-zinc-700">
                      <Heart className="h-3.5 w-3.5 fill-red-500 text-red-500" />
                      {project.likesCount ?? 0}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={project.status} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onPreview(project)}
                        title="Preview project"
                        aria-label={`Preview ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200 hover:text-zinc-900"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(project)}
                        title="Edit project"
                        aria-label={`Edit ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200 hover:text-zinc-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onToggleStatus(
                            project,
                            project.status === "published" ? "unpublished" : "published",
                          )
                        }
                        title={project.status === "published" ? "Unpublish" : "Publish"}
                        aria-label={
                          project.status === "published"
                            ? `Unpublish ${project.title}`
                            : `Publish ${project.title}`
                        }
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-50 ${
                          project.status === "published"
                            ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(project)}
                        title="Delete project"
                        aria-label={`Delete ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
