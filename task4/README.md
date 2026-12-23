# MoveMaster – Customizable Rock Paper Scissors

A responsive, provably fair Rock Paper Scissors web application built for **Itransition Task #4**. Supports any odd number of custom moves (3, 5, 7, …), drag-and-drop rule reordering, and **HMAC-SHA256** cryptographic fairness verification.

## Features

- **Classic & Generalized Gameplay** — Starts with default `Rock, Paper, Scissors` and dynamically supports any odd move count ≥ 3.
- **Provably Fair (HMAC-SHA256)** — Before you pick a move, the server generates its random move and 256-bit secret nonce and sends only the HMAC-SHA256 commitment hash. After your turn, the server reveals its move and nonce, and your browser independently verifies the hash using the Web Crypto API.
- **Customizable Settings** — Add moves with randomly generated meaningful names, edit names inline, delete moves, reorder with drag-and-drop (or arrow buttons), preview the live circular rule table, and reset to defaults anytime.
- **Strict Validation** — Rejects even move counts, fewer than 3 moves, empty names, and duplicate names (case-insensitive) on both client and server.
- **Dark Gaming UI** — Clean, responsive dark interface built with React, Tailwind CSS v4, and Lucide React.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide React, Web Crypto API
- **Backend:** Node.js, Express 5, CORS, Node.js `crypto` (HMAC-SHA256)

## Project Structure

```text
task4/
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── FairPlay.jsx
│       │   ├── Game.jsx
│       │   ├── MoveButton.jsx
│       │   └── Settings.jsx
│       └── utils/
│           ├── gameRules.js
│           └── hmac.js
├── server/
│   ├── index.js
│   ├── package.json
│   ├── test.js
│   └── utils/
│       ├── gameRules.js
│       └── hmac.js
├── .gitignore
└── README.md
```

## Game Rules (Generalized Circular Order)

For any **odd** number of moves `N >= 3`:

- Let `half = Math.floor(N / 2)`.
- Every move **beats the previous `half` moves** in circular order.
- Every move **loses to the remaining `half` moves** in circular order.
- Matching moves result in a **Draw**.

No move names are hardcoded in the win/loss logic — outcomes are calculated dynamically from the current move order.

**Example (Default 3 moves: `[Rock, Paper, Scissors]`, `half = 1`):**
- `Rock` beats `Scissors` (1 step back), loses to `Paper`.
- `Paper` beats `Rock` (1 step back), loses to `Scissors`.
- `Scissors` beats `Paper` (1 step back), loses to `Rock`.

**Example (5 moves: `[Rock, Paper, Scissors, Lizard, Spock]`, `half = 2`):**
- `Rock` beats `Spock` and `Lizard` (previous 2), loses to `Paper` and `Scissors`.

## HMAC-SHA256 Fairness Protocol

1. **Commit:** `POST /api/round/start` generates a random move (`crypto.randomInt`) and a 256-bit nonce (`crypto.randomBytes(32)`), computes `HMAC-SHA256(key = nonce, message = computerMove)`, stores the round in memory, and sends only `{ roundId, commitment, moves }`.
2. **Play:** Player selects a move and sends `POST /api/round/play` with `{ roundId, playerMove }`.
3. **Reveal:** Server computes the result using the locked move, immediately deletes the round (single-use), and returns `{ playerMove, computerMove, result, nonce, commitment, explanation }`.
4. **Verify:** The browser independently recomputes `HMAC-SHA256(nonce, computerMove)` via `window.crypto.subtle` and compares it against the commitment hash received **before** the player clicked. The UI displays **Verified** or **Failed**.

## Local Setup

### Prerequisites
- Node.js 18+ (tested with Node.js 26)
- npm

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Start Backend Server (Port 5000)
```bash
npm --prefix server run dev
```

### 3. Start Frontend Dev Server (Port 5173)
In a second terminal:
```bash
npm --prefix client run dev
```

Open `http://localhost:5173` in your browser. In development, Vite automatically proxies `/api/*` requests to `http://localhost:5000`.

### 4. Run Tests
```bash
npm --prefix server test
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health check |
| `GET` | `/api/defaults` | Returns default moves (`Rock, Paper, Scissors`) and their rules |
| `POST` | `/api/rules/validate` | Validates a move array and returns its circular rule table |
| `POST` | `/api/round/start` | Locks the computer move and returns `{ roundId, commitment, moves }` |
| `POST` | `/api/round/play` | Accepts `{ roundId, playerMove }`, returns outcome, revealed move, and nonce |

## Deployment Notes

- **Backend (`server/`):** Deploy to Render, Railway, or Fly.io with start command `node index.js` (uses `process.env.PORT || 5000`).
- **Frontend (`client/`):** Deploy to Vercel or Netlify with build command `npm run build`, output directory `dist`, and environment variable `VITE_API_URL` set to your deployed backend URL (e.g., `https://your-api.onrender.com`).
