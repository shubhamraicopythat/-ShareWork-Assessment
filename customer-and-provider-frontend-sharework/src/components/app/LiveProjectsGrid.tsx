"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import GalleryProjectCard from "@/components/app/GalleryProjectCard";
import { ApiError } from "@/lib/api";
import { getAccessToken } from "@/lib/token";
import {
  fetchGalleryProjects,
  likeGalleryProject,
  unlikeGalleryProject,
  type GalleryProject,
  type GalleryProvider,
} from "@/lib/gallery";

const PAGE_SIZE = 12;

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-[#E4E5E7] bg-white">
      <div className="aspect-[16/10] animate-pulse bg-zinc-100" />
      <div className="space-y-3 p-4">
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-zinc-100" />
        <div className="h-2.5 w-5/6 animate-pulse rounded bg-zinc-100" />
        <div className="flex items-center gap-2 border-t border-[#F0F0F1] pt-3">
          <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-100" />
          <div className="h-2.5 w-24 animate-pulse rounded bg-zinc-100" />
        </div>
      </div>
    </div>
  );
}

/**
 * Reads published projects from GET /api/gallery/projects, the same endpoint and
 * client the signed-in gallery uses (optional auth adds the liked state). Public
 * here, so a signed-out visitor can browse without signing in first.
 */
export default function LiveProjectsGrid() {
  const [projects, setProjects] = useState<GalleryProject[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likeBusyId, setLikeBusyId] = useState<string | null>(null);
  const [likeNotice, setLikeNotice] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const load = useCallback(async (nextPage: number) => {
    const seq = ++requestSeq.current;
    if (nextPage === 1) setLoading(true);
    else setLoadingMore(true);

    try {
      const res = await fetchGalleryProjects({ page: nextPage, limit: PAGE_SIZE });
      if (seq !== requestSeq.current) return;
      setProjects((current) => (nextPage === 1 ? res.projects : [...current, ...res.projects]));
      setHasMore(Boolean(res.hasMore));
      setPage(nextPage);
      setError(null);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "Could not load live projects.");
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  const toggleLike = async (project: GalleryProject) => {
    // Liking needs an account; send the visitor to sign in and come back here.
    if (!getAccessToken()) {
      window.location.assign("/?auth=login");
      return;
    }

    setLikeBusyId(project.id);
    setLikeNotice(null);
    try {
      const res = project.likedByMe
        ? await unlikeGalleryProject(project.id)
        : await likeGalleryProject(project.id);
      setProjects((current) =>
        current.map((item) =>
          item.id === res.projectId
            ? { ...item, likedByMe: res.liked, likesCount: res.likesCount }
            : item,
        ),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign("/?auth=login");
        return;
      }
      setLikeNotice(err instanceof Error ? err.message : "Could not update this favourite.");
    } finally {
      setLikeBusyId(null);
    }
  };

  const openProvider = (provider: GalleryProvider) => {
    // Public provider profiles live on the search route for signed-out visitors.
    window.location.assign(`/search?provider=${encodeURIComponent(provider.id)}`);
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-100 bg-red-50 p-5 text-[13px] text-red-700">
        <p role="alert">{error}</p>
        <button
          type="button"
          onClick={() => void load(1)}
          className="mt-3 inline-flex min-h-10 items-center rounded-full border border-red-200 bg-white px-4 text-[12px] font-bold text-red-700 transition hover:border-red-400"
        >
          Try again
        </button>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E5E7] bg-[#FAFAFA] p-6 text-[13px] leading-relaxed text-[#62646A]">
        No live projects have been published yet. New work appears here as soon
        as a project is shared to the gallery.
      </div>
    );
  }

  return (
    <div>
      {likeNotice ? (
        <p role="alert" className="mb-4 rounded-xl border border-amber-100 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-800">
          {likeNotice}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => (
          <GalleryProjectCard
            key={project.id}
            project={project}
            likeBusy={likeBusyId === project.id}
            onToggleLike={toggleLike}
            onOpenProvider={openProvider}
          />
        ))}
      </div>

      {hasMore ? (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => void load(page + 1)}
            disabled={loadingMore}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#D8DADE] bg-white px-6 text-[13px] font-bold text-[#222325] transition hover:border-[#222325] disabled:cursor-not-allowed disabled:text-[#A0A0A5]"
          >
            {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? "Loading…" : "Load more projects"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
