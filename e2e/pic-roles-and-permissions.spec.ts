import { test, expect, Page } from '@playwright/test';

const API_URL = process.env.E2E_API_URL || 'http://localhost:4000/api';
const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3300';

async function apiLogin(email: string, password: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (res.status === 429 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 62000));
      continue;
    }
    expect(res.ok).toBeTruthy();
    return res.json();
  }
  throw new Error('apiLogin exhausted retries');
}

async function uiLoginAndGetToken(page: Page, email: string, password: string): Promise<string> {
  await page.context().clearCookies();
  await page.goto(`${BASE_URL}/login?redirect=/dashboard`);
  await page.evaluate(() => localStorage.clear());
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);

  for (let attempt = 0; attempt < 2; attempt++) {
    const [loginRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/auth/login') && r.request().method() === 'POST', { timeout: 15000 }),
      page.getByRole('button', { name: /masuk ke akun/i }).click(),
    ]);
    if (loginRes.status() === 429 && attempt === 0) {
      await page.waitForTimeout(62000);
      continue;
    }
    expect(loginRes.ok()).toBeTruthy();
    break;
  }

  await page.waitForURL((url) => url.pathname === '/dashboard', { timeout: 15000 });

  const cookies = await page.context().cookies();
  const tokenCookie = cookies.find((c) => c.name === 'accessToken');
  expect(tokenCookie?.value).toBeTruthy();
  return tokenCookie!.value;
}

