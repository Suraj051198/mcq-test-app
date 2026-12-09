# MCQ Test App

A timed online MCQ test. Students sign up, take a 10-question test in 10 minutes, see their result and review past attempts. Admins manage the question bank.

**Live app:** _add Vercel URL_ · **API:** _add Render URL_ · **Walkthrough video:** _add link_

> The API runs on Render's free plan, which sleeps when idle. The **first request after a while can take 30–60 seconds** while the server wakes up; after that it's fast. The login page shows a notice when this happens.

### Demo accounts

| Role    | Email              | Password      |
| ------- | ------------------ | ------------- |
| Student | `student@test.com` | `Student@123` |
| Admin   | `admin@test.com`   | `Admin@123`   |

You can also sign up as a new student. The login page has one-click buttons that fill these in.

---

## Features

**Student**
- Sign up / log in
- 10 random MCQs, 10-minute timer, Next / Previous, question panel to jump to any question
- Answers saved on every click; refresh or reopen the tab and continue where you left off
- Auto-submit when time runs out
- Result with score, time taken and a per-question review (your answer vs. correct answer)
- History of all attempts with best and average score

**Admin**
- Add, edit, delete questions (exactly 4 options, one correct), with search

## Tech stack

React 19 (Vite) + Tailwind CSS v4 + React Router · Node.js + Express 5 · MongoDB (Mongoose) · JWT + bcrypt

## How the key requirements are handled

| Requirement | How |
| --- | --- |
| **Secure passwords** | Hashed with bcrypt (10 salt rounds) and never returned by the API (`select: false` on the field). Login returns a JWT (HS256, 1 day). Same error for wrong email and wrong password. Failed logins rate-limited (20 per 15 min per IP). Signup always creates a `student`: a `role` sent in the body is ignored. |
| **Answers not visible in DevTools** | While a test is running, the API never sends `correctIndex`: start/resume responses contain only question text and options. Scoring happens on the server at submit time. Correct answers are only returned by `GET /result`, which refuses until the attempt is submitted. |
| **Refresh doesn't reset the timer** | `expiresAt` is saved in the DB when the test starts. The frontend only displays `expiresAt − now` (corrected with the server's clock, so a wrong device clock doesn't matter). On refresh, the test page loads `GET /test/current`, which returns the same attempt with the same `expiresAt` and saved answers. If time ran out meanwhile, it shows that (auto-submitted) result instead. The test page never starts a test; only the Start button does. |
| **No answers after time is up** | The answer update has `expiresAt > now` and `status: 'in_progress'` in its filter, so it is rejected after the deadline or after submit. |
| **Browser closed, time ran out** | Nothing submitted the attempt, so the server does it on the student's next request (start, dashboard, history, result) and scores what was saved. |
| **No double submit** | Submit is one atomic `findOneAndUpdate({ status: 'in_progress' } → 'submitted')`. If two requests race, only one matches; the other gets `409`. Tested with 5 parallel submits: exactly one succeeds. |
| **No double start** | A unique partial index (`userId` where `status = 'in_progress'`) lets MongoDB itself guarantee one running attempt per user, even if "Start" is double-clicked. |
| **History survives question edits/deletes** | Each attempt stores its own copy of its 10 questions. |
| **Mobile friendly** | Tailwind responsive layout. The question panel is a sidebar on desktop and moves below the question on mobile; dialogs become bottom sheets. |

## Project structure

```
server/                      Express API
  src/
    index.js                 starts the server
    app.js                   middleware + routes
    config/                  env vars, DB connection
    models/                  User, Question, Attempt
    middleware/              auth (JWT, roles), error handler
    routes/                  auth, test, admin
    services/attempts.js     submit, auto-submit, scoring, response shapes
    seed.js                  demo users + 12 questions
client/                      React app
  src/
    pages/                   Login, Signup, Dashboard, Test, Result, History, Admin
    components/              Layout, Modal, route guards, UI primitives
    context/AuthContext.jsx  token + user state
    lib/                     API client, countdown hook, formatters
```

