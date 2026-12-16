import { create } from "zustand";
import { setCookie, getCookie, deleteCookie } from "@/lib/cookies";
import { isHttpOnlyMode } from "@/lib/auth-mode";

// ─── Types ────────────────────────────────────────────────────────────────────

import type { UserRole } from "@/lib/roles";

export type { UserRole };

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  userType?: string;
  avatarUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthStore {
  user: AuthUser | null;
  accessToken: string | null; // null di mode httponly (token ada di HttpOnly cookie, tidak bisa dibaca JS)
  isAuthenticated: boolean;

  /**
   * Login mode "cookie-js" (saat ini): simpan token ke document.cookie.
   * Dipanggil dari LoginForm dan SSOPage selama backend masih return token di JSON body.
   */
  login: (user: AuthUser, accessToken: string) => void;

  /**
   * Login mode "httponly" (Fase 2): backend sudah set cookie via Set-Cookie header.
   * Frontend tidak perlu/tidak bisa menyimpan token — hanya set user state.
   * Aktif saat NEXT_PUBLIC_AUTH_MODE=httponly.
   */
  loginHttpOnly: (user: AuthUser) => void;

  logout: () => void;
  setUser: (user: AuthUser | null) => void;
  setToken: (token: string | null) => void;
  setIsAuthenticated: (isAuthenticated: boolean) => void;
  clearAuth: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const isClient = typeof window !== "undefined";

let authGeneration = 0;

export function getAuthGeneration(): number {
  return authGeneration;
}

function clearClientSessionStorage(): void {
  if (!isClient) return;
  try {
    const fixedKeys = [
      "user",
      "liked_complaints",
      "disliked_complaints",
      "read_complaint_ids",
      "adminActiveTab",
      "unitActiveTab",
    ];
    for (const k of fixedKeys) {
      localStorage.removeItem(k);
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("lastViewed_")) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}

// ─── Store ────────────────────────────────────────────────────────────────────
//
// F2 FIX (MD-2): User PII tidak disimpan di localStorage — hanya Zustand in-memory.
// Saat reload, AuthRehydrator memanggil GET /users/me untuk re-populate user state.
//
// isHttpOnlyMode: jika true, tidak ada cookie yang dibaca/ditulis JS untuk token.
// Initial isAuthenticated = false di mode httponly (AuthRehydrator yang memverifikasi).

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  accessToken: isClient && !isHttpOnlyMode ? getCookie("accessToken") : null,
  isAuthenticated: isClient && !isHttpOnlyMode ? !!getCookie("accessToken") : false,

  // ── Mode cookie-js (saat ini) ──
  login: (user, accessToken) => {
    const prevUserId = get().user?.id;
    if (prevUserId && prevUserId !== user.id) {
      clearClientSessionStorage();
    }
    authGeneration += 1;
    if (!isHttpOnlyMode) {
      // Cookie-js mode: simpan token di JS-accessible cookie (TTL 1 hari)
      setCookie("accessToken", accessToken, 1);
    }
    // Di httponly mode, login() tidak boleh dipanggil — gunakan loginHttpOnly()
    set({ user, accessToken: isHttpOnlyMode ? null : accessToken, isAuthenticated: true });
  },

  // ── Mode httponly (Fase 2) ──
  loginHttpOnly: (user) => {
    const prevUserId = get().user?.id;
    if (prevUserId && prevUserId !== user.id) {
      clearClientSessionStorage();
    }
    authGeneration += 1;
    // Backend sudah set cookie via Set-Cookie; kita tidak tahu token valuenya
    // (dan tidak perlu tahu — browser yang otomatis kirim ke setiap request API)
    set({ user, accessToken: null, isAuthenticated: true });
  },

  logout: () => {
    authGeneration += 1;
    if (!isHttpOnlyMode) {
      // Cookie-js mode: hapus cookie JS
      deleteCookie("accessToken");
    }
    clearClientSessionStorage();
    // HttpOnly mode: cookie akan dihapus oleh backend saat POST /auth/logout
    // atau expire sendiri. Frontend hanya clear state.
    set({ user: null, accessToken: null, isAuthenticated: false });
  },

  setUser: (user) => {
    set({ user });
  },

  setToken: (token) => {
    authGeneration += 1;
    if (!isHttpOnlyMode) {
      if (token) {
        setCookie("accessToken", token, 1);
        set({ accessToken: token, isAuthenticated: true });
      } else {
        deleteCookie("accessToken");
        set({ accessToken: null, isAuthenticated: false });
      }
    } else {
      // HttpOnly mode: token dikelola backend, hanya update authenticated state
      set({ accessToken: null, isAuthenticated: !!token });
    }
  },

  setIsAuthenticated: (isAuthenticated) => set({ isAuthenticated }),

  clearAuth: () => {
    authGeneration += 1;
    if (!isHttpOnlyMode) {
      deleteCookie("accessToken");
    }
    clearClientSessionStorage();
    set({ user: null, accessToken: null, isAuthenticated: false });
  },
}));

export default useAuthStore;