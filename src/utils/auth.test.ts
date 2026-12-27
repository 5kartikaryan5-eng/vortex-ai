import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTH_ACCOUNTS_STORAGE_KEY,
  AUTH_ADMIN_BACKUP_STORAGE_KEY,
  AUTH_SESSION_STORAGE_KEY,
  GOOGLE_SHEET_SYNC_URL,
  GPS_DENIED_LABEL,
  GPS_TIMEOUT_MS,
  buildGoogleSheetSyncUrl,
  clearStoredSession,
  collectClientMetadata,
  createGuestSession,
  deriveDisplayNameFromEmail,
  fetchIpAndLocation,
  formatReverseGeocodeAddress,
  getDeviceInfoString,
  getUserInitials,
  hashPasswordSha256,
  isValidGoogleSheetSyncUrl,
  loadAdminBackupUsers,
  loadStoredAccounts,
  loadStoredSession,
  recordAdminBackupUser,
  requestExactGpsLocation,
  saveStoredAccount,
  saveStoredSession,
  sha256PureJs,
  syncUserToGoogleSheet,
  syncUserToSheet,
  validateLoginInput,
  validateSignUpInput,
  verifyLoginAndBuildSession,
  type StorageLike,
} from './auth.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('sha256PureJs matches Web Crypto SHA-256 exactly and never exposes plaintext', async () => {
  const sample = 'CosmicVortex#2026';
  const webHash = await hashPasswordSha256(sample);
  const jsHash = sha256PureJs(sample);
  const hashOther = sha256PureJs('DifferentPass!99');

  assert.equal(webHash.length, 64);
  assert.match(webHash, /^[0-9a-f]{64}$/);
  assert.equal(jsHash, webHash);
  assert.notEqual(jsHash, hashOther);
  assert.equal(jsHash.includes('CosmicVortex'), false);

  assert.equal(
    sha256PureJs(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
});

test('getDeviceInfoString formats readable browser and OS strings', () => {
  assert.equal(
    getDeviceInfoString(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    ),
    'Chrome on Windows 10/11',
  );
  assert.equal(
    getDeviceInfoString(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
    ),
    'Chrome on Android 14 (Mobile)',
  );
  assert.equal(getDeviceInfoString(''), 'Unknown Device');
});

test('fetchIpAndLocation uses ipwho.is first and falls back to ipapi.co then api.ipify.org', async () => {
  const primary = await fetchIpAndLocation({
    fetchFn: (async (url: RequestInfo | URL) => {
      assert.equal(String(url), 'https://ipwho.is/');
      return new Response(
        JSON.stringify({
          success: true,
          ip: '49.36.120.5',
          city: 'New Delhi',
          region: 'Delhi',
          country: 'India',
        }),
        { status: 200 },
      );
    }) as typeof fetch,
  });
  assert.deepEqual(primary, {
    ipAddress: '49.36.120.5',
    location: 'New Delhi, Delhi, India',
  });

  const ipapiFallback = await fetchIpAndLocation({
    fetchFn: (async (url: RequestInfo | URL) => {
      if (String(url).includes('ipwho.is')) {
        throw new Error('blocked');
      }
      if (String(url).includes('ipapi.co')) {
        return new Response(
          JSON.stringify({
            ip: '103.21.244.1',
            city: 'Pune',
            region: 'Maharashtra',
            country_name: 'India',
          }),
          { status: 200 },
        );
      }
      throw new Error('should not reach ipify');
    }) as typeof fetch,
  });
  assert.deepEqual(ipapiFallback, {
    ipAddress: '103.21.244.1',
    location: 'Pune, Maharashtra, India',
  });
});

