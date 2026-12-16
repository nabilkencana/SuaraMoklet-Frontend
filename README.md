# 📣 SuaraMoklet Frontend

> **Your Voice, Better School**  
> Platform pengaduan dan penyampaian aspirasi warga SMK Telkom Malang secara digital, transparan, dan terstruktur.

---

[![Next.js](https://img.shields.io/badge/Next.js-16.2.9-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4.0-06B6D4?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Zustand](https://img.shields.io/badge/Zustand-State_Management-blue?style=for-the-badge)](https://github.com/pmndrs/zustand)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)

## 📝 Ringkasan Proyek

**SuaraMoklet** memfasilitasi komunikasi dua arah yang transparan antara warga sekolah (siswa, orang tua, guru, dan karyawan) dengan unit tata kelola sekolah terkait sarana prasarana, kesiswaan, kurikulum, hubungan industri (hubin), tata usaha, dan ISO.

Aplikasi frontend ini dibangun menggunakan **Next.js 16 (App Router)**, **React 19**, dan **Tailwind CSS v4**.

---

## ⚡ Fitur Utama

### 🔒 1. Autentikasi, SSO & Keamanan Tingkat Edge
- **Role-Based Access Control (RBAC)**: Pembagian akses berdasarkan peran `USER`, `UNIT_MEMBER`, `UNIT_PIC`, `SUPER_PIC`, dan `SUPERADMIN`.
- **Edge Route Protection (`proxy.ts`)**: Validasi keberadaan dan masa berlaku token JWT pada rute terlindungi sebelum React dirender.
- **Session & Rehydration**: State user disimpan in-memory via Zustand (`auth.store.ts`), lalu direhidrasi ulang saat reload melalui `GET /users/me` (`AuthRehydrator`). Mendukung mode `cookie-js` (default) maupun `httponly` (`NEXT_PUBLIC_AUTH_MODE=httponly`).
- **Google OAuth & SSO Moklet App**: Login via email/password, Google Identity Services (`/auth/google`), dan SSO exchange (`/sso`).

### 📝 2. Formulir Pengaduan Multi-Step & Opsi Anonim
- Wizard pengaduan interaktif langkah-demi-langkah (`ComplaintWizard`).
- Opsi **Kirim Sebagai Anonim** dengan penyensoran identitas pelapor.
- Unggah lampiran bukti gambar/dokumen PDF dengan kompresi gambar sisi klien (`browser-image-compression`) dan preview PDF (`pdfjs-dist`).

### 📈 3. Eksplorasi, Dukungan & Keluhan Populer
- Halaman eksplorasi & pencarian (`/search`) serta daftar keluhan populer di landing page (`/`) berdasarkan jumlah dukungan (`supports`).
- Interaksi **Like / Dislike** pada keluhan publik.

### 💬 4. Diskusi Interaktif & Komentar Bertingkat
- Komentar bertingkat (*comment threading*) lengkap dengan lampiran gambar pada halaman detail keluhan (`/complaints/[id]` dan `/dashboard/complaints/[id]`).

### ⏳ 5. Visual Timeline Penanganan Keluhan
- Status operasional aktual: `NEW` -> `OPEN` -> `DONE`.
- Visualisasi tahapan perubahan status, forwarding, kolaborasi unit, dan rating dalam komponen `Timeline`.

### 📊 6. Dashboard Khusus Peran
- **Pelapor (`/complaints`)**: Memantau riwayat pengaduan pribadi, statistik status, komentar, dan memberi rating setelah selesai.
- **Unit PIC, Member & Koordinator ISO (`/dashboard`)**: Mengelola keluhan unit, meneruskan (*forward*) antar unit, mengajak kolaborasi unit lain, mengubah visibilitas & kategori, serta memperbarui status dan solusi.
- **Superadmin (`/dashboard`, `/admin`)**: Mengelola metrik global, seluruh keluhan, unit & keanggotaan, CRUD user & bulk import Excel/CSV, konfigurasi auto-close, WhatsApp gateway/template/log, dan audit log.

---

## 🛠️ Stack Teknologi

* **Core Framework:** Next.js 16.2.9 (App Router)
* **Library UI/UX:** React 19, Lucide React, GSAP, Motion / Framer Motion, Lenis
* **Styling:** Tailwind CSS v4 & PostCSS
* **State Management:** Zustand 5.0.14
* **HTTP Client:** Axios 1.18.1 (dengan interceptor token & silent refresh)
* **Form & Validasi:** React Hook Form & Zod
* **Notifikasi Toast:** Sonner

---

## 📂 Struktur Direktori

```text
Frontend/
├── app/                      # App Router pages & stores
│   ├── (auth)/               # Halaman login & register
│   ├── admin/                # Redirect ke /dashboard
│   ├── api/                  # Next.js route handlers (auth/refresh, pdf-proxy)
│   ├── complaints/           # Daftar keluhan saya, buat keluhan, detail keluhan
│   ├── dashboard/            # Dashboard staf/admin & detail keluhan unit
│   ├── iso/                  # Redirect ke /dashboard
│   ├── profile/              # Profil & preferensi notifikasi user
│   ├── search/               # Pencarian & eksplorasi keluhan publik
│   ├── sso/                  # Handler SSO callback Moklet App
│   ├── store/                # Zustand stores (auth.store.ts, role-view.store.ts)
│   ├── help/, privacy/, terms/, credits/
│   ├── layout.tsx
│   └── page.tsx              # Landing page
├── components/               # Komponen UI reusable (auth, comments, common, complaints, dashboard, landing, notifications, search, shared, ui)
├── features/profile/         # Komponen fitur profil & ubah password
├── hooks/                    # Custom React hooks (useComments, useComplaint, useProfile)
├── lib/                      # Utilitas API client, Axios, cookies, roles, auth-mode, rehydrateAuth
├── public/                   # Aset statis (images, videos, cmaps, logo, pdf.worker.min.mjs)
├── types/                    # Definisi tipe TypeScript
├── proxy.ts                  # Edge proxy & RBAC route protection
├── next.config.ts            # Security headers, CSP, image remotePatterns
└── package.json
```

---

## 🚀 Langkah Instalasi & Menjalankan Lokal

### 1. Prasyarat
- **Node.js** (v18.x atau terbaru)
- **npm**

### 2. Instalasi Dependensi
```bash
cd Frontend
npm install
```

### 3. Konfigurasi Environment Variables
Salin file `env.example` menjadi `.env`:
```bash
cp env.example .env
```
Sesuaikan nilai variabel di `.env`:
```env
NEXT_PUBLIC_API_URL="http://localhost:3000/api"
NEXT_PUBLIC_GOOGLE_CLIENT_ID="your-google-oauth-client-id.apps.googleusercontent.com"
```

### 4. Menjalankan Server Pengembangan
```bash
npm run dev
```
Server berjalan di [http://localhost:3300](http://localhost:3300).

### 5. Build Produksi
```bash
npm run build
npm run start
```

---

## 🔗 Integrasi Backend

Frontend berkomunikasi dengan [Backend](../Backend) (NestJS, Prisma ORM, MySQL/MariaDB). Pastikan service Backend sudah aktif sebelum mengakses fitur autentikasi dan pengaduan.
