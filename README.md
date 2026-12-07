# PageVault

A mobile-first React + TypeScript + Tailwind digital bookstore, with Supabase Auth, PostgreSQL, private Storage, Edge Functions, manual UPI payments, PDF.js reading and server-side PDF watermarking. The repository includes the customer and administrator application, not just a mockup. No sample products are inserted into your store. The only default data is an empty settings row named PageVault.

**Release status:** implementation source, not an audited or deployed production release. The authoring environment had no npm registry connectivity, Docker/Postgres or live Supabase credentials. Syntax transpilation and source-contract checks are local checks only. You must install dependencies, run the migration, run the SQL tests and execute the acceptance checklist against a disposable Supabase project before collecting real payments. No customer data or bank details are included.

## 1. Local development

Requirements: Node 22, npm, a Supabase account, Supabase CLI; Docker for the local Supabase test environment.

```sh
npm install
cp .env.example .env.local
# edit .env.local using values from your Supabase project's Connect / API page
npm run dev
npm run build
npm test
```

Windows PowerShell: `Copy-Item .env.example .env.local`. `VITE_SUPABASE_URL` is your project URL. `VITE_SUPABASE_ANON_KEY` accepts your public anon or publishable key. Do not paste a service-role key, database password, SMTP password or UPI PIN into the frontend, Lovable prompt or Git repository. The frontend public key is intended to be public; RLS and backend authorization enforce access.

## 2. Set up Supabase

Create a dedicated Free project. From the project root:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
npx supabase functions deploy vault --no-verify-jwt
```

Use the migration exactly once on a fresh project, via CLI or SQL Editor (do not apply twice). The migration creates all ten required business tables, three auxiliary tables, enums, constraints, private buckets, policies, triggers and RPCs. No browser writes to payment/order/purchase tables are allowed. The Edge function intentionally disables legacy gateway JWT verification because it validates every request with `auth.getUser(token)` and checks confirmed email, active profile, ownership and role. Do not remove those checks. The deployed function needs the standard Supabase-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server secrets. If your project uses newer key-only configuration, confirm these legacy-compatible server environment variables are present (or adapt the Edge clients to the project-provided server keys). Never expose them to the frontend.

### Storage

The migration creates five private buckets: `originals` (PDF 10 MiB), `previews` (PDF 5 MiB), `covers`, `branding`, `evidence` (images 2 MiB each). Only the authenticated Edge service writes files; image/PDF signature, file size, and PDF parsing/page count are checked. Original PDFs never have client-side storage SELECT policies, including for admin. Published product covers and deliberately public sample PDFs use short-lived signed URLs. Evidence can be signed only by authorized admins. An uploaded sample must be a separate file you intend to share publicly; never use the full book as the sample. All PDF uploads are limited to 500 pages and must be unencrypted. Check unusually complex PDFs in staging because Edge memory/CPU limits depend on content, not just file size.

### Auth and email verification (required for real public signup)

In Authentication settings enable email/password, enable Confirm email, and require strong passwords (at least eight characters). Set Site URL to the deployed HTTPS origin, then allow redirect URLs `https://YOUR_HOST/account` and `https://YOUR_HOST/reset-password` (and the localhost counterparts during development). Configure password reset and signup email templates, custom SMTP and CAPTCHA/rate limits appropriate for a public store. Supabase's built-in SMTP is development-only, currently limited to authorized team addresses and two emails/hour. Custom SMTP is available on Free, but you need your own provider and possibly a verified sender domain; costs depend on provider. Do not disable confirmation merely to bypass email configuration. Test verification and password recovery with a non-team email address.

## 3. Bootstrap the first administrator

Register the owner's account as a normal customer and confirm the email. In the Supabase Dashboard Authentication > Users, copy its exact UUID. The project owner (not the browser) runs the following one-time SQL in SQL Editor after verifying the account identity. Replace the placeholder with the actual UUID:

