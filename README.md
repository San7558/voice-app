# Deepgram Speech-to-Text & Nhost Auth Dashboard

A modern React + Vite + TypeScript application that provides secure login/signup using Nhost (with automatic persistence and route protection) and a live Speech-to-Text dashboard using the Deepgram API via WebSockets.

## Stack
- **Framework:** React + Vite (TypeScript)
- **Authentication:** Nhost SDK (`@nhost/nhost-js`, `@nhost/react`)
- **Routing:** React Router v6 (`react-router-dom`)
- **Speech-to-Text:** Deepgram WebSocket API
- **Styling:** Custom Vanilla CSS (clean, responsive, purple/indigo theme)
- **Icons:** `lucide-react`

---

## Getting Started

### Prerequisites
1. **Nhost Project:**
   - Create a project on [Nhost](https://nhost.io).
   - Disable **Email Verification** under Nhost Auth Settings (so that sign-up automatically logs the user in).
   - Copy your **Subdomain** and **Region** from the Nhost Dashboard.
2. **Deepgram Account:**
   - Create an account on [Deepgram](https://deepgram.com).
   - Generate an **API Key** with permission for transcription/WebSockets.

---

### Setup Instructions

1. **Clone or navigate into the project directory:**
   ```bash
   cd saan
   ```

2. **Install all dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   - Copy the `.env.example` file to `.env`:
     ```bash
     copy .env.example .env
     ```
   - Open `.env` and fill in your keys:
     ```env
     VITE_NHOST_SUBDOMAIN=your-nhost-subdomain
     VITE_NHOST_REGION=your-nhost-region
     VITE_DEEPGRAM_API_KEY=your-deepgram-api-key
     ```

4. **Run the Development Server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

5. **Build for Production:**
   - Verify that there are no compilation errors:
     ```bash
     npm run build
     ```

---

## App Walkthrough & Features

1. **Authentication Flow:**
   - **Route Guarding:** Unauthenticated users trying to access `/dashboard` are immediately redirected to `/login`.
   - **Login/Signup Mode:** A clean togglable modal form using Nhost's hooks (`useSignInEmailPassword` and `useSignUpEmailPassword`).
   - **Persistent Session:** When refreshed, Nhost checks active sessions, preserving logged-in state without kicking the user out.
   - **Already Authenticated Redirect:** Accessing `/login` while logged in redirects immediately to `/dashboard`.
   - **Logout:** Sign-out button in the top nav invalidates Nhost credentials and redirects back to `/login`.

2. **Live Speech-to-Text Dashboard:**
   - **Microphone Permissions:** Asks for browser media device permission.
   - **Status Indicators:** Clearly displays current status (`Idle`, `Connecting`, `Listening`, `Stopped`, or `Error`).
   - **Deepgram WebSockets:** Connects to Deepgram's live transcription API (`wss://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&interim_results=true`).
   - **Audio Streaming:** Employs browser's `MediaRecorder` API to record voice chunks and stream them in binary format every 250ms.
   - **Interim/Final Text Display:**
     - Interim words (unfinalized, live parsing) appear in grey, italicized text.
     - Finalized words (confirmed phrases) are appended to a permanent transcript list.
   - **Clipboard & Controls:**
     - Copy the entire finalized transcript to the clipboard with one click.
     - Clear button to wipe transcription history.
     - Handles errors (e.g., mic access denied, bad WebSocket endpoints) gracefully with user-facing alerts.
