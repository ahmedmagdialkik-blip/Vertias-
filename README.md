# Veritas MUN — A Note from the IT Team

This website now displays a farewell message from the Veritas MUN IT Team.

## Structure
- `/` — Farewell message from the IT Team (`ItTeamNoticePage`).
- `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt` — Search and AI discovery files pointing solely to the farewell message.
- `/404.html` — Custom not-found page with `noindex, nofollow`.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
