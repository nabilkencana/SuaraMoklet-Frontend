"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/app/store/auth.store";
import { isStaffRole } from "@/lib/roles";
import FullScreenLoader from "@/components/shared/FullScreenLoader";

import AdminDashboard from "@/components/dashboard/AdminDashboard";
import UnitDashboard from "@/components/dashboard/UnitDashboard";

let isAppHydrated = false;

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const [mounted, setMounted] = useState(isAppHydrated);

  useEffect(() => {
    isAppHydrated = true;
    if (!mounted) setMounted(true);
  }, [mounted]);

  useEffect(() => {
    if (mounted) {
      if (!isAuthenticated) {
        router.replace("/login");
      } else if (user?.role === "USER") {
        router.replace("/complaints");
      }
    }
  }, [mounted, isAuthenticated, user, router]);

  if (!mounted || !isAuthenticated) {
    return <FullScreenLoader />;
  }

  // SUPERADMIN murni → selalu AdminDashboard
  if (user?.role === "SUPERADMIN") {
    return <AdminDashboard />;
  }

  // Semua PIC per unit (termasuk SUPER_PIC untuk Umum/ISO) dan UNIT_MEMBER → UnitDashboard
  if (isStaffRole(user?.role)) {
    return <UnitDashboard />;
  }

  return <FullScreenLoader />;
}
