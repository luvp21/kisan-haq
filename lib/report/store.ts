// Reports are kept only in this browser's localStorage. Nothing goes to a server.
// Storage can be blocked (private windows, disabled site data). Every call
// reports success or failure, so the UI can say so.

import type { Report } from "./build";
import { FIELD_ORDER } from "../types";

export const STORAGE_KEY = "kisan-haq.reports.v1";
const MAX_REPORTS = 20;

function isReport(value: unknown): value is Report {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<Report>;
  if (typeof candidate.id !== "string" || typeof candidate.createdAt !== "string") {
    return false;
  }
  if (typeof candidate.fields !== "object" || candidate.fields === null) {
    return false;
  }
  return FIELD_ORDER.every((key) => key in candidate.fields!);
}

export function loadReports(): Report[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isReport) : [];
  } catch {
    // Storage is unavailable or the stored value is not valid JSON. The app
    // still works without saved reports.
    return [];
  }
}

export function saveReport(report: Report): boolean {
  try {
    const others = loadReports().filter((existing) => existing.id !== report.id);
    const next = [report, ...others].slice(0, MAX_REPORTS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function deleteAllReports(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
