export type UserRole =
  | "SUPERADMIN"
  | "SUPER_PIC"
  | "UNIT_PIC"
  | "PIC_SARPRAS"
  | "PIC_KURIKULUM"
  | "PIC_KESISWAAN"
  | "PIC_HUBINKOM"
  | "PIC_TATA_USAHA"
  | "UNIT_MEMBER"
  | "USER";

export const UNIT_PIC_ROLES: readonly UserRole[] = [
  "UNIT_PIC",
  "PIC_SARPRAS",
  "PIC_KURIKULUM",
  "PIC_KESISWAAN",
  "PIC_HUBINKOM",
  "PIC_TATA_USAHA",
];

export const ALL_PIC_ROLES: readonly UserRole[] = [
  "SUPER_PIC",
  ...UNIT_PIC_ROLES,
];

export const STAFF_ROLES: readonly UserRole[] = [
  "SUPERADMIN",
  ...ALL_PIC_ROLES,
  "UNIT_MEMBER",
];

export const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  SUPER_PIC: "Super PIC (ISO)",
  UNIT_PIC: "PIC Unit",
  PIC_SARPRAS: "PIC Sarpras",
  PIC_KURIKULUM: "PIC Kurikulum",
  PIC_KESISWAAN: "PIC Kesiswaan",
  PIC_HUBINKOM: "PIC Hubinkom",
  PIC_TATA_USAHA: "PIC Tata Usaha",
  UNIT_MEMBER: "Anggota Unit",
  USER: "Pengguna",
};

export const ROLE_DEFAULT_UNIT_NAME: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  SUPER_PIC: "Umum (ISO)",
  PIC_SARPRAS: "Sarpras",
  PIC_KURIKULUM: "Kurikulum",
  PIC_KESISWAAN: "Kesiswaan",
  PIC_HUBINKOM: "Hubinkom",
  PIC_TATA_USAHA: "Tata Usaha",
};

export function isUnitPicRole(role?: string | null): boolean {
  return Boolean(role && UNIT_PIC_ROLES.includes(role as UserRole));
}

export function isAnyPicRole(role?: string | null): boolean {
  return Boolean(role && ALL_PIC_ROLES.includes(role as UserRole));
}

export function isStaffRole(role?: string | null): boolean {
  return Boolean(role && STAFF_ROLES.includes(role as UserRole));
}

export function isAdminOrPicRole(role?: string | null): boolean {
  return role === "SUPERADMIN" || isAnyPicRole(role);
}

export function getRoleDisplayLabel(role?: string | null, userType?: string | null): string {
  if (!role) return "User";
  if (role === "USER") {
    if (userType === "SISWA") return "Siswa";
    if (userType === "GURU") return "Guru";
    if (userType === "ORANGTUA") return "Orangtua";
    if (userType === "KARYAWAN") return "Karyawan";
    return "User";
  }
  return ROLE_LABELS[role] || role;
}
