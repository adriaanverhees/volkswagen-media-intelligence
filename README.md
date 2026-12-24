# Volkswagen Media Intelligence

Persoonlijke, onafhankelijke nieuwsmonitor over Volkswagen. Verzamelt elk uur nieuws, voegt dubbele berichten samen, maakt Nederlandse samenvattingen en leert wat jij belangrijk vindt. Geen officiële website van Volkswagen.

## Online zetten (eenmalig, ongeveer een kwartier)

1. **GitHub**: maak een gratis account op github.com en zet deze map in een nieuwe, besloten (private) repository met de naam `volkswagen-media-intelligence`.
2. **Cloudflare**: maak een gratis account op dash.cloudflare.com. Kies het gratis abonnement; een betaalkaart is niet nodig.
3. Ga in Cloudflare naar **Workers & Pages**, kies **Create application** en dan **Import a repository**. Koppel GitHub en kies de repository.
4. Laat de naam `volkswagen-media-intelligence` staan (die moet gelijk zijn aan `name` in `wrangler.jsonc`). Het deploycommando is `npx wrangler deploy`. Klik op **Save and Deploy**.
5. Open de Worker, ga naar **Settings > Variables and Secrets** en voeg een **Secret** toe met de naam `ADMIN_PASSWORD`. Kies een uniek wachtwoord van minstens 12 tekens. Zet dit nooit in GitHub.
6. Open het adres dat eindigt op `.workers.dev`. Binnen ongeveer tien minuten start de eerste verzameling vanzelf. Direct starten kan via **Inloggen > Systeemstatus > Nu nieuws ophalen**.

Elke wijziging in GitHub wordt daarna automatisch online gezet. De database blijft daarbij bewaard.

## Hoe het werkt

| Onderdeel | Plek |
|---|---|
| Website | `public/` (gewone HTML, CSS en JavaScript, geen bouwstap) |
| Voordeur, snelheidslimiet | `src/index.ts` |
| Database en taken | `src/hub.ts`: één Durable Object met SQLite, zodat taken nooit door elkaar lopen |
| Verzamelen, analyse, weekrapporten | `src/pipeline.ts`, `src/feeds.ts` |
| Ontdubbelen | `src/cluster.ts` |
| Relevantie en categorieën zonder AI | `src/classify.ts` |
| AI-opdrachten en controle van antwoorden | `src/ai.ts` |
| Persoonlijke aanbevelingen | `src/recommend.ts` |
| Openbare en beheer-API | `src/api.ts` |
| Schema, migraties, standaardbronnen | `src/db.ts` |

De keuze voor de ingebouwde Cloudflare-database in plaats van Supabase/PostgreSQL scheelt een account en een onderdeel dat kan uitvallen.

## Lokaal testen

`npm install`, daarna `npm test` (rekenregels), `npm run test:integration` (hele keten met fictieve gegevens) en `npm run typecheck`.

Zie `docs/ONDERHOUD.md` voor onderhoud en `docs/CHECKLIST.md` voor de stand per eis.
