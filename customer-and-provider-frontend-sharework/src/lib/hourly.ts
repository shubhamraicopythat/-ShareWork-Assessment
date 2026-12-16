import { api } from "@/lib/api";
import type { ExpressHourlyHiringRequest } from "@/lib/express";

export type CreateHourlyHiringInput = {
  providerId: string;
  workDescription: string;
  estimatedHours: number;
  expectedDuration: string;
};

export async function createHourlyHiringRequest(input: CreateHourlyHiringInput) {
  const res = await api<{ request: ExpressHourlyHiringRequest }>("/api/hourly-hiring", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return res.request;
}

export async function fetchHourlyHiringRequests() {
  const res = await api<{ requests?: ExpressHourlyHiringRequest[] }>("/api/hourly-hiring");
  return Array.isArray(res.requests) ? res.requests : [];
}

export type HourlyHiringStatus = "accepted" | "rejected" | "cancelled" | "completed";

export async function updateHourlyHiringStatus(id: string, status: HourlyHiringStatus) {
  const res = await api<{ request: ExpressHourlyHiringRequest }>(
    `/api/hourly-hiring/${id}/status`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
  return res.request;
}

export async function addHourlyTimeEntry(
  id: string,
  input: { hours: number; note?: string; workedOn?: string },
) {
  const res = await api<{ request: ExpressHourlyHiringRequest }>(
    `/api/hourly-hiring/${id}/time-entries`,
    { method: "POST", body: JSON.stringify(input) },
  );
  return res.request;
}

export async function decideHourlyTimeEntry(
  id: string,
  entryId: string,
  status: "approved" | "rejected",
) {
  const res = await api<{ request: ExpressHourlyHiringRequest }>(
    `/api/hourly-hiring/${id}/time-entries/${entryId}`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
  return res.request;
}
