-- Run this once in the Supabase dashboard: SQL Editor -> New query -> Run.

create table if not exists public.enquiries (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  full_name  text not null check (char_length(full_name) between 1 and 100),
  email      text not null check (char_length(email) between 3 and 200),
  phone      text check (phone is null or char_length(phone) <= 20),
  gemstone_interest text not null check (char_length(gemstone_interest) between 1 and 50),
  message    text not null check (char_length(message) between 1 and 2000)
);

-- Row-Level Security: on, with no access unless a policy allows it.
alter table public.enquiries enable row level security;

-- Website visitors (the "anon" role) may ONLY add new rows.
-- There is no select, update or delete policy, so nobody can read
-- other people's enquiries with the public key.
drop policy if exists "Anyone can submit an enquiry" on public.enquiries;
create policy "Anyone can submit an enquiry"
  on public.enquiries
  for insert
  to anon
  with check (true);

-- You (the owner) read the rows in the Supabase dashboard -> Table Editor.
