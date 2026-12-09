import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Menu,
  X,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Smartphone,
  ArrowDown,
  ArrowUp,
  Gamepad2,
  Trophy,
  TrendingUp,
  Keyboard,
  Hand,
  Clock,
  Monitor,
  Layers,
  Gauge,
  Sparkles,
  Award,
  Vibrate,
  Maximize2,
  Minimize2,
  User,
  LogOut,
  Sliders,
  ShieldCheck,
  Trash2,
  Check,
  ChevronRight,
  BarChart3,
  AlertCircle,
} from 'lucide-react';

/**
 * PLAYFIELD — Complete Single-Page Browser Gaming Platform + Stack Tower
 * Tagline: "A little game. A lot of fun."
 *
 * Modular Architecture (consolidated in a single React file for live preview & Vite bundling):
 *  1. GAME_CONFIG & DIFFICULTY_CONFIG -> Physics constants & 3 genuine difficulty modes
 *  2. Storage & Statistics Layer      -> Versioned localStorage, corruption recovery, v1 migration
 *  3. SoundAndHaptics                 -> Zero-dependency Web Audio synthesizer & Vibration wrapper
 *  4. StackTowerEngine                -> Pure JS HTML5 Canvas engine with run serialization
 *  5. GameModeOverlay                 -> Dedicated Game Mode, Difficulty Picker, Fullscreen & Controls
 *  6. PlayerProfileModal              -> Profile panel, nickname/guest switch, stats & safe reset
 *  7. CookieConsentUI                 -> Transparent storage consent banner & settings modal
 *  8. Homepage Sections               -> Navbar, PlayerIdentityStrip, Hero, QuickPlaySection,
 *                                        GameDescription, HowToPlay, GameFeatures, GameInfo,
 *                                        PlayerStatisticsSection, Footer (with Back to Top)
 */

/* ============================================================================
 * 1. GAME & DIFFICULTY CONFIGURATION (gameConfig.js & difficulty.js)
 * ========================================================================== */
const GAME_CONFIG = {
  // Logical portrait-first coordinate system (3:4 aspect ratio)
  LOGICAL_WIDTH: 420,
  LOGICAL_HEIGHT: 560,

  BLOCK_HEIGHT: 28,
  BASE_BLOCK_Y: 472,
  PLAYFIELD_MARGIN: 14,

  // Scoring rules
  POINTS_PER_BLOCK: 1,
  PERFECT_BONUS_POINTS: 2, // +1 standard + 2 bonus = +3 on perfect placement

  // Falling overhang & camera tracking physics
  GRAVITY: 1480,
  CAMERA_LERP_SPEED: 7.5,
  TARGET_ACTIVE_Y: 270,

  // Input safety & loop stability
  MIN_DROP_INTERVAL_MS: 110,
  RESTART_TRANSITION_MS: 130,
  MAX_DELTA_TIME: 0.05,

  // Restrained, human-designed palette matching PLAYFIELD
  COLORS: {
    canvasBg: '#FAF8F4',
    gridLine: '#EAE5DA',
    ink: '#181816',
    mutedText: '#6E6B62',
    vermilion: '#D94E28',
    forest: '#2D5A43',
    amber: '#B8863B',
    foundation: '#262522',
    blockTones: [
      '#D94E28', // Warm Vermilion
      '#C86D3B', // Terracotta Clay
      '#B8863B', // Ochre Brass
      '#4A6B5D', // Sage Slate
      '#2D5A43', // Deep Forest
      '#3B5266', // Steel Blue-Grey
      '#6E5849', // Warm Umber
      '#8C4A32', // Burnt Sienna
    ],
  },
};

const DIFFICULTY_KEYS = ['easy', 'medium', 'hard'];

const DIFFICULTY_CONFIG = {
  easy: {
    key: 'easy',
    label: 'Easy',
    tagline: 'Beginner-friendly pace',
    description:
      'Slower block glide, wider placement tolerance, and gentle speed progression for relaxed stacking.',
    initialBlockWidth: 230,
    minBlockWidth: 16,
    initialSpeed: 145,
    speedIncrement: 3.5,
    maxSpeed: 340,
    perfectToleranceRatio: 0.025, // 2.5% of current block width
    minPerfectTolerancePx: 3.5,
    badgeColor: 'text-[#2D5A43] border-[#2D5A43] bg-[#EFF5F1]',
  },
  medium: {
    key: 'medium',
    label: 'Medium',
    tagline: 'Balanced arcade standard',
    description:
      'Classic Stack Tower rhythm with balanced starting speed, 1.5% perfect tolerance, and steady acceleration.',
    initialBlockWidth: 210,
    minBlockWidth: 18,
    initialSpeed: 195,
    speedIncrement: 5.5,
    maxSpeed: 490,
    perfectToleranceRatio: 0.015, // 1.5% of current block width
    minPerfectTolerancePx: 2.5,
    badgeColor: 'text-[#181816] border-[#181816] bg-[#EFECE4]',
  },
  hard: {
    key: 'hard',
    label: 'Hard',
    tagline: 'Precision timing challenge',
    description:
      'Faster starting movement, narrower blocks, stricter 1.0% alignment window, and brisk speed scaling.',
    initialBlockWidth: 185,
    minBlockWidth: 20,
    initialSpeed: 260,
    speedIncrement: 8.0,
    maxSpeed: 620,
    perfectToleranceRatio: 0.01, // 1.0% of current block width
    minPerfectTolerancePx: 1.8,
    badgeColor: 'text-[#D94E28] border-[#D94E28] bg-[#FBF1EE]',
  },
};

const GAME_STATES = {
  READY: 'READY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
  RESTARTING: 'RESTARTING',
};

const STATUS_META = {
  [GAME_STATES.READY]: { label: 'Ready', dotColor: 'bg-[#2D5A43]' },
  [GAME_STATES.PLAYING]: { label: 'Playing', dotColor: 'bg-[#D94E28]' },
  [GAME_STATES.PAUSED]: { label: 'Paused', dotColor: 'bg-[#B8863B]' },
  [GAME_STATES.GAME_OVER]: { label: 'Game Over', dotColor: 'bg-[#181816]' },
  [GAME_STATES.RESTARTING]: { label: 'Restarting', dotColor: 'bg-[#2D5A43]' },
};

/* ============================================================================
 * 2. STRUCTURED VERSIONED STORAGE & STATISTICS (storage.js & statistics.js)
 * Safe localStorage handling, corruption recovery, and v1 migration.
 * ========================================================================== */
const STORAGE_KEY_V2 = 'playfield_player_data_v2';
const LEGACY_KEYS = {
  bestScore: 'playfield_stack_tower_best_v1',
  sound: 'playfield_stack_tower_sound_v1',
  haptics: 'playfield_stack_tower_haptics_v1',
};

function createDefaultPlayerData() {
  return {
    version: 2,
    profile: {
      mode: 'unset', // 'unset' | 'nickname' | 'guest'
      nickname: '',
      guestId: 'Guest-' + Math.floor(1000 + Math.random() * 9000),
      createdAt: null,
      visits: 1,
    },
    preferences: {
      difficulty: 'medium',
      soundEnabled: true,
      hapticsEnabled: true,
    },
    cookieConsent: {
      status: 'unset', // 'unset' | 'accepted_all' | 'rejected_optional' | 'custom'
      essential: true,
      optionalAnalytics: false,
      updatedAt: null,
    },
    stats: {
      totalGamesPlayed: 0,
      highestScore: 0,
      totalPerfectPlacements: 0,
      lastPlayedDifficulty: null,
      byDifficulty: {
        easy: { bestScore: 0, gamesPlayed: 0, totalPerfects: 0 },
        medium: { bestScore: 0, gamesPlayed: 0, totalPerfects: 0 },
        hard: { bestScore: 0, gamesPlayed: 0, totalPerfects: 0 },
      },
      recentGames: [],
    },
    savedRun: null,
  };
}

function safeNonNegativeInt(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 24);
}

function isValidDifficulty(key) {
  return DIFFICULTY_KEYS.includes(key);
}

function sanitizeSavedRun(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!isValidDifficulty(raw.difficulty)) return null;
  if (!Array.isArray(raw.stack) || raw.stack.length === 0) return null;
  if (!raw.activeBlock || typeof raw.activeBlock !== 'object') return null;

  const validStack = raw.stack.every(
    (b) =>
      b &&
      Number.isFinite(b.x) &&
      Number.isFinite(b.y) &&
      Number.isFinite(b.width) &&
      b.width > 0 &&
      Number.isFinite(b.height) &&
      b.height > 0
  );
  if (!validStack) return null;

  const ab = raw.activeBlock;
  if (
    !Number.isFinite(ab.x) ||
    !Number.isFinite(ab.y) ||
    !Number.isFinite(ab.width) ||
    ab.width <= 0 ||
    !Number.isFinite(ab.speed) ||
    ab.speed <= 0
  ) {
    return null;
  }

  return {
    runId: typeof raw.runId === 'string' ? raw.runId : 'run_' + Date.now(),
    difficulty: raw.difficulty,
    score: safeNonNegativeInt(raw.score, 0),
    perfectsThisRun: safeNonNegativeInt(raw.perfectsThisRun, 0),
    perfectStreak: safeNonNegativeInt(raw.perfectStreak, 0),
    isNewBest: Boolean(raw.isNewBest),
    cameraY: Number.isFinite(raw.cameraY) ? raw.cameraY : 0,
    targetCameraY: Number.isFinite(raw.targetCameraY) ? raw.targetCameraY : 0,
    stack: raw.stack.map((b, idx) => ({
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      color: typeof b.color === 'string' ? b.color : GAME_CONFIG.COLORS.foundation,
      level: safeNonNegativeInt(b.level, idx),
    })),
    activeBlock: {
      x: ab.x,
      y: ab.y,
      width: ab.width,
      height: Number.isFinite(ab.height) ? ab.height : GAME_CONFIG.BLOCK_HEIGHT,
      direction: ab.direction === -1 ? -1 : 1,
      speed: ab.speed,
      color: typeof ab.color === 'string' ? ab.color : GAME_CONFIG.COLORS.vermilion,
      level: safeNonNegativeInt(ab.level, raw.stack.length),
      referenceX: Number.isFinite(ab.referenceX) ? ab.referenceX : raw.stack[raw.stack.length - 1].x,
    },
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : new Date().toISOString(),
  };
}

function sanitizePlayerData(raw) {
  const base = createDefaultPlayerData();
  if (!raw || typeof raw !== 'object') return base;

  // Profile
  const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
  const mode = ['unset', 'nickname', 'guest'].includes(p.mode) ? p.mode : 'unset';
  const nickname = sanitizeNickname(p.nickname);
  base.profile = {
    mode: mode === 'nickname' && !nickname ? 'guest' : mode,
    nickname,
    guestId: typeof p.guestId === 'string' && p.guestId.trim() ? p.guestId.trim().slice(0, 20) : base.profile.guestId,
    createdAt: typeof p.createdAt === 'string' ? p.createdAt : null,
    visits: Math.max(1, safeNonNegativeInt(p.visits, 1)),
  };

  // Preferences
  const pref = raw.preferences && typeof raw.preferences === 'object' ? raw.preferences : {};
  base.preferences = {
    difficulty: isValidDifficulty(pref.difficulty) ? pref.difficulty : 'medium',
    soundEnabled: typeof pref.soundEnabled === 'boolean' ? pref.soundEnabled : true,
    hapticsEnabled: typeof pref.hapticsEnabled === 'boolean' ? pref.hapticsEnabled : true,
  };

  // Cookie Consent
  const cc = raw.cookieConsent && typeof raw.cookieConsent === 'object' ? raw.cookieConsent : {};
  base.cookieConsent = {
    status: ['unset', 'accepted_all', 'rejected_optional', 'custom'].includes(cc.status)
      ? cc.status
      : 'unset',
    essential: true,
    optionalAnalytics: Boolean(cc.optionalAnalytics),
    updatedAt: typeof cc.updatedAt === 'string' ? cc.updatedAt : null,
  };

  // Statistics
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const byDiffRaw = st.byDifficulty && typeof st.byDifficulty === 'object' ? st.byDifficulty : {};
  DIFFICULTY_KEYS.forEach((key) => {
    const entry = byDiffRaw[key] && typeof byDiffRaw[key] === 'object' ? byDiffRaw[key] : {};
    base.stats.byDifficulty[key] = {
      bestScore: safeNonNegativeInt(entry.bestScore, 0),
      gamesPlayed: safeNonNegativeInt(entry.gamesPlayed, 0),
      totalPerfects: safeNonNegativeInt(entry.totalPerfects, 0),
    };
  });

  const computedHighest = Math.max(
    safeNonNegativeInt(st.highestScore, 0),
    base.stats.byDifficulty.easy.bestScore,
    base.stats.byDifficulty.medium.bestScore,
    base.stats.byDifficulty.hard.bestScore
  );

  const recentRaw = Array.isArray(st.recentGames) ? st.recentGames : [];
  const recentGames = recentRaw
    .filter((item) => item && typeof item === 'object' && isValidDifficulty(item.difficulty))
    .slice(0, 8)
    .map((item, idx) => ({
      id: typeof item.id === 'string' ? item.id : 'game_' + idx,
      difficulty: item.difficulty,
      score: safeNonNegativeInt(item.score, 0),
      blocksPlaced: safeNonNegativeInt(item.blocksPlaced, 0),
      perfects: safeNonNegativeInt(item.perfects, 0),
      isNewBest: Boolean(item.isNewBest),
      playedAt: typeof item.playedAt === 'string' ? item.playedAt : new Date().toISOString(),
    }));

  base.stats = {
    totalGamesPlayed: safeNonNegativeInt(st.totalGamesPlayed, 0),
    highestScore: computedHighest,
    totalPerfectPlacements: safeNonNegativeInt(st.totalPerfectPlacements, 0),
    lastPlayedDifficulty: isValidDifficulty(st.lastPlayedDifficulty) ? st.lastPlayedDifficulty : null,
    byDifficulty: base.stats.byDifficulty,
    recentGames,
  };

  base.savedRun = sanitizeSavedRun(raw.savedRun);
  return base;
}

function testStorageAvailable() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probeKey = '__playfield_storage_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function loadInitialPlayerData() {
  const available = testStorageAvailable();
  if (!available) {
    return { data: createDefaultPlayerData(), storageAvailable: false, isReturningVisitor: false };
  }

  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      const sanitized = sanitizePlayerData(parsed);
      const isReturning = sanitized.profile.mode !== 'unset' || sanitized.stats.totalGamesPlayed > 0;
      if (isReturning) {
        sanitized.profile.visits += 1;
      }
      return { data: sanitized, storageAvailable: true, isReturningVisitor: isReturning };
    }

    // Attempt gentle migration from v1 keys if present
    const migrated = createDefaultPlayerData();
    const oldBest = Number.parseInt(window.localStorage.getItem(LEGACY_KEYS.bestScore) || '0', 10);
    const oldSound = window.localStorage.getItem(LEGACY_KEYS.sound);
    const oldHaptics = window.localStorage.getItem(LEGACY_KEYS.haptics);

    if (Number.isFinite(oldBest) && oldBest > 0) {
      migrated.stats.byDifficulty.medium.bestScore = oldBest;
      migrated.stats.highestScore = oldBest;
    }
    if (oldSound !== null) migrated.preferences.soundEnabled = oldSound === 'true';
    if (oldHaptics !== null) migrated.preferences.hapticsEnabled = oldHaptics === 'true';

    return { data: migrated, storageAvailable: true, isReturningVisitor: false };
  } catch {
    // Corrupted JSON or blocked storage: safely reset in memory
    return { data: createDefaultPlayerData(), storageAvailable: available, isReturningVisitor: false };
  }
}

