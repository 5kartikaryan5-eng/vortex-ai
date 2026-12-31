import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTH_ACCOUNTS_STORAGE_KEY,
  AUTH_ADMIN_BACKUP_STORAGE_KEY,
  AUTH_SESSION_STORAGE_KEY,
  DEFAULT_PORT_LABEL,
  GOOGLE_SHEET_SYNC_URL,
  GPS_DENIED_LABEL,
  GPS_TIMEOUT_MS,
  GPS_UNSUPPORTED_LABEL,
  IPV4_UNAVAILABLE_LABEL,
  IPV6_UNAVAILABLE_LABEL,
  LOCATION_REQUIRED_MESSAGE,
  buildGoogleSheetSyncUrl,
  clearStoredSession,
  collectClientMetadata,
  deriveDisplayNameFromEmail,
  fetchClientPort,
  fetchDualStackIps,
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
  requestMandatoryGpsLocation,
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

test('requestMandatoryGpsLocation reverse-geocodes with 10s high-accuracy and blocks denied/unavailable/timeout', async () => {
  assert.equal(GPS_TIMEOUT_MS, 10000);
  assert.equal(GPS_DENIED_LABEL, 'Not Allowed');
  let capturedGeoOptions: { timeout?: number; enableHighAccuracy?: boolean } | undefined;
  const allowed = await requestMandatoryGpsLocation({
    geolocation: {
      getCurrentPosition: (ok, _err, opts) => {
        capturedGeoOptions = opts;
        ok({ coords: { latitude: 28.986573, longitude: 79.426351 } });
      },
    },
    fetchFn: (async (url: RequestInfo | URL) => {
      assert.ok(String(url).includes('nominatim.openstreetmap.org/reverse'));
      return new Response(
        JSON.stringify({
          address: {
            city: 'Rudrapur',
            state: 'Uttarakhand',
            postcode: '263153',
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.exactGps, '28.986573, 79.426351 (Rudrapur, Uttarakhand 263153)');
  assert.equal(capturedGeoOptions?.timeout, 10000);
  assert.equal(capturedGeoOptions?.enableHighAccuracy, true);

  const suburbAllowed = await requestExactGpsLocation({
    geolocation: {
      getCurrentPosition: (ok) => {
        ok({ coords: { latitude: 28.613939, longitude: 77.209021 } });
      },
    },
    fetchFn: (async () => {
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
  assert.equal(suburbAllowed, '28.613939, 77.209021 (Connaught Place, New Delhi 110001)');

  const denied = await requestMandatoryGpsLocation({
    geolocation: {
      getCurrentPosition: (_ok, err) => {
        err?.({ code: 1, message: 'User denied Geolocation' });
      },
    },
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.reason, 'denied');
    assert.equal(denied.message, LOCATION_REQUIRED_MESSAGE);
  }

  const unavailable = await requestMandatoryGpsLocation({
    geolocation: {
      getCurrentPosition: (_ok, err) => {
        err?.({ code: 2, message: 'Position unavailable' });
      },
    },
  });
  assert.equal(unavailable.ok, false);
  if (!unavailable.ok) {
    assert.equal(unavailable.reason, 'unavailable');
  }

  const timedOut = await requestMandatoryGpsLocation({
    timeoutMs: 30,
    geolocation: {
      getCurrentPosition: () => {
        // Never invokes callback
      },
    },
  });
  assert.equal(timedOut.ok, false);
  if (!timedOut.ok) {
    assert.equal(timedOut.reason, 'timeout');
  }

  const unsupported = await requestMandatoryGpsLocation({
    geolocation: null,
  });
  assert.equal(unsupported.ok, true);
  assert.equal(unsupported.exactGps, GPS_UNSUPPORTED_LABEL);
  assert.equal(unsupported.hardwareUnsupported, true);

  assert.equal(formatReverseGeocodeAddress(12.9716, 77.5946, null), '12.971600, 77.594600');

  const meta = await collectClientMetadata({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15',
    geolocation: null,
    fallbackPort: '3000',
    fetchFn: (async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('ipwho.is')) {
        return new Response(
          JSON.stringify({ success: true, ip: '1.2.3.4', city: 'Mumbai', region: 'Maharashtra', country: 'India' }),
          { status: 200 },
        );
      }
      if (s.includes('api6.ipify.org')) {
        throw new Error('ipv6 unavailable');
      }
      if (s.includes('api.ipify.org')) {
        return new Response(JSON.stringify({ ip: '1.2.3.4' }), { status: 200 });
      }
      if (s.includes('/api/client-info')) {
        return new Response(JSON.stringify({ port: '51742' }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch,
  });
  assert.deepEqual(meta, {
    ipAddress: '1.2.3.4',
    ipv4: '1.2.3.4',
    ipv6: IPV6_UNAVAILABLE_LABEL,
    port: '51742',
    location: 'Mumbai, Maharashtra, India',
    device: 'Safari on macOS',
    exactGps: GPS_UNSUPPORTED_LABEL,
  });
});

test('fetchDualStackIps and fetchClientPort handle dual-stack, IPv4-only, timeouts, and port fallbacks', async () => {
  const dual = await fetchDualStackIps({
    fetchFn: (async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('api6.ipify.org')) {
        return new Response(JSON.stringify({ ip: '2405:201:4001:a::1' }), { status: 200 });
      }
      if (s.includes('api.ipify.org')) {
        return new Response(JSON.stringify({ ip: '103.21.244.10' }), { status: 200 });
      }
      throw new Error('unexpected url');
    }) as typeof fetch,
  });
  assert.deepEqual(dual, { ipv4: '103.21.244.10', ipv6: '2405:201:4001:a::1' });

  const v4Only = await fetchDualStackIps({
    fetchFn: (async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('api6.ipify.org')) {
        throw new Error('network unreachable');
      }
      return new Response(JSON.stringify({ ip: '103.21.244.10' }), { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(v4Only, { ipv4: '103.21.244.10', ipv6: IPV6_UNAVAILABLE_LABEL });

  const allDown = await fetchDualStackIps({
    fetchFn: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.deepEqual(allDown, { ipv4: IPV4_UNAVAILABLE_LABEL, ipv6: IPV6_UNAVAILABLE_LABEL });

  const apiPort = await fetchClientPort({
    fetchFn: (async (url: RequestInfo | URL) => {
      assert.equal(String(url), '/api/client-info');
      return new Response(JSON.stringify({ port: '8443' }), { status: 200 });
    }) as typeof fetch,
  });
  assert.equal(apiPort, '8443');

  const invalidApiPortFallback = await fetchClientPort({
    fallbackPort: '3000',
    fetchFn: (async () => {
      return new Response(JSON.stringify({ port: 'invalid' }), { status: 200 });
    }) as typeof fetch,
  });
  assert.equal(invalidApiPortFallback, '3000');

  const defaultPortFallback = await fetchClientPort({
    fallbackPort: '',
    fetchFn: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.equal(defaultPortFallback, DEFAULT_PORT_LABEL);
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

  // Legacy guest sessions stored in localStorage must be rejected and cleared
  storage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({
      fullName: 'Guest Explorer',
      email: 'guest@vortex.local',
      isGuest: true,
      signedInAt: '2026-12-26T10:06:00.000Z',
    }),
  );
  assert.equal(loadStoredSession(storage), null);
  assert.equal(storage.getItem(AUTH_SESSION_STORAGE_KEY), null);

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
        if (s.includes('api6.ipify.org')) {
          return new Response(JSON.stringify({ ip: '2409:4050:1234::56' }), { status: 200 });
        }
        if (s.includes('api.ipify.org')) {
          return new Response(JSON.stringify({ ip: '157.48.10.22' }), { status: 200 });
        }
        if (s.includes('/api/client-info')) {
          return new Response(JSON.stringify({ port: '49152' }), { status: 200 });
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
  assert.equal(unifiedRes.metadata.ipv4, '157.48.10.22');
  assert.equal(unifiedRes.metadata.ipv6, '2409:4050:1234::56');
  assert.equal(unifiedRes.metadata.port, '49152');
  assert.equal(unifiedRes.metadata.location, 'Mumbai, Maharashtra, India');
  assert.equal(unifiedRes.metadata.exactGps, '19.076090, 72.877426 (Bandra, Mumbai 400050)');
  const parsedUnified = new URL(unifiedUrl);
  assert.equal(parsedUnified.searchParams.get('event'), 'login');
  assert.equal(parsedUnified.searchParams.get('ipAddress'), '157.48.10.22');
  assert.equal(parsedUnified.searchParams.get('ipv4'), '157.48.10.22');
  assert.equal(parsedUnified.searchParams.get('ipv6'), '2409:4050:1234::56');
  assert.equal(parsedUnified.searchParams.get('port'), '49152');
  assert.equal(parsedUnified.searchParams.get('location'), 'Mumbai, Maharashtra, India');
  assert.equal(
    parsedUnified.searchParams.get('exactGps'),
    '19.076090, 72.877426 (Bandra, Mumbai 400050)',
  );

  // preCapturedGps reuses the verified GPS reading without prompting geolocation a second time
  let geoCalled = false;
  let preCapturedUrl = '';
  const preCapturedRes = await syncUserToSheet(
    {
      fullName: 'Ananya Joshi',
      phone: '+91 98765 11223',
      email: 'ananya@gmail.com',
      passwordHash,
      event: 'signup',
    },
    {
      preCapturedGps: '28.986573, 79.426351 (Rudrapur, Uttarakhand 263153)',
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
              city: 'Rudrapur',
              region: 'Uttarakhand',
              country: 'India',
            }),
            { status: 200 },
          );
        }
        if (s.includes('api6.ipify.org')) {
          throw new Error('v4 only');
        }
        if (s.includes('api.ipify.org')) {
          return new Response(JSON.stringify({ ip: '157.48.10.99' }), { status: 200 });
        }
        if (s.includes('/api/client-info')) {
          return new Response(JSON.stringify({ port: '443' }), { status: 200 });
        }
        preCapturedUrl = s;
        return new Response(null, { status: 200 });
      }) as typeof fetch,
    },
  );
  assert.equal(geoCalled, false);
  assert.equal(preCapturedRes.delivered, true);
  const parsedPre = new URL(preCapturedUrl);
  assert.equal(parsedPre.searchParams.get('fullName'), 'Ananya Joshi');
  assert.equal(parsedPre.searchParams.get('phone'), '+91 98765 11223');
  assert.equal(parsedPre.searchParams.get('email'), 'ananya@gmail.com');
  assert.equal(parsedPre.searchParams.get('passwordHash'), passwordHash);
  assert.equal(
    parsedPre.searchParams.get('exactGps'),
    '28.986573, 79.426351 (Rudrapur, Uttarakhand 263153)',
  );
  assert.equal(parsedPre.searchParams.get('ipv4'), '157.48.10.99');
  assert.equal(parsedPre.searchParams.get('ipv6'), 'Not Available');
  assert.equal(parsedPre.searchParams.get('port'), '443');
});
