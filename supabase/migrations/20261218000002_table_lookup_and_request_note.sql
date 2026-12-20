alter table public.table_requests
  add column note text not null default '' check (char_length(note) <= 100);