```sql
begin;
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and p.id = 'OWNER_AUTH_USER_UUID'::uuid
  and u.email_confirmed_at is not null
  and p.role = 'customer'
  and not exists (select 1 from public.profiles where role = 'admin');
insert into public.audit_logs(actor_id, action, target_id)
select id, 'bootstrap.first_admin', id from public.profiles
where id = 'OWNER_AUTH_USER_UUID'::uuid and role = 'admin'
  and not exists (select 1 from public.audit_logs where action = 'bootstrap.first_admin');
commit;
```

After signing in again, open `/admin`. Subsequent promotion is only through an existing active admin's protected `grant_admin` RPC, available in Customers > Manage. Grant only to verified, trusted staff. There is no public role selector. For admin compromise or demotion, the project owner must revoke the role via SQL, revoke Auth sessions and rotate secrets if affected. Add MFA for admins before a high-risk public launch; this version does not enforce MFA.

## 4. Configure the store

In Admin > Store settings set the name, support email, optional logo, business-approved UPI ID, payee name, optional static QR, payment instructions, refund/privacy/terms and announcement. Do not use a bank account that is not authorized for receiving business payments; if under the required age, work with a parent/guardian and use only an account and arrangement permitted by the bank and provider. Sell only works you authored or have permission to distribute. Do not use test bank details in production.

Add categories, then add a product with cover, separate sample (optional), private original PDF, sale price, optional original price, access mode, and publish. Price is stored in integer paise; the checkout snapshot is computed by PostgreSQL, not by the browser. Existing open orders retain the original amount, payee and UPI ID. Old static QR URLs may stop working when replaced; the dynamic order QR remains based on the checkout snapshot. Do not change UPI recipients while unresolved orders exist without notifying customers.

Customers pay through a UPI app, then submit a transaction reference. Review the actual bank credit, reference, amount, recipient and settlement before approval; UTR/screenshots are not proof. Approval is one atomic database transaction: lock customer/order/payment, insert entitlement, mark payment verified and order completed, store note and write audit log. A duplicate reference is rejected even if a previous attempt was rejected. Corrected submissions must use a different valid reference; if the same reference requires reconsideration, manually reconcile with support/project owner, do not encourage customers to pay again. Refunds are actually sent using your authorized bank process outside PageVault; recording a refund only updates records and revokes access. Existing refunded/revoked customer-product pairs are blocked from repurchase; restoring access requires admin action for completed orders, and refunds require a reviewed operator workflow if resale is needed.

## 5. Deployment

### Lovable preferred

The source is standard Vite/React. In Lovable use **+ → Import project to Lovable**, upload the project ZIP (if available for your account), keep your external Supabase connection, and review the imported code/migration carefully. Import may rebuild files: compare it with this repository, especially `supabase/migrations` and `supabase/functions/vault`. Configure the two Vite public env values and publish to a Lovable subdomain if your plan supports it. Use the CLI above to deploy the database/function to your own Supabase project, not a parallel auto-created demo backend. Run all tests again after import. Lovable currently offers an eligible first import; subsequent editing/hosting/features may require credits or a paid plan. No Lovable account was connected or deployed during creation of this package.

### Portable hosting fallback

Upload the repository to a Git host and use a static site host that permits your commercial use (e.g. Cloudflare Pages, subject to its current terms/limits). Build command `npm run build`, output `dist`, Node 22; configure the public env values in the hosting dashboard. Set a rewrite so client-side paths serve `index.html` (`public/_redirects` is included for hosts supporting it). Set HTTPS and Auth redirects. Never put private keys in the build environment. A custom domain is optional, and may cost money.

## 6. Architecture

```
React (public key + user JWT)
  ├─ Supabase Auth: confirmed email/password, recovery, session
  ├─ PostgREST: published catalogue + user's own data via RLS
  ├─ PostgreSQL RPCs: create order, approve/reject, revoke, profile, progress
  └─ Edge /vault (verified JWT + role + per-user request budget)
       ├─ upload: admin-only file validation and private storage
       ├─ submit: customer-owned eligible order + validated optional evidence
       │    └─ service-only atomic submission RPC, duplicate UTR constraint
       └─ book: active entitlement + completed order + mode check
            └─ private original → pdf-lib buyer/order watermark on every page
                 → no-store PDF response → PDF.js canvas or download
```

