# THE DOCKET — Digital Court (`court-digital`)

An interactive, holographic virtual courtroom web application built with **Next.js 15**, **React 19**, **TypeScript**, and **Tailwind CSS v4** where everyday controversies ("Petty Law") are argued, cross-examined, judged by AI or human Judges, voted on by a 12-seat Jury, and immortalized as Digital Case Law.

> **Entertainment Disclaimer:** THE DOCKET is built strictly for entertainment and lighthearted everyday disputes. It does not provide real legal advice.

---

## Table of Contents

- [Highlights & Design Philosophy](#highlights--design-philosophy)
- [Features](#features)
  - [1. Live Holo-Court (3-Zone Courtroom Arena)](#1-live-holo-court-3-zone-courtroom-arena)
  - [2. AI Courtroom Director (AI Judge & Opposing Counsel)](#2-ai-courtroom-director-ai-judge--opposing-counsel)
  - [3. Multi-User Real-Time Rooms](#3-multi-user-real-time-rooms)
  - [4. Live Podium Video, Device Microphone & Voice Studio](#4-live-podium-video-device-microphone--voice-studio)
  - [5. The Docket & Public Defender Intake](#5-the-docket--public-defender-intake)
  - [6. File a Case & Digital Summons Studio](#6-file-a-case--digital-summons-studio)
  - [7. Verdict Cards & The Book of Precedents](#7-verdict-cards--the-book-of-precedents)
  - [8. Legal Career Progression & Procedural Audio](#8-legal-career-progression--procedural-audio)
- [Tech Stack](#tech-stack)
- [Graceful Degradation Architecture](#graceful-degradation-architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Configuration & Cloud Setup](#environment-configuration--cloud-setup)
- [API Reference](#api-reference)
- [Database Schema (Supabase)](#database-schema-supabase)
- [Real-Time Sync Event Protocol](#real-time-sync-event-protocol)
- [Browser Requirements & Notes](#browser-requirements--notes)

---

## Highlights & Design Philosophy

THE DOCKET is engineered with a **zero-config local-first architecture** that automatically upgrades to full cloud infrastructure when credentials are provided:

- **Works immediately with zero API keys:** Clone, install, and run `npm run dev` to test real-time multi-tab courtrooms, local webcam podium feeds, device microphone voice dictation/recording, procedural courtroom sound effects, PNG verdict exports, and an AI Judge powered by a built-in comedic courtroom engine.
- **Automatic cloud upgrades:** Drop keys into `.env.local` to unlock cross-device **Supabase Realtime & Postgres** persistence, multi-user **LiveKit SFU** video/audio streams, and live LLM improvisation via **Google Gemini** or **OpenAI**.
- **Runtime inspection:** Click **Stack Status** in the top navigation bar at any time to see which subsystems are running in Cloud vs. Local mode (powered by `GET /api/status`).

---

## Features

### 1. Live Holo-Court (3-Zone Courtroom Arena)

The primary courtroom view (`/`, `/court/[roomId]`) renders a prestige mahogany-and-brass stage with three floating translucent glass HUD panels (with a toggleable **3D HUD** perspective tilt on desktop):

- **Left Zone — Plaintiff HUD & Podium:** Displays the Plaintiff's quote, cited precedent, live voice equalizer, interactive **Evidence Stack** pills (clicking spotlights the claim and swings telemetry), and an **Inspect Exhibit A** trigger.
- **Center Zone — Court Telemetry HUD & Judge Bench:**
  - Live SVG **Verdict Split Donut** (`Guilty` / `Not Guilty` / `Split`) and a 5-stage **Trial Persuasion Bar Chart** (`R1`, `ExA`, `Def`, `Obj`, `Now`) with a dynamic momentum indicator.
  - Active spotlight banner summarizing the latest exhibit, objection ruling, or gavel action.
  - Judge Bench controls: **SLAM GAVEL** (triggers a cyan shockwave ring and double gavel SFX), **OBJECTION!** (launches the dramatic interruption overlay and freezes the phase clock), and **Contempt (15s)** (places the opposing speaker in a 15-second muted penalty box).
- **Right Zone — Defense HUD & Podium:** Mirrored angled HUD featuring Defense's quote, AI Counsel status, and interactive **Defense Counter Nodes** (pills, square tiles, and circular tokens) that either spotlight rebuttals or fire timed Objections (`Speculation`, `Hearsay`, `Relevance`, etc.).
- **6-Phase Trial State Machine & Clock:** Step through `1. Opening` (60s) → `2. Exhibits` (90s) → `3. Cross-Exam` (120s) → `4. Closing` (45s) → `5. Deliberation` (45s) → `6. Verdict`, with play/pause controls and automatic clock freeze during active objections.
- **Exhibit Inspector & AI Bailiff Privacy Shield:** Opens Exhibit A in a modal with toggleable PII auto-blur (`pii-blurred`) to mask real names and phone numbers, plus a **Pin Exhibit to Center HUD (+4%)** button.
- **12-Seat Sworn Jury Box & The Gallery:**
  - Cast your vote as **Juror #12** (`Guilty`, `Not Guilty`, or `Both Wrong`), updating your seat status, shifting courtroom telemetry, and syncing across connected clients.
  - Send live **Gallery Reactions** (`Order!`, `Gasp`, `That's Cap`, `Drama`), post text chat messages, play back recorded voice statements inline, or save a 15-second highlight clip notification.

### 2. AI Courtroom Director (AI Judge & Opposing Counsel)

Accessible directly from the courtroom control bar and the live argument bar:

- **Three Distinct Judge Personas:**
  - `Hon. Justice Vance` — Dry Supreme Court gravitas applied absurdly to petty disputes.
  - `Judge Sassy` — Prime-time TV courtroom icon with sharp zingers and zero patience for weak excuses.
  - `Justice Textualist` — Hyper-literal pedant obsessed with timestamps, exact measurements, and unwritten bylaws.
- **Interactive AI Turns:** Submit an argument as Plaintiff or Defense (typed or spoken). The backend (`/api/ai-court`) returns a structured JSON turn with:
  - A Judge commentary line and telemetry swing (`-9` to `+9`).
  - An optional **AI Opposing Counsel** rebuttal (can be toggled ON/OFF) that updates the opposing podium quote and posts to the Gallery.
  - Dynamic **AI Objections** when arguments trigger hyperbole/speculation checks.
- **One-Click AI Rulings:** Click **Let AI Judge Rule** inside any `OBJECTION!` modal (`SUSTAINED` penalizes 10s and shifts momentum toward Defense; `OVERRULED` keeps the claim on the record), or click **Ask AI Judge for Verdict** to deliver a final ruling and creative sentence.
- **Optional Spoken AI Voices:** Enable **AI Voice Readback** to have the browser's `speechSynthesis` API read AI Judge and Opposing Counsel lines aloud.

### 3. Multi-User Real-Time Rooms

- Every case lives at a shareable route: `/court/[roomId]` (e.g., `/court/1084`).
- Use **Copy Room URL** or **Open 2nd Window** in the courtroom strip to test multi-user sync immediately across browser tabs or devices.
- Switch seats on the fly between **Judge**, **Plaintiff**, **Defense**, **Juror #12**, and **Gallery** with live participant count and presence updates.
- Synchronizes phase changes, gavel slams, contempt timeouts, evidence spotlights, objections, rulings, live arguments, jury votes, AI turns, gallery chat, and reactions in real time.

### 4. Live Podium Video, Device Microphone & Voice Studio

- **Podium Video (`src/lib/livekitPodium.ts`, `src/components/PodiumVideoFeed.tsx`):**
  - Click **Podium Cam** / **LiveKit Cam** to stream video behind the Judge, Plaintiff, or Defense podium.
  - When LiveKit credentials are configured, requests a role-scoped JWT from `/api/livekit/token` and connects to a LiveKit SFU room (`docket-court-<roomId>`) with adaptive streaming and dynacast.
  - Without LiveKit keys, falls back cleanly to local browser `navigator.mediaDevices.getUserMedia` behind your active podium.
- **Dedicated Device Microphone Controller (`src/lib/podiumMic.ts`):**
  - Captures audio with echo cancellation, noise suppression, and auto-gain control; enumerates and hot-switches hardware input devices (`enumerateDevices`).
  - Runs a Web Audio API `AnalyserNode` (64-bin FFT) powering a real-time **5-band equalizer** on the active podium HUD and a live input level bar.
  - Automatically publishes audio-only tracks to LiveKit SFU when configured.
- **Live Voice-to-Text Dictation (`Speak`):** Uses the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) to display live interim captions and transcribe spoken arguments directly into the argument bar.
- **Playable Voice Statements (`Rec Voice`):** Records audio clips via `MediaRecorder` (`audio/webm;codecs=opus` fallback to `audio/webm`) and posts an inline `<audio>` player directly into the Gallery Courtroom Record (+15 XP).

### 5. The Docket & Public Defender Intake

- Browse all active and seeded cases in **The Docket** tab (`src/components/DocketFeed.tsx`).
- Filter by 5 court jurisdictions (`All Courts`, `Travel & Etiquette`, `Food Crimes`, `Roommate Law`, `Dating Court`, `Group Chat`) or search by case title, court name, or participant handles.
- Upvote cases (persisted locally and synced to Supabase if configured).
- Step into cases marked `needsDefender` via the **Public Defender Needed** callout to claim the Defense podium and earn **+150 Legal XP**.
- Includes 5 rich pre-seeded cases (`#1084` Airplane Seat Recline, `#1089` Kit-Kat Bite, `#1090` 1 Tablespoon of Milk, `#1092` Splitting the Check Evenly, `#1093` 4-Minute Voice Note).

### 6. File a Case & Digital Summons Studio

- Create new courtroom cases in the **File & Summons** tab (`src/components/FileCaseStudio.tsx`):
  - Choose jurisdiction, Plaintiff handle, Defendant alias, formal charge, expected Defense rebuttal, and a preset creative sentence.
  - Toggle between **Public Courtroom** and **Private Small Claims Room**.
  - Preview the **Exhibit A Screenshot Privacy Redactor** with toggleable PII blurring.
  - Preview and copy the live **Official Digital Summons** card link for sharing via iMessage or Discord.
- Submitting automatically generates Plaintiff claims, Defense counter-nodes, and Exhibit A, awards **+50 XP**, saves to local storage (and Supabase when enabled), and navigates directly to `/court/[newId]`.

### 7. Verdict Cards & The Book of Precedents

- **Official Verdict Card (`src/components/VerdictPrecedents.tsx`):**
  - Displays case metadata, dramatic `GUILTY` / `NOT GUILTY` stamp, jury split (`X–Y`), gallery vote count, winning courtroom quote, and official sentence.
  - Includes a **Flip Ruling** button to preview the opposite verdict outcome.
  - **Download PNG Card:** Generates and downloads a crisp **720×1080** social-ready PNG (`verdict-case-<id>.png`) client-side using HTML5 `<canvas>`.
  - **Codify Into Law:** Archives the active case as a permanent ruling in the Book of Precedents (+75 XP).
- **Searchable Book of Precedents:**
  - Pre-seeded with 5 landmark rulings (`#209`, `#314`, `#412`, `#508`, `#602`).
  - Search by ruling ID, title, summary, or court name, and click **Cite in Active Case** to increment citation counts, copy `cite:#ID` to the clipboard, and bind the precedent to the active trial.

### 8. Legal Career Progression & Procedural Audio

- **Career Ranks (`src/components/DocketHub.tsx`):** Persisted in `localStorage` under `the_docket_nextjs_v2`:

  | Rank | XP Range |
  | --- | --- |
  | Spectator | 0 – 99 XP |
  | Sworn Juror | 100 – 249 XP |
  | Paralegal | 250 – 449 XP |
  | Trial Attorney | 450 – 699 XP |
  | Bar-Certified Judge | 700 – 999 XP |
  | Supreme Justice | 1000+ XP |

- **Procedural Web Audio Synthesizer (`src/utils/soundEngine.ts`):** Zero external `.mp3`/`.wav` assets required. Synthesizes double wooden gavel strikes (`playGavel`), D-minor dramatic brass objection stings (`playObjection`), ascending sustained chimes (`playSustained`), low descending overruled buzzes (`playOverruled`), and tactile UI pings (`playPing`), controlled by the header mute button.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js `15.3.2` (App Router) |
| **UI & Language** | React `19.1.0`, TypeScript `5.8.3` |
| **Styling & Icons** | Tailwind CSS `4.1.4` (`@tailwindcss/postcss`), `lucide-react`, Google Fonts (`Inter`, `Cinzel`, `JetBrains Mono`) |
| **Database & Realtime** | Supabase (`@supabase/supabase-js` `2.49.4`) + Browser `BroadcastChannel` fallback |
| **Live Video & Audio** | LiveKit (`livekit-client` `2.11.4`, `livekit-server-sdk` `2.12.0`) + Browser `getUserMedia` fallback |
| **AI Providers** | Google Gemini (`gemini-2.5-flash`), OpenAI (`gpt-4o-mini`), Built-in Local Comedic Engine |
| **Browser APIs** | Web Audio API (`AudioContext`, `AnalyserNode`), `MediaRecorder`, Web Speech API (`SpeechRecognition`, `speechSynthesis`), HTML5 Canvas, `localStorage` |

---

## Graceful Degradation Architecture

Every cloud integration is optional and degrades cleanly without crashing or requiring boilerplate mocks:

| Subsystem | Cloud Mode (Env Vars Set) | Local Fallback (Zero Config) |
| --- | --- | --- |
| **Case & Precedent Persistence** | Supabase Postgres (`court_cases`, `court_precedents`) | Browser `localStorage` (`the_docket_nextjs_v2`) + Seed Data |
| **Real-Time Room Sync & Presence** | Supabase Realtime Broadcast & Presence (`court-room:<id>`) | Native `BroadcastChannel` (`the-docket-room:<id>`) across tabs |
| **Podium Video & Audio** | LiveKit SFU (`docket-court-<id>`) via `/api/livekit/token` | Local browser `getUserMedia` camera & mic streams |
| **AI Judge & Opposing Counsel** | Gemini `gemini-2.5-flash` → OpenAI `gpt-4o-mini` | Deterministic local comedic engine in `/api/ai-court` |

---

## Project Structure

```text
court-digital/
├── .env.example                       # Template for optional Supabase, LiveKit, Gemini & OpenAI keys
├── next.config.ts                     # Next.js configuration (reactStrictMode enabled)
├── postcss.config.mjs                 # Tailwind CSS v4 PostCSS plugin config
├── package.json                       # Scripts & dependencies (v2.0.0)
├── tsconfig.json                      # TypeScript strict config with @/* path alias
├── supabase/
│   └── schema.sql                     # Postgres tables, RLS policies & Realtime publications
└── src/
    ├── types.ts                       # Core TypeScript interfaces (CourtCase, CourtSyncEvent, AI types, etc.)
    ├── app/
    │   ├── globals.css                # Courtroom mahogany/brass styles, holographic glass, 3D HUD tilt, animations
    │   ├── layout.tsx                 # Root layout, dark theme, Cinzel/Inter/JetBrains Mono fonts
    │   ├── page.tsx                   # Home route rendering <DocketHub />
    │   ├── court/
    │   │   └── [roomId]/
    │   │       └── page.tsx           # Dynamic courtroom room route (/court/1084, etc.)
    │   └── api/
    │       ├── ai-court/
    │       │   └── route.ts           # POST /api/ai-court (Gemini -> OpenAI -> Local comedic fallback)
    │       ├── livekit/
    │       │   └── token/
    │       │       └── route.ts       # POST /api/livekit/token (Role-based LiveKit JWT minting)
    │       └── status/
    │           └── route.ts           # GET /api/status (Reports active cloud vs. local subsystems)
    ├── components/
    │   ├── DocketHub.tsx              # Top-level shell: header, nav tabs, career XP, persistence, Stack Status modal
    │   ├── CourtroomStage.tsx         # 3-zone holographic courtroom arena, AI controls, mic/cam studio, Jury & Gallery
    │   ├── PodiumVideoFeed.tsx        # Mirrored live video feed component rendered above active podiums
    │   ├── DocketFeed.tsx             # Searchable/filterable case docket & Public Defender callout
    │   ├── FileCaseStudio.tsx         # Case creation form, PII blur preview & live Digital Summons card
    │   └── VerdictPrecedents.tsx      # Verdict Card preview, 720x1080 Canvas PNG exporter & Book of Precedents
    ├── data/
    │   └── seedData.ts                # Trial phases, category labels, 5 seed cases, 12 jurors, gallery feed & 5 precedents
    ├── lib/
    │   ├── supabase.ts                # Lazy Supabase client & cloud CRUD helpers for cases/precedents
    │   ├── realtimeCourt.ts           # Dual-mode room sync (Supabase Realtime Broadcast/Presence + BroadcastChannel)
    │   ├── livekitPodium.ts           # PodiumMediaManager (LiveKit SFU video/audio + local camera fallback)
    │   └── podiumMic.ts               # PodiumMicController (mic picker, 5-band FFT meter, dictation, MediaRecorder, TTS)
    └── utils/
        └── soundEngine.ts             # Procedural Web Audio API courtroom SFX synthesizer
```

---

## Getting Started

### Prerequisites

- **Node.js** `18.18+` or `20+`
- **npm** `9+`

### Installation & Local Development

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **(Optional) Configure environment variables:**

   ```bash
   cp .env.example .env.local
   ```

   *(Skip this step to run immediately with all zero-config local engines active.)*

3. **Start the development server:**

   ```bash
   npm run dev
   ```

4. **Open the app:**
   Visit [http://localhost:3000](http://localhost:3000) (or jump straight to a room such as [http://localhost:3000/court/1084](http://localhost:3000/court/1084)).

5. **Test live multi-user sync locally:**
   Click **Open 2nd Window** in the courtroom control strip (or open the same `/court/1084` URL in a second browser tab). Switch one tab to **Judge** and the other to **Plaintiff** or **Defense**—gavel slams, objections, phase changes, arguments, jury votes, and gallery chat will sync instantaneously.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Next.js development server on port `3000` |
| `npm run build` | Builds the production Next.js bundle |
| `npm run start` | Runs the production server on port `3000` |
| `npm run typecheck` | Runs TypeScript compiler check (`tsc --noEmit`) |

---

## Environment Configuration & Cloud Setup

Copy `.env.example` to `.env.local` and configure any combination of cloud services you want enabled:

| Variable | Required For | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase | Your Supabase project anonymous public key |
| `NEXT_PUBLIC_LIVEKIT_URL` | LiveKit | WebSocket URL for your LiveKit server (e.g., `wss://your-app.livekit.cloud`) |
| `LIVEKIT_API_KEY` | LiveKit | Server-side LiveKit API key for minting room tokens |
| `LIVEKIT_API_SECRET` | LiveKit | Server-side LiveKit API secret |
| `GEMINI_API_KEY` | AI Director | Google Gemini API key (takes priority over OpenAI if both are set; uses `gemini-2.5-flash`) |
| `OPENAI_API_KEY` | AI Director | OpenAI API key (used if `GEMINI_API_KEY` is unset; uses `gpt-4o-mini`) |
| `NEXT_PUBLIC_URL` | App URL | Base URL for the app (defaults to `http://localhost:3000`) |

### Setting Up Supabase

1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard and execute the entire contents of [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy your Project URL and Anon Key into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Restart the Next.js server. The courtroom badge will automatically switch from `Live Multi-Tab Sync` to `Supabase Realtime`.

### Setting Up LiveKit

1. Create a project in [LiveKit Cloud](https://livekit.io/) (or run a self-hosted LiveKit server).
2. Add `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` to `.env.local`.
3. Restart the server. Podium participants (`Judge`, `Plaintiff`, `Defense`) will receive publish-capable JWT tokens, while `Juror #12` and `Gallery` connect as subscribe-only viewers.

### Setting Up AI Providers

- Add `GEMINI_API_KEY` (recommended; uses `gemini-2.5-flash` with JSON response mode) **or** `OPENAI_API_KEY` (uses `gpt-4o-mini` with `json_object` response format) to `.env.local`.
- If an external API request fails or neither key is present, `/api/ai-court` automatically falls back to the built-in local comedic courtroom engine without interrupting gameplay.

---

## API Reference

### `GET /api/status`

Checks server environment variables and reports active infrastructure modes.

**Response (`200 OK`):**

```json
{
  "supabase": false,
  "livekit": false,
  "aiProvider": "local-engine"
}
```

`aiProvider` is `"gemini"`, `"openai"`, or `"local-engine"`.

---

### `POST /api/ai-court`

Generates structured AI Judge commentary, AI Opposing Counsel rebuttals, objection rulings, or final verdicts.

**Request Body:**

```json
{
  "action": "respond_argument",
  "persona": "vance",
  "caseTitle": "Is reclining your airplane seat on a 2-hour flight an act of aggression?",
  "courtName": "Travel & Etiquette Tribunal",
  "plaintiffQuote": "...",
  "defenseQuote": "...",
  "guiltyPct": 68,
  "userSide": "plaintiff",
  "userArgument": "There was a timestamped boarding pass showing the flight was under 2 hours!",
  "objectionGrounds": null,
  "aiOpposingEnabled": true
}
```

- `action`: `"respond_argument"` | `"rule_objection"` | `"deliver_verdict"`
- `persona`: `"vance"` | `"sassy"` | `"textualist"`

**Response (`200 OK`):**

```json
{
  "provider": "local-engine",
  "judgeName": "Hon. Justice Vance",
  "judgeComment": "\"Compelling submission, Counsel. The holographic telemetry registers an immediate shift in the Jury Box.\"",
  "opposingReply": "\"Hold on! Calling '...' a crime ignores real-world context...\"",
  "opposingSide": "defense",
  "shouldObject": false,
  "telemetrySwing": 6,
  "newClaimLabel": "Verified Fact"
}
```

---

### `POST /api/livekit/token`

Mints a 2-hour LiveKit access token for room `docket-court-<roomId>`, or returns a local-camera fallback directive when LiveKit is not configured.

**Request Body:**

```json
{
  "roomId": "1084",
  "handle": "Counsel_42",
  "role": "plaintiff"
}
```

- `role`: `"judge"` | `"plaintiff"` | `"defense"` | `"juror"` | `"gallery"`
- Permissions granted:
  - `canPublish`: `true` only for `judge`, `plaintiff`, `defense`
  - `canSubscribe` & `canPublishData`: `true` for all roles
  - `roomAdmin`: `true` only for `judge`

**Response (LiveKit configured):**

```json
{
  "mode": "livekit",
  "token": "<jwt>",
  "url": "wss://...",
  "identity": "plaintiff:Counsel_42:a1b2",
  "canPublish": true
}
```

**Response (LiveKit not configured):**

```json
{
  "mode": "local-camera",
  "message": "LiveKit credentials not set — using local browser camera behind podium."
}
```

---

## Database Schema (Supabase)

Defined in [`supabase/schema.sql`](./supabase/schema.sql):

- **`public.court_cases`**: Stores case metadata (`id`, `category`, `court_name`, `status`, `mode`, `title`, `plaintiff_handle`, `defense_handle`, `judge_name`, `guilty_pct`, `gallery_count`, `upvotes`, `proposed_sentence`, `created_at`) plus the full serialized `CourtCase` object in a `jsonb` `payload` column.
- **`public.court_precedents`**: Stores codified landmark rulings (`id`, `category`, `court_name`, `title`, `summary`, `ruling`, `pct`, `citations`, `sentence`, `created_at`).
- **`public.court_votes`**: Tracks jury votes (`id`, `case_id` referencing `court_cases`, `participant_id`, `seat_number`, `vote` constrained to `'guilty' | 'not_guilty' | 'split'`, `created_at`) with a unique constraint on `(case_id, participant_id)`.

> **Security Note:** The default schema enables Row Level Security (RLS) with open public `select` / `insert` / `update` policies and adds all three tables to the `supabase_realtime` publication for frictionless public entertainment rooms. If you add user accounts in production, tighten these RLS policies using `auth.uid()`.

---

## Real-Time Sync Event Protocol

Rooms synchronize state across clients via `CourtSyncEvent` payloads (`src/types.ts` & `src/lib/realtimeCourt.ts`):

| Event Type | Description |
| --- | --- |
| `PHASE_CHANGE` | Advances or switches the active trial phase and resets the phase clock |
| `GAVEL_SLAM` | Plays gavel SFX, triggers bench shockwave animation, and updates bench spotlight |
| `CONTEMPT` | Places `plaintiff` or `defense` in a timed mute timeout (automatically mutes their mic if matching role) |
| `SPOTLIGHT` | Highlights an evidence claim or rebuttal on the Center Telemetry HUD and shifts `guiltyPct` |
| `OBJECTION_RAISED` | Triggers the `OBJECTION!` overlay and pauses the trial clock |
| `OBJECTION_RULED` | Dismisses the objection overlay (`sustained` or `overruled`), plays SFX, and shifts telemetry |
| `ARGUMENT_SUBMITTED` | Broadcasts a typed or spoken counsel argument and updates the active speaker podium |
| `JURY_VOTE` | Broadcasts a Juror #12 vote change and telemetry delta |
| `GALLERY_CHAT` | Broadcasts a new spectator chat message to the Gallery feed |
| `GALLERY_REACTION` | Increments reaction counters (`order`, `gasp`, `cap`, `drama`) and applies telemetry delta |
| `AI_TURN` | Syncs AI Judge comments, AI Opposing Counsel replies, AI objections, telemetry swings, and verdicts |

---

## Browser Requirements & Notes

- **Camera & Microphone Access:** Requires a secure context (`https://` or `http://localhost:3000`). If permissions are denied, the courtroom continues seamlessly in Holographic Avatar / text mode.
- **Voice-to-Text Dictation (`Speak`):** Relies on the browser's native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), best supported in Chromium-based browsers (Chrome, Edge) and Safari. In unsupported browsers, the app prompts you to use **Rec Voice** (`MediaRecorder`) or text input instead.
- **Local Storage Reset:** Cases, precedents, and career XP are persisted in browser `localStorage` under the key `the_docket_nextjs_v2`. Clearing this key restores the default seed cases, precedents, and starting career stats.