test.describe('Per-unit PIC roles, restricted SUPER_PIC, and AddMemberModal text', () => {
  test.setTimeout(120000);

  let sarpraUnitId = '';
  let kurikulumUnitId = '';
  let sarpraComplaintId = '';
  let sarpraComplaintTitle = '';
  let kurikulumComplaintId = '';
  let isoComplaintId = '';
  const createdCategoryName = `KatPlaywright-${Date.now()}`;
  const convertedUserEmail = `e2e.convert.${Date.now()}@moklet.sch.id`;

  test.beforeAll(async ({}, testInfo) => {
    testInfo.setTimeout(120000);
    const siswaAuth = await apiLogin('siswa@student.smktelkom-mlg.sch.id', 'Password@123');
    const siswaToken = siswaAuth.accessToken;

    const unitsRes = await fetch(`${API_URL}/units`, {
      headers: { Authorization: `Bearer ${siswaToken}` },
    });
    expect(unitsRes.ok).toBeTruthy();
    const units = await unitsRes.json();
    const sarpraUnit = units.find((u: any) => u.name === 'Sarpras');
    const kurikulumUnit = units.find((u: any) => u.name === 'Kurikulum');
    expect(sarpraUnit).toBeTruthy();
    expect(kurikulumUnit).toBeTruthy();
    sarpraUnitId = sarpraUnit.id;
    kurikulumUnitId = kurikulumUnit.id;

    const createComplaint = async (title: string, unitId?: string) => {
      const r = await fetch(`${API_URL}/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${siswaToken}`,
        },
        body: JSON.stringify({
          title,
          content: `Konten uji E2E untuk ${title}`,
          isAnonymous: false,
          ...(unitId ? { unitId } : {}),
        }),
      });
      expect(r.ok).toBeTruthy();
      return r.json();
    };

    const ts = Date.now();
    sarpraComplaintTitle = `[E2E-SARPRA] Kursi Kelas Rusak ${ts}`;
    const cSarpra = await createComplaint(sarpraComplaintTitle, sarpraUnitId);
    const cKurikulum = await createComplaint(`[E2E-KURIKULUM] Jadwal Bentrok ${ts}`, kurikulumUnitId);
    const cIso = await createComplaint(`[E2E-ISO] Keluhan Umum Sekolah ${ts}`);

    sarpraComplaintId = cSarpra.id;
    kurikulumComplaintId = cKurikulum.id;
    isoComplaintId = cIso.id;
  });

  test('1. Admin UI shows "Jadikan PIC Setiap Unit" and converts a SUPER_PIC user assigned to Sarpras into PIC_SARPRAS', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLoginAndGetToken(page, 'admin@moklet.sch.id', 'SuperAdmin@2026');

    // Open Manajemen Pengguna -> Tambah Pengguna, check updated role options
    await page.getByRole('button', { name: /Manajemen Pengguna/i }).click();
    await page.getByRole('button', { name: /Tambah Pengguna/i }).click();

    const roleSelect = page.locator('form select').first();
    const roleOptions = await roleSelect.locator('option').allTextContents();
    expect(roleOptions).toContain('Anggota Unit');
    expect(roleOptions).toContain('PIC Unit');
    expect(roleOptions).toContain('PIC Sarpras');
    expect(roleOptions).toContain('PIC Kurikulum');
    expect(roleOptions).toContain('Super PIC (Umum / ISO)');
    expect(roleOptions).not.toContain('Super PIC');
    await page.screenshot({ path: 'test-results/screenshots/01-user-form-modal-roles.png' });

    // Create a user with SUPER_PIC via modal, then assign them to Sarpras via AddMemberModal
    await page.getByPlaceholder('Masukkan nama lengkap').fill('Calon PIC Sarpras');
    await page.getByPlaceholder('email@contoh.com').fill(convertedUserEmail);
    await page.getByPlaceholder('Minimal 8 karakter').fill('Password@123');
    await roleSelect.selectOption('SUPER_PIC');
    await page.getByRole('button', { name: /Simpan Pengguna/i }).click();
    await expect(page.getByText(/Pengguna berhasil ditambahkan/i)).toBeVisible({ timeout: 10000 });

    // Open Units tab -> Sarpras -> Tambah Anggota
    await page.getByRole('button', { name: /^Units$/i }).click();
    await page.getByRole('heading', { name: 'Sarpras', exact: true }).first().click();
    await page.getByRole('button', { name: /Tambah Anggota/i }).click();

    // Assert updated checkbox label: "Jadikan PIC Setiap Unit" (and NOT "Jadikan PIC Utama")
    await expect(page.getByText('Jadikan PIC Setiap Unit')).toBeVisible();
    await expect(page.getByText('Jadikan PIC Utama')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/screenshots/02-add-member-modal-text.png' });

    // Select the newly created user and check "Jadikan PIC Setiap Unit"
    await page.getByText('-- Cari & Pilih Pengguna --').click();
    await page.getByPlaceholder('Ketik nama atau email pengguna...').fill(convertedUserEmail);
    await page.getByRole('listbox').getByText('Calon PIC Sarpras').first().click();
    await page.locator('#modalIsPicCheck').check();
    await page.getByRole('button', { name: /Tunjuk PIC/i }).click();
    await expect(page.getByText(/Anggota berhasil ditambahkan ke unit/i)).toBeVisible({ timeout: 10000 });

    // Verify in Manajemen Pengguna that role became "PIC Sarpras"
    await page.getByRole('button', { name: /Manajemen Pengguna/i }).click();
    await page.getByPlaceholder(/Search by name/i).fill(convertedUserEmail);
    const row = page.locator('tr', { hasText: convertedUserEmail });
    await expect(row).toContainText('PIC Sarpras');
    await page.screenshot({ path: 'test-results/screenshots/03-converted-pic-sarpras-row.png' });
  });

  test('2. PIC_SARPRAS sees only Sarpras complaints, can manage categories and reopen, and is blocked from Superadmin/other units', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const sarpraToken = await uiLoginAndGetToken(page, 'pic.sarpra@moklet.sch.id', 'Password@123');

    // Must be on UnitDashboard, NOT AdminDashboard
    await expect(page.getByRole('heading', { name: 'Dashboard Unit' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('PIC Sarpras').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Manajemen Pengguna/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /WhatsApp Bot/i })).toHaveCount(0);

    // Sees Sarpras complaint, does NOT see Kurikulum or ISO complaint
    await expect(page.getByText('[E2E-SARPRA]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('[E2E-KURIKULUM]')).toHaveCount(0);
    await expect(page.getByText('[E2E-ISO]')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/screenshots/04-pic-sarpras-dashboard.png' });

    // Can add category inside PublishCategoryModal and publish Sarpras complaint
    const sarpraRow = page.locator('tr', { hasText: sarpraComplaintTitle }).first();
    await sarpraRow.getByRole('button', { name: /Publikasikan/i }).click();
    await expect(page.getByRole('heading', { name: 'Publikasi Keluhan' })).toBeVisible();
    const publishModal = page.locator('div.fixed.inset-0').last();
    const addCatBtn = publishModal.getByRole('button', { name: /Tambah/i });
    await expect(addCatBtn).toBeVisible();
    await addCatBtn.click();
    await publishModal.getByPlaceholder('Kategori baru...').fill(createdCategoryName);
    await publishModal.getByRole('button', { name: /^Simpan$/i }).click();
    await expect(page.getByText(/Kategori berhasil ditambahkan/i)).toBeVisible({ timeout: 10000 });
    await publishModal.getByRole('button', { name: /^Publikasikan$/i }).click();
    await expect(page.getByText(/Keluhan Dipublikasikan/i)).toBeVisible({ timeout: 10000 });

    // Open Sarpras complaint detail -> close directly -> reopen!
    await page.goto(`${BASE_URL}/dashboard/complaints/${sarpraComplaintId}`);
    await expect(page.getByText('[E2E-SARPRA]').first()).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Tutup keluhan langsung/i }).click();
    await page.locator('textarea').last().fill('Perbaikan kursi sudah selesai dilakukan tim Sarpras.');
    await page.getByRole('button', { name: /Tutup Keluhan Sekarang/i }).click();

    // After DONE, "Buka Kembali (Reopen)" must be visible and clickable for PIC_SARPRAS
    const reopenBtn = page.getByRole('button', { name: /Buka Kembali \(Reopen\)/i });
    await expect(reopenBtn).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: 'test-results/screenshots/05-pic-sarpras-reopen-visible.png' });
    await reopenBtn.click();
    await expect(page.getByText(/SEDANG DIPROSES/i)).toBeVisible({ timeout: 10000 });

    // Backend permission checks for PIC_SARPRAS
    const headers = { Authorization: `Bearer ${sarpraToken}` };
    const meRes = await fetch(`${API_URL}/users/me`, { headers });
    expect((await meRes.json()).role).toBe('PIC_SARPRAS');

    expect((await fetch(`${API_URL}/users`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/stats`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/audit-logs`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/whatsapp/status`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${kurikulumComplaintId}/detail-admin`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${sarpraComplaintId}`, { method: 'DELETE', headers })).status).toBe(403);
  });

  test('3. SUPER_PIC is restricted to Umum (ISO) only and has zero Superadmin privileges', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const isoToken = await uiLoginAndGetToken(page, 'superpic@moklet.sch.id', 'Password@123');

    // Must land on UnitDashboard, NOT AdminDashboard, and must NOT have Super Admin toggle
    await expect(page.getByRole('heading', { name: 'Dashboard Unit' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Super PIC (ISO)').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Manajemen Pengguna/i })).toHaveCount(0);

    // Click sidebar footer profile card -> must NOT show "Super Admin" mode switch
    await page.locator('aside button', { hasText: 'Super PIC (ISO)' }).click();
    await expect(page.getByText('Ganti Mode Akses')).toHaveCount(0);
    await expect(page.getByText('Keluar dari Portal')).toBeVisible();
    await page.screenshot({ path: 'test-results/screenshots/06-super-pic-restricted-iso.png' });

    // Sees ISO unassigned complaint, does NOT see Sarpras or Kurikulum complaints
    await expect(page.getByText('[E2E-ISO]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('[E2E-SARPRA]')).toHaveCount(0);
    await expect(page.getByText('[E2E-KURIKULUM]')).toHaveCount(0);

    // Backend RBAC verification: SUPER_PIC gets 403 on all Superadmin-only and non-ISO unit endpoints
    const headers = { Authorization: `Bearer ${isoToken}` };
    const meRes = await fetch(`${API_URL}/users/me`, { headers });
    expect((await meRes.json()).role).toBe('SUPER_PIC');

    expect((await fetch(`${API_URL}/users`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/stats`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/audit-logs`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/whatsapp/status`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/notifications/templates`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/notifications/whatsapp-logs`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${sarpraComplaintId}/detail-admin`, { headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${sarpraComplaintId}`, { method: 'DELETE', headers })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${isoComplaintId}/detail-admin`, { headers })).status).toBe(200);
  });

  test('4. UNIT_MEMBER sees Sarpras unit complaints but cannot publish or reopen', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const memberToken = await uiLoginAndGetToken(page, 'member.sarpra@moklet.sch.id', 'Password@123');

    await expect(page.getByRole('heading', { name: 'Dashboard Unit' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Anggota Unit').first()).toBeVisible();
    await expect(page.getByText('[E2E-SARPRA]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('columnheader', { name: 'Visibility' })).toHaveCount(0);

    const headers = {
      Authorization: `Bearer ${memberToken}`,
      'Content-Type': 'application/json',
    };
    expect((await fetch(`${API_URL}/categories`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: `BlockedCat-${Date.now()}` }),
    })).status).toBe(403);
    expect((await fetch(`${API_URL}/complaints/${sarpraComplaintId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'DONE' }),
    })).status).toBe(403);
  });
});
