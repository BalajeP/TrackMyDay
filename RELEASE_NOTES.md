# Track My Day — Release Document

## Version 11.2.0 (2026-12-18)
**Release Title:** Expenses Top PDF Switcher, Saved History Manager & Offline Lock Screen

### New Features & Enhancements
- **Saved History List with Live Edit & Delete in Expenses** (`src/app/components/Expenditure.tsx`)
  - Replaced the `PDF` button inside **Category Expenses Breakdown** with a **History** button showing the count of filtered saved items.
  - Displays saved items matching active filters (Debit/Credit mode, Today / This Week / This Month / This Year / Custom Month & Year, selected category chips, plus instant search) with category, item detail, date, saved time, and amount.
  - Editing or deleting any row inside **Saved History** directly updates that item inside its category card, recalculates totals & donut breakdown, and auto-saves.
- **Top PDF Export Button for Daily Expenses** (`src/app/components/Expenditure.tsx`)
  - Moved the Daily/Credit **PDF** button to the top bar beside **Daily Expenses / Trip Expenses**, while **Trip Expenses** continues using each trip card's dedicated PDF export.
- **Offline Fade-Out Lock Overlay & Back-Online Bottom Reload Popup** (`src/app/App.tsx`, `src/app/utils/networkStatus.ts`)
  - When internet connectivity is lost, all underlying pages fade out and navigation is safely locked beneath a centered **Offline — Connection Lost** overlay with a **Check Connection & Retry** fallback button.
  - Once connectivity returns, a bottom **Online — Connection Restored** popup appears and automatically reloads the page back to a clean live view.
- **Mobile Back-Button Stack in Chat & Direct Open Link** (`src/app/App.tsx`, `src/app/components/Links.tsx`)
  - Mobile Back (`popstate`) inside an active chat thread cleanly exits the thread -> Chat list -> Home/page before exiting the app.
  - Removed the `View In-App` viewer from **Quick → Links**, keeping a clean full-width **Open Link** action button.
- **Tracking Progress & Completed Sections with Home Counts** (`src/app/components/Tracking.tsx`, `src/app/components/Home.tsx`)
  - Grouped Tracking categories into **Progress** (top) and **Completed** (bottom). Newly added categories start in **Progress**, with a one-tap **Complete** / **Progress** toggle button on each card and live `<X> progress • <Y> completed` counts on Home Quick View.

---

## Upcoming Updates Roadmap (v11.3.0 — Planned)
- **Auto Debit / Credit SMS Expense Prompt** (`feature`): Detect supported bank transaction SMS alerts and route debited/credited amounts into an Expense card in one tap.
- **Enhanced Chat Unread & Expiry Clarity** (`improvement`): Quick jump to unread encrypted messages with clearer delivery, active vanish countdown, and typing status cues.
- **Monthly Expense & Quick View Insights** (`improvement`): Refined category breakdown summaries and faster filtering between Daily Expenses, Trips, and Home Quick View.

---

## Version 11.1.0 (2026-12-14)
**Release Title:** Upcoming Update Previews, Chat Profile Sync, Privacy Header & Semi-Circle Labels

### New Features & Enhancements
- **Pre-Update Highlights & Upcoming Updates Preview** (`src/app/components/AppUpdateModal.tsx`, `src/app/hooks/useAppUpdate.ts`, `src/app/release-notes.json`, `src/app/version.ts`)
  - Shows an inline **What's in Upcoming vX.Y.Z** summary right above **Update Now** & **Check for Updates** whenever an update is ready so you can review every change before installing.
  - Added a dedicated **Upcoming Updates Preview** section displaying upcoming features and improvements (`upcoming` in `src/app/release-notes.json`) even before an update is released.
- **Chat Header User Profile, Info Tooltip & Clean Thread View** (`src/app/components/ChatBoxModal.tsx`, `src/app/App.tsx`)
  - Displays your own profile avatar (`photo` / `emoji` / `letter`), display name, and TMD Chat ID in the Chat modal header.
  - Replaced the persistent header vanish warning bar with a compact hover/tap **`(i)` Info Tooltip** containing Request & Accept E2EE details, Copy ID, and the Month-End + `1d / 2d / 1w` vanish policy.
  - Hides recipient email IDs under active conversation names (`Online now` / `End-to-End Encrypted`).
  - Consolidated **Vanish Mode (`Month End`, `1 Day`, `2 Days`, `1 Week`)**, **Block / Unblock User**, and **Delete Chat** inside a Chat **Settings** gear menu.
