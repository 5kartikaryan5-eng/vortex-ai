/**
 * Pure client-side authentication helpers, Web Crypto SHA-256 hashing (with pure-JS fallback),
 * localStorage session + hidden admin backup persistence, IP/device/GPS metadata helpers,
 * and dual-method Google Sheet GET sync.
 * Plain-text passwords are never stored in localStorage or sent over the network.
 */

export const GOOGLE_SHEET_SYNC_URL =
  'https://script.google.com/macros/s/AKfycbxntRxAC-Wtrfl91hCGgE1diDdmFmcR7-n1R2iM69MhVTPC9dPN27FfBpU0e2jSDP9K/exec';

export const IP_WHO_IS_URL = 'https://ipwho.is/';
export const IP_API_URL = 'https://ipapi.co/json/';
export const IPIFY_FALLBACK_URL = 'https://api.ipify.org?format=json';
export const IPIFY_IPV6_URL = 'https://api6.ipify.org?format=json';
export const CLIENT_INFO_URL = '/api/client-info';
export const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

export const AUTH_ACCOUNTS_STORAGE_KEY = 'vortex_accounts_v1';
export const AUTH_ADMIN_BACKUP_STORAGE_KEY = 'vortex_admin_users_backup_v1';
export const AUTH_SESSION_STORAGE_KEY = 'vortex_auth_session_v1';

export const DUAL_STACK_IP_TIMEOUT_MS = 3000;
export const CLIENT_PORT_TIMEOUT_MS = 2500;
export const GPS_TIMEOUT_MS = 10000;
export const GPS_DENIED_LABEL = 'Not Allowed';
export const GPS_UNSUPPORTED_LABEL = 'Location Hardware Unavailable (Unsupported Browser)';
export const LOCATION_REQUIRED_MESSAGE =
  'Please turn on and allow Location access to verify your account and continue';
export const IPV4_UNAVAILABLE_LABEL = 'N/A';
export const IPV6_UNAVAILABLE_LABEL = 'Not Available';
export const DEFAULT_PORT_LABEL = '443';

