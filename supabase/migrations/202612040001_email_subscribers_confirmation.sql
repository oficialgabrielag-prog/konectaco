alter table public.email_subscribers
  add column if not exists confirmation_token_hash text,
  add column if not exists confirmation_expires_at timestamptz;

-- O utilizador autenticado só pode consultar a própria subscrição.
alter table public.email_subscribers enable row level security;

drop policy if exists "Users can read own email subscription"
on public.email_subscribers;

create policy "Users can read own email subscription"
on public.email_subscribers
for select
to authenticated
using (user_id = auth.uid());
