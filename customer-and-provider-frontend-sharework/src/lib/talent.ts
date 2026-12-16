import { api } from "@/lib/api";
import type { ExpressTalentResume } from "@/lib/express";

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

export function validateResumeFile(file: File | null | undefined) {
  if (!file) return "Choose a PDF resume to upload.";
  if (file.type !== "application/pdf") return "Resume must be a PDF file.";
  if (file.size > RESUME_MAX_BYTES) return "That resume is larger than 5 MB.";
  return "";
}

export async function uploadTalentResume(file: File) {
  const form = new FormData();
  form.append("resume", file);
  const res = await api<{ resume: ExpressTalentResume | null }>("/api/users/me/resume", {
    method: "POST",
    body: form,
  });
  return res.resume;
}

export async function removeTalentResume() {
  await api<{ success: boolean }>("/api/users/me/resume", { method: "DELETE" });
}

export type TalentResumeFile = {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
};

/** Authenticated customers only; the backend enforces the same rule. */
export async function fetchTalentResume(providerId: string) {
  const res = await api<{ file: TalentResumeFile }>(
    `/api/providers/${encodeURIComponent(providerId)}/resume`,
  );
  return res.file;
}
