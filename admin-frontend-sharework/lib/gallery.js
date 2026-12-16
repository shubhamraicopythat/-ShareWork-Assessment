import { api, getApiBaseUrl } from "@/lib/api";

export const GALLERY_PAGE_SIZE = 10;

export function galleryFileUrl(url) {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/api/files/")) return `${getApiBaseUrl()}${url}`;
  return null;
}

export function emptyGalleryProject() {
  return {
    title: "",
    description: "",
    liveUrl: "",
    categories: [],
    providerId: "",
    thumbnailFileId: null,
    status: "unpublished",
    featured: false,
    displayOrder: 0,
  };
}

export function galleryFormFromProject(project) {
  if (!project) return emptyGalleryProject();
  return {
    title: project.title ?? "",
    description: project.description ?? "",
    liveUrl: project.liveUrl ?? "",
    categories: project.categories ?? [],
    providerId: project.providerId ?? project.provider?.id ?? "",
    thumbnailFileId: project.thumbnailFileId ?? project.thumbnail?.id ?? null,
    status: project.status ?? "unpublished",
    featured: Boolean(project.featured),
    displayOrder: Number(project.displayOrder) || 0,
  };
}

export function listAdminGalleryProjects(filters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  if (filters.provider) params.set("provider", filters.provider);
  params.set("page", String(filters.page ?? 1));
  params.set("limit", String(filters.limit ?? GALLERY_PAGE_SIZE));
  return api(`/api/admin/gallery/projects?${params.toString()}`);
}

export function getAdminGalleryProject(id) {
  return api(`/api/admin/gallery/projects/${id}`);
}

export function createGalleryProject(payload) {
  return api("/api/admin/gallery/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGalleryProject(id, payload) {
  return api(`/api/admin/gallery/projects/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function setGalleryProjectStatus(id, status) {
  return api(`/api/admin/gallery/projects/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function deleteGalleryProject(id) {
  return api(`/api/admin/gallery/projects/${id}`, { method: "DELETE" });
}

export function getGalleryStats() {
  return api("/api/admin/gallery/stats");
}

export function searchGalleryProviders(q = "", limit = 50) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  params.set("limit", String(limit));
  return api(`/api/admin/gallery/providers?${params.toString()}`);
}

export async function uploadGalleryThumbnail(file) {
  const form = new FormData();
  form.append("thumbnail", file);
  return api("/api/admin/gallery/uploads/thumbnail", {
    method: "POST",
    body: form,
  });
}
