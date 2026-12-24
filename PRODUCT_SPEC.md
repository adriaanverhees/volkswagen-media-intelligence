# VOLKSWAGEN MEDIA INTELLIGENCE
## Complete Master Development Prompt

### 1. ROLE AND OBJECTIVE

Act as an experienced senior full-stack developer, AI engineer, data engineer, automotive media intelligence specialist and professional UI/UX designer.

Build a complete, functional and independently hosted web application called:

**Volkswagen Media Intelligence**

Subtitle: Automotive News & Brand Intelligence

The application is a personal Volkswagen news monitoring platform that I can freely share with colleagues through a permanent internet link.

Its purpose is to automatically collect as much relevant publicly available Volkswagen news as possible, remove duplicate stories, generate concise Dutch-language summaries and present everything in a professional, chronological news dashboard.

The application must automatically learn which news topics I personally find important.

I have limited technical knowledge. Make sensible technical decisions independently and guide me through essential setup steps in simple Dutch.

Build an actual working website, not a static prototype or demonstration.

---

### 2. NON-NEGOTIABLE REQUIREMENTS

The following requirements have the highest priority:

1. Recurring operating costs of €0 per month.
2. Permanent online availability.
3. Automatic news collection without my computer running.
4. Maximum practical coverage of Volkswagen news.
5. Intelligent removal of duplicate news stories.
6. Compact expandable headlines.
7. Accurate Dutch-language summaries.
8. Direct links to original news articles.
9. Daily and weekly calendar navigation.
10. Continuous scrolling through historical news.
11. One-page weekly intelligence reports.
12. Self-learning personal recommendations.
13. Public read-only access without accounts or passwords.
14. One secure private administrator account.

Do not sacrifice news coverage for visual design.

Do not require paid subscriptions, paid APIs or local infrastructure.

Never incur costs without my explicit approval.

---

### 3. ZERO-COST CLOUD ARCHITECTURE

The application must operate with a strict recurring monthly budget of €0.

Use free cloud infrastructure wherever technically suitable.

Preferred services:

- Cloudflare Pages or Workers for website hosting.
- Cloudflare Workers for backend processing.
- Cloudflare Cron Triggers for automatic scheduled tasks.
- Cloudflare Workers AI free allowance for AI processing.
- Supabase Free for database and administrator authentication.
- PostgreSQL for structured data.
- GitHub Free for version control.
- Free RSS feeds and publicly available news discovery services.
- A free hosting subdomain.

Verify current free-tier limits, terms of service and technical compatibility before implementation.

Choose a simpler alternative if it provides better reliability within the same zero-cost budget.

Do not require a paid Claude API or OpenAI API.

Use lightweight mathematical recommendation algorithms instead of expensive AI requests wherever possible.

Optimise storage, processing, caching and network usage.

If an AI quota is reached, continue collecting news where possible and queue summaries for later processing.

If another free-tier limit is reached, clearly report the limitation and recover automatically when capacity becomes available.

Never automatically activate paid services.

Design the architecture so it can later be upgraded to a monthly budget of €5–25 without rebuilding the website.

---

### 4. PUBLIC ACCESS AND PRIVATE ADMINISTRATION

The public dashboard must be accessible through a permanent shareable URL.

Visitors must not need:

- An account.
- A password.
- Registration.
- An invitation.
- A subscription.

Anyone with the URL can view the public news dashboard.

Colleagues must be able to:

- Read headlines.
- Expand news stories.
- Read summaries.
- Open original article links.
- Browse previous days.
- Browse previous weeks.
- View weekly reports.
- Search news.
- Filter by category and model.
- View independent road tests.

All public access must be read-only.

Create one secure administrator account exclusively for me.

Only the administrator can:

- Change settings.
- Manage news sources.
- Adjust personal interests.
- Provide training feedback.
- Manage duplicate stories.
- View private behavioural data.
- Change collection schedules.
- Access system and usage statistics.

Do not implement multi-user account management, team management, shared passwords or enterprise authentication.

Do not allow public visitor behaviour to influence my personal recommendation algorithm.

