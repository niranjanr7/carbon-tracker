# Carbon Tracker 🌱

Carbon Tracker is a web application designed to help users understand, monitor, and manage their carbon footprint. It provides tools to calculate emissions, track progress, set sustainability goals, and explore recommendations for adopting environmentally friendly habits.

## Features

- **Carbon Calculator:** Estimate your carbon footprint based on daily activities.
- **Dashboard:** View an overview of your carbon footprint and sustainability progress.
- **Analytics:** Explore carbon emission trends and visual insights.
- **Activity History:** Review previously recorded carbon footprint information.
- **Sustainability Goals:** Set and monitor personal environmental goals.
- **Recommendations:** Explore suggestions to reduce your carbon footprint.
- **Achievements:** Track milestones and sustainability-related accomplishments.
- **User Authentication:** Access login and registration pages.
- **Reports:** View carbon footprint reports.
- **Industry Reporting:** Store private facility reports and review emissions insights.
- **Leaderboard:** Opt in to share a summarized score; your detailed records remain private.
- **EcoBot Assistant:** Ask data-aware sustainability questions; an Anthropic key is optional.

## Technology Stack

- React
- TypeScript
- Vite
- TanStack Router
- Tailwind CSS
- Bun
- Vitest

## Project Structure

```text
Carbon-Tracker/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   └── ui/
│   ├── hooks/
│   ├── lib/
│   ├── routes/
│   ├── test/
│   ├── router.tsx
│   ├── server.ts
│   ├── start.ts
│   └── styles.css
├── .gitignore
├── bun.lock
├── bunfig.toml
├── components.json
├── eslint.config.js
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

## Prerequisites

Before running the project, ensure that you have installed:

- Node.js (LTS version recommended)
- Bun
- Git

## Installation and Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the project directory

```bash
cd Carbon-Tracker
```

### 3. Install dependencies

```bash
bun install
```

### 4. Configure Firebase

Set the Firebase web app settings in [`src/lib/firebase-config.ts`](./src/lib/firebase-config.ts).
These client configuration values are not server secrets. Restrict the Firebase
API key in Google Cloud Console and enable the required Firebase services.

In Firebase Console, enable **Authentication → Email/Password** and create a database under **Firestore Database**. In Firestore **Rules**, publish the contents of [`firestore.rules`](./firestore.rules). Private account documents are restricted to their signed-in owner; signed-in users can read only the opt-in summarized leaderboard entries.

The app syncs records, profile, and goals with Firestore across browsers and devices. On first sign-in from each browser, that browser's existing local data is merged into the signed-in account without overwriting records already in Firestore.

### 5. Start the development server

```bash
bun run dev
```

### 6. Open the application

Open the local URL displayed in your terminal, usually:

```text
http://localhost:5173
```

## Running Tests

To execute the project's tests:

```bash
bun run test
```

Check `package.json` for the available scripts.

## Production Build

To generate a production build:

```bash
bun run build
```

The generated production files are written to `.output/`.

## Development

You can use Visual Studio Code or any other code editor to modify and extend the application.

To stop the development server, press:

```text
Ctrl + C
```

## Industry, Leaderboard, and EcoBot

Facility reports are stored in the signed-in user's `users/{uid}/facility_reports`
Firestore subcollection. Publish the updated [`firestore.rules`](./firestore.rules)
to enable account-owned reports and opt-in leaderboard summaries. The leaderboard
shares a random public entry ID, display preference, and summarized emissions;
it does not expose a user's detailed records.
Scores are client-computed and intended for motivation, not audited contests.
Assistant conversations are stored in the signed-in user's private Firestore
subcollection and are not sent to Anthropic as chat history; each request only
sends the current question and the summarized data context.

EcoBot calls Anthropic only from a TanStack Start server function. Configure
`ANTHROPIC_API_KEY` as a server-side environment secret before starting the app:

```powershell
$env:ANTHROPIC_API_KEY = "your-server-side-key"
bun run dev
```

For Cloudflare deployments, configure it as a Worker secret with
`wrangler secret put ANTHROPIC_API_KEY`. Never use a `VITE_`-prefixed name for
this key. If the key is not configured, EcoBot uses a rule-based response based
on the user's data; if the provider is unavailable, the UI shows an explicit
fallback. The built-in in-memory request limit is per Worker instance, so use a
shared rate limiter for production traffic.

## License

This project is intended for educational and development purposes.
