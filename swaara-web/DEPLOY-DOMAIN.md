# A1 Swaara Web — free domain, current as of 2026-11-24

Verified live today: all four prime names are **available** (checked against the actual
GitHub registries, not guesswork):

| Name | Registry | Status | Fit |
|---|---|---|---|
| `swaara.is-a.dev` | is-a-dev/register (flat `domains/`) | **free** | general-purpose, on PSL — best pick |
| `a1swaara.is-a.dev` | is-a-dev/register | **free** | same, product-accurate |
| `swaara.js.org` | js-org/js.org (`domains/<letter>/`) | **free** | JS-scoped — A1 Swaara Web qualifies (GPLv3 JS project) |
| `a1swaara.js.org` | js-org/js.org | **free** | same |
| `*.devs.li` (e.g. `swaara.devs.li`) | devs.li web console | **free, instant** | no PR review; register in ~2 min |

Skip: `js.cool`, `is-a.co` (fine but smaller/younger), Freenom `.tk/.ml/...` (dead/abused),
`runs-on.dev` (not on the Public Suffix List).

## Order of operations (important)

1. **Make the Vercel deployment permanent first** — the registries review your site, so it
   must not be a dying temporary URL.
   - Claim the temp deploy: https://vercel.com/claim-deployment?code=540e03a3-f1ee-4dc2-87de-beb7d4646232
     *(only works within ~60 min of creation; if expired, re-import the repo:
     vercel.com → Add New → Project → preset Other → output `public` — config is committed.)*
   - Or push the repo to GitHub and use the import flow — every push then redeploys.
2. **Add the custom domain in Vercel** (free on Hobby): Project → Settings → Domains →
   add e.g. `swaara.is-a.dev` → it shows the exact CNAME to create.
3. **Register the DNS** at the provider below (one-time), pointing CNAME → `cname.vercel-dns.com`.
4. Vercel auto-issues TLS (HTTP-01) within minutes once DNS resolves. iPhone → Safari →
   Share → Add to Home Screen on `https://swaara.is-a.dev` — full PWA over HTTPS. Done.

## Option A — is-a.dev (recommended; free, PR-reviewed)

Repo: https://github.com/is-a-dev/register — open a PR adding `domains/swaara.json`:

```json
{
  "owner": { "username": "VarshuDev", "email": "you@example.com" },
  "records": { "CNAME": "cname.vercel-dns.com" }
}
```

Review is a human pass — minutes to a couple of days. Docs: `domains/` examples in the same
repo; ownership must match your GitHub account.

## Option B — js.org (free, PR-reviewed, JS-scoped)

Repo: https://github.com/js-org/js.org — open a PR adding `domains/s/swaara.json`:

```json
{
  "owner": { "username": "VarshuDev", "email": "you@example.com" },
  "records": { "CNAME": "cname.vercel-dns.com" }
}
```

Rules: JavaScript-ecosystem open-source projects only (this qualifies — GPLv3, JS-only stack),
site must be live and yours, links to the repo are mandatory in the PR.

## Option C — devs.li (instant; skip the review queue)

1. Sign up at https://devs.li/auth?tab=register (free, no card).
2. Dashboard → register `swaara` (verify it resolves: `getent hosts swaara.devs.li`).
3. Point CNAME → `cname.vercel-dns.com` from the dashboard → DNS syncs instantly.
4. Add the domain in Vercel → TLS auto-issued.

Up to 5 subdomains per free account; A/AAAA/CNAME/TXT all supported.

## Which one for A1 Swaara?

`swaara.is-a.dev` — general-purpose registry, on the Public Suffix List (clean cookie
isolation), instantly recognizable, permanent ownership via PR. Use js.org if you'd rather
sighal “JavaScript-native”; use devs.li if you want it **today**.