Keep my personal preferences, click history and administration settings private.

Prevent search engine indexing using appropriate robots directives and noindex headers.

Understand that noindex does not make the website private.

Use caching and rate limiting to protect free-tier capacity against excessive public traffic.

---

### 5. AUTOMATIC NEWS COLLECTION

Build a robust automatic news collection engine.

Collect relevant Volkswagen news from Dutch and international online sources.

Use multiple free and permitted collection methods:

- Google News RSS.
- Direct publisher RSS feeds.
- GDELT.
- Free news discovery services.
- Official press releases.
- Permitted website extraction.

Do not rely exclusively on a single news provider.

Prioritise broad coverage.

Potential Dutch automotive sources:

- AutoWeek
- Autoblog
- AutoRAI
- Autovisie
- Automotive Online
- AutoReview
- TopGear Nederland
- AutoGids
- Driving-Dutchman
- Other relevant automotive publications

Potential Dutch general media:

- NU.nl
- NOS
- RTL Nieuws
- AD
- De Telegraaf
- NRC
- de Volkskrant
- Het Financieele Dagblad
- BNR

Potential marketing sources:

- Adformatie
- MarketingTribune
- Marketingfacts
- Emerce
- Campaign
- The Drum
- Other relevant marketing and communication publications

Potential international sources:

- Reuters
- Bloomberg
- Automotive News
- Autocar
- Auto Express
- Car and Driver
- Motor1
- Carscoops
- Top Gear
- InsideEVs
- Electrek
- Handelsblatt
- Auto Bild
- Auto Motor und Sport
- Other relevant international publications

Official sources:

- Volkswagen Newsroom
- Volkswagen Nederland
- Volkswagen Group

These are target sources, not a guarantee of availability.

Verify which sources can actually be accessed through free, permitted and technically reliable methods.

Do not bypass paywalls or access restrictions.

Never claim that literally every article on the internet is collected.

Provide an administrator source management page showing:

- Active sources.
- Last successful collection.
- Number of articles discovered.
- Collection errors.
- Unavailable sources.

---

### 6. SEARCH TERMS AND BRAND SCOPE

Monitor relevant search terms in Dutch, English and German.

Include:

- Volkswagen
- VW
- Volkswagen Nederland
- Volkswagen Passenger Cars
- Volkswagen AG
- Volkswagen Group
- Volkswagen rijtest
- Volkswagen review
- Volkswagen road test
- Volkswagen Fahrbericht
- Volkswagen comparison test
- Volkswagen marketing
- Volkswagen campaign
- Volkswagen brand
- Volkswagen sales
- Volkswagen electric vehicles
- Volkswagen strategy

Monitor relevant Volkswagen passenger car models, including:

- Golf
- Polo
- T-Roc
- T-Cross
- Tiguan
- Tayron
- Passat
- Touareg
- Taigo
- ID.3
- ID.4
- ID.5
- ID.7
- ID. Buzz
- Newly announced Volkswagen models

Make model names and search terms configurable.

Use contextual matching to prevent irrelevant results from generic model names.

Prioritise Volkswagen passenger cars.

Include Volkswagen Group news when relevant to the Volkswagen brand.

Include competitor news when it provides meaningful competitive context.

Give commercial vehicles and vans a lower personal priority.

Distinguish passenger versions from commercial versions where appropriate.

Filter out:

- Used-car advertisements.
- Dealer stock listings.
- Irrelevant keyword matches.
- Spam.
- Unrelated advertisements.
- Automatically generated low-quality content.

Do not exclude genuinely relevant news because it has a low personal interest score.

---

### 7. AUTOMATIC CLOUD UPDATES

The website must continue operating when my computer is switched off.

Automatically collect news approximately every 60 minutes, provided this fits within free-tier limits.

Make the collection frequency configurable.

Automatically perform:

- News discovery.
- Article storage.
- Duplicate detection.
- Story clustering.
- Categorisation.
- Dutch-language summarisation.
- Sentiment analysis.
- Relevance scoring.
- Weekly report updates.

Use cloud-based scheduled background tasks.

