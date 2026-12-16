"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Heart, Images, Plus, Search, Send } from "lucide-react";
import GalleryProjectForm from "@/components/gallery/GalleryProjectForm";
import GalleryProjectPreview from "@/components/gallery/GalleryProjectPreview";
import GalleryProjectTable from "@/components/gallery/GalleryProjectTable";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { api } from "@/lib/api";
import {
  GALLERY_PAGE_SIZE,
  deleteGalleryProject,
  getGalleryStats,
  listAdminGalleryProjects,
  searchGalleryProviders,
  setGalleryProjectStatus,
} from "@/lib/gallery";

function StatCard({ label, value, icon: Icon, accent = "text-zinc-900" }) {
  return (
    <div className="rounded-[16px] border border-zinc-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-widest text-zinc-500">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className={`mt-2 text-[22px] font-semibold ${accent}`}>{value}</div>
    </div>
  );
}

export default function ProjectGalleryPage() {
  const toast = useToast();
  const [filters, setFilters] = useState({ q: "", status: "", category: "", provider: "" });
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ projects: [], total: 0, pageSize: GALLERY_PAGE_SIZE });
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(filters.q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [filters.q]);

  useEffect(() => {
    let active = true;
    listAdminGalleryProjects({
      q: debouncedQuery,
      status: filters.status,
      category: filters.category,
      provider: filters.provider,
      page,
      limit: GALLERY_PAGE_SIZE,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load gallery projects.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, filters.status, filters.category, filters.provider, page, refreshKey]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getGalleryStats().catch(() => null),
      api("/api/admin/categories").catch(() => ({ categories: [] })),
      searchGalleryProviders("", 100).catch(() => ({ providers: [] })),
    ]).then(([statsRes, categoriesRes, providersRes]) => {
      if (!active) return;
      setStats(statsRes?.stats ?? null);
      setCategories(categoriesRes?.categories ?? []);
      setProviders(providersRes?.providers ?? []);
    });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const refresh = () => {
    setLoading(true);
    setRefreshKey((value) => value + 1);
  };

  const updateFilter = (key, value) => {
    setLoading(true);
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const updateSearch = (value) => {
    setLoading(true);
    setFilters((current) => ({ ...current, q: value }));
    setPage(1);
  };

  const goToPage = (nextPage) => {
    setLoading(true);
    setPage(nextPage);
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (project) => {
    setEditing(project);
    setFormOpen(true);
  };

  const saved = (project) => {
    setFormOpen(false);
    setEditing(null);
    toast(project?.status === "published" ? "Project saved and published." : "Project saved.");
    refresh();
  };

  const toggleStatus = async (project, status) => {
    if (busy) return;
    setBusy(true);
    try {
      await setGalleryProjectStatus(project.id, status);
      toast(status === "published" ? "Project published." : "Project unpublished.");
      setError("");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update publication status.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete || busy) return;
    setBusy(true);
    try {
      await deleteGalleryProject(confirmDelete.id);
      toast("Project deleted.");
      setConfirmDelete(null);
      setError("");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the project.");
    } finally {
      setBusy(false);
    }
  };

  const projects = data.projects ?? [];
  const totalPages = Math.max(1, Math.ceil((data.total ?? 0) / (data.pageSize || GALLERY_PAGE_SIZE)));
  const hasFilters = Boolean(
    filters.q || filters.status || filters.category || filters.provider,
  );

  return (
    <div className="max-w-[1400px] space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Project Gallery</h1>
          <p className="mt-1 text-[13px] text-zinc-500">
            Curate the live websites customers see in the Live Projects gallery.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 w-fit items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[13px] font-medium text-white transition hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" /> Create project
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total projects" value={stats?.total ?? "…"} icon={Images} />
        <StatCard label="Published" value={stats?.published ?? "…"} icon={Send} accent="text-emerald-700" />
        <StatCard label="Unpublished" value={stats?.unpublished ?? "…"} icon={Images} accent="text-amber-700" />
        <StatCard label="Total likes" value={stats?.likes ?? "…"} icon={Heart} accent="text-rose-600" />
      </div>

      <div className="rounded-[16px] border border-zinc-200 bg-white p-3">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={filters.q}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Search gallery projects by title…"
              className="h-9 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-[13px] outline-none transition focus:border-zinc-300"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <select
              value={filters.status}
              onChange={(event) => updateFilter("status", event.target.value)}
              aria-label="Filter by publication status"
              className="h-9 rounded-xl border border-zinc-200 bg-white px-2 text-[12px] outline-none"
            >
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="unpublished">Unpublished</option>
            </select>
            <select
              value={filters.category}
              onChange={(event) => updateFilter("category", event.target.value)}
              aria-label="Filter by category"
              className="h-9 max-w-[180px] rounded-xl border border-zinc-200 bg-white px-2 text-[12px] outline-none"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
            <select
              value={filters.provider}
              onChange={(event) => updateFilter("provider", event.target.value)}
              aria-label="Filter by provider"
              className="h-9 max-w-[200px] rounded-xl border border-zinc-200 bg-white px-2 text-[12px] outline-none"
            >
              <option value="">All providers</option>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setFilters({ q: "", status: "", category: "", provider: "" });
              setPage(1);
            }}
            className="mt-2 text-[11px] font-medium text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2 rounded-[20px] border border-zinc-200 bg-white p-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex animate-pulse items-center gap-3 border-b border-zinc-100 py-3 last:border-0">
              <div className="h-12 w-16 rounded-lg bg-zinc-100" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded bg-zinc-100" />
                <div className="h-2.5 w-1/4 rounded bg-zinc-100" />
              </div>
              <div className="h-7 w-24 rounded-full bg-zinc-100" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[20px] border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
          <Images className="h-8 w-8 text-zinc-300" />
          <p className="mt-3 text-[14px] font-semibold text-zinc-900">
            {hasFilters ? "No projects match these filters." : "No gallery projects yet."}
          </p>
          <p className="mt-1 max-w-sm text-[12px] text-zinc-500">
            {hasFilters
              ? "Try a different search, category, provider, or publication status."
              : "Create the first project and publish it to the customer Live Projects gallery."}
          </p>
          {!hasFilters ? (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[12px] font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Create project
            </button>
          ) : null}
        </div>
      ) : (
        <GalleryProjectTable
          projects={projects}
          busy={busy}
          onPreview={setPreview}
          onEdit={openEdit}
          onToggleStatus={toggleStatus}
          onDelete={setConfirmDelete}
        />
      )}

      {!loading && projects.length > 0 ? (
        <div className="flex items-center justify-between text-[12px] text-zinc-500">
          <span>
            Page {page} of {totalPages} · {data.total ?? 0} project{data.total === 1 ? "" : "s"}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => goToPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => goToPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <GalleryProjectForm
        open={formOpen}
        project={editing}
        categories={categories}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={saved}
      />
      <GalleryProjectPreview project={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete gallery project?"
        body={`Delete "${confirmDelete?.title ?? "this project"}". Its likes and thumbnail are removed too. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={remove}
      />
    </div>
  );
}
