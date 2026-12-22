import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/supabase/server';
import { lookupBankName, sanitizeTransferContent } from '../../../../lib/vietqr';

export async function GET(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('settings')
    .select(
      'ordering_enabled,service_fee_percent,auto_open_enabled,pending_max_items,session_idle_hours,bank_bin,bank_name,bank_account_number,bank_account_name,transfer_prefix,updated_at'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({
    ordering_enabled: data?.ordering_enabled ?? true,
    service_fee_percent: data?.service_fee_percent ?? 0,
    auto_open_enabled: data?.auto_open_enabled ?? true,
    pending_max_items: data?.pending_max_items ?? 20,
    session_idle_hours: data?.session_idle_hours ?? 4,
    bank_bin: data?.bank_bin ?? '',
    bank_name: data?.bank_name ?? '',
    bank_account_number: data?.bank_account_number ?? '',
    bank_account_name: data?.bank_account_name ?? '',
    transfer_prefix: data?.transfer_prefix || 'SANGOC',
    updated_at: data?.updated_at ?? null,
  });
}

export async function PATCH(request: Request) {
  const supabase = await requireAdmin(request);
  if (!supabase) {
    return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 });
  }

  let body: {
    ordering_enabled?: unknown;
    service_fee_percent?: unknown;
    auto_open_enabled?: unknown;
    pending_max_items?: unknown;
    session_idle_hours?: unknown;
    bank_bin?: unknown;
    bank_name?: unknown;
    bank_account_number?: unknown;
    bank_account_name?: unknown;
    transfer_prefix?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.ordering_enabled !== undefined) {
    if (typeof body.ordering_enabled !== 'boolean') {
      return NextResponse.json({ error: 'ordering_enabled must be a boolean' }, { status: 400 });
    }
    updates.ordering_enabled = body.ordering_enabled;
  }

  if (body.service_fee_percent !== undefined) {
    if (
      typeof body.service_fee_percent !== 'number' ||
      !Number.isInteger(body.service_fee_percent) ||
      body.service_fee_percent < 0 ||
      body.service_fee_percent > 100
    ) {
      return NextResponse.json(
        { error: 'service_fee_percent must be an integer between 0 and 100' },
        { status: 400 }
      );
    }
    updates.service_fee_percent = body.service_fee_percent;
  }

  if (body.auto_open_enabled !== undefined) {
    if (typeof body.auto_open_enabled !== 'boolean') {
      return NextResponse.json({ error: 'auto_open_enabled must be a boolean' }, { status: 400 });
    }
    updates.auto_open_enabled = body.auto_open_enabled;
  }

  if (body.pending_max_items !== undefined) {
    if (
      typeof body.pending_max_items !== 'number' ||
      !Number.isInteger(body.pending_max_items) ||
      body.pending_max_items < 1 ||
      body.pending_max_items > 500
    ) {
      return NextResponse.json(
        { error: 'pending_max_items must be an integer between 1 and 500' },
        { status: 400 }
      );
    }
    updates.pending_max_items = body.pending_max_items;
  }

  if (body.session_idle_hours !== undefined) {
    if (
      typeof body.session_idle_hours !== 'number' ||
      !Number.isInteger(body.session_idle_hours) ||
      body.session_idle_hours < 1 ||
      body.session_idle_hours > 72
    ) {
      return NextResponse.json(
        { error: 'session_idle_hours must be an integer between 1 and 72' },
        { status: 400 }
      );
    }
    updates.session_idle_hours = body.session_idle_hours;
  }

  if (body.bank_bin !== undefined) {
    if (typeof body.bank_bin !== 'string') {
      return NextResponse.json({ error: 'bank_bin must be a string' }, { status: 400 });
    }
    const cleanBin = body.bank_bin.replace(/\D/g, '').slice(0, 12);
    updates.bank_bin = cleanBin;
    if (body.bank_name === undefined && cleanBin) {
      updates.bank_name = lookupBankName(cleanBin);
    }
  }

  if (body.bank_name !== undefined) {
    if (typeof body.bank_name !== 'string') {
      return NextResponse.json({ error: 'bank_name must be a string' }, { status: 400 });
    }
    updates.bank_name = body.bank_name.trim().slice(0, 120);
  }

  if (body.bank_account_number !== undefined) {
    if (typeof body.bank_account_number !== 'string') {
      return NextResponse.json({ error: 'bank_account_number must be a string' }, { status: 400 });
    }
    updates.bank_account_number = body.bank_account_number.replace(/\s+/g, '').slice(0, 40);
  }

  if (body.bank_account_name !== undefined) {
    if (typeof body.bank_account_name !== 'string') {
      return NextResponse.json({ error: 'bank_account_name must be a string' }, { status: 400 });
    }
    updates.bank_account_name = body.bank_account_name.trim().toUpperCase().slice(0, 100);
  }

  if (body.transfer_prefix !== undefined) {
    if (typeof body.transfer_prefix !== 'string') {
      return NextResponse.json({ error: 'transfer_prefix must be a string' }, { status: 400 });
    }
    updates.transfer_prefix = sanitizeTransferContent(body.transfer_prefix, 12) || 'SANGOC';
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: 'No valid setting fields provided' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('settings')
    .update(updates)
    .eq('id', 1)
    .select(
      'ordering_enabled,service_fee_percent,auto_open_enabled,pending_max_items,session_idle_hours,bank_bin,bank_name,bank_account_number,bank_account_name,transfer_prefix,updated_at'
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