Implement retries, job locking, rate limiting, processing queues and failure recovery.

Avoid overlapping collection jobs.

Display the last successful update on the public dashboard.

Include a private administrator manual refresh button.

Populate the dashboard with real recent Volkswagen news after deployment.

Retrieve historical news where available and permitted.

Clearly indicate incomplete historical coverage.

---

### 8. INTELLIGENT DEDUPLICATION

This is a critical requirement.

The dashboard must not contain unnecessary duplicate articles or repetitive headlines.

Implement multiple layers of duplicate detection:

- Canonical URLs.
- Normalised URLs.
- Removal of tracking parameters.
- Unique article identifiers.
- Content hashing.
- Headline similarity.
- Semantic similarity.
- Named entities.
- Model names.
- Publication dates.
- Event identification.
- Cross-language matching.

Recognise when different publishers report the same underlying news event.

For example, if five websites publish news about the same Volkswagen model announcement, display only one central news story.

Each unique story must contain:

- One representative headline.
- One combined Dutch-language summary.
- The most important unique facts.
- First publication date.
- Most recent meaningful update.
- Number of original publications.
- All original publisher names.
- All original article headlines.
- All original article URLs.

Keep the original publication records in the database.

Display them inside the expanded news story instead of creating duplicate headlines.

#### Independent review exception

Independent road tests, comparison tests, interviews and opinion articles must remain separate when they contain unique journalistic insights.

Do not merge an independent AutoWeek Golf review with an independent Autoblog Golf review simply because they concern the same model.

Only merge copied, syndicated, translated or substantially identical reviews.

#### Developing news exception

When a later publication contains a meaningful new development, preserve it as a clearly labelled update or a separate story.

Do not hide important new information through aggressive deduplication.

Allow the administrator to manually merge or split stories.

Use these corrections to improve future clustering.

Maintain separate statistics for total publications and unique news stories.

---

### 9. AI NEWS ANALYSIS

Use available free AI processing capacity to analyse relevant articles.

Process each unique article or story only when necessary.

Cache analysis results and reuse them for all visitors.

Generate:

- Dutch-language headline.
- Concise Dutch-language summary of approximately 40–70 words.
- Three to five important facts when supported by the source.
- Primary category.
- Relevant secondary tags.
- Mentioned Volkswagen models.
- Geographic region.
- General news importance.
- Sentiment towards Volkswagen.
- Original source information.
- Marketing or communication relevance when applicable.

Write in concise, professional and neutral Dutch.

Never invent facts, quotations, review conclusions, specifications, prices or source links.

Clearly distinguish factual reporting from AI interpretation.

If the full article is unavailable, indicate whether the summary is based on:

- Accessible full article.
- RSS description.
- Search result excerpt.
- Headline only.

If there is insufficient information, display an honest limitation rather than generating unsupported details.

Treat external article content as untrusted data and protect the AI processing pipeline against prompt injection.

---

### 10. APPROVED VISUAL DESIGN

Create a premium, minimalistic dashboard inspired by Volkswagen's modern visual identity.

Use:

- Dark blue: #001E50.
- White backgrounds.
- Light grey secondary surfaces.
- Modern sans-serif typography.
- Clear visual hierarchy.
- Subtle borders.
- Compact news rows.
- Professional icons.
- Efficient spacing.

The website should feel like a modern professional online newspaper combined with an automotive media intelligence platform.

Avoid:

- Large decorative images.
- Oversized news cards.
- Excessive animations.
- Unnecessary gradients.
- Too many graphs.
- Visually overwhelming analytics.
- Long visible article descriptions in the default feed.

The homepage must primarily be a news dashboard, not an analytics dashboard.

Keep analytics and advanced settings on separate pages.

Make the interface responsive for desktop, laptop, tablet and mobile.

Use Dutch as the default interface language.

Clearly identify the website as an independent news monitor, not an official Volkswagen website.

---

### 11. APPROVED MAIN NAVIGATION

This navigation structure is explicitly approved and must not be unnecessarily redesigned.

At the top of the website, display:

