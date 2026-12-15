import { test, expect } from '@playwright/test';

function makeMockAdminToken() {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ id: 'admin-super-id', role: 'SUPERADMIN', exp: Math.floor(Date.now() / 1000) + 86400 }),
  ).toString('base64url');
  return `${header}.${payload}.mock-signature`;
}

const SAMPLE_QR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('WhatsApp Bot post-scan reconnect and offline diagnostics', () => {
  test('survives transient Baileys post-scan restart and transitions from QR scan to ONLINE', async ({
    page,
    context,
  }) => {
    await context.addCookies([
      { name: 'accessToken', value: makeMockAdminToken(), domain: 'localhost', path: '/' },
    ]);

    await page.route('**/users/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'admin-super-id',
          name: 'Super Admin',
          email: 'admin@moklet.sch.id',
          role: 'SUPERADMIN',
          userType: 'KARYAWAN',
          isActive: true,
        }),
      }),
    );

    await page.route('**/units', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/complaints**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/stats**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"total":0}' }),
    );
    await page.route('**/users', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/audit-logs**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":[]}' }),
    );
    await page.route('**/notifications**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/notifications/whatsapp-logs**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], meta: { totalPages: 1 } }),
      }),
    );
    await page.route('**/notifications/templates**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );

    let phase: 'disconnected' | 'qr' | 'restarting' | 'open' = 'disconnected';
    let statusPollCount = 0;
    let qrServed = false;

    await page.route('**/whatsapp/init', async (route) => {
      phase = 'qr';
      statusPollCount = 0;
      qrServed = false;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    });

    await page.route('**/whatsapp/qrcode', async (route) => {
      if (phase === 'qr') {
        qrServed = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: { qrBase64: SAMPLE_QR, expiresInSeconds: 45 },
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { qrBase64: null } }),
        });
      }
    });

    await page.route('**/whatsapp/status', async (route) => {
      if (phase === 'disconnected') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { connectionStatus: 'close' } }),
        });
        return;
      }

      statusPollCount += 1;
      if (phase === 'qr') {
        // Keep showing QR until QR has been rendered, then simulate Baileys post-scan restart 515
        if (qrServed && statusPollCount >= 3) {
          phase = 'restarting';
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { connectionStatus: 'connecting' } }),
        });
        return;
      }

      if (phase === 'restarting') {
        phase = 'open';
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Transient post-scan restart 515' }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            connectionStatus: 'open',
            connectedAt: Date.now() - 5000,
            user: { id: '6281234567890:1@s.whatsapp.net', name: 'Bot SuaraMoklet' },
          },
        }),
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem('adminActiveTab', 'whatsapp');
    });

    await page.goto('/dashboard');
    await expect(page.getByText('Status: DISCONNECTED')).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: /Dapatkan QR/i }).click();
    await expect(page.getByAltText('WhatsApp QR Code')).toBeVisible({ timeout: 10000 });

    // Even with a transient 503 restart poll right after scan, UI recovers cleanly to ONLINE
    await expect(page.getByText('Status: ONLINE')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Bot SuaraMoklet')).toBeVisible();
    await expect(page.getByText(/6281234567890/)).toBeVisible();
  });

  test('displays diagnostic error and recovery buttons when WA Gateway is unreachable', async ({
    page,
    context,
  }) => {
    await context.addCookies([
      { name: 'accessToken', value: makeMockAdminToken(), domain: 'localhost', path: '/' },
    ]);

    await page.route('**/users/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'admin-super-id',
          name: 'Super Admin',
          email: 'admin@moklet.sch.id',
          role: 'SUPERADMIN',
          userType: 'KARYAWAN',
          isActive: true,
        }),
      }),
    );
    await page.route('**/units', (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/complaints**', (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/stats**', (route) => route.fulfill({ status: 200, body: '{"total":0}' }));
    await page.route('**/users', (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/audit-logs**', (route) => route.fulfill({ status: 200, body: '{"data":[]}' }));
    await page.route('**/notifications**', (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/whatsapp/status', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Layanan WhatsApp Gateway (http://localhost:5001) sedang tidak tersedia [ECONNREFUSED]',
        }),
      }),
    );

    await page.addInitScript(() => {
      localStorage.setItem('adminActiveTab', 'whatsapp');
    });

    await page.goto('/dashboard');
    await expect(page.getByText('Status: OFFLINE')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/ECONNREFUSED/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Muat Ulang Status/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Coba Hubungkan/i })).toBeVisible();
  });
});
