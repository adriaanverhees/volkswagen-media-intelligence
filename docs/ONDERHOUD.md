# Onderhoud

**Een bron werkt niet.** Kijk bij *Nieuwsbronnen*. Het systeem zoekt bij een fout zelf naar een nieuw feedadres en probeert het steeds minder vaak opnieuw. Blijft het rood, zet de bron uit of voeg het juiste adres toe. Veel uitgevers komen toch binnen via de zoektermen.

**Google News weigert verzoeken.** Dit kan gebeuren vanaf cloudservers. Het systeem pauzeert dan 90 minuten; Bing News, GDELT en de eigen feeds lopen door.

**Samenvattingen lopen achter.** Het gratis AI-tegoed is 10.000 neurons per dag en begint om 00:00 UTC opnieuw. De wachtrij gaat vanzelf verder.

**Een AI-model verdwijnt.** Vul bij *Instellingen* een ander Workers AI-model in dat in het gratis abonnement zit.

**Twee verhalen horen bij elkaar, of juist niet.** Gebruik *Duplicatenbeheer* of de knop *Splitsen*. De correctie telt mee voor nieuwe berichten.

**Wachtwoord wijzigen.** Pas `ADMIN_PASSWORD` aan in Cloudflare. Je bent daarna op alle apparaten uitgelogd.

**Toegangscode.** Stel je in bij *Toegang en team*. Een nieuwe code sluit iedereen uit die de nieuwe nog niet heeft ingevuld. Zonder code is de site openbaar.

**Database wijzigen.** Voeg een regel toe aan het einde van `MIGRATIONS` in `src/db.ts`. Pas bestaande regels nooit aan.

**Kosten.** Blijf op Workers Free. Bij een limiet stopt de betreffende dienst tot de volgende dag; er volgt geen rekening. Upgraden kan later zonder de site te verbouwen.

**Kopie maken.** *Gebruikslimieten > Archief downloaden*.

## Wat bewust wordt gerespecteerd
- Alleen openbare adressen via https; `robots.txt`, betaalmuren en AI-voorbehouden van uitgevers.
- Volledige artikelen worden niet opgeslagen, alleen een korte omschrijving, samenvatting en link.
- De bezoekteller bewaart alleen aantallen per dag en per onderdeel, zonder cookies of persoonsgegevens. IP-adressen staan alleen tijdelijk in het werkgeheugen voor de snelheidslimiet; bij een mislukte inlogpoging wordt een kwartier lang een gehashte versie bewaard.