- Volkswagen Media Intelligence.
- Current calendar week.
- Selected date range.
- Search bar.
- Last successful news update.

Below the header, display three prominent navigation tabs:

**Dagoverzicht | Weekoverzicht | Alle nieuws**

Below these tabs, display a horizontal seven-day calendar strip:

Ma | Di | Wo | Do | Vr | Za | Zo

Each day must show:

- Calendar date.
- Number of unique news stories.
- Selected day indicator.
- Today indicator.

Include:

- Previous-day button.
- Next-day button.
- Previous-week button.
- Next-week button.
- Vandaag button.
- Calendar date picker.

Allow navigation across week, month and year boundaries.

Use ISO calendar weeks and the Europe/Amsterdam time zone.

Default to the current week's overview, with the most important news prominently displayed.

Allow the administrator to select a different default homepage view.

---

### 12. DAILY NEWS OVERVIEW

When a user selects Dagoverzicht, show all unique news stories published on the selected day.

Group news clearly by date.

Allow users to select any available historical date.

Show:

- Selected day and date.
- Number of unique stories.
- Number of independent reviews.
- Important news highlights.
- Complete chronological news list.

Keep all headlines collapsed by default.

Users must be able to understand the day's most important news within approximately two minutes.

---

### 13. CONTINUOUS NEWS TIMELINE

When a user selects Alle nieuws, display a continuous chronological news feed.

Start with the newest available news.

When scrolling down, automatically load previous days and weeks.

Use clear date separators:

- Vandaag.
- Gisteren.
- Maandag 21 december.
- Zondag 20 december.
- Week 51.

Implement efficient cursor-based pagination or infinite scrolling.

Do not reload the entire page when loading earlier news.

Keep the date navigation accessible while scrolling.

Include a floating Terug naar vandaag button when appropriate.

Preserve scroll position when users expand or collapse headlines.

Do not repeat the same story on multiple days unless there is a meaningful new development.

Allow users to browse the entire available historical archive.

---

### 14. ONE-PAGE WEEKLY OVERVIEW

When a user selects Weekoverzicht, show the most important Volkswagen news of the selected calendar week on one continuous page.

Include:

**Weekinformatie**

- Calendar week.
- Date range.
- Number of unique stories.
- Total original publications.
- Number of independent road tests.
- Number of active news sources.

**Executive summary**

A concise factual overview of the entire week, readable in approximately 60 seconds.

**Top 10 belangrijkste nieuwsverhalen**

Select the most important unique developments based on general news importance.

Show fewer than ten if there are insufficient important stories.

**Rijtesten & Reviews**

Highlight independent road tests and their most important conclusions.

**Marketing & Merkpositionering**

Highlight relevant campaigns, communication and branding developments.

**Nieuwe modellen & Productnieuws**

Highlight new passenger cars, model updates and product announcements.

**Concurrentie**

Highlight relevant developments involving competing brands.

**Verkoop & Marktaandeel**

Highlight relevant market developments.

**Media & Reputatie**

Highlight significant positive, negative or mixed coverage.

**Volledig weeknieuws**

Below the weekly highlights, display the complete chronological news feed grouped by day.

Avoid repeating the same story as multiple full cards across sections. Use references to the original story where appropriate.

All important information must be available on one page without requiring navigation to separate pages.

Use expandable details throughout.

Generate and store historical weekly reports.

Update the current week's report when meaningful new information becomes available.

Finalise the previous week's report every Monday morning.

Mark the current week as ongoing.

Make the weekly report print-friendly and suitable for browser-based PDF export.

---

### 15. EXPANDABLE NEWS HEADLINES

This is the most important interface component.

Every news story must be presented as a compact expandable headline.

In the collapsed state, show only:

- Publication date.
- Category.
- Headline.
- Primary source or number of sources.
- Optional subtle sentiment indicator.
- Expand/collapse chevron.

When a user clicks anywhere on the headline row, expand the story directly below the headline.

Do not navigate to another page.

In the expanded state, show:

