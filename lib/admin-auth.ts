'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isMockEnabled } from './api-client';
import { DEMO_ADMIN_TOKEN } from './demo-store';

export interface AdminAuthSession {
  accessToken: string;
  email: string;
  isMock: boolean;
}

const MOCK_STORAGE_KEY = 'oc_dev_mock_admin_session';

let browserAuthClient: SupabaseClient | null = null;

export function getBrowserSupabaseAuthClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  if (!browserAuthClient) {
    browserAuthClient = createClient(url, anonKey);
  }
  return browserAuthClient;
}

export async function getAdminSession(): Promise<AdminAuthSession | null> {
  if (isMockEnabled()) {
    try {
      const raw = sessionStorage.getItem(MOCK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdminAuthSession;
        if (parsed?.accessToken) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  const supabase = getBrowserSupabaseAuthClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return null;

  const user = data.session.user;
  const role = user.app_metadata?.role;
  if (role !== 'admin') {
    return null;
  }

  return {
    accessToken: data.session.access_token,
    email: user.email === 'admin@sangoc.vn' ? 'ADMIN' : (user.email ?? 'ADMIN'),
    isMock: false,
  };
}

function normalizeAdminIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'admin@sangoc.vn';
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  return `${trimmed.toLowerCase()}@sangoc.vn`;
}

export async function signInAdmin(
  identifier: string,
  password: string
): Promise<{ session?: AdminAuthSession; error?: string }> {
  const normalizedEmail = normalizeAdminIdentifier(identifier);

  if (isMockEnabled()) {
    const displayUser = identifier.trim() || 'ADMIN';
    if (!password || password.length < 4) {
      return { error: 'Vui lòng nhập mật khẩu (tối thiểu 4 ký tự trong chế độ dev mock).' };
    }
    const session: AdminAuthSession = {
      accessToken: DEMO_ADMIN_TOKEN,
      email: displayUser,
      isMock: true,
    };
    try {
      sessionStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    return { session };
  }

  const supabase = getBrowserSupabaseAuthClient();
  if (!supabase) {
    return {
      error:
        'Chưa cấu hình NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY. Không thể đăng nhập Supabase Auth.',
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error || !data.session || !data.user) {
    return { error: error?.message || 'Sai tài khoản hoặc mật khẩu.' };
  }

  if (data.user.app_metadata?.role !== 'admin') {
    await supabase.auth.signOut();
    return {
      error: 'Tài khoản này không có quyền quản trị (app_metadata.role phải là "admin").',
    };
  }

  return {
    session: {
      accessToken: data.session.access_token,
      email: data.user.email === 'admin@sangoc.vn' ? 'ADMIN' : (data.user.email ?? identifier.trim()),
      isMock: false,
    },
  };
}

export async function signOutAdmin(): Promise<void> {
  if (isMockEnabled()) {
    try {
      sessionStorage.removeItem(MOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    return;
  }
  const supabase = getBrowserSupabaseAuthClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
}
