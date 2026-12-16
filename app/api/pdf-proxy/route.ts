import { NextRequest, NextResponse } from "next/server";

/**
 * C-02 Fix: SSRF via PDF Proxy
 *
 * Sebelumnya: fetch(fileUrl) tanpa validasi apapun → attacker bisa probe internal network.
 * Sekarang: hanya izinkan URL dari hostname yang terdaftar di ALLOWED_PDF_HOSTS (env-driven).
 *
 * Proteksi berlapis:
 * 1. Skema HARUS https:// (bukan http://, file://, ftp://, dsb.)
 * 2. Hostname HARUS match salah satu dari ALLOWED_PDF_HOSTS
 * 3. Block private/loopback ranges secara eksplisit sebagai defense-in-depth
 */

// Baca allowlist dari env. Default: hostname PUBLIC_FILE_URL (S3 bucket kita).
// Format: comma-separated hostnames, tanpa protokol.
// Contoh: ALLOWED_PDF_HOSTS=s3-suaramoklet.open-preview.my.id,assets.suaramoklet.sch.id
const MAX_PROXY_BYTES = 15 * 1024 * 1024;
const ALLOWED_PROXY_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function getAllowedHosts(): string[] {
  const envHosts = process.env.ALLOWED_PDF_HOSTS;
  if (envHosts) {
    return envHosts.split(",").map((h) => h.trim()).filter(Boolean);
  }
  try {
    const publicFileUrl =
      process.env.PUBLIC_FILE_URL ||
      process.env.NEXT_PUBLIC_PUBLIC_FILE_URL ||
      "";
    if (publicFileUrl) {
      return [new URL(publicFileUrl).hostname];
    }
  } catch {
    // ignore parse error
  }
  return [];
}

function getConfiguredDevOrigin(): URL | null {
  if (process.env.NODE_ENV !== "development") return null;
  const raw =
    process.env.PUBLIC_FILE_URL ||
    process.env.NEXT_PUBLIC_PUBLIC_FILE_URL ||
    "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

// Regex untuk mendeteksi IP private/loopback/link-local
const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^169\.254\./, // Link-local / cloud metadata
  /^::1$/,       // IPv6 loopback
  /^\[::1\]$/,
  /^fd[0-9a-f]{2}:/i, // IPv6 private
];

function isPrivateHost(hostname: string): boolean {
  return PRIVATE_IP_PATTERNS.some((re) => re.test(hostname));
}

function isUrlSafe(rawUrl: string): { safe: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { safe: false, reason: "URL tidak valid" };
  }

  const allowedHosts = getAllowedHosts();

  // Izinkan MinIO/storage loopback lokal yang terdaftar eksplisit hanya di development
  const devOrigin = getConfiguredDevOrigin();
  if (
    process.env.NODE_ENV === "development" &&
    parsed.protocol === "http:" &&
    ((devOrigin &&
      parsed.hostname === devOrigin.hostname &&
      parsed.port === devOrigin.port) ||
      ((parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
        allowedHosts.includes(parsed.hostname)))
  ) {
    return { safe: true };
  }

  if (parsed.protocol !== "https:") {
    return { safe: false, reason: "Hanya protokol https:// yang diizinkan" };
  }

  if (isPrivateHost(parsed.hostname)) {
    return { safe: false, reason: "Akses ke host internal tidak diizinkan" };
  }

  if (allowedHosts.length === 0) {
    return { safe: false, reason: "PDF proxy belum dikonfigurasi (ALLOWED_PDF_HOSTS tidak di-set)" };
  }

  if (!allowedHosts.includes(parsed.hostname)) {
    return {
      safe: false,
      reason: `Host '${parsed.hostname}' tidak ada dalam daftar yang diizinkan`,
    };
  }

  return { safe: true };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const fileUrl = searchParams.get("url");

  if (!fileUrl) {
    return new NextResponse("Missing url parameter", { status: 400 });
  }

  const { safe, reason } = isUrlSafe(fileUrl);
  if (!safe) {
    return new NextResponse(`Invalid url: ${reason}`, { status: 400 });
  }

  try {
    const response = await fetch(fileUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return new NextResponse(`Failed to fetch file: ${response.status}`, {
        status: response.status,
      });
    }

    const declaredLength = Number(response.headers.get("content-length") || "0");
    if (declaredLength > MAX_PROXY_BYTES) {
      return new NextResponse("File exceeds maximum allowed size", { status: 413 });
    }

    const rawContentType = (response.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_PROXY_MIMES.has(rawContentType)) {
      return new NextResponse("Unsupported media type", { status: 415 });
    }

    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_PROXY_BYTES) {
            await reader.cancel().catch(() => undefined);
            return new NextResponse("File exceeds maximum allowed size", { status: 413 });
          }
          chunks.push(value);
        }
      }
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const isPdf = rawContentType === "application/pdf";

    return new NextResponse(combined.buffer, {
      status: 200,
      headers: {
        "Content-Type": rawContentType,
        "Content-Disposition": isPdf ? 'inline; filename="document.pdf"' : "inline",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Failed to load document", { status: 502 });
  }
}