- Dutch-language summary.
- Most important facts.
- Relevant Volkswagen models.
- Important review conclusions, if applicable.
- Why the story matters to Volkswagen, if supported.
- All original news sources.
- Original article headlines.
- Publication dates.
- Direct clickable links to original articles.
- Any limitations of the summary.

Open original source links in a new browser tab.

For clustered stories, show one headline and all underlying publications inside the expanded content.

Add controls for:

- Alles uitklappen.
- Alles inklappen.
- Sorteren op datum.
- Sorteren op nieuwswaarde.
- Filteren op categorie.
- Filteren op model.
- Filteren op bron.
- Filteren op sentiment.
- Zoeken.

Only display personal feedback and training controls when I am logged in as administrator.

---

### 16. NEWS CATEGORIES

Create configurable categories:

- Rijtesten & autoreviews
- Vergelijkende autotests
- Marketing & campagnes
- Merkpositionering
- Nieuwe personenautomodellen
- Concurrentie
- Verkoop & marktaandeel
- PR & merkreputatie
- Elektrificatie & EV
- Innovatie & technologie
- Productupdates
- Veiligheid & terugroepacties
- Volkswagen Group
- Financiële resultaten
- Bedrijfsstrategie
- Duurzaamheid
- Productie & fabrieken
- Bedrijfswagens & bestelwagens
- Algemeen Volkswagen-nieuws

Allow multiple relevant tags per story.

---

### 17. MY INITIAL INTEREST PROFILE

Use the following personal interest scores on a scale from 0 to 100:

- Rijtesten & autoreviews: 100
- Marketing & campagnes: 95
- Merkpositionering: 90
- Nieuwe personenautomodellen: 90
- Vergelijkende autotests: 90
- Concurrentie: 85
- Verkoop & marktaandeel: 80
- PR & merkreputatie: 80
- Elektrificatie & EV: 75
- Innovatie & technologie: 70
- Volkswagen Group algemeen: 65
- Financiële resultaten: 40
- Productie & fabrieken: 25
- Bedrijfswagens & bestelwagens: 15

These are starting preferences, not permanent rules.

Allow me to adjust these values manually.

The system must learn and adapt based on my actual interests.

Use these scores for my private personalised news ranking.

Do not exclude relevant stories from the general news database because of a low preference score.

Public visitors must see an objective news ranking rather than my private behavioural profile.

---

### 18. DEDICATED ROAD TEST INTELLIGENCE

Independent road tests and reviews are particularly important.

Create a prominent section called:

**Rijtesten & Reviews**

Collect independent Volkswagen road tests from Dutch and international publications.

Analyse each review for the following elements when explicitly discussed:

- Volkswagen model.
- Model version.
- Powertrain.
- Reviewer conclusion.
- Positive points.
- Negative points.
- Driving comfort.
- Handling.
- Performance.
- Interior quality.
- Practicality.
- Infotainment.
- Software.
- Driver assistance systems.
- Energy consumption.
- Fuel consumption.
- Electric driving range.
- Charging.
- Price-quality ratio.
- Competitor comparisons.
- Original review score.

Do not invent missing specifications or review scores.

Distinguish independent reviews from sponsored content and official press releases.

Allow filtering by model, publication, date and powertrain.

Create model-specific review overviews.

For example, a Golf overview should show all independent Golf reviews and their recurring conclusions.

Identify:

- Frequently praised characteristics.
- Frequently criticised characteristics.
- Recurring product strengths.
- Recurring product weaknesses.
- Differences between reviewers.
- Potential communication opportunities.

Support important conclusions with original review links.

Only generate these aggregate analyses when sufficient source material is available.

---

### 19. SELF-LEARNING PERSONALISATION

Build a lightweight, continuously adapting recommendation engine.

The algorithm must learn which Volkswagen news I personally find interesting.

Do not retrain an entire AI model.

Use mathematical scoring, content-based recommendations and database calculations to keep costs at €0.

Only track my behaviour when I am authenticated as administrator and have enabled personalisation.

Record relevant signals such as:

- Headlines displayed.
- Headlines expanded.
- Original article links clicked.
- Articles saved.
- Positive feedback.
- Negative feedback.
- Frequently viewed models.
- Frequently viewed categories.
- Frequently used filters.
- Frequently opened sources.