- **Chat Profile Photo Sync Fix** (`src/app/App.tsx`)
  - Fixed `activeChatAvatar` to read `activeUserProfile.photo` so uploaded profile photos appear in your Chat header and sync to `tmd_chat_profiles`.
- **Always-Visible Semi-Circle Launcher Labels** (`src/app/App.tsx`)
  - Shows every component name badge underneath its icon in `FloatingSemiCircleMenu` across mobile and desktop screens.

---

## Version 11.0.0 (2026-12-11)
**Release Title:** E2EE Cross-Account Chat, Media & Vanish Timers, Signup OTP, Quick Hub & App Update Center

### New Features
- **Cross-Account E2EE TMD User Chat (Request & Accept)** (`src/app/components/ChatBoxModal.tsx`, `src/app/hooks/useChat.ts`, `src/app/services/chatService.ts`, `src/app/utils/e2eeCrypto.ts`, `supabase/migrations/006_create_tmd_chat_tables.sql`, `007_chat_requests_and_e2ee.sql`)
  - Added a **Chat** box icon (with live unread + incoming request badge) directly beside the user avatar in the top header.
  - Registers every signed-in Main Admin and Sub-Admin in `tmd_chat_profiles` with a shareable **Chat ID** (`TMD-XXXX`) and **X25519 public key**.
  - Enforces search privacy (2+ characters required, masked emails until connected) and **Request → Accept** consent before any messages can be sent.
  - Encrypts messages in the browser using pure-TypeScript **X25519 + HMAC-SHA256** (`e2ee:v1:...`), synced via Supabase Realtime + Presence with read receipts (`✓✓`), block/unblock, and delete controls.
- **Encrypted Chat Images, GIFs & Database Auto-Vanish Timers** (`src/app/utils/chatMediaAndExpiry.ts`, `supabase/migrations/008_chat_media_and_vanish.sql`)
  - Supports sending compressed photos (`<= 880px`), animated `.gif` uploads, curated animated reaction stickers, and custom GIF URLs with fullscreen lightbox — all E2EE encrypted.
  - Adds per-conversation disappearing timer options (**Month End** default, **1 Day**, **2 Days**, **1 Week**) with bubble countdown badges and a persistent **Month-End Auto-Vanish Reminder** banner.
  - Database `purge_expired_chat_messages()` function (plus optional `pg_cron` schedule & automatic client-triggered purge) deletes expired and previous-month messages at every month end.
- **6-Digit Email OTP Signup & Live Password Policy** (`api/forgot-password.ts`, `src/app/hooks/useAuth.ts`, `src/app/components/AuthPage.tsx`)
  - Replaces email-link confirmation on **Create Account** with a 3-minute 6-digit verification code sent via SMTP / Resend, enforcing all 6 complexity rules from `passwordPolicy.ts` on both client and server before creating the verified Supabase Auth user.
- **System / App Update Center & Live Release Notes** (`src/app/components/AppUpdateModal.tsx`, `src/app/hooks/useAppUpdate.ts`, `src/app/release-notes.json`, `vite.config.ts`)
  - Added **App Update** to both the top-right User Menu (with live **`New`** badge and avatar dot when an update is available) and **Settings → App Update**.
  - Serves `src/app/release-notes.json` dynamically as `/version.json` (`Cache-Control: no-store`) in dev and production builds (`dist/version.json`) so users see incoming release notes before updating and apply updates (clearing stale caches & triggering Service Worker `SKIP_WAITING`) in one tap.
- **Quick Hub: Saved Links & Editable Key-Value Notes** (`src/app/components/Quick.tsx`, `src/app/components/Links.tsx`, `src/app/components/QuickNotes.tsx`)
  - Split Quick into **1. Links** (categorized bookmarks, pinning, built-in in-app viewer with YouTube embed conversion + browser fallback) and **2. Notes** (`2×2`, `3×3`, or custom editable key-value tables with sensitive value masking, simplified `View` toggle, and HTTPS/HTTP clipboard Copy).
- **App Base / Accent Color Customizer** (`src/app/utils/accentTheme.ts`, `src/app/App.tsx`)
  - Added curated accent presets, a custom hex color picker, and **Reset** inside **Settings → Appearance & Theme**, synced per user in Supabase.