Core business schema: `profiles → orders → order_items → products`, `payments → orders`, `purchases → (profiles, products, orders)`, `reading_progress → purchases`, `products → categories`. `site_settings` singleton; `audit_logs` append-only to application users. Auxiliary tables: `product_files` (admin-only original path), `admin_payment_notes` (admin-only notes), `vault_rate_limits` (service-only request limits).

Public catalogue metadata is intentionally public. Original files, screenshot contents, profile emails, order records and notes are not public. Direct client writes are restricted to authorized admin catalogue/settings operations; sensitive customer and admin transitions use fixed-search-path SECURITY DEFINER functions with explicit grants. Source checks are not a substitute for a security audit. Review SQL and Edge logs in staging and use least-privilege staff accounts.

## 7. Limits and operational decisions

- PDF.js is a viewer, not DRM. The browser receives a **watermarked** copy of the full file, never the original public URL. View-only mode removes save/print buttons, but a technically capable buyer can extract the received bytes, take screenshots or record their screen; watermarks may be removable. Revocation affects future requests, not copies already delivered or a currently loaded PDF. Watermark includes email (or user UUID) and order ID on each page. Inform buyers in your privacy policy. Files are not cached by the Edge response.
- The full PDF is stamped on each open/download. Large/complex documents can hit CPU/memory limits; use small, optimized PDFs, check on real Android hardware, and consider server rendering/caching only if you accept storage and operational costs. No antivirus/content moderation system is included; only format validation and PDF parse checks. Upload trusted, licensed PDFs.
- Product edit saves involve file uploads followed by DB writes; they are not a cross-storage/database atomic transaction. A failed edit may leave a draft or orphaned upload. Old versions and replaced images are not automatically garbage-collected. Review unused files in the Storage dashboard, verify no row references them, and delete them through a trusted owner procedure to stay within quotas. No backups/restore automation, queue, or malware scanner is included.
- Free Supabase quotas can change. See https://supabase.com/pricing — storage and egress are particularly important for a PDF store. Built-in mail does not support arbitrary public signups. Custom SMTP, domain, business banking, taxes or higher capacity may incur costs. Direct UPI eliminates **integration with a paid gateway**, not all possible bank/merchant/provider fees. Verify applicable merchant rules; no automatic bank confirmation or charge/refund API exists.
- The admin chart groups completed order revenue by order creation month, not settlement month. Net verified revenue excludes orders marked refunded. Dashboard and catalogue queries paginate retrieval in batches of 500, but load all rows for local search/analytics; replace with server-side pagination/aggregate views as the store grows. Popular categories are ranked by published catalogue size; best sellers by completed orders. Archiving rather than destructive deletion preserves accounting history. Product access mode changes affect existing purchasers.
- No fake payment processor, seeded products, external paid API or mandatory subscription. One product per order is intentional. `payment_submitted` and `not_submitted` enum values exist for compatibility, but this workflow moves directly from pending order to under review with a submitted payment row.
- View-only and download mode are enforced at the endpoint. Admin RLS is server-side, but MFA, external security review, monitoring, backups and abuse protections beyond account quotas are launch hardening tasks.

## 8. Tests

`npm test` runs source-contract checks, not functional E2E tests. For local database tests (Docker needed):

```sh
npx supabase start
npx supabase db reset
npx supabase test db
```

**Use `db reset` only on local/disposable data.** `supabase/tests/pagevault.sql` uses temporary fixture users and rolls back, testing RLS, order creation, state changes, approval, and revocation. It does not upload an actual PDF or run browser/Edge functions. For the complete 15-item test plan, see [ACCEPTANCE.md](ACCEPTANCE.md). Do not sell real products until those pass on a test project and you have verified live configuration.

## References

- Supabase pricing: https://supabase.com/pricing
- SMTP requirements: https://supabase.com/docs/guides/auth/auth-smtp
- Functions deployment: https://supabase.com/docs/guides/functions/deploy
- Auth headers: https://supabase.com/docs/guides/functions/auth-headers
- Lovable import: https://lovable.dev/free-import