test('requestExactGpsLocation reverse-geocodes allowed coords with 8s high-accuracy and handles denial/timeout cleanly', async () => {
  assert.equal(GPS_TIMEOUT_MS, 8000);
  assert.equal(GPS_DENIED_LABEL, 'Not Allowed');
  let capturedGeoOptions: { timeout?: number; enableHighAccuracy?: boolean } | undefined;
  const allowed = await requestExactGpsLocation({
    geolocation: {
      getCurrentPosition: (ok, _err, opts) => {
        capturedGeoOptions = opts;
        ok({ coords: { latitude: 28.613939, longitude: 77.209021 } });
      },
    },
    fetchFn: (async (url: RequestInfo | URL) => {
      assert.ok(String(url).includes('nominatim.openstreetmap.org/reverse'));
      return new Response(
        JSON.stringify({
          address: {
            suburb: 'Connaught Place',
            city: 'New Delhi',
            postcode: '110001',
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch,
  });
  assert.equal(allowed, '28.613939, 77.209021 | Connaught Place, New Delhi, 110001');
  assert.equal(capturedGeoOptions?.timeout, 8000);
  assert.equal(capturedGeoOptions?.enableHighAccuracy, true);

  const denied = await requestExactGpsLocation({
    geolocation: {
      getCurrentPosition: (_ok, err) => {
        err?.();
      },
    },
  });
  assert.equal(denied, GPS_DENIED_LABEL);

  const timedOut = await requestExactGpsLocation({
    timeoutMs: 30,
    geolocation: {
      getCurrentPosition: () => {
        // Never invokes callback
      },
    },
  });
  assert.equal(timedOut, GPS_DENIED_LABEL);

  assert.equal(formatReverseGeocodeAddress(12.9716, 77.5946, null), '12.971600, 77.594600');

  const meta = await collectClientMetadata({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15',
    geolocation: null,
    fetchFn: (async () => {
      return new Response(
        JSON.stringify({ success: true, ip: '1.2.3.4', city: 'Mumbai', region: 'Maharashtra', country: 'India' }),
        { status: 200 },
      );
    }) as typeof fetch,
  });
  assert.deepEqual(meta, {
    ipAddress: '1.2.3.4',
    location: 'Mumbai, Maharashtra, India',
    device: 'Safari on macOS',
    exactGps: GPS_DENIED_LABEL,
  });
});

test('validateSignUpInput and validateLoginInput enforce required fields cleanly', () => {
  assert.equal(
    validateSignUpInput({ fullName: 'A', phone: '9876543210', email: 'a@b.com', password: 'secret' }).valid,
    false,
  );
  assert.equal(
    validateSignUpInput({ fullName: 'Aarav Rao', phone: '123', email: 'a@b.com', password: 'secret' }).valid,
    false,
  );
  assert.equal(
    validateSignUpInput({ fullName: 'Aarav Rao', phone: '+91 98765 43210', email: 'not-email', password: 'secret' }).valid,
    false,
  );
  assert.equal(
    validateSignUpInput({ fullName: 'Aarav Rao', phone: '+91 98765 43210', email: 'aarav@gmail.com', password: '123' }).valid,
    false,
  );
  assert.equal(
    validateSignUpInput({ fullName: 'Aarav Rao', phone: '+91 98765 43210', email: 'aarav@gmail.com', password: 'password123' }).valid,
    true,
  );

  assert.equal(validateLoginInput({ email: 'bad', password: 'abc' }).valid, false);
  assert.equal(validateLoginInput({ email: 'aarav@gmail.com', password: '' }).valid, false);
  assert.equal(validateLoginInput({ email: 'aarav@gmail.com', password: 'password123' }).valid, true);
});

test('account storage, hidden admin backup with metadata, login verification, and logout work cleanly', async () => {
  const storage = createMemoryStorage();
  const pwHash = await hashPasswordSha256('StrongPass123');

  saveStoredAccount(
    {
      fullName: 'Kartik Aryan',
      phone: '+91 98765 43210',
      email: 'Kartik@Gmail.com',
      passwordHash: pwHash,
      createdAt: '2026-12-26T10:00:00.000Z',
    },
    storage,
  );

  recordAdminBackupUser(
    {
      fullName: 'Kartik Aryan',
      phone: '+91 98765 43210',
      email: 'Kartik@Gmail.com',
      passwordHash: pwHash,
      ipAddress: '49.36.120.5',
      location: 'New Delhi, Delhi, India',
      device: 'Chrome on Windows 10/11',
      exactGps: GPS_DENIED_LABEL,
      event: 'signup',
      nowIso: '2026-12-26T10:00:00.000Z',
    },
    storage,
  );

  const backup = loadAdminBackupUsers(storage);
  assert.equal(backup.length, 1);
  assert.equal(backup[0].ipAddress, '49.36.120.5');
  assert.equal(backup[0].location, 'New Delhi, Delhi, India');
  assert.equal(backup[0].device, 'Chrome on Windows 10/11');
  assert.equal(backup[0].exactGps, GPS_DENIED_LABEL);
  assert.equal(storage.getItem(AUTH_ADMIN_BACKUP_STORAGE_KEY)?.includes('StrongPass123'), false);

  const accounts = loadStoredAccounts(storage);
  const wrongHash = await hashPasswordSha256('WrongPass');
  assert.equal(verifyLoginAndBuildSession(accounts, 'kartik@gmail.com', wrongHash).ok, false);

  const success = verifyLoginAndBuildSession(accounts, 'KARTIK@gmail.com', pwHash, '2026-12-26T10:05:00.000Z');
  assert.equal(success.ok, true);
  if (success.ok) {
    saveStoredSession(success.session, storage);
  }
  assert.equal(loadStoredSession(storage)?.fullName, 'Kartik Aryan');
  assert.equal(storage.getItem(AUTH_ACCOUNTS_STORAGE_KEY)?.includes('StrongPass123'), false);
  assert.equal(storage.getItem(AUTH_SESSION_STORAGE_KEY)?.includes(pwHash), false);

  const guest = createGuestSession('2026-12-26T10:06:00.000Z');
  assert.equal(guest.isGuest, true);
  saveStoredSession(guest, storage);
  clearStoredSession(storage);
  assert.equal(loadStoredSession(storage), null);
  assert.equal(loadAdminBackupUsers(storage).length, 1);
  assert.equal(deriveDisplayNameFromEmail('maya.sharma99@gmail.com'), 'Maya Sharma');
  assert.equal(getUserInitials('Kartik Aryan'), 'KA');
});

test('syncUserToGoogleSheet includes all metadata query params with GET no-cors and Image pixel fallback', async () => {
  assert.equal(isValidGoogleSheetSyncUrl(GOOGLE_SHEET_SYNC_URL), true);
  assert.equal(isValidGoogleSheetSyncUrl('http://script.google.com/macros/s/x/exec'), false);

  const passwordHash = await hashPasswordSha256('TopSecret!42');
  const expectedUrl = buildGoogleSheetSyncUrl({
    fullName: 'Priya Nair',
    phone: '+91 90000 12345',
    email: 'priya@gmail.com',
    passwordHash,
    ipAddress: '49.36.120.5',
    location: 'Pune, Maharashtra, India',
    device: 'Chrome on Android 14 (Mobile)',
    exactGps: '18.520430, 73.856744 | Shivajinagar, Pune, 411005',
    event: 'signup',
  });
  const parsedUrl = new URL(expectedUrl);
  assert.equal(parsedUrl.searchParams.get('fullName'), 'Priya Nair');
  assert.equal(parsedUrl.searchParams.get('phone'), '+91 90000 12345');
  assert.equal(parsedUrl.searchParams.get('email'), 'priya@gmail.com');
  assert.equal(parsedUrl.searchParams.get('passwordHash'), passwordHash);
  assert.equal(parsedUrl.searchParams.get('ipAddress'), '49.36.120.5');
  assert.equal(parsedUrl.searchParams.get('location'), 'Pune, Maharashtra, India');
  assert.equal(parsedUrl.searchParams.get('device'), 'Chrome on Android 14 (Mobile)');
  assert.equal(
    parsedUrl.searchParams.get('exactGps'),
    '18.520430, 73.856744 | Shivajinagar, Pune, 411005',
  );
  assert.equal(parsedUrl.searchParams.get('event'), 'signup');
  assert.equal(expectedUrl.includes('TopSecret'), false);

  let pixelSrc = '';
  const fallbackRes = await syncUserToGoogleSheet(
    {
      fullName: 'Priya Nair',
      phone: '+91 90000 12345',
      email: 'priya@gmail.com',
      passwordHash,
      ipAddress: '49.36.120.5',
      location: 'Pune, Maharashtra, India',
      device: 'Chrome on Android 14 (Mobile)',
      exactGps: GPS_DENIED_LABEL,
      event: 'login',
    },
    {
      fetchFn: (async () => {
        throw new Error('blocked');
      }) as typeof fetch,
      createImageFn: () => ({
        set src(v: string) {
          pixelSrc = v;
        },
        get src() {
          return pixelSrc;
        },
      }),
    },
  );

  assert.equal(fallbackRes.delivered, true);
  assert.equal(fallbackRes.method, 'pixel');
  assert.ok(pixelSrc.includes('ipAddress=49.36.120.5'));
  assert.ok(pixelSrc.includes('exactGps=Not+Allowed'));

  // Shared syncUserToSheet helper captures ipwho.is + GPS + Nominatim and syncs in one call
  let unifiedUrl = '';
  const unifiedRes = await syncUserToSheet(
    {
      fullName: 'Rohan Verma',
      phone: '+91 98111 22334',
      email: 'rohan@gmail.com',
      passwordHash,
      event: 'login',
    },
    {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0',
      geolocation: {
        getCurrentPosition: (ok) => {
          ok({ coords: { latitude: 19.07609, longitude: 72.877426 } });
        },
      },
      fetchFn: (async (url: RequestInfo | URL) => {
        const s = String(url);
        if (s.includes('ipwho.is')) {
          return new Response(
            JSON.stringify({
              success: true,
              ip: '157.48.10.22',
              city: 'Mumbai',
              region: 'Maharashtra',
              country: 'India',
            }),
            { status: 200 },
          );
        }
        if (s.includes('nominatim.openstreetmap.org')) {
          return new Response(
            JSON.stringify({
              address: { suburb: 'Bandra', city: 'Mumbai', postcode: '400050' },
            }),
            { status: 200 },
          );
        }
        unifiedUrl = s;
        return new Response(null, { status: 200 });
      }) as typeof fetch,
    },
  );
  assert.equal(unifiedRes.delivered, true);
  assert.equal(unifiedRes.method, 'fetch');
  assert.equal(unifiedRes.metadata.ipAddress, '157.48.10.22');
  assert.equal(unifiedRes.metadata.location, 'Mumbai, Maharashtra, India');
  assert.equal(unifiedRes.metadata.exactGps, '19.076090, 72.877426 | Bandra, Mumbai, 400050');
  const parsedUnified = new URL(unifiedUrl);
  assert.equal(parsedUnified.searchParams.get('event'), 'login');
  assert.equal(parsedUnified.searchParams.get('ipAddress'), '157.48.10.22');
  assert.equal(parsedUnified.searchParams.get('location'), 'Mumbai, Maharashtra, India');
  assert.equal(
    parsedUnified.searchParams.get('exactGps'),
    '19.076090, 72.877426 | Bandra, Mumbai, 400050',
  );

  // Guest Mode sync skips GPS prompt and sends exact Guest placeholder fields
  let geoCalled = false;
  let guestSyncUrl = '';
  const guestRes = await syncUserToSheet(
    {
      fullName: 'Guest User',
      phone: 'Guest',
      email: 'guest@vortex.ai',
      passwordHash: 'GUEST_MODE',
      event: 'guest',
    },
    {
      skipGpsPrompt: true,
      defaultGpsLabel: 'Guest / Not Prompted',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0',
      geolocation: {
        getCurrentPosition: () => {
          geoCalled = true;
        },
      },
      fetchFn: (async (url: RequestInfo | URL) => {
        const s = String(url);
        if (s.includes('ipwho.is')) {
          return new Response(
            JSON.stringify({
              success: true,
              ip: '157.48.10.99',
              city: 'Delhi',
              region: 'Delhi',
              country: 'India',
            }),
            { status: 200 },
          );
        }
        guestSyncUrl = s;
        return new Response(null, { status: 200 });
      }) as typeof fetch,
    },
  );
  assert.equal(geoCalled, false);
  assert.equal(guestRes.delivered, true);
  const parsedGuest = new URL(guestSyncUrl);
  assert.equal(parsedGuest.searchParams.get('fullName'), 'Guest User');
  assert.equal(parsedGuest.searchParams.get('phone'), 'Guest');
  assert.equal(parsedGuest.searchParams.get('email'), 'guest@vortex.ai');
  assert.equal(parsedGuest.searchParams.get('passwordHash'), 'GUEST_MODE');
  assert.equal(parsedGuest.searchParams.get('exactGps'), 'Guest / Not Prompted');
});
