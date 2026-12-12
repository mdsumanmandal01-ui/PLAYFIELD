# PLAYFIELD

**A little game. A lot of fun.**

PLAYFIELD is a fast, lightweight, single-page browser gaming platform featuring **Stack Tower**—an arcade precision-timing game built with HTML5 Canvas, React, Vite 7, and Tailwind CSS.

**Live Site:** [playfield-one-six.vercel.app](https://playfield-one-six.vercel.app)

---

## Features

- **Playable Stack Tower Engine:** Smooth `requestAnimationFrame` HTML5 Canvas gameplay with exact mathematical block slicing, falling overhangs, alignment guides, and Device Pixel Ratio scaling.
- **Three Difficulty Modes:**
  - **Easy:** Slower block speed, wider blocks, and a `2.5%` perfect alignment tolerance.
  - **Medium:** Balanced arcade speed, standard block width, and a `1.5%` perfect alignment tolerance.
  - **Hard:** Faster starting speed, narrower blocks, and a strict `1.0%` perfect alignment tolerance.
- **Dedicated Game Mode & Fullscreen:** Distraction-free portrait-first play stage with a dedicated control bar, Fullscreen API support (with automatic state restoration on exit), and auto-pause when switching tabs or apps.
- **Local Player Profile & Statistics:** Optional nickname or instant Guest Mode, separate personal bests for Easy, Medium, and Hard, recent match history, and automatic saving of paused runs via `localStorage`—no account or backend required.
- **Optional Feedback & Transparent Storage:** Toggleable Web Audio sound effects and device vibration, plus a clear, non-blocking local storage consent manager.

---

## Controls

| Platform | Action | Control |
| :--- | :--- | :--- |
| **Mobile & Tablet** | Drop block | Tap anywhere on the game board |
| **Desktop (Mouse)** | Drop block | Left-click on the game board |
| **Desktop (Keyboard)** | Drop block | `Spacebar` |
| **Desktop (Keyboard)** | Pause / Resume | `P` or `Esc` |

---

## Tech Stack

- **Frontend:** React 19
- **Build Tool:** Vite 7
- **Styling:** Tailwind CSS v4
- **Icons:** Lucide React
- **Rendering & Audio:** HTML5 Canvas 2D & Web Audio API (zero external game engine dependencies)
- **Hosting:** Vercel

---

## Project Structure

```text
PLAYFIELD/
├── index.html          # Application HTML entry point
├── package.json        # Dependencies and Vite scripts
├── vite.config.js      # Vite + React + Tailwind configuration
├── README.md           # Project documentation
└── src/
    ├── index.css       # Tailwind CSS setup and custom breakpoints
    ├── main.jsx        # React DOM root mount
    └── App.jsx         # Complete PLAYFIELD interface & Stack Tower game engine
```

---

## Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start the development server:**
   ```bash
   npm run dev
   ```
3. **Create a production build:**
   ```bash
   npm run build
   ```

---

## Deployment (Vercel)

This repository is configured for zero-config deployment on Vercel:

- **Framework Preset:** `Vite`
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

---

## License

&copy; PLAYFIELD. All rights reserved.
