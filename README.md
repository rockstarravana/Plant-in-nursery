# PLANTIN plant marketplace

A static, mobile-friendly plant marketplace backed by Supabase. Customers can create accounts, submit plant photos, prices, area/address and pickup instructions, and track their listing status. Admins review submissions and manage the paid-promotion contact email. Approved plants appear in the shop with price sorting and category filters.

## Set up Supabase

1. Create a Supabase project and open its **SQL Editor**.
2. Run all of [`supabase-schema.sql`](supabase-schema.sql). It creates the listings and promotion tables, the `plant-images` storage bucket, and row-level security policies.
3. In **Project Settings → API**, copy the project URL and publishable/anon key into [`supabase-config.js`](supabase-config.js). These browser values are public; never use a `service_role` key in this project.
4. In **Authentication → Providers**, enable email/password sign-in. Configure email confirmation and allowed redirect URLs for your local site and production domain.
5. Create an account through the app and confirm its email if confirmation is enabled. In the Supabase SQL Editor, replace the email below with that account's email and run the statement to grant the admin role:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'replace-with-admin-email@example.com';
   ```

   Sign out and back in so the refreshed session contains the admin role. Only trusted project administrators should run this statement. The app checks `app_metadata`; users cannot grant themselves admin access through profile metadata.

## Run and publish

Serve the files from a local web server (ES modules do not work reliably from a `file://` URL):

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. For deployment, publish the repository root on any static host with HTTPS, then add that domain to the Supabase authentication redirect URLs.

## Privacy and promotion notes

- New listings are private to their seller and admins until approved. Only approved listings are returned to shoppers.
- The seller's area/address and pickup instructions become public when a listing is approved. Ask sellers to share only location details they are comfortable publishing; do not request sensitive personal information.
- Plant photos are publicly readable so approved product cards can display them. Upload controls allow image files up to 5 MB.
- The paid-promotion button opens an email to the contact address admins save in the dashboard. This starter does not collect payments or provide a payment processor.
- Admin authorization and data access are enforced by Supabase row-level security, not by hiding dashboard controls. Keep the SQL policies enabled and never expose a service-role key.
