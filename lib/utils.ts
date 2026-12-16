import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getSlaStatus(createdAt: string | Date) {
  const createdDate = new Date(createdAt);
  const slaDeadline = new Date(createdDate.getTime() + 48 * 60 * 60 * 1000);
  const now = new Date();
  
  const diffMs = slaDeadline.getTime() - now.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  
  if (diffHours < 0) {
    const overdueHours = Math.abs(diffHours);
    return {
      text: `SLA Terlewat ${overdueHours} Jam`,
      color: "bg-red-600 text-white",
    };
  } else if (diffHours === 0) {
    return {
      text: `Target SLA: <1 Jam`,
      color: "bg-orange-500 text-white",
    };
  } else if (diffHours <= 12) {
    return {
      text: `Target SLA: ${diffHours} Jam`,
      color: "bg-orange-500 text-white",
    };
  } else {
    return {
      text: `Target SLA: ${diffHours} Jam`,
      color: "bg-emerald-500 text-white",
    };
  }
}

/**
 * LO-5 Defense-in-depth:
 * Memvalidasi apakah URL aman untuk dimuat di <img> / <iframe> / link,
 * mencegah javascript: URI, data:text/html, atau protocol-relative XSS vectors.
 */
export function isSafeMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const cleaned = url.replace(/[\r\n\t\x00-\x1f]/g, "").trim();
  if (!cleaned) return false;
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return false;
  }
  // Izinkan http://, https://, blob:, atau path internal / (tolak // atau /\)
  return /^(https?:\/\/|blob:|\/[^\/\\])/i.test(cleaned);
}

/**
 * Validasi redirect path internal untuk mencegah open redirect (//evil.com, http://..., javascript:...).
 */
export function sanitizeInternalRedirect(
  rawUrl?: string | null,
  fallback: string = "/",
): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Sanitasi sel CSV (RFC 4180 + netralisasi formula injection Excel/Sheets).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Ekspor baris ke file CSV secara aman via Blob URL.
 */
export function downloadCsv(filename: string, rows: unknown[][]): void {
  const csvString = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csvString], {
    type: "text/csv;charset=utf-8;",
  });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", blobUrl);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
