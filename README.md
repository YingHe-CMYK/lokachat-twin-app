# LokaChat 1:1 Twin App

React Native + Expo cross-platform mobile app (iOS & Android) for **LokaChat 1:1 Personal Twin** — built on **Super Input, Minimal Output** (*Persistent Real-Time Intelligent Attention* × *Theory of Mind*) with the self-evolving **Find people** super agent.

- **Web Demo (Live)**: https://yinghe-cmyk.github.io/lokachat-twin-demo/
- **Web Repo**: https://github.com/YingHe-CMYK/lokachat-twin-demo

## What’s Inside

1. **3-Step 1:1 Twin Onboarding** (`app/onboarding.tsx`)
   - Step 1: Name your Twin (e.g. Nora, Atlas, Lin, or any custom name)
   - Step 2: Role & core problem you are solving
   - Step 3: Default judgment bias & message voice
2. **Unified Twin × Find People Canvas** (`app/(tabs)/index.tsx`)
   - **Persistent Top Identity & Attention Pulse** (`Watching · 6w · traces · silence`) + real-time silent hesitation Theory-of-Mind nudges
   - **Super Input Cognitive Dual Card** (`Persistent attention` × `Theory of Mind` → 1-tap `Deploy Find people`)
   - **Multi-Agent Capability Pills**: `Find people` (Live) + `Cashflow Exchange` (Next) + `LokaWorld` (Next)
   - **10-Question Cross-Verification Scoring**: `99% match · 10/10 checks` vs low-match batch (`~51%`) with **1-tap Auto-Iterate** (`Round 1: 51% → Round 2: 79% → Round 3: 92%`)
   - **Inline SCOUT Candidate Cards**: 5 clickable evidence scores, buyer counterparty cross-check (e.g. Pipe ↔ KSD Capital), sources & contact route, and inline direct `Message` composer
3. **In-App Messages & Silent Reply Learning** (`app/(tabs)/messages.tsx`)
   - Persistent local conversation threads with silent background draft refinement
4. **Pluggable Local / Custom LLM Layer** (`app/(tabs)/brain.tsx`, `src/services/llmProvider.ts`)
   - Works out-of-the-box with the **On-Device Engine**
   - Switch to **Local / Custom LLM** (any OpenAI-compatible `/v1/chat/completions` server such as Ollama, vLLM, LM Studio, or internal model gateway) with 1-tap `Test connection` and automatic fallback

## Quick Start (30 seconds)

### Prerequisites
- Node.js 20+
- **Expo Go** installed on your iPhone or Android phone (optional for mobile preview)

### Run Locally
```bash
git clone https://github.com/YingHe-CMYK/lokachat-twin-app.git
cd lokachat-twin-app
npm install --legacy-peer-deps
npx expo start
```

- **Phone preview**: Scan the QR code in your terminal with **Expo Go** (iOS Camera / Android Expo Go).
- **Browser preview**: Press `w` in the Expo terminal.
- **Type check**: `npx tsc --noEmit`

## Connecting Your Own Local Model

1. Open the app → tap the **Super Input** tab at the bottom right.
2. Select **Local / Custom LLM**.
3. Enter your OpenAI-compatible endpoint (for a physical phone on LAN, use your machine's LAN IP instead of `127.0.0.1`, e.g. `http://192.168.1.10:11434/v1`), model name, and optional API key.
4. Tap **Test connection** and **Save configuration**.
