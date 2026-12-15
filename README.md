# Two Points website

Static site for Two Points Ltd (industrial rope access). No build step.

- `index.html` — the page (all copy lives here)
- `assets/css/styles.css` — design tokens and styles
- `assets/js/main.js` — animation and interaction (no dependencies)
- `assets/img`, `assets/video` — photos, logo, hero loop
- `DESIGN.md` — the look in short, the rules for changes, and credits
- `design/house-style/` — the house style as a portable Claude skill (not served on the site)
- `humans.txt` — public credits

## Preview locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000

## Deploy

Upload the folder as-is to any static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel).

## Shop

`products.html` is the shop page. It is set to **Coming soon**: products are shown as a first look, with no prices, sizes or cart. The full shop (prices, sizes, cart drawer and Shopify checkout in `assets/js/shop.js`) is in the git history just before the commit "Shop: coming soon", ready to bring back.

- While the shop is "coming soon", each product shows a solid silhouette (`assets/img/shop/*-soon.png`), cut from AI-generated example product images. The full-colour example photos are in the git history, before the commit "Shop: silhouettes".
- The NLG tool tethering section (`#nlg`) shows the 18 products Two Points will stock, with NLG's own product photos (`assets/img/shop/nlg/<NLG product code>.jpg`, trimmed and resized from NLG's reseller marketing pack) and facts from NLG's datasheets. No prices yet; each card has a Coming soon tag and an "Ask about this" email link. To add a product, copy a card and drop its photo in that folder.
- The Texora anchor sling section (`#texora`) shows the three slings on order (TX/L Compact, TX/L Wire, Mamba; each in 0.8, 1.2 and 2.0 m), with Texora's own product photos (`assets/img/shop/texora/`, trimmed onto white) and facts from Texora's certificates and user instructions. No prices yet. The Mamba card names no standards because the certificate on file expired on 3 November 2026; add them once Texora sends the current one.
- Tidy addresses: `/products/nlg` (also `/texora`, `/merch`, `/gear`, `/suppliers`) shows the store page opened at that section. `.htaccess` serves `products.html` for them and the last block of `assets/js/shop.js` scrolls to the section. Because of this, every link and file path in `products.html` starts with `/`.
- Search and refine: the bar under the store's heading (`#find` in `products.html`, the "find" blocks in `assets/js/shop.js` and `assets/css/styles.css`). Typing searches every product's name, description and spec line; the buttons narrow by type. Each product grid carries `data-cat` (which button it belongs to) and `data-keys` (extra search words such as the brand). A new product in an existing grid is picked up automatically; a new type needs a new button with a matching `data-f`.
- Checkout is wired for Shopify but not connected. To connect a store: add the Headless sales channel in Shopify admin, copy its public Storefront API access token, then fill in `domain`, `storefrontToken` and the `variants` map at the top of `assets/js/shop.js`. The checkout button then creates a Shopify cart and sends the customer to Shopify's checkout.
- The checkout request has not been tested against a live store.

## Hosting and going live

- **Live site:** https://www.twopoints.co.nz, on Hostinger web hosting (website `twopoints.co.nz`).
- **Deploys:** Hostinger auto-deploys the `main` branch from GitHub. Anything pushed to `main` is live within about 10 seconds. Work happens on a separate branch and is pushed to `main` once checked.
- **Domain:** registered at GoDaddy, which also hosts the DNS. Only two records point at Hostinger: `A @ 46.202.138.71` and `CNAME www @`.
- **Email:** Google Workspace. Never change the MX records, the SPF/DKIM/DMARC TXT records (`@`, `google._domainkey`, `_dmarc`, `dc-…._spfm`) or `_domainconnect` at GoDaddy. DMARC is set to reject, so a broken record means lost mail.
- **Certificate:** issued and renewed by Hostinger for both `twopoints.co.nz` and `www`.

## Updating CSS or JS

Browsers keep `styles.css` and `main.js` for up to an hour, so each page asks for them by version (`styles.css?v=…`). After any change to either file, refresh the version in `index.html`, `products.html` and `404.html` so visitors get the matching files at once:

```
V=$(cat assets/css/styles.css assets/js/main.js | md5sum | cut -c1-8)
sed -i -E "s#(styles\.css|main\.js)(\?v=[a-z0-9]+)?\"#\1?v=$V\"#" index.html products.html 404.html
```

## Email signature

- Copy page: https://www.twopoints.co.nz/email-signature.html (not linked from the site, kept out of search). Click "Copy signature", then paste into Gmail settings.
- Its images live in `assets/email/` and must stay at those URLs, or signatures already in use will show broken images. To change a social link, phone or title, edit `email-signature.html` and re-copy.

## Hosting files

- `.htaccess`: server settings for Hostinger (LiteSpeed/Apache). Forces https://www., redirects the old site's /about, /contact and /offering pages, serves `404.html` for missing pages, blocks the Git folder and notes, sets security headers (HSTS, content security policy, permissions policy) and caching. If you add a new outside service (fonts, scripts, a Shopify cart), add its domain to the content security policy or the browser will block it.
- `robots.txt` and `sitemap.xml`: for search engines. Update `lastmod` in the sitemap after big changes.
- `site.webmanifest`: home-screen icon details.

## Design and the house-style skill

- The full design system is the "Simple & Two Points House Style" artifact in Joe's Claude account. `design/house-style/` is a copy of it as a Claude skill.
- To use it in a new project: zip the `house-style` folder and upload it in Claude (Settings, Capabilities, Skills).
- If the design changes, update the artifact first, then refresh this copy.

## Notes

- The enquiry form opens the visitor's email app addressed to Joe. To have it send directly, point the form at a form service (Formspree, Netlify Forms, Web3Forms) in `assets/js/main.js`.
- All photos and video on the home page are real Two Points site footage. The only AI-derived imagery is the product silhouettes on the shop page.
- The logo files are the original artwork, only resized. Do not redraw or recolour them.
- The design is a sister to the Simple website: a dark band top and bottom, a white page between, and the Alpenglow gradient used sparingly.

## Store accounts (built, switched OFF until the Shopify client ID is added)

- **What it does:** customers sign in or create an account at `/account.html`, their cart follows them between devices,
  and a business can apply for trade pricing. Joe approves in Shopify admin.
- **No server or database of our own.** The browser talks straight to Shopify's Customer Account API
  (`assets/js/account.js`). Sign-in is Shopify's own page: the customer types their email and gets a 6-digit code.
- **Switched off by default:** `assets/js/account-config.js` has a blank `clientId`. While blank, the account icon is
  hidden, nothing extra loads, and `/account.html` says "Accounts open soon".
- **To switch on:** in Shopify admin add the **Headless** sales channel → create a storefront → Customer Account API →
  choose **Public** client, then set Callback URI `https://www.twopoints.co.nz/account.html`, JavaScript origin
  `https://www.twopoints.co.nz` and Logout URI `https://www.twopoints.co.nz/account.html`. Paste the Client ID into
  `account-config.js`. The client ID is public, not a secret.
- **Where things live in Shopify** (customer metafields, namespace `custom`, writable by the signed-in customer):
  `saved_cart` (the cart, as `{at, items}`), and the trade application: `trade_business`, `trade_nzbn`, `trade_phone`,
  `trade_note`, `trade_applied_on`.
- **Trade approval:** the customer tag `trade`. Customers cannot set tags, so only Joe can approve. The segment
  "Trade applications waiting" lists who has applied; add the tag `trade` to approve, or `trade-declined` to decline.
  The segment "Trade customers" is everyone approved; the trade discount in Shopify is aimed at that segment.
- **Trade price at checkout:** the checkout button passes the signed-in customer to Shopify
  (`buyerIdentity.customerAccessToken` in `assets/js/shop.js`), so a discount set for the "Trade customers" segment
  comes off automatically. Trade prices are not shown on product cards.
- **Cart rules:** first sign-in on a device joins the device's cart with the account's; after that the newest wins.
  Signing out clears the device (the cart is safe in the account).
- **Security settings:** `.htaccess` allows connections to `shopify.com` and the store's `myshopify.com` address only.
- `privacy.html` describes what accounts keep. Update it if that changes.
- **Not yet tested against the real Shopify sign-in** (needs the client ID). Tested with a stand-in for Shopify.
