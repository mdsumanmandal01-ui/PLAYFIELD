```react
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
      guestId: `Guest-${Math.floor(1000 + Math.random() * 9000)}`,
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
    runId: typeof raw.runId === 'string' ? raw.runId : `run_${Date.now()}`,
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
      id: typeof item.id === 'string' ? item.id : `game_${idx}`,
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
    id: result.runId || `run_${Date.now()}`,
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
    return `Outstanding precision! You set a new ${diffLabel} record on the tower.`;
  }
  if (isNewBest) {
    return `New ${diffLabel} personal best! Chain perfect alignments to push even higher.`;
  }
  if (score >= 30) {
    return `Masterful rhythm on ${diffLabel} mode. You built an impressive monument.`;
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
    this.triggerHaptic(