## Data models

- **User:** `name`, `email` (unique), `passwordHash`, `role` (`student` | `admin`)
- **Question:** `text`, `options[4]`, `correctIndex` (0–3)
- **Attempt:** `userId`, `questions` (copies), `answers[]` (index per question, `null` = unanswered), `startedAt`, `expiresAt`, `submittedAt`, `status` (`in_progress` | `submitted`), `score`

## API

All routes except signup/login need `Authorization: Bearer <token>`.

| Method | Route | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | public | `{ name, email, password }` → `{ token, user }` |
| POST | `/api/auth/login` | public | `{ email, password }` → `{ token, user }` |
| GET | `/api/auth/me` | any | current user |
| POST | `/api/test/start` | student | returns the running attempt, or starts a new one |
| GET | `/api/test/active` | student | running attempt summary, or `null` |
| GET | `/api/test/current` | student | test page load: running attempt, or the latest result id (never creates a test) |
| PUT | `/api/test/:id/answer` | student | `{ questionId, selectedIndex }` (`null` clears) |
| POST | `/api/test/:id/submit` | student | `409` if already submitted |
| GET | `/api/test/:id/result` | student | only after submit; includes correct answers |
| GET | `/api/test/history` | student | submitted attempts, newest first |
| GET / POST | `/api/admin/questions` | admin | list / create |
| PUT / DELETE | `/api/admin/questions/:id` | admin | update / delete |

## Run locally

Requirements: Node.js 20+, and MongoDB running locally (or an Atlas connection string).

```bash
# 1. API
cd server
npm install
cp .env.example .env        # set JWT_SECRET; MONGODB_URI defaults to local MongoDB
npm run seed                # demo users + 12 questions (add -- --reset to wipe the DB first)
npm run dev                 # http://localhost:5000

# 2. Frontend (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

The client uses `http://localhost:5000` by default. To point it elsewhere, create `client/.env` with `VITE_API_URL=...`.

> Use `mongodb://127.0.0.1:27017/...` rather than `localhost`: Node may try IPv6 (`::1`) first, which MongoDB often isn't listening on.

## Deploy

1. **MongoDB Atlas (free M0):** create a cluster and a database user. Under *Network Access*, allow `0.0.0.0/0` (Render has no fixed IPs). Copy the connection string and add a database name, e.g. `.../mcq_test`.
2. **Seed Atlas** from your machine: set `MONGODB_URI` in `server/.env` to the Atlas string and run `npm run seed`.
3. **Render (API):** *New → Blueprint* and pick this repo (uses `render.yaml`), or create a Web Service manually: root `server`, build `npm install`, start `npm start`. Set the env vars `MONGODB_URI`, `JWT_SECRET` and `CLIENT_URL` (your Vercel URL, no trailing slash).
4. **Vercel (frontend):** import the repo, set the root directory to `client` (Vite is detected). Add `VITE_API_URL` = your Render URL. `client/vercel.json` rewrites every path to `index.html`, so refreshing `/test` or `/result/:id` doesn't 404.
5. If the Vercel URL changes, update `CLIENT_URL` on Render (comma-separate several origins).

## Trade-offs and what I'd do next

- **Token in localStorage:** simple, and it works across the Vercel and Render domains. An httpOnly cookie would protect the token better against XSS, but cross-site cookies need `SameSite=None; Secure` plus CSRF handling. With more time I'd use short-lived access tokens plus a refresh token in an httpOnly cookie.
- **Option order** isn't shuffled per student. It would need a per-attempt mapping of the options.
- **Automated tests:** the API was checked with an end-to-end script (refresh, double submit, parallel start, expiry, isolation between users). I'd turn it into a Jest + Supertest suite with an in-memory MongoDB.
- **Auto-submit runs when the student next makes a request**, so an abandoned attempt only gets its `submittedAt` when the student returns. A scheduled job could close expired attempts on time. The score is the same either way, and time taken is capped at 10 minutes.