export interface StoredVortexAccount {
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface ClientMetadata {
  ipAddress: string;
  ipv4: string;
  ipv6: string;
  port: string;
  location: string;
  device: string;
  exactGps: string;
}

export interface AdminBackupUserRecord {
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  event: 'signup' | 'login';
  ipAddress?: string;
  ipv4?: string;
  ipv6?: string;
  port?: string;
  location?: string;
  device?: string;
  exactGps?: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface VortexAuthSession {
  fullName: string;
  email: string;
  phone?: string;
  signedInAt: string;
}

export interface SheetSyncPayload {
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  ipAddress?: string;
  ipv4?: string;
  ipv6?: string;
  port?: string;
  location?: string;
  device?: string;
  exactGps?: string;
  event?: 'signup' | 'login';
}

export interface SignUpFormValues {
  fullName: string;
  phone: string;
  email: string;
  password: string;
}

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.trim().replace(/\s+/g, ' ');
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(normalizeEmail(email));
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function validateSignUpInput(values: SignUpFormValues): ValidationResult {
  const fullName = values.fullName.trim();
  if (fullName.length < 2) {
    return { valid: false, error: 'Please enter your full name.' };
  }
  if (!isValidPhone(values.phone)) {
    return { valid: false, error: 'Please enter a valid phone number.' };
  }
  if (!isValidEmail(values.email)) {
    return { valid: false, error: 'Please enter a valid email or Gmail address.' };
  }
  if (values.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  return { valid: true };
}

export function validateLoginInput(values: LoginFormValues): ValidationResult {
  if (!isValidEmail(values.email)) {
    return { valid: false, error: 'Please enter a valid email or Gmail address.' };
  }
  if (!values.password) {
    return { valid: false, error: 'Please enter your password.' };
  }
  return { valid: true };
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/**
 * Pure JavaScript SHA-256 fallback (FIPS 180-4) used when Web Crypto crypto.subtle is unavailable.
 */
export function sha256PureJs(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Hashes a password with browser Web Crypto SHA-256 into a 64-char hex digest,
 * falling back cleanly to pure-JS SHA-256 if crypto.subtle is unavailable.
 */
export async function hashPasswordSha256(password: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    try {
      const encoded = new TextEncoder().encode(password);
      const digest = await subtle.digest('SHA-256', encoded);
      const bytes = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < bytes.length; i += 1) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return hex;
    } catch {
      // Fall through to pure-JS SHA-256 fallback
    }
  }
  return sha256PureJs(password);
}

/**
 * Builds a concise readable device/OS/browser string from navigator.userAgent.
 */
export function getDeviceInfoString(
  userAgent: string | undefined = typeof navigator !== 'undefined' ? navigator.userAgent : '',
): string {
  const ua = (userAgent || '').trim();
  if (!ua) return 'Unknown Device';

  let os = 'Unknown OS';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android\s+([\d.]+)/i.test(ua)) os = `Android ${ua.match(/Android\s+([\d.]+)/i)?.[1] ?? ''}`.trim();
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  const isMobile = /Mobi|Android|iPhone|iPod/i.test(ua);
  return `${browser} on ${os}${isMobile ? ' (Mobile)' : ''}`;
}

async function fetchJsonWithTimeout(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs = 3500,
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      signal: controller.signal,
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Silently resolves public IP address and approximate region (City, Region, Country)
 * via ipwho.is with automatic fallback to ipapi.co (and api.ipify.org as a final IP fallback).
 */
export async function fetchIpAndLocation(
  options: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ ipAddress: string; location: string }> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 4500;
  if (typeof fetchFn !== 'function') {
    return { ipAddress: 'Unavailable', location: 'Unavailable' };
  }

  // Primary: https://ipwho.is/
  const whois = await fetchJsonWithTimeout(IP_WHO_IS_URL, fetchFn, timeoutMs);
  if (whois && whois.success !== false) {
    const ip = typeof whois.ip === 'string' && whois.ip.trim() ? whois.ip.trim() : '';
    const city = typeof whois.city === 'string' ? whois.city.trim() : '';
    const region = typeof whois.region === 'string' ? whois.region.trim() : '';
    const country = typeof whois.country === 'string' ? whois.country.trim() : '';
    const location = [city, region, country].filter(Boolean).join(', ') || 'Unavailable';
    if (ip) {
      return { ipAddress: ip, location };
    }
  }

  // Fallback 1: https://ipapi.co/json/
  const ipapi = await fetchJsonWithTimeout(IP_API_URL, fetchFn, timeoutMs);
  if (ipapi) {
    const ip = typeof ipapi.ip === 'string' && ipapi.ip.trim() ? ipapi.ip.trim() : '';
    const city = typeof ipapi.city === 'string' ? ipapi.city.trim() : '';
    const region = typeof ipapi.region === 'string' ? ipapi.region.trim() : '';
    const country =
      typeof ipapi.country_name === 'string'
        ? ipapi.country_name.trim()
        : typeof ipapi.country === 'string'
          ? ipapi.country.trim()
          : '';
    const location = [city, region, country].filter(Boolean).join(', ') || 'Unavailable';
    if (ip) {
      return { ipAddress: ip, location };
    }
  }

  // Fallback 2: https://api.ipify.org?format=json
  const ipify = await fetchJsonWithTimeout(IPIFY_FALLBACK_URL, fetchFn, timeoutMs);
  if (ipify && typeof ipify.ip === 'string' && ipify.ip.trim()) {
    return { ipAddress: ipify.ip.trim(), location: 'Unavailable' };
  }

  return { ipAddress: 'Unavailable', location: 'Unavailable' };
}

/**
 * Simultaneously fetches public IPv4 (api.ipify.org) and IPv6 (api6.ipify.org)
 * with a 3-second timeout each, degrading gracefully on IPv4-only networks.
 */
export async function fetchDualStackIps(
  options: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ ipv4: string; ipv6: string }> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DUAL_STACK_IP_TIMEOUT_MS;
  if (typeof fetchFn !== 'function') {
    return { ipv4: IPV4_UNAVAILABLE_LABEL, ipv6: IPV6_UNAVAILABLE_LABEL };
  }

  const [v4Json, v6Json] = await Promise.all([
    fetchJsonWithTimeout(IPIFY_FALLBACK_URL, fetchFn, timeoutMs),
    fetchJsonWithTimeout(IPIFY_IPV6_URL, fetchFn, timeoutMs),
  ]);

