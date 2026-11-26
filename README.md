# ScholarCompass

> **Plain-English Scholarship Discovery, Verified Student Identity & Deadline Tracking**

ScholarCompass is a zero-dependency full-stack web application built to help students—especially first-generation and non-technical users—discover scholarships without confusing financial jargon, verify their student identity safely, apply directly in-app, and never miss a deadline.

---

## Why ScholarCompass?

Most scholarship portals overwhelm students with dense legalese, scattered external links, and zero guidance on what documents are actually needed. ScholarCompass combines three perspectives in one calm, accessible interface:

- **Professor-Guided Clarity:** Plain-English summaries, *"Am I Eligible?"* mini-checks, **Professor's Tips**, estimated time-to-apply badges, and a built-in **Scholarship Glossary** (*Unofficial Transcript*, *Renewable Grant*, *Direct-to-Student Stipend*, *Merit vs. Need*).
- **Accessibility First:** Warm high-contrast editorial design, 30-second 4-question **Match Wizard**, and a one-click **`Aa Larger Text`** reading toggle.
- **Verified Student Security:** Protects scholarship opportunities from bots using salted `scrypt` password hashing, HMAC-SHA256 signed `HttpOnly` sessions, 6-digit academic email OTP verification, and SHA-256 Student ID document fingerprinting.

---

## Key Features

### 1. Guided Scholarship Discovery
- **12 Curated Opportunities** spanning First-Gen & Need, No-Essay Micro-Grants, Nursing & Allied Health, STEM & Tech, Arts & Humanities, Skilled Trades & Certificates (including tool/equipment stipends), Community Care, and International/Transfer awards.
- **Smart Match Scoring (`15–99%`):** Transparently explains *why* each scholarship fits your degree level, GPA, major, and background.
- **Friendly Filters & Sorting:** One-tap pills for **No Essay Needed**, **Due Soon (≤14 days)**, and category filters, plus sorting by *Best Match*, *Soonest Deadline*, *Highest Award ($)*, or *Quickest to Apply*.

### 2. In-App Application & Confirmation Receipt
- Click **Apply Now** on any scholarship card, guide modal, or tracker item.
- Auto-fills your verified student details, shows the **Professor's Tip** alongside a live word counter, and lets you attach an unofficial transcript or use the **Attach Sample Transcript (Demo)** helper.
- Generates a unique **`SC-YYYY-XXXXXX` Confirmation Receipt** and automatically updates your tracker status to **`Submitted`** with all checklist items completed.

### 3. Simple Deadline & Application Tracker
- Switch effortlessly between **Deadline Timeline** (chronological with color-coded urgency pills) and **Status Columns** (`Saved` → `In Progress` → `Submitted` → `Awarded`).
- Update statuses with a single dropdown—no complicated drag-and-drop required.
- Interactive **Step-by-Step Document Checklists** with live progress bars, auto-saving personal notes, customizable **`7d / 3d / 1d` reminders**, and a top-bar **`🔔` Upcoming Deadlines** alert popover.

### 4. Student Identity & Security Center
- **Step 1 — Account Protection:** Per-user random salt + `crypto.scryptSync` password hashing and `crypto.timingSafeEqual` verification, with HMAC-SHA256 signed `HttpOnly` session cookies.
- **Step 2 — Academic Email Verification:** Validates campus domains (`.edu`, `.ac.uk`, `.edu.in`, etc.) and issues a 6-digit OTP code with a built-in **Campus Inbox Preview** so judges and reviewers can test the full email verification flow instantly.
- **Step 3 — Student ID Verification:** Accepts an ID photo/PDF (or **Use Sample Student ID**) and generates a SHA-256 document fingerprint to award the **`Verified Student`** shield.
- **Live Security Activity Log:** Records sign-ins, OTP confirmations, document hashes, and application submissions.

---

## Quick Start (Zero `npm install` Required)

ScholarCompass uses **only built-in Node.js modules** (`node:http`, `node:crypto`, `node:fs`, `node:path`, `node:test`)—no external dependencies or build steps needed.

### Prerequisites
- **Node.js `>= 20.0.0`**

### Run Locally
```bash
git clone https://github.com/nava061007-netizen/scholarship-website.git
cd scholarship-website
npm start
```

Open **http://127.0.0.1:3000** in your browser.

*(Optional: use `$env:PORT=4000; npm start` on Windows PowerShell or `PORT=4000 npm start` on macOS/Linux to run on a custom port.)*

### Run Automated Tests
```bash
npm test
```

---

## 60-Second Judge Walkthrough

1. **Instant Demo Mode:** Click **⚡ Try Demo Student (Maya Lin)** on the hero banner to explore pre-matched scholarships, active deadlines, and a `Verified Student` profile immediately—or click **Sign In / Join → Create Account** to test a brand-new student.
2. **Understand Any Scholarship in Seconds:** Click **Guide** on a card to see plain-English eligibility rules, required documents, **Professor's Tips**, and translated jargon.
3. **Apply & Track:** Click **Apply Now**, attach a sample transcript, and submit to receive an `SC-2026-XXXXXX` receipt—then open **📅 My Tracker** to watch it move to `Submitted`.
4. **Test Identity Security:** Open **🛡️ Verify ID** to send a 6-digit `.edu` verification code in the live **Campus Inbox Preview**, verify a Student ID fingerprint, and inspect the **Security Activity Log**.

---

## Project Structure

```text
scholarship-website/
├── server.js           # HTTP server, static file serving & REST API endpoints
├── package.json        # Scripts (npm start, npm test) & Node engine config
├── lib/
│   ├── security.js     # scrypt hashing, HMAC session tokens, OTP & SHA-256 helpers
│   ├── matcher.js      # Deadline urgency calculator & explainable match scorer
│   └── store.js        # Atomic JSON store & seeded scholarship/demo catalog
├── public/
│   ├── index.html      # Semantic UI layout & accessible modals
│   ├── styles.css      # Responsive editorial design system & Larger Text mode
│   └── app.js          # Client state, discovery, apply flow, tracker & verify UI
├── tests/
│   └── app.test.js     # Automated security & end-to-end API test suite
└── data/
    └── db.json         # Local JSON persistence (auto-reseeded if deleted)
```

---

## API Overview

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | Service health check |
| `POST /api/auth/register` / `login` / `demo` / `logout` | Student account authentication & 1-click demo login |
| `GET /api/auth/me` & `PUT /api/profile` | Current student profile & Match Wizard preferences |
| `POST /api/verify/email/request` & `confirm` | Academic email 6-digit OTP verification |
| `GET /api/verify/inbox` | Simulated Campus Inbox messages for live demo |
| `POST /api/verify/id-card` | Student ID verification & SHA-256 fingerprint |
| `GET /api/scholarships` | Search, filter, sort, and match-score scholarships |
| `GET / POST / PATCH / DELETE /api/applications` | Track deadlines, update statuses, checklists, notes & reminders |
| `POST /api/applications/submit` | Submit an application in-app and generate a receipt |
| `GET /api/notifications` | Upcoming unsubmitted deadlines within 14 days |
