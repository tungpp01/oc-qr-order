import 'server-only';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export function createRequestClient(request: Request) {
  const headers: Record<string, string> = {};
  const token = request.headers.get('x-table-token');
  const authorization = request.headers.get('authorization');
  if (token) headers['x-table-token'] = token;
  if (authorization) headers.authorization = authorization;
  return createClient(url, anonKey, { global: { headers } });
}

// This module is imported only by route handlers. Never expose this client to client components.
export function createServiceRequestClient(request: Request) {
  const token = request.headers.get('x-table-token');
  return createClient(url, serviceRoleKey, { global: { headers: token ? { 'x-table-token': token } : {} } });
}

export function orderRateLimit() {
  const parsed = Number.parseInt(process.env.ORDER_RATE_LIMIT_PER_MINUTE ?? '10', 10);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 1000 ? parsed : 10;
}

export function hasValidTableToken(request: Request) {
  const token = request.headers.get('x-table-token') ?? '';
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)
    && token.replaceAll('-', '').length >= 16;
}

export async function requireAdmin(request: Request) {
  const authorization = request.headers.get('authorization');
  if (!authorization) return null;
  const jwt = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) return null;
  const authClient = createClient(url, anonKey);
  const { data, error } = await authClient.auth.getUser(jwt);
  if (error || !data.user || data.user.app_metadata?.role !== 'admin') return null;
  return createRequestClient(request);
}
