# RangersDark — Cloudflare Pages deployment

The Cloudflare Pages build serves the game at the domain root (no `/RangersDark/` path), preserving Supabase Auth and cloud-save integration.

## One-time account setup

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up.
2. Open **My Profile → API Tokens → Create Token → Custom Token → Get started**. Under Permissions choose **Account → Cloudflare Pages → Edit** for the account that will host the site. Keep the token private.
3. In Cloudflare, open **Workers & Pages** and find the account ID in the account overview/sidebar.
4. In GitHub repository **Settings → Secrets and variables → Actions → Secrets**, add:
   - `CLOUDFLARE_API_TOKEN` — the API token from step 2.
   - `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID from step 3.
5. Push to `main` or manually run **Actions → Deploy RangersDark to Cloudflare Pages**.

The workflow creates the Pages project named `rangersdark` if it does not exist, then deploys the production build. The expected free address is:

`https://rangersdark.pages.dev`

Cloudflare project names are globally unique. If `rangersdark.pages.dev` is already taken, change `rangersdark` consistently in `.github/workflows/cloudflare-pages.yml` and this document.

## Supabase Auth URLs

After the first successful deployment, open Supabase **Authentication → URL Configuration** and set:

- Site URL: `https://rangersdark.pages.dev/`
- Redirect URLs: `https://rangersdark.pages.dev/**`

Keep the existing Supabase project and `player_saves` table. Do not replace the public publishable key with a service-role key.

## Rollback

The existing GitHub Pages workflow remains enabled until Cloudflare deployment is verified. The previous site remains available during migration; switch players to the Cloudflare URL only after the new deployment and sign-in flow have been checked.
