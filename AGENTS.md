# AI Agent Protocol (read before any change)

## Who works here
- Claude Code: primary developer. Owns Supabase schema, migrations, edge functions and main.
- Summer (Grok Bot): secondary. Read-only unless Joe asks for a change.
- Joe Pope: owner. Approves all merges and deploys.

## Rules for every agent
1. One agent per repo at a time. If another agent's branch is open and active, don't edit the same files.
2. Always `git pull` the latest `main` before starting.
3. Never commit straight to `main`. Use branches:
   - Claude: `claude/<short-task>`
   - Summer: `summer/<short-task>`
4. Open a pull request. Only Joe merges.
5. Database: only Claude Code writes Supabase migrations or changes schema, RLS or edge functions. Other agents propose changes in the PR description instead.
6. Never deploy, run migrations on production, or change production data without Joe's explicit OK.
7. Keep commits small and clearly named. Don't reformat files you didn't need to change.
8. Before finishing, add a dated line to CHANGELOG-AGENTS.md: date, agent, branch, what changed.
9. If you find another agent's unfinished work, leave it alone and flag it to Joe.

## Project context
- **What it is:** https://www.twopoints.co.nz, the public website of Two Points Ltd (rope access and exterior building maintenance, Christchurch). It has a home page, the shop page (`products.html`, "Coming soon") and a 404 page.
- **⚠ Merging to `main` makes it live.** Hostinger auto-deploys `main` within about 10 seconds.
- **Stack:** static HTML, CSS and JavaScript, with no build step and no dependencies.
- **Run locally:** `python3 -m http.server 8000`, then open http://localhost:8000.
- **Key folders:**
  - `index.html` holds all the copy.
  - `assets/css/styles.css` holds the design tokens and styles, and `assets/js/main.js` the animations.
  - `assets/img` and `assets/video` hold the real job photos and the hero loop.
  - `.htaccess` holds the server settings and security headers.
- **Rules for this site:** after changing CSS or JS, bump the `?v=` version (see README). Never change the email DNS records (MX, SPF, DKIM, DMARC) at GoDaddy. Rule 5 (database) doesn't apply here.
- **Read first:** `README.md` (hosting and deploy) and `DESIGN.md` (the look and the rules for changes).
