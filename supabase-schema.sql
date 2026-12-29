create table if not exists public.plant_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users (id) on delete cascade,
  plant_name text not null check (char_length(plant_name) between 1 and 80),
  category text not null check (category in ('Fruit plants', 'Flower plants', 'Indoor plants', 'Tree seedlings')),
  price numeric(10, 2) not null check (price > 0),
  image_path text not null,
  seller_area text not null check (char_length(seller_area) between 1 and 160),
  pickup_location text not null check (char_length(pickup_location) between 1 and 240),
  description text not null check (char_length(description) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists plant_listings_price_idx
  on public.plant_listings (price) where status = 'approved';
create index if not exists plant_listings_seller_idx
  on public.plant_listings (seller_id);

alter table public.plant_listings enable row level security;
grant select on public.plant_listings to anon, authenticated;
grant insert (seller_id, plant_name, category, price, image_path, seller_area, pickup_location, description)
  on public.plant_listings to authenticated;
grant update (status) on public.plant_listings to authenticated;
grant delete on public.plant_listings to authenticated;

drop policy if exists "Anyone can read approved listings; sellers and admins can read all" on public.plant_listings;
create policy "Anyone can read approved listings; sellers and admins can read all"
  on public.plant_listings for select to anon, authenticated
  using (
    status = 'approved'
    or seller_id = (select auth.uid())
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Sellers can submit pending listings" on public.plant_listings;
create policy "Sellers can submit pending listings"
  on public.plant_listings for insert to authenticated
  with check (seller_id = (select auth.uid()) and status = 'pending');

drop policy if exists "Only admins can moderate listings" on public.plant_listings;
create policy "Only admins can moderate listings"
  on public.plant_listings for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Sellers can remove their pending listings; admins can remove any" on public.plant_listings;
create policy "Sellers can remove their pending listings; admins can remove any"
  on public.plant_listings for delete to authenticated
  using (
    (seller_id = (select auth.uid()) and status = 'pending')
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

create table if not exists public.promotion_settings (
  id boolean primary key default true check (id),
  contact_email text check (
    contact_email is null
    or (char_length(contact_email) <= 254 and contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
  ),
  updated_at timestamptz not null default now()
);

insert into public.promotion_settings (id, contact_email)
values (true, null)
on conflict (id) do nothing;

alter table public.promotion_settings enable row level security;
grant select on public.promotion_settings to anon, authenticated;
grant update (contact_email) on public.promotion_settings to authenticated;

drop policy if exists "Anyone can read promotion contact" on public.promotion_settings;
create policy "Anyone can read promotion contact"
  on public.promotion_settings for select to anon, authenticated
  using (true);

drop policy if exists "Only admins can update promotion contact" on public.promotion_settings;
create policy "Only admins can update promotion contact"
  on public.promotion_settings for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plant-images', 'plant-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view plant photos" on storage.objects;
create policy "Anyone can view plant photos"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'plant-images');

drop policy if exists "Sellers can upload photos to their own folder" on storage.objects;
create policy "Sellers can upload photos to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'plant-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Sellers and admins can remove plant photos" on storage.objects;
create policy "Sellers and admins can remove plant photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'plant-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    )
  );