function persistPlayerData(data) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function recordCompletedGameInStats(prevStats, result) {
  const diff = isValidDifficulty(result.difficulty) ? result.difficulty : 'medium';
  const prevDiff = prevStats.byDifficulty[diff] || { bestScore: 0, gamesPlayed: 0, totalPerfects: 0 };
  const isNewDifficultyBest = result.score > prevDiff.bestScore && result.score > 0;
  const nextDiffBest = Math.max(prevDiff.bestScore, result.score);
  const nextHighest = Math.max(prevStats.highestScore, result.score);

  const nextEntry = {
    id: result.runId || 'run_' + Date.now(),
    difficulty: diff,
    score: result.score,
    blocksPlaced: result.blocksPlaced,
    perfects: result.perfects,
    isNewBest: isNewDifficultyBest,
    playedAt: new Date().toISOString(),
  };

  return {
    totalGamesPlayed: prevStats.totalGamesPlayed + 1,
    highestScore: nextHighest,
    totalPerfectPlacements: prevStats.totalPerfectPlacements + result.perfects,
    lastPlayedDifficulty: diff,
    byDifficulty: {
      ...prevStats.byDifficulty,
      [diff]: {
        bestScore: nextDiffBest,
        gamesPlayed: prevDiff.gamesPlayed + 1,
        totalPerfects: prevDiff.totalPerfects + result.perfects,
      },
    },
    recentGames: [nextEntry, ...prevStats.recentGames].slice(0, 8),
  };
}

function getPerformanceMessage(score, isNewBest, difficultyKey) {
  const diffLabel = DIFFICULTY_CONFIG[difficultyKey]?.label || 'Medium';
  if (score === 0) {
    return 'Missed the base platform—watch the edges closely and tap cleanly on your next run.';
  }
  if (isNewBest && score >= 15) {
    return 'Outstanding precision! You set a new ' + diffLabel + ' record on the tower.';
  }
  if (isNewBest) {
    return 'New ' + diffLabel + ' personal best! Chain perfect alignments to push even higher.';
  }
  if (score >= 30) {
    return 'Masterful rhythm on ' + diffLabel + ' mode. You built an impressive monument.';
  }
  if (score >= 15) {
    return 'Strong architectural control. A few more perfect drops will break your record.';
  }
  if (score >= 6) {
    return 'Steady start—track the leading edge to preserve your platform width.';
  }
  return 'Quick warm-up run. Land squarely within tolerance for +2 Perfect bonus points.';
}

function formatShortDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recent';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Recent';
  }
}

/* ============================================================================
 * 3. SOUND & VIBRATION CONTROLLER (soundEffects.js)
 * Zero-dependency Web Audio synthesizer + safe Vibration API wrapper.
 * ========================================================================== */
class SoundAndHaptics {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.hapticsEnabled = true;
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = Boolean(enabled);
  }

  setHapticsEnabled(enabled) {
    this.hapticsEnabled = Boolean(enabled);
  }

  ensureAudioContext() {
    if (!this.soundEnabled) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  triggerHaptic(pattern) {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported device vibration errors
    }
  }

  playPlace(level = 0) {
    this.triggerHaptic(12);
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const semitoneOffset = Math.min(level, 16);
      const freq = 220 * Math.pow(2, semitoneOffset / 24);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.09);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Audio errors must never interrupt gameplay
    }
  }

  playPerfect(streak = 1) {
    this.triggerHaptic([14, 26, 20]);
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const baseFreq = 440 * Math.pow(2, Math.min(streak - 1, 12) / 12);

      [baseFreq, baseFreq * 1.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.045;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.13, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.23);
      });
    } catch {
      // Audio errors must never interrupt gameplay
    }
  }

  playGameOver() {
    this.triggerHaptic([35, 40, 65]);
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(82, now + 0.34);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    } catch {
      // Audio errors must never interrupt gameplay
    }
  }
}

/* ============================================================================
 * 4. STACK TOWER GAME ENGINE (gameEngine.js)
 * Pure JS HTML5 Canvas engine decoupled from React render cycles.
 * Supports 3 genuine difficulty modes and serializable run state.
 * ========================================================================== */
class StackTowerEngine {
  constructor({ onStateChange, onGameComplete, soundController }) {
    this.onStateChange = onStateChange;
    this.onGameComplete = onGameComplete;
    this.sound = soundController;

    this.canvas = null;
    this.ctx = null;
    this.rafId = null;
    this.restartTimeoutId = null;
    this.lastFrameTime = 0;
    this.lastDropTime = 0;

    // Run metadata
    this.runId = 'run_' + Date.now();
    this.hasReportedCompletion = false;
    this.difficultyKey = 'medium';
    this.gameState = GAME_STATES.READY;
    this.score = 0;
    this.bestScoreForDifficulty = 0;
    this.isNewBest = false;
    this.perfectStreak = 0;
    this.perfectsThisRun = 0;
    this.lastPlacementStatus = null;

    // World entities
    this.stack = [];
    this.activeBlock = null;
    this.debris = [];
    this.ripples = [];
    this.floatingTexts = [];
    this.cameraY = 0;
    this.targetCameraY = 0;

    this.resetWorld('medium', 0, GAME_STATES.READY);
    this.loop = this.loop.bind(this);
  }

  getDifficultyConfig() {
    return DIFFICULTY_CONFIG[this.difficultyKey] || DIFFICULTY_CONFIG.medium;
  }

  attachCanvas(canvas) {
    this.canvas = canvas;
    if (!canvas) return false;
    try {
      this.ctx = canvas.getContext('2d', { alpha: false });
      if (!this.ctx) return false;
      this.resizeCanvas();
      this.ensureLoopRunning();
      return true;
    } catch {
      return false;
    }
  }

  detachCanvas() {
    this.stopLoop();
    if (this.restartTimeoutId) {
      clearTimeout(this.restartTimeoutId);
      this.restartTimeoutId = null;
    }
    this.canvas = null;
    this.ctx = null;
  }

  resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetWidth = Math.round(rect.width * dpr);
    const targetHeight = Math.round(rect.height * dpr);

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    const scaleX = targetWidth / GAME_CONFIG.LOGICAL_WIDTH;
    const scaleY = targetHeight / GAME_CONFIG.LOGICAL_HEIGHT;
    this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    this.render();
  }

  getBlockColor(level) {
    if (level === 0) return GAME_CONFIG.COLORS.foundation;
    const tones = GAME_CONFIG.COLORS.blockTones;
    return tones[(level - 1) % tones.length];
  }

  computeSpeedForLevel(level) {
    const diff = this.getDifficultyConfig();
    const raw = diff.initialSpeed + level * diff.speedIncrement;
    return Math.min(raw, diff.maxSpeed);
  }

  resetWorld(difficultyKey, bestScoreForDifficulty, initialState = GAME_STATES.READY) {
    this.difficultyKey = isValidDifficulty(difficultyKey) ? difficultyKey : 'medium';
    const diff = this.getDifficultyConfig();
    const startX = (GAME_CONFIG.LOGICAL_WIDTH - diff.initialBlockWidth) / 2;

    this.runId = 'run_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    this.hasReportedCompletion = false;
    this.score = 0;
    this.bestScoreForDifficulty = safeNonNegativeInt(bestScoreForDifficulty, 0);
    this.isNewBest = false;
    this.perfectStreak = 0;
    this.perfectsThisRun = 0;
    this.lastPlacementStatus = null;

    this.stack = [
      {
        x: startX,
        y: GAME_CONFIG.BASE_BLOCK_Y,
        width: diff.initialBlockWidth,
        height: GAME_CONFIG.BLOCK_HEIGHT,
        color: this.getBlockColor(0),
        level: 0,
      },
    ];

    this.debris = [];
    this.ripples = [];
    this.floatingTexts = [];
    this.cameraY = 0;
    this.targetCameraY = 0;

    this.spawnNextBlock(1, diff.initialBlockWidth, startX);
    this.setGameState(initialState);
    this.render();
    this.ensureLoopRunning();
  }

  /**
   * Restores a previously paused/saved run without losing score, tower, or active block position.
   */
  restoreRun(savedRun, bestScoreForDifficulty) {
    if (!savedRun) return false;
    this.difficultyKey = isValidDifficulty(savedRun.difficulty) ? savedRun.difficulty : 'medium';
    this.runId = savedRun.runId || 'run_' + Date.now();
    this.hasReportedCompletion = false;
    this.score = safeNonNegativeInt(savedRun.score, 0);
    this.bestScoreForDifficulty = Math.max(
      safeNonNegativeInt(bestScoreForDifficulty, 0),
      this.score
    );
    this.isNewBest = Boolean(savedRun.isNewBest);
    this.perfectsThisRun = safeNonNegativeInt(savedRun.perfectsThisRun, 0);
    this.perfectStreak = safeNonNegativeInt(savedRun.perfectStreak, 0);
    this.lastPlacementStatus = null;

    this.stack = savedRun.stack.map((b) => ({ ...b }));
    this.activeBlock = { ...savedRun.activeBlock };
    this.debris = [];
    this.ripples = [];
    this.floatingTexts = [];
    this.cameraY = savedRun.cameraY || 0;
    this.targetCameraY = savedRun.targetCameraY || 0;

    // Require explicit Resume when restoring a saved run
    this.setGameState(GAME_STATES.PAUSED);
    this.render();
    return true;
  }

  exportRunState() {
    if (
      (this.gameState !== GAME_STATES.PLAYING && this.gameState !== GAME_STATES.PAUSED) ||
      !this.activeBlock ||
      this.stack.length === 0
    ) {
      return null;
    }

    return {
      runId: this.runId,
      difficulty: this.difficultyKey,
      score: this.score,
      perfectsThisRun: this.perfectsThisRun,
      perfectStreak: this.perfectStreak,
      isNewBest: this.isNewBest,
      cameraY: this.cameraY,
      targetCameraY: this.targetCameraY,
      stack: this.stack.map((b) => ({ ...b })),
      activeBlock: { ...this.activeBlock },
      savedAt: new Date().toISOString(),
    };
  }

  spawnNextBlock(level, width, referenceX) {
    const minX = GAME_CONFIG.PLAYFIELD_MARGIN;
    const maxX = GAME_CONFIG.LOGICAL_WIDTH - GAME_CONFIG.PLAYFIELD_MARGIN - width;
    const fromLeft = level % 2 === 1;
    const startX = fromLeft ? minX : Math.max(minX, maxX);
    const direction = fromLeft ? 1 : -1;
    const y = GAME_CONFIG.BASE_BLOCK_Y - level * GAME_CONFIG.BLOCK_HEIGHT;

    this.activeBlock = {
      x: startX,
      y,
      width,
      height: GAME_CONFIG.BLOCK_HEIGHT,
      direction,
      speed: this.computeSpeedForLevel(level),
      color: this.getBlockColor(level),
      level,
      referenceX,
    };

    const desiredCamera = Math.max(0, GAME_CONFIG.TARGET_ACTIVE_Y - y);
    this.targetCameraY = desiredCamera;
  }

  setGameState(nextState) {
    this.gameState = nextState;
    this.emitSnapshot();
  }

  emitSnapshot() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange({
        runId: this.runId,
        difficulty: this.difficultyKey,
        gameState: this.gameState,
        score: this.score,
        bestScore: Math.max(this.bestScoreForDifficulty, this.score),
        isNewBest: this.isNewBest,
        perfectStreak: this.perfectStreak,
        perfectsThisRun: this.perfectsThisRun,
        lastPlacementStatus: this.lastPlacementStatus,
        blocksPlaced: Math.max(0, this.stack.length - 1),
      });
    }
  }

  startNewGame(difficultyKey, bestScoreForDifficulty) {
    this.sound.ensureAudioContext();
    this.resetWorld(difficultyKey, bestScoreForDifficulty, GAME_STATES.PLAYING);
    this.lastDropTime = performance.now();
  }

  startIfReady() {
    this.sound.ensureAudioContext();
    if (this.gameState === GAME_STATES.READY) {
      this.setGameState(GAME_STATES.PLAYING);
      this.lastDropTime = performance.now();
      this.ensureLoopRunning();
    } else if (this.gameState === GAME_STATES.PAUSED) {
      this.resumeGame();
    }
  }

  pauseGame() {
    if (this.gameState === GAME_STATES.PLAYING) {
      this.setGameState(GAME_STATES.PAUSED);
      this.render();
      this.stopLoop(); // Conserves mobile battery while paused
    }
  }

  resumeGame() {
    if (this.gameState === GAME_STATES.PAUSED) {
      this.sound.ensureAudioContext();
      this.lastFrameTime = performance.now();
      this.lastDropTime = performance.now();
      this.setGameState(GAME_STATES.PLAYING);
      this.ensureLoopRunning();
    }
  }

  restartGame(bestScoreForDifficulty) {
    if (this.gameState === GAME_STATES.RESTARTING) return;
    this.sound.ensureAudioContext();

    if (this.restartTimeoutId) {
      clearTimeout(this.restartTimeoutId);
    }

    const currentDiff = this.difficultyKey;
    this.setGameState(GAME_STATES.RESTARTING);
    this.restartTimeoutId = setTimeout(() => {
      this.restartTimeoutId = null;
      this.resetWorld(currentDiff, bestScoreForDifficulty, GAME_STATES.PLAYING);
      this.lastDropTime = performance.now();
    }, GAME_CONFIG.RESTART_TRANSITION_MS);
  }

  /**
   * Core Stack Tower Drop & Exact Overlap Calculation:
   * overlap = min(P + Wp, M + Wm) - max(P, M)
   */
  dropBlock() {
    if (this.gameState !== GAME_STATES.PLAYING || !this.activeBlock) return false;

    const now = performance.now();
    if (now - this.lastDropTime < GAME_CONFIG.MIN_DROP_INTERVAL_MS) {
      return false;
    }
    this.lastDropTime = now;

    const diff = this.getDifficultyConfig();
    const prev = this.stack[this.stack.length - 1];
    const curr = this.activeBlock;

    const P = prev.x;
    const Wp = prev.width;
    const M = curr.x;
    const Wm = curr.width;

    const overlapLeft = Math.max(P, M);
    const overlapRight = Math.min(P + Wp, M + Wm);
    const overlapWidth = overlapRight - overlapLeft;

    // Complete miss or remaining slice below difficulty minimum playable width
    if (overlapWidth <= 0 || overlapWidth < diff.minBlockWidth) {
      this.debris.push({
        x: M,
        y: curr.y,
        width: Wm,
        height: curr.height,
        color: curr.color,
        vx: curr.direction * 55,
        vy: 40,
        rotation: 0,
        vRot: curr.direction * 1.4,
      });
      this.activeBlock = null;
      this.sound.playGameOver();
      this.setGameState(GAME_STATES.GAME_OVER);

      // Report completed game exactly once
      if (!this.hasReportedCompletion) {
        this.hasReportedCompletion = true;
        if (typeof this.onGameComplete === 'function') {
          this.onGameComplete({
            runId: this.runId,
            difficulty: this.difficultyKey,
            score: this.score,
            blocksPlaced: Math.max(0, this.stack.length - 1),
            perfects: this.perfectsThisRun,
            isNewBest: this.isNewBest,
          });
        }
      }
      return true;
    }

    // Perfect alignment check relative to current block width & difficulty tolerance
    const deltaX = Math.abs(M - P);
    const allowedTolerance = Math.max(
      Wm * diff.perfectToleranceRatio,
      diff.minPerfectTolerancePx
    );
    const isPerfect = deltaX <= allowedTolerance;

    let placedX = overlapLeft;
    let placedWidth = overlapWidth;

    if (isPerfect) {
      // Snap cleanly to previous block so visibly misaligned blocks never get bonus
      placedX = P;
      placedWidth = Wp;
      this.perfectStreak += 1;
      this.perfectsThisRun += 1;

      const earned = GAME_CONFIG.POINTS_PER_BLOCK + GAME_CONFIG.PERFECT_BONUS_POINTS;
      this.score += earned;
      this.lastPlacementStatus = {
        type: 'PERFECT',
        bonus: GAME_CONFIG.PERFECT_BONUS_POINTS,
        streak: this.perfectStreak,
        id: now,
      };

      this.ripples.push({
        x: placedX,
        y: curr.y,
        width: placedWidth,
        height: curr.height,
        alpha: 0.9,
        expand: 0,
      });

      this.floatingTexts.push({
        x: placedX + placedWidth / 2,
        y: curr.y - 8,
        text: 'PERFECT +' + earned,
        color: GAME_CONFIG.COLORS.vermilion,
        alpha: 1,
        vy: -42,
      });

      this.sound.playPerfect(this.perfectStreak);
    } else {
      // Slice non-overlapping portion and animate it falling away
      this.perfectStreak = 0;
      const earned = GAME_CONFIG.POINTS_PER_BLOCK;
      this.score += earned;
      this.lastPlacementStatus = {
        type: 'GOOD',
        bonus: 0,
        streak: 0,
        id: now,
      };

      const overhangWidth = Wm - overlapWidth;
      if (overhangWidth > 0.5) {
        const fellLeft = M < P;
        const debrisX = fellLeft ? M : overlapRight;
        this.debris.push({
          x: debrisX,
          y: curr.y,
          width: overhangWidth,
          height: curr.height,
          color: curr.color,
          vx: fellLeft ? -75 : 75,
          vy: 20,
          rotation: 0,
          vRot: fellLeft ? -1.8 : 1.8,
        });
      }

      this.floatingTexts.push({
        x: placedX + placedWidth / 2,
        y: curr.y - 8,
        text: '+' + earned,
        color: GAME_CONFIG.COLORS.ink,
        alpha: 0.95,
        vy: -34,
      });

      this.sound.playPlace(this.stack.length);
    }

    this.stack.push({
      x: placedX,
      y: curr.y,
      width: placedWidth,
      height: curr.height,
      color: curr.color,
      level: curr.level,
    });

    if (this.score > this.bestScoreForDifficulty) {
      this.bestScoreForDifficulty = this.score;
      this.isNewBest = true;
    }

    this.spawnNextBlock(curr.level + 1, placedWidth, placedX);
    this.emitSnapshot();
    return true;
  }

  ensureLoopRunning() {
    if (this.rafId !== null || !this.canvas) return;
    if (this.gameState === GAME_STATES.PAUSED) return;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  loop(timestamp) {
    const rawDt = (timestamp - this.lastFrameTime) / 1000;
    this.lastFrameTime = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.MAX_DELTA_TIME);

    this.update(dt);
    this.render();

    // Stop loop automatically when idle on Game Over after debris finishes falling
    const hasParticles =
      this.debris.length > 0 || this.ripples.length > 0 || this.floatingTexts.length > 0;
    if (
      this.gameState === GAME_STATES.PAUSED ||
      (this.gameState === GAME_STATES.GAME_OVER && !hasParticles)
    ) {
      this.rafId = null;
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  }

  update(dt) {
    if (this.gameState === GAME_STATES.PAUSED) return;

    const camDiff = this.targetCameraY - this.cameraY;
    if (Math.abs(camDiff) > 0.1) {
      this.cameraY += camDiff * Math.min(1, dt * GAME_CONFIG.CAMERA_LERP_SPEED);
    } else {
      this.cameraY = this.targetCameraY;
    }

    if (
      this.activeBlock &&
      (this.gameState === GAME_STATES.PLAYING || this.gameState === GAME_STATES.READY)
    ) {
      const speedFactor = this.gameState === GAME_STATES.READY ? 0.5 : 1;
      const minX = GAME_CONFIG.PLAYFIELD_MARGIN;
      const maxX =
        GAME_CONFIG.LOGICAL_WIDTH - GAME_CONFIG.PLAYFIELD_MARGIN - this.activeBlock.width;

      this.activeBlock.x += this.activeBlock.direction * this.activeBlock.speed * speedFactor * dt;

      if (this.activeBlock.x >= maxX) {
        this.activeBlock.x = maxX;
        this.activeBlock.direction = -1;
      } else if (this.activeBlock.x <= minX) {
        this.activeBlock.x = minX;
        this.activeBlock.direction = 1;
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i -= 1) {
      const item = this.debris[i];
      item.vy += GAME_CONFIG.GRAVITY * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.rotation += item.vRot * dt;

      if (item.y + this.cameraY > GAME_CONFIG.LOGICAL_HEIGHT + 120) {
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i];
      r.expand += 28 * dt;
      r.alpha -= 2.2 * dt;
      if (r.alpha <= 0) this.ripples.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.alpha -= 1.35 * dt;
      if (ft.alpha <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  render() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const W = GAME_CONFIG.LOGICAL_WIDTH;
    const H = GAME_CONFIG.LOGICAL_HEIGHT;

    ctx.fillStyle = GAME_CONFIG.COLORS.canvasBg;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid
    const gridSize = 35;
    const offsetY = this.cameraY % gridSize;
    ctx.strokeStyle = GAME_CONFIG.COLORS.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridSize; x < W; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = offsetY; y < H; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Playfield horizontal boundaries
    ctx.strokeStyle = '#D8D4C9';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(GAME_CONFIG.PLAYFIELD_MARGIN, 0);
    ctx.lineTo(GAME_CONFIG.PLAYFIELD_MARGIN, H);
    ctx.moveTo(W - GAME_CONFIG.PLAYFIELD_MARGIN, 0);
    ctx.lineTo(W - GAME_CONFIG.PLAYFIELD_MARGIN, H);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.translate(0, this.cameraY);

    // Foundation pedestal
    if (this.stack.length > 0) {
      const base = this.stack[0];
      const pedestalTop = base.y + base.height;
      if (pedestalTop + this.cameraY < H + 40) {
        ctx.fillStyle = '#EFECE4';
        ctx.fillRect(base.x, pedestalTop, base.width, 160);
        ctx.strokeStyle = GAME_CONFIG.COLORS.ink;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(base.x, pedestalTop, base.width, 160);

        ctx.strokeStyle = '#D8D4C9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let hx = base.x + 14; hx < base.x + base.width; hx += 18) {
          ctx.moveTo(hx, pedestalTop);
          ctx.lineTo(hx - 14, pedestalTop + 22);
        }
        ctx.stroke();
      }
    }

    // Visible tower tiers only
    for (let i = 0; i < this.stack.length; i += 1) {
      const block = this.stack[i];
      const screenY = block.y + this.cameraY;
      if (screenY > H + 40 || screenY + block.height < -40) continue;
      this.drawBlock(ctx, block.x, block.y, block.width, block.height, block.color, i === 0);
    }

    // Alignment guide lines
    if (this.activeBlock && this.stack.length > 0) {
      const topBlock = this.stack[this.stack.length - 1];
      ctx.strokeStyle = 'rgba(24, 24, 22, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(topBlock.x, this.activeBlock.y - 10);
      ctx.lineTo(topBlock.x, topBlock.y);
      ctx.moveTo(topBlock.x + topBlock.width, this.activeBlock.y - 10);
      ctx.lineTo(topBlock.x + topBlock.width, topBlock.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active moving block
    if (this.activeBlock) {
      this.drawBlock(
        ctx,
        this.activeBlock.x,
        this.activeBlock.y,
        this.activeBlock.width,
        this.activeBlock.height,
        this.activeBlock.color,
        false
      );
    }

    // Perfect alignment ripples
    for (let i = 0; i < this.ripples.length; i += 1) {
      const r = this.ripples[i];
      ctx.save();
      ctx.strokeStyle = 'rgba(217, 78, 40, ' + Math.max(0, r.alpha) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        r.x - r.expand / 2,
        r.y - r.expand / 2,
        r.width + r.expand,
        r.height + r.expand
      );
      ctx.restore();
    }

    // Falling trimmed overhangs
    for (let i = 0; i < this.debris.length; i += 1) {
      const d = this.debris[i];
      ctx.save();
      ctx.translate(d.x + d.width / 2, d.y + d.height / 2);
      ctx.rotate(d.rotation);
      this.drawBlock(ctx, -d.width / 2, -d.height / 2, d.width, d.height, d.color, false);
      ctx.restore();
    }

    // Floating score popups
    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      const ft = this.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    // Minimal level & mode telemetry inside canvas margin
    const diffLabel = this.getDifficultyConfig().label.toUpperCase();
    ctx.fillStyle = GAME_CONFIG.COLORS.mutedText;
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LVL ' + Math.max(0, this.stack.length - 1), 22, 22);
    ctx.textAlign = 'right';
    ctx.fillText(diffLabel, W - 22, 22);
  }

  drawBlock(ctx, x, y, width, height, fillColor, isFoundation) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y, width, height);

    ctx.fillStyle = isFoundation ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, width, 4);

    ctx.strokeStyle = GAME_CONFIG.COLORS.ink;
    ctx.lineWidth = 1.75;
    ctx.strokeRect(x, y, width, height);
  }
}

/* ============================================================================
 * 5. DEDICATED GAME MODE INTERFACE (GameModeOverlay.jsx)
 * Distraction-free full-viewport interface with Difficulty Picker,
 * Fullscreen API + fallback, Dedicated Control Bar, and Pause/Restart safety.
 * ========================================================================== */
function getActiveFullscreenElement() {
  if (typeof document === 'undefined') return null;
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement ||
    null
  );
}