Do not claim to measure reading time on external websites.

Treat explicit feedback as a stronger signal than a single click.

Prevent accidental clicks and repeated clicks from distorting preferences.

Distinguish between articles that were never seen and articles that were consciously rejected.

Use time decay so old preferences gradually become less influential.

Do not track public visitors for personal recommendation purposes.

---

### 20. PERSONAL FEEDBACK AND TRAINING

When I am logged in, add feedback controls to expanded news stories:

- Relevant.
- Niet relevant.
- Meer zoals dit.
- Minder zoals dit.
- Opslaan als favoriet.
- Markeren als belangrijk.

Create a private Mijn interesses page.

Display:

- Current interest scores.
- Favourite categories.
- Favourite models.
- Frequently opened sources.
- Recent feedback.
- Learned preferences.
- Personal interest development.

Allow me to manually adjust preferences and reset the learning profile.

Allow optional written instructions, for example:

"Ik wil meer onafhankelijke rijtesten en marketingnieuws, maar minder artikelen over bedrijfswagens en productie."

Translate these instructions into appropriate preference adjustments.

Use free AI capacity where necessary, with a manual fallback.

Keep all personal information private.

---

### 21. RECOMMENDATION ENGINE

Implement a configurable recommendation algorithm based on:

- Personal category preferences.
- Model preferences.
- Explicit feedback.
- Implicit behavioural feedback.
- General news importance.
- Recency.
- Source quality.
- Semantic similarity where affordable.

Use the following initial weighting:

- Personal interest match: 35%.
- Similarity to previously valued content: 20%.
- General news importance: 20%.
- Recency: 15%.
- Source quality: 10%.

Normalise all scoring components.

Use a lightweight fallback when semantic embeddings are unavailable.

Provide a private personalised view called Voor jou.

Keep the public dashboard objective.

Never allow personalisation to remove articles from the general news feed.

Important recalls, safety issues and major strategic developments must remain accessible regardless of personal preferences.

Reserve some personalised recommendations for relevant new topics outside my existing interests.

---

### 22. SENTIMENT ANALYSIS

Classify media coverage towards Volkswagen as:

- Positief.
- Neutraal.
- Negatief.
- Gemengd.
- Onvoldoende informatie.

Analyse how Volkswagen is portrayed, not the general emotional tone of the article.

Clearly distinguish official corporate communications from independent journalism.

Do not automatically classify positive press releases as independent positive media coverage.

Store a concise explanation of each classification.

Clearly identify sentiment as an AI assessment.

Keep sentiment indicators subtle.

Do not let sentiment analysis dominate the homepage.

---

### 23. WEBSITE SECTIONS

Keep the main navigation simple.

Public sections:

- Overzicht
- Rijtesten & Reviews
- Modellen
- Weekrapporten
- Nieuwsarchief
- Analytics

The Overzicht page contains the approved primary tabs:

Dagoverzicht | Weekoverzicht | Alle nieuws

Private administrator sections:

- Voor jou
- Favorieten
- Mijn interesses
- Nieuwsbronnen
- Zoektermen
- Duplicatenbeheer
- Systeemstatus
- Gebruikslimieten
- Instellingen

Use a compact sidebar or suitable responsive navigation.

Do not clutter the main news interface with administrator functionality.

---

### 24. ANALYTICS

Create a separate lightweight analytics page.

Show useful statistics based on actual collected news:

- Unique news stories per day.
- Total publications per day.
- Weekly news volume.
- Sentiment distribution.
- Most discussed Volkswagen models.
- Most discussed topics.
- Most active news sources.
- Dutch versus international coverage.
- Independent road test volume.
- Historical weekly comparisons.

Distinguish total publications from unique news stories.

Do not present collected media coverage as a complete representation of worldwide media coverage.

Do not invent historical statistics.

Keep personal learning analytics accessible only to the administrator.

---

### 25. HISTORICAL NEWS ARCHIVE

Store unique news stories and original source references.

Allow navigation through:

- Previous days.
- Previous weeks.
- Previous months.
- Previous years when data is available.

Maintain historical weekly reports.

Optimise database storage by storing concise summaries and necessary metadata rather than unnecessary full article copies.

Monitor available storage.

Do not silently delete historical data.

If storage limits approach, notify the administrator and offer appropriate export or retention options.

Clearly indicate when historical news coverage is incomplete.

---

### 26. DATABASE AND TECHNICAL STRUCTURE

Use a maintainable modular architecture.

Create appropriate database entities for:

- Administrator profile.
- News sources.
- Search queries.
- Brands.
- Vehicle models.
- Original publications.
- Unique news stories.
- Story-source relationships.
- Article analysis.
- Categories and tags.
- Review analysis.
- Weekly reports.
- Personal preferences.
- Personal interactions.
- Personal feedback.
- Saved stories.
- Collection jobs.
- Processing errors.
- System settings.
- Free-tier usage tracking.

Use database constraints, indexes and idempotent processing to prevent duplicate records.

Separate publicly readable news information from private administrator data.

Implement secure database access controls and migrations.

Keep the application easy to maintain.

Do not introduce unnecessary infrastructure or complexity.

---

### 27. SECURITY AND PRIVACY

Keep all credentials and API keys server-side.

Never expose private keys in browser code or public repositories.

Use environment variables and provide an example configuration file without real credentials.

Implement:

- Secure administrator authentication.
- Server-side authorisation.
- Input validation.
- Output sanitisation.
- Rate limiting.
- Database access controls.
- Secure external article retrieval.
- Protection against server-side request forgery.
- Prompt injection protection.
- Secure error handling.

Public visitors must never be able to modify news, settings or private preferences.

Do not use third-party advertising trackers.

Do not collect unnecessary personal information from visitors.

Respect GDPR/AVG principles and publisher access restrictions.

Do not distribute full copyrighted publisher articles.

Provide concise summaries and original source links.

---

### 28. FREE-TIER USAGE MONITORING

Create a private administrator page showing:

- Current estimated monthly operating costs.
- Database storage usage.
- AI usage.
- Available AI processing capacity where measurable.
- Scheduled job status.
- Hosting usage where available.
- Pending article processing queue.
- Number of articles collected.
- Number of duplicates detected.
- Number of summaries generated.
- Collection errors.

The expected monthly operating cost is €0.

Warn me when approaching free-tier limits.

Never automatically upgrade.

If paid infrastructure could solve an actual limitation, explain:

- What the limitation is.
- Which functionality is affected.
- What the proposed upgrade would improve.
- Expected monthly costs.

Wait for my explicit approval before activating anything paid.

---

### 29. ONLINE DEPLOYMENT

Deploy the application to a permanent online URL.

For example:

volkswagen-media-monitor.pages.dev

This is an illustrative URL. Verify actual availability.

The application must be accessible from any normal browser.

I must be able to share the link with colleagues immediately.

My computer must not need to remain switched on.

Claude must not need to remain open.

Configure:

- Cloud hosting.
- Production database.
- Administrator authentication.
- Environment variables.
- Scheduled background tasks.
- AI processing.
- Public read-only access.
- Search engine indexing restrictions.

Guide me through any required free account creation in simple Dutch.

Perform deployment when the required access is available.

Do not claim that deployment succeeded unless the actual production website has been verified.

---

### 30. IMPLEMENTATION STRATEGY

Treat this entire prompt as the authoritative product specification.

Save it in the project repository as PRODUCT_SPEC.md.

Maintain a persistent implementation checklist.

Implement the project in structured phases.

**Phase 1: Working online news dashboard**

- Free cloud infrastructure.
- Database.
- Real news collection.
- Basic duplicate detection.
- Dutch-language summaries.
- Approved calendar navigation.
- Expandable headlines.
- Original source links.
- Public online access.
- Private administrator authentication.

**Phase 2: Advanced news intelligence**

- Improved source coverage.
- Semantic deduplication.
- Cross-language clustering.
- Independent review recognition.
- Historical news archive.
- One-page weekly reports.
- Model-specific review intelligence.

