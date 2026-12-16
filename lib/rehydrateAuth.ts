// ─── Auth Rehydration Helper ──────────────────────────────────────────────────
//
// F2 FIX (MD-2 partial): Karena user PII tidak lagi disimpan di localStorage,
// state Zustand `user` akan null setiap kali halaman di-reload.
//
// Solusi: Jika accessToken cookie masih valid, panggil GET /users/me untuk
// mengisi ulang user state dari server — tanpa menyentuh localStorage.
//
// Dipanggil dari AuthRehydrator component di app/layout.tsx (client-side mount).

import { getCookie } from "@/lib/cookies";
import useAuthStore, { getAuthGeneration } from "@/app/store/auth.store";
import { api } from "@/lib/axios";
import { isHttpOnlyMode } from "@/lib/auth-mode";

let rehydrationAttempted = false;

export async function rehydrateAuth(): Promise<void> {
  if (rehydrationAttempted) return;
  rehydrationAttempted = true;

  if (!isHttpOnlyMode) {
    const token = getCookie("accessToken");
    if (!token) return;
  }

  const store = useAuthStore.getState();
  if (store.user) return;

  const startGen = getAuthGeneration();

  try {
    const response = await api.get<any>("/users/me", { silent: true } as any);
    if (getAuthGeneration() !== startGen) return;
    const latestStore = useAuthStore.getState();
    if (latestStore.user) return;
    const u = response.data;
    latestStore.setUser({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.profilePicture || undefined,
    });
    latestStore.setIsAuthenticated(true);
  } catch {
    if (getAuthGeneration() !== startGen) return;
    useAuthStore.getState().clearAuth();
  }
}

/** Reset guard — berguna untuk testing */
export function resetRehydrationGuard(): void {
  rehydrationAttempted = false;
}
