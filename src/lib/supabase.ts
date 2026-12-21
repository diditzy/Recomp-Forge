import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_URL_KEY = 'recompforge_supabase_url';
const STORAGE_ANON_KEY = 'recompforge_supabase_anon_key';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function isPrivilegedSupabaseKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  const role = decodeJwtRole(trimmed);
  return role === 'service_role' || role === 'supabase_admin';
}

export function normalizeSupabaseUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    const isSupabaseHost =
      parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in');
    const path = parsed.pathname;
    if (path === '/' || path === '') {
      return parsed.origin;
    }
    if (
      isSupabaseHost &&
      /^\/(rest\/v1|auth\/v1|storage\/v1|functions\/v1)\/?$/i.test(path)
    ) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function validateSupabaseConfig(url: string, anonKey: string): { ok: boolean; error?: string; normalizedUrl?: string } {
  const normalizedUrl = normalizeSupabaseUrl(url);
  if (!normalizedUrl) {
    return {
      ok: false,
      error: 'Tempel Project URL yang valid seperti https://abcd1234.supabase.co (tanpa /rest/v1).',
    };
  }
  const cleanKey = anonKey.trim();
  if (cleanKey.length < 20) {
    return { ok: false, error: 'Anon Key Supabase terlalu pendek atau belum lengkap.' };
  }
  if (isPrivilegedSupabaseKey(cleanKey)) {
    return {
      ok: false,
      error: 'Ditolak demi keamanan: jangan masukkan service_role / sb_secret_ key di browser. Gunakan anon public key atau Publishable key.',
    };
  }
  return { ok: true, normalizedUrl };
}

export function hasEnvSupabaseConfig(): boolean {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  return validateSupabaseConfig(envUrl, envKey).ok;
}

export function getSavedSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

  // Jika env sudah dikonfigurasi saat build, jangan izinkan localStorage menimpanya
  if (validateSupabaseConfig(envUrl, envKey).ok) {
    return { url: normalizeSupabaseUrl(envUrl) ?? envUrl, anonKey: envKey };
  }

  if (typeof window === 'undefined') {
    return { url: '', anonKey: '' };
  }

  const localUrl = window.localStorage.getItem(STORAGE_URL_KEY)?.trim() ?? '';
  const localKey = window.localStorage.getItem(STORAGE_ANON_KEY)?.trim() ?? '';

  return {
    url: localUrl,
    anonKey: localKey,
  };
}

export function isValidSupabaseConfig(cfg: SupabaseConfig): boolean {
  return validateSupabaseConfig(cfg.url, cfg.anonKey).ok;
}

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSavedSupabaseConfig();
  const checked = validateSupabaseConfig(cfg.url, cfg.anonKey);
  if (!checked.ok || !checked.normalizedUrl) {
    cachedClient = null;
    cachedKeySignature = '';
    return null;
  }

  const sig = `${checked.normalizedUrl}|${cfg.anonKey}`;
  if (cachedClient && cachedKeySignature === sig) {
    return cachedClient;
  }

  cachedClient = createClient(checked.normalizedUrl, cfg.anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  cachedKeySignature = sig;
  return cachedClient;
}

export function saveSupabaseConfig(
  url: string,
  anonKey: string,
): { ok: boolean; error?: string; normalizedUrl?: string } {
  if (typeof window === 'undefined') return { ok: false, error: 'Browser tidak tersedia.' };
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();

  if (!cleanUrl && !cleanKey) {
    window.localStorage.removeItem(STORAGE_URL_KEY);
    window.localStorage.removeItem(STORAGE_ANON_KEY);
    cachedClient = null;
    cachedKeySignature = '';
    return { ok: true };
  }

  const validation = validateSupabaseConfig(cleanUrl, cleanKey);
  if (!validation.ok || !validation.normalizedUrl) {
    return { ok: false, error: validation.error ?? 'Konfigurasi Supabase tidak valid.' };
  }

  window.localStorage.setItem(STORAGE_URL_KEY, validation.normalizedUrl);
  window.localStorage.setItem(STORAGE_ANON_KEY, cleanKey);
  cachedClient = null;
  cachedKeySignature = '';
  return { ok: true, normalizedUrl: validation.normalizedUrl };
}