- **Workout Title Edit, Drag Reorder, Target Weight & Highlighted Log** (`src/app/components/WorkoutSchedule.tsx`)
  - Added inline editing for Workout Type titles and Tracking-style `GripVertical` drag-and-drop / touch reordering.
  - Added an inline **Target Weight** goal column with confetti celebration when reached.
  - Added collapsible **Weight History** showing the latest weight when collapsed and expanding into a **3-column grid (15 entries/page)** highlighting **Recent** (sky), **Lowest** (green), and **Highest** (red).

### Improvements & Polish
- **Homepage Grid, Component Reordering & Nav Scroll Cues** (`src/app/components/Home.tsx`, `src/app/App.tsx`)
  - Displays all feature components simultaneously on mobile in a 4-column Quick View grid.
  - Supports desktop drag-and-drop and mobile/desktop long-press / `Reorder` swap controls (with **Home** pinned first) across both Quick View and the floating Semi-Circle Menu.
  - Added staggered alternating **odd (longer) / even (shorter)** spoke lengths to `FloatingSemiCircleMenu` with left-edge sweep protection so icons never overlap.
  - Added clickable `‹` / `›` scroll arrows beside the pinned **Home** tab in the header navigation bar.
- **Expenses Quick Menu, Purse Balance & Full Auto-Save** (`src/app/components/Expenditure.tsx`)
  - Tapping a Debit/Credit category card opens an upward triangle of 3 circular icons: **Add Entry (`+`)**, **View Details (`Eye`)**, and **Add + View (`+Eye`)**, while **View Details** locks editing controls and shows **Close**.
  - Displays live **Spent** (red) vs **In Hand** (`Credit - Debit`, green) purse balance across Expenses and Home, touch drag-reorder, and full auto-save.
- **Meals Color Boxes, Mobile 1-Tap Status & Color PDF** (`src/app/components/MealSchedule.tsx`)
  - Shades meal cells cleanly by status (**Cooked** green, **Changed** orange, **Ate Out** red, **Skip** yellow) both in the planner table and the top-right **Export PDF** report, with a dedicated mobile 1-tap status button.
- **Connectivity Monitor & Updated User Guide** (`src/app/utils/networkStatus.ts`, `src/app/components/UserGuideModal.tsx`)
  - Displays clear offline / connectivity-lost banners at sign-in and inside the app with **Retry Sync**, and updates the interactive **User Guide** for all v11.0.0 capabilities.

---

## Version 10.0.0 (2026-12-01)
**Release Title:** TrackMyDay Enterprise Core

- Multi-tenant Main Admin and Sub-Admin role management (`003_create_app_users_table.sql`, `004_add_admin_id_to_app_users.sql`) with Edit / View-Only permissions and component/trip isolation.
- 6-digit email OTP password recovery with 3-minute expiration (`005_secure_password_reset_otp.sql`, `api/forgot-password.ts`).
- Home Quick View hub, Daily/Trip Expense splits, Daily Activities, Tracking Reminders, Meal Schedule, Workout Log, Plans Roadmap, Calendar with 2026 Sacred Tithi importer, and PWA service worker lock-screen alerts.

---

## Database Migrations Checklist (Supabase SQL Editor)
Run all migrations in `supabase/migrations/` in numeric order when setting up a fresh project:
1. `001_create_user_data_table.sql`
2. `002_create_reset_password_function.sql`
3. `003_create_app_users_table.sql`
4. `004_add_admin_id_to_app_users.sql`
5. `005_secure_password_reset_otp.sql`
6. `006_create_tmd_chat_tables.sql` *(Cross-Account TMD User Chat)*
7. `007_chat_requests_and_e2ee.sql` *(Chat Request/Accept Consent + X25519 E2EE Keys)*
8. `008_chat_media_and_vanish.sql` *(1d/2d/1w Vanish Timers & Month-End Database Purge)*

## Shipping Future App Updates
1. Update `"currentVersion"`, prepend a new release entry to `"releases"`, and update `"upcoming"` in `src/app/release-notes.json`.
2. Sync `"version"` in `package.json` and document all shipped & upcoming items in `RELEASE_NOTES.md`.
3. Build/deploy (`npm run build`) — Vite automatically emits `dist/version.json`, and users see incoming updates + upcoming roadmap previews right above **Update Now** in **App Update**.
