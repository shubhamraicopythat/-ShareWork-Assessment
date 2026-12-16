"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Globe, Heart, Loader2, RefreshCw, Search, Sparkles } from "lucide-react";
import { useSpaNav } from "@/components/app/SpaNav";
import { useSession } from "@/components/session/use-session";
import GalleryProjectCard from "@/components/app/GalleryProjectCard";
import { fetchActiveCategories } from "@/lib/categories";
import { useAsync } from "@/lib/use-async";
import { ApiError } from "@/lib/api";
import {
  fetchGalleryProjects,
  fetchLikedGalleryProjects,
  likeGalleryProject,
  unlikeGalleryProject,
  type GalleryListResponse,
  type GalleryProject,
  type GalleryProvider,
} from "@/lib/gallery";

const PAGE_SIZE = 12;
const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

type InitialFilters = {
  category: string;
  liked: boolean;
  q: string;
};

function readInitialFilters(): InitialFilters {
  if (typeof window === "undefined") {
    return { category: "", liked: false, q: "" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    category: params.get("galleryCategory") ?? "",
    liked: params.get("galleryLiked") === "1",
    q: params.get("gallerySearch") ?? "",
  };
}

function GalleryCardSkeleton() {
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

export default function ProjectGalleryPage() {
  const spa = useSpaNav();
  const session = useSession();
  const initial = useState(readInitialFilters)[0];

  const [category, setCategory] = useState(initial.category);
  const [likedOnly, setLikedOnly] = useState(initial.liked);
  const [search, setSearch] = useState(initial.q);
  const [debouncedSearch, setDebouncedSearch] = useState(initial.q);
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState<GalleryProject[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likeError, setLikeError] = useState<string | null>(null);
  const [likePending, setLikePending] = useState<Record<string, boolean>>({});
  const [reloadTick, setReloadTick] = useState(0);
  const requestSeq = useRef(0);

  const categoriesFeed = useAsync(fetchActiveCategories, []);
  const categoryOptions = categoriesFeed.data ?? [];

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (category) params.set("galleryCategory", category);
    else params.delete("galleryCategory");
    if (likedOnly) params.set("galleryLiked", "1");
    else params.delete("galleryLiked");
    if (debouncedSearch) params.set("gallerySearch", debouncedSearch);
    else params.delete("gallerySearch");
    const query = params.toString();
    window.history.replaceState(null, "", query ? `/?${query}` : "/");
  }, [category, likedOnly, debouncedSearch]);

  useEffect(() => {
    const seq = ++requestSeq.current;
    let active = true;

    const run = async () => {
      try {
        const filters = {
          category: category || undefined,
          q: debouncedSearch || undefined,
          page: 1,
          limit: PAGE_SIZE,
        };
        const res: GalleryListResponse = likedOnly
          ? await fetchLikedGalleryProjects(filters)
          : await fetchGalleryProjects(filters);

        if (!active || seq !== requestSeq.current) return;
        setProjects(res.projects ?? []);
        setTotal(res.total ?? 0);
        setHasMore(Boolean(res.hasMore));
        setPage(1);
        setError(null);
      } catch (err) {
        if (!active || seq !== requestSeq.current) return;
        if (err instanceof ApiError && err.status === 401) {
          spa.goAuth("login");
          return;
        }
        setError(
          err instanceof Error ? err.message : "Could not load the project gallery.",
        );
      } finally {
        if (active && seq === requestSeq.current) setLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [category, likedOnly, debouncedSearch, reloadTick, spa]);

  const openProvider = useCallback(
    (provider: GalleryProvider) => {
      if (!OBJECT_ID.test(provider.id)) return;
      spa.setView("freelancer", { expertName: provider.id });
    },
    [spa],
  );

  const toggleLike = async (project: GalleryProject) => {
    if (!session) {
      spa.goAuth("login");
      return;
    }
    if (likePending[project.id]) return;

    setLikeError(null);
    setLikePending((current) => ({ ...current, [project.id]: true }));

    const nextLiked = !project.likedByMe;
    const rollback = { likedByMe: project.likedByMe, likesCount: project.likesCount };

    setProjects((current) =>
      current.map((item) =>
        item.id === project.id
          ? {
              ...item,
              likedByMe: nextLiked,
              likesCount: Math.max(0, item.likesCount + (nextLiked ? 1 : -1)),
            }
          : item,
      ),
    );

    try {
      const res = nextLiked
        ? await likeGalleryProject(project.id)
        : await unlikeGalleryProject(project.id);

      setProjects((current) =>
        current.map((item) =>
          item.id === project.id
            ? { ...item, likedByMe: res.liked, likesCount: res.likesCount }
            : item,
        ),
      );

      if (likedOnly && !res.liked) {
        setProjects((current) => current.filter((item) => item.id !== project.id));
        setTotal((current) => Math.max(0, current - 1));
      }
    } catch (err) {
      setProjects((current) =>
        current.map((item) =>
          item.id === project.id ? { ...item, ...rollback } : item,
        ),
      );
      if (err instanceof ApiError && err.status === 401) {
        spa.goAuth("login");
        return;
      }
      setLikeError(
        err instanceof Error ? err.message : "Could not update this favourite.",
      );
    } finally {
      setLikePending((current) => {
        const next = { ...current };
        delete next[project.id];
        return next;
      });
    }
  };

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setLikeError(null);
    const seq = requestSeq.current;

    try {
      const filters = {
        category: category || undefined,
        q: debouncedSearch || undefined,
        page: page + 1,
        limit: PAGE_SIZE,
      };
      const res = likedOnly
        ? await fetchLikedGalleryProjects(filters)
        : await fetchGalleryProjects(filters);

      if (seq !== requestSeq.current) return;
      setProjects((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...(res.projects ?? []).filter((item) => !seen.has(item.id))];
      });
      setTotal(res.total ?? 0);
      setHasMore(Boolean(res.hasMore));
      setPage((current) => current + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more projects.");
    } finally {
      setLoadingMore(false);
    }
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadTick((value) => value + 1);
  };

  const chooseCategory = (value: string) => {
    setLoading(true);
    setError(null);
    setCategory(value);
  };

  const toggleLiked = () => {
    setLoading(true);
    setError(null);
    setLikedOnly((value) => !value);
  };

  const searchChanged = (value: string) => {
    setLoading(true);
    setError(null);
    setSearch(value);
  };

  const clearFilters = () => {
    setLoading(true);
    setError(null);
    setCategory("");
    setLikedOnly(false);
    setSearch("");
    setDebouncedSearch("");
  };

  const showSkeleton = loading && projects.length === 0;

  return (
    <div className="mx-auto w-full max-w-[1400px] p-5 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#2563EB]">
              <Globe className="h-[18px] w-[18px]" />
            </span>
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#222325]">
              Live Projects
            </h1>
          </div>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-[#7A7D85]">
            Explore real websites and digital products shipped by ShareWork providers.
            Open a live site, meet the team behind it, and save your favourites.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#E4E5E7] bg-white px-3 py-1 text-[11px] font-medium text-[#62646A]">
          <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
          {total} live project{total === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-5 rounded-[14px] border border-[#E4E5E7] bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <button
            type="button"
            onClick={() => {
              if (category || likedOnly) {
                setLoading(true);
                setError(null);
                setCategory("");
                setLikedOnly(false);
              }
            }}
            aria-pressed={!category && !likedOnly}
            className={`h-10 shrink-0 rounded-[9px] px-4 text-[12.5px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
              !category && !likedOnly
                ? "bg-[#222325] text-white"
                : "border border-[#E4E5E7] bg-white text-[#62646A] hover:bg-[#F7F7F8]"
            }`}
          >
            All Projects
          </button>

          <label className="relative shrink-0">
            <span className="sr-only">Filter by category</span>
            <select
              value={category}
              onChange={(event) => chooseCategory(event.target.value)}
              className={`h-10 w-full appearance-none rounded-[9px] border bg-white pl-3.5 pr-8 text-[12.5px] font-medium outline-none transition focus:border-[#2563EB] lg:w-[180px] ${
                category
                  ? "border-[#222325] text-[#222325]"
                  : "border-[#E4E5E7] text-[#62646A]"
              }`}
            >
              <option value="">All categories</option>
              {categoryOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-[#95979D]">
              ▾
            </span>
          </label>

          <button
            type="button"
            onClick={toggleLiked}
            aria-pressed={likedOnly}
            className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[9px] px-4 text-[12.5px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
              likedOnly
                ? "bg-[#EFF6FF] text-[#2563EB] ring-1 ring-inset ring-[#BFDBFE]"
                : "border border-[#E4E5E7] bg-white text-[#62646A] hover:bg-[#F7F7F8]"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${likedOnly ? "fill-[#2563EB] text-[#2563EB]" : "text-red-500"}`}
            />
            Liked Projects
          </button>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#95979D]" />
            <input
              value={search}
              onChange={(event) => searchChanged(event.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects by title"
              className="h-10 w-full rounded-[9px] border border-[#E4E5E7] bg-[#FCFCFC] pl-9 pr-3 text-[12.5px] text-[#222325] outline-none transition placeholder:text-[#95979D] focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {likeError ? (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-2.5 text-[12.5px] font-medium text-red-700"
        >
          <span>{likeError}</span>
          <button
            type="button"
            onClick={() => setLikeError(null)}
            className="text-[11px] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {error && !showSkeleton ? (
        <div className="mt-5 rounded-[14px] border border-red-200 bg-red-50 px-5 py-8 text-center">
          <p className="text-[14px] font-semibold text-red-800">
            The gallery could not be loaded.
          </p>
          <p className="mt-1 text-[12px] text-red-700">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-red-600 px-4 text-[12px] font-semibold text-white transition hover:bg-red-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      ) : null}

      {showSkeleton ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <GalleryCardSkeleton key={index} />
          ))}
        </div>
      ) : null}

      {!showSkeleton && !error && projects.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#D6D7D9] bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F7F7F8] text-[#95979D]">
            {likedOnly ? <Heart className="h-5 w-5" /> : <Globe className="h-5 w-5" />}
          </span>
          <p className="mt-3 text-[14px] font-semibold text-[#222325]">
            {likedOnly && (category || debouncedSearch)
              ? "No liked projects match these filters."
              : likedOnly
                ? "You haven't liked any projects yet."
                : category || debouncedSearch
                  ? "No projects match these filters."
                  : "No live projects yet."}
          </p>
          <p className="mt-1 max-w-md text-[12px] leading-5 text-[#7A7D85]">
            {likedOnly
              ? "Tap the heart on a project to save it here, then come back any time."
              : category || debouncedSearch
                ? "Try a different category or search term, or explore everything."
                : "The ShareWork team is curating this gallery. Check back soon."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {likedOnly ? (
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setLikedOnly(false);
                  setCategory("");
                  setSearch("");
                  setDebouncedSearch("");
                }}
                className="h-9 rounded-[8px] bg-[#222325] px-4 text-[12px] font-semibold text-white transition hover:bg-[#0a0a0a]"
              >
                Explore all projects
              </button>
            ) : category || debouncedSearch ? (
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 rounded-[8px] bg-[#222325] px-4 text-[12px] font-semibold text-white transition hover:bg-[#0a0a0a]"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {!showSkeleton && projects.length > 0 ? (
        <>
          <div
            className={`mt-5 grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${
              loading ? "opacity-60" : "opacity-100"
            }`}
            aria-busy={loading}
          >
            {projects.map((project) => (
              <GalleryProjectCard
                key={project.id}
                project={project}
                likeBusy={Boolean(likePending[project.id])}
                onToggleLike={(item) => void toggleLike(item)}
                onOpenProvider={openProvider}
              />
            ))}
          </div>

          <div className="mt-7 flex flex-col items-center gap-2">
            {hasMore ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-[#E4E5E7] bg-white px-5 text-[12.5px] font-semibold text-[#222325] transition hover:bg-[#F7F7F8] disabled:opacity-60"
              >
                {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loadingMore ? "Loading more…" : "Load more projects"}
              </button>
            ) : (
              <p className="text-[11px] text-[#95979D]">
                Showing all {total} project{total === 1 ? "" : "s"}
              </p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
