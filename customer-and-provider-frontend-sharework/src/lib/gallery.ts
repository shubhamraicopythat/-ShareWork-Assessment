import { api, getApiBaseUrl } from "@/lib/api";
import { queryString } from "@/lib/express";

export type GalleryProvider = {
  id: string;
  name: string;
  avatar?: string;
};

export type GalleryThumbnail = {
  id: string;
  url: string;
};

export type GalleryProject = {
  id: string;
  title: string;
  description: string;
  liveUrl: string;
  categories: string[];
  thumbnail: GalleryThumbnail | null;
  provider: GalleryProvider | null;
  providerUnavailable: boolean;
  likesCount: number;
  likedByMe: boolean;
  status?: "published" | "unpublished";
  featured?: boolean;
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type GalleryListResponse = {
  projects: GalleryProject[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
};

export type GalleryLikeResponse = {
  projectId: string;
  liked: boolean;
  likesCount: number;
};

export type GalleryFilters = {
  category?: string;
  q?: string;
  provider?: string;
  liked?: boolean;
  page?: number;
  limit?: number;
};

/** Gallery files live on the API origin; user avatars may be absolute remote URLs. */
export function galleryAssetUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  if (value.startsWith("/api/files/")) return `${getApiBaseUrl()}${value}`;
  return null;
}

export function galleryHost(liveUrl: string): string {
  try {
    return new URL(liveUrl).hostname.replace(/^www\./i, "");
  } catch {
    return liveUrl;
  }
}

export function fetchGalleryProjects(filters: GalleryFilters) {
  return api<GalleryListResponse>(
    `/api/gallery/projects${queryString({
      category: filters.category,
      q: filters.q,
      provider: filters.provider,
      liked: filters.liked ? "true" : undefined,
      page: filters.page,
      limit: filters.limit,
    })}`,
  );
}

export function fetchLikedGalleryProjects(filters: GalleryFilters) {
  return api<GalleryListResponse>(
    `/api/gallery/liked${queryString({
      category: filters.category,
      q: filters.q,
      provider: filters.provider,
      page: filters.page,
      limit: filters.limit,
    })}`,
  );
}

export function likeGalleryProject(projectId: string) {
  return api<GalleryLikeResponse>(`/api/gallery/projects/${projectId}/like`, {
    method: "POST",
  });
}

export function unlikeGalleryProject(projectId: string) {
  return api<GalleryLikeResponse>(`/api/gallery/projects/${projectId}/like`, {
    method: "DELETE",
  });
}
