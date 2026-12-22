-- Play Platform: Accounts, Content Visibility & Game Covers Tables for Supabase
-- Run this once in your Supabase SQL Editor.

create table if not exists public.play_users (
  id text primary key,
  username text unique not null,
  display_name text not null,
  role text not null check (role in ('admin', 'teacher')),
  allowed_grades text[] not null default array['g4','g5','g6']::text[],
  active boolean not null default true,
  password_hash text not null,
  salt text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.play_overrides (
  grade text primary key,
  deleted_ids text[] not null default array[]::text[],
  hidden_lesson_keys text[] not null default array[]::text[],
  edited jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.play_game_covers (
  id text primary key,
  covers jsonb not null default '{}'::jsonb,
  cloudinary_cloud_name text not null default '',
  cloudinary_upload_preset text not null default '',
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security so browser clients cannot read or tamper with tables directly.
-- Your backend server uses SUPABASE_KEY (service role / secret key) to manage these tables.
alter table public.play_users enable row level security;
alter table public.play_overrides enable row level security;
alter table public.play_game_covers enable row level security;

-- Explicitly block anonymous browser access.
revoke all on public.play_users from anon, authenticated;
revoke all on public.play_overrides from anon, authenticated;
revoke all on public.play_game_covers from anon, authenticated;