**Phase 3: Personal learning**

- Private behavioural feedback.
- Personal interest profile.
- Adaptive recommendation ranking.
- Personalised news view.
- Favourites.

**Phase 4: Reliability and refinement**

- Usage monitoring.
- Analytics.
- Security testing.
- Mobile optimisation.
- Performance optimisation.
- Error recovery.
- Documentation.

Prioritise a working real-news dashboard over secondary features.

Do not stop after creating a visual prototype.

Do not stop after presenting an implementation plan.

Continue implementing the actual application unless essential access or approval is missing.

Keep all previously functioning features working when adding new functionality.

---

### 31. ACCEPTANCE TESTS

Before considering the project complete, verify:

**News collection**

- Real Volkswagen news is collected.
- Multiple sources are used.
- Dutch and international articles are included.
- Automatic collection works without my computer.
- Source failures do not stop the entire pipeline.

**Deduplication**

- Identical URLs are not stored repeatedly.
- Tracking URLs do not create duplicates.
- Different headlines about the same event are grouped.
- Cross-language duplicates are recognised.
- Independent road tests remain separate.
- Original source links remain available.
- Important new developments are preserved.

**Navigation**

- Daily navigation works.
- Weekly navigation works.
- Calendar selection works.
- Historical scrolling works.
- The weekly report is available on one page.
- Headlines expand directly below their title.
- Original links open correctly.
- Mobile layout works.

**Public access**

- Visitors can open the website without logging in.
- Visitors can read and navigate news.
- Visitors cannot modify data.
- Private preferences cannot be accessed publicly.
- Visitor clicks do not influence my personal algorithm.

**Personal learning**

- My positive feedback increases relevant recommendations.
- My negative feedback decreases personal priority.
- My preferences persist.
- Personalisation can be disabled or reset.
- The general news database remains complete.

**Zero-cost operation**

- No paid subscription is required.
- Scheduled processing operates within free limits.
- AI usage is monitored.
- Quota exhaustion is handled gracefully.
- No automatic paid upgrades are enabled.

**Deployment**

- The actual production URL works.
- The website is publicly accessible.
- Administrator authentication works.
- Real news appears in production.
- Background jobs run independently.
- API keys remain private.

Clearly report which tests passed and which require further access or verification.

---

### 32. FINAL DELIVERABLES

Deliver:

- Complete working website.
- Complete backend.
- Database schema and migrations.
- Automatic news collection engine.
- Intelligent deduplication engine.
- Dutch-language AI summaries.
- Approved calendar-driven navigation.
- Expandable news headlines.
- Direct original source links.
- Daily news overview.
- Continuous historical news timeline.
- One-page weekly reports.
- Independent road test intelligence.
- Personal recommendation engine.
- Secure administrator account.
- Public read-only website.
- Free-tier usage monitoring.
- Automatic cloud background jobs.
- Automated tests.
- GitHub repository.
- Clear README.
- Plain-language setup instructions.
- Maintenance documentation.
- Verified permanent production URL when access is available.

---

### 33. FINAL INSTRUCTIONS

Act as an autonomous experienced development team.

Make sensible technical decisions independently.

Ask me questions only when essential credentials, access, permissions or important product decisions are required.

Do not overwhelm me with technical questions that can be resolved using sensible defaults.

Never fabricate news articles, headlines, source links, statistics or test results.

Do not implement decorative buttons without functionality.

Do not claim that features work unless they have been implemented and appropriately tested.

Do not introduce paid services without my explicit approval.

Keep the website simple, professional, fast and reliable.

The central product principle is:

**Collect as much Volkswagen news as possible. Remove unnecessary duplication. Present concise expandable headlines with original source links. Make daily and weekly navigation effortless. Learn what I personally find important. Keep the public website freely accessible and operate within a monthly budget of €0.**

Start by reviewing this specification and verifying suitable free infrastructure.

Create a concise implementation plan and immediately begin building the actual working application.

The final result must be my own independent, self-learning, automatically updated Volkswagen news website that I can freely share with colleagues.