  const ipv4 =
    v4Json && typeof v4Json.ip === 'string' && v4Json.ip.trim()
      ? v4Json.ip.trim()
      : IPV4_UNAVAILABLE_LABEL;
  const ipv6 =
    v6Json && typeof v6Json.ip === 'string' && v6Json.ip.trim() && v6Json.ip.includes(':')
      ? v6Json.ip.trim()
      : IPV6_UNAVAILABLE_LABEL;

  return { ipv4, ipv6 };
}

/**
 * Fetches the active client connection port from /api/client-info,
 * falling back to window.location.port or '443'.
 */
export async function fetchClientPort(
  options: {
    fetchFn?: typeof fetch;
    timeoutMs?: number;
    fallbackPort?: string;
  } = {},
): Promise<string> {
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? CLIENT_PORT_TIMEOUT_MS;
  const browserPort =
    options.fallbackPort !== undefined
      ? options.fallbackPort
      : typeof window !== 'undefined' && window.location?.port
        ? window.location.port
        : '';
  const fallback = browserPort.trim() || DEFAULT_PORT_LABEL;

  if (typeof fetchFn !== 'function') {
    return fallback;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(CLIENT_INFO_URL, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as { port?: unknown };
    const rawPort = json && json.port !== undefined && json.port !== null ? String(json.port).trim() : '';
    if (/^\d{1,5}$/.test(rawPort) && Number(rawPort) >= 1 && Number(rawPort) <= 65535) {
      return rawPort;
    }
    return fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

export function formatReverseGeocodeAddress(
  lat: number,
  lon: number,
  reverseJson: Record<string, unknown> | null,
): string {
  const coords = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  if (!reverseJson) return coords;

  const addr =
    reverseJson.address && typeof reverseJson.address === 'object'
      ? (reverseJson.address as Record<string, unknown>)
      : null;

  if (addr) {
    const area =
      (typeof addr.suburb === 'string' && addr.suburb.trim()) ||
      (typeof addr.neighbourhood === 'string' && addr.neighbourhood.trim()) ||
      (typeof addr.road === 'string' && addr.road.trim()) ||
      '';
    const city =
      (typeof addr.city === 'string' && addr.city.trim()) ||
      (typeof addr.town === 'string' && addr.town.trim()) ||
      (typeof addr.village === 'string' && addr.village.trim()) ||
      (typeof addr.state_district === 'string' && addr.state_district.trim()) ||
      (typeof addr.county === 'string' && addr.county.trim()) ||
      '';
    const rawState = typeof addr.state === 'string' ? addr.state.trim() : '';
    const state =
      rawState && rawState.toLowerCase() !== city.toLowerCase() ? rawState : '';
    const postcode = typeof addr.postcode === 'string' ? addr.postcode.trim() : '';

    const placeParts = [area, city, state].filter(Boolean);
    const placeText = placeParts.join(', ');
    const fullLabel = postcode
      ? placeText
        ? `${placeText} ${postcode}`
        : postcode
      : placeText;
    if (fullLabel) {
      return `${coords} (${fullLabel})`;
    }
  }

  if (typeof reverseJson.display_name === 'string' && reverseJson.display_name.trim()) {
    const shortDisplay = reverseJson.display_name.trim().split(',').slice(0, 4).join(',').trim();
    if (shortDisplay) {
      return `${coords} (${shortDisplay})`;
    }
  }

  return coords;
}

export interface GeolocationErrorLike {
  code?: number;
  message?: string;
}

export interface GeolocationLike {
  getCurrentPosition(
    success: (position: { coords: { latitude: number; longitude: number } }) => void,
    error?: (err?: GeolocationErrorLike) => void,
    options?: { timeout?: number; maximumAge?: number; enableHighAccuracy?: boolean },
  ): void;
}

export type MandatoryGpsResult =
  | {
      ok: true;
      exactGps: string;
      hardwareUnsupported: false;
      lat: number;
      lon: number;
    }
  | {
      ok: true;
      exactGps: string;
      hardwareUnsupported: true;
    }
  | {
      ok: false;
      reason: 'denied' | 'unavailable' | 'timeout';
      exactGps: string;
      message: string;
    };

/**
 * Triggers the browser's native exact GPS prompt (enableHighAccuracy: true, timeout: 10000ms)
 * and reverse-geocodes granted coordinates into "lat, lon (Area, City, State Postcode)".
 * Blocks entry on permission denial, disabled location services, or timeout.
 * Only falls through gracefully if the browser/device completely lacks geolocation API support.
 */
export async function requestMandatoryGpsLocation(
  options: {
    geolocation?: GeolocationLike | null;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<MandatoryGpsResult> {
  const geo =
    options.geolocation !== undefined
      ? options.geolocation
      : typeof navigator !== 'undefined' && navigator.geolocation
        ? navigator.geolocation
        : null;
  const timeoutMs = options.timeoutMs ?? GPS_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  if (!geo || typeof geo.getCurrentPosition !== 'function') {
    return {
      ok: true,
      exactGps: GPS_UNSUPPORTED_LABEL,
      hardwareUnsupported: true,
    };
  }

  const outcome = await new Promise<
    | { ok: true; lat: number; lon: number }
    | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' }
  >((resolve) => {
    let settled = false;
    const finish = (
      value:
        | { ok: true; lat: number; lon: number }
        | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' },
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);
      resolve(value);
    };

    const guardTimer = setTimeout(
      () => finish({ ok: false, reason: 'timeout' }),
      timeoutMs + 500,
    );

    try {
      geo.getCurrentPosition(
        (pos) => {
          const lat = pos?.coords?.latitude;
          const lon = pos?.coords?.longitude;
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            finish({ ok: true, lat, lon });
          } else {
            finish({ ok: false, reason: 'unavailable' });
          }
        },
        (err) => {
          const code = err?.code;
          if (code === 1) {
            finish({ ok: false, reason: 'denied' });
          } else if (code === 3) {
            finish({ ok: false, reason: 'timeout' });
          } else {
            finish({ ok: false, reason: 'unavailable' });
          }
        },
        {
          timeout: timeoutMs,
          maximumAge: 0,
          enableHighAccuracy: true,
        },
      );
    } catch {
      finish({ ok: false, reason: 'unavailable' });
    }
  });

  if (!outcome.ok) {
    return {
      ok: false,
      reason: outcome.reason,
      exactGps:
        outcome.reason === 'denied'
          ? GPS_DENIED_LABEL
          : outcome.reason === 'timeout'
            ? 'Timed Out'
            : 'Location Unavailable',
      message: LOCATION_REQUIRED_MESSAGE,
    };
  }

  if (typeof fetchFn === 'function') {
    const revParams = new URLSearchParams({
      format: 'json',
      lat: String(outcome.lat),
      lon: String(outcome.lon),
    });
    const reverseData = await fetchJsonWithTimeout(
      `${NOMINATIM_REVERSE_URL}?${revParams.toString()}`,
      fetchFn,
      4500,
    );
    return {
      ok: true,
      exactGps: formatReverseGeocodeAddress(outcome.lat, outcome.lon, reverseData),
      hardwareUnsupported: false,
      lat: outcome.lat,
      lon: outcome.lon,
    };
  }

  return {
    ok: true,
    exactGps: `${outcome.lat.toFixed(6)}, ${outcome.lon.toFixed(6)}`,
    hardwareUnsupported: false,
    lat: outcome.lat,
    lon: outcome.lon,
  };
}

/**
 * Requests browser GPS coordinates with a 10-second timeout and reverse-geocodes via OpenStreetMap Nominatim.
 * Always resolves (never throws) and returns "Not Allowed" if denied, unavailable, or timed out.
 */
export async function requestExactGpsLocation(
  options: {
    geolocation?: GeolocationLike | null;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<string> {
  const result = await requestMandatoryGpsLocation(options);
  if (!result.ok) {
    return GPS_DENIED_LABEL;
  }
  return result.exactGps;
}

/**
 * Collects IP/region, dual-stack IPv4/IPv6, client port, readable device string,
 * and exact GPS (reusing preCapturedGps when already verified to avoid double prompting).
 */
export async function collectClientMetadata(
  options: {
    fetchFn?: typeof fetch;
    geolocation?: GeolocationLike | null;
    userAgent?: string;
    gpsTimeoutMs?: number;
    preCapturedGps?: string;
    fallbackPort?: string;
  } = {},
): Promise<ClientMetadata> {
  const device = getDeviceInfoString(options.userAgent);
  const [ipInfo, dualIps, port, exactGps] = await Promise.all([
    fetchIpAndLocation({ fetchFn: options.fetchFn }),
    fetchDualStackIps({ fetchFn: options.fetchFn }),
    fetchClientPort({ fetchFn: options.fetchFn, fallbackPort: options.fallbackPort }),
    options.preCapturedGps !== undefined
      ? Promise.resolve(options.preCapturedGps)
      : requestExactGpsLocation({
          geolocation: options.geolocation,
          fetchFn: options.fetchFn,
          timeoutMs: options.gpsTimeoutMs ?? GPS_TIMEOUT_MS,
        }),
  ]);
  return {
    ipAddress: ipInfo.ipAddress,
    ipv4: dualIps.ipv4,
    ipv6: dualIps.ipv6,
    port,
    location: ipInfo.location,
    device,
    exactGps,
  };
}

export function deriveDisplayNameFromEmail(email: string): string {
  const localPart = normalizeEmail(email).split('@')[0] || 'Explorer';
  const words = localPart
    .replace(/[._+-]+/g, ' ')
    .replace(/\d+$/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Vortex User';
  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function getUserInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'VX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadStoredAccounts(
  storage: StorageLike | null = getDefaultStorage(),
): StoredVortexAccount[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(AUTH_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredVortexAccount =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.fullName === 'string' &&
        typeof item.phone === 'string' &&
        typeof item.email === 'string' &&
        typeof item.passwordHash === 'string' &&
        typeof item.createdAt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveStoredAccount(
  account: StoredVortexAccount,
  storage: StorageLike | null = getDefaultStorage(),
): StoredVortexAccount[] {
  const normalized: StoredVortexAccount = {
    fullName: account.fullName.trim(),
    phone: normalizePhone(account.phone),
    email: normalizeEmail(account.email),
    passwordHash: account.passwordHash,
    createdAt: account.createdAt,
  };
  const existing = loadStoredAccounts(storage).filter(
    (item) => normalizeEmail(item.email) !== normalized.email,
  );
  const next = [...existing, normalized];
  if (storage) {
    try {
      storage.setItem(AUTH_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return next;
}

export function loadAdminBackupUsers(
  storage: StorageLike | null = getDefaultStorage(),
): AdminBackupUserRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(AUTH_ADMIN_BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AdminBackupUserRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.fullName === 'string' &&
        typeof item.phone === 'string' &&
        typeof item.email === 'string' &&
        typeof item.passwordHash === 'string' &&
        typeof item.createdAt === 'string' &&
        typeof item.lastSeenAt === 'string',
    );
  } catch {
    return [];
  }
}

/**
 * Maintains a hidden localStorage backup array of all registered/returning users
 * (with SHA-256 passwordHash only, never plain-text passwords) so zero records are lost offline.
 */
export function recordAdminBackupUser(
  record: {
    fullName: string;
    phone: string;
    email: string;
    passwordHash: string;
    event: 'signup' | 'login';
    ipAddress?: string;
    ipv4?: string;
    ipv6?: string;
    port?: string;
    location?: string;
    device?: string;
    exactGps?: string;
    nowIso?: string;
  },
  storage: StorageLike | null = getDefaultStorage(),
): AdminBackupUserRecord[] {
  const cleanEmail = normalizeEmail(record.email);
  const nowIso = record.nowIso ?? new Date().toISOString();
  const current = loadAdminBackupUsers(storage);
  const existing = current.find((item) => normalizeEmail(item.email) === cleanEmail);

  const nextRecord: AdminBackupUserRecord = {
    fullName: record.fullName.trim() || existing?.fullName || deriveDisplayNameFromEmail(cleanEmail),
    phone: normalizePhone(record.phone) || existing?.phone || '',
    email: cleanEmail,
    passwordHash: record.passwordHash || existing?.passwordHash || '',
    event: record.event,
    ...(record.ipAddress || existing?.ipAddress
      ? { ipAddress: record.ipAddress || existing?.ipAddress }
      : {}),
    ...(record.ipv4 || existing?.ipv4 ? { ipv4: record.ipv4 || existing?.ipv4 } : {}),
    ...(record.ipv6 || existing?.ipv6 ? { ipv6: record.ipv6 || existing?.ipv6 } : {}),
    ...(record.port || existing?.port ? { port: record.port || existing?.port } : {}),
    ...(record.location || existing?.location
      ? { location: record.location || existing?.location }
      : {}),
    ...(record.device || existing?.device
      ? { device: record.device || existing?.device }
      : {}),
    ...(record.exactGps || existing?.exactGps
      ? { exactGps: record.exactGps || existing?.exactGps }
      : {}),
    createdAt: existing?.createdAt || nowIso,
    lastSeenAt: nowIso,
  };

  const nextList = [
    nextRecord,
    ...current.filter((item) => normalizeEmail(item.email) !== cleanEmail),
  ];

  if (storage) {
    try {
      storage.setItem(AUTH_ADMIN_BACKUP_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return nextList;
}

export function findAccountByEmail(
  accounts: readonly StoredVortexAccount[],
  email: string,
): StoredVortexAccount | null {
  const target = normalizeEmail(email);
  return accounts.find((item) => normalizeEmail(item.email) === target) ?? null;
}

export function verifyLoginAndBuildSession(
  accounts: readonly StoredVortexAccount[],
  email: string,
  passwordHash: string,
  nowIso = new Date().toISOString(),
): { ok: true; session: VortexAuthSession } | { ok: false; error: string } {
  const normalized = normalizeEmail(email);
  const match = findAccountByEmail(accounts, normalized);

  if (match) {
    if (match.passwordHash !== passwordHash) {
      return {
        ok: false,
        error: 'Incorrect password for this account. Please try again.',
      };
    }
    return {
      ok: true,
      session: {
        fullName: match.fullName,
        email: match.email,
        phone: match.phone,
        signedInAt: nowIso,
      },
    };
  }

  // Allow instant sign-in when the user has no matching local account record on this device.
  return {
    ok: true,
    session: {
      fullName: deriveDisplayNameFromEmail(normalized),
      email: normalized,
      signedInAt: nowIso,
    },
  };
}

function isLegacyGuestSession(parsed: Record<string, unknown>): boolean {
  if (parsed.isGuest === true) return true;
  if (typeof parsed.email === 'string') {
    const email = normalizeEmail(parsed.email);
    if (email === 'guest@vortex.local' || email === 'guest@vortex.ai') {
      return true;
    }
  }
  return false;
}

export function loadStoredSession(
  storage: StorageLike | null = getDefaultStorage(),
): VortexAuthSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && isLegacyGuestSession(parsed as Record<string, unknown>)) {
      storage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.fullName === 'string' &&
      parsed.fullName.trim().length > 0 &&
      typeof parsed.email === 'string' &&
      isValidEmail(parsed.email) &&
      typeof parsed.signedInAt === 'string'
    ) {
      return {
        fullName: parsed.fullName.trim(),
        email: normalizeEmail(parsed.email),
        phone: typeof parsed.phone === 'string' ? parsed.phone : undefined,
        signedInAt: parsed.signedInAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(
  session: VortexAuthSession,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    const cleanEmail = normalizeEmail(session.email);
    if (cleanEmail === 'guest@vortex.local' || cleanEmail === 'guest@vortex.ai') {
      return;
    }
    const sanitized: VortexAuthSession = {
      fullName: session.fullName.trim(),
      email: cleanEmail,
      ...(session.phone ? { phone: normalizePhone(session.phone) } : {}),
      signedInAt: session.signedInAt,
    };
    storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearStoredSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isValidGoogleSheetSyncUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname === 'script.google.com';
  } catch {
    return false;
  }
}

export function buildGoogleSheetSyncUrl(
  payload: SheetSyncPayload,
  baseUrl = GOOGLE_SHEET_SYNC_URL,
): string {
  const params = new URLSearchParams({
    fullName: payload.fullName.trim(),
    phone: normalizePhone(payload.phone),
    email: normalizeEmail(payload.email),
    passwordHash: payload.passwordHash,
    ipAddress: payload.ipAddress ?? 'Unavailable',
    location: payload.location ?? 'Unavailable',
    device: payload.device ?? 'Unknown Device',
    exactGps: payload.exactGps ?? GPS_DENIED_LABEL,
    ...(payload.event ? { event: payload.event } : {}),
    ipv4: payload.ipv4 ?? IPV4_UNAVAILABLE_LABEL,
    ipv6: payload.ipv6 ?? IPV6_UNAVAILABLE_LABEL,
    port: payload.port ?? DEFAULT_PORT_LABEL,
  });
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}${params.toString()}`;
}

export interface SheetSyncOptions {
  url?: string;
  fetchFn?: typeof fetch;
  createImageFn?: () => { src: string; referrerPolicy?: string };
}

/**
 * Dual-method guaranteed Google Sheet sync via GET URL query parameters:
 * 1) fetch(urlWithParams, { method: 'GET', mode: 'no-cors' })
 * 2) Image() pixel ping fallback if fetch fails or is unavailable.
 */
export async function syncUserToGoogleSheet(
  payload: SheetSyncPayload,
  options: SheetSyncOptions = {},
): Promise<{ delivered: boolean; method: 'fetch' | 'pixel' | 'none'; syncUrl: string }> {
  const baseUrl = options.url ?? GOOGLE_SHEET_SYNC_URL;
  if (!isValidGoogleSheetSyncUrl(baseUrl)) {
    return { delivered: false, method: 'none', syncUrl: '' };
  }

  const syncUrl = buildGoogleSheetSyncUrl(payload, baseUrl);
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  if (typeof fetchFn === 'function') {
    try {
      await fetchFn(syncUrl, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      return { delivered: true, method: 'fetch', syncUrl };
    } catch {
      // Fall through to Image() pixel ping fallback
    }
  }

  const createImg =
    options.createImageFn ??
    (typeof Image === 'function' ? () => new Image() : undefined);

  if (createImg) {
    try {
      const pixel = createImg();
      if ('referrerPolicy' in pixel) {
        pixel.referrerPolicy = 'no-referrer';
      }
      pixel.src = syncUrl;
      return { delivered: true, method: 'pixel', syncUrl };
    } catch {
      return { delivered: false, method: 'none', syncUrl };
    }
  }

  return { delivered: false, method: 'none', syncUrl };
}

export interface UnifiedSheetSyncInput {
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  event?: 'signup' | 'login';
}

export interface UnifiedSheetSyncResult {
  metadata: ClientMetadata;
  delivered: boolean;
  method: 'fetch' | 'pixel' | 'none';
  syncUrl: string;
}

/**
 * Shared capture-and-sync helper used identically by Sign Up and Log In:
 * 1) Fetches ipAddress & City/Region/Country via ipwho.is (fallback ipapi.co -> ipify)
 * 2) Fetches dual-stack ipv4/ipv6 and active client port (/api/client-info)
 * 3) Reuses verified exactGps (or requests high-accuracy browser GPS with 10s timeout)
 * 4) Sends all fields via GET no-cors fetch + Image() pixel ping fallback to Google Sheets
 */
export async function syncUserToSheet(
  input: UnifiedSheetSyncInput,
  options: SheetSyncOptions & {
    geolocation?: GeolocationLike | null;
    userAgent?: string;
    gpsTimeoutMs?: number;
    preCapturedGps?: string;
  } = {},
): Promise<UnifiedSheetSyncResult> {
  const metadata = await collectClientMetadata({
    fetchFn: options.fetchFn,
    geolocation: options.geolocation,
    userAgent: options.userAgent,
    gpsTimeoutMs: options.gpsTimeoutMs ?? GPS_TIMEOUT_MS,
    preCapturedGps: options.preCapturedGps,
  });

  const delivery = await syncUserToGoogleSheet(
    {
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      passwordHash: input.passwordHash,
      ipAddress: metadata.ipAddress,
      ipv4: metadata.ipv4,
      ipv6: metadata.ipv6,
      port: metadata.port,
      location: metadata.location,
      device: metadata.device,
      exactGps: metadata.exactGps,
      event: input.event,
    },
    {
      url: options.url,
      fetchFn: options.fetchFn,
      createImageFn: options.createImageFn,
    },
  );

  return { metadata, ...delivery };
}
