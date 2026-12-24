# Bull City Shirts: monogrammed mockneck page
- `site/mockneck.json`: price, shipping, starting stock, threads, styles. Paid Square orders are subtracted automatically.
- `site/functions/api/mockneck.js`: checks stock and opens Square checkout. Needs the secret `SQUARE_ACCESS_TOKEN`.
- Cloudflare Pages settings: branch `bcs-mocknecks`, root directory `site`, no build command, output `/`.