function GameModeOverlay({
  isOpen,
  initialModeView,
  playerData,
  soundController,
  onSelectDifficulty,
  onToggleSound,
  onToggleHaptics,
  onSaveRun,
  onClearSavedRun,
  onGameComplete,
  onOpenProfile,
  onExitGameMode,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const completedRunsRef = useRef(new Set());

  const [modeView, setModeView] = useState(initialModeView || 'select'); // 'select' | 'play'
  const [selectedDiff, setSelectedDiff] = useState(playerData.preferences.difficulty || 'medium');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState('');
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [canvasError, setCanvasError] = useState(false);

  const [snapshot, setSnapshot] = useState(() => ({
    runId: '',
    difficulty: playerData.preferences.difficulty || 'medium',
    gameState: GAME_STATES.READY,
    score: 0,
    bestScore:
      playerData.stats.byDifficulty[playerData.preferences.difficulty || 'medium']?.bestScore || 0,
    isNewBest: false,
    perfectStreak: 0,
    perfectsThisRun: 0,
    lastPlacementStatus: null,
    blocksPlaced: 0,
  }));

  // Keep latest callbacks accessible without recreating the game engine
  const callbacksRef = useRef({ onGameComplete, onSaveRun, onClearSavedRun });
  callbacksRef.current = { onGameComplete, onSaveRun, onClearSavedRun };

  if (!engineRef.current) {
    engineRef.current = new StackTowerEngine({
      onStateChange: setSnapshot,
      onGameComplete: (result) => {
        if (completedRunsRef.current.has(result.runId)) return;
        completedRunsRef.current.add(result.runId);
        callbacksRef.current.onClearSavedRun();
        callbacksRef.current.onGameComplete(result);
      },
      soundController,
    });
  }

  // Sync view & lock background body scrolling when Game Mode opens/closes
  useEffect(() => {
    if (!isOpen) return undefined;

    setSelectedDiff(playerData.preferences.difficulty || 'medium');
    setModeView(initialModeView || 'select');
    setConfirmRestartOpen(false);
    setFullscreenNotice('');

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, initialModeView]);

  // Attach/detach canvas whenever active play stage is mounted
  useEffect(() => {
    if (!isOpen || modeView !== 'play') return undefined;

    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return undefined;

    const ok = engine.attachCanvas(canvas);
    if (!ok) {
      setCanvasError(true);
      return undefined;
    }
    setCanvasError(false);

    const handleResize = () => {
      engine.resizeCanvas();
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      engine.detachCanvas();
    };
  }, [isOpen, modeView]);

  // Sync real browser fullscreen state via fullscreenchange events (never resets game!)
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleFullscreenChange = () => {
      const active = Boolean(getActiveFullscreenElement());
      setIsFullscreen(active);
      // Resize canvas smoothly without touching game state
      requestAnimationFrame(() => {
        engineRef.current?.resizeCanvas();
      });
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, [isOpen]);

  // Automatic Pause on tab hidden, window blur/app switch, or page unload persistence
  useEffect(() => {
    if (!isOpen || modeView !== 'play') return undefined;

    const persistAndPause = () => {
      const engine = engineRef.current;
      if (!engine) return;
      if (engine.gameState === GAME_STATES.PLAYING) {
        engine.pauseGame();
      }
      const exported = engine.exportRunState();
      if (exported) {
        callbacksRef.current.onSaveRun(exported);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        persistAndPause();
      }
    };

    const handleBeforeUnload = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const exported = engine.exportRunState();
      if (exported) {
        callbacksRef.current.onSaveRun(exported);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', persistAndPause);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', persistAndPause);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isOpen, modeView]);

  // Desktop keyboard controls inside Game Mode (Spacebar to drop, P to pause/resume)
  useEffect(() => {
    if (!isOpen || modeView !== 'play') return undefined;

    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const engine = engineRef.current;
      if (!engine) return;

      if (confirmRestartOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setConfirmRestartOpen(false);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (engine.gameState === GAME_STATES.PLAYING) {
          engine.dropBlock();
        } else if (engine.gameState === GAME_STATES.READY) {
          engine.startIfReady();
        }
      } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
        e.preventDefault();
        if (engine.gameState === GAME_STATES.PLAYING) {
          engine.pauseGame();
          const exported = engine.exportRunState();
          if (exported) callbacksRef.current.onSaveRun(exported);
        } else if (engine.gameState === GAME_STATES.PAUSED) {
          engine.resumeGame();
        }
      } else if (e.key === 'Escape' && !e.repeat) {
        // If browser fullscreen is active, let the browser exit fullscreen naturally
        // without resetting or altering game state.
        if (!getActiveFullscreenElement() && engine.gameState === GAME_STATES.PLAYING) {
          engine.pauseGame();
          const exported = engine.exportRunState();
          if (exported) callbacksRef.current.onSaveRun(exported);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, modeView, confirmRestartOpen]);

  // Start a new run in the chosen difficulty
  const handleLaunchDifficulty = (diffKey) => {
    const validDiff = isValidDifficulty(diffKey) ? diffKey : 'medium';
    setSelectedDiff(validDiff);
    onSelectDifficulty(validDiff);
    onClearSavedRun();
    setConfirmRestartOpen(false);

    const bestForDiff = playerData.stats.byDifficulty[validDiff]?.bestScore || 0;
    setModeView('play');

    // Start immediately after canvas mounts on next frame
    requestAnimationFrame(() => {
      engineRef.current?.startNewGame(validDiff, bestForDiff);
    });
  };

  // Resume a previously saved paused run
  const handleResumeSavedRun = () => {
    const saved = playerData.savedRun;
    if (!saved) return;
    setSelectedDiff(saved.difficulty);
    onSelectDifficulty(saved.difficulty);
    setConfirmRestartOpen(false);

    const bestForDiff = playerData.stats.byDifficulty[saved.difficulty]?.bestScore || 0;
    setModeView('play');

    requestAnimationFrame(() => {
      engineRef.current?.restoreRun(saved, bestForDiff);
    });
  };

  // Handle Enter / Exit Fullscreen safely via direct user interaction
  const handleToggleFullscreen = async () => {
    setFullscreenNotice('');
    const currentFs = getActiveFullscreenElement();

    if (currentFs) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        }
      } catch {
        setFullscreenNotice('Could not exit browser fullscreen automatically. Use your browser control or Escape key.');
      }
      return;
    }

    const target = containerRef.current;
    const requestFn =
      target?.requestFullscreen ||
      target?.webkitRequestFullscreen ||
      target?.mozRequestFullScreen ||
      target?.msRequestFullscreen;

    if (!requestFn) {
      setFullscreenNotice(
        'Browser fullscreen is not supported on this device or browser. Playing in Expanded Game Mode.'
      );
      return;
    }

    try {
      await requestFn.call(target);
    } catch {
      setFullscreenNotice(
        'Fullscreen request was unavailable or declined. Continuing cleanly in Expanded Game Mode.'
      );
    }
  };

  // Pause active run & save state
  const handlePauseClick = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.pauseGame();
    const exported = engine.exportRunState();
    if (exported) onSaveRun(exported);
  };

  // Resume paused run
  const handleResumeClick = () => {
    setConfirmRestartOpen(false);
    engineRef.current?.resumeGame();
  };

  // Request restart (requires confirmation if a run is actively in progress)
  const handleRestartButtonClick = () => {
    const engine = engineRef.current;
    if (!engine) return;

    if (engine.gameState === GAME_STATES.PLAYING || engine.gameState === GAME_STATES.PAUSED) {
      if (engine.gameState === GAME_STATES.PLAYING) {
        engine.pauseGame();
        const exported = engine.exportRunState();
        if (exported) onSaveRun(exported);
      }
      setConfirmRestartOpen(true);
    } else {
      confirmAndExecuteRestart();
    }
  };

  const confirmAndExecuteRestart = () => {
    setConfirmRestartOpen(false);
    onClearSavedRun();
    const bestForDiff = playerData.stats.byDifficulty[snapshot.difficulty]?.bestScore || 0;
    engineRef.current?.restartGame(bestForDiff);
  };

  // Return to Difficulty Menu (auto-pauses & saves active run)
  const handleReturnToDifficultyMenu = () => {
    const engine = engineRef.current;
    if (engine && modeView === 'play') {
      if (engine.gameState === GAME_STATES.PLAYING) {
        engine.pauseGame();
      }
      const exported = engine.exportRunState();
      if (exported) onSaveRun(exported);
    }
    setConfirmRestartOpen(false);
    setModeView('select');
  };

  // Exit Game Mode cleanly -> pause, save unfinished run, exit fullscreen if active, return to homepage
  const handleExitGame = async () => {
    const engine = engineRef.current;
    if (engine && modeView === 'play') {
      if (engine.gameState === GAME_STATES.PLAYING) {
        engine.pauseGame();
      }
      const exported = engine.exportRunState();
      if (exported) {
        onSaveRun(exported);
      }
    }

    if (getActiveFullscreenElement()) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        }
      } catch {
        // Ignore fullscreen exit errors
      }
    }

    setConfirmRestartOpen(false);
    onExitGameMode();
  };

  // Unified Pointer Event on Canvas ONLY (control buttons can never trigger drops)
  const handleCanvasPointerDown = useCallback(
    (e) => {
      if (confirmRestartOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const engine = engineRef.current;
      if (!engine) return;

      if (engine.gameState === GAME_STATES.PLAYING) {
        e.preventDefault();
        engine.dropBlock();
      }
    },
    [confirmRestartOpen]
  );

  if (!isOpen) return null;

  const activeDiffConfig = DIFFICULTY_CONFIG[snapshot.difficulty] || DIFFICULTY_CONFIG.medium;
  const statusInfo = STATUS_META[snapshot.gameState] || STATUS_META[GAME_STATES.READY];
  const soundEnabled = playerData.preferences.soundEnabled;
  const hapticsEnabled = playerData.preferences.hapticsEnabled;
  const playerDisplayName =
    playerData.profile.mode === 'nickname' && playerData.profile.nickname
      ? playerData.profile.nickname
      : 'Guest';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="PLAYFIELD Stack Tower Game Mode"
      className="fixed inset-0 z-50 flex flex-col bg-[#F7F5F0] text-[#181816] overflow-hidden overscroll-contain"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Top Game Mode Header Bar */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 border-b border-[#D8D4C9] bg-[#EFECE4]">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="small" />
          <span className="hidden sm:inline text-[#C8C3B6]">/</span>
          <span className="hidden sm:inline text-xs font-mono uppercase tracking-wider font-semibold text-[#181816]">
            Game Mode
          </span>
          {modeView === 'play' && (
            <span
              className={
                'px-2 py-0.5 text-[11px] font-mono font-bold uppercase border ' +
                activeDiffConfig.badgeColor
              }
            >
              {activeDiffConfig.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (modeView === 'play' && engineRef.current?.gameState === GAME_STATES.PLAYING) {
                handlePauseClick();
              }
              onOpenProfile();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono bg-[#FFFFFF] text-[#181816] border border-[#C8C3B6] hover:border-[#181816] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            aria-label="Open player profile"
          >
            <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="max-w-[84px] truncate">{playerDisplayName}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-semibold uppercase bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#181816] hover:text-[#F7F5F0] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Enter Fullscreen</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExitGame}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-semibold uppercase bg-[#181816] text-[#F7F5F0] border border-[#181816] hover:bg-[#D94E28] hover:border-[#D94E28] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Exit Game</span>
          </button>
        </div>
      </header>

      {/* Optional Fullscreen Fallback Notice */}
      {fullscreenNotice && (
        <div
          role="status"
          className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 bg-[#FFF7ED] border-b border-[#E5C9A8] text-xs text-[#6B3B10]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {fullscreenNotice}
          </span>
          <button
            type="button"
            onClick={() => setFullscreenNotice('')}
            aria-label="Dismiss fullscreen notice"
            className="p-1 hover:bg-[#F3E2CE] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* VIEW 1: DIFFICULTY SELECTION MENU */}
      {modeView === 'select' && (
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:py-10">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8D4C9] pb-5">
              <div className="space-y-1.5">
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
                  Stack Tower // Dedicated Game Mode
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#181816]">
                  Choose Difficulty
                </h2>
                <p className="text-sm text-[#57554E]">
                  Each mode adjusts glide speed, block width, acceleration, and alignment tolerance.
                  Personal bests are tracked separately.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#FFFFFF] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Exit Fullscreen
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Enter Fullscreen
                  </>
                )}
              </button>
            </div>

            {/* Resume Paused Run Banner (if an unfinished run exists) */}
            {playerData.savedRun && (
              <div className="border-2 border-[#181816] bg-[#FFFFFF] p-4 sm:p-5 shadow-[4px_4px_0px_#181816] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-[#B8863B]" aria-hidden="true" />
                    <span className="text-xs font-mono uppercase tracking-wider font-bold text-[#181816]">
                      Paused Run Available
                    </span>
                    <span className="text-xs font-mono uppercase px-2 py-0.5 border border-[#C8C3B6] bg-[#F7F5F0]">
                      {DIFFICULTY_CONFIG[playerData.savedRun.difficulty]?.label || 'Medium'}
                    </span>
                  </div>
                  <p className="text-sm text-[#4A4842]">
                    Continue right where you left off — Current Score:{' '}
                    <strong className="font-mono text-[#181816]">{playerData.savedRun.score}</strong>{' '}
                    ({Math.max(0, playerData.savedRun.stack.length - 1)} blocks stacked).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResumeSavedRun}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-mono font-semibold uppercase tracking-wider bg-[#2D5A43] text-[#FFFFFF] border border-[#181816] hover:bg-[#234735] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#181816]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  Resume Run
                </button>
              </div>
            )}

            {/* Three Difficulty Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {DIFFICULTY_KEYS.map((key) => {
                const cfg = DIFFICULTY_CONFIG[key];
                const diffStats = playerData.stats.byDifficulty[key] || {
                  bestScore: 0,
                  gamesPlayed: 0,
                };
                const isSelected = selectedDiff === key;

                return (
                  <div
                    key={key}
                    className={
                      'flex flex-col justify-between border-2 bg-[#FFFFFF] p-5 transition-all ' +
                      (isSelected
                        ? 'border-[#181816] shadow-[5px_5px_0px_#181816]'
                        : 'border-[#D8D4C9] hover:border-[#181816]')
                    }
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={
                            'px-2.5 py-0.5 text-xs font-mono font-bold uppercase border ' +
                            cfg.badgeColor
                          }
                        >
                          {cfg.label}
                        </span>
                        {isSelected && (
                          <span className="text-[11px] font-mono uppercase text-[#2D5A43] font-semibold">
                            Selected
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-[#181816]">{cfg.tagline}</h3>
                      <p className="text-sm text-[#4A4842] leading-relaxed">{cfg.description}</p>

                      {/* Real Gameplay Parameters */}
                      <dl className="pt-3 border-t border-[#E5E1D8] space-y-1.5 text-xs font-mono">
                        <div className="flex justify-between">
                          <dt className="text-[#6E6B62]">Start Speed</dt>
                          <dd className="text-[#181816] font-semibold">{cfg.initialSpeed} px/s</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#6E6B62]">Perfect Window</dt>
                          <dd className="text-[#181816] font-semibold">
                            &le; {(cfg.perfectToleranceRatio * 100).toFixed(1)}%
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#6E6B62]">Personal Best</dt>
                          <dd className="text-[#2D5A43] font-bold">{diffStats.bestScore}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-[#6E6B62]">Completed Runs</dt>
                          <dd className="text-[#181816]">{diffStats.gamesPlayed}</dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleLaunchDifficulty(key)}
                      className={
                        'mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-mono font-semibold uppercase tracking-wider border border-[#181816] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] ' +
                        (isSelected
                          ? 'bg-[#D94E28] text-[#FFFFFF] hover:bg-[#BE3F1C]'
                          : 'bg-[#F7F5F0] text-[#181816] hover:bg-[#181816] hover:text-[#F7F5F0]')
                      }
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      Play {cfg.label}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom Audio & Haptics Quick Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D8D4C9] text-xs font-mono text-[#57554E]">
              <span>Controls: Tap board, Left Click, or press Spacebar to drop.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C8C3B6] bg-[#FFFFFF] text-[#181816] hover:border-[#181816] cursor-pointer"
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  Sound: {soundEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={onToggleHaptics}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C8C3B6] bg-[#FFFFFF] text-[#181816] hover:border-[#181816] cursor-pointer"
                >
                  <Vibrate className="w-3.5 h-3.5" />
                  Vibration: {hapticsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: ACTIVE PLAY STAGE (PORTRAIT-FIRST RESPONSIVE CANVAS + CONTROL BAR) */}
      {modeView === 'play' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Compact Scoreboard Strip */}
          <div className="shrink-0 bg-[#FFFFFF] border-b border-[#D8D4C9]">
            <div className="max-w-3xl mx-auto grid grid-cols-4 divide-x divide-[#D8D4C9]">
              <div className="px-3 py-2 text-center sm:text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E6B62]">Score</p>
                <p
                  aria-live="polite"
                  className="text-lg sm:text-xl font-bold font-mono text-[#181816] leading-tight"
                >
                  {snapshot.score}
                </p>
              </div>

              <div className="px-3 py-2 text-center sm:text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E6B62]">
                  {activeDiffConfig.label} Best
                </p>
                <p className="text-lg sm:text-xl font-bold font-mono text-[#2D5A43] leading-tight">
                  {snapshot.bestScore}
                </p>
              </div>

              <div className="px-3 py-2 text-center sm:text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E6B62]">Status</p>
                <div className="inline-flex items-center gap-1.5 mt-0.5">
                  <span className={'w-2 h-2 ' + statusInfo.dotColor} aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-mono font-semibold text-[#181816]">
                    {statusInfo.label}
                  </span>
                </div>
              </div>

              <div className="px-3 py-2 text-center sm:text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E6B62]">Feedback</p>
                <div className="mt-0.5 truncate">
                  {snapshot.lastPlacementStatus?.type === 'PERFECT' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#D94E28]">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      PERFECT{snapshot.perfectStreak > 1 ? ' ×' + snapshot.perfectStreak : ''}
                    </span>
                  ) : snapshot.lastPlacementStatus?.type === 'GOOD' ? (
                    <span className="text-xs font-mono font-semibold text-[#181816]">PLACED +1</span>
                  ) : (
                    <span className="text-xs font-mono text-[#8A8578]">—</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Center Responsive Portrait-First Canvas Container */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 bg-[#EFECE4]/60 overflow-hidden">
            <div
              className="relative h-full max-w-full border-2 border-[#181816] bg-[#FAF8F4] shadow-[5px_5px_0px_#181816] select-none overflow-hidden"
              style={{
                aspectRatio: '3 / 4',
                width: 'auto',
                maxHeight: '100%',
              }}
            >
              {canvasError ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <p className="text-base font-bold text-[#181816]">Canvas Unavailable</p>
                  <p className="text-sm text-[#57554E]">
                    Unable to initialise HTML5 Canvas on this browser. Please reload or try another
                    browser.
                  </p>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  role="application"
                  aria-label="Stack Tower game board. Tap, left click, or press Spacebar to drop the moving block."
                  className="block w-full h-full cursor-pointer"
                  style={{
                    touchAction: snapshot.gameState === GAME_STATES.PLAYING ? 'none' : 'manipulation',
                  }}
                />
              )}

              {/* OVERLAY: PAUSED */}
              {snapshot.gameState === GAME_STATES.PAUSED && !confirmRestartOpen && (
                <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#181816]/55">
                  <div className="w-full max-w-[280px] border-2 border-[#181816] bg-[#F7F5F0] p-5 shadow-[5px_5px_0px_#181816] text-center space-y-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#6E6B62]">
                        {activeDiffConfig.label} Mode · Paused
                      </p>
                      <h3 className="text-2xl font-bold text-[#181816]">Game Paused</h3>
                      <p className="text-xs font-mono text-[#4A4842]">
                        Score: <strong className="text-[#181816]">{snapshot.score}</strong> · Blocks:{' '}
                        <strong className="text-[#181816]">{snapshot.blocksPlaced}</strong>
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={handleResumeClick}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-mono font-semibold uppercase tracking-wider bg-[#2D5A43] text-[#FFFFFF] border border-[#181816] hover:bg-[#234735] cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={handleReturnToDifficultyMenu}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#EFECE4] cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                        Change Difficulty
                      </button>
                      <button
                        type="button"
                        onClick={handleExitGame}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-mono uppercase text-[#57554E] hover:text-[#181816] cursor-pointer"
                      >
                        Exit to Homepage (Saves Run)
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* OVERLAY: RESTART CONFIRMATION */}
              {confirmRestartOpen && (
                <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#181816]/60">
                  <div className="w-full max-w-[290px] border-2 border-[#181816] bg-[#F7F5F0] p-5 shadow-[5px_5px_0px_#181816] text-center space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D94E28] font-semibold">
                        Confirm Action
                      </p>
                      <h3 className="text-xl font-bold text-[#181816]">Restart Current Run?</h3>
                      <p className="text-xs text-[#4A4842] leading-relaxed">
                        Your current score ({snapshot.score}) will reset to 0 on{' '}
                        <strong>{activeDiffConfig.label}</strong> mode. Saved personal bests and
                        statistics remain untouched.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRestartOpen(false)}
                        className="px-3 py-2.5 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#FFFFFF] text-[#181816] hover:bg-[#EFECE4] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={confirmAndExecuteRestart}
                        className="px-3 py-2.5 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#D94E28] text-[#FFFFFF] hover:bg-[#BE3F1C] cursor-pointer"
                      >
                        Restart
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* OVERLAY: GAME OVER */}
              {snapshot.gameState === GAME_STATES.GAME_OVER && (
                <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#181816]/60">
                  <div className="w-full max-w-[300px] border-2 border-[#181816] bg-[#F7F5F0] p-5 shadow-[6px_6px_0px_#181816] text-center space-y-4">
                    <div className="space-y-1">
                      {snapshot.isNewBest ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#2D5A43] text-[#FFFFFF] text-[11px] font-mono uppercase tracking-wider">
                          <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          New {activeDiffConfig.label} Best
                        </span>
                      ) : (
                        <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D94E28] font-semibold">
                          {activeDiffConfig.label} Mode Complete
                        </p>
                      )}
                      <h3 className="text-2xl font-bold text-[#181816]">Game Over</h3>
                    </div>

                    <div className="grid grid-cols-3 border border-[#181816] bg-[#FFFFFF] divide-x divide-[#D8D4C9]">
                      <div className="p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Score</p>
                        <p className="text-xl font-bold font-mono text-[#181816]">
                          {snapshot.score}
                        </p>
                      </div>
                      <div className="p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Best</p>
                        <p className="text-xl font-bold font-mono text-[#2D5A43]">
                          {snapshot.bestScore}
                        </p>
                      </div>
                      <div className="p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Perfects</p>
                        <p className="text-xl font-bold font-mono text-[#D94E28]">
                          {snapshot.perfectsThisRun}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#4A4842] leading-relaxed">
                      {getPerformanceMessage(snapshot.score, snapshot.isNewBest, snapshot.difficulty)}
                    </p>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={confirmAndExecuteRestart}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-mono font-semibold uppercase tracking-wider bg-[#D94E28] text-[#FFFFFF] border border-[#181816] hover:bg-[#BE3F1C] cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        Play Again ({activeDiffConfig.label})
                      </button>
                      <button
                        type="button"
                        onClick={handleReturnToDifficultyMenu}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#EFECE4] cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                        Change Difficulty
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* OVERLAY: RESTARTING */}
              {snapshot.gameState === GAME_STATES.RESTARTING && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#F7F5F0]/85">
                  <span className="px-4 py-2 border border-[#181816] bg-[#FFFFFF] text-xs font-mono uppercase tracking-wider">
                    Resetting Tower...
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Bottom Control Bar (Outside canvas drop target for complete safety) */}
          <div className="shrink-0 border-t border-[#D8D4C9] bg-[#FFFFFF] px-3 sm:px-5 py-2.5">
            <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {snapshot.gameState === GAME_STATES.PLAYING ? (
                  <button
                    type="button"
                    onClick={handlePauseClick}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold uppercase bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#181816] hover:text-[#F7F5F0] transition-colors cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    Pause
                  </button>
                ) : snapshot.gameState === GAME_STATES.PAUSED ? (
                  <button
                    type="button"
                    onClick={handleResumeClick}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold uppercase bg-[#2D5A43] text-[#FFFFFF] border border-[#181816] hover:bg-[#234735] transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={confirmAndExecuteRestart}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold uppercase bg-[#D94E28] text-[#FFFFFF] border border-[#181816] hover:bg-[#BE3F1C] transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Play Again
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRestartButtonClick}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold uppercase bg-[#F7F5F0] text-[#181816] border border-[#C8C3B6] hover:border-[#181816] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Restart
                </button>

                <button
                  type="button"
                  onClick={handleReturnToDifficultyMenu}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase bg-[#FFFFFF] text-[#4A4842] border border-[#C8C3B6] hover:border-[#181816] hover:text-[#181816] transition-colors cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xs:inline">Modes</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-pressed={soundEnabled}
                  aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'}
                  className={
                    'inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono uppercase border transition-colors cursor-pointer ' +
                    (soundEnabled
                      ? 'bg-[#181816] text-[#F7F5F0] border-[#181816]'
                      : 'bg-[#FFFFFF] text-[#57554E] border-[#C8C3B6] hover:border-[#181816]')
                  }
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleHaptics}
                  aria-pressed={hapticsEnabled}
                  aria-label={hapticsEnabled ? 'Turn vibration off' : 'Turn vibration on'}
                  className={
                    'inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono uppercase border transition-colors cursor-pointer ' +
                    (hapticsEnabled
                      ? 'bg-[#F7F5F0] text-[#181816] border-[#181816]'
                      : 'bg-[#FFFFFF] text-[#8A8578] border-[#C8C3B6] hover:border-[#181816]')
                  }
                >
                  <Vibrate className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{hapticsEnabled ? 'Haptics' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono uppercase bg-[#FFFFFF] text-[#181816] border border-[#C8C3B6] hover:border-[#181816] transition-colors cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span className="hidden md:inline">{isFullscreen ? 'Exit FS' : 'Fullscreen'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 6. PLAYER PROFILE MODAL (PlayerProfile.jsx)
 * Local identity management, per-difficulty bests, preferences, and safe reset.
 * ========================================================================== */
function PlayerProfileModal({
  isOpen,
  onClose,
  playerData,
  storageAvailable,
  onSetNickname,
  onSwitchToGuest,
  onToggleSound,
  onToggleHaptics,
  onOpenCookieSettings,
  onResetProgress,
}) {
  const [nicknameInput, setNicknameInput] = useState(playerData.profile.nickname || '');
  const [saveMessage, setSaveMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    setNicknameInput(playerData.profile.nickname || '');
    setSaveMessage('');
    setConfirmReset(false);

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, playerData.profile.nickname, onClose]);

  if (!isOpen) return null;

  const { profile, preferences, stats } = playerData;
  const isNicknameMode = profile.mode === 'nickname' && Boolean(profile.nickname);

  const handleSaveNickname = (e) => {
    e.preventDefault();
    const cleaned = sanitizeNickname(nicknameInput);
    if (!cleaned) {
      setSaveMessage('Please enter a nickname (1–24 characters), or switch to Guest Mode.');
      return;
    }
    onSetNickname(cleaned);
    setSaveMessage('Saved nickname "' + cleaned + '" locally.');
  };

  const handleConfirmReset = () => {
    onResetProgress();
    setConfirmReset(false);
    setSaveMessage('Local scores, statistics, and saved run have been reset.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#181816]/60 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg border-2 border-[#181816] bg-[#F7F5F0] shadow-[6px_6px_0px_#181816] my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D8D4C9] bg-[#EFECE4]">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-[#181816]" aria-hidden="true" />
            <h2 id="profile-modal-title" className="text-base font-bold text-[#181816]">
              Player Profile
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase border border-[#C8C3B6] bg-[#FFFFFF] text-[#4A4842]">
              {isNicknameMode ? 'Nickname' : 'Guest Mode'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player profile"
            className="p-1.5 border border-[#C8C3B6] bg-[#FFFFFF] hover:border-[#181816] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {!storageAvailable && (
            <div className="p-3 border border-[#D94E28] bg-[#FBF1EE] text-xs text-[#7F2912]">
              Browser storage appears restricted or unavailable. You can still play normally, but
              scores and preferences cannot persist after you close this tab.
            </div>
          )}

          {/* Identity Section */}
          <form onSubmit={handleSaveNickname} className="space-y-3">
            <label
              htmlFor="profile-nickname-input"
              className="block text-xs font-mono uppercase tracking-wider text-[#57554E]"
            >
              Player Nickname (Local Browser Only)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="profile-nickname-input"
                type="text"
                maxLength={24}
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="Enter a nickname (e.g. Suman)"
                className="flex-1 px-3 py-2 text-sm bg-[#FFFFFF] border border-[#181816] text-[#181816] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-mono font-semibold uppercase bg-[#181816] text-[#F7F5F0] border border-[#181816] hover:bg-[#D94E28] hover:border-[#D94E28] transition-colors cursor-pointer"
              >
                Save Name
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#57554E]">
                Active identity:{' '}
                <strong className="text-[#181816]">
                  {isNicknameMode ? profile.nickname : `${profile.guestId} (Guest)`}
                </strong>
              </span>
              {isNicknameMode && (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToGuest();
                    setNicknameInput('');
                    setSaveMessage('Switched to Guest Mode. Saved scores remain intact.');
                  }}
                  className="font-mono underline text-[#57554E] hover:text-[#181816] cursor-pointer"
                >
                  Switch to Guest Mode
                </button>
              )}
            </div>
            {saveMessage && (
              <p role="status" className="text-xs font-mono text-[#2D5A43]">
                {saveMessage}
              </p>
            )}
          </form>

          {/* Saved Statistics Summary */}
          <div className="space-y-2.5 pt-4 border-t border-[#D8D4C9]">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#57554E]">
              Saved Career Summary
            </h3>
            <div className="grid grid-cols-3 border border-[#D8D4C9] bg-[#FFFFFF] divide-x divide-[#D8D4C9]">
              <div className="p-3">
                <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Games</p>
                <p className="text-lg font-bold font-mono text-[#181816]">{stats.totalGamesPlayed}</p>
              </div>
              <div className="p-3">
                <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Highest</p>
                <p className="text-lg font-bold font-mono text-[#2D5A43]">{stats.highestScore}</p>
              </div>
              <div className="p-3">
                <p className="text-[10px] font-mono uppercase text-[#6E6B62]">Perfects</p>
                <p className="text-lg font-bold font-mono text-[#D94E28]">
                  {stats.totalPerfectPlacements}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 border border-[#D8D4C9] bg-[#FAF8F4] divide-x divide-[#D8D4C9] text-xs font-mono">
              <div className="p-2.5">
                <span className="block text-[10px] text-[#6E6B62]">EASY BEST</span>
                <strong className="text-sm text-[#181816]">{stats.byDifficulty.easy.bestScore}</strong>
              </div>
              <div className="p-2.5">
                <span className="block text-[10px] text-[#6E6B62]">MEDIUM BEST</span>
                <strong className="text-sm text-[#181816]">
                  {stats.byDifficulty.medium.bestScore}
                </strong>
              </div>
              <div className="p-2.5">
                <span className="block text-[10px] text-[#6E6B62]">HARD BEST</span>
                <strong className="text-sm text-[#181816]">{stats.byDifficulty.hard.bestScore}</strong>
              </div>
            </div>

            <p className="text-xs font-mono text-[#57554E]">
              Last Played Mode:{' '}
              <strong className="text-[#181816] uppercase">
                {stats.lastPlayedDifficulty
                  ? DIFFICULTY_CONFIG[stats.lastPlayedDifficulty]?.label
                  : 'None yet'}
              </strong>
            </p>
          </div>

          {/* Preferences */}
          <div className="space-y-2.5 pt-4 border-t border-[#D8D4C9]">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#57554E]">
              Preferences & Storage
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleSound}
                className="flex items-center justify-between px-3.5 py-2.5 border border-[#D8D4C9] bg-[#FFFFFF] hover:border-[#181816] text-xs font-mono cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {preferences.soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                  Sound Effects
                </span>
                <strong className={preferences.soundEnabled ? 'text-[#2D5A43]' : 'text-[#8A8578]'}>
                  {preferences.soundEnabled ? 'ON' : 'OFF'}
                </strong>
              </button>

              <button
                type="button"
                onClick={onToggleHaptics}
                className="flex items-center justify-between px-3.5 py-2.5 border border-[#D8D4C9] bg-[#FFFFFF] hover:border-[#181816] text-xs font-mono cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Vibrate className="w-4 h-4" />
                  Vibration
                </span>
                <strong className={preferences.hapticsEnabled ? 'text-[#2D5A43]' : 'text-[#8A8578]'}>
                  {preferences.hapticsEnabled ? 'ON' : 'OFF'}
                </strong>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCookieSettings();
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 border border-[#D8D4C9] bg-[#FFFFFF] hover:border-[#181816] text-xs font-mono cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2D5A43]" />
                Storage & Cookie Preferences
              </span>
              <ChevronRight className="w-4 h-4 text-[#6E6B62]" />
            </button>
          </div>

          {/* Safe Reset Progress Section */}
          <div className="pt-4 border-t border-[#D8D4C9] space-y-2.5">
            {!confirmReset ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[#6E6B62] leading-snug">
                  Data is stored locally in this browser only and is never sent to external servers.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase border border-[#C8C3B6] bg-[#FFFFFF] text-[#7F2912] hover:border-[#D94E28] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Progress
                </button>
              </div>
            ) : (
              <div className="p-3.5 border border-[#D94E28] bg-[#FBF1EE] space-y-3">
                <p className="text-xs text-[#7F2912] font-medium">
                  Reset all local personal bests, statistics, and any paused run? This cannot be
                  undone.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 text-xs font-mono uppercase border border-[#181816] bg-[#FFFFFF] text-[#181816] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="px-3 py-1.5 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#D94E28] text-[#FFFFFF] cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 7. TRANSPARENT COOKIE & STORAGE CONSENT (CookieConsent.jsx)
 * Non-blocking first-visit banner + granular Cookie Settings modal.
 * ========================================================================== */
function CookieConsentBar({ visible, onAcceptAll, onRejectOptional, onOpenSettings }) {
  if (!visible) return null;

  return (
    <aside
      role="region"
      aria-label="Browser Storage and Cookie Consent"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-40 sm:max-w-md border-2 border-[#181816] bg-[#FFFFFF] p-4 sm:p-5 shadow-[5px_5px_0px_#181816]"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#2D5A43] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[#181816]">
            Browser Storage & Consent
          </h2>
        </div>

        <p className="text-xs text-[#4A4842] leading-relaxed">
          PLAYFIELD uses essential local browser storage (<code className="font-mono">localStorage</code>)
          to remember your preferences, save local game progress and statistics, and store this
          consent choice. No advertising trackers or third-party tracking scripts are currently
          used.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onAcceptAll}
            className="flex-1 sm:flex-none px-3.5 py-2 text-[11px] font-mono font-semibold uppercase tracking-wider bg-[#181816] text-[#F7F5F0] border border-[#181816] hover:bg-[#2D5A43] hover:border-[#2D5A43] transition-colors cursor-pointer"
          >
            Accept All
          </button>
          <button
            type="button"
            onClick={onRejectOptional}
            className="flex-1 sm:flex-none px-3.5 py-2 text-[11px] font-mono font-semibold uppercase tracking-wider bg-[#F7F5F0] text-[#181816] border border-[#181816] hover:bg-[#EFECE4] transition-colors cursor-pointer"
          >
            Reject Optional
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full sm:w-auto px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-[#4A4842] border border-[#D8D4C9] hover:border-[#181816] hover:text-[#181816] transition-colors cursor-pointer"
          >
            Cookie Settings
          </button>
        </div>
      </div>
    </aside>
  );
}

function CookieSettingsModal({ isOpen, consent, onClose, onSavePreferences }) {
  const [optionalAnalytics, setOptionalAnalytics] = useState(Boolean(consent?.optionalAnalytics));

  useEffect(() => {
    if (!isOpen) return undefined;
    setOptionalAnalytics(Boolean(consent?.optionalAnalytics));
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, consent, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-settings-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#181816]/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md border-2 border-[#181816] bg-[#F7F5F0] shadow-[6px_6px_0px_#181816]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D8D4C9] bg-[#EFECE4]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2D5A43]" aria-hidden="true" />
            <h2 id="cookie-settings-title" className="text-base font-bold text-[#181816]">
              Storage & Cookie Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close storage settings"
            className="p-1.5 border border-[#C8C3B6] bg-[#FFFFFF] hover:border-[#181816] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#4A4842] leading-relaxed">
            Manage how PLAYFIELD stores data locally in your browser. Consent preferences control
            privacy choices—not website speed or gameplay performance.
          </p>

          {/* Essential Storage */}
          <div className="p-4 border border-[#D8D4C9] bg-[#FFFFFF] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#181816]">Essential Browser Storage</span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-[#EFF5F1] text-[#2D5A43] border border-[#2D5A43]">
                Always Active
              </span>
            </div>
            <p className="text-xs text-[#57554E] leading-relaxed">
              Uses browser <code className="font-mono">localStorage</code> to save your nickname or
              guest profile, difficulty preference, personal best scores, paused runs, sound/haptics
              toggles, and your consent choice. Never leaves your device.
            </p>
          </div>

          {/* Optional Analytics / Tracking */}
          <div className="p-4 border border-[#D8D4C9] bg-[#FFFFFF] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="optional-analytics-toggle"
                className="text-sm font-bold text-[#181816] cursor-pointer"
              >
                Optional Analytics & Tracking
              </label>
              <button
                id="optional-analytics-toggle"
                type="button"
                role="switch"
                aria-checked={optionalAnalytics}
                onClick={() => setOptionalAnalytics((prev) => !prev)}
                className={
                  'px-3 py-1 text-[11px] font-mono font-bold uppercase border transition-colors cursor-pointer ' +
                  (optionalAnalytics
                    ? 'bg-[#181816] text-[#F7F5F0] border-[#181816]'
                    : 'bg-[#F7F5F0] text-[#57554E] border-[#C8C3B6]')
                }
              >
                {optionalAnalytics ? 'Allowed' : 'Disabled'}
              </button>
            </div>
            <p className="text-xs text-[#57554E] leading-relaxed">
              Disabled by default. PLAYFIELD currently does not load any optional analytics,
              advertising pixels, or third-party tracking scripts—only essential local storage is
              active.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onSavePreferences(false, 'rejected_optional')}
              className="px-3.5 py-2 text-xs font-mono uppercase border border-[#C8C3B6] bg-[#FFFFFF] text-[#181816] hover:border-[#181816] cursor-pointer"
            >
              Reject Optional
            </button>
            <button
              type="button"
              onClick={() => onSavePreferences(optionalAnalytics, 'custom')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#181816] text-[#F7F5F0] hover:bg-[#2D5A43] hover:border-[#2D5A43] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Save Choices
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 8. BRAND LOGO & NAVIGATION (Navbar.jsx)
 * ========================================================================== */
function BrandLogo({ size = 'default' }) {
  const isSmall = size === 'small';
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={isSmall ? 20 : 24}
        height={isSmall ? 20 : 24}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="1.5" y="1.5" width="21" height="21" stroke="#181816" strokeWidth="2" />
        <line x1="12" y1="1.5" x2="12" y2="22.5" stroke="#181816" strokeWidth="1.5" />
        <line x1="1.5" y1="12" x2="22.5" y2="12" stroke="#181816" strokeWidth="1.5" />
        <rect x="4.5" y="4.5" width="5" height="5" fill="#D94E28" />
        <circle cx="17" cy="17" r="2.5" fill="#181816" />
      </svg>
      <span
        className={
          'font-bold tracking-[0.14em] uppercase text-[#181816] leading-none ' +
          (isSmall ? 'text-sm' : 'text-base sm:text-lg')
        }
      >
        PLAYFIELD
      </span>
    </span>
  );
}

const NAV_LINKS = [
  { label: 'Overview', href: '#overview' },
  { label: 'How to Play', href: '#how-to-play' },
  { label: 'Features', href: '#features' },
  { label: 'Details', href: '#game-info' },
  { label: 'Statistics', href: '#statistics' },
];

function Navbar({ playerData, onOpenGameMode, onOpenProfile }) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const displayName =
    playerData.profile.mode === 'nickname' && playerData.profile.nickname
      ? playerData.profile.nickname
      : 'Profile';
  const hasPausedRun = Boolean(playerData.savedRun);

  return (
    <header className="sticky top-0 z-30 bg-[#F7F5F0]/95 backdrop-blur-xs border-b border-[#D8D4C9]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-3">
          <a
            href="#top"
            className="inline-flex items-center py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0]"
            aria-label="PLAYFIELD Home"
          >
            <BrandLogo />
          </a>

          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-[#4A4842] hover:text-[#181816] transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open player profile and settings"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-[#181816] bg-[#FFFFFF] border border-[#D8D4C9] hover:border-[#181816] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            >
              <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[90px] truncate hidden xs:inline">{displayName}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenGameMode('select')}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs font-mono font-semibold uppercase tracking-wider bg-[#181816] text-[#F7F5F0] border border-[#181816] hover:bg-[#D94E28] hover:border-[#D94E28] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {hasPausedRun ? 'Resume Game' : 'Start Game'}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden inline-flex items-center justify-center p-2.5 text-[#181816] border border-[#D8D4C9] bg-[#FFFFFF] hover:border-[#181816] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile Navigation"
          className="lg:hidden border-t border-[#D8D4C9] bg-[#F7F5F0]"
        >
          <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="px-3 py-3 text-base font-medium text-[#181816] hover:bg-[#EFECE4] transition-colors border-b border-[#E5E1D8] last:border-b-0"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenGameMode('select');
              }}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-mono font-semibold uppercase tracking-wider bg-[#D94E28] text-[#FFFFFF] hover:bg-[#BE3F1C] transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              {hasPausedRun ? 'Resume Stack Tower' : 'Start Game'}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}

/* ============================================================================
 * 9. PLAYER IDENTIFICATION & WELCOME STRIP
 * Option A: Nickname | Option B: Guest Mode | Returning Player Greeting
 * ========================================================================== */
function PlayerIdentityStrip({
  playerData,
  isReturningVisitor,
  onSetNickname,
  onChooseGuest,
  onOpenProfile,
  onResumeGame,
}) {
  const [inputName, setInputName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { profile, savedRun } = playerData;

  // Returning / configured player compact greeting bar
  if (profile.mode !== 'unset') {
    const greetingName =
      profile.mode === 'nickname' && profile.nickname ? profile.nickname : 'Player';

    return (
      <div className="border-b border-[#D8D4C9] bg-[#EFECE4]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#181816]">
            <span className="w-2 h-2 bg-[#2D5A43]" aria-hidden="true" />
            <span className="font-medium">
              {isReturningVisitor
                ? 'Welcome back, ' + greetingName + '!'
                : 'Signed in locally as ' +
                  (profile.mode === 'nickname'
                    ? profile.nickname
                    : profile.guestId + ' (Guest)') +
                  '.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono">
            {savedRun && (
              <button
                type="button"
                onClick={onResumeGame}
                className="text-[#D94E28] font-bold hover:underline cursor-pointer"
              >
                Resume Paused {DIFFICULTY_CONFIG[savedRun.difficulty]?.label} Run ({savedRun.score} pts) →
              </button>
            )}
            <button
              type="button"
              onClick={onOpenProfile}
              className="text-[#4A4842] underline hover:text-[#181816] cursor-pointer"
            >
              Manage Profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  // First-time visitor lightweight local identification strip (non-blocking)
  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = sanitizeNickname(inputName);
    if (!cleaned) {
      setErrorMsg('Enter a nickname or tap Guest Mode.');
      return;
    }
    setErrorMsg('');
    onSetNickname(cleaned);
  };

  return (
    <div className="border-b border-[#D8D4C9] bg-[#EFECE4]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#2D5A43] font-bold">
              Local Player Memory · No Account Required
            </p>
            <p className="text-xs sm:text-sm text-[#3A3833]">
              Choose a nickname to personalize your local scoreboard, or jump right in with Guest Mode.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
            <label htmlFor="welcome-nickname" className="sr-only">
              Enter your nickname
            </label>
            <input
              id="welcome-nickname"
              type="text"
              maxLength={24}
              value={inputName}
              onChange={(e) => {
                setInputName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Enter nickname..."
              className="w-full sm:w-44 px-3 py-2 text-xs bg-[#FFFFFF] border border-[#181816] text-[#181816] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-mono font-semibold uppercase bg-[#181816] text-[#F7F5F0] border border-[#181816] hover:bg-[#D94E28] hover:border-[#D94E28] transition-colors cursor-pointer"
            >
              Save Nickname
            </button>
            <button
              type="button"
              onClick={onChooseGuest}
              className="px-3.5 py-2 text-xs font-mono font-semibold uppercase bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
            >
              Play as Guest
            </button>
          </form>
        </div>
        {errorMsg && <p className="mt-1.5 text-xs font-mono text-[#D94E28]">{errorMsg}</p>}
      </div>
    </div>
  );
}

/* ============================================================================
 * 10. HERO SECTION (Hero.jsx)
 * ========================================================================== */
function HeroVisual({ playerData, onOpenGameMode }) {
  const bestEasy = playerData.stats.byDifficulty.easy.bestScore;
  const bestMedium = playerData.stats.byDifficulty.medium.bestScore;
  const bestHard = playerData.stats.byDifficulty.hard.bestScore;

  return (
    <div className="border border-[#181816] bg-[#FFFFFF] shadow-[6px_6px_0px_#181816]">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#D8D4C9] bg-[#EFECE4] text-[11px] font-mono uppercase tracking-wider text-[#57554E]">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 bg-[#2D5A43]" aria-hidden="true" />
          <span>PLAYFIELD // STACK TOWER</span>
        </div>
        <span>3 MODES · FULLSCREEN READY</span>
      </div>

      <div className="bg-[#FAF8F4] p-4 sm:p-6">
        <svg
          viewBox="0 0 520 290"
          className="w-full h-auto block"
          role="img"
          aria-label="Schematic preview of Stack Tower showing aligned stacked blocks, a moving block, and a sliced overhang falling away"
        >
          <defs>
            <pattern id="hero-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#E5E0D5" strokeWidth="1" />
            </pattern>
          </defs>
          <rect
            x="16"
            y="14"
            width="488"
            height="262"
            fill="url(#hero-grid)"
            stroke="#C8C3B6"
            strokeWidth="1.5"
          />

          <rect x="160" y="230" width="200" height="26" fill="#262522" stroke="#181816" strokeWidth="1.75" />
          <rect x="160" y="204" width="200" height="26" fill="#D94E28" stroke="#181816" strokeWidth="1.75" />
          <rect x="172" y="178" width="188" height="26" fill="#C86D3B" stroke="#181816" strokeWidth="1.75" />
          <rect x="172" y="152" width="174" height="26" fill="#B8863B" stroke="#181816" strokeWidth="1.75" />
          <rect x="172" y="126" width="174" height="26" fill="#2D5A43" stroke="#181816" strokeWidth="1.75" />

          <rect x="120" y="86" width="174" height="26" fill="#3B5266" stroke="#181816" strokeWidth="1.75" />
          <line x1="74" y1="99" x2="110" y2="99" stroke="#181816" strokeWidth="1.75" />
          <polygon points="112,99 104,94 104,104" fill="#181816" />

          <g transform="translate(362, 162) rotate(14)">
            <rect x="0" y="0" width="26" height="24" fill="#B8863B" stroke="#181816" strokeWidth="1.5" />
          </g>

          <line x1="172" y1="70" x2="172" y2="256" stroke="#181816" strokeWidth="1" strokeDasharray="4 4" opacity="0.45" />
          <line x1="346" y1="70" x2="346" y2="256" stroke="#181816" strokeWidth="1" strokeDasharray="4 4" opacity="0.45" />

          <text x="34" y="40" fill="#57554E" fontFamily="monospace" fontSize="11">
            EASY · MEDIUM · HARD
          </text>
          <text x="372" y="140" fill="#8A8578" fontFamily="monospace" fontSize="10">
            TRIMMED EDGE
          </text>
        </svg>
      </div>

      {/* Live Personal Best Mini Bar */}
      <div className="grid grid-cols-3 border-t border-[#D8D4C9] bg-[#FFFFFF] divide-x divide-[#D8D4C9] text-xs font-mono">
        <button
          type="button"
          onClick={() => onOpenGameMode('select')}
          className="px-3 py-2.5 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
        >
          <span className="block text-[10px] text-[#6E6B62]">EASY BEST</span>
          <strong className="text-sm text-[#2D5A43]">{bestEasy}</strong>
        </button>
        <button
          type="button"
          onClick={() => onOpenGameMode('select')}
          className="px-3 py-2.5 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
        >
          <span className="block text-[10px] text-[#6E6B62]">MEDIUM BEST</span>
          <strong className="text-sm text-[#181816]">{bestMedium}</strong>
        </button>
        <button
          type="button"
          onClick={() => onOpenGameMode('select')}
          className="px-3 py-2.5 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
        >
          <span className="block text-[10px] text-[#6E6B62]">HARD BEST</span>
          <strong className="text-sm text-[#D94E28]">{bestHard}</strong>
        </button>
      </div>
    </div>
  );
}

function Hero({ playerData, onOpenGameMode }) {
  const hasPausedRun = Boolean(playerData.savedRun);

  return (
    <section
      id="top"
      className="border-b border-[#D8D4C9] bg-[#F7F5F0] pt-10 pb-14 sm:pt-14 sm:pb-20"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 border border-[#D8D4C9] bg-[#EFECE4] text-xs font-mono uppercase tracking-widest text-[#4A4842]">
              <span className="w-1.5 h-1.5 bg-[#D94E28]" aria-hidden="true" />
              PLAYFIELD Original · Browser Arcade
            </div>

            <div className="space-y-3">
              <p className="text-sm sm:text-base font-mono uppercase tracking-[0.16em] text-[#D94E28] font-semibold">
                A little game. A lot of fun.
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-[#181816] leading-[1.06]">
                Stack Tower
              </h1>
            </div>

            <p className="text-base sm:text-lg text-[#4A4842] leading-relaxed max-w-xl">
              Drop each gliding block squarely onto the tower below. Choose from Easy, Medium, or
              Hard in a dedicated distraction-free Game Mode built for portrait phones, tablets,
              and desktop browsers.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenGameMode('select')}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 text-sm font-mono font-semibold uppercase tracking-wider bg-[#D94E28] text-[#FFFFFF] border border-[#181816] shadow-[4px_4px_0px_#181816] hover:bg-[#BE3F1C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_#181816] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#181816] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0]"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                {hasPausedRun ? 'Start / Resume Game' : 'Start Game'}
              </button>

              <a
                href="#how-to-play"
                className="inline-flex items-center justify-center gap-2 px-6 py-4 text-sm font-medium text-[#181816] bg-[#FFFFFF] border border-[#D8D4C9] hover:border-[#181816] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F5F0]"
              >
                How to Play
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            <div className="pt-4 border-t border-[#D8D4C9] grid grid-cols-3 gap-4 max-w-md">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">Modes</p>
                <p className="text-sm font-semibold text-[#181816] mt-0.5">Easy / Med / Hard</p>
              </div>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">Controls</p>
                <p className="text-sm font-semibold text-[#181816] mt-0.5">Tap / Click / Space</p>
              </div>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">Progress</p>
                <p className="text-sm font-semibold text-[#181816] mt-0.5">Saved Locally</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroVisual playerData={playerData} onOpenGameMode={onOpenGameMode} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 11. GAME DESCRIPTION SECTION (GameDescription.jsx)
 * ========================================================================== */
function GameDescription() {
  return (
    <section
      id="overview"
      className="border-b border-[#D8D4C9] bg-[#FFFFFF] py-16 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
              01 / Overview
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#181816] leading-tight">
              One tap. Pure spatial precision.
            </h2>
            <p className="text-base text-[#57554E] leading-relaxed">
              Stack Tower focuses arcade gameplay onto a single decisive moment: releasing each
              moving block squarely over the tier below.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-4 text-base text-[#3A3833] leading-relaxed">
              <p>
                Each round begins with a sturdy pedestal and a sliding block oscillating across the
                playfield. When you drop the block, only the overlapping segment stays locked onto
                your tower—any overhanging edge shears away and tumbles down.
              </p>
              <p>
                Choose between Easy, Medium, and Hard modes to tune starting speed, block width,
                and alignment tolerance. Land within your mode’s perfect alignment window to preserve
                your full platform width and earn a +2 Perfect Bonus on top of every placement point.
              </p>
            </div>

            <div className="border border-[#181816] bg-[#F7F5F0] p-6 sm:p-7">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#2D5A43] font-semibold mb-2">
                Main Objective
              </p>
              <p className="text-lg sm:text-xl font-semibold text-[#181816] leading-snug">
                Climb as high as possible without missing the tower or letting your platform narrow
                below the minimum playable width.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 12. HOW TO PLAY SECTION (HowToPlay.jsx)
 * ========================================================================== */
const DESKTOP_CONTROLS = [
  { keys: ['Left Click'], alt: 'on canvas', action: 'Drop the moving block' },
  { keys: ['Space'], alt: 'keyboard', action: 'Drop the moving block' },
  { keys: ['P'], alt: 'or Pause button', action: 'Pause or resume active game' },
  { keys: ['Esc'], alt: 'browser control', action: 'Exit fullscreen (preserves run) or pause' },
];

const MOBILE_CONTROLS = [
  {
    gesture: 'Tap Playfield',
    detail: 'Tap anywhere on the Stack Tower canvas in portrait or landscape mode to drop the block.',
  },
  {
    gesture: 'Dedicated Control Bar',
    detail: 'Pause, Resume, Restart (with confirmation), or Exit Game without accidental drops.',
  },
  {
    gesture: 'Enter Fullscreen',
    detail: 'Expand Game Mode using the Fullscreen button where supported; exits restore state cleanly.',
  },
  {
    gesture: 'Sound & Vibration',
    detail: 'Toggle lightweight procedural audio and optional vibration feedback anytime.',
  },
];

const PLAY_STEPS = [
  {
    step: '01',
    title: 'Open Game Mode',
    desc: 'Press Start Game to enter the distraction-free Game Mode and select Easy, Medium, or Hard.',
  },
  {
    step: '02',
    title: 'Time the Drop',
    desc: 'Tap the board, left-click, or press Spacebar when the sliding block aligns over the tower.',
  },
  {
    step: '03',
    title: 'Chain Perfects',
    desc: 'Align within your difficulty tolerance to keep your full block width and earn +2 bonus points.',
  },
  {
    step: '04',
    title: 'Pause & Resume Anytime',
    desc: 'Exit Game Mode or switch tabs safely—your run auto-pauses and saves locally until you return.',
  },
];

function HowToPlay() {
  const [controlTab, setControlTab] = useState('mobile');

  return (
    <section
      id="how-to-play"
      className="border-b border-[#D8D4C9] bg-[#F7F5F0] py-16 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-3 max-w-xl">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
              02 / How to Play
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#181816]">
              Controls & Instructions
            </h2>
            <p className="text-base text-[#57554E]">
              Built with unified Pointer Events and keyboard bindings for responsive play across
              smartphones, tablets, laptops, and desktop computers.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Platform control guide"
            className="inline-flex border border-[#181816] bg-[#FFFFFF] self-start md:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={controlTab === 'mobile'}
              onClick={() => setControlTab('mobile')}
              className={
                'inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ' +
                (controlTab === 'mobile'
                  ? 'bg-[#181816] text-[#F7F5F0]'
                  : 'text-[#4A4842] hover:bg-[#EFECE4]')
              }
            >
              <Hand className="w-4 h-4" aria-hidden="true" />
              Mobile & Tablet
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={controlTab === 'desktop'}
              onClick={() => setControlTab('desktop')}
              className={
                'inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider border-l border-[#181816] cursor-pointer transition-colors ' +
                (controlTab === 'desktop'
                  ? 'bg-[#181816] text-[#F7F5F0]'
                  : 'text-[#4A4842] hover:bg-[#EFECE4]')
              }
            >
              <Keyboard className="w-4 h-4" aria-hidden="true" />
              Desktop
            </button>
          </div>
        </div>

        <div className="border border-[#D8D4C9] bg-[#FFFFFF] p-6 sm:p-8 mb-12">
          {controlTab === 'mobile' ? (
            <div role="tabpanel" aria-label="Mobile and tablet controls">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-6 border-b border-[#D8D4C9]">
                <h3 className="text-lg font-semibold text-[#181816]">
                  Mobile & Tablet Touch Controls
                </h3>
                <span className="text-xs font-mono uppercase tracking-wider text-[#2D5A43] font-semibold">
                  Portrait-First · Zero Scroll Drift
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {MOBILE_CONTROLS.map((item) => (
                  <div
                    key={item.gesture}
                    className="p-4 border border-[#D8D4C9] bg-[#FAF8F4] flex flex-col gap-1.5"
                  >
                    <span className="inline-block self-start px-2.5 py-1 text-xs font-mono font-semibold uppercase tracking-wider bg-[#EFECE4] border border-[#C8C3B6] text-[#181816]">
                      {item.gesture}
                    </span>
                    <p className="text-sm text-[#3A3833] leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div role="tabpanel" aria-label="Desktop mouse and keyboard controls">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-6 border-b border-[#D8D4C9]">
                <h3 className="text-lg font-semibold text-[#181816]">
                  Desktop Mouse & Keyboard Controls
                </h3>
                <span className="text-xs font-mono uppercase tracking-wider text-[#2D5A43] font-semibold">
                  Mouse + Keyboard Supported
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {DESKTOP_CONTROLS.map((item) => (
                  <div
                    key={item.action}
                    className="flex items-center justify-between gap-4 p-4 border border-[#D8D4C9] bg-[#FAF8F4]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.keys.map((keyLabel) => (
                        <kbd
                          key={keyLabel}
                          className="inline-flex items-center justify-center min-w-[2.2rem] px-2.5 py-1.5 text-xs font-mono font-bold text-[#181816] bg-[#FFFFFF] border border-[#181816] shadow-[0_2px_0_#181816]"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                      {item.alt && <span className="text-xs text-[#6E6B62] ml-1">{item.alt}</span>}
                    </div>
                    <span className="text-sm text-[#3A3833] text-right">{item.action}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLAY_STEPS.map((item) => (
            <div key={item.step} className="border-t-2 border-[#181816] pt-4 space-y-2">
              <span className="text-xs font-mono font-bold text-[#D94E28]">{item.step}</span>
              <h3 className="text-base font-semibold text-[#181816]">{item.title}</h3>
              <p className="text-sm text-[#57554E] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 13. GAME FEATURES SECTION (GameFeatures.jsx)
 * Includes all 7 required features.
 * ========================================================================== */
const FEATURES = [
  {
    title: 'Easy to Learn',
    description:
      'One-tap gameplay with crisp alignment guides lets new players start stacking within seconds.',
    icon: Gamepad2,
    tag: '01',
  },
  {
    title: 'Three Difficulty Modes',
    description:
      'Choose Easy, Medium, or Hard—each genuinely tunes speed, block width, acceleration, and alignment tolerance.',
    icon: Sliders,
    tag: '02',
  },
  {
    title: 'Score System',
    description:
      'Earn +1 point for every successful block placement with live score updates and post-run summaries.',
    icon: Trophy,
    tag: '03',
  },
  {
    title: 'Perfect Placement Bonus',
    description:
      'Land squarely within your mode’s tolerance window to retain full block width and earn +2 bonus points.',
    icon: Sparkles,
    tag: '04',
  },
  {
    title: 'Increasing Difficulty',
    description:
      'Glide speed ramps smoothly as your tower climbs, capped at a fair ceiling for each difficulty.',
    icon: TrendingUp,
    tag: '05',
  },
  {
    title: 'Mobile Friendly',
    description:
      'Portrait-first Game Mode with responsive Canvas DPR scaling, touch protection, fullscreen support, and optional haptics.',
    icon: Smartphone,
    tag: '06',
  },
  {
    title: 'Personal Best',
    description:
      'Separate local records for Easy, Medium, and Hard persist automatically in your browser without requiring an account.',
    icon: Award,
    tag: '07',
  },
];

function GameFeatures() {
  return (
    <section
      id="features"
      className="border-b border-[#D8D4C9] bg-[#FFFFFF] py-16 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-xl space-y-3 mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
            03 / Features
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#181816]">
            Built for crisp, repeatable runs.
          </h2>
          <p className="text-base text-[#57554E]">
            Focused mechanics and lightweight browser engineering tuned for everyday phones and
            desktop monitors alike.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-[#D8D4C9]">
          {FEATURES.map((feature) => {
            const IconComponent = feature.icon;
            return (
              <article
                key={feature.title}
                className="p-7 sm:p-8 border-r border-b border-[#D8D4C9] bg-[#FAF8F4] hover:bg-[#FFFFFF] transition-colors flex flex-col justify-between gap-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="w-11 h-11 flex items-center justify-center border border-[#181816] bg-[#FFFFFF] text-[#181816]">
                    <IconComponent className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-mono text-[#8A8578]">{feature.tag}</span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-[#181816]">{feature.title}</h3>
                  <p className="text-sm text-[#57554E] leading-relaxed">{feature.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 14. GAME INFORMATION SECTION (GameInfo.jsx)
 * ========================================================================== */
const GAME_SPECS = [
  {
    label: 'Category',
    value: 'Arcade / Precision Timing',
    icon: Layers,
  },
  {
    label: 'Difficulty',
    value: 'Easy, Medium & Hard (Progressive Speed)',
    icon: Gauge,
  },
  {
    label: 'Supported Devices',
    value: 'Android, iPhone, iPad, Tablet, Laptop & Desktop',
    icon: Monitor,
  },
  {
    label: 'Estimated Playtime',
    value: '2 – 8 minutes per run',
    icon: Clock,
  },
];

function GameInfo({ onOpenGameMode }) {
  return (
    <section
      id="game-info"
      className="border-b border-[#D8D4C9] bg-[#F7F5F0] py-16 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
                04 / Game Information
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#181816]">
                At a glance.
              </h2>
            </div>

            <dl className="border-t border-[#181816] bg-[#FFFFFF]">
              {GAME_SPECS.map((spec) => {
                const SpecIcon = spec.icon;
                return (
                  <div
                    key={spec.label}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 px-5 py-4 border-b border-x border-[#D8D4C9] items-center"
                  >
                    <dt className="sm:col-span-5 flex items-center gap-2.5 text-xs font-mono uppercase tracking-wider text-[#57554E]">
                      <SpecIcon className="w-4 h-4 text-[#181816] shrink-0" aria-hidden="true" />
                      {spec.label}
                    </dt>
                    <dd className="sm:col-span-7 text-sm sm:text-base font-medium text-[#181816]">
                      {spec.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          <div className="lg:col-span-5 border border-[#181816] bg-[#FFFFFF] p-7 sm:p-8 shadow-[6px_6px_0px_#181816] space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#2D5A43] font-semibold">
              <span className="w-2 h-2 bg-[#2D5A43]" aria-hidden="true" />
              Dedicated Game Mode
            </div>

            <h3 className="text-2xl font-bold text-[#181816] leading-snug">
              Ready to build your tallest tower?
            </h3>

            <p className="text-sm sm:text-base text-[#57554E] leading-relaxed">
              Launch Game Mode for a distraction-free vertical canvas, fullscreen support, and
              instant access to Easy, Medium, and Hard difficulties.
            </p>

            <button
              type="button"
              onClick={() => onOpenGameMode('select')}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 text-sm font-mono font-semibold uppercase tracking-wider bg-[#D94E28] text-[#FFFFFF] border border-[#181816] hover:bg-[#BE3F1C] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#181816] focus-visible:ring-offset-2"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              Open Game Mode
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 15. PLAYER STATISTICS SECTION (PlayerStatistics.jsx)
 * Real locally saved stats on the homepage with clean empty state.
 * ========================================================================== */
function PlayerStatisticsSection({ playerData, onOpenGameMode, onOpenProfile }) {
  const { stats, profile } = playerData;
  const hasPlayed = stats.totalGamesPlayed > 0;
  const playerLabel =
    profile.mode === 'nickname' && profile.nickname
      ? profile.nickname
      : profile.mode === 'guest'
        ? profile.guestId
        : 'Local Player';

  return (
    <section
      id="statistics"
      className="border-b border-[#D8D4C9] bg-[#FFFFFF] py-16 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#D94E28] font-semibold">
              05 / Player Statistics
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#181816]">
              Your Local Record
            </h2>
            <p className="text-sm sm:text-base text-[#57554E]">
              Tracked locally in your browser for{' '}
              <strong className="text-[#181816]">{playerLabel}</strong>. Only completed runs are
              counted.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-semibold uppercase border border-[#181816] bg-[#F7F5F0] text-[#181816] hover:bg-[#181816] hover:text-[#F7F5F0] transition-colors cursor-pointer"
          >
            <User className="w-3.5 h-3.5" aria-hidden="true" />
            Player Profile
          </button>
        </div>

        {/* Core Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-l border-[#181816] mb-6">
          <div className="p-5 sm:p-6 border-r border-b border-[#181816] bg-[#FAF8F4]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">
              Total Games Played
            </p>
            <p className="text-3xl font-bold font-mono text-[#181816] mt-1">
              {stats.totalGamesPlayed}
            </p>
          </div>

          <div className="p-5 sm:p-6 border-r border-b border-[#181816] bg-[#FAF8F4]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">
              Highest Score
            </p>
            <p className="text-3xl font-bold font-mono text-[#2D5A43] mt-1">
              {stats.highestScore}
            </p>
          </div>

          <div className="p-5 sm:p-6 border-r border-b border-[#181816] bg-[#FAF8F4]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">
              Total Perfects
            </p>
            <p className="text-3xl font-bold font-mono text-[#D94E28] mt-1">
              {stats.totalPerfectPlacements}
            </p>
          </div>

          <div className="p-5 sm:p-6 border-r border-b border-[#181816] bg-[#FAF8F4]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#6E6B62]">
              Last Played Mode
            </p>
            <p className="text-xl sm:text-2xl font-bold font-mono text-[#181816] mt-2 uppercase">
              {stats.lastPlayedDifficulty
                ? DIFFICULTY_CONFIG[stats.lastPlayedDifficulty]?.label
                : '—'}
            </p>
          </div>
        </div>

        {/* Per-Difficulty Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
          {DIFFICULTY_KEYS.map((key) => {
            const cfg = DIFFICULTY_CONFIG[key];
            const entry = stats.byDifficulty[key];
            return (
              <div
                key={key}
                className="border border-[#D8D4C9] bg-[#F7F5F0] p-5 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <span
                    className={
                      'inline-block px-2 py-0.5 text-[11px] font-mono font-bold uppercase border ' +
                      cfg.badgeColor
                    }
                  >
                    {cfg.label}
                  </span>
                  <p className="text-xs font-mono text-[#57554E]">
                    {entry.gamesPlayed} {entry.gamesPlayed === 1 ? 'run' : 'runs'} ·{' '}
                    {entry.totalPerfects} perfects
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] font-mono uppercase text-[#6E6B62]">
                    Best Score
                  </span>
                  <strong className="text-2xl font-mono font-bold text-[#181816]">
                    {entry.bestScore}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>

        {/* Recent Game Results or Helpful Empty State */}
        <div className="border border-[#D8D4C9] bg-[#FAF8F4]">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D8D4C9] bg-[#EFECE4]">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#181816]" aria-hidden="true" />
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#181816]">
                Recent Completed Games
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#6E6B62]">
              {hasPlayed ? 'Showing last ' + stats.recentGames.length : 'No runs recorded'}
            </span>
          </div>

          {!hasPlayed ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-base font-semibold text-[#181816]">No completed runs yet.</p>
              <p className="text-sm text-[#57554E] max-w-md mx-auto">
                Start a round of Stack Tower on Easy, Medium, or Hard. Your real scores, perfect
                placements, and difficulty bests will appear here after you finish your first run.
              </p>
              <button
                type="button"
                onClick={() => onOpenGameMode('select')}
                className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono font-semibold uppercase tracking-wider bg-[#D94E28] text-[#FFFFFF] border border-[#181816] hover:bg-[#BE3F1C] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Play Your First Run
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#D8D4C9] text-[11px] font-mono uppercase text-[#6E6B62] bg-[#FFFFFF]">
                    <th className="py-3 px-4 font-semibold">Difficulty</th>
                    <th className="py-3 px-4 font-semibold">Score</th>
                    <th className="py-3 px-4 font-semibold">Blocks</th>
                    <th className="py-3 px-4 font-semibold">Perfects</th>
                    <th className="py-3 px-4 font-semibold text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D8] font-mono text-xs sm:text-sm">
                  {stats.recentGames.map((game) => {
                    const cfg = DIFFICULTY_CONFIG[game.difficulty] || DIFFICULTY_CONFIG.medium;
                    return (
                      <tr key={game.id} className="bg-[#FAF8F4] hover:bg-[#FFFFFF]">
                        <td className="py-3 px-4">
                          <span
                            className={
                              'inline-block px-2 py-0.5 text-[11px] font-bold uppercase border ' +
                              cfg.badgeColor
                            }
                          >
                            {cfg.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#181816]">
                          {game.score}
                          {game.isNewBest && (
                            <span className="ml-2 text-[10px] uppercase px-1.5 py-0.5 bg-[#2D5A43] text-[#FFFFFF]">
                              Best
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#4A4842]">{game.blocksPlaced}</td>
                        <td className="py-3 px-4 text-[#D94E28] font-semibold">{game.perfects}</td>
                        <td className="py-3 px-4 text-right text-[#6E6B62]">
                          {formatShortDate(game.playedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * 16. FOOTER SECTION (Footer.jsx)
 * Includes real accessible "Back to Top" button + Cookie Settings access.
 * ========================================================================== */
function Footer({ onOpenCookieSettings }) {
  const currentYear = new Date().getFullYear();

  const handleBackToTop = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <footer className="bg-[#EFECE4] py-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <BrandLogo size="small" />
          <p className="text-sm text-[#57554E]">A little game. A lot of fun.</p>
        </div>

        <div className="flex flex-col sm:items-end gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenCookieSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider bg-[#F7F5F0] text-[#4A4842] border border-[#C8C3B6] hover:border-[#181816] hover:text-[#181816] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28]"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Cookie Settings
            </button>

            <button
              type="button"
              onClick={handleBackToTop}
              aria-label="Back to Top"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono font-semibold uppercase tracking-wider bg-[#FFFFFF] text-[#181816] border border-[#181816] hover:bg-[#181816] hover:text-[#F7F5F0] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94E28] focus-visible:ring-offset-2 focus-visible:ring-offset-[#EFECE4]"
            >
              Back to Top
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-xs text-[#6E6B62]">
            &copy; {currentYear} PLAYFIELD. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

/* ============================================================================
 * MAIN APPLICATION ENTRY (App.jsx)
 * ========================================================================== */
export default function App() {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialPlayerData();
  }

  const [playerData, setPlayerData] = useState(() => initialRef.current.data);
  const [storageAvailable] = useState(() => initialRef.current.storageAvailable);
  const [isReturningVisitor] = useState(() => initialRef.current.isReturningVisitor);

  const [gameModeOpen, setGameModeOpen] = useState(false);
  const [gameModeInitialView, setGameModeInitialView] = useState('select');
  const [profileOpen, setProfileOpen] = useState(false);
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);

  const soundRef = useRef(null);
  if (!soundRef.current) {
    soundRef.current = new SoundAndHaptics();
    soundRef.current.setSoundEnabled(playerData.preferences.soundEnabled);
    soundRef.current.setHapticsEnabled(playerData.preferences.hapticsEnabled);
  }

  // Persist structured player data whenever it updates
  useEffect(() => {
    persistPlayerData(playerData);
  }, [playerData]);

  // Keep audio/haptics controller synchronized with player preferences
  useEffect(() => {
    soundRef.current?.setSoundEnabled(playerData.preferences.soundEnabled);
    soundRef.current?.setHapticsEnabled(playerData.preferences.hapticsEnabled);
  }, [playerData.preferences.soundEnabled, playerData.preferences.hapticsEnabled]);

  const handleSetNickname = useCallback((nickname) => {
    const cleaned = sanitizeNickname(nickname);
    if (!cleaned) return;
    setPlayerData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        mode: 'nickname',
        nickname: cleaned,
        createdAt: prev.profile.createdAt || new Date().toISOString(),
      },
    }));
  }, []);

  const handleChooseGuest = useCallback(() => {
    setPlayerData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        mode: 'guest',
        nickname: '',
        createdAt: prev.profile.createdAt || new Date().toISOString(),
      },
    }));
  }, []);

  const handleSelectDifficulty = useCallback((difficulty) => {
    if (!isValidDifficulty(difficulty)) return;
    setPlayerData((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        difficulty,
      },
    }));
  }, []);

  const handleToggleSound = useCallback(() => {
    setPlayerData((prev) => {
      const next = !prev.preferences.soundEnabled;
      soundRef.current?.setSoundEnabled(next);
      if (next) soundRef.current?.playPlace(4);
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          soundEnabled: next,
        },
      };
    });
  }, []);

  const handleToggleHaptics = useCallback(() => {
    setPlayerData((prev) => {
      const next = !prev.preferences.hapticsEnabled;
      soundRef.current?.setHapticsEnabled(next);
      if (next) soundRef.current?.triggerHaptic(15);
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          hapticsEnabled: next,
        },
      };
    });
  }, []);

  const handleSaveRun = useCallback((savedRun) => {
    const sanitized = sanitizeSavedRun(savedRun);
    if (!sanitized) return;
    setPlayerData((prev) => ({
      ...prev,
      savedRun: sanitized,
    }));
  }, []);

  const handleClearSavedRun = useCallback(() => {
    setPlayerData((prev) => (prev.savedRun ? { ...prev, savedRun: null } : prev));
  }, []);

  const handleGameComplete = useCallback((result) => {
    setPlayerData((prev) => ({
      ...prev,
      profile:
        prev.profile.mode === 'unset'
          ? {
              ...prev.profile,
              mode: 'guest',
              createdAt: prev.profile.createdAt || new Date().toISOString(),
            }
          : prev.profile,
      stats: recordCompletedGameInStats(prev.stats, result),
      savedRun: null,
    }));
  }, []);

  const handleResetProgress = useCallback(() => {
    setPlayerData((prev) => {
      const fresh = createDefaultPlayerData();
      return {
        ...prev,
        stats: fresh.stats,
        savedRun: null,
      };
    });
  }, []);

  const handleCookieChoice = useCallback((optionalAnalytics, status) => {
    setPlayerData((prev) => ({
      ...prev,
      cookieConsent: {
        status,
        essential: true,
        optionalAnalytics: Boolean(optionalAnalytics),
        updatedAt: new Date().toISOString(),
      },
    }));
    setCookieSettingsOpen(false);
  }, []);

  const handleOpenGameMode = useCallback((initialView = 'select') => {
    setGameModeInitialView(initialView);
    setGameModeOpen(true);
  }, []);

  const showCookieBanner =
    playerData.cookieConsent.status === 'unset' && !gameModeOpen && !cookieSettingsOpen;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#181816] antialiased overflow-x-hidden selection:bg-[#D94E28] selection:text-[#FFFFFF]">
      <style>
        {'html { scroll-behavior: smooth; } @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }'}
      </style>

      <a
        href="#top"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#181816] focus:text-[#F7F5F0] focus:text-sm focus:font-mono"
      >
        Skip to content
      </a>

      <Navbar
        playerData={playerData}
        onOpenGameMode={handleOpenGameMode}
        onOpenProfile={() => setProfileOpen(true)}
      />

      <PlayerIdentityStrip
        playerData={playerData}
        isReturningVisitor={isReturningVisitor}
        onSetNickname={handleSetNickname}
        onChooseGuest={handleChooseGuest}
        onOpenProfile={() => setProfileOpen(true)}
        onResumeGame={() => handleOpenGameMode('select')}
      />

      <main>
        <Hero playerData={playerData} onOpenGameMode={handleOpenGameMode} />
        <GameDescription />
        <HowToPlay />
        <GameFeatures />
        <GameInfo onOpenGameMode={handleOpenGameMode} />
        <PlayerStatisticsSection
          playerData={playerData}
          onOpenGameMode={handleOpenGameMode}
          onOpenProfile={() => setProfileOpen(true)}
        />
      </main>

      <Footer onOpenCookieSettings={() => setCookieSettingsOpen(true)} />

      {/* Dedicated Full-Viewport Game Mode Interface */}
      <GameModeOverlay
        isOpen={gameModeOpen}
        initialModeView={gameModeInitialView}
        playerData={playerData}
        soundController={soundRef.current}
        onSelectDifficulty={handleSelectDifficulty}
        onToggleSound={handleToggleSound}
        onToggleHaptics={handleToggleHaptics}
        onSaveRun={handleSaveRun}
        onClearSavedRun={handleClearSavedRun}
        onGameComplete={handleGameComplete}
        onOpenProfile={() => setProfileOpen(true)}
        onExitGameMode={() => setGameModeOpen(false)}
      />

      {/* Player Profile Modal */}
      <PlayerProfileModal
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        playerData={playerData}
        storageAvailable={storageAvailable}
        onSetNickname={handleSetNickname}
        onSwitchToGuest={handleChooseGuest}
        onToggleSound={handleToggleSound}
        onToggleHaptics={handleToggleHaptics}
        onOpenCookieSettings={() => setCookieSettingsOpen(true)}
        onResetProgress={handleResetProgress}
      />

      {/* Transparent Cookie & Storage Consent Bar & Settings Modal */}
      <CookieConsentBar
        visible={showCookieBanner}
        onAcceptAll={() => handleCookieChoice(true, 'accepted_all')}
        onRejectOptional={() => handleCookieChoice(false, 'rejected_optional')}
        onOpenSettings={() => setCookieSettingsOpen(true)}
      />

      <CookieSettingsModal
        isOpen={cookieSettingsOpen}
        consent={playerData.cookieConsent}
        onClose={() => setCookieSettingsOpen(false)}
        onSavePreferences={handleCookieChoice}
      />
    </div>
  );
}
