import { auth, db, googleProvider, firebaseInitError, rtcConfig, setAuthPersistenceMode } from "./firebase.js";
import { getBotConfig, requestAiReply, scanClaimWithWikipedia } from "./ai.js";
import { createPaymentOrder, fetchPaymentHistory, getPlanMeta, openRazorpayCheckout } from "./payment.js";
import {
  QUIZ_BANK,
  applyTicMove,
  computeChallengeStats,
  createTicTacToeState,
  getDailyChallengeBlueprint,
  playRockPaperScissors
} from "./games.js";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "./vendor/firebase/firebase-auth.js";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  endAt,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAt,
  updateDoc,
  where,
  limit
} from "./vendor/firebase/firebase-firestore.js";
const PRESENCE_DEBOUNCE_MS = 3000;
const CALL_TIMEOUT_MS = 45000;
const DISCONNECT_TIMEOUT_MS = 10000;
const SEARCH_DEBOUNCE_MS = 300;
const NOTIFICATION_COOLDOWN_MS = 2400;
const VOICE_RECORD_CANCEL_THRESHOLD = 72;
const ONBOARDING_STORAGE_KEY = "zchat_onboarding_seen";
const RECENT_SEARCHES_STORAGE_KEY = "zchat_recent_searches";
const RECENT_EMOJIS_STORAGE_KEY = "zchat_recent_emojis";
const RECENT_GIFS_STORAGE_KEY = "zchat_recent_gifs";
const AUTH_PROFILE_PENDING_KEY = "zchat_pending_profile";
const ONBOARDING_SLIDE_COUNT = 3;
const CALL_STALE_MS = 2 * 60 * 1000;
const SCREEN_SHARE_ENABLED = true;
const DEBUG_LOGS = Boolean(globalThis?.__ZCHAT_DEBUG__);
const PAYMENTS_LIVE_ENABLED = false;
const DIRECT_UPI_ID = "denzil.o3iginals@fam";
const DIRECT_UPI_NAME = "Denzil pinto";
const CLOUDINARY_BASE_FOLDER = "z-chat";
const DEMO_USER_PATTERNS = [/^zchat/i, /^test/i, /^demo/i, /^sample/i, /^placeholder/i];
const SPLASH_ROTATING_MESSAGES = [
  "Initializing secure connection...",
  "Syncing your workspace...",
  "Preparing real-time systems...",
  "Loading Nexify Connect...",
  "Connecting smarter...",
  "Launching your social universe..."
];
const Z_VIBE_OPTIONS = [
  { id: "gaming", label: "Gaming", emoji: "🎮", tagline: "Squad up and queue fast", aura: "#5d7cff", roomType: "gaming" },
  { id: "study", label: "Study", emoji: "📚", tagline: "Focus rooms with calm energy", aura: "#33d6ff", roomType: "study" },
  { id: "chill", label: "Chill", emoji: "😌", tagline: "Low-pressure social space", aura: "#12b886", roomType: "group" },
  { id: "late-night", label: "Late Night", emoji: "🌙", tagline: "After-hours live circles", aura: "#a78bfa", roomType: "voice" },
  { id: "meme", label: "Meme", emoji: "😂", tagline: "Chaotic funny energy", aura: "#ff7b54", roomType: "group" },
  { id: "motivated", label: "Motivated", emoji: "⚡", tagline: "Push mode and glow-up vibes", aura: "#ffc857", roomType: "study" },
  { id: "introvert", label: "Introvert", emoji: "🫶", tagline: "Quiet but present", aura: "#6c5ce7", roomType: "group" },
  { id: "need-help", label: "Need Help", emoji: "🆘", tagline: "Ask, vent, or get support", aura: "#ef476f", roomType: "announcement" },
  { id: "music", label: "Music", emoji: "🎧", tagline: "Playlist swaps and mood loops", aura: "#00c2a8", roomType: "voice" },
  { id: "creative", label: "Creative", emoji: "🎨", tagline: "Ideas, edits, and builds", aura: "#ff6f91", roomType: "group" }
];
const EXTENDED_VIBE_OPTIONS = [
  ...Z_VIBE_OPTIONS,
  { id: "busy", label: "Busy", emoji: "Busy", tagline: "Low-noise mode while you get things done", aura: "#f97316", roomType: "study" },
  { id: "vibing", label: "Vibing", emoji: "Vibe", tagline: "Smooth, social, and a little unpredictable", aura: "#8b5cf6", roomType: "group" }
];

const AVATAR_COLORS = [
  "#5d7cff",
  "#33d6ff",
  "#27d18b",
  "#ff7b54",
  "#ef476f",
  "#9b5cff",
  "#00c2a8",
  "#ffc857",
  "#4f86ff",
  "#6c5ce7",
  "#ff6f91",
  "#12b886"
];

const STICKER_PACKS = {
  funny: [
    { id: "funny_lol", emoji: "😂", label: "LOL", keywords: ["lol", "lmao", "haha", "funny"] },
    { id: "funny_rofl", emoji: "🤣", label: "ROFL", keywords: ["rofl", "dead"] },
    { id: "funny_cry", emoji: "😭", label: "Too real", keywords: ["cry", "sad", "omg"] },
    { id: "funny_shook", emoji: "😵", label: "Shook", keywords: ["wow", "wtf", "crazy"] }
  ],
  gaming: [
    { id: "gaming_gg", emoji: "🎮", label: "GG", keywords: ["gg", "game", "win"] },
    { id: "gaming_fire", emoji: "🔥", label: "Clutch", keywords: ["clutch", "fire", "pro"] },
    { id: "gaming_rage", emoji: "😤", label: "Try again", keywords: ["rage", "lose", "retry"] },
    { id: "gaming_victory", emoji: "🏆", label: "Victory", keywords: ["victory", "champ", "rank"] }
  ],
  love: [
    { id: "love_glow", emoji: "💖", label: "Glow up", keywords: ["love", "cute", "glow"] },
    { id: "love_hug", emoji: "🤗", label: "Big hug", keywords: ["hug", "care", "comfort"] },
    { id: "love_soft", emoji: "✨", label: "Soft vibe", keywords: ["soft", "sparkle", "sweet"] },
    { id: "love_heart", emoji: "❤️", label: "Heart drop", keywords: ["heart", "love", "thanks"] }
  ],
  study: [
    { id: "study_lockin", emoji: "🧠", label: "Locked in", keywords: ["study", "focus", "brain"] },
    { id: "study_notes", emoji: "📝", label: "Notes ready", keywords: ["notes", "write", "class"] },
    { id: "study_break", emoji: "☕", label: "Break time", keywords: ["coffee", "break", "rest"] },
    { id: "study_done", emoji: "✅", label: "Done", keywords: ["done", "finish", "complete"] }
  ],
  mood: [
    { id: "mood_chill", emoji: "😌", label: "Chill", keywords: ["chill", "calm", "relax"] },
    { id: "mood_busy", emoji: "😵‍💫", label: "Busy", keywords: ["busy", "spinning", "rush"] },
    { id: "mood_focus", emoji: "🎯", label: "Focused", keywords: ["focus", "target", "study"] },
    { id: "mood_vibing", emoji: "😎", label: "Vibing", keywords: ["vibe", "cool", "mood"] }
  ],
  celebration: [
    { id: "party_confetti", emoji: "🎉", label: "Confetti", keywords: ["party", "celebrate", "yay"] },
    { id: "party_cake", emoji: "🎂", label: "Cake time", keywords: ["birthday", "cake", "party"] },
    { id: "party_spark", emoji: "🌟", label: "Star moment", keywords: ["star", "shine", "special"] },
    { id: "party_win", emoji: "🏅", label: "Big win", keywords: ["win", "medal", "victory"] }
  ],
  reactions: [
    { id: "react_heart", emoji: "💙", label: "Love it", keywords: ["love", "heart", "thanks"] },
    { id: "react_hype", emoji: "⚡", label: "Hype", keywords: ["hype", "lets go", "go"] },
    { id: "react_think", emoji: "🤔", label: "Thinking", keywords: ["think", "hmm", "wait"] },
    { id: "react_ok", emoji: "👌", label: "Perfect", keywords: ["ok", "okay", "perfect"] }
  ]
};

const EMOJI_GROUPS = {
  smileys: [
    { id: "emoji_grin", emoji: "😀", label: "Grin", keywords: ["happy", "smile", "grin"] },
    { id: "emoji_laugh", emoji: "😂", label: "Laugh", keywords: ["lol", "laugh", "funny"] },
    { id: "emoji_cool", emoji: "😎", label: "Cool", keywords: ["cool", "chill", "vibe"] },
    { id: "emoji_wow", emoji: "😮", label: "Wow", keywords: ["wow", "shock", "surprise"] },
    { id: "emoji_cry", emoji: "😭", label: "Cry", keywords: ["sad", "cry", "tears"] },
    { id: "emoji_fire", emoji: "🔥", label: "Fire", keywords: ["fire", "lit", "hot"] }
  ],
  love: [
    { id: "emoji_heart", emoji: "❤️", label: "Heart", keywords: ["love", "heart"] },
    { id: "emoji_sparkle", emoji: "✨", label: "Sparkle", keywords: ["sparkle", "shine"] },
    { id: "emoji_hug", emoji: "🤗", label: "Hug", keywords: ["hug", "care"] },
    { id: "emoji_kiss", emoji: "😘", label: "Kiss", keywords: ["kiss", "love"] },
    { id: "emoji_star", emoji: "🌟", label: "Star", keywords: ["star", "special"] },
    { id: "emoji_blue_heart", emoji: "💙", label: "Blue heart", keywords: ["blue", "heart"] }
  ],
  gaming: [
    { id: "emoji_game", emoji: "🎮", label: "Game", keywords: ["game", "gaming"] },
    { id: "emoji_trophy", emoji: "🏆", label: "Win", keywords: ["win", "victory", "rank"] },
    { id: "emoji_target", emoji: "🎯", label: "Locked in", keywords: ["aim", "target", "focus"] },
    { id: "emoji_bolt", emoji: "⚡", label: "Clutch", keywords: ["clutch", "fast", "bolt"] },
    { id: "emoji_joystick", emoji: "🕹️", label: "Arcade", keywords: ["arcade", "joystick"] },
    { id: "emoji_alien", emoji: "👾", label: "Boss", keywords: ["boss", "retro", "alien"] }
  ],
  study: [
    { id: "emoji_book", emoji: "📚", label: "Study", keywords: ["study", "books"] },
    { id: "emoji_note", emoji: "📝", label: "Notes", keywords: ["notes", "write"] },
    { id: "emoji_brain", emoji: "🧠", label: "Brain", keywords: ["brain", "smart"] },
    { id: "emoji_coffee", emoji: "☕", label: "Break", keywords: ["coffee", "break"] },
    { id: "emoji_timer", emoji: "⏳", label: "Focus", keywords: ["timer", "focus"] },
    { id: "emoji_check", emoji: "✅", label: "Done", keywords: ["done", "check"] }
  ],
  mood: [
    { id: "emoji_chill", emoji: "😌", label: "Chill", keywords: ["chill", "calm"] },
    { id: "emoji_busy", emoji: "😵‍💫", label: "Busy", keywords: ["busy", "spinning"] },
    { id: "emoji_think", emoji: "🤔", label: "Thinking", keywords: ["think", "hmm"] },
    { id: "emoji_party", emoji: "🥳", label: "Party", keywords: ["party", "celebrate"] },
    { id: "emoji_sleep", emoji: "😴", label: "Sleepy", keywords: ["sleep", "tired"] },
    { id: "emoji_peace", emoji: "✌️", label: "Peace", keywords: ["peace", "vibe"] }
  ]
};

const GIF_LIBRARY = [
  { id: "gif_hype_loop", title: "Hype Loop", category: "trending", keywords: ["hype", "lets go", "energy"], url: createAnimatedGifDataUrl("HYPE", ["#33d6ff", "#5d7cff"], "⚡") },
  { id: "gif_midnight_drive", title: "Midnight Drive", category: "trending", keywords: ["night", "drive", "smooth"], url: createAnimatedGifDataUrl("NIGHT", ["#07111f", "#a78bfa"], "🌙") },
  { id: "gif_level_up", title: "Level Up", category: "gaming", keywords: ["gaming", "level", "win"], url: createAnimatedGifDataUrl("LEVEL UP", ["#00c2a8", "#33d6ff"], "🎮") },
  { id: "gif_victory_ping", title: "Victory Ping", category: "gaming", keywords: ["victory", "champ", "gg"], url: createAnimatedGifDataUrl("GG", ["#ffc857", "#ff7b54"], "🏆") },
  { id: "gif_study_focus", title: "Study Focus", category: "study", keywords: ["study", "focus", "notes"], url: createAnimatedGifDataUrl("FOCUS", ["#5d7cff", "#33d6ff"], "📚") },
  { id: "gif_exam_mode", title: "Exam Mode", category: "study", keywords: ["exam", "deadline", "study"], url: createAnimatedGifDataUrl("LOCK IN", ["#0f172a", "#38bdf8"], "🧠") },
  { id: "gif_heart_burst", title: "Heart Burst", category: "love", keywords: ["love", "heart", "cute"], url: createAnimatedGifDataUrl("LOVE", ["#ef476f", "#ff7b54"], "💖") },
  { id: "gif_soft_glow", title: "Soft Glow", category: "love", keywords: ["soft", "glow", "love"], url: createAnimatedGifDataUrl("GLOW", ["#a78bfa", "#ff6f91"], "✨") },
  { id: "gif_laugh_wave", title: "Laugh Wave", category: "reaction", keywords: ["laugh", "haha", "lol"], url: createAnimatedGifDataUrl("LOL", ["#33d6ff", "#12b886"], "😂") },
  { id: "gif_shook_state", title: "Shook State", category: "reaction", keywords: ["shook", "wow", "wtf"], url: createAnimatedGifDataUrl("OMG", ["#ffbf4d", "#ef476f"], "😮") },
  { id: "gif_party_drop", title: "Party Drop", category: "celebration", keywords: ["party", "celebrate", "birthday"], url: createAnimatedGifDataUrl("PARTY", ["#ffc857", "#ef476f"], "🥳") },
  { id: "gif_fireworks", title: "Fireworks", category: "celebration", keywords: ["fireworks", "celebrate", "wow"], url: createAnimatedGifDataUrl("WIN", ["#5d7cff", "#a78bfa"], "🎉") }
];

function createAnimatedGifDataUrl(label, palette = ["#33d6ff", "#5d7cff"], emoji = "✨") {
  const [start, end] = palette;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" role="img" aria-label="${label}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${start}">
            <animate attributeName="stop-color" values="${start};${end};${start}" dur="4s" repeatCount="indefinite" />
          </stop>
          <stop offset="100%" stop-color="${end}">
            <animate attributeName="stop-color" values="${end};${start};${end}" dur="4s" repeatCount="indefinite" />
          </stop>
        </linearGradient>
      </defs>
      <rect width="360" height="220" rx="34" fill="#05070d" />
      <rect x="10" y="10" width="340" height="200" rx="28" fill="url(#bg)" opacity="0.92" />
      <circle cx="70" cy="56" r="18" fill="#ffffff" opacity="0.14">
        <animate attributeName="cy" values="56;44;56" dur="2.6s" repeatCount="indefinite" />
      </circle>
      <circle cx="302" cy="158" r="26" fill="#ffffff" opacity="0.12">
        <animate attributeName="cx" values="302;286;302" dur="3.8s" repeatCount="indefinite" />
      </circle>
      <text x="180" y="92" text-anchor="middle" font-size="52">${emoji}</text>
      <text x="180" y="148" text-anchor="middle" fill="#ffffff" font-size="34" font-family="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif" font-weight="700" letter-spacing="2">${label}</text>
      <rect x="86" y="164" width="188" height="8" rx="4" fill="#ffffff" opacity="0.25">
        <animate attributeName="width" values="132;188;132" dur="2.5s" repeatCount="indefinite" />
      </rect>
    </svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const TERMS_TEXT = `
NEXIFY CONNECT TERMS OF SERVICE
Last updated: April 11, 2026

1. You must be at least 13 years old to use Nexify Connect.
2. Keep your account secure and do not share your password.
3. Do not abuse, harass, scam, or impersonate other users.
4. Messages, calls, and uploads must follow local law and platform rules.
5. Premium, billing, and AI services may have additional usage limits.
6. We may suspend abusive accounts to protect the service and other users.
7. You can delete your account from settings at any time.
8. Continued use means you accept future updates to these terms.
`;

const PRIVACY_TEXT = `
NEXIFY CONNECT PRIVACY POLICY
Last updated: April 11, 2026

1. We store the minimum data needed to run chat, calling, and account services.
2. Your profile, conversation metadata, signaling data, and device preferences are stored in Firebase.
3. Camera, microphone, and screen permissions are only used when you start or accept a call.
4. Payment, AI, and third-party services must follow their own policies in addition to ours.
5. You can request data deletion by deleting your account.
6. We use reasonable safeguards, but no internet service can promise absolute security.
7. Contact the app owner before using Nexify Connect for sensitive legal, medical, or financial communication.
`;

const state = {
  authReady: false,
  initializing: true,
  initStarted: false,
  authListenerUnsubscribe: null,
  eventsBound: false,
  deferredModulesQueued: false,
  moduleStatus: {},
  activePromptResolver: null,
  activePromptOptions: null,
  activeSection: "chats",
  onboardingIndex: 0,
  currentUser: null,
  profile: null,
  startupWatchdog: null,
  historyOverlayTag: "",
  suppressNextPopstate: false,
  users: [],
  userMap: new Map(),
  conversations: [],
  activeConversationId: null,
  activeConversation: null,
  activePeerId: null,
  messages: [],
  replyMessageId: null,
  editingMessageId: null,
  friendships: [],
  friends: [],
  friendRequests: [],
  rooms: [],
  discoverableRooms: [],
  ghostPings: [],
  privateJournalEntries: [],
  activeRoomId: null,
  activeRoom: null,
  roomMessages: [],
  activeVibeFilter: "all",
  vibeRoomSearch: "",
  roomCreationPresetMood: "",
  roomCreationPresetName: "",
  roomCreationGhostPingId: "",
  aiBot: "coding",
  aiMessages: [],
  aiUsageToday: 0,
  paymentHistory: [],
  paymentInFlight: null,
  todayChallenge: null,
  ticTacToe: createTicTacToeState(),
  quizIndex: 0,
  selectedSignupPhoto: null,
  selectedComposerAttachment: null,
  selectedProfilePhoto: null,
  selectedRoomPhoto: null,
  roomPhotoTarget: "create",
  roomCreationPreset: "group",
  searchTerm: "",
  conversationFilter: "all",
  recentSearches: [],
  userSearchLoading: false,
  userSearchResults: [],
  userSearchTimer: null,
  userSearchSeq: 0,
  usernameCheckTimer: null,
  usernameCheckSeq: 0,
  typingTimer: null,
  presenceTimer: null,
  incomingCall: null,
  lastRingingCallId: null,
  activeMediaTab: "emoji",
  mediaSearchTerm: "",
  recentStickers: [],
  recentEmojis: [],
  recentGifs: [],
  activeStickerCategory: "funny",
  stickerSuggestions: [],
  lastConversationActivity: new Map(),
  lastRoomActivity: new Map(),
  notificationCooldowns: new Map(),
  audioContext: null,
  audioUnlocked: false,
  recordingState: {
    recorder: null,
    stream: null,
    chunks: [],
    startedAt: 0,
    pointerId: null,
    startX: 0,
    cancelIntent: false,
    meterTimer: null
  },
  devices: {
    audioinput: [],
    videoinput: [],
    audiooutput: []
  },
  preferences: createDefaultPreferences(),
  pendingProfileProvision: null,
  logoutInFlight: false,
  unsubscribers: {
    profile: null,
    users: null,
    conversations: null,
    activeConversation: null,
    messages: null,
    incomingCalls: null,
    friendships: null,
    rooms: null,
    discoverableRooms: null,
    ghostPings: null,
    privateJournal: null,
    activeRoom: null,
    roomMessages: null,
    challenges: null
  },
  call: createEmptyCallState()
};

const dom = {};

function createEmptyCallState() {
  return {
    sessionId: null,
    type: null,
    direction: null,
    peerId: null,
    peerProfile: null,
    pc: null,
    localStream: null,
    remoteStream: null,
    screenStream: null,
    docRef: null,
    docUnsub: null,
    candidateUnsub: null,
    statsTimer: null,
    timer: null,
    timeout: null,
    disconnectTimer: null,
    ringingTimer: null,
    connectedAt: null,
    isMuted: false,
    isCameraOff: false,
    isScreenSharing: false,
    localHangupInProgress: false,
    relayWarningShown: false,
    remoteCandidateIds: new Set()
  };
}

function createDefaultPreferences() {
  return {
    micId: "",
    cameraId: "",
    cameraFacing: "user",
    speakerId: "",
    lastSeen: "everyone",
    onlineStatus: true,
    readReceipts: true
  };
}

function createDefaultUserSettings() {
  return {
    ...createDefaultPreferences(),
    theme: "amoled"
  };
}

function getVibeMeta(vibeId = "") {
  return EXTENDED_VIBE_OPTIONS.find((item) => item.id === vibeId) || EXTENDED_VIBE_OPTIONS[0];
}

function getCurrentMood() {
  return String(state.profile?.currentMood || state.roomCreationPresetMood || "chill").trim().toLowerCase();
}

function getRelatedMoodIds(moodId = "") {
  const value = String(moodId || "").trim().toLowerCase();
  const groups = {
    gaming: ["gaming", "meme", "vibing"],
    study: ["study", "motivated", "busy", "need-help"],
    chill: ["chill", "music", "late-night", "vibing", "introvert"],
    "late-night": ["late-night", "chill", "music", "introvert"],
    meme: ["meme", "gaming", "vibing"],
    motivated: ["motivated", "study", "busy", "creative"],
    introvert: ["introvert", "chill", "need-help", "late-night"],
    "need-help": ["need-help", "study", "introvert", "chill"],
    music: ["music", "chill", "late-night", "creative", "vibing"],
    creative: ["creative", "music", "motivated", "vibing"],
    busy: ["busy", "study", "motivated"],
    vibing: ["vibing", "chill", "music", "gaming", "meme", "creative"]
  };
  return groups[value] || [value || "chill"];
}

function isMoodMatch(targetMood = "", sourceMood = getCurrentMood()) {
  const normalizedTarget = normalizeSearchText(targetMood || "");
  const normalizedSource = normalizeSearchText(sourceMood || "");
  if (!normalizedTarget || !normalizedSource) {
    return false;
  }
  return normalizedTarget === normalizedSource || getRelatedMoodIds(normalizedSource).includes(normalizedTarget);
}

function inferRoomMoodTag(room = {}) {
  const explicit = String(room?.moodTag || "").trim().toLowerCase();
  if (explicit) {
    return explicit;
  }
  const map = {
    gaming: "gaming",
    study: "study",
    voice: "late-night",
    announcement: "need-help",
    group: "chill"
  };
  return map[String(room?.kind || "group").trim().toLowerCase()] || "chill";
}

function inferRoomTypeFromMood(moodTag = "") {
  return getVibeMeta(moodTag)?.roomType || "group";
}

function getVibeAuraColor(vibeId = "") {
  return getVibeMeta(vibeId)?.aura || "#33d6ff";
}

function applyMoodAura() {
  const vibeId = getCurrentMood();
  document.body.dataset.vibe = vibeId;
  [
    dom.profileAvatar,
    dom.topbarProfileAvatar,
    dom.settingsPanelAvatar,
    dom.settingsPhotoPreview
  ].filter(Boolean).forEach((node) => {
    node.dataset.vibe = vibeId;
  });
}

function getLiveCountForMood(vibeId = "") {
  const sameMoodUsers = state.users.filter((user) => normalizeSearchText(user.currentMood || "") === normalizeSearchText(vibeId) && user.isOnline);
  const sameMoodRooms = getUnifiedVibeRooms()
    .filter((room) => inferRoomMoodTag(room) === vibeId);
  return {
    users: sameMoodUsers.length,
    rooms: sameMoodRooms.length
  };
}

function getUnifiedVibeRooms() {
  const roomMap = new Map();
  [...state.rooms, ...state.discoverableRooms].forEach((room) => {
    if (!room?.id) {
      return;
    }
    roomMap.set(room.id, {
      ...room,
      moodTag: inferRoomMoodTag(room),
      memberCount: Number(room.memberCount || (room.members || []).length || 0),
      activeNow: Number(room.activeNow || (room.members || []).length || 0)
    });
  });
  return [...roomMap.values()];
}

function getPopularVibeMeta() {
  const scores = EXTENDED_VIBE_OPTIONS.map((vibe) => {
    const live = getLiveCountForMood(vibe.id);
    return {
      vibe,
      score: (live.rooms * 2) + live.users,
      ...live
    };
  }).sort((left, right) => right.score - left.score);
  return scores[0] || { vibe: EXTENDED_VIBE_OPTIONS[0], score: 0, users: 0, rooms: 0 };
}

function byId(id) {
  return document.getElementById(id);
}

function toCamel(value) {
  return value.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());
}

function cacheDom() {
  [
    "offline-banner",
    "error-banner",
    "toast-stack",
    "splash-screen",
    "splash-card",
    "splash-logo-stage",
    "boot-progress",
    "boot-percent",
    "boot-status",
    "boot-rotating-copy",
    "boot-detail",
    "boot-retry-btn",
    "boot-open-login-btn",
    "boot-refresh-btn",
    "onboarding-screen",
    "onboarding-skip-btn",
    "onboarding-next-btn",
    "onboarding-dots",
    "auth-screen",
    "show-signin-btn",
    "show-signup-btn",
    "auth-panel-title",
    "auth-panel-badge",
    "auth-panel-copy",
    "signin-form",
    "signup-form",
      "signin-email",
      "signin-password",
      "toggle-signin-password-btn",
      "remember-me-checkbox",
      "signup-display-name",
      "signup-username",
      "signup-email",
      "signup-phone",
    "signup-password",
    "signup-password-strength-bar",
    "signup-password-strength-label",
    "signup-password-strength-hint",
      "toggle-signup-password-btn",
      "signup-confirm-password",
      "signup-confirm-feedback",
      "toggle-signup-confirm-password-btn",
      "signup-bio",
    "signup-photo-preview",
    "select-signup-photo-btn",
    "signup-photo-input",
    "username-feedback",
    "legal-consent",
    "open-terms-link",
    "open-privacy-link",
    "auth-footer-terms-btn",
    "auth-footer-privacy-btn",
    "auth-footer-support-btn",
    "auth-feedback",
    "forgot-password-btn",
    "google-signin-btn",
    "google-signup-btn",
    "signin-submit-btn",
    "signup-submit-btn",
    "app-view",
    "sidebar",
    "mobile-close-sidebar",
    "profile-button",
    "profile-avatar",
    "profile-name",
    "profile-meta",
    "user-search",
    "user-search-hint",
    "new-chat-btn",
    "settings-btn",
    "contact-list",
    "conversation-list",
    "logout-btn",
    "drawer-overlay",
    "mobile-open-sidebar",
    "chat-title",
    "workspace-kicker",
    "refresh-devices-btn",
    "nav-chats-btn",
    "nav-friends-btn",
    "nav-rooms-btn",
    "nav-ai-btn",
    "nav-games-btn",
    "nav-challenges-btn",
    "nav-premium-btn",
    "nav-settings-btn",
    "chat-panel",
    "empty-state",
    "empty-state-list",
    "dashboard-greeting",
    "dashboard-subtitle",
    "dashboard-unread-count",
    "dashboard-friends-count",
    "dashboard-plan-value",
    "dashboard-challenge-value",
    "dashboard-search-btn",
    "quick-action-new-chat",
    "quick-action-rooms",
    "quick-action-voice-room",
    "quick-action-squad",
    "quick-action-ai",
    "quick-action-premium",
    "dashboard-open-latest-btn",
    "dashboard-online-now-list",
    "dashboard-live-rooms-list",
    "dashboard-search-discovery",
    "quick-switch-vibe-btn",
    "vibe-chip-grid",
    "current-vibe-card",
    "popular-vibe-card",
    "same-vibe-users",
    "matching-vibe-rooms",
    "ghost-ping-open-btn",
    "ghost-ping-aura-card",
    "ghost-ping-feed",
    "ghost-ping-history",
    "floating-quick-orb",
    "chat-shell",
    "chat-peer-avatar",
    "chat-peer-name",
    "chat-peer-status",
    "chat-search-pill",
    "reply-bar",
    "reply-preview-text",
    "cancel-reply-btn",
    "voice-call-btn",
    "video-call-btn",
    "message-feed",
    "jump-latest-btn",
    "typing-indicator",
    "composer-form",
      "attachment-preview-bar",
      "attachment-preview-image",
      "attachment-preview-text",
      "attachment-upload-progress",
      "attachment-upload-bar",
      "clear-attachment-btn",
    "sticker-suggestions",
    "voice-recording-bar",
    "voice-recording-status",
    "voice-recording-meter",
    "message-input",
    "attach-image-btn",
    "emoji-btn",
    "sticker-btn",
    "gif-btn",
    "mic-message-btn",
    "image-upload-input",
    "camera-upload-input",
    "audio-upload-input",
    "document-upload-input",
    "send-message-btn",
    "attachment-sheet",
    "close-attachment-sheet-btn",
    "attach-photo-video-btn",
    "attach-camera-btn",
    "attach-document-btn",
    "attach-audio-btn",
    "attach-contact-btn",
    "attach-poll-btn",
    "attach-event-btn",
    "attach-sticker-btn",
    "sticker-sheet",
    "close-sticker-sheet-btn",
    "media-picker-title",
    "media-picker-tabs",
    "media-search-input",
    "media-picker-status",
    "media-trending-wrap",
    "media-trending-grid",
    "sticker-categories",
    "sticker-recents-wrap",
    "sticker-recents",
    "sticker-pack-grid",
    "friends-panel",
    "friend-requests-list",
    "friends-list-view",
    "rooms-panel",
    "create-room-btn",
    "create-group-room-btn",
    "create-gaming-room-btn",
    "create-study-room-btn",
    "rooms-vibe-spotlight",
    "rooms-vibe-people-strip",
    "vibe-room-search",
    "vibe-room-filter-chips",
    "vibe-room-results",
    "create-room-photo-preview",
    "select-room-photo-btn",
    "clear-room-photo-btn",
    "room-photo-input",
    "rooms-list",
    "room-avatar",
    "room-title",
    "room-meta",
    "room-live-strip",
    "room-actions",
    "change-room-photo-btn",
    "rename-room-btn",
    "remove-room-member-btn",
    "room-members-list",
    "room-feed",
    "room-composer-form",
    "room-message-input",
    "add-room-member-btn",
    "room-send-btn",
    "room-creator-modal",
    "close-room-creator-btn",
    "room-create-form",
    "room-create-name",
    "room-create-type",
    "room-create-mood",
    "room-create-members",
    "room-create-posting-policy",
    "room-create-privacy",
    "room-create-allow-member-invites",
    "room-create-allow-moderator-settings",
    "cancel-room-create-btn",
    "submit-room-create-btn",
    "ai-panel",
    "scanner-input",
    "scanner-run-btn",
    "scanner-results",
    "ai-bot-title",
    "ai-bot-list",
    "ai-chat-feed",
    "ai-composer-form",
    "ai-prompt-input",
    "ai-send-btn",
    "games-panel",
    "tic-board",
    "reset-tic-btn",
    "tic-status",
    "rps-result",
    "next-quiz-btn",
    "quiz-question",
    "quiz-options",
    "quiz-feedback",
    "challenges-panel",
    "streak-value",
    "challenge-points-value",
    "reward-badge-list",
    "refresh-challenges-btn",
    "challenge-list",
    "premium-panel",
    "plan-status-title",
    "plan-badge",
    "ai-usage-value",
    "locked-feature-list",
    "buy-moderate-btn",
    "buy-premium-btn",
    "payment-qr-preview",
    "upi-id-value",
    "copy-upi-btn",
    "open-upi-btn",
    "support-creator-btn",
    "refresh-payments-btn",
    "payment-history-list",
    "settings-panel",
    "settings-panel-open-btn",
    "settings-panel-avatar",
    "settings-panel-name",
    "settings-panel-username",
    "settings-panel-status",
    "settings-panel-plan",
    "settings-account-shortcut",
    "settings-devices-shortcut",
    "settings-privacy-shortcut",
    "settings-premium-shortcut",
    "settings-help-shortcut",
    "settings-logout-btn",
    "incoming-overlay",
    "incoming-avatar",
    "incoming-name",
    "incoming-type",
    "reject-call-btn",
    "accept-call-btn",
    "call-stage",
    "remote-video",
    "call-fallback",
    "call-avatar",
    "call-peer-name",
    "call-status-text",
    "call-live-note",
    "call-kind-label",
    "call-title",
    "call-live-chip",
    "call-quality",
    "call-timer",
    "local-preview-wrap",
    "local-video",
    "screen-share-banner",
    "stop-sharing-btn",
    "toggle-mic-btn",
    "toggle-camera-btn",
    "flip-camera-btn",
    "call-device-btn",
    "share-screen-btn",
    "end-call-btn",
    "settings-modal",
    "close-settings-btn",
    "settings-display-name",
    "settings-username",
    "settings-bio",
    "settings-photo-preview",
    "change-photo-btn",
    "profile-photo-input",
    "theme-select",
    "mic-select",
    "camera-select",
    "speaker-select",
    "privacy-last-seen",
    "privacy-online-status",
    "privacy-read-receipts",
    "refresh-devices-inside-btn",
    "save-settings-btn",
    "user-profile-modal",
    "close-user-profile-btn",
    "user-profile-avatar",
    "user-profile-name",
    "user-profile-username",
    "user-profile-status",
    "user-profile-plan",
    "user-profile-message-btn",
    "user-profile-voice-btn",
    "user-profile-video-btn",
    "user-profile-add-btn",
    "legal-modal",
    "legal-title",
    "legal-content",
    "close-legal-btn",
    "prompt-modal",
    "prompt-form",
    "prompt-title",
    "prompt-message",
    "prompt-input-wrap",
    "prompt-input-label",
    "prompt-input",
    "prompt-textarea-wrap",
    "prompt-textarea-label",
    "prompt-textarea",
    "prompt-select-wrap",
    "prompt-select-label",
    "prompt-select",
    "prompt-helper",
    "close-prompt-btn",
    "prompt-cancel-btn",
    "prompt-confirm-btn",
    "ghost-ping-modal",
    "ghost-ping-form",
    "close-ghost-ping-btn",
    "ghost-ping-cancel-btn",
    "ghost-ping-submit-btn",
    "ghost-ping-text",
    "ghost-ping-suggestions",
    "ghost-ping-mood",
    "ghost-ping-visibility",
    "ghost-ping-anonymous",
    "mobile-bottom-nav",
    "mobile-nav-chats-btn",
    "mobile-nav-friends-btn",
    "mobile-nav-rooms-btn",
    "mobile-nav-ai-btn",
    "mobile-nav-settings-btn",
    "topbar-search-btn",
    "topbar-profile-btn",
    "topbar-profile-avatar"
  ].forEach((id) => {
    dom[toCamel(id)] = byId(id);
  });
}

function setBootProgress(percent, message) {
  const safePercent = Math.max(0, Math.min(100, Number(percent) || 0));
  dom.bootProgress.style.width = `${safePercent}%`;
  dom.bootStatus.textContent = message;
  if (dom.bootPercent) {
    dom.bootPercent.textContent = `${Math.round(safePercent)}%`;
  }
  if (dom.bootRotatingCopy) {
    const index = Math.min(
      SPLASH_ROTATING_MESSAGES.length - 1,
      Math.floor((safePercent / 100) * SPLASH_ROTATING_MESSAGES.length)
    );
    dom.bootRotatingCopy.textContent = SPLASH_ROTATING_MESSAGES[index];
  }
  const splashFeatures = Array.from(document.querySelectorAll(".splash-feature-item"));
  if (splashFeatures.length) {
    const activeCount = Math.max(1, Math.ceil((safePercent / 100) * splashFeatures.length));
    splashFeatures.forEach((item, index) => {
      item.classList.toggle("active", index < activeCount);
    });
  }
}

function startupLog(step, details, level = "info") {
  if (level === "info" && !DEBUG_LOGS) {
    return;
  }
  const method = console[level] || console.info;
  if (details !== undefined) {
    method.call(console, `[Nexify Connect] ${step}`, details);
  } else {
    method.call(console, `[Nexify Connect] ${step}`);
  }
}

function debugLog(step, details) {
  if (!DEBUG_LOGS) {
    return;
  }
  console.info(`[Nexify Connect] ${step}`, details);
}

function validateCriticalDom() {
  const requiredKeys = [
    "splashScreen",
    "bootProgress",
    "bootStatus",
    "authScreen",
    "appView",
    "showSigninBtn",
    "showSignupBtn",
    "signinForm",
    "signupForm",
    "toastStack"
  ];
  const missing = requiredKeys.filter((key) => !dom[key]);
  if (missing.length) {
    throw new Error(`Missing critical DOM elements: ${missing.join(", ")}`);
  }
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => {
        reject(new Error(`${label || "Operation"} timed out.`));
      }, timeoutMs);
    })
  ]);
}

function getFirebaseErrorCode(error) {
  if (!error) {
    return "";
  }
  const code = typeof error.code === "string" ? error.code : "";
  return code.startsWith("auth/") || code.startsWith("firestore/") ? code.split("/")[1] : code;
}

function isRecoverableFirestoreError(error) {
  const code = getFirebaseErrorCode(error);
  const message = String(error?.message || "").toLowerCase();
  return [
    "unavailable",
    "cancelled",
    "deadline-exceeded",
    "failed-precondition",
    "permission-denied"
  ].includes(code) || message.includes("client is offline") || message.includes("offline");
}

function isStaticHostedBuild() {
  return /\.github\.io$/i.test(window.location.hostname);
}

function buildFallbackProfile(user) {
  const username = deriveUsernameSeed(user?.displayName, user?.email?.split("@")[0], user?.uid);
  const displayName = user?.displayName || user?.fullName || username || "New member";
  const photoURL = user?.photoURL || user?.profilePic || "";
  return {
    uid: user?.uid || "",
    email: user?.email || "",
    phone: user?.phoneNumber || "",
    username,
    usernameLower: username,
    displayName,
    fullName: displayName,
    displayNameLower: normalizeSearchText(displayName),
    fullNameLower: normalizeSearchText(displayName),
    bio: "",
    photoURL,
    profilePic: photoURL,
    plan: "free",
    premium: false,
    currentMood: "chill",
    auraColor: getVibeAuraColor("chill"),
    badges: ["Newcomer"],
    challengeStats: {
      streak: 0,
      points: 0
    },
    isOnline: true,
    settings: createDefaultUserSettings()
  };
}

function hasCompletedOnboarding() {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch (_error) {
    return true;
  }
}

function markOnboardingComplete() {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
  } catch (_error) {
    // Ignore storage failures.
  }
}

function renderSignedInShell() {
  renderProfileSummary();
  renderContacts();
  renderFriendPanels();
  renderConversationList();
  renderRooms();
  renderActiveConversationHeader();
  applyTheme(state.profile?.settings?.theme || "amoled");
  setActiveSection(state.activeSection || "chats");
}

function queueDeferredStartupModules() {
  if (state.deferredModulesQueued) {
    return;
  }

  state.deferredModulesQueued = true;

  window.setTimeout(async () => {
    await safeModuleInit("devices", async () => enumerateDevicesAndRefresh(), "Device list could not be refreshed during startup.");
    await safeModuleInit("games-tic", async () => renderTicTacToe());
    await safeModuleInit("games-quiz", async () => renderQuiz());
    await safeModuleInit("challenges-ui", async () => renderChallenges());
    await safeModuleInit("plan-summary", async () => renderPlanSummary());

    if (isStaticHostedBuild()) {
      startupLog("Skipping backend-only modules on static hosting");
      return;
    }

    await safeModuleInit("ai", async () => renderAiFeed());
    await safeModuleInit("payments", async () => loadPaymentHistory(), "Payments are unavailable right now.");
  }, 0);
}

async function safeModuleInit(name, initFn, warningMessage) {
  startupLog(`Init ${name}`);
  try {
    const result = await initFn();
    state.moduleStatus[name] = "ready";
    return result;
  } catch (error) {
    state.moduleStatus[name] = "failed";
    startupLog(`${name} module failed`, error, "warn");
    if (warningMessage) {
      showToast(warningMessage, "info");
    }
    return null;
  }
}

function showToast(message, tone = "info") {
  if (!message) {
    return;
  }

  const node = document.createElement("div");
  node.className = `toast ${tone}`;
  node.textContent = message;
  dom.toastStack.appendChild(node);
  window.setTimeout(() => {
    node.classList.add("toast-out");
    window.setTimeout(() => node.remove(), 180);
  }, 3020);
}

function closeAttachmentSheet() {
  dom.attachmentSheet?.classList.add("hidden");
}

function openAttachmentSheet() {
  dom.attachmentSheet?.classList.remove("hidden");
  closeStickerSheet();
}

function closeStickerSheet() {
  dom.stickerSheet?.classList.add("hidden");
}

function openStickerSheet(tab = state.activeMediaTab || "sticker") {
  state.activeMediaTab = tab;
  ensureActiveMediaCategory();
  renderStickerSheet();
  dom.stickerSheet?.classList.remove("hidden");
  closeAttachmentSheet();
  window.setTimeout(() => dom.mediaSearchInput?.focus(), 40);
}

function updateMobileNavBadges() {
  const unreadDirectCount = state.conversations.reduce((count, conversation) => {
    const unreadCount = Number(conversation.unreadCounts?.[state.currentUser?.uid] || 0);
    const fallbackUnread = toMillis(conversation.lastMessage?.createdAt) > Number(conversation.readBy?.[state.currentUser?.uid] || 0)
      && conversation.lastMessage?.senderId !== state.currentUser?.uid;
    return count + (unreadCount || fallbackUnread ? 1 : 0);
  }, 0);
  if (dom.mobileNavChatsBtn && unreadDirectCount > 0) {
    dom.mobileNavChatsBtn.dataset.badge = unreadDirectCount > 99 ? "99+" : String(unreadDirectCount);
  } else if (dom.mobileNavChatsBtn) {
    delete dom.mobileNavChatsBtn.dataset.badge;
  }
  const railBadge = document.getElementById("rail-messages-badge");
  if (railBadge) {
    railBadge.textContent = unreadDirectCount > 99 ? "99+" : String(unreadDirectCount || 0);
    railBadge.classList.toggle("hidden", unreadDirectCount <= 0);
  }
}

function getAudioContextInstance() {
  const ContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!ContextCtor) {
    return null;
  }
  if (!state.audioContext) {
    try {
      state.audioContext = new ContextCtor();
    } catch (_error) {
      state.audioContext = null;
    }
  }
  return state.audioContext;
}

function unlockUiAudio() {
  const context = getAudioContextInstance();
  if (!context) {
    return;
  }
  if (context.state === "suspended") {
    context.resume().catch(() => {});
  }
  state.audioUnlocked = true;
}

function playNotificationTone(kind = "direct") {
  const context = getAudioContextInstance();
  if (!context || !state.audioUnlocked) {
    return;
  }
  if (context.state === "suspended") {
    context.resume().catch(() => {});
  }
  const now = context.currentTime;
  const notes = kind === "group" ? [392, 440, 523.25] : [523.25, 659.25];
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    gain.connect(context.destination);
    const start = now + index * 0.06;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.055, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    oscillator.start(start);
    oscillator.stop(start + 0.2);
  });
}

function shouldSuppressNotification(scopeId) {
  const lastAt = Number(state.notificationCooldowns.get(scopeId) || 0);
  if (Date.now() - lastAt < NOTIFICATION_COOLDOWN_MS) {
    return true;
  }
  state.notificationCooldowns.set(scopeId, Date.now());
  return false;
}

function triggerMessageNotification({ kind = "direct", scopeId, senderName, preview, isActiveScope = false }) {
  if (!scopeId || isActiveScope) {
    return;
  }
  if (shouldSuppressNotification(scopeId)) {
    return;
  }
  const label = senderName || (kind === "group" ? "Room update" : "New message");
  const compactPreview = String(preview || "New message").trim().slice(0, 90);
  showToast(`${label}: ${compactPreview}`, "info");
  playNotificationTone(kind);
  debugLog("notification triggered", {
    kind,
    scopeId,
    senderName: label,
    preview: compactPreview
  });
}

function showErrorBanner(message) {
  if (!message) {
    dom.errorBanner.classList.add("hidden");
    dom.errorBanner.textContent = "";
    return;
  }

  dom.errorBanner.textContent = message;
  dom.errorBanner.classList.remove("hidden");
  window.clearTimeout(showErrorBanner.timer);
  showErrorBanner.timer = window.setTimeout(() => {
    dom.errorBanner.classList.add("hidden");
  }, 5200);
}

function setAuthFeedback(message, tone = "info") {
  dom.authFeedback.textContent = message || "";
  dom.authFeedback.classList.toggle("error", tone === "error");
}

function setBusy(button, busy, labelWhenBusy) {
  if (!button) {
    return;
  }
  if (!button.dataset.defaultLabel) {
    button.dataset.defaultLabel = button.textContent;
  }
  button.disabled = busy;
  button.classList.toggle("loading", busy);
  button.setAttribute("aria-busy", busy ? "true" : "false");
  button.textContent = busy ? labelWhenBusy : button.dataset.defaultLabel;
}

function syncOnboardingUi() {
  const slides = Array.from(document.querySelectorAll("[data-onboarding-slide]"));
  const dots = Array.from(document.querySelectorAll("[data-onboarding-dot]"));
  slides.forEach((slide, index) => {
    slide.classList.toggle("active", index === state.onboardingIndex);
  });
  dots.forEach((dot, index) => {
    dot.classList.toggle("active", index === state.onboardingIndex);
  });
  if (dom.onboardingNextBtn) {
    dom.onboardingNextBtn.textContent = state.onboardingIndex >= ONBOARDING_SLIDE_COUNT - 1 ? "Get Started" : "Next";
  }
}

function showScreen(target) {
  document.body.dataset.shell = target;
  dom.splashScreen.hidden = target !== "splash";
  if (dom.onboardingScreen) {
    dom.onboardingScreen.hidden = target !== "onboarding";
  }
  dom.authScreen.hidden = target !== "auth";
  dom.appView.hidden = target !== "app";
}

function showSplash(message, detail) {
  closeAttachmentSheet();
  closeStickerSheet();
  closeDialog(dom.ghostPingModal);
  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar();
  }
  if (dom.splashScreen) {
    dom.splashScreen.hidden = false;
    dom.splashScreen.classList.remove("is-leaving", "is-error");
  }
  if (dom.splashCard) {
    dom.splashCard.classList.remove("startup-error");
  }
  startSplashMotion();
  showScreen("splash");
  if (message) {
    setBootProgress(15, message);
  }
  if (dom.bootDetail) {
    dom.bootDetail.textContent = detail || "";
    dom.bootDetail.classList.toggle("hidden", !detail);
  }
  if (dom.bootRetryBtn) {
    dom.bootRetryBtn.classList.add("hidden");
  }
  if (dom.bootOpenLoginBtn) {
    dom.bootOpenLoginBtn.classList.add("hidden");
  }
  if (dom.bootRefreshBtn) {
    dom.bootRefreshBtn.classList.add("hidden");
  }
  showErrorBanner("");
}

function updateSplashStatus(message, detail, progress) {
  if (typeof progress === "number") {
    setBootProgress(progress, message || dom.bootStatus?.textContent || "Starting up...");
  } else if (message) {
    dom.bootStatus.textContent = message;
  }

  if (dom.bootDetail) {
    dom.bootDetail.textContent = detail || "";
    dom.bootDetail.classList.toggle("hidden", !detail);
  }
}

function showOnboarding() {
  state.onboardingIndex = 0;
  showScreen("onboarding");
  syncOnboardingUi();
}

function showLogin() {
  closeAttachmentSheet();
  closeStickerSheet();
  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar();
  }
  closeDialog(dom.settingsModal);
  closeDialog(dom.legalModal);
  closeDialog(dom.userProfileModal);
  closeDialog(dom.roomCreatorModal);
  closeDialog(dom.promptModal);
  closeDialog(dom.ghostPingModal);
  if (dom.bootRetryBtn) {
    dom.bootRetryBtn.classList.add("hidden");
  }
  if (dom.bootOpenLoginBtn) {
    dom.bootOpenLoginBtn.classList.add("hidden");
  }
  if (dom.bootDetail) {
    dom.bootDetail.classList.add("hidden");
  }
  showScreen("auth");
}

function showSignup() {
  showLogin();
  setAuthTab("signup");
}

function completeOnboarding() {
  markOnboardingComplete();
  showLogin();
  setAuthTab("signin");
}

function advanceOnboarding() {
  if (state.onboardingIndex >= ONBOARDING_SLIDE_COUNT - 1) {
    completeOnboarding();
    return;
  }
  state.onboardingIndex += 1;
  syncOnboardingUi();
}

function hideSplash() {
  if (!dom.splashScreen) {
    return;
  }
  stopSplashMotion();
  dom.splashScreen.classList.add("is-leaving");
  window.setTimeout(() => {
    if (document.body.dataset.shell !== "splash") {
      dom.splashScreen.hidden = true;
      dom.splashScreen.classList.remove("is-leaving", "is-error");
    }
  }, 420);
}

function showApp() {
  closeAttachmentSheet();
  closeStickerSheet();
  closeDialog(dom.settingsModal);
  closeDialog(dom.legalModal);
  closeDialog(dom.userProfileModal);
  closeDialog(dom.roomCreatorModal);
  closeDialog(dom.promptModal);
  closeDialog(dom.ghostPingModal);
  if (dom.bootRetryBtn) {
    dom.bootRetryBtn.classList.add("hidden");
  }
  if (dom.bootDetail) {
    dom.bootDetail.classList.add("hidden");
  }
  hideSplash();
  showScreen("app");
}

function showStartupError(message, detail) {
  state.initializing = false;
  showScreen("splash");
  dom.splashScreen?.classList.add("is-error");
  dom.splashCard?.classList.add("startup-error");
  setBootProgress(100, message || "Startup failed.");
  if (dom.bootDetail) {
    dom.bootDetail.textContent = detail || "We’re fixing things. Please retry startup.";
    dom.bootDetail.classList.remove("hidden");
  }
  if (dom.bootRetryBtn) {
    dom.bootRetryBtn.classList.remove("hidden");
  }
  if (dom.bootOpenLoginBtn) {
    dom.bootOpenLoginBtn.classList.remove("hidden");
  }
  if (dom.bootRefreshBtn) {
    dom.bootRefreshBtn.classList.remove("hidden");
  }
  showErrorBanner(message || "Startup failed.");
}

let splashMotionFrame = null;
let splashRotationIndex = 0;
let splashRotationTimer = null;

function startSplashMotion() {
  if (splashMotionFrame) {
    return;
  }
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!reduceMotion) {
    splashRotationTimer = window.setInterval(() => {
      splashRotationIndex = (splashRotationIndex + 1) % SPLASH_ROTATING_MESSAGES.length;
      if (dom.bootRotatingCopy && document.body.dataset.shell === "splash") {
        dom.bootRotatingCopy.textContent = SPLASH_ROTATING_MESSAGES[splashRotationIndex];
      }
    }, 1700);
  }
  splashMotionFrame = -1;
}

function stopSplashMotion() {
  if (splashMotionFrame && splashMotionFrame !== -1) {
    window.cancelAnimationFrame(splashMotionFrame);
  }
  splashMotionFrame = null;
  if (splashRotationTimer) {
    window.clearInterval(splashRotationTimer);
    splashRotationTimer = null;
  }
  if (dom.splashLogoStage) {
    dom.splashLogoStage.style.transform = "";
  }
}

function attachSplashInteractions() {
  if (!dom.splashScreen) {
    return;
  }
  startSplashMotion();
}

function openLoginAnyway() {
  cleanupSessionState();
  resetAuthForms();
  state.initializing = false;
  state.authReady = true;
  showLogin();
  hideSplash();
  showErrorBanner("Startup recovery mode: non-critical modules may be unavailable until refresh.");
  if (!auth || !db) {
    setAuthFeedback("Firebase is still unavailable. Check your config before signing in.", "error");
  }
}

function retryStartup() {
  window.clearTimeout(state.startupWatchdog);
  if (typeof state.authListenerUnsubscribe === "function") {
    state.authListenerUnsubscribe();
  }
  state.authListenerUnsubscribe = null;
  cleanupSessionState();
  state.initializing = true;
  state.authReady = false;
  state.initStarted = false;
  showSplash("Retrying startup...", "Reloading startup modules and Firebase session...");
  init().catch((error) => {
    startupLog("Retry startup failed", error, "error");
    showStartupError(
      "Retry failed.",
      "Please refresh the page and check your configuration or network access."
    );
  });
}

function installGlobalErrorHandlers() {
  window.onerror = function (_message, _source, _lineno, _colno, error) {
    startupLog("Global error", error || _message, "error");
    if (state.initializing) {
      showStartupError(
        "A fatal startup error occurred.",
        "Please refresh and review the console for the exact failing module."
      );
    } else {
      showErrorBanner("Something unexpected happened. Please refresh if the app stops responding.");
    }
    return false;
  };

  window.onunhandledrejection = function (event) {
    startupLog("Unhandled rejection", event?.reason, "error");
    event?.preventDefault?.();
    if (state.initializing) {
      showStartupError(
        "A startup promise failed.",
        "Please refresh and check configuration or blocked network requests."
      );
    } else {
      showErrorBanner("A background task failed. Please try again.");
    }
  };
}

function openDialog(dialog) {
  if (!dialog) {
    return;
  }
  closeAttachmentSheet();
  closeStickerSheet();
  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar();
  }
  pushUiHistory(`dialog:${dialog.id || "modal"}`);
  dialog.classList.remove("is-closing");
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) {
      dialog.showModal();
    }
  } else {
    dialog.setAttribute("open", "open");
  }
  requestAnimationFrame(() => {
    dialog.classList.add("is-open");
  });
}

function closeDialog(dialog, fromHistory = false) {
  if (!dialog) {
    return;
  }
  if (fromHistory) {
    state.historyOverlayTag = "";
  } else {
    clearUiHistory(`dialog:${dialog.id || "modal"}`);
  }
  dialog.classList.remove("is-open");
  dialog.classList.add("is-closing");
  const finishClose = () => {
    dialog.classList.remove("is-closing");
    if (typeof dialog.close === "function") {
      if (dialog.open) {
        dialog.close();
      }
    } else {
      dialog.removeAttribute("open");
    }
  };
  if (typeof dialog.close === "function") {
    if (dialog.open) {
      window.setTimeout(finishClose, 180);
    }
  } else {
    window.setTimeout(finishClose, 180);
  }
}

function buildInitials(user) {
  const source = (getUserDisplayName(user) || user?.username || user?.email || "Nexify Connect").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function hashColor(seed) {
  const value = String(seed || "nexify-connect");
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function decorateAvatar(element, user) {
  if (!element) {
    return;
  }
  const moodTag = normalizeSearchText(user?.currentMood || "");
  if (moodTag) {
    element.dataset.vibe = moodTag;
  } else {
    delete element.dataset.vibe;
  }
  const imageUrl = getUserProfilePhoto(user);
  if (imageUrl) {
    element.textContent = "";
    element.style.background = `center / cover no-repeat url(${imageUrl})`;
    return;
  }
  element.textContent = buildInitials(user);
  element.style.background = `linear-gradient(135deg, ${hashColor(user?.uid || user?.username || user?.email)}, #121d33)`;
}

function decorateRoomAvatar(element, roomLike) {
  if (!element) {
    return;
  }
  const imageUrl = getRoomPhoto(roomLike);
  if (imageUrl) {
    element.textContent = "";
    element.style.background = `center / cover no-repeat url(${imageUrl})`;
    return;
  }
  const fallback = buildRoomIdentity(roomLike);
  element.textContent = buildInitials(fallback);
  element.style.background = `linear-gradient(135deg, ${hashColor(roomLike?.id || roomLike?.ownerId || roomLike?.name || roomLike?.kind)}, #121d33)`;
}

function getRoomCreatorCopy(kind = "group") {
  const key = String(kind || "group").trim().toLowerCase();
  const map = {
    group: {
      title: "Create a room people actually want to join",
      subtitle: "Bring your main circle together with a clean shared space for daily conversation."
    },
    gaming: {
      title: "Create a gaming room",
      subtitle: "Set the vibe, add the squad, and get everyone into the same place before the next queue."
    },
    study: {
      title: "Create a study room",
      subtitle: "Build a focused space for revision, accountability, and low-noise collaboration."
    },
    voice: {
      title: "Create a voice room",
      subtitle: "Open a live hangout for quick check-ins, late-night talks, or spontaneous sessions."
    },
    announcement: {
      title: "Create an announcement room",
      subtitle: "Keep updates clear with a space built for important posts and clean coordination."
    }
  };
  return map[key] || map.group;
}

function pushUiHistory(tag) {
  if (!window.history?.pushState || !tag || state.historyOverlayTag === tag) {
    return;
  }
  state.historyOverlayTag = tag;
  try {
    window.history.pushState({ zchatUi: tag, at: Date.now() }, "", window.location.href);
  } catch (_error) {
    state.historyOverlayTag = tag;
  }
}

function resetPromptDialogState() {
  if (!dom.promptForm) {
    return;
  }
  dom.promptForm.reset();
  dom.promptInputWrap?.classList.remove("hidden");
  dom.promptTextareaWrap?.classList.add("hidden");
  dom.promptSelectWrap?.classList.add("hidden");
  dom.promptHelper?.classList.add("hidden");
  dom.promptHelper && (dom.promptHelper.textContent = "");
  dom.promptSelect && (dom.promptSelect.innerHTML = "");
  if (dom.promptInput) {
    dom.promptInput.type = "text";
    dom.promptInput.value = "";
    dom.promptInput.placeholder = "";
  }
  if (dom.promptTextarea) {
    dom.promptTextarea.value = "";
    dom.promptTextarea.placeholder = "";
  }
}

function closeActionPrompt(result = null, submitted = false) {
  const resolver = state.activePromptResolver;
  state.activePromptResolver = null;
  state.activePromptOptions = null;
  resetPromptDialogState();
  closeDialog(dom.promptModal);
  if (typeof resolver === "function") {
    resolver(submitted ? result : null);
  }
}

function getActionPromptValue() {
  if (!dom.promptTextareaWrap?.classList.contains("hidden")) {
    return String(dom.promptTextarea?.value || "");
  }
  if (!dom.promptSelectWrap?.classList.contains("hidden")) {
    return String(dom.promptSelect?.value || "");
  }
  return String(dom.promptInput?.value || "");
}

function focusActivePromptField() {
  window.setTimeout(() => {
    const target = !dom.promptTextareaWrap?.classList.contains("hidden")
      ? dom.promptTextarea
      : !dom.promptSelectWrap?.classList.contains("hidden")
        ? dom.promptSelect
        : dom.promptInput;
    target?.focus?.();
    target?.select?.();
  }, 120);
}

function openActionPrompt(options = {}) {
  if (!dom.promptModal || !dom.promptForm) {
    return Promise.resolve(null);
  }

  if (typeof state.activePromptResolver === "function") {
    state.activePromptResolver(null);
  }

  state.activePromptOptions = {
    allowEmpty: false,
    ...options
  };

  resetPromptDialogState();
  dom.promptTitle.textContent = options.title || "Enter a value";
  dom.promptMessage.textContent = options.message || "Add details to continue.";
  dom.promptConfirmBtn.textContent = options.confirmText || "Continue";
  dom.promptCancelBtn.textContent = options.cancelText || "Cancel";

  if (options.helper) {
    dom.promptHelper.textContent = options.helper;
    dom.promptHelper.classList.remove("hidden");
  }

  if (Array.isArray(options.selectOptions) && options.selectOptions.length) {
    dom.promptInputWrap.classList.add("hidden");
    dom.promptSelectWrap.classList.remove("hidden");
    dom.promptSelectLabel.textContent = options.label || "Choose";
    dom.promptSelect.innerHTML = options.selectOptions.map((item) => {
      const value = typeof item === "string" ? item : item.value;
      const label = typeof item === "string" ? item : item.label;
      const selected = value === options.value ? " selected" : "";
      return `<option value="${escapeHtml(value)}"${selected}>${escapeHtml(label)}</option>`;
    }).join("");
  } else if (options.multiline) {
    dom.promptInputWrap.classList.add("hidden");
    dom.promptTextareaWrap.classList.remove("hidden");
    dom.promptTextareaLabel.textContent = options.label || "Details";
    dom.promptTextarea.placeholder = options.placeholder || "";
    dom.promptTextarea.value = options.value || "";
  } else {
    dom.promptInputWrap.classList.remove("hidden");
    dom.promptInputLabel.textContent = options.label || "Value";
    dom.promptInput.type = options.inputType || "text";
    dom.promptInput.placeholder = options.placeholder || "";
    dom.promptInput.value = options.value || "";
  }

  openDialog(dom.promptModal);
  focusActivePromptField();

  return new Promise((resolve) => {
    state.activePromptResolver = resolve;
  });
}

function clearUiHistory(tag) {
  if (!tag || state.historyOverlayTag !== tag) {
    return;
  }
  state.historyOverlayTag = "";
  if (window.history?.state?.zchatUi === tag) {
    state.suppressNextPopstate = true;
    window.history.back();
  }
}

function handleAppPopState() {
  if (state.suppressNextPopstate) {
    state.suppressNextPopstate = false;
    return;
  }

  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar(true);
    return;
  }

  const openDialogNode = [dom.settingsModal, dom.legalModal, dom.userProfileModal, dom.roomCreatorModal].find((dialog) => dialog?.open);
  if (openDialogNode) {
    closeDialog(openDialogNode, true);
  }
}

function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .toLowerCase();
}

function normalizeSearchText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function deriveUsernameSeed(...values) {
  for (const value of values) {
    const normalized = normalizeUsername(value);
    if (normalized) {
      return normalized.slice(0, 20);
    }
  }
  return `member${Date.now().toString().slice(-6)}`;
}

function getPendingProfileProvision() {
  if (state.pendingProfileProvision?.uid) {
    return state.pendingProfileProvision;
  }

  try {
    const raw = window.sessionStorage.getItem(AUTH_PROFILE_PENDING_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed?.uid) {
      return null;
    }
    state.pendingProfileProvision = parsed;
    return parsed;
  } catch (_error) {
    return null;
  }
}

function setPendingProfileProvision(user, method = "signup") {
  const pending = {
    uid: user?.uid || "",
    email: user?.email || "",
    method,
    createdAt: Date.now()
  };
  state.pendingProfileProvision = pending;
  try {
    window.sessionStorage.setItem(AUTH_PROFILE_PENDING_KEY, JSON.stringify(pending));
  } catch (_error) {
    // Ignore sessionStorage failures.
  }
}

function clearPendingProfileProvision(uid = "") {
  if (!uid || state.pendingProfileProvision?.uid === uid) {
    state.pendingProfileProvision = null;
  }
  try {
    const existing = window.sessionStorage.getItem(AUTH_PROFILE_PENDING_KEY);
    if (!existing) {
      return;
    }
    const parsed = JSON.parse(existing);
    if (!uid || parsed?.uid === uid) {
      window.sessionStorage.removeItem(AUTH_PROFILE_PENDING_KEY);
    }
  } catch (_error) {
    // Ignore sessionStorage failures.
  }
}

function isPendingProfileProvisionAllowed(user) {
  const pending = getPendingProfileProvision();
  return Boolean(pending?.uid && user?.uid && pending.uid === user.uid);
}

function getUserDisplayName(userLike) {
  return String(
    userLike?.displayName ||
    userLike?.fullName ||
    userLike?.name ||
    userLike?.username ||
    ""
  ).trim();
}

function getUserProfilePhoto(userLike) {
  return String(userLike?.photoURL || userLike?.profilePic || "").trim();
}

function getRoomPhoto(roomLike) {
  return String(roomLike?.iconUrl || roomLike?.groupIcon || roomLike?.photoURL || "").trim();
}

function getDefaultRoomPermissions(kind = "group") {
  return {
    postingPolicy: kind === "announcement" ? "staff" : "everyone",
    allowMembersAdd: false,
    allowModeratorsAdd: true,
    allowModeratorsChangeSettings: kind === "study"
  };
}

function buildRoomIdentity(roomLike = {}) {
  return {
    uid: roomLike?.id || roomLike?.ownerId || roomLike?.name || "room",
    displayName: roomLike?.name || roomLike?.kind || "Room"
  };
}

function normalizeUserRecord(uid, userLike = {}) {
  const resolvedUid = uid || userLike?.uid || "";
  const username = normalizeUsername(userLike?.username || userLike?.handle || "");
  const displayName = getUserDisplayName(userLike) || username || "New member";
  const photoURL = getUserProfilePhoto(userLike);
  const displayNameLower = normalizeSearchText(
    userLike?.displayNameLower ||
    userLike?.fullNameLower ||
    displayName
  );

  return {
    ...userLike,
    uid: resolvedUid,
    username,
    usernameLower: normalizeUsername(userLike?.usernameLower || username),
    displayName,
    fullName: String(userLike?.fullName || displayName).trim(),
    displayNameLower,
    fullNameLower: normalizeSearchText(userLike?.fullNameLower || displayNameLower || displayName),
    photoURL,
    profilePic: photoURL,
    isOnline: Boolean(userLike?.isOnline),
    currentMood: normalizeSearchText(userLike?.currentMood || "chill"),
    auraColor: String(userLike?.auraColor || getVibeAuraColor(userLike?.currentMood || "chill")).trim()
  };
}

function isDemoUserRecord(user = {}) {
  const username = String(user?.username || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  const displayName = String(getUserDisplayName(user) || "").trim().toLowerCase();
  return DEMO_USER_PATTERNS.some((pattern) =>
    pattern.test(username) || pattern.test(email) || pattern.test(displayName)
  );
}

function getDisplayNameSearchValue(userLike) {
  return normalizeSearchText(getUserDisplayName(userLike));
}

function getRoomPermissions(room = state.activeRoom) {
  return {
    ...getDefaultRoomPermissions(room?.kind || "group"),
    ...(room?.permissions || {})
  };
}

function getRoomMemberRole(room = state.activeRoom, userId = state.currentUser?.uid) {
  if (!room || !userId) {
    return "member";
  }
  if (room.ownerId === userId) {
    return "owner";
  }
  if (room.roles?.[userId]) {
    return room.roles[userId];
  }
  if (Array.isArray(room.adminIds) && room.adminIds.includes(userId)) {
    return "admin";
  }
  return "member";
}

function isRoomStaff(room = state.activeRoom, userId = state.currentUser?.uid) {
  const role = getRoomMemberRole(room, userId);
  return role === "owner" || role === "admin" || role === "moderator";
}

function hasHostedBackendApi() {
  const runtimeBase =
    typeof window !== "undefined" && typeof window.__ZCHAT_API_BASE__ === "string"
      ? window.__ZCHAT_API_BASE__.trim()
      : "";
  if (runtimeBase) {
    return true;
  }

  const host = typeof window !== "undefined" ? window.location.hostname : "";
  return !host || host === "localhost" || host === "127.0.0.1";
}

function getCloudinaryConfig() {
  const runtimeConfig =
    typeof window !== "undefined" && window.__ZCHAT_CLOUDINARY__ && typeof window.__ZCHAT_CLOUDINARY__ === "object"
      ? window.__ZCHAT_CLOUDINARY__
      : {};

  return {
    cloudName: String(runtimeConfig.cloudName || runtimeConfig.cloud_name || "").trim(),
    uploadPreset: String(runtimeConfig.uploadPreset || runtimeConfig.upload_preset || "").trim(),
    folder: String(runtimeConfig.folder || CLOUDINARY_BASE_FOLDER).trim() || CLOUDINARY_BASE_FOLDER
  };
}

function hasCloudinaryConfig() {
  const config = getCloudinaryConfig();
  return Boolean(config.cloudName && config.uploadPreset);
}

function assertCloudinaryReady() {
  if (hasCloudinaryConfig()) {
    return;
  }
  throw new Error("Cloudinary is not configured yet. Add window.__ZCHAT_CLOUDINARY__ with cloudName and uploadPreset in index.html or before script.js loads.");
}

function validateUsername(value) {
  return /^[a-z0-9_]{3,20}$/.test(value);
}

function getFriendlyAuthError(error) {
  const code = error?.code || error?.message || "";
  const map = {
    "auth/invalid-email": "Please use a valid email address.",
    "auth/user-not-found": "No account was found with that email.",
    "auth/wrong-password": "The password is incorrect.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/email-already-in-use": "That email is already registered.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/popup-blocked": "Allow popups to continue with Google sign-in.",
    "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
      "auth/network-request-failed": "Network issue detected. Please check your connection.",
      "auth/too-many-requests": "Too many attempts were made. Please wait a moment and try again.",
      "username-taken": "That username is already taken.",
      "legal-consent-required": "You must accept the Terms and Privacy Policy first.",
      "username-selection-failed": "We could not reserve a valid username. Please try again.",
      "Choose a username to finish Google sign-in.": "Choose a username to finish Google sign-in.",
      "missing-profile-document": "Your account profile is incomplete. Please sign in again to finish setup.",
      "Your account profile is missing. Please sign in again or use Google sign-in to finish setup.": "Your account profile is incomplete. Please sign in again to finish setup."
    };
  return map[code] || "We could not complete that authentication request.";
}

function getFriendlyCallError(error, fallbackMessage) {
  const name = error?.name || "";
  if (name === "NotAllowedError") {
    return "Permission was denied. Please allow access and try again.";
  }
  if (name === "NotFoundError") {
    return "A required camera or microphone was not found on this device.";
  }
  if (name === "NotReadableError") {
    return "Your camera or microphone is already being used by another app.";
  }
  if (name === "AbortError") {
    return "The call media request was interrupted. Please try again.";
  }
  if (name === "SecurityError") {
    return "Calls require a secure localhost or HTTPS connection.";
  }
  return fallbackMessage || "The call could not be completed.";
}

function getEffectiveRtcConfig() {
  return rtcConfig && typeof rtcConfig === "object"
    ? rtcConfig
    : {
        iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
        iceCandidatePoolSize: 10,
        iceTransportPolicy: "all"
      };
}

function hasTurnRelayConfigured() {
  return getEffectiveRtcConfig().iceServers.some((server) => {
    const urls = Array.isArray(server?.urls) ? server.urls : [server?.urls];
    return urls.some((url) => String(url || "").startsWith("turn:") || String(url || "").startsWith("turns:"));
  });
}

function warnMissingTurnSupport() {
  if (state.call.relayWarningShown || hasTurnRelayConfigured()) {
    return;
  }
  state.call.relayWarningShown = true;
  showToast("TURN is not configured yet, so calls may fail on strict mobile or carrier networks.", "info");
}

function getCandidateBucketName(role, local = true) {
  if (role === "caller") {
    return local ? "callerCandidates" : "calleeCandidates";
  }
  return local ? "calleeCandidates" : "callerCandidates";
}

async function cleanupCallCandidateBuckets(callId) {
  if (!callId) {
    return;
  }
  const bucketNames = ["callerCandidates", "calleeCandidates", "offerCandidates", "answerCandidates"];
  await Promise.allSettled(bucketNames.map(async (bucketName) => {
    const snapshot = await getDocs(collection(db, "calls", callId, bucketName)).catch(() => null);
    if (!snapshot) {
      return;
    }
    await Promise.allSettled(snapshot.docs.map((candidateDoc) => deleteDoc(candidateDoc.ref).catch(() => {})));
  }));
}

async function writeCallStatus(callId, payload = {}) {
  if (!callId) {
    return;
  }
  await updateDoc(doc(db, "calls", callId), {
    ...payload,
    updatedAt: serverTimestamp()
  }).catch(() => {});
}

async function markCallBusy(callId) {
  await writeCallStatus(callId, {
    status: "busy",
    endedAt: serverTimestamp(),
    reason: "busy"
  });
}

function toMillis(value) {
  if (!value) {
    return 0;
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "object") {
    const seconds = Number(value._seconds ?? value.seconds ?? NaN);
    const nanos = Number(value._nanoseconds ?? value.nanoseconds ?? 0);
    if (Number.isFinite(seconds)) {
      return (seconds * 1000) + Math.round(nanos / 1000000);
    }
  }
  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  return 0;
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTime(timestamp) {
  const value = toMillis(timestamp);
  if (!value) {
    return "now";
  }
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit"
  }).format(value);
}

function formatTimeAgo(timestamp) {
  const value = toMillis(timestamp);
  if (!value) {
    return "just now";
  }
  const difference = Date.now() - value;
  const minutes = Math.max(0, Math.round(difference / 60000));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.round(hours / 24);
  if (days < 7) {
    return `${days}d ago`;
  }
  return formatTime(timestamp);
}

function formatLastSeen(timestamp) {
  const value = toMillis(timestamp);
  if (!value) {
    return "Last seen recently";
  }
  const difference = Date.now() - value;
  const minutes = Math.max(1, Math.round(difference / 60000));
  if (minutes < 60) {
    return `Last seen ${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `Last seen ${hours}h ago`;
  }
  const days = Math.round(hours / 24);
  return `Last seen ${days}d ago`;
}

function presenceLabel(user) {
  if (!user) {
    return "Offline";
  }
  const settings = user.settings || {};
  if (user.isOnline && settings.onlineStatus !== false) {
    return "Online";
  }
  const visibility = settings.lastSeen || "everyone";
  if (visibility === "nobody") {
    return "Last seen hidden";
  }
  return formatLastSeen(user.lastSeen);
}

function sortedPair(first, second) {
  return [first, second].sort((left, right) => left.localeCompare(right));
}

function conversationIdForUsers(first, second) {
  const [left, right] = sortedPair(first, second);
  return `direct_${left}_${right}`;
}

function getPeerIdFromConversation(conversation) {
  if (!conversation || !Array.isArray(conversation.members)) {
    return null;
  }
  return conversation.members.find((uid) => uid !== state.currentUser?.uid) || null;
}

function getUserFromCache(uid) {
  const user = state.userMap.get(uid) || null;
  return user && !isDemoUserRecord(user) ? user : null;
}

async function fetchUserProfile(uid) {
  if (!uid) {
    return null;
  }
  if (state.userMap.has(uid)) {
    return state.userMap.get(uid);
  }
  const snapshot = await getDoc(doc(db, "users", uid));
  if (!snapshot.exists()) {
    return null;
  }
  const profile = snapshot.data();
  const normalizedProfile = normalizeUserRecord(uid, profile);
  if (isDemoUserRecord(normalizedProfile)) {
    return null;
  }
  state.userMap.set(uid, normalizedProfile);
  return normalizedProfile;
}

function autoResizeComposer() {
  dom.messageInput.style.height = "auto";
  dom.messageInput.style.height = `${Math.min(dom.messageInput.scrollHeight, 140)}px`;
  syncComposerInteractiveState();
}

function getAllStickerItems() {
  return Object.entries(STICKER_PACKS).flatMap(([category, items]) =>
    items.map((item) => ({ ...item, category }))
  );
}

function getAllEmojiItems() {
  return Object.entries(EMOJI_GROUPS).flatMap(([category, items]) =>
    items.map((item) => ({ ...item, category }))
  );
}

function getAllGifItems() {
  return GIF_LIBRARY.map((item) => ({ ...item, previewUrl: item.url }));
}

function loadRecentStickers() {
  try {
    const raw = window.localStorage.getItem("zchat_recent_stickers");
    const parsed = JSON.parse(raw || "[]");
    state.recentStickers = Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch (_error) {
    state.recentStickers = [];
  }
}

function loadRecentEmojis() {
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    state.recentEmojis = Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch (_error) {
    state.recentEmojis = [];
  }
}

function loadRecentGifs() {
  try {
    const raw = window.localStorage.getItem(RECENT_GIFS_STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    state.recentGifs = Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch (_error) {
    state.recentGifs = [];
  }
}

function persistRecentStickers() {
  try {
    window.localStorage.setItem("zchat_recent_stickers", JSON.stringify(state.recentStickers.slice(0, 8)));
  } catch (_error) {
    // Ignore storage quota/privacy failures.
  }
}

function persistRecentEmojis() {
  try {
    window.localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(state.recentEmojis.slice(0, 12)));
  } catch (_error) {
    // Ignore storage quota/privacy failures.
  }
}

function persistRecentGifs() {
  try {
    window.localStorage.setItem(RECENT_GIFS_STORAGE_KEY, JSON.stringify(state.recentGifs.slice(0, 8)));
  } catch (_error) {
    // Ignore storage quota/privacy failures.
  }
}

function rememberRecentSticker(sticker) {
  if (!sticker?.id) {
    return;
  }
  state.recentStickers = [
    sticker,
    ...state.recentStickers.filter((item) => item.id !== sticker.id)
  ].slice(0, 8);
  persistRecentStickers();
  renderStickerSheet();
}

function rememberRecentEmoji(emojiItem) {
  if (!emojiItem?.id) {
    return;
  }
  state.recentEmojis = [
    emojiItem,
    ...state.recentEmojis.filter((item) => item.id !== emojiItem.id)
  ].slice(0, 12);
  persistRecentEmojis();
}

function rememberRecentGif(gif) {
  if (!gif?.id) {
    return;
  }
  state.recentGifs = [
    gif,
    ...state.recentGifs.filter((item) => item.id !== gif.id)
  ].slice(0, 8);
  persistRecentGifs();
  renderStickerSheet();
}

function loadRecentSearches() {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    state.recentSearches = Array.isArray(parsed)
      ? parsed.map((value) => String(value || "").trim()).filter(Boolean).slice(0, 6)
      : [];
  } catch (_error) {
    state.recentSearches = [];
  }
}

function persistRecentSearches() {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(state.recentSearches.slice(0, 6)));
  } catch (_error) {
    // Ignore storage quota/privacy failures.
  }
}

function rememberRecentSearch(value) {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return;
  }
  state.recentSearches = [
    normalized,
    ...state.recentSearches.filter((entry) => normalizeSearchText(entry) !== normalizeSearchText(normalized))
  ].slice(0, 6);
  persistRecentSearches();
}

function suggestStickersFromText(text) {
  const normalized = normalizeSearchText(text);
  if (!normalized) {
    return [];
  }
  return getAllStickerItems()
    .filter((sticker) => sticker.keywords.some((keyword) => normalized.includes(normalizeSearchText(keyword))))
    .slice(0, 4);
}

function renderStickerSuggestions() {
  if (!dom.stickerSuggestions) {
    return;
  }
  const suggestions = state.stickerSuggestions || [];
  if (!suggestions.length) {
    dom.stickerSuggestions.innerHTML = "";
    dom.stickerSuggestions.classList.add("hidden");
    return;
  }

  dom.stickerSuggestions.innerHTML = suggestions.map((sticker) => `
    <button class="sticker-suggestion-chip" type="button" data-sticker-id="${escapeHtml(sticker.id)}">
      <span>${escapeHtml(sticker.emoji)}</span>
      <strong>${escapeHtml(sticker.label)}</strong>
    </button>
  `).join("");

  dom.stickerSuggestions.querySelectorAll("[data-sticker-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const sticker = getAllStickerItems().find((item) => item.id === button.dataset.stickerId);
      if (sticker) {
        sendStickerMessage(sticker).catch(() => {});
      }
    });
  });
  dom.stickerSuggestions.classList.remove("hidden");
}

function renderStickerSheet() {
  if (!dom.stickerCategories || !dom.stickerPackGrid || !dom.stickerRecents || !dom.stickerRecentsWrap) {
    return;
  }

  const activeTab = state.activeMediaTab || "emoji";
  ensureActiveMediaCategory();
  const searchTerm = normalizeSearchText(state.mediaSearchTerm);
  const categoryMap = getMediaCategoryMap(activeTab);
  const categories = Object.keys(categoryMap);
  const categoryTitle = activeTab === "gif" ? "motion picks" : activeTab === "emoji" ? "emoji vibes" : "sticker packs";

  if (dom.mediaPickerTitle) {
    dom.mediaPickerTitle.textContent = activeTab === "gif" ? "Drop a moving vibe" : activeTab === "emoji" ? "Emoji that hits right" : "Pick a sticker vibe";
  }
  if (dom.mediaPickerStatus) {
    dom.mediaPickerStatus.textContent = activeTab === "gif"
      ? (globalThis?.__ZCHAT_GIF_PROVIDER__?.apiKey
        ? "Live GIF mode is ready. Showing your built-in trending deck first."
        : "Using the built-in motion deck right now. You can add a live GIF API later without breaking chat.")
      : activeTab === "emoji"
        ? "Tap once to insert. Your recent emoji stays ready for the next reply."
        : "One tap sends a sticker instantly. Matching sticker suggestions still react to what you type.";
  }
  if (dom.mediaSearchInput) {
    dom.mediaSearchInput.placeholder = activeTab === "gif"
      ? "Search GIF moods, reactions, or vibes"
      : activeTab === "emoji"
        ? "Search emoji by mood or keyword"
        : "Search sticker packs";
    dom.mediaSearchInput.value = state.mediaSearchTerm || "";
  }
  if (dom.mediaPickerTabs) {
    dom.mediaPickerTabs.innerHTML = [
      { id: "emoji", label: "Emoji" },
      { id: "sticker", label: "Stickers" },
      { id: "gif", label: "GIFs" }
    ].map((tab) => `
      <button class="section-tab ${activeTab === tab.id ? "active" : ""}" type="button" data-media-tab="${tab.id}">
        ${escapeHtml(tab.label)}
      </button>
    `).join("");
    dom.mediaPickerTabs.querySelectorAll("[data-media-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        state.activeMediaTab = button.dataset.mediaTab || "emoji";
        state.mediaSearchTerm = "";
        ensureActiveMediaCategory();
        renderStickerSheet();
      });
    });
  }

  dom.stickerCategories.innerHTML = categories.map((category) => `
    <button class="section-tab ${state.activeStickerCategory === category ? "active" : ""}" type="button" data-sticker-category="${escapeHtml(category)}">
      ${escapeHtml(formatMediaCategoryLabel(category))}
    </button>
  `).join("");

  dom.stickerCategories.querySelectorAll("[data-sticker-category]").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeStickerCategory = button.dataset.stickerCategory || categories[0] || "";
      renderStickerSheet();
    });
  });

  const mediaItems = (categoryMap[state.activeStickerCategory] || []).filter((item) => mediaItemMatchesSearch(item, searchTerm));
  const recentItems = getRecentMediaItems(activeTab);

  if (activeTab === "gif") {
    const trendingItems = getAllGifItems()
      .filter((item) => mediaItemMatchesSearch(item, searchTerm))
      .slice(0, 4);
    if (dom.mediaTrendingWrap && dom.mediaTrendingGrid) {
      dom.mediaTrendingWrap.classList.toggle("hidden", !trendingItems.length);
      dom.mediaTrendingGrid.innerHTML = trendingItems.map((gif) => `
        <button class="sticker-card media-gif-card" type="button" data-gif-id="${escapeHtml(gif.id)}">
          <img src="${escapeHtml(gif.previewUrl || gif.url)}" alt="${escapeHtml(gif.title)}" loading="lazy">
          <strong>${escapeHtml(gif.title)}</strong>
        </button>
      `).join("");
      dom.mediaTrendingGrid.querySelectorAll("[data-gif-id]").forEach((button) => {
        button.addEventListener("click", () => {
          const gif = getAllGifItems().find((item) => item.id === button.dataset.gifId);
          if (gif) {
            sendGifMessage(gif).catch(() => {});
          }
        });
      });
    }
    dom.stickerPackGrid.innerHTML = mediaItems.length ? mediaItems.map((gif) => `
      <button class="sticker-card media-gif-card" type="button" data-gif-id="${escapeHtml(gif.id)}">
        <img src="${escapeHtml(gif.previewUrl || gif.url)}" alt="${escapeHtml(gif.title)}" loading="lazy">
        <strong>${escapeHtml(gif.title)}</strong>
        <small>${escapeHtml(categoryTitle)}</small>
      </button>
    `).join("") : renderMediaEmptyState("No GIFs matched that vibe. Try another keyword.");
    dom.stickerPackGrid.querySelectorAll("[data-gif-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const gif = getAllGifItems().find((item) => item.id === button.dataset.gifId);
        if (gif) {
          sendGifMessage(gif).catch(() => {});
        }
      });
    });
  } else if (activeTab === "emoji") {
    if (dom.mediaTrendingWrap) {
      dom.mediaTrendingWrap.classList.add("hidden");
    }
    dom.stickerPackGrid.innerHTML = mediaItems.length ? mediaItems.map((emojiItem) => `
      <button class="sticker-card emoji-card" type="button" data-emoji-id="${escapeHtml(emojiItem.id)}">
        <span class="sticker-emoji">${escapeHtml(emojiItem.emoji)}</span>
        <strong>${escapeHtml(emojiItem.label)}</strong>
        <small>${escapeHtml(categoryTitle)}</small>
      </button>
    `).join("") : renderMediaEmptyState("No emoji matched that search. Try a mood like chill or hype.");
    dom.stickerPackGrid.querySelectorAll("[data-emoji-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const emojiItem = getAllEmojiItems().find((item) => item.id === button.dataset.emojiId);
        if (emojiItem) {
          insertEmojiIntoComposer(emojiItem);
        }
      });
    });
  } else {
    if (dom.mediaTrendingWrap) {
      dom.mediaTrendingWrap.classList.add("hidden");
    }
    dom.stickerPackGrid.innerHTML = mediaItems.length ? mediaItems.map((sticker) => `
      <button class="sticker-card" type="button" data-sticker-id="${escapeHtml(sticker.id)}">
        <span class="sticker-emoji">${escapeHtml(sticker.emoji)}</span>
        <strong>${escapeHtml(sticker.label)}</strong>
        <small>${escapeHtml(categoryTitle)}</small>
      </button>
    `).join("") : renderMediaEmptyState("No stickers matched that keyword. Try a different mood.");
    dom.stickerPackGrid.querySelectorAll("[data-sticker-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const sticker = getAllStickerItems().find((item) => item.id === button.dataset.stickerId);
        if (sticker) {
          sendStickerMessage(sticker).catch(() => {});
        }
      });
    });
  }

  if (recentItems.length) {
    dom.stickerRecentsWrap.classList.remove("hidden");
    dom.stickerRecents.innerHTML = recentItems.map((item) => {
      if (activeTab === "gif") {
        return `
          <button class="sticker-card recent media-gif-card" type="button" data-recent-gif-id="${escapeHtml(item.id)}">
            <img src="${escapeHtml(item.previewUrl || item.url)}" alt="${escapeHtml(item.title)}" loading="lazy">
          </button>
        `;
      }
      return `
        <button class="sticker-card recent ${activeTab === "emoji" ? "emoji-card" : ""}" type="button" data-recent-media-id="${escapeHtml(item.id)}">
          <span class="sticker-emoji">${escapeHtml(item.emoji || "✨")}</span>
        </button>
      `;
    }).join("");
    dom.stickerRecents.querySelectorAll("[data-recent-media-id]").forEach((button) => {
      button.addEventListener("click", () => {
        if (activeTab === "emoji") {
          const emojiItem = getAllEmojiItems().find((item) => item.id === button.dataset.recentMediaId)
            || state.recentEmojis.find((item) => item.id === button.dataset.recentMediaId);
          if (emojiItem) {
            insertEmojiIntoComposer(emojiItem);
          }
          return;
        }
        const sticker = getAllStickerItems().find((item) => item.id === button.dataset.recentMediaId)
          || state.recentStickers.find((item) => item.id === button.dataset.recentMediaId);
        if (sticker) {
          sendStickerMessage(sticker).catch(() => {});
        }
      });
    });
    dom.stickerRecents.querySelectorAll("[data-recent-gif-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const gif = getAllGifItems().find((item) => item.id === button.dataset.recentGifId)
          || state.recentGifs.find((item) => item.id === button.dataset.recentGifId);
        if (gif) {
          sendGifMessage(gif).catch(() => {});
        }
      });
    });
  } else {
    dom.stickerRecentsWrap.classList.add("hidden");
    dom.stickerRecents.innerHTML = "";
  }
}

function setSelectedComposerAttachment(file, kind, extra = {}) {
  if (!file) {
    clearSelectedComposerAttachment();
    return;
  }

  const previousPreviewUrl = state.selectedComposerAttachment?.previewUrl;
  if (previousPreviewUrl) {
    URL.revokeObjectURL(previousPreviewUrl);
  }

  const previewUrl = file.type?.startsWith("image/") ? URL.createObjectURL(file) : "";

  state.selectedComposerAttachment = {
    file,
    kind,
    previewName: file.name || extra.previewName || `${kind} attachment`,
    previewSize: file.size || 0,
    mimeType: file.type || extra.mimeType || "",
    previewUrl,
    ...extra
  };
  syncComposerInteractiveState();
}

function clearSelectedComposerAttachment() {
  if (state.selectedComposerAttachment?.previewUrl) {
    URL.revokeObjectURL(state.selectedComposerAttachment.previewUrl);
  }
  state.selectedComposerAttachment = null;
  if (dom.imageUploadInput) {
    dom.imageUploadInput.value = "";
  }
  if (dom.cameraUploadInput) {
    dom.cameraUploadInput.value = "";
  }
  if (dom.audioUploadInput) {
    dom.audioUploadInput.value = "";
  }
  if (dom.documentUploadInput) {
    dom.documentUploadInput.value = "";
  }
  setAttachmentUploadProgress(null);
  syncComposerInteractiveState();
}

function setAttachmentUploadProgress(progressPercent = null) {
  if (!dom.attachmentUploadProgress || !dom.attachmentUploadBar) {
    return;
  }

  const hasProgress = typeof progressPercent === "number" && Number.isFinite(progressPercent);
  dom.attachmentUploadProgress.classList.toggle("hidden", !hasProgress);
  dom.attachmentUploadBar.style.width = hasProgress
    ? `${Math.max(0, Math.min(progressPercent, 100))}%`
    : "0%";
}

function syncComposerInteractiveState() {
  if (!dom.messageInput || !dom.sendMessageBtn || !dom.composerForm || !dom.micMessageBtn) {
    return;
  }
  const hasText = Boolean(dom.messageInput.value.trim());
  const hasAttachment = Boolean(state.selectedComposerAttachment);
  const hasContent = hasText || hasAttachment;
  dom.composerForm.classList.toggle("has-content", hasContent);
  dom.sendMessageBtn.classList.toggle("ready", hasContent);
  dom.sendMessageBtn.classList.toggle("hidden", !hasContent);
  dom.micMessageBtn.classList.toggle("hidden", hasContent);

  if (dom.attachmentPreviewBar && dom.attachmentPreviewText) {
      if (state.selectedComposerAttachment) {
        const attachment = state.selectedComposerAttachment;
        const sizeKb = attachment.previewSize ? ` - ${Math.max(1, Math.round(attachment.previewSize / 1024))} KB` : "";
        dom.attachmentPreviewText.textContent = `${attachment.previewName}${sizeKb}`;
        dom.attachmentPreviewBar.classList.remove("hidden");
        if (dom.attachmentPreviewImage) {
          const showImagePreview = Boolean(attachment.previewUrl && attachment.mimeType?.startsWith("image/"));
          dom.attachmentPreviewImage.classList.toggle("hidden", !showImagePreview);
          dom.attachmentPreviewImage.src = showImagePreview ? attachment.previewUrl : "";
        }
        if (dom.attachmentUploadProgress && !dom.attachmentUploadProgress.classList.contains("hidden")) {
          dom.attachmentPreviewText.textContent = `${attachment.previewName}${sizeKb} - uploading...`;
        }
      } else {
        dom.attachmentPreviewBar.classList.add("hidden");
        dom.attachmentPreviewText.textContent = "";
        if (dom.attachmentPreviewImage) {
          dom.attachmentPreviewImage.classList.add("hidden");
          dom.attachmentPreviewImage.removeAttribute("src");
        }
        setAttachmentUploadProgress(null);
      }
    }

  state.stickerSuggestions = suggestStickersFromText(dom.messageInput.value);
  renderStickerSuggestions();
}

function togglePasswordField(input, button) {
  if (!input || !button) {
    return;
  }

  const nextType = input.type === "password" ? "text" : "password";
  input.type = nextType;
  button.textContent = nextType === "password" ? "Show" : "Hide";
}

function evaluatePasswordStrength(password) {
  const value = String(password || "");
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;

  if (!value) {
    return { width: "0%", label: "Password strength", hint: "Use 8+ characters with uppercase, number, and symbol.", tone: "idle" };
  }
  if (score <= 2) {
    return { width: "34%", label: "Weak", hint: "Add an uppercase letter, number, and symbol.", tone: "weak" };
  }
  if (score <= 4) {
    return { width: "68%", label: "Good", hint: "Almost there. Add a little more complexity for better protection.", tone: "good" };
  }
  return { width: "100%", label: "Strong", hint: "This password looks strong and ready to use.", tone: "strong" };
}

function updatePasswordStrengthUi() {
  if (!dom.signupPasswordStrengthBar || !dom.signupPasswordStrengthLabel || !dom.signupPasswordStrengthHint) {
    return;
  }
  const strength = evaluatePasswordStrength(dom.signupPassword?.value || "");
  dom.signupPasswordStrengthBar.style.width = strength.width;
  dom.signupPasswordStrengthBar.dataset.tone = strength.tone;
  dom.signupPasswordStrengthLabel.textContent = strength.label;
  dom.signupPasswordStrengthHint.textContent = strength.hint;
}

function updateConfirmPasswordUi() {
  if (!dom.signupConfirmFeedback) {
    return;
  }
  const password = dom.signupPassword?.value || "";
  const confirmPassword = dom.signupConfirmPassword?.value || "";
  if (!confirmPassword) {
    dom.signupConfirmFeedback.textContent = "Re-enter your password to confirm it.";
    dom.signupConfirmFeedback.dataset.tone = "idle";
    return;
  }
  if (password === confirmPassword) {
    dom.signupConfirmFeedback.textContent = "Passwords match.";
    dom.signupConfirmFeedback.dataset.tone = "success";
    return;
  }
  dom.signupConfirmFeedback.textContent = "Passwords do not match yet.";
  dom.signupConfirmFeedback.dataset.tone = "error";
}

function closeSidebar(fromHistory = false) {
  if (fromHistory) {
    state.historyOverlayTag = "";
  } else {
    clearUiHistory("sidebar");
  }
  dom.sidebar.classList.remove("open");
  dom.drawerOverlay.hidden = true;
}

function openSidebar() {
  pushUiHistory("sidebar");
  dom.sidebar.classList.add("open");
  dom.drawerOverlay.hidden = false;
}

function applyOfflineState() {
  dom.offlineBanner.classList.toggle("hidden", navigator.onLine);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightMatch(value, query) {
  const source = String(value ?? "");
  const term = String(query || "").trim();
  if (!term) {
    return escapeHtml(source);
  }
  const matcher = new RegExp(`(${escapeRegExp(term)})`, "ig");
  return escapeHtml(source).replace(matcher, "<mark>$1</mark>");
}

function formatMessageDayLabel(timestamp) {
  const millis = toMillis(timestamp);
  if (!millis) {
    return "Today";
  }
  const date = new Date(millis);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const stamp = date.toDateString();
  if (stamp === today.toDateString()) {
    return "Today";
  }
  if (stamp === yesterday.toDateString()) {
    return "Yesterday";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric"
  }).format(date);
}

function getRoomThemeBadge(kind = "group") {
  if (kind === "study") {
    return "Focus";
  }
  if (kind === "gaming") {
    return "Squad";
  }
  if (kind === "voice") {
    return "Live";
  }
  if (kind === "announcement") {
    return "Broadcast";
  }
  return "Crew";
}

function getRoomActivityLabel(room = {}) {
  const lastMillis = toMillis(room.lastMessage?.createdAt || room.updatedAt);
  if (!lastMillis) {
    return "Fresh room";
  }
  const minutes = Math.max(0, Math.round((Date.now() - lastMillis) / 60000));
  if (minutes < 2) {
    return "Active now";
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  return "Quiet today";
}

function renderSearchDiscovery() {
  if (!dom.dashboardSearchDiscovery) {
    return;
  }

  const trendingRooms = state.rooms
    .slice()
    .sort((left, right) => toMillis(right.lastMessage?.createdAt || right.updatedAt) - toMillis(left.lastMessage?.createdAt || left.updatedAt))
    .slice(0, 3);
  const chips = [
    ...state.recentSearches.map((term) => ({ type: "search", value: term })),
    ...trendingRooms.map((room) => ({ type: "room", value: room.name || "Room", roomId: room.id }))
  ].slice(0, 6);

  if (!chips.length) {
    dom.dashboardSearchDiscovery.innerHTML = `
      <button class="discovery-chip" type="button" data-discovery-action="focus-search">Search friends</button>
      <button class="discovery-chip" type="button" data-discovery-action="focus-search">Gaming rooms</button>
      <button class="discovery-chip" type="button" data-discovery-action="focus-search">Study squad</button>
    `;
  } else {
    dom.dashboardSearchDiscovery.innerHTML = chips.map((chip) => `
      <button class="discovery-chip ${chip.type === "room" ? "room" : ""}" type="button" data-discovery-action="${chip.type}" data-room-id="${escapeHtml(chip.roomId || "")}" data-value="${escapeHtml(chip.value)}">
        ${escapeHtml(chip.type === "room" ? `# ${chip.value}` : chip.value)}
      </button>
    `).join("");
  }

  dom.dashboardSearchDiscovery.querySelectorAll(".discovery-chip").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.discoveryAction || "search";
      const value = button.dataset.value || "";
      if (action === "room" && button.dataset.roomId) {
        setActiveSection("rooms");
        activateRoom(button.dataset.roomId).catch(() => {});
        return;
      }
      openSidebar();
      if (dom.userSearch) {
        dom.userSearch.value = value;
        state.searchTerm = value;
        updateUserSearchUi();
        renderContacts();
        renderConversationList();
        renderRooms();
      }
      runUserSearch(value).catch(() => {});
      window.setTimeout(() => {
        dom.userSearch?.focus();
        if (!value) {
          dom.userSearch?.select();
        }
      }, 80);
    });
  });
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentPlan() {
  return state.profile?.plan || "free";
}

function shouldRememberSession() {
  return dom.rememberMeCheckbox?.checked !== false;
}

function isGoogleAccount(user) {
  return Array.isArray(user?.providerData) && user.providerData.some((entry) => entry?.providerId === "google.com");
}

function formatPlanName(plan) {
  if (plan === "premium") {
    return "Premium";
  }
  if (plan === "moderate") {
    return "Moderate";
  }
  return "Free";
}

function getPlanRank(plan) {
  if (plan === "premium") {
    return 2;
  }
  if (plan === "moderate") {
    return 1;
  }
  return 0;
}

function getAiLimitForPlan(plan) {
  if (plan === "premium") {
    return 999;
  }
  if (plan === "moderate") {
    return 20;
  }
  return 5;
}

function getRoomCreationLimit(plan) {
  if (plan === "premium") {
    return 999;
  }
  if (plan === "moderate") {
    return 8;
  }
  return 2;
}

function getUploadLimitBytes(kind) {
  const rank = getPlanRank(getCurrentPlan());
  if (kind === "image") {
    if (rank >= 2) return 50 * 1024 * 1024;
    if (rank >= 1) return 20 * 1024 * 1024;
    return 10 * 1024 * 1024;
  }
  if (rank >= 2) {
    return 250 * 1024 * 1024;
  }
  if (rank >= 1) {
    return 80 * 1024 * 1024;
  }
  return 0;
}

function formatBytes(value) {
  const bytes = Number(value || 0);
  if (bytes >= 1024 * 1024) {
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 102.4) / 10} KB`;
  }
  return `${bytes} B`;
}

function featureAllowed(feature) {
  const plan = getCurrentPlan();
  const rank = getPlanRank(plan);
  const rules = {
    voiceCall: true,
    videoCall: rank >= 1,
    screenShare: SCREEN_SHARE_ENABLED && rank >= 2,
    aiFull: rank >= 1,
    gamingRoom: rank >= 2,
    advancedMedia: rank >= 1,
    imageUpload: true
  };
  return rules[feature] ?? true;
}

function showUpgradePrompt(message) {
  showToast(message, "info");
  setActiveSection("premium");
}

function updateUserSearchUi(message = "") {
  if (!dom.userSearchHint) {
    return;
  }

  if (message) {
    dom.userSearchHint.textContent = message;
    dom.userSearchHint.classList.toggle("loading", state.userSearchLoading);
    return;
  }

  const term = normalizeSearchText(state.searchTerm || "");
  if (state.userSearchLoading && term) {
    dom.userSearchHint.textContent = "Searching people...";
    dom.userSearchHint.classList.add("loading");
    return;
  }

  dom.userSearchHint.classList.remove("loading");
  if (!term) {
    dom.userSearchHint.textContent = "Search by username or display name.";
    return;
  }

  const visibleCount = getVisibleUserSearchResults().length;
  dom.userSearchHint.textContent = visibleCount
    ? `${visibleCount} result${visibleCount === 1 ? "" : "s"} found`
    : "No users found";
}

function renderPlanSummary() {
  const plan = getCurrentPlan();
  const currentRank = getPlanRank(plan);
  const titleMap = {
    free: "Free Plan",
    moderate: "Moderate Plan",
    premium: "Premium Plan"
  };
  const limit = getAiLimitForPlan(plan);
  const usage = state.aiUsageToday || 0;

  if (dom.planStatusTitle) {
    dom.planStatusTitle.textContent = titleMap[plan] || "Free Plan";
  }
  if (dom.planBadge) {
    dom.planBadge.textContent = plan.toUpperCase();
  }
  if (dom.aiUsageValue) {
    dom.aiUsageValue.textContent = `${usage} / ${limit === 999 ? "unlimited" : limit}`;
  }
  if (dom.lockedFeatureList) {
    const items = [];
    if (currentRank === 0) {
      items.push("Moderate unlocks video calling, richer media uploads, more room capacity, and a larger daily AI quota.");
      items.push("Premium adds gaming rooms, the highest AI quota, and the premium badge.");
    } else if (currentRank === 1) {
      items.push("Premium adds gaming rooms, the highest AI quota, and the premium badge.");
    }
    if (!hasHostedBackendApi()) items.push("Payments need a deployed backend API before upgrades can run on static hosting.");
    dom.lockedFeatureList.innerHTML = items.length
      ? items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")
      : "<li>All premium features are unlocked for your account.</li>";
  }

  [
    { button: dom.buyModerateBtn, planId: "moderate", busyLabel: "Starting..." },
    { button: dom.buyPremiumBtn, planId: "premium", busyLabel: "Starting..." }
  ].forEach(({ button, planId, busyLabel }) => {
    if (!button) {
      return;
    }

    if (!button.dataset.defaultLabel) {
      button.dataset.defaultLabel = button.textContent.trim();
    }

    const targetRank = getPlanRank(planId);
    const alreadyIncluded = currentRank >= targetRank;
    button.disabled = alreadyIncluded || Boolean(state.paymentInFlight);

    if (state.paymentInFlight === planId) {
      button.textContent = busyLabel;
    } else if (alreadyIncluded) {
      button.textContent = currentRank === targetRank ? "Current plan" : "Included";
    } else if (!PAYMENTS_LIVE_ENABLED || !hasHostedBackendApi()) {
      button.textContent = "Preview";
    } else {
      button.textContent = button.dataset.defaultLabel;
    }
  });

  const pricingOptions = document.querySelectorAll(".pricing-grid .price-option");
  const pricingCopy = [
    {
      price: "\u20B90",
      description: "Messaging and voice chat, plus up to 2 group or study rooms."
    },
    {
      price: "\u20B949",
      description: "Video calling, richer media uploads, more AI usage, and bigger room capacity."
    },
    {
      price: "\u20B999",
      description: "Screen sharing, gaming rooms, smart tools, and the fullest Nexify Connect experience."
    }
  ];
  pricingCopy.forEach((item, index) => {
    const option = pricingOptions[index];
    if (!option) {
      return;
    }
    const priceNode = option.querySelector("h4");
    const descriptionNode = option.querySelector("p:not(.plan-tag):not(.plan-spotlight)");
    if (priceNode) {
      priceNode.textContent = item.price;
    }
    if (descriptionNode) {
      descriptionNode.textContent = item.description;
    }
  });
  renderDashboardSummary();
  renderSettingsPanel();
}

function animatePanelIn(panel) {
  if (!panel) {
    return;
  }
  panel.classList.remove("panel-enter");
  void panel.offsetWidth;
  panel.classList.add("panel-enter");
}

async function startCallWithUser(userId, type) {
  const opened = await openConversationWithUser(userId);
  if (!opened) {
    return false;
  }
  await startCall(type);
  return true;
}

function attachRippleEffect(event) {
  const target = event.target.closest(".button, .icon-button, .section-tab, .conversation-card, .profile-summary");
  if (!target || target.disabled) {
    return;
  }
  const rect = target.getBoundingClientRect();
  const ripple = document.createElement("span");
  ripple.className = "ui-ripple";
  const size = Math.max(rect.width, rect.height) * 1.15;
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
  target.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 360);
}

function applyTheme(themeId) {
  const aliases = {
    aurora: "amoled",
    midnight: "midnight-purple",
    ember: "cyber"
  };
  const resolvedTheme = aliases[String(themeId || "").trim()] || themeId || "amoled";
  document.body.dataset.theme = resolvedTheme;
}

function setActiveSection(section) {
  state.activeSection = section;
  document.body.dataset.activeSection = section;
  closeAttachmentSheet();
  closeStickerSheet();
  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar();
  }
  const map = {
    chats: dom.chatPanel,
    friends: dom.friendsPanel,
    rooms: dom.roomsPanel,
    ai: dom.aiPanel,
    games: dom.gamesPanel,
    challenges: dom.challengesPanel,
    premium: dom.premiumPanel,
    settings: dom.settingsPanel
  };

  Object.entries(map).forEach(([key, panel]) => {
    if (panel) {
      panel.classList.toggle("hidden", key !== section);
      if (key === section) {
        animatePanelIn(panel);
        panel.scrollTo?.({ top: 0, behavior: "smooth" });
      }
    }
  });

  const buttonMap = {
    chats: [dom.navChatsBtn, dom.mobileNavChatsBtn],
    friends: [dom.navFriendsBtn, dom.mobileNavFriendsBtn],
    rooms: [dom.navRoomsBtn, dom.mobileNavRoomsBtn],
    ai: [dom.navAiBtn, dom.mobileNavAiBtn],
    games: [dom.navGamesBtn],
    challenges: [dom.navChallengesBtn],
    premium: [dom.navPremiumBtn],
    settings: [dom.navSettingsBtn, dom.mobileNavSettingsBtn]
  };

  Object.entries(buttonMap).forEach(([key, buttons]) => {
    buttons.filter(Boolean).forEach((button) => {
      button.classList.toggle("active", key === section);
    });
  });
  document.querySelectorAll("[data-rail-target]").forEach((button) => {
    const target = button.dataset.railTarget || "chats";
    button.classList.toggle("active", target === section || (section === "chats" && target === "chats"));
  });

  const kickerMap = {
    chats: "Conversation",
    friends: "Friends",
    rooms: "Rooms",
    ai: "Tools",
    games: "Games",
    challenges: "Challenges",
    premium: "Premium",
    settings: "Settings"
  };
  if (dom.workspaceKicker) {
    dom.workspaceKicker.textContent = kickerMap[section] || "Workspace";
  }
  if (section !== "chats") {
    dom.chatTitle.textContent =
      section === "friends" ? "Friends and requests" :
        section === "rooms" ? "Groups, gaming, and study spaces" :
          section === "ai" ? "Scanner and assistant tools" :
            section === "games" ? "Mini games and gaming quick actions" :
              section === "challenges" ? "Daily goals and streaks" :
                section === "settings" ? "Profile, devices, and privacy" :
                  "Plans and payments";
  } else {
    renderActiveConversationHeader();
  }

  if (section === "premium") {
    loadPaymentHistory().catch(() => {});
  } else if (section === "settings") {
    renderSettingsPanel();
  } else if (section === "ai") {
    renderAiFeed();
  } else if (section === "games") {
    renderTicTacToe();
    renderQuiz();
  } else if (section === "challenges") {
    renderChallenges();
  } else if (section === "friends") {
    renderFriendPanels();
  } else if (section === "rooms") {
    renderRooms();
  }

  if (window.innerWidth <= 980) {
    closeSidebar();
  }
}

function renderProfileSummary() {
  if (!state.profile) {
    return;
  }
  applyMoodAura();
  decorateAvatar(dom.profileAvatar, state.profile);
  decorateAvatar(dom.topbarProfileAvatar, state.profile);
  dom.profileName.textContent = getUserDisplayName(state.profile) || state.profile.username || "Your profile";
  const currentMood = getVibeMeta(getCurrentMood());
  dom.profileMeta.textContent = `${state.profile.email || "Signed in"} · ${state.profile.plan || "free"} · ${currentMood.label}`;
  if (dom.settingsDisplayName) {
    dom.settingsDisplayName.value = state.profile.displayName || "";
  }
  if (dom.settingsUsername) {
    dom.settingsUsername.value = state.profile.username || "";
  }
  if (dom.settingsBio) {
    dom.settingsBio.value = state.profile.bio || "";
  }
  if (dom.themeSelect) {
    dom.themeSelect.value = state.profile?.settings?.theme || "amoled";
  }
  if (dom.settingsPhotoPreview) {
    decorateAvatar(dom.settingsPhotoPreview, state.profile);
  }
  renderPlanSummary();
  renderDashboardSummary();
  renderSettingsPanel();
}

function renderDashboardSummary() {
  if (!dom.dashboardGreeting) {
    return;
  }

  const displayName = getUserDisplayName(state.profile) || state.profile?.username || "there";
  const firstName = displayName.split(" ")[0] || displayName;
  const currentHour = new Date().getHours();
  const dayMood = currentHour < 12 ? "Fresh start" : currentHour < 18 ? "Peak mode" : "Night energy";
  const vibeMeta = getVibeMeta(getCurrentMood());
  const unreadDirectCount = state.conversations.reduce((count, conversation) => {
    const unreadCount = Number(conversation.unreadCounts?.[state.currentUser?.uid] || 0);
    const fallbackUnread = toMillis(conversation.lastMessage?.createdAt) > Number(conversation.readBy?.[state.currentUser?.uid] || 0)
      && conversation.lastMessage?.senderId !== state.currentUser?.uid;
    return count + (unreadCount || fallbackUnread ? 1 : 0);
  }, 0);

  dom.dashboardGreeting.innerHTML = `Welcome to <span class="brand-gradient">Nexify Connect</span>`;
  dom.dashboardSubtitle.textContent = state.activeConversationId
    ? "Your current chat is active. You can still jump through groups, tools, premium, and settings from the same polished workspace."
    : `Search people, continue recent chats, and move through groups, AI, premium, and settings without awkward blank screens. ${dayMood} is trending right now.`;

  if (dom.dashboardUnreadCount) {
    dom.dashboardUnreadCount.textContent = String(unreadDirectCount);
  }
  if (dom.dashboardFriendsCount) {
    dom.dashboardFriendsCount.textContent = String(state.friends.length);
  }
  if (dom.dashboardPlanValue) {
    dom.dashboardPlanValue.textContent = String(state.profile?.plan || "free").toUpperCase();
  }
  if (dom.dashboardChallengeValue) {
    dom.dashboardChallengeValue.textContent = String(state.profile?.challengeStats?.streak || 0);
  }
  if (dom.dashboardOpenLatestBtn) {
    dom.dashboardOpenLatestBtn.disabled = !state.conversations.length;
  }

  if (dom.dashboardOnlineNowList) {
    const onlineFriends = state.friends
      .map((friend) => getUserFromCache(friend.uid || friend.friendId || friend.id) || friend)
      .filter((friend) => Boolean(friend?.isOnline))
      .slice(0, 6);
    if (!onlineFriends.length) {
      dom.dashboardOnlineNowList.innerHTML = '<div class="dashboard-inline-empty">Your circle will show up here when friends come online.</div>';
    } else {
      dom.dashboardOnlineNowList.innerHTML = onlineFriends.map((friend) => `
        <button class="dashboard-avatar-pill" type="button" data-dashboard-friend="${escapeHtml(friend.uid)}">
          <span class="avatar online-ring"></span>
          <strong>${escapeHtml((getUserDisplayName(friend) || friend.username || "Member").split(" ")[0])}</strong>
          <small>${escapeHtml(friend.bio || "Online now")}</small>
        </button>
      `).join("");
      dom.dashboardOnlineNowList.querySelectorAll("[data-dashboard-friend]").forEach((button) => {
        const friend = getUserFromCache(button.dataset.dashboardFriend);
        if (!friend) {
          button.remove();
          return;
        }
        decorateAvatar(button.querySelector(".avatar"), friend);
        button.addEventListener("click", () => {
          if (button.dataset.dashboardFriend) {
            openConversationWithUser(button.dataset.dashboardFriend);
          }
        });
      });
    }
  }

  if (dom.dashboardLiveRoomsList) {
    const liveRooms = state.rooms
      .slice()
      .sort((left, right) => toMillis(right.lastMessage?.createdAt || right.updatedAt) - toMillis(left.lastMessage?.createdAt || left.updatedAt))
      .slice(0, 4);
    if (!liveRooms.length) {
      dom.dashboardLiveRoomsList.innerHTML = '<div class="dashboard-inline-empty">Create your first room to unlock study squads, gaming circles, and voice hangouts.</div>';
    } else {
      dom.dashboardLiveRoomsList.innerHTML = liveRooms.map((room) => `
        <button class="dashboard-room-pill" type="button" data-dashboard-room="${escapeHtml(room.id)}">
          <span class="avatar room-mini-avatar"></span>
          <div class="dashboard-room-pill-copy">
            <strong>${escapeHtml(room.name || "Room")}</strong>
            <span>${escapeHtml(getRoomThemeBadge(room.kind))} · ${escapeHtml(getRoomActivityLabel(room))}</span>
          </div>
          <span class="dashboard-room-count">${escapeHtml(String((room.members || []).length || 0))}</span>
        </button>
      `).join("");
      dom.dashboardLiveRoomsList.querySelectorAll("[data-dashboard-room]").forEach((button) => {
        const room = state.rooms.find((entry) => entry.id === button.dataset.dashboardRoom);
        decorateRoomAvatar(button.querySelector(".room-mini-avatar"), room || { name: "Room" });
        button.addEventListener("click", () => {
          setActiveSection("rooms");
          activateRoom(button.dataset.dashboardRoom).catch(() => {});
        });
      });
    }
  }

  renderSearchDiscovery();
  renderVibeRoomsHub();
  renderGhostPingHub();
}

function renderVibeRoomsHub() {
  const currentMood = getCurrentMood();
  const currentVibe = getVibeMeta(currentMood);
  const popular = getPopularVibeMeta();
  const relatedMoodIds = getRelatedMoodIds(currentMood);
  const sameMoodUsers = state.users
    .filter((user) => user.uid !== state.currentUser?.uid)
    .filter((user) => relatedMoodIds.includes(normalizeSearchText(user.currentMood || "")))
    .filter((user) => Boolean(user.isOnline))
    .slice(0, 8);
  const matchingRooms = getUnifiedVibeRooms()
    .filter((room) => relatedMoodIds.includes(inferRoomMoodTag(room)))
    .sort((left, right) => Number(right.activeNow || 0) - Number(left.activeNow || 0))
    .slice(0, 6);

  if (dom.vibeChipGrid) {
    dom.vibeChipGrid.innerHTML = EXTENDED_VIBE_OPTIONS.map((vibe) => {
      const live = getLiveCountForMood(vibe.id);
      return `
        <button
          class="vibe-chip ${currentMood === vibe.id ? "active" : ""}"
          type="button"
          data-vibe-chip="${escapeHtml(vibe.id)}"
          style="--vibe-accent:${escapeHtml(vibe.aura)}"
        >
          <span class="vibe-chip-emoji">${escapeHtml(vibe.emoji)}</span>
          <span class="vibe-chip-copy">
            <strong>${escapeHtml(vibe.label)}</strong>
            <small>${escapeHtml(`${live.rooms} rooms · ${live.users} online`)}</small>
          </span>
        </button>
      `;
    }).join("");
    dom.vibeChipGrid.querySelectorAll("[data-vibe-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        setCurrentMood(button.dataset.vibeChip || "").catch(() => {});
      });
    });
  }

  if (dom.currentVibeCard) {
    const live = getLiveCountForMood(currentMood);
    dom.currentVibeCard.innerHTML = `
      <div class="vibe-hero-aura" style="--vibe-accent:${escapeHtml(currentVibe.aura)}">
        <span>${escapeHtml(currentVibe.emoji)}</span>
      </div>
      <div class="vibe-hero-copy">
        <p class="kicker">Your current aura</p>
        <h4>${escapeHtml(currentVibe.label)}</h4>
        <p>${escapeHtml(currentVibe.tagline)}</p>
        <div class="vibe-hero-stats">
          <span>${escapeHtml(String(live.rooms))} live rooms</span>
          <span>${escapeHtml(String(live.users))} matching people</span>
        </div>
      </div>
      <div class="vibe-hero-actions">
        <button class="button primary small" type="button" data-create-vibe-room="${escapeHtml(currentMood)}">Create room</button>
        <button class="button secondary small" type="button" data-jump-vibe-rooms="${escapeHtml(currentMood)}">Join room</button>
      </div>
    `;
    dom.currentVibeCard.querySelector("[data-create-vibe-room]")?.addEventListener("click", () => {
      createVibeRoom(currentMood).catch(() => {});
    });
    dom.currentVibeCard.querySelector("[data-jump-vibe-rooms]")?.addEventListener("click", () => {
      setActiveSection("rooms");
      state.activeVibeFilter = currentMood;
      renderRooms();
    });
  }

  if (dom.popularVibeCard) {
    dom.popularVibeCard.innerHTML = `
      <div class="dashboard-card-head">
        <div>
          <p class="kicker">Tonight's popular vibe</p>
          <h4>${escapeHtml(popular.vibe.label)}</h4>
        </div>
        <span class="trending-vibe-badge">Trending vibe</span>
      </div>
      <p class="vibe-popular-copy">${escapeHtml(popular.vibe.tagline)}</p>
      <div class="vibe-hero-stats">
        <span>${escapeHtml(String(popular.rooms))} rooms moving</span>
        <span>${escapeHtml(String(popular.users))} people in sync</span>
      </div>
      <div class="vibe-hero-actions">
        <button class="button secondary small" type="button" data-popular-vibe-join="${escapeHtml(popular.vibe.id)}">See rooms</button>
        <button class="button tertiary small" type="button" data-popular-vibe-switch="${escapeHtml(popular.vibe.id)}">Switch vibe</button>
      </div>
    `;
    dom.popularVibeCard.querySelector("[data-popular-vibe-join]")?.addEventListener("click", () => {
      setActiveSection("rooms");
      state.activeVibeFilter = popular.vibe.id;
      renderRooms();
    });
    dom.popularVibeCard.querySelector("[data-popular-vibe-switch]")?.addEventListener("click", () => {
      setCurrentMood(popular.vibe.id).catch(() => {});
    });
  }

  if (dom.sameVibeUsers) {
    if (!sameMoodUsers.length) {
      dom.sameVibeUsers.innerHTML = `<div class="dashboard-inline-empty">No one is in this vibe yet — be the first to start the mood.</div>`;
    } else {
      dom.sameVibeUsers.innerHTML = sameMoodUsers.map((user) => `
        <button class="dashboard-avatar-pill vibe-user-pill" type="button" data-vibe-user="${escapeHtml(user.uid)}">
          <span class="avatar online-ring"></span>
          <strong>${escapeHtml((getUserDisplayName(user) || user.username || "Member").split(" ")[0])}</strong>
          <small>${escapeHtml(user.bio || currentVibe.label)}</small>
        </button>
      `).join("");
      dom.sameVibeUsers.querySelectorAll("[data-vibe-user]").forEach((button) => {
        const user = getUserFromCache(button.dataset.vibeUser);
        if (!user) {
          button.remove();
          return;
        }
        decorateAvatar(button.querySelector(".avatar"), user);
        button.addEventListener("click", () => openConversationWithUser(button.dataset.vibeUser));
      });
    }
  }

  if (dom.matchingVibeRooms) {
    renderVibeRoomCards(dom.matchingVibeRooms, matchingRooms, {
      emptyMessage: "No one is in this vibe yet — be the first to start the mood.",
      allowLeave: false
    });
  }
}

function renderGhostPingList(container, entries = [], { emptyMessage = "Nothing here yet.", privateMode = false } = {}) {
  if (!container) {
    return;
  }
  if (!entries.length) {
    container.innerHTML = `<div class="dashboard-inline-empty">${escapeHtml(emptyMessage)}</div>`;
    return;
  }
  container.innerHTML = entries.map((entry) => {
    const mood = getVibeMeta(entry.moodTag || "chill");
    const author = getUserFromCache(entry.authorId) || normalizeUserRecord(entry.authorId, { displayName: "Someone", currentMood: mood.id });
    const authorLabel = privateMode
      ? "Only you"
      : entry.anonymousMode
        ? `${mood.label} vibe`
        : getUserDisplayName(author) || author.username || "Someone";
    const actionButton = privateMode
      ? `<button class="button tertiary small" type="button" data-ghost-reuse="${escapeHtml(entry.id)}">Reuse</button>`
      : `<button class="button tertiary small" type="button" data-ghost-room="${escapeHtml(entry.id)}">Turn into room</button>`;
    return `
      <article class="ghost-ping-card" style="--vibe-accent:${escapeHtml(mood.aura)}">
        <div class="ghost-ping-head">
          <div class="ghost-ping-author">
            <span class="avatar ghost-ping-avatar"></span>
            <div>
              <strong>${escapeHtml(authorLabel)}</strong>
              <small>${escapeHtml(mood.label)} vibe · ${escapeHtml(formatTimeAgo(entry.createdAt))}</small>
            </div>
          </div>
          <span class="room-live-pill">${escapeHtml(privateMode ? "Private" : entry.visibility === "room-prompt" ? "Room prompt" : "Shared")}</span>
        </div>
        <p>${escapeHtml(entry.text || "")}</p>
        <div class="ghost-ping-actions">
          <button class="button secondary small" type="button" data-ghost-copy="${escapeHtml(entry.id)}">Copy</button>
          ${actionButton}
        </div>
      </article>
    `;
  }).join("");

  container.querySelectorAll(".ghost-ping-avatar").forEach((avatar, index) => {
    const entry = entries[index];
    const mood = getVibeMeta(entry?.moodTag || "chill");
    const author = getUserFromCache(entry?.authorId) || normalizeUserRecord(entry?.authorId, {
      displayName: entry?.anonymousMode && !privateMode ? mood.label : "Someone",
      currentMood: mood.id
    });
    decorateAvatar(avatar, author);
  });

  container.querySelectorAll("[data-ghost-copy]").forEach((button) => {
    button.addEventListener("click", () => {
      const entry = entries.find((item) => item.id === button.dataset.ghostCopy);
      if (!entry?.text) {
        return;
      }
      const clipboardAction = navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(entry.text)
        : Promise.reject(new Error("clipboard-unavailable"));
      clipboardAction.then(() => {
        showToast("Ghost Ping copied.", "success");
      }).catch(() => {
        showToast("Copy is not available right now.", "info");
      });
    });
  });

  container.querySelectorAll("[data-ghost-reuse]").forEach((button) => {
    button.addEventListener("click", () => {
      const entry = entries.find((item) => item.id === button.dataset.ghostReuse);
      openGhostPingModal(entry || null);
    });
  });

  container.querySelectorAll("[data-ghost-room]").forEach((button) => {
    button.addEventListener("click", () => {
      const entry = entries.find((item) => item.id === button.dataset.ghostRoom);
      if (!entry) {
        return;
      }
      seedRoomCreatorFromGhostPing(entry);
    });
  });
}

function renderGhostPingHub() {
  const currentMood = getCurrentMood();
  const vibe = getVibeMeta(currentMood);
  const matchingMoodIds = getRelatedMoodIds(currentMood);
  const sameVibeUsers = state.users
    .filter((user) => Boolean(user.isOnline))
    .filter((user) => isMoodMatch(user.currentMood, currentMood))
    .slice(0, 6);
  const sharedPings = state.ghostPings
    .filter((entry) => matchingMoodIds.includes(normalizeSearchText(entry.moodTag || "")))
    .slice(0, 4);
  const privateEntries = state.privateJournalEntries.slice(0, 4);

  if (dom.ghostPingAuraCard) {
    dom.ghostPingAuraCard.innerHTML = `
      <div class="dashboard-card-head">
        <div>
          <p class="kicker">Your current aura</p>
          <h4>${escapeHtml(vibe.label)}</h4>
        </div>
        <span class="trending-vibe-badge">Aura live</span>
      </div>
      <p class="vibe-popular-copy">${escapeHtml(vibe.tagline)}</p>
      <div class="vibe-hero-stats">
        <span>${escapeHtml(String(sameVibeUsers.length))} people matching now</span>
        <span>${escapeHtml(String(sharedPings.length))} soft posts in this vibe</span>
      </div>
      <div class="ghost-ping-actions">
        <button class="button primary small" type="button" data-ghost-launch>Write Ghost Ping</button>
        <button class="button secondary small" type="button" data-ghost-room-launch>Need a room?</button>
      </div>
      <div class="ghost-vibe-mini-strip">
        ${matchingMoodIds.slice(0, 4).map((moodId) => {
          const moodMeta = getVibeMeta(moodId);
          return `<span class="ghost-vibe-mini-pill" style="--vibe-accent:${escapeHtml(moodMeta.aura)}">${escapeHtml(moodMeta.label)}</span>`;
        }).join("")}
      </div>
    `;
    dom.ghostPingAuraCard.querySelector("[data-ghost-launch]")?.addEventListener("click", () => openGhostPingModal());
    dom.ghostPingAuraCard.querySelector("[data-ghost-room-launch]")?.addEventListener("click", () => {
      openGhostPingModal({ text: `Anyone here for a ${vibe.label.toLowerCase()} session?`, moodTag: currentMood, visibility: "room-prompt" });
    });
  }

  renderGhostPingList(dom.ghostPingFeed, sharedPings, {
    emptyMessage: "No one has shared into this vibe yet. Break the silence and set the tone.",
    privateMode: false
  });
  renderGhostPingList(dom.ghostPingHistory, privateEntries, {
    emptyMessage: "Your private journal is empty. Drop a thought and keep the mood for yourself first.",
    privateMode: true
  });
}

function renderRoomsVibeSpotlight() {
  if (!dom.roomsVibeSpotlight && !dom.roomsVibePeopleStrip) {
    return;
  }
  const currentMood = getCurrentMood();
  const vibe = getVibeMeta(currentMood);
  const relatedMoodIds = getRelatedMoodIds(currentMood);
  const matchingRooms = getUnifiedVibeRooms()
    .filter((room) => relatedMoodIds.includes(inferRoomMoodTag(room)))
    .sort((left, right) => Number(right.activeNow || 0) - Number(left.activeNow || 0))
    .slice(0, 3);
  const matchingUsers = state.users
    .filter((user) => Boolean(user.isOnline))
    .filter((user) => relatedMoodIds.includes(normalizeSearchText(user.currentMood || "")))
    .slice(0, 5);

  if (dom.roomsVibeSpotlight) {
    const headlineRoom = matchingRooms[0];
    dom.roomsVibeSpotlight.innerHTML = `
      <div class="rooms-vibe-copy">
        <p class="kicker">Live for your vibe</p>
        <h4>${escapeHtml(vibe.label)} rooms are moving right now</h4>
        <p>${escapeHtml(headlineRoom?.description || vibe.tagline)}</p>
      </div>
      <div class="rooms-vibe-meta">
        <span>${escapeHtml(String(matchingRooms.length))} quick joins</span>
        <span>${escapeHtml(String(matchingUsers.length))} people online</span>
      </div>
      <div class="rooms-vibe-actions">
        <button class="button primary small" type="button" data-rooms-vibe-create>Create room</button>
        <button class="button secondary small" type="button" data-rooms-vibe-ping>Ghost Ping</button>
      </div>
    `;
    dom.roomsVibeSpotlight.querySelector("[data-rooms-vibe-create]")?.addEventListener("click", () => {
      createVibeRoom(currentMood).catch(() => {});
    });
    dom.roomsVibeSpotlight.querySelector("[data-rooms-vibe-ping]")?.addEventListener("click", () => {
      openGhostPingModal({
        text: `Anyone in ${vibe.label.toLowerCase()} vibe right now?`,
        moodTag: currentMood,
        visibility: "same-vibe"
      });
    });
  }

  if (dom.roomsVibePeopleStrip) {
    if (!matchingUsers.length) {
      dom.roomsVibePeopleStrip.innerHTML = `<div class="dashboard-inline-empty">No one from this vibe is online yet. Start the room and pull the energy in.</div>`;
    } else {
      dom.roomsVibePeopleStrip.innerHTML = matchingUsers.map((user) => `
        <button class="dashboard-avatar-pill vibe-user-pill compact" type="button" data-room-vibe-user="${escapeHtml(user.uid)}">
          <span class="avatar online-ring"></span>
          <strong>${escapeHtml((getUserDisplayName(user) || user.username || "Member").split(" ")[0])}</strong>
          <small>${escapeHtml(getVibeMeta(user.currentMood || currentMood).label)}</small>
        </button>
      `).join("");
      dom.roomsVibePeopleStrip.querySelectorAll("[data-room-vibe-user]").forEach((button) => {
        const user = getUserFromCache(button.dataset.roomVibeUser);
        if (!user) {
          button.remove();
          return;
        }
        decorateAvatar(button.querySelector(".avatar"), user);
        button.addEventListener("click", () => openConversationWithUser(button.dataset.roomVibeUser));
      });
    }
  }
}

function renderSettingsPanel() {
  if (!state.profile || !dom.settingsPanelAvatar) {
    return;
  }

  decorateAvatar(dom.settingsPanelAvatar, state.profile);
  if (dom.settingsPanelName) {
    dom.settingsPanelName.textContent = getUserDisplayName(state.profile) || state.profile.username || "Your profile";
  }
  if (dom.settingsPanelUsername) {
    dom.settingsPanelUsername.textContent = `@${state.profile.username || "nexify"}`;
  }
  if (dom.settingsPanelStatus) {
    const vibeLabel = getVibeMeta(getCurrentMood()).label;
    dom.settingsPanelStatus.textContent = `${state.profile.bio || presenceLabel(state.profile)} · ${vibeLabel} vibe`;
  }
  if (dom.settingsPanelPlan) {
    dom.settingsPanelPlan.textContent = String(state.profile.plan || "free").toUpperCase();
  }
}

async function setCurrentMood(vibeId, { silent = false } = {}) {
  const nextMood = normalizeSearchText(vibeId || "");
  const vibeMeta = getVibeMeta(nextMood);
  if (!state.currentUser || !vibeMeta?.id) {
    return;
  }
  try {
    await updateDoc(doc(db, "users", state.currentUser.uid), {
      currentMood: vibeMeta.id,
      auraColor: vibeMeta.aura,
      moodUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    state.profile = {
      ...(state.profile || {}),
      currentMood: vibeMeta.id,
      auraColor: vibeMeta.aura,
      moodUpdatedAt: new Date()
    };
    applyMoodAura();
    renderProfileSummary();
    renderRooms();
    if (!silent) {
      showToast(`${vibeMeta.label} vibe is now live.`, "success");
    }
  } catch (error) {
    showToast(error?.message || "Your vibe could not be updated right now.", "error");
  }
}

function renderVibeRoomCards(container, rooms, { emptyMessage = "No vibe rooms found yet.", allowLeave = true } = {}) {
  if (!container) {
    return;
  }
  if (!rooms.length) {
    container.innerHTML = `<div class="dashboard-inline-empty">${escapeHtml(emptyMessage)}</div>`;
    return;
  }
  container.innerHTML = rooms.map((room) => {
    const mood = getVibeMeta(inferRoomMoodTag(room));
    const isJoined = Boolean((room.members || []).includes(state.currentUser?.uid));
    return `
      <article class="vibe-room-card" style="--vibe-accent:${escapeHtml(mood.aura)}">
        <div class="vibe-room-card-head">
          <div>
            <p class="kicker">${escapeHtml(mood.label)}</p>
            <h4>${escapeHtml(room.name || "Untitled vibe room")}</h4>
          </div>
          <span class="room-live-pill">${escapeHtml(String(room.activeNow || room.memberCount || (room.members || []).length || 0))} live</span>
        </div>
        <p class="vibe-room-card-copy">${escapeHtml(room.description || mood.tagline)}</p>
        <div class="vibe-room-meta">
          <span>${escapeHtml(getRoomThemeBadge(room.kind || inferRoomTypeFromMood(mood.id)))}</span>
          <span>${escapeHtml(String(room.memberCount || (room.members || []).length || 0))} members</span>
          <span>${escapeHtml((room.privacy || "public").toUpperCase())}</span>
        </div>
        <div class="vibe-room-actions">
          <button class="button primary small" type="button" data-vibe-room-join="${escapeHtml(room.id)}">${isJoined ? "Open room" : "Join room"}</button>
          ${allowLeave && isJoined && room.ownerId !== state.currentUser?.uid ? `<button class="button tertiary small" type="button" data-vibe-room-leave="${escapeHtml(room.id)}">Leave</button>` : ""}
        </div>
      </article>
    `;
  }).join("");
  container.querySelectorAll("[data-vibe-room-join]").forEach((button) => {
    button.addEventListener("click", () => {
      const roomId = button.dataset.vibeRoomJoin || "";
      joinVibeRoom(roomId).catch(() => {});
    });
  });
  container.querySelectorAll("[data-vibe-room-leave]").forEach((button) => {
    button.addEventListener("click", () => {
      const roomId = button.dataset.vibeRoomLeave || "";
      leaveVibeRoom(roomId).catch(() => {});
    });
  });
}

async function joinVibeRoom(roomId = "") {
  const room = getUnifiedVibeRooms().find((entry) => entry.id === roomId);
  if (!room || !state.currentUser) {
    return;
  }
  const alreadyJoined = Boolean((room.members || []).includes(state.currentUser.uid));
  if (!alreadyJoined) {
    await updateDoc(doc(db, "rooms", roomId), {
      members: arrayUnion(state.currentUser.uid),
      memberCount: increment(1),
      activeNow: increment(1),
      updatedAt: serverTimestamp()
    }).catch((error) => {
      throw new Error(error?.message || "That vibe room could not be joined.");
    });
    showToast(`You joined ${room.name || "the room"}.`, "success");
  }
  setActiveSection("rooms");
  await activateRoom(roomId).catch(() => {});
}

async function leaveVibeRoom(roomId = "") {
  const room = state.rooms.find((entry) => entry.id === roomId);
  if (!room || !state.currentUser) {
    return;
  }
  if (room.ownerId === state.currentUser.uid) {
    showToast("Owners need to transfer or close the room instead of leaving it.", "info");
    return;
  }
  await updateDoc(doc(db, "rooms", roomId), {
    members: arrayRemove(state.currentUser.uid),
    adminIds: arrayRemove(state.currentUser.uid),
    [`roles.${state.currentUser.uid}`]: deleteField(),
    memberCount: increment(-1),
    activeNow: increment(-1),
    updatedAt: serverTimestamp()
  }).then(() => {
    if (state.activeRoomId === roomId) {
      clearActiveRoomSubscriptions();
    }
    showToast(`You left ${room.name || "the room"}.`, "success");
  }).catch((error) => {
    showToast(error?.message || "That room could not be left right now.", "error");
  });
}

async function createVibeRoom(moodId = getCurrentMood()) {
  state.roomCreationPresetMood = moodId;
  setActiveSection("rooms");
  openRoomCreator(inferRoomTypeFromMood(moodId));
}

function renderContacts() {
  const rawSearchTerm = String(state.searchTerm || "").trim();
  const filterValue = normalizeSearchText(rawSearchTerm);
  const filteredUsers = getVisibleUserSearchResults();
  updateUserSearchUi();

  dom.contactList.innerHTML = "";
  if (!filteredUsers.length) {
    dom.contactList.innerHTML = `<div class="conversation-card"><div class="conversation-meta"><strong>${filterValue ? "No users found" : "No contacts"}</strong><span>${filterValue ? "Try another username, display name, or spelling." : "Search by username or display name to find people fast."}</span></div></div>`;
    return;
  }

  filteredUsers.forEach((user) => {
    const button = document.createElement("div");
    button.className = "conversation-card";
    button.dataset.userId = user.uid;
    button.dataset.online = user.isOnline ? "true" : "false";
    button.classList.toggle("online", Boolean(user.isOnline));
    button.tabIndex = 0;
    const friendship = getFriendshipWithUser(user.uid);
    const friendStatus = friendship?.status || "none";
    const statusText =
      friendStatus === "accepted"
        ? "Friend"
        : friendStatus === "pending" && friendship?.requesterId === state.currentUser?.uid
          ? "Request sent"
          : friendStatus === "pending"
            ? "Wants to connect"
            : "Available to connect";
    const displayName = getUserDisplayName(user) || "Unknown";
    const username = user.username || "user";
    button.innerHTML = `
      <div class="avatar"></div>
      <div class="conversation-meta">
        <strong>${highlightMatch(displayName, rawSearchTerm)}</strong>
        <span>@${highlightMatch(username, rawSearchTerm)} &middot; ${escapeHtml(presenceLabel(user))}</span>
        <span>${escapeHtml(statusText)}</span>
        <div class="stack-item-actions">
          <button class="button secondary small contact-action-btn" data-action="profile" type="button">Profile</button>
          <button class="button secondary small contact-action-btn" data-action="chat" type="button">Chat</button>
          <button class="button secondary small contact-action-btn" data-action="voice" type="button">Voice</button>
          <button class="button secondary small contact-action-btn" data-action="video" type="button">Video</button>
          ${
            friendStatus === "accepted"
              ? '<button class="button secondary small contact-action-btn" data-action="friend" type="button">Friend</button>'
              : friendStatus === "pending" && friendship?.requesterId === state.currentUser?.uid
                ? '<button class="button secondary small contact-action-btn" data-action="cancel" type="button">Pending</button>'
                : friendStatus === "pending"
                  ? '<button class="button primary small contact-action-btn" data-action="accept" type="button">Accept</button>'
                  : '<button class="button primary small contact-action-btn" data-action="add" type="button">Add Friend</button>'
          }
        </div>
      </div>
    `;
    decorateAvatar(button.querySelector(".avatar"), user);
    button.querySelectorAll(".contact-action-btn").forEach((actionButton) => {
      actionButton.addEventListener("click", (event) => {
        event.stopPropagation();
        const action = actionButton.dataset.action;
        if (action === "profile") {
          openUserProfileCard(user);
        } else if (action === "chat") {
          openConversationWithUser(user.uid);
        } else if (action === "voice") {
          setActiveSection("chats");
          startCallWithUser(user.uid, "audio").catch(() => {});
        } else if (action === "video") {
          setActiveSection("chats");
          startCallWithUser(user.uid, "video").catch(() => {});
        } else if (action === "friend") {
          setActiveSection("chats");
          openConversationWithUser(user.uid);
        } else if (action === "add") {
          sendFriendRequest(user.uid);
        } else if (action === "accept" && friendship) {
          respondToFriendRequest(friendship.id, "accepted");
        } else if (action === "cancel" && friendship) {
          cancelFriendRequest(friendship.id);
        }
      });
    });
    button.addEventListener("click", () => openConversationWithUser(user.uid));
    button.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openConversationWithUser(user.uid);
      }
    });
    dom.contactList.appendChild(button);
  });
}

function renderConversationList() {
  const filterValue = normalizeSearchText(state.searchTerm || "");
  const activeFilter = state.conversationFilter || "all";
  const conversationCards = state.conversations
    .map((conversation) => {
      const peerId = getPeerIdFromConversation(conversation);
      const peer = getUserFromCache(peerId);
      if (!peerId || !peer) {
        return null;
      }
      const lastMessageAt = toMillis(conversation.lastMessage?.createdAt);
      const myReadAt = Number(conversation.readBy?.[state.currentUser?.uid] || 0);
      const unreadCount = Number(conversation.unreadCounts?.[state.currentUser?.uid] || 0);
      const isUnread = unreadCount > 0 || (lastMessageAt > 0 && lastMessageAt > myReadAt && conversation.lastMessage?.senderId !== state.currentUser?.uid);
      const lastPreview = getMessagePreview(conversation.lastMessage) || "No messages yet";
      const haystack = normalizeSearchText(`${getUserDisplayName(peer)} ${peer?.username || ""} ${lastPreview}`);
      return { conversation, peer, peerId, lastPreview, unreadCount, isUnread, haystack };
    })
    .filter(Boolean)
    .filter((entry) => {
      if (filterValue && !entry.haystack.includes(filterValue)) {
        return false;
      }
      if (activeFilter === "unread") {
        return entry.isUnread;
      }
      if (activeFilter === "groups") {
        return false;
      }
      return true;
    });

  const roomCards = (activeFilter === "all" || activeFilter === "groups")
    ? getUnifiedVibeRooms().filter((room) => {
        const haystack = normalizeSearchText(`${room.name || room.roomName || ""} ${room.kind || room.roomType || ""} ${room.moodTag || ""}`);
        return !filterValue || haystack.includes(filterValue);
      })
    : [];

  dom.conversationList.innerHTML = "";
  if (!conversationCards.length && !roomCards.length) {
    const label = activeFilter === "groups"
      ? "No groups or rooms yet"
      : activeFilter === "unread"
        ? "No unread chats"
        : filterValue
          ? "No chat matches"
          : "No chats yet";
    const copy = activeFilter === "groups"
      ? "Create your first room or join one to see it here."
      : activeFilter === "unread"
        ? "Your unread messages will show up here when they land."
        : filterValue
          ? "Try another name, username, or message phrase."
          : "Start one from the people panel.";
    dom.conversationList.innerHTML = `<div class="conversation-card empty-conversation-card"><div class="conversation-meta"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(copy)}</span></div></div>`;
    updateMobileNavBadges();
    renderChatOverviewList([]);
    renderDashboardSummary();
    return;
  }

  roomCards.forEach((room) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `conversation-card room-card ${room.id === state.activeRoomId ? "active" : ""}`;
    button.dataset.roomId = room.id;
    const roomName = room.name || room.roomName || "Room";
    const meta = `${String(room.kind || room.roomType || "Room")} · ${Number(room.memberCount || (room.members || []).length || 0)} members`;
    const preview = Number(room.activeNow || 0) > 0 ? `${Number(room.activeNow)} active now` : "Ready to jump in";
    button.innerHTML = `
      <div class="avatar"></div>
      <div class="conversation-meta conversation-highlight">
        <div class="conversation-title-row">
          <strong>${highlightMatch(roomName, state.searchTerm)}</strong>
          <span class="conversation-tag room">Room</span>
        </div>
        <span>${escapeHtml(meta)}</span>
        <span>${escapeHtml(preview)}</span>
      </div>
    `;
    decorateRoomAvatar(button.querySelector(".avatar"), room);
    button.addEventListener("click", () => {
      setActiveSection("rooms");
      activateRoom(room.id).catch(() => {});
    });
    dom.conversationList.appendChild(button);
  });

  conversationCards.forEach((entry) => {
    const { conversation, peer, peerId, lastPreview, unreadCount, isUnread } = entry;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `conversation-card ${conversation.id === state.activeConversationId ? "active" : ""}`;
    button.dataset.conversationId = conversation.id;
    button.dataset.online = peer?.isOnline ? "true" : "false";
    button.classList.toggle("online", Boolean(peer?.isOnline));
    const matchText = filterValue && normalizeSearchText(lastPreview).includes(filterValue)
      ? `Matched in message: ${lastPreview}`
      : filterValue
        ? `Matched with @${peer?.username || "user"}`
        : "";
    button.innerHTML = `
      <div class="avatar"></div>
      <div class="conversation-meta conversation-highlight">
        <div class="conversation-title-row">
          <strong>${highlightMatch(getUserDisplayName(peer) || peer?.username || "Unknown", state.searchTerm)}</strong>
          ${peer?.isOnline ? '<span class="conversation-tag live">Online</span>' : ""}
        </div>
        <span>${highlightMatch(lastPreview, state.searchTerm)}</span>
        ${matchText ? `<span class="search-match">${highlightMatch(matchText, state.searchTerm)}</span>` : ""}
        <span>${escapeHtml(presenceLabel(peer))}</span>
      </div>
      ${isUnread ? `<span class="scanner-badge unverified">${escapeHtml(String(unreadCount || "New"))}</span>` : ""}
    `;
    decorateAvatar(button.querySelector(".avatar"), peer || { uid: peerId || conversation.id, displayName: "U" });
    button.addEventListener("click", () => activateConversation(conversation.id));
    dom.conversationList.appendChild(button);
  });

  updateMobileNavBadges();
  renderChatOverviewList(conversationCards.map((entry) => entry.conversation));
  renderDashboardSummary();
}

function renderChatOverviewList(conversations = state.conversations) {
  if (!dom.emptyStateList) {
    return;
  }

  const previewConversations = conversations.slice(0, 4);
  if (!previewConversations.length) {
    dom.emptyStateList.innerHTML = "";
    return;
  }

  dom.emptyStateList.innerHTML = previewConversations.map((conversation) => {
    const peerId = getPeerIdFromConversation(conversation);
    const peer = getUserFromCache(peerId);
    if (!peer) {
      return "";
    }
    const lastText = getMessagePreview(conversation.lastMessage) || "No messages yet";
    return `
      <button class="overview-card ${peer?.isOnline ? "online" : ""}" type="button" data-overview-conversation="${conversation.id}" data-online="${peer?.isOnline ? "true" : "false"}">
        <div class="avatar" data-overview-avatar="${conversation.id}">${escapeHtml(buildInitials(peer || { uid: peerId || conversation.id, displayName: "U" }))}</div>
        <div class="overview-copy">
          <strong>${escapeHtml(getUserDisplayName(peer) || peer?.username || "Unknown")}</strong>
          <span>${escapeHtml(lastText)}</span>
        </div>
      </button>
    `;
  }).filter(Boolean).join("");

  dom.emptyStateList.querySelectorAll("[data-overview-conversation]").forEach((button) => {
    button.addEventListener("click", () => activateConversation(button.dataset.overviewConversation));
  });
  previewConversations.forEach((conversation) => {
    const peerId = getPeerIdFromConversation(conversation);
    const peer = getUserFromCache(peerId);
    decorateAvatar(
      dom.emptyStateList.querySelector(`[data-overview-avatar="${conversation.id}"]`),
      peer || { uid: peerId || conversation.id, displayName: "U" }
    );
  });
}

function friendshipIdForUsers(first, second) {
  const [left, right] = sortedPair(first, second);
  return `friend_${left}_${right}`;
}

function getFriendshipWithUser(userId) {
  return state.friendships.find((item) => item.members?.includes(userId)) || null;
}

function mergeUniqueUsers(...groups) {
  const bucket = new Map();
  groups.flat().filter(Boolean).forEach((user) => {
    if (!user?.uid) {
      return;
    }
    bucket.set(user.uid, {
      ...(bucket.get(user.uid) || {}),
      ...user
    });
  });
  return [...bucket.values()];
}

function getVisibleUserSearchResults() {
  const filterValue = normalizeSearchText(state.searchTerm || "");
  if (!filterValue) {
    return state.users.filter((user) => user.uid !== state.currentUser?.uid && !isDemoUserRecord(user));
  }

  const localMatches = state.users.filter((user) => {
    if (user.uid === state.currentUser?.uid || isDemoUserRecord(user)) {
      return false;
    }
    const username = normalizeUsername(user.username || "");
    const fullName = getDisplayNameSearchValue(user);
    return username.includes(filterValue) || fullName.includes(filterValue);
  });

  const remoteMatches = state.userSearchResults.filter((user) => user.uid !== state.currentUser?.uid && !isDemoUserRecord(user));
  return mergeUniqueUsers(remoteMatches, localMatches);
}

async function findUserByUsername(rawUsername) {
  const username = normalizeUsername(rawUsername);
  if (!username) {
    return null;
  }

  const usernameSnapshot = await getDoc(doc(db, "usernames", username));
  const userId = usernameSnapshot.data()?.uid;
  if (!userId) {
    return null;
  }

  const userSnapshot = await getDoc(doc(db, "users", userId));
  if (!userSnapshot.exists()) {
    return null;
  }

  return normalizeUserRecord(userSnapshot.id, userSnapshot.data());
}

async function runUserSearch(rawValue) {
  const normalizedValue = normalizeSearchText(rawValue);
  const usernameTerm = normalizeUsername(rawValue);
  const rawTerm = String(rawValue || "").trim();
  const term = usernameTerm || normalizedValue;
  debugLog("search input value", {
    rawValue,
    rawTerm,
    normalizedValue,
    usernameTerm
  });
  if (!term) {
    state.userSearchLoading = false;
    state.userSearchResults = [];
    updateUserSearchUi();
    renderContacts();
    renderConversationList();
    return;
  }

  const searchSeq = ++state.userSearchSeq;
  state.userSearchLoading = true;
  updateUserSearchUi();
  const localMatches = state.users.filter((user) => {
    if (isDemoUserRecord(user)) {
      return false;
    }
    const username = normalizeUsername(user.username || "");
    const displayName = getDisplayNameSearchValue(user);
    return username.includes(term) || displayName.includes(normalizedValue);
  });

  try {
    const remoteJobs = [];

    if (usernameTerm) {
      remoteJobs.push(findUserByUsername(usernameTerm));
      remoteJobs.push(getDocs(query(
        collection(db, "users"),
        orderBy("usernameLower"),
        startAt(usernameTerm),
        endAt(`${usernameTerm}\uf8ff`),
        limit(12)
      )));
    }

    if (rawTerm) {
      remoteJobs.push(getDocs(query(
        collection(db, "users"),
        where("username", ">=", rawTerm),
        where("username", "<=", `${rawTerm}\uf8ff`),
        limit(8)
      )));
      remoteJobs.push(getDocs(query(
        collection(db, "users"),
        where("displayName", ">=", rawTerm),
        where("displayName", "<=", `${rawTerm}\uf8ff`),
        limit(8)
      )));
      remoteJobs.push(getDocs(query(
        collection(db, "users"),
        where("fullName", ">=", rawTerm),
        where("fullName", "<=", `${rawTerm}\uf8ff`),
        limit(8)
      )));
    }

    remoteJobs.push(getDocs(query(
      collection(db, "users"),
      orderBy("displayNameLower"),
      startAt(normalizedValue),
      endAt(`${normalizedValue}\uf8ff`),
      limit(12)
    )));

    remoteJobs.push(getDocs(query(
      collection(db, "users"),
      orderBy("fullNameLower"),
      startAt(normalizedValue),
      endAt(`${normalizedValue}\uf8ff`),
      limit(12)
    )));

    const snapshots = await Promise.allSettled(remoteJobs);
    if (searchSeq !== state.userSearchSeq) {
      return;
    }
    const remoteMatches = snapshots
      .filter((entry) => entry.status === "fulfilled")
      .flatMap((entry) => {
        const value = entry.value;
        if (!value) {
          return [];
        }
        if (Array.isArray(value.docs)) {
          return value.docs.map((item) => normalizeUserRecord(item.id, item.data()));
        }
        if (value.uid) {
          return [normalizeUserRecord(value.uid, value)];
        }
        return [];
      });
    state.userSearchResults = mergeUniqueUsers(remoteMatches, localMatches)
      .filter((user) => user.uid !== state.currentUser?.uid && !isDemoUserRecord(user))
      .sort((left, right) => {
        const leftUsername = normalizeUsername(left.username || "");
        const rightUsername = normalizeUsername(right.username || "");
        const leftDisplayName = getDisplayNameSearchValue(left);
        const rightDisplayName = getDisplayNameSearchValue(right);
        const leftExact = leftUsername === usernameTerm ? 1 : 0;
        const rightExact = rightUsername === usernameTerm ? 1 : 0;
        if (leftExact !== rightExact) {
          return rightExact - leftExact;
        }
        const leftExactName = leftDisplayName === normalizedValue ? 1 : 0;
        const rightExactName = rightDisplayName === normalizedValue ? 1 : 0;
        if (leftExactName !== rightExactName) {
          return rightExactName - leftExactName;
        }
        const leftStarts = leftUsername.startsWith(usernameTerm) || leftDisplayName.startsWith(normalizedValue) ? 1 : 0;
        const rightStarts = rightUsername.startsWith(usernameTerm) || rightDisplayName.startsWith(normalizedValue) ? 1 : 0;
        if (leftStarts !== rightStarts) {
          return rightStarts - leftStarts;
        }
        const leftOnline = left.isOnline ? 1 : 0;
        const rightOnline = right.isOnline ? 1 : 0;
        if (leftOnline !== rightOnline) {
          return rightOnline - leftOnline;
        }
        return leftUsername.localeCompare(rightUsername);
      })
      .slice(0, 20);
    debugLog("Firestore query result", {
      search: rawValue,
      localMatches: localMatches.length,
      remoteMatches: remoteMatches.length,
      finalMatches: state.userSearchResults.length
    });
  } catch (error) {
    startupLog("User search query failed", error, "warn");
    if (searchSeq !== state.userSearchSeq) {
      return;
    }
    state.userSearchResults = localMatches.filter((user) => user.uid !== state.currentUser?.uid && !isDemoUserRecord(user)).slice(0, 20);
    debugLog("Firestore query result", {
      search: rawValue,
      localMatches: state.userSearchResults.length,
      remoteMatches: 0,
      finalMatches: state.userSearchResults.length,
      fallback: true
    });
  } finally {
    if (searchSeq === state.userSearchSeq) {
      state.userSearchLoading = false;
    }
  }

  updateUserSearchUi();
  renderContacts();
  renderConversationList();
}

function openUserProfileCard(user) {
  if (!user || !dom.userProfileModal) {
    return;
  }
  const friendship = getFriendshipWithUser(user.uid);

  dom.userProfileName.textContent = getUserDisplayName(user) || user.username || "Profile";
  dom.userProfileUsername.textContent = `@${user.username || "user"}`;
  dom.userProfileStatus.textContent = `${presenceLabel(user)} · ${getVibeMeta(normalizeSearchText(user.currentMood || "chill")).label}`;
  dom.userProfilePlan.textContent = (user.plan || "free").toUpperCase();
  decorateAvatar(dom.userProfileAvatar, user);

  dom.userProfileMessageBtn.onclick = () => {
    closeDialog(dom.userProfileModal);
    openConversationWithUser(user.uid);
  };
  dom.userProfileVoiceBtn.onclick = () => {
    closeDialog(dom.userProfileModal);
    startCallWithUser(user.uid, "audio").catch(() => {});
  };
  dom.userProfileVideoBtn.onclick = () => {
    closeDialog(dom.userProfileModal);
    startCallWithUser(user.uid, "video").catch(() => {});
  };
  dom.userProfileAddBtn.onclick = () => {
    closeDialog(dom.userProfileModal);
    sendFriendRequest(user.uid);
  };
  dom.userProfileAddBtn.disabled = friendship?.status === "accepted" || friendship?.status === "pending";
  dom.userProfileAddBtn.textContent =
    friendship?.status === "accepted"
      ? "Friend"
      : friendship?.status === "pending"
        ? "Pending"
        : "Add Friend";

  openDialog(dom.userProfileModal);
}

function renderFriendPanels() {
  if (!dom.friendsListView || !dom.friendRequestsList) {
    return;
  }

  dom.friendRequestsList.innerHTML = "";
  dom.friendsListView.innerHTML = "";

  const incoming = state.friendRequests.filter((item) => item.recipientId === state.currentUser?.uid);
  const outgoing = state.friendRequests.filter((item) => item.requesterId === state.currentUser?.uid);

  if (!incoming.length && !outgoing.length) {
    dom.friendRequestsList.innerHTML = '<div class="stack-item empty-stack-card"><strong>No pending requests</strong><span>When someone sends you a request, it will appear here with clean accept and reject actions.</span></div>';
  } else {
    [...incoming, ...outgoing].forEach((item) => {
      const otherId = item.requesterId === state.currentUser?.uid ? item.recipientId : item.requesterId;
      const otherUser = getUserFromCache(otherId);
      if (!otherUser || isDemoUserRecord(otherUser)) {
        return;
      }
      const node = document.createElement("div");
      node.className = "stack-item social-card request-card";
      node.dataset.online = otherUser?.isOnline ? "true" : "false";
      node.classList.toggle("online", Boolean(otherUser?.isOnline));
      const requestLabel = item.requesterId === state.currentUser?.uid ? "Request sent" : "Incoming request";
      node.innerHTML = `
        <div class="stack-item-head">
          <div class="stack-item-headline">
            <div class="avatar"></div>
            <div class="stack-copy">
              <strong>${escapeHtml(getUserDisplayName(otherUser) || otherUser?.username || "Unknown")}</strong>
              <span>@${escapeHtml(otherUser?.username || "user")}</span>
              <small>${escapeHtml(presenceLabel(otherUser))}</small>
            </div>
          </div>
          <span class="social-card-tag">${requestLabel}</span>
        </div>
        <div class="stack-item-actions"></div>
      `;
      decorateAvatar(node.querySelector(".avatar"), otherUser);
      const actions = node.querySelector(".stack-item-actions");
      if (item.recipientId === state.currentUser?.uid) {
        const accept = createActionButton("Accept", "primary", () => respondToFriendRequest(item.id, "accepted"));
        const reject = createActionButton("Reject", "secondary", () => respondToFriendRequest(item.id, "rejected"));
        actions.append(accept, reject);
      } else {
        actions.append(createActionButton("Cancel", "secondary", () => cancelFriendRequest(item.id)));
      }
      dom.friendRequestsList.appendChild(node);
    });
  }

  if (!state.friends.length) {
    dom.friendsListView.innerHTML = '<div class="stack-item empty-stack-card"><strong>No contacts yet</strong><span>Search people by username and send your first request to start building your Nexify Connect circle.</span></div>';
    return;
  }

  state.friends.forEach((friend) => {
    if (isDemoUserRecord(friend)) {
      return;
    }
    const node = document.createElement("div");
    node.className = "stack-item social-card friend-card";
    node.dataset.online = friend.isOnline ? "true" : "false";
    node.classList.toggle("online", Boolean(friend.isOnline));
    node.innerHTML = `
      <div class="stack-item-head">
        <div class="stack-item-headline">
          <div class="avatar"></div>
          <div class="stack-copy">
            <strong>${escapeHtml(getUserDisplayName(friend) || friend.username || "Member")}</strong>
            <span>@${escapeHtml(friend.username || "user")}</span>
            <small>${escapeHtml(friend.bio || presenceLabel(friend))}</small>
          </div>
        </div>
        <span class="social-card-tag">${friend.isOnline ? "Online now" : "Connection"}</span>
      </div>
      <div class="stack-item-actions"></div>
    `;
    decorateAvatar(node.querySelector(".avatar"), friend);
    const actions = node.querySelector(".stack-item-actions");
    actions.append(
      createActionButton("Chat", "primary", () => openConversationWithUser(friend.uid)),
      createActionButton("Call", "secondary", () => {
        setActiveSection("chats");
        startCallWithUser(friend.uid, "audio").catch(() => {});
      }),
      createActionButton("Video", "secondary", () => {
        setActiveSection("chats");
        startCallWithUser(friend.uid, "video").catch(() => {});
      }),
      createActionButton("Remove", "secondary", () => removeFriend(friend.uid))
    );
    dom.friendsListView.appendChild(node);
  });
  renderDashboardSummary();
}

function createActionButton(label, tone, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button ${tone} small`;
  button.textContent = label;
  button.addEventListener("click", () => {
    Promise.resolve(handler()).catch((error) => {
      startupLog(`Action failed: ${label}`, error, "warn");
      showToast("That action could not be completed right now.", "error");
    });
  });
  return button;
}

function canManageRoom(room = state.activeRoom) {
  if (!room || !state.currentUser) {
    return false;
  }
  const role = getRoomMemberRole(room, state.currentUser.uid);
  if (role === "owner" || role === "admin") {
    return true;
  }
  return role === "moderator" && getRoomPermissions(room).allowModeratorsChangeSettings === true;
}

function canInviteToRoom(room = state.activeRoom, userId = state.currentUser?.uid) {
  if (!room || !userId) {
    return false;
  }
  const role = getRoomMemberRole(room, userId);
  const permissions = getRoomPermissions(room);
  if (role === "owner" || role === "admin") {
    return true;
  }
  if (role === "moderator") {
    return permissions.allowModeratorsAdd !== false;
  }
  return permissions.allowMembersAdd === true;
}

function canMessageInRoom(room = state.activeRoom, userId = state.currentUser?.uid) {
  if (!room || !userId) {
    return false;
  }
  const permissions = getRoomPermissions(room);
  if (permissions.postingPolicy === "staff") {
    return isRoomStaff(room, userId);
  }
  return Array.isArray(room.members) ? room.members.includes(userId) : false;
}

function canManageSpecificRoomMember(memberId, room = state.activeRoom) {
  if (!room || !state.currentUser || !memberId) {
    return false;
  }
  if (memberId === room.ownerId || memberId === state.currentUser.uid) {
    return false;
  }
  const actingRole = getRoomMemberRole(room, state.currentUser.uid);
  const targetRole = getRoomMemberRole(room, memberId);
  if (actingRole === "owner") {
    return true;
  }
  if (actingRole === "admin") {
    return targetRole !== "owner" && targetRole !== "admin";
  }
  return false;
}

async function sendFriendRequest(userId) {
  if (!state.currentUser || !userId || userId === state.currentUser.uid) {
    return;
  }
  const friendshipId = friendshipIdForUsers(state.currentUser.uid, userId);
  try {
    await setDoc(doc(db, "friendships", friendshipId), {
      id: friendshipId,
      members: sortedPair(state.currentUser.uid, userId),
      requesterId: state.currentUser.uid,
      recipientId: userId,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    debugLog("friend request sent", {
      requesterId: state.currentUser.uid,
      recipientId: userId,
      friendshipId
    });
    showToast("Friend request sent.", "success");
  } catch (_error) {
    showToast("Friend request could not be sent.", "error");
  }
}

async function respondToFriendRequest(friendshipId, status) {
  try {
    const friendship = state.friendships.find((item) => item.id === friendshipId) || null;
    await updateDoc(doc(db, "friendships", friendshipId), {
      status,
      updatedAt: serverTimestamp()
    });
    if (status === "accepted" && friendship) {
      const peerId = friendship.members?.find((uid) => uid !== state.currentUser?.uid);
      if (peerId) {
        await ensureConversationForPeer(peerId).catch(() => {});
      }
    }
    if (status === "accepted") {
      showToast("Friend request accepted.", "success");
    } else if (status === "rejected") {
      showToast("Friend request rejected.", "info");
    }
  } catch (_error) {
    showToast("Friend request update failed.", "error");
  }
}

async function cancelFriendRequest(friendshipId) {
  try {
    await updateDoc(doc(db, "friendships", friendshipId), {
      status: "cancelled",
      updatedAt: serverTimestamp()
    });
    showToast("Friend request cancelled.", "info");
  } catch (_error) {
    showToast("Friend request could not be cancelled.", "error");
  }
}

async function removeFriend(userId) {
  const friendship = getFriendshipWithUser(userId);
  if (!friendship) {
    return;
  }
  try {
    await updateDoc(doc(db, "friendships", friendship.id), {
      status: "removed",
      updatedAt: serverTimestamp()
    });
    showToast("Friend removed.", "info");
  } catch (_error) {
    showToast("Friend could not be removed.", "error");
  }
}

function getMessagePreview(message) {
  if (!message) {
    return "";
  }
  if (message.deleted) {
    return "[Message deleted]";
  }
  if (message.type === "image") {
    return message.text ? `Photo: ${message.text}` : "Photo";
  }
  if (message.type === "video") {
    return message.text ? `Video: ${message.text}` : "Video";
  }
  if (message.type === "audio") {
    return message.fileName ? `Audio: ${message.fileName}` : "Audio clip";
  }
  if (message.type === "voice") {
    return "Voice note";
  }
  if (message.type === "file") {
    return message.fileName ? `Document: ${message.fileName}` : "Document";
  }
  if (message.type === "sticker") {
    return message.stickerLabel ? `Sticker: ${message.stickerLabel}` : "Sticker";
  }
  if (message.type === "gif") {
    return message.gifTitle ? `GIF: ${message.gifTitle}` : "GIF";
  }
  if (message.type === "contact") {
    return message.contactName ? `Contact: ${message.contactName}` : "Shared contact";
  }
  if (message.type === "poll") {
    return message.pollQuestion ? `Poll: ${message.pollQuestion}` : "Poll";
  }
  if (message.type === "event") {
    return message.eventTitle ? `Event: ${message.eventTitle}` : "Event";
  }
  return message.text || "";
}

function updateComposerModeUi() {
  if (!dom.replyBar || !dom.replyPreviewText || !dom.messageInput) {
    return;
  }

  const trackedId = state.editingMessageId || state.replyMessageId;
  const trackedMessage = state.messages.find((message) => message.id === trackedId);
  if (!trackedMessage) {
    state.replyMessageId = null;
    state.editingMessageId = null;
    dom.replyBar.classList.add("hidden");
    dom.replyPreviewText.textContent = "";
    dom.messageInput.placeholder = "Type a message";
    return;
  }

  if (state.editingMessageId) {
    dom.replyPreviewText.textContent = `Editing: ${getMessagePreview(trackedMessage).slice(0, 120) || "message"}`;
    dom.messageInput.placeholder = "Edit your message";
  } else {
    dom.replyPreviewText.textContent = `Replying to: ${getMessagePreview(trackedMessage).slice(0, 120) || "message"}`;
    dom.messageInput.placeholder = "Type a reply";
  }

  dom.replyBar.classList.remove("hidden");
}

function clearComposerMode(clearInput = false) {
  state.replyMessageId = null;
  state.editingMessageId = null;
  if (clearInput && dom.messageInput) {
    dom.messageInput.value = "";
    autoResizeComposer();
  }
  updateComposerModeUi();
}

function startReplyToMessage(messageId) {
  state.editingMessageId = null;
  state.replyMessageId = messageId;
  updateComposerModeUi();
  dom.messageInput?.focus();
}

function startEditMessage(messageId) {
  const message = state.messages.find((entry) => entry.id === messageId && entry.senderId === state.currentUser?.uid && !entry.deleted);
  if (!message) {
    showToast("That message can no longer be edited.", "info");
    return;
  }
  state.replyMessageId = null;
  state.editingMessageId = messageId;
  dom.messageInput.value = message.text || "";
  autoResizeComposer();
  updateComposerModeUi();
  dom.messageInput.focus();
}

async function softDeleteMessage(messageId) {
  if (!state.activeConversationId) {
    return;
  }
  const message = state.messages.find((entry) => entry.id === messageId);
  if (!message || message.senderId !== state.currentUser?.uid) {
    showToast("You can only delete your own messages.", "info");
    return;
  }

  await updateDoc(doc(db, "conversations", state.activeConversationId, "messages", messageId), {
    text: "[Message deleted]",
    deleted: true,
    editedAt: serverTimestamp(),
    replyToId: deleteField(),
    replyToText: deleteField(),
    imageUrl: deleteField(),
    fileUrl: deleteField(),
    fileName: deleteField(),
    fileSize: deleteField(),
    mimeType: deleteField(),
    stickerId: deleteField(),
    stickerEmoji: deleteField(),
    stickerLabel: deleteField(),
    stickerCategory: deleteField(),
    contactName: deleteField(),
    contactValue: deleteField(),
    contactAction: deleteField(),
    pollQuestion: deleteField(),
    pollOptions: deleteField(),
    pollVotes: deleteField(),
    eventTitle: deleteField(),
    eventDate: deleteField(),
    eventLocation: deleteField()
  }).catch(() => {
    showToast("Message could not be deleted.", "error");
  });
}

async function markConversationRead(conversationId = state.activeConversationId) {
  if (!conversationId || !state.currentUser) {
    return;
  }
  const activeReadAt = conversationId === state.activeConversationId
    ? Number(state.activeConversation?.readBy?.[state.currentUser.uid] || 0)
    : 0;
  if (Date.now() - activeReadAt < 1400) {
    return;
  }
  await updateDoc(doc(db, "conversations", conversationId), {
    [`readBy.${state.currentUser.uid}`]: Date.now(),
    [`deliveredBy.${state.currentUser.uid}`]: Date.now(),
    [`unreadCounts.${state.currentUser.uid}`]: 0,
    updatedAt: serverTimestamp()
  }).catch(() => {});
}

async function markConversationDelivered(conversationId = state.activeConversationId) {
  if (!conversationId || !state.currentUser) {
    return;
  }
  const activeDeliveredAt = conversationId === state.activeConversationId
    ? Number(state.activeConversation?.deliveredBy?.[state.currentUser.uid] || 0)
    : 0;
  if (Date.now() - activeDeliveredAt < 1400) {
    return;
  }
  await updateDoc(doc(db, "conversations", conversationId), {
    [`deliveredBy.${state.currentUser.uid}`]: Date.now()
  }).catch(() => {});
}

function formatFileSize(bytes) {
  const size = Number(bytes || 0);
  if (!size) {
    return "";
  }
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

function formatVoiceDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)));
  const mins = String(Math.floor(total / 60)).padStart(1, "0");
  const secs = String(total % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function getQuickReactionChoices() {
  return ["🔥", "💙", "😂", "⚡"];
}

function getMessageReactionMap(message) {
  return message?.reactions && typeof message.reactions === "object" ? message.reactions : {};
}

function getReactionSummary(message) {
  const reactions = getMessageReactionMap(message);
  const counts = new Map();
  Object.values(reactions).forEach((emoji) => {
    if (!emoji) {
      return;
    }
    counts.set(emoji, Number(counts.get(emoji) || 0) + 1);
  });
  return [...counts.entries()].map(([emoji, count]) => ({ emoji, count }));
}

function getMessageDeliveryState(message) {
  if (message.senderId !== state.currentUser?.uid) {
    return null;
  }
  const createdAt = toMillis(message.createdAt);
  if (!createdAt) {
    return { label: "Sent", tone: "sent", icon: "&#10003;" };
  }
  const peerReadAt = Number(state.activeConversation?.readBy?.[state.activePeerId] || 0);
  if (peerReadAt >= createdAt) {
    return { label: "Read", tone: "read", icon: "&#10003;&#10003;" };
  }
  const peerDeliveredAt = Number(state.activeConversation?.deliveredBy?.[state.activePeerId] || 0);
  if (peerDeliveredAt >= createdAt) {
    return { label: "Delivered", tone: "delivered", icon: "&#10003;&#10003;" };
  }
  return { label: "Sent", tone: "sent", icon: "&#10003;" };
}

function renderPollOptions(message) {
  const options = Array.isArray(message.pollOptions) ? message.pollOptions : [];
  const votes = message.pollVotes || {};
  const totalVotes = Object.keys(votes).length || 0;
  const selectedIndex = Number.isInteger(votes[state.currentUser?.uid]) ? votes[state.currentUser?.uid] : null;
  return `
    <div class="message-card poll-card">
      <strong>${escapeHtml(message.pollQuestion || "Poll")}</strong>
      <div class="poll-options">
        ${options.map((option, index) => {
          const voteCount = Object.values(votes).filter((value) => Number(value) === index).length;
          const isSelected = selectedIndex === index;
          return `
            <button class="poll-option ${isSelected ? "selected" : ""}" type="button" data-poll-vote="${index}" data-message-id="${escapeHtml(message.id)}">
              <span>${escapeHtml(option)}</span>
              <strong>${voteCount}</strong>
            </button>
          `;
        }).join("")}
      </div>
      <span>${totalVotes} vote${totalVotes === 1 ? "" : "s"}</span>
    </div>
  `;
}

function renderMessageBubbleContent(message) {
  const replyMarkup = message.replyToText
    ? `<div class="message-reply">${escapeHtml(message.replyToText)}</div>`
    : "";
  const textMarkup = message.text ? `<div class="message-body-text">${escapeHtml(message.text)}</div>` : "";

  if (message.type === "image" && message.imageUrl) {
    return `${replyMarkup}<img src="${escapeHtml(message.imageUrl)}" alt="Shared image" loading="lazy">${textMarkup}`;
  }
  if ((message.type === "video" || message.type === "camera") && message.fileUrl) {
    return `${replyMarkup}<video src="${escapeHtml(message.fileUrl)}" controls playsinline preload="metadata"></video>${textMarkup}`;
  }
  if ((message.type === "audio" || message.type === "voice") && message.fileUrl) {
    return `
      ${replyMarkup}
      <div class="message-card audio-card">
        <audio controls preload="metadata" src="${escapeHtml(message.fileUrl)}"></audio>
        <span>${escapeHtml(message.type === "voice" ? `Voice note - ${formatVoiceDuration(message.durationSeconds)}` : `${message.fileName || "Audio"}${message.durationSeconds ? ` - ${formatVoiceDuration(message.durationSeconds)}` : ""}`)}</span>
      </div>
      ${textMarkup}
    `;
  }
  if (message.type === "file" && message.fileUrl) {
    return `
      ${replyMarkup}
      <div class="message-card file-card">
        <strong>${escapeHtml(message.fileName || "Document")}</strong>
        <span>${escapeHtml(message.mimeType || "File")} ${message.fileSize ? `- ${escapeHtml(formatFileSize(message.fileSize))}` : ""}</span>
        <a href="${escapeHtml(message.fileUrl)}" target="_blank" rel="noopener noreferrer">Download</a>
      </div>
      ${textMarkup}
    `;
  }
  if (message.type === "sticker") {
    return `
      ${replyMarkup}
      <div class="message-sticker" aria-label="${escapeHtml(message.stickerLabel || "Sticker")}">${escapeHtml(message.stickerEmoji || "✨")}</div>
      <div class="message-sticker-label">${escapeHtml(message.stickerLabel || "Sticker")}</div>
      ${textMarkup}
    `;
  }
  if (message.type === "gif" && message.gifUrl) {
    return `
      ${replyMarkup}
      <div class="message-gif-card">
        <img class="message-gif" src="${escapeHtml(message.gifUrl)}" alt="${escapeHtml(message.gifTitle || "Shared GIF")}" loading="lazy">
      </div>
      ${message.gifTitle ? `<div class="message-sticker-label">${escapeHtml(message.gifTitle)}</div>` : ""}
      ${textMarkup}
    `;
  }
  if (message.type === "contact") {
    return `
      ${replyMarkup}
      <div class="message-card contact-card">
        <strong>${escapeHtml(message.contactName || "Contact")}</strong>
        <span>${escapeHtml(message.contactValue || "")}</span>
        ${message.contactAction ? `<span>${escapeHtml(message.contactAction)}</span>` : ""}
      </div>
      ${textMarkup}
    `;
  }
  if (message.type === "poll") {
    return `${replyMarkup}${renderPollOptions(message)}${textMarkup}`;
  }
  if (message.type === "event") {
    return `
      ${replyMarkup}
      <div class="message-card event-card">
        <strong>${escapeHtml(message.eventTitle || "Event")}</strong>
        <span>${escapeHtml(message.eventDate || "Date to be announced")}</span>
        ${message.eventLocation ? `<span>${escapeHtml(message.eventLocation)}</span>` : ""}
      </div>
      ${textMarkup}
    `;
  }
  return `${replyMarkup}<div class="message-body-text">${escapeHtml(getMessagePreview(message))}</div>`;
}

async function voteOnPoll(messageId, optionIndex) {
  if (!state.activeConversationId || !state.currentUser) {
    return;
  }
  await updateDoc(doc(db, "conversations", state.activeConversationId, "messages", messageId), {
    [`pollVotes.${state.currentUser.uid}`]: optionIndex
  }).catch(() => {
    showToast("Your poll vote could not be saved.", "error");
  });
}

async function toggleMessageReaction(messageId, emoji) {
  if (!state.activeConversationId || !state.currentUser || !emoji) {
    return;
  }
  const message = state.messages.find((entry) => entry.id === messageId);
  if (!message || message.deleted) {
    return;
  }

  const currentEmoji = getMessageReactionMap(message)[state.currentUser.uid] || "";
  const fieldPath = `reactions.${state.currentUser.uid}`;
  await updateDoc(doc(db, "conversations", state.activeConversationId, "messages", messageId), {
    [fieldPath]: currentEmoji === emoji ? deleteField() : emoji
  }).catch(() => {
    showToast("Reaction could not be updated.", "error");
  });
}

function bindMessageSwipeReply(row, message) {
  if (!row || !message || message.deleted) {
    return;
  }

  let startX = 0;
  let activePointerId = null;
  let dragging = false;
  let deltaX = 0;
  let longPressTimer = null;
  let lastTapAt = 0;

  const reset = (animate = true) => {
    row.classList.toggle("swiping", !animate);
    row.classList.remove("reveal-reply");
    row.classList.remove("long-press-active");
    row.style.transform = "";
    deltaX = 0;
    dragging = false;
    activePointerId = null;
    window.clearTimeout(longPressTimer);
    longPressTimer = null;
  };

  row.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    startX = event.clientX;
    activePointerId = event.pointerId;
    dragging = true;
    longPressTimer = window.setTimeout(() => {
      row.classList.add("long-press-active");
      showToast("Quick reactions unlocked.", "info");
    }, 380);
    row.setPointerCapture?.(event.pointerId);
  });

  row.addEventListener("pointermove", (event) => {
    if (!dragging || event.pointerId !== activePointerId) {
      return;
    }
    deltaX = Math.max(0, Math.min(event.clientX - startX, 92));
    if (deltaX > 10) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    row.classList.add("swiping");
    row.style.transform = `translateX(${deltaX}px)`;
    row.classList.toggle("reveal-reply", deltaX > 42);
  });

  const finishSwipe = () => {
    const shouldReply = deltaX > 72;
    reset(true);
    if (shouldReply) {
      startReplyToMessage(message.id);
      showToast("Reply ready.", "info");
    }
  };

  row.addEventListener("pointerup", (event) => {
    if (event.pointerId !== activePointerId) {
      return;
    }
    const tapNow = Date.now();
    if (tapNow - lastTapAt < 280 && !deltaX) {
      toggleMessageReaction(message.id, "❤️").catch(() => {});
    }
    lastTapAt = tapNow;
    finishSwipe();
  });
  row.addEventListener("pointercancel", reset);
}

function updateJumpLatestButton() {
  if (!dom.jumpLatestBtn || !dom.messageFeed) {
    return;
  }
  const distanceFromBottom = dom.messageFeed.scrollHeight - dom.messageFeed.scrollTop - dom.messageFeed.clientHeight;
  const shouldShow = Boolean(state.activeConversationId) && distanceFromBottom > 180;
  dom.jumpLatestBtn.classList.toggle("hidden", !shouldShow);
}

function renderMessages() {
  const shouldStickToBottom = dom.messageFeed.scrollHeight - dom.messageFeed.scrollTop - dom.messageFeed.clientHeight < 80;
  dom.messageFeed.innerHTML = "";

  if (!state.messages.length) {
    dom.messageFeed.innerHTML = '<div class="conversation-card"><div class="conversation-meta"><strong>No messages yet</strong><span>Say hello to begin the chat.</span></div></div>';
    updateJumpLatestButton();
    return;
  }

  let lastDayLabel = "";
  state.messages.forEach((message) => {
    const dayLabel = formatMessageDayLabel(message.createdAt);
    if (dayLabel !== lastDayLabel) {
      const separator = document.createElement("div");
      separator.className = "message-day-separator";
      separator.innerHTML = `<span>${escapeHtml(dayLabel)}</span>`;
      dom.messageFeed.appendChild(separator);
      lastDayLabel = dayLabel;
    }

    const mine = message.senderId === state.currentUser?.uid;
    const row = document.createElement("article");
    row.className = `message ${mine ? "mine" : ""} message-enter`;
    const bubbleContent = renderMessageBubbleContent(message);
    const reactionSummary = getReactionSummary(message);
    const currentReaction = getMessageReactionMap(message)[state.currentUser?.uid] || "";
    const deliveryState = getMessageDeliveryState(message);
    const deliveryMarkup = deliveryState
      ? `<span class="read-state ${escapeHtml(deliveryState.tone)}" aria-label="${escapeHtml(deliveryState.label)}">${deliveryState.icon} ${escapeHtml(deliveryState.label)}</span>`
      : "";
    const reactionsMarkup = reactionSummary.length
      ? `
        <div class="message-reactions">
          ${reactionSummary.map((reaction) => `
            <button class="message-reaction-chip ${currentReaction === reaction.emoji ? "active" : ""}" type="button" data-message-reaction="${escapeHtml(reaction.emoji)}" data-message-id="${escapeHtml(message.id)}">
              <span>${escapeHtml(reaction.emoji)}</span>
              <strong>${escapeHtml(String(reaction.count))}</strong>
            </button>
          `).join("")}
        </div>
      `
      : "";
    const quickReactionsMarkup = !message.deleted
      ? `
        <div class="message-quick-reactions">
          ${getQuickReactionChoices().map((emoji) => `
            <button class="message-quick-reaction-btn" type="button" data-message-reaction="${escapeHtml(emoji)}" data-message-id="${escapeHtml(message.id)}" aria-label="React with ${escapeHtml(emoji)}">${escapeHtml(emoji)}</button>
          `).join("")}
        </div>
      `
      : "";
    row.innerHTML = `
      <div class="message-bubble">${bubbleContent}</div>
      ${reactionsMarkup}
      <div class="message-meta">
        <span>${escapeHtml(formatTime(message.createdAt))}</span>
        <span>${mine ? "You" : escapeHtml(getUserDisplayName(getUserFromCache(message.senderId)) || "Peer")}</span>
        ${deliveryMarkup}
      </div>
      <div class="message-actions">
        ${quickReactionsMarkup}
        <button class="button secondary small message-action-btn" data-action="reply" data-message-id="${escapeHtml(message.id)}" type="button">Reply</button>
        ${mine && !message.deleted ? `<button class="button secondary small message-action-btn" data-action="edit" data-message-id="${escapeHtml(message.id)}" type="button">Edit</button>` : ""}
        ${mine ? `<button class="button secondary small message-action-btn" data-action="delete" data-message-id="${escapeHtml(message.id)}" type="button">Delete</button>` : ""}
      </div>
    `;
    row.querySelectorAll(".message-action-btn").forEach((button) => {
      button.addEventListener("click", () => {
        const action = button.dataset.action;
        const messageId = button.dataset.messageId;
        if (action === "reply") {
          startReplyToMessage(messageId);
        } else if (action === "edit") {
          startEditMessage(messageId);
        } else if (action === "delete") {
          softDeleteMessage(messageId).catch(() => {});
        }
      });
    });
    row.querySelectorAll("[data-poll-vote]").forEach((button) => {
      button.addEventListener("click", () => {
        voteOnPoll(button.dataset.messageId, Number(button.dataset.pollVote)).catch(() => {});
      });
    });
    row.querySelectorAll("[data-message-reaction]").forEach((button) => {
      button.addEventListener("click", () => {
        toggleMessageReaction(button.dataset.messageId, button.dataset.messageReaction).catch(() => {});
      });
    });
    bindMessageSwipeReply(row, message);
    dom.messageFeed.appendChild(row);
    requestAnimationFrame(() => row.classList.remove("message-enter"));
  });

  updateComposerModeUi();

  if (shouldStickToBottom) {
    dom.messageFeed.scrollTop = dom.messageFeed.scrollHeight;
  }
  updateJumpLatestButton();
}

function renderTypingIndicator() {
  if (!state.activeConversation || !state.activePeerId) {
    dom.typingIndicator.classList.add("hidden");
    return;
  }

  const typingMap = state.activeConversation.typing || {};
  const peerTimestamp = Number(typingMap[state.activePeerId] || 0);
  const isTyping = peerTimestamp > 0 && Date.now() - peerTimestamp < 5500;
  if (!isTyping) {
    dom.typingIndicator.classList.add("hidden");
    return;
  }

  const peer = getUserFromCache(state.activePeerId);
  dom.typingIndicator.innerHTML = `
    <span class="typing-label">${escapeHtml(getUserDisplayName(peer) || peer?.username || "Someone")} is typing</span>
    <span class="typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
  `;
  dom.typingIndicator.classList.remove("hidden");
}

function renderActiveConversationHeader() {
  const peer = getUserFromCache(state.activePeerId);
  const title = getUserDisplayName(peer) || peer?.username || "Select a chat";
  dom.chatTitle.textContent = title;
  dom.chatPeerName.textContent = title;
  dom.chatPeerStatus.textContent = presenceLabel(peer);
  dom.chatPeerStatus.classList.toggle("online", Boolean(peer?.isOnline));
  if (dom.chatSearchPill) {
    dom.chatSearchPill.textContent = state.searchTerm
      ? `Searching: ${state.searchTerm.trim().slice(0, 28)}`
      : "Swipe a bubble to reply fast";
  }
  decorateAvatar(dom.chatPeerAvatar, peer || { uid: state.activePeerId || "chat", displayName: "U" });
  dom.voiceCallBtn.disabled = !state.activePeerId || Boolean(state.call.sessionId);
  dom.videoCallBtn.disabled = !state.activePeerId || Boolean(state.call.sessionId);
}

function showConversationShell(visible) {
  dom.emptyState.classList.toggle("hidden", visible);
  dom.chatShell.classList.toggle("hidden", !visible);
}

async function ensureConversationForPeer(peerId) {
  const conversationId = conversationIdForUsers(state.currentUser.uid, peerId);
  const conversationRef = doc(db, "conversations", conversationId);
  const existing = await getDoc(conversationRef);
  if (!existing.exists()) {
    await setDoc(conversationRef, {
      id: conversationId,
      type: "direct",
      members: sortedPair(state.currentUser.uid, peerId),
      typing: {},
      unreadCounts: {
        [state.currentUser.uid]: 0,
        [peerId]: 0
      },
      readBy: {
        [state.currentUser.uid]: Date.now()
      },
      deliveredBy: {
        [state.currentUser.uid]: Date.now()
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: {
        text: "",
        senderId: state.currentUser.uid,
        createdAt: serverTimestamp(),
        type: "text"
      }
    });
  }
  debugLog("conversation ensured", {
    conversationId,
    peerId,
    created: !existing.exists()
  });
  return conversationId;
}

async function openConversationWithUser(peerId) {
  try {
    const conversationId = await ensureConversationForPeer(peerId);
    setActiveSection("chats");
    await activateConversation(conversationId);
    closeSidebar();
    debugLog("open chat", {
      conversationId,
      peerId
    });
    return true;
  } catch (_error) {
    showErrorBanner("We could not open that conversation just now.");
    return false;
  }
}

function clearActiveConversationSubscriptions() {
  if (typeof state.unsubscribers.activeConversation === "function") {
    state.unsubscribers.activeConversation();
  }
  if (typeof state.unsubscribers.messages === "function") {
    state.unsubscribers.messages();
  }
  state.unsubscribers.activeConversation = null;
  state.unsubscribers.messages = null;
}

async function activateConversation(conversationId) {
  if (!conversationId) {
    return;
  }

  if (state.activeConversationId === conversationId) {
    renderActiveConversationHeader();
    showConversationShell(true);
    markConversationDelivered(conversationId).catch(() => {});
    markConversationRead(conversationId).catch(() => {});
    return;
  }

  clearActiveConversationSubscriptions();
  state.activeConversationId = conversationId;
  state.messages = [];
  clearComposerMode(true);
  clearSelectedComposerAttachment();
  closeAttachmentSheet();
  closeStickerSheet();
  const conversationRef = doc(db, "conversations", conversationId);

  state.unsubscribers.activeConversation = onSnapshot(
    conversationRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        state.activeConversation = null;
        state.activePeerId = null;
        showConversationShell(false);
        renderConversationList();
        return;
      }

      state.activeConversation = { id: snapshot.id, ...snapshot.data() };
      state.activePeerId = getPeerIdFromConversation(state.activeConversation);
      renderActiveConversationHeader();
      renderTypingIndicator();
      showConversationShell(true);
      markConversationDelivered(conversationId).catch(() => {});
      markConversationRead(conversationId).catch(() => {});
    },
    () => {
      showErrorBanner("The selected conversation could not be loaded.");
    }
  );

  const messagesRef = query(
    collection(db, "conversations", conversationId, "messages"),
    orderBy("createdAt", "asc"),
    limit(200)
  );

  state.unsubscribers.messages = onSnapshot(
    messagesRef,
    (snapshot) => {
      const previousIds = new Set(state.messages.map((message) => message.id));
      state.messages = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));
      state.messages
        .filter((message) => !previousIds.has(message.id) && message.senderId !== state.currentUser?.uid)
        .forEach((message) => {
          debugLog("message received", {
            conversationId,
            messageId: message.id,
            type: message.type || "text"
          });
        });
      markConversationDelivered(conversationId).catch(() => {});
      renderMessages();
    },
    () => {
      showErrorBanner("Messages could not be loaded for this chat.");
    }
  );
}

async function handleSendMessage(event) {
  event.preventDefault();
  if (state.selectedComposerAttachment) {
    await sendSelectedAttachmentMessage();
    return;
  }

  const text = dom.messageInput.value.trim();
  if (!text || !state.activeConversationId) {
    return;
  }

  const conversationId = state.activeConversationId;
  dom.sendMessageBtn.disabled = true;
  try {
    const isEditing = Boolean(state.editingMessageId);
    const replyMessage = state.messages.find((message) => message.id === state.replyMessageId);
    const replyPayload = replyMessage
      ? {
          replyToId: replyMessage.id,
          replyToText: getMessagePreview(replyMessage).slice(0, 160)
        }
      : {};

    if (state.editingMessageId) {
      await updateDoc(doc(db, "conversations", conversationId, "messages", state.editingMessageId), {
        text,
        editedAt: serverTimestamp()
      });
    } else {
      await addDoc(collection(db, "conversations", conversationId, "messages"), {
        text,
        senderId: state.currentUser.uid,
        createdAt: serverTimestamp(),
        type: "text",
        deleted: false,
        ...replyPayload
      });
    }

    await updateDoc(doc(db, "conversations", conversationId), {
      lastMessage: {
        text: state.editingMessageId ? `Edited: ${text}` : text,
        senderId: state.currentUser.uid,
        createdAt: serverTimestamp(),
        type: "text"
      },
      updatedAt: serverTimestamp(),
      [`readBy.${state.currentUser.uid}`]: Date.now(),
      [`deliveredBy.${state.currentUser.uid}`]: Date.now(),
      [`unreadCounts.${state.currentUser.uid}`]: 0,
      ...(!state.editingMessageId && state.activePeerId ? { [`unreadCounts.${state.activePeerId}`]: increment(1) } : {}),
      [`typing.${state.currentUser.uid}`]: deleteField()
    });

    clearComposerMode(true);
    dom.sendMessageBtn.classList.add("sent-burst");
    window.setTimeout(() => dom.sendMessageBtn.classList.remove("sent-burst"), 260);
    await incrementChallengeMetric("messagesSent", 1);
    debugLog("message sent", {
      conversationId,
      mode: isEditing ? "edit" : "send",
      textLength: text.length
    });
  } catch (_error) {
    showToast("Message failed to send. Please try again.", "error");
  } finally {
    dom.sendMessageBtn.disabled = false;
  }
}

async function updateTypingPresence() {
  if (!state.activeConversationId || !state.currentUser) {
    return;
  }

  const trimmed = dom.messageInput.value.trim();
  const conversationRef = doc(db, "conversations", state.activeConversationId);
  if (!trimmed) {
    try {
      await updateDoc(conversationRef, {
        [`typing.${state.currentUser.uid}`]: deleteField()
      });
    } catch (_error) {
      return;
    }
    return;
  }

  try {
    await updateDoc(conversationRef, {
      [`typing.${state.currentUser.uid}`]: Date.now()
    });
  } catch (_error) {
    return;
  }

  window.clearTimeout(state.typingTimer);
  state.typingTimer = window.setTimeout(async () => {
    if (!state.activeConversationId || !state.currentUser) {
      return;
    }
    try {
      await updateDoc(doc(db, "conversations", state.activeConversationId), {
        [`typing.${state.currentUser.uid}`]: deleteField()
      });
    } catch (_error) {
      return;
    }
  }, 3500);
}

async function checkUsernameAvailability(rawValue, allowCurrentUser = false) {
  const username = normalizeUsername(rawValue);
  if (!validateUsername(username)) {
    return {
      ok: false,
      username,
      message: "Use 3-20 letters, numbers, or underscore."
    };
  }

  const usernameRef = doc(db, "usernames", username);
  const snapshot = await getDoc(usernameRef);
  if (!snapshot.exists()) {
    return {
      ok: true,
      username,
      message: `@${username} is available.`
    };
  }

  const ownerId = snapshot.data()?.uid;
  if (allowCurrentUser && ownerId === state.currentUser?.uid) {
    return {
      ok: true,
      username,
      message: `@${username} is already yours.`
    };
  }

  return {
    ok: false,
    username,
    message: `@${username} is already taken.`
  };
}

async function handleUsernameInput() {
  const seq = ++state.usernameCheckSeq;
  const rawValue = dom.signupUsername.value;
  const normalized = normalizeUsername(rawValue);
  dom.signupUsername.value = rawValue.replace(/[^a-zA-Z0-9_]/g, "");

  if (!normalized) {
    dom.usernameFeedback.textContent = "3-20 characters, letters, numbers, underscore.";
    dom.usernameFeedback.classList.remove("error");
    return;
  }

  dom.usernameFeedback.textContent = "Checking username...";
  window.clearTimeout(state.usernameCheckTimer);
  state.usernameCheckTimer = window.setTimeout(async () => {
    try {
      const result = await checkUsernameAvailability(normalized);
      if (seq !== state.usernameCheckSeq) {
        return;
      }
      dom.usernameFeedback.textContent = result.message;
      dom.usernameFeedback.classList.toggle("error", !result.ok);
    } catch (_error) {
      if (seq !== state.usernameCheckSeq) {
        return;
      }
      dom.usernameFeedback.textContent = "Could not check username right now.";
      dom.usernameFeedback.classList.add("error");
    }
  }, 500);
}

async function reserveUserProfile(user, profileInput) {
  const username = normalizeUsername(profileInput.username);
  const usernameRef = doc(db, "usernames", username);
  const userRef = doc(db, "users", user.uid);
  const displayName = profileInput.displayName || user.displayName || username;

  await runTransaction(db, async (transaction) => {
    const usernameSnap = await transaction.get(usernameRef);
    if (usernameSnap.exists() && usernameSnap.data()?.uid !== user.uid) {
      const conflict = new Error("Username is already taken.");
      conflict.message = "username-taken";
      throw conflict;
    }

    const nowProfile = {
      uid: user.uid,
      email: user.email || profileInput.email || "",
      phone: profileInput.phone || "",
      username,
      usernameLower: username,
      displayName,
      fullName: displayName,
      displayNameLower: normalizeSearchText(displayName),
      fullNameLower: normalizeSearchText(displayName),
      bio: profileInput.bio || "",
      photoURL: profileInput.photoURL || user.photoURL || "",
      profilePic: profileInput.photoURL || user.photoURL || "",
      plan: "free",
      premium: false,
      currentMood: normalizeSearchText(profileInput.currentMood || "chill"),
      auraColor: getVibeAuraColor(profileInput.currentMood || "chill"),
      moodUpdatedAt: serverTimestamp(),
      badges: ["Newcomer"],
      challengeStats: {
        streak: 0,
        points: 0
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
      isOnline: true,
      settings: createDefaultUserSettings()
    };

    transaction.set(userRef, nowProfile, { merge: true });
    transaction.set(usernameRef, {
      uid: user.uid,
      username,
      updatedAt: serverTimestamp()
    });
  });
}

async function generateAvailableUsername(seed) {
  const base = deriveUsernameSeed(seed);
  for (let index = 0; index < 20; index += 1) {
    const candidate =
      index === 0
        ? base.slice(0, 20)
        : `${base.slice(0, 16)}${String(Math.floor(Math.random() * 9000) + 1000)}`.slice(0, 20);
    const snapshot = await getDoc(doc(db, "usernames", candidate));
    if (!snapshot.exists()) {
      return candidate;
    }
  }
  return `${base.slice(0, 12)}${Date.now().toString().slice(-6)}`.slice(0, 20);
}

async function promptForGoogleUsername(user, existingProfile = null) {
  const preferredSeed = deriveUsernameSeed(
    existingProfile?.username,
    user?.displayName,
    user?.email?.split("@")[0],
    user?.uid
  );

  let suggestion = preferredSeed;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const rawValue = await openActionPrompt({
      title: "Choose your username",
      message: "Pick a unique username for Nexify Connect using 3-20 letters, numbers, or underscores.",
      label: "Username",
      value: suggestion,
      placeholder: "your_username",
      confirmText: "Save username",
      helper: "This becomes part of your public profile."
    });

    if (rawValue === null) {
      return "";
    }

    const result = await checkUsernameAvailability(rawValue, true);
    if (result.ok) {
      return result.username;
    }

    suggestion = result.username || suggestion;
    setAuthFeedback(result.message, "error");
  }

  throw new Error("username-selection-failed");
}

async function ensureGoogleUserDocument(user) {
  const userRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(userRef).catch(() => null);
  const existingProfile = snapshot?.exists?.() ? snapshot.data() : null;
  let username = normalizeUsername(existingProfile?.username || "");

  if (!validateUsername(username)) {
    username = await promptForGoogleUsername(user, existingProfile);
  }

  if (!username) {
    await signOut(auth).catch(() => {});
    throw new Error("Choose a username to finish Google sign-in.");
  }

  if (existingProfile) {
    await setDoc(userRef, {
      username,
      usernameLower: username,
      displayName: user.displayName || existingProfile.displayName || username,
      fullName: user.displayName || existingProfile.fullName || username,
      displayNameLower: normalizeSearchText(user.displayName || existingProfile.displayName || username),
      fullNameLower: normalizeSearchText(user.displayName || existingProfile.fullName || username),
      email: user.email || existingProfile.email || "",
      photoURL: user.photoURL || existingProfile.photoURL || "",
      profilePic: user.photoURL || existingProfile.profilePic || "",
      updatedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
      isOnline: true,
      settings: existingProfile.settings || createDefaultUserSettings()
    }, { merge: true });

    await setDoc(doc(db, "usernames", username), {
      uid: user.uid,
      username,
      updatedAt: serverTimestamp()
    }, { merge: true });
    clearPendingProfileProvision(user.uid);
    return;
  }

  await reserveUserProfile(user, {
    username,
    displayName: user.displayName || username,
    bio: "",
    email: user.email || "",
    photoURL: user.photoURL || ""
  });
  clearPendingProfileProvision(user.uid);
}

async function ensureUserDocument(user) {
  const userRef = doc(db, "users", user.uid);
  let snapshot;
  try {
    snapshot = await withTimeout(getDoc(userRef), 2500, "Profile lookup");
  } catch (error) {
    if (isRecoverableFirestoreError(error)) {
      startupLog("Profile lookup deferred", error, "warn");
      state.profile = state.profile || buildFallbackProfile(user);
      return state.profile;
    }
    throw error;
  }
  if (snapshot.exists()) {
    const profile = snapshot.data();
    const nextUsername = deriveUsernameSeed(profile.username, user.displayName, user.email?.split("@")[0], user.uid);
    const profileUpdates = {
      displayName: user.displayName || profile.displayName || profile.username || "New member",
      fullName: user.displayName || profile.displayName || profile.fullName || profile.username || "New member",
      displayNameLower: normalizeSearchText(user.displayName || profile.displayName || profile.username || "New member"),
      fullNameLower: normalizeSearchText(user.displayName || profile.displayName || profile.fullName || profile.username || "New member"),
      email: user.email || profile.email || "",
      photoURL: user.photoURL || profile.photoURL || "",
      profilePic: user.photoURL || profile.photoURL || profile.profilePic || "",
      updatedAt: serverTimestamp(),
      isOnline: true,
        lastSeen: serverTimestamp()
    };

    if (!profile.username && isGoogleAccount(user)) {
      const promptedUsername = await promptForGoogleUsername(user, profile);
      if (!promptedUsername) {
        throw new Error("Choose a username to finish Google sign-in.");
      }
      profileUpdates.username = promptedUsername;
      profileUpdates.usernameLower = promptedUsername;
    } else if (!profile.username && nextUsername) {
      profileUpdates.username = nextUsername;
      profileUpdates.usernameLower = nextUsername;
    } else if (profile.username && !profile.usernameLower) {
      profileUpdates.usernameLower = normalizeUsername(profile.username);
    }

    if (!profile.settings) {
      profileUpdates.settings = createDefaultUserSettings();
    }

    state.profile = normalizeUserRecord(user.uid, profile);
    state.preferences = {
      ...state.preferences,
      ...(profile.settings || {})
    };

    await withTimeout(updateDoc(userRef, profileUpdates).catch(() => {}), 2000, "Profile update").catch(() => {});

    const usernameToSync = normalizeUsername(profileUpdates.username || profile.username || nextUsername);
    if (usernameToSync) {
      await withTimeout(setDoc(doc(db, "usernames", usernameToSync), {
        uid: user.uid,
        username: usernameToSync,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {}), 2000, "Username sync").catch(() => {});
    }
    clearPendingProfileProvision(user.uid);
    return profile;
  }

  if (!isPendingProfileProvisionAllowed(user)) {
    const missingProfileError = new Error("missing-profile-document");
    missingProfileError.code = "missing-profile-document";
    throw missingProfileError;
  }

  const fallbackName = deriveUsernameSeed(user.displayName, user.email?.split("@")[0], user.uid);
  try {
    const username = isGoogleAccount(user)
      ? await withTimeout(promptForGoogleUsername(user), 20000, "Google username prompt")
      : await withTimeout(generateAvailableUsername(fallbackName), 2500, "Username generation");
    if (!username) {
      throw new Error("Choose a username to finish Google sign-in.");
    }
    await withTimeout(reserveUserProfile(user, {
      username,
      displayName: user.displayName || fallbackName,
      bio: "",
      email: user.email || ""
    }), 3000, "Profile reservation");
    clearPendingProfileProvision(user.uid);
    state.profile = normalizeUserRecord(user.uid, {
      ...(state.profile || buildFallbackProfile(user)),
      username,
      usernameLower: username
    });
    return state.profile;
  } catch (error) {
    if (isRecoverableFirestoreError(error)) {
      startupLog("Profile reservation deferred", error, "warn");
      state.profile = state.profile || buildFallbackProfile(user);
      return state.profile;
    }
    throw error;
  }
}

async function handleSignup(event) {
  event.preventDefault();
  setAuthFeedback("");
  const displayName = dom.signupDisplayName.value.trim();
  const usernameInput = dom.signupUsername.value.trim();
  const email = dom.signupEmail.value.trim();
  const phone = dom.signupPhone.value.trim();
  const password = dom.signupPassword.value;
  const confirmPassword = dom.signupConfirmPassword.value;
  const bio = dom.signupBio.value.trim();

  if (!displayName) {
    setAuthFeedback("Enter your display name to create an account.", "error");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setAuthFeedback("Use a valid email address.", "error");
    return;
  }

  if (!dom.legalConsent.checked) {
    setAuthFeedback(getFriendlyAuthError({ message: "legal-consent-required" }), "error");
    return;
  }

  if (!/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password) || password.length < 8) {
    setAuthFeedback("Password must be at least 8 characters and include an uppercase letter, number, and special character.", "error");
    return;
  }

  if (password !== confirmPassword) {
    setAuthFeedback("Confirm password does not match.", "error");
    return;
  }

  if (phone && !/^\+?91[\s-]?\d{10}$|^\d{10}$/.test(phone.replace(/\s+/g, ""))) {
    setAuthFeedback("Use a valid Indian phone number, for example +91 9876543210.", "error");
    return;
  }

  const usernameCheck = await checkUsernameAvailability(usernameInput);
  if (!usernameCheck.ok) {
    setAuthFeedback(usernameCheck.message, "error");
    return;
  }

  setBusy(dom.signupSubmitBtn, true, "Creating...");
  try {
    await setAuthPersistenceMode(shouldRememberSession());
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    setPendingProfileProvision(credential.user, "signup");
    await updateProfile(credential.user, { displayName });
    try {
      let photoURL = "";
      if (state.selectedSignupPhoto) {
        photoURL = await uploadImageToStorage(state.selectedSignupPhoto, "profile-photos");
      }
      await reserveUserProfile(credential.user, {
        username: usernameCheck.username,
        displayName,
        bio,
        email,
        phone,
        photoURL
      });
      clearPendingProfileProvision(credential.user.uid);
    } catch (error) {
      clearPendingProfileProvision(credential.user.uid);
      await deleteUser(credential.user).catch(() => {});
      throw error;
    }
    showToast("Account created successfully.", "success");
  } catch (error) {
    setAuthFeedback(getFriendlyAuthError(error), "error");
  } finally {
    setBusy(dom.signupSubmitBtn, false, "Creating...");
  }
}

async function handleSignin(event) {
  event.preventDefault();
  setAuthFeedback("");
  const email = dom.signinEmail.value.trim();
  const password = dom.signinPassword.value;
  if (!email) {
    setAuthFeedback("Enter your email address.", "error");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setAuthFeedback("Use a valid email address.", "error");
    return;
  }
  if (!password) {
    setAuthFeedback("Enter your password.", "error");
    return;
  }
  setBusy(dom.signinSubmitBtn, true, "Signing in...");
  try {
    await setAuthPersistenceMode(shouldRememberSession());
    await signInWithEmailAndPassword(auth, email, password);
    showToast("Welcome back.", "success");
  } catch (error) {
    setAuthFeedback(getFriendlyAuthError(error), "error");
  } finally {
    setBusy(dom.signinSubmitBtn, false, "Signing in...");
  }
}

async function handleGoogleAuth() {
  setAuthFeedback("");
  setBusy(dom.googleSigninBtn, true, "Opening Google...");
  setBusy(dom.googleSignupBtn, true, "Opening Google...");
  try {
    await setAuthPersistenceMode(shouldRememberSession());
    const credential = await signInWithPopup(auth, googleProvider);
    setPendingProfileProvision(credential.user, "google");
    await ensureGoogleUserDocument(credential.user);
    showToast("Google sign-in complete.", "success");
  } catch (error) {
    clearPendingProfileProvision();
    setAuthFeedback(getFriendlyAuthError(error), "error");
  } finally {
    setBusy(dom.googleSigninBtn, false, "Opening Google...");
    setBusy(dom.googleSignupBtn, false, "Opening Google...");
  }
}

async function handlePasswordReset() {
  const email = dom.signinEmail.value.trim();
  if (!email) {
    setAuthFeedback("Enter your email address first, then try reset password.", "error");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setAuthFeedback("Use a valid email address before requesting a reset link.", "error");
    return;
  }
  setBusy(dom.forgotPasswordBtn, true, "Sending...");
  try {
    await sendPasswordResetEmail(auth, email);
    setAuthFeedback(`Password reset link sent to ${email}.`);
  } catch (error) {
    setAuthFeedback(getFriendlyAuthError(error), "error");
  } finally {
    setBusy(dom.forgotPasswordBtn, false, "Sending...");
  }
}

async function updatePresence(isOnline, immediate = false) {
  if (!state.currentUser) {
    return;
  }

  const writePresence = async () => {
    try {
      await updateDoc(doc(db, "users", state.currentUser.uid), {
        isOnline,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (_error) {
      return;
    }
  };

  window.clearTimeout(state.presenceTimer);
  if (immediate) {
    await writePresence();
    return;
  }

  state.presenceTimer = window.setTimeout(() => {
    writePresence().catch(() => {});
  }, PRESENCE_DEBOUNCE_MS);
}

function startProfileSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.profile === "function") {
    state.unsubscribers.profile();
  }

  state.unsubscribers.profile = onSnapshot(
    doc(db, "users", state.currentUser.uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        return;
      }
      state.profile = normalizeUserRecord(snapshot.id, snapshot.data());
      state.preferences = {
        ...state.preferences,
        ...(state.profile.settings || {})
      };
      renderProfileSummary();
      populateDeviceSelectors();
      renderActiveConversationHeader();
    },
    () => {
      showErrorBanner("Your profile could not be kept in sync.");
    }
  );
}

function startUsersSubscription() {
  if (typeof state.unsubscribers.users === "function") {
    state.unsubscribers.users();
  }

  state.unsubscribers.users = onSnapshot(
    query(collection(db, "users"), limit(200)),
    (snapshot) => {
      const users = snapshot.docs
        .map((item) => normalizeUserRecord(item.id, item.data()))
        .filter((user) => !isDemoUserRecord(user));
      debugLog("user list fetched", {
        count: users.length
      });
      state.users = users.filter((user) => user.uid !== state.currentUser?.uid);
      state.userMap = new Map(users.map((user) => [user.uid, user]));
      renderContacts();
      renderConversationList();
      renderDashboardSummary();
      renderRooms();
      renderActiveConversationHeader();
      if (state.incomingCall?.peerId) {
        state.incomingCall.peer = getUserFromCache(state.incomingCall.peerId) || state.incomingCall.peer;
        renderIncomingCall();
      }
    },
    () => {
      showErrorBanner("The user directory could not be loaded.");
    }
  );
}

function startFriendshipsSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.friendships === "function") {
    state.unsubscribers.friendships();
  }

  const friendshipsRef = query(
    collection(db, "friendships"),
    where("members", "array-contains", state.currentUser.uid)
  );

  state.unsubscribers.friendships = onSnapshot(
    friendshipsRef,
    (snapshot) => {
      state.friendships = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((item) => !["cancelled", "removed", "rejected"].includes(item.status));

      state.friendRequests = state.friendships.filter((item) => item.status === "pending");
      state.friends = state.friendships
        .filter((item) => item.status === "accepted")
        .map((item) => {
          const friendId = item.members.find((uid) => uid !== state.currentUser.uid);
          return getUserFromCache(friendId);
        })
        .filter(Boolean);

      debugLog("friendships updated", {
        total: state.friendships.length,
        pending: state.friendRequests.length,
        friends: state.friends.length
      });
      renderContacts();
      renderFriendPanels();
    },
    () => {
      showErrorBanner("Friend relationships could not be loaded.");
    }
  );
}

function startConversationsSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.conversations === "function") {
    state.unsubscribers.conversations();
  }

  const conversationsRef = query(
    collection(db, "conversations"),
    where("members", "array-contains", state.currentUser.uid)
  );

  state.unsubscribers.conversations = onSnapshot(
    conversationsRef,
    (snapshot) => {
      const nextConversations = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => toMillis(right.updatedAt || right.lastMessage?.createdAt) - toMillis(left.updatedAt || left.lastMessage?.createdAt));

      nextConversations.forEach((conversation) => {
        const latestAt = toMillis(conversation.lastMessage?.createdAt);
        const hasSeenScope = state.lastConversationActivity.has(conversation.id);
        const previousAt = Number(state.lastConversationActivity.get(conversation.id) || 0);
        state.lastConversationActivity.set(conversation.id, latestAt);
        if (!hasSeenScope || !latestAt || latestAt <= previousAt || conversation.lastMessage?.senderId === state.currentUser?.uid) {
          return;
        }
        const peerId = getPeerIdFromConversation(conversation);
        const peer = getUserFromCache(peerId);
        const isActiveScope = state.activeSection === "chats" && state.activeConversationId === conversation.id && document.visibilityState === "visible";
        triggerMessageNotification({
          kind: "direct",
          scopeId: `direct:${conversation.id}`,
          senderName: getUserDisplayName(peer) || peer?.username || "New message",
          preview: conversation.lastMessage?.text || "New message",
          isActiveScope
        });
      });

      state.conversations = nextConversations;

      renderConversationList();
      updateMobileNavBadges();

      if (state.activeConversationId && !state.conversations.some((conversation) => conversation.id === state.activeConversationId)) {
        state.activeConversationId = null;
        state.activeConversation = null;
        state.activePeerId = null;
        state.messages = [];
        clearActiveConversationSubscriptions();
        renderMessages();
        renderActiveConversationHeader();
        showConversationShell(false);
      }
    },
    () => {
      showErrorBanner("Conversation updates are temporarily unavailable.");
    }
  );
}

function startRoomsSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.rooms === "function") {
    state.unsubscribers.rooms();
  }

  const roomsRef = query(collection(db, "rooms"), where("members", "array-contains", state.currentUser.uid));
  state.unsubscribers.rooms = onSnapshot(
    roomsRef,
    (snapshot) => {
      const nextRooms = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => toMillis(right.updatedAt) - toMillis(left.updatedAt));
      nextRooms.forEach((room) => {
        const latestAt = toMillis(room.lastMessage?.createdAt);
        const hasSeenScope = state.lastRoomActivity.has(room.id);
        const previousAt = Number(state.lastRoomActivity.get(room.id) || 0);
        state.lastRoomActivity.set(room.id, latestAt);
        if (!hasSeenScope || !latestAt || latestAt <= previousAt || room.lastMessage?.senderId === state.currentUser?.uid) {
          return;
        }
        const sender = getUserFromCache(room.lastMessage?.senderId);
        const isActiveScope = state.activeSection === "rooms" && state.activeRoomId === room.id && document.visibilityState === "visible";
        triggerMessageNotification({
          kind: "group",
          scopeId: `room:${room.id}`,
          senderName: getUserDisplayName(sender) || sender?.username || room.name || "Room update",
          preview: `${room.name || "Room"} - ${room.lastMessage?.text || "New activity"}`,
          isActiveScope
        });
      });
      state.rooms = nextRooms;
      renderDashboardSummary();
      renderRooms();

      if (state.activeRoomId && !state.rooms.some((room) => room.id === state.activeRoomId)) {
        clearActiveRoomSubscriptions();
      }
    },
    () => {
      showErrorBanner("Rooms could not be loaded.");
    }
  );
}

function startDiscoverableRoomsSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.discoverableRooms === "function") {
    state.unsubscribers.discoverableRooms();
  }
  const discoverableRef = query(collection(db, "rooms"), where("privacy", "==", "public"), limit(60));
  state.unsubscribers.discoverableRooms = onSnapshot(
    discoverableRef,
    (snapshot) => {
      state.discoverableRooms = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((room) => room.ownerId !== state.currentUser?.uid || (room.members || []).includes(state.currentUser.uid))
        .sort((left, right) => Number(right.activeNow || 0) - Number(left.activeNow || 0));
      renderDashboardSummary();
      renderRooms();
    },
    () => {
      showErrorBanner("Public vibe rooms could not be loaded.");
    }
  );
}

function startGhostPingSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.ghostPings === "function") {
    state.unsubscribers.ghostPings();
  }
  const ghostRef = query(collection(db, "ghostPings"), orderBy("createdAt", "desc"), limit(50));
  state.unsubscribers.ghostPings = onSnapshot(
    ghostRef,
    (snapshot) => {
      state.ghostPings = snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((entry) => ["same-vibe", "room-prompt"].includes(entry.visibility));
      renderDashboardSummary();
    },
    () => {
      showErrorBanner("Shared Ghost Pings could not be loaded.");
    }
  );
}

function startPrivateJournalSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.privateJournal === "function") {
    state.unsubscribers.privateJournal();
  }
  const journalRef = query(
    collection(db, "privateJournal", state.currentUser.uid, "entries"),
    orderBy("createdAt", "desc"),
    limit(30)
  );
  state.unsubscribers.privateJournal = onSnapshot(
    journalRef,
    (snapshot) => {
      state.privateJournalEntries = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      renderDashboardSummary();
    },
    () => {
      showErrorBanner("Your private journal could not be loaded.");
    }
  );
}

function clearActiveRoomSubscriptions() {
  if (typeof state.unsubscribers.activeRoom === "function") {
    state.unsubscribers.activeRoom();
  }
  if (typeof state.unsubscribers.roomMessages === "function") {
    state.unsubscribers.roomMessages();
  }
  state.unsubscribers.activeRoom = null;
  state.unsubscribers.roomMessages = null;
  state.activeRoomId = null;
  state.activeRoom = null;
  state.roomMessages = [];
  renderRooms();
}

function renderRooms() {
  if (!dom.roomsList) {
    return;
  }
  renderRoomsVibeSpotlight();
  if (dom.vibeRoomSearch && dom.vibeRoomSearch.value !== state.vibeRoomSearch) {
    dom.vibeRoomSearch.value = state.vibeRoomSearch;
  }
  const vibeSearchValue = normalizeSearchText(dom.vibeRoomSearch?.value || state.vibeRoomSearch || "");
  const vibeFilter = state.activeVibeFilter || "all";
  const publicRooms = getUnifiedVibeRooms().filter((room) => {
    const roomMood = inferRoomMoodTag(room);
    const haystack = normalizeSearchText(`${room.name || ""} ${room.kind || ""} ${roomMood} ${room.lastMessage?.text || ""}`);
    return (vibeFilter === "all" || roomMood === vibeFilter) && (!vibeSearchValue || haystack.includes(vibeSearchValue));
  });
  if (dom.vibeRoomFilterChips) {
    dom.vibeRoomFilterChips.innerHTML = [
      `<button class="section-tab ${vibeFilter === "all" ? "active" : ""}" type="button" data-vibe-filter="all">All vibes</button>`,
      ...EXTENDED_VIBE_OPTIONS.map((vibe) => `
        <button class="section-tab ${vibeFilter === vibe.id ? "active" : ""}" type="button" data-vibe-filter="${escapeHtml(vibe.id)}">${escapeHtml(vibe.label)}</button>
      `)
    ].join("");
    dom.vibeRoomFilterChips.querySelectorAll("[data-vibe-filter]").forEach((button) => {
      button.addEventListener("click", () => {
        state.activeVibeFilter = button.dataset.vibeFilter || "all";
        renderRooms();
      });
    });
  }
  renderVibeRoomCards(dom.vibeRoomResults, publicRooms.slice(0, 8), {
    emptyMessage: "No one is in this vibe yet — be the first to start the mood."
  });
  const filterValue = normalizeSearchText(state.searchTerm || "");
  const visibleRooms = state.rooms.filter((room) => {
    const haystack = normalizeSearchText(`${room.name || ""} ${room.kind || ""} ${(room.lastMessage?.text || "")}`);
    return !filterValue || haystack.includes(filterValue);
  });
  dom.roomsList.innerHTML = "";
  if (!visibleRooms.length) {
    dom.roomsList.innerHTML = `<div class="stack-item"><strong>${filterValue ? "No room matches" : "No rooms yet"}</strong><span>${filterValue ? "Try another room name, type, or latest message phrase." : "Create a group, gaming, or study room to get started."}</span></div>`;
  } else {
    visibleRooms.forEach((room) => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = `stack-item room-list-item ${room.id === state.activeRoomId ? "active" : ""}`;
      const lastPreview = room.lastMessage?.text || `${getRoomThemeBadge(room.kind)} room`;
      node.innerHTML = `
        <div class="avatar room-list-avatar"></div>
        <div class="room-list-copy">
          <div class="stack-item-head">
            <strong>${escapeHtml(room.name || "Untitled Room")}</strong>
            <span class="room-inline-badges">
              <span class="room-theme-badge">${escapeHtml(getRoomThemeBadge(room.kind))}</span>
              <span class="room-theme-badge vibe-tag">${escapeHtml(getVibeMeta(inferRoomMoodTag(room)).label)}</span>
              <span class="room-privacy-badge ${escapeHtml(room.privacy || "private")}">${escapeHtml(room.privacy || "private")}</span>
            </span>
          </div>
          <span>${escapeHtml(lastPreview)}</span>
          <span>${escapeHtml(String((room.members || []).length))} members · ${escapeHtml(getRoomActivityLabel(room))}</span>
        </div>
      `;
      decorateRoomAvatar(node.querySelector(".room-list-avatar"), room);
      node.addEventListener("click", () => activateRoom(room.id));
      dom.roomsList.appendChild(node);
    });
  }

  const roomTitle = state.activeRoom?.name || "Select a room";
  dom.roomTitle.textContent = roomTitle;
  decorateRoomAvatar(dom.roomAvatar, state.activeRoom || { name: "Room" });
  dom.roomMeta.classList.toggle("hidden", !state.activeRoom);
  dom.roomLiveStrip?.classList.toggle("hidden", !state.activeRoom);
  dom.roomActions.classList.toggle("hidden", !state.activeRoom || !canManageRoom());
  dom.roomMembersList.classList.toggle("hidden", !state.activeRoom);
  if (dom.changeRoomPhotoBtn) {
    dom.changeRoomPhotoBtn.disabled = !state.activeRoom || !canManageRoom();
  }
  dom.roomMeta.textContent = state.activeRoom
    ? `${state.activeRoom.kind || "group"} room · ${(state.activeRoom.members || []).length} members · ${getRoomPermissions(state.activeRoom).postingPolicy === "staff" ? "staff-only posts" : "everyone can post"}`
    : "";
  if (dom.roomLiveStrip) {
    dom.roomLiveStrip.innerHTML = state.activeRoom
      ? `
        <span class="room-live-pill">${escapeHtml(getRoomThemeBadge(state.activeRoom.kind))}</span>
        <span class="room-live-pill">${escapeHtml((state.activeRoom.privacy || "private").toUpperCase())}</span>
        <span class="room-live-pill">${escapeHtml(getRoomActivityLabel(state.activeRoom))}</span>
      `
      : "";
  }
  if (state.activeRoom) {
    dom.roomMeta.textContent = `${getVibeMeta(inferRoomMoodTag(state.activeRoom)).label} vibe · ${(state.activeRoom.members || []).length} members · ${getRoomPermissions(state.activeRoom).postingPolicy === "staff" ? "staff-only posts" : "everyone can post"}`;
    if (dom.roomLiveStrip) {
      dom.roomLiveStrip.innerHTML = `
        <span class="room-live-pill">${escapeHtml(getRoomThemeBadge(state.activeRoom.kind))}</span>
        <span class="room-live-pill">${escapeHtml(getVibeMeta(inferRoomMoodTag(state.activeRoom)).label)}</span>
        <span class="room-live-pill">${escapeHtml((state.activeRoom.privacy || "private").toUpperCase())}</span>
        <span class="room-live-pill">${escapeHtml(getRoomActivityLabel(state.activeRoom))}</span>
      `;
    }
  }
  dom.roomComposerForm.classList.toggle("hidden", !state.activeRoom);
  if (dom.roomSendBtn) {
    dom.roomSendBtn.disabled = Boolean(state.activeRoom) && !canMessageInRoom();
  }
  if (dom.roomMessageInput) {
    dom.roomMessageInput.disabled = Boolean(state.activeRoom) && !canMessageInRoom();
    dom.roomMessageInput.placeholder = state.activeRoom && !canMessageInRoom()
      ? "Only staff can post in this room"
      : "Message the room";
  }
  syncRoomPhotoSelectionUi();

  dom.roomFeed.innerHTML = "";
  if (!state.activeRoom) {
    dom.roomMembersList.innerHTML = "";
    if (dom.roomLiveStrip) {
      dom.roomLiveStrip.innerHTML = "";
    }
    dom.roomFeed.innerHTML = '<div class="stack-item"><strong>Select a room</strong><span>Choose a room from the list or create a new one.</span></div>';
    return;
  }

  const roomMembers = (state.activeRoom.members || [])
    .map((uid) => {
      if (uid === state.currentUser?.uid) {
        return state.profile ? { ...state.profile, uid } : null;
      }
      return getUserFromCache(uid);
    })
    .filter(Boolean);
  const canManage = canManageRoom();
  dom.roomMembersList.innerHTML = roomMembers.map((member) => {
    const role = getRoomMemberRole(state.activeRoom, member.uid);
    const presenceText = member.uid === state.currentUser?.uid
      ? "You"
      : member.isOnline
        ? "Online"
        : presenceLabel(member);
    return `
      <div class="stack-item">
        <div class="stack-item-head">
          <strong>${escapeHtml(member.displayName || member.username || "Member")}</strong>
          <span class="room-role-badge ${escapeHtml(role)}">${escapeHtml(role)}</span>
        </div>
        <div class="stack-item-actions">
          <span>${escapeHtml(member.username ? `@${member.username}` : presenceText)}</span>
          ${canManageSpecificRoomMember(member.uid, state.activeRoom) ? `<button class="button secondary small room-member-role-btn" data-member-id="${escapeHtml(member.uid)}" data-current-role="${escapeHtml(role)}" data-member-name="${escapeHtml(member.username || member.displayName || "member")}" type="button">Role</button>` : ""}
          ${canManageSpecificRoomMember(member.uid, state.activeRoom) ? `<button class="button secondary small room-member-remove-btn" data-member-id="${escapeHtml(member.uid)}" data-member-name="${escapeHtml(member.username || member.displayName || "member")}" type="button">Remove</button>` : ""}
        </div>
      </div>
    `;
  }).join("");
  dom.roomMembersList.querySelectorAll(".room-member-role-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const memberId = button.dataset.memberId || "";
      const currentRole = button.dataset.currentRole || "member";
      const memberName = button.dataset.memberName || "member";
      changeRoomMemberRole(memberId, currentRole, memberName).catch(() => {});
    });
  });
  dom.roomMembersList.querySelectorAll(".room-member-remove-btn").forEach((button) => {
    button.addEventListener("click", async () => {
      const memberId = button.dataset.memberId;
      const memberName = button.dataset.memberName || "member";
      await updateDoc(doc(db, "rooms", state.activeRoom.id), {
        members: arrayRemove(memberId),
        adminIds: arrayRemove(memberId),
        [`roles.${memberId}`]: deleteField(),
        updatedAt: serverTimestamp()
      }).then(() => {
        showToast(`${memberName} removed from the room.`, "success");
      }).catch(() => {
        showToast("Room member could not be removed.", "error");
      });
    });
  });

  if (!state.roomMessages.length) {
    dom.roomFeed.innerHTML = '<div class="stack-item"><strong>No room messages yet</strong><span>Start the conversation in this room.</span></div>';
    return;
  }

  state.roomMessages.forEach((message) => {
    const author = getUserFromCache(message.senderId);
    const node = document.createElement("article");
    node.className = `message ${message.senderId === state.currentUser?.uid ? "mine" : ""}`;
    const bubbleContent = message.type === "image" && message.imageUrl
      ? `<img src="${escapeHtml(message.imageUrl)}" alt="Room image"><div>${escapeHtml(message.text || "")}</div>`
      : escapeHtml(message.text || "");
    node.innerHTML = `
      <div class="message-bubble">${bubbleContent}</div>
      <div class="message-meta">
        <span>${escapeHtml(author?.displayName || author?.username || "Member")}</span>
        <span>${escapeHtml(formatTime(message.createdAt))}</span>
      </div>
    `;
    dom.roomFeed.appendChild(node);
  });
  dom.roomFeed.scrollTop = dom.roomFeed.scrollHeight;
}

async function createRoom(kind = "group") {
  openRoomCreator(kind);
}

async function activateRoom(roomId) {
  clearActiveRoomSubscriptions();
  state.activeRoomId = roomId;

  state.unsubscribers.activeRoom = onSnapshot(
    doc(db, "rooms", roomId),
    (snapshot) => {
      if (!snapshot.exists()) {
        clearActiveRoomSubscriptions();
        return;
      }
      state.activeRoom = { id: snapshot.id, ...snapshot.data() };
      renderRooms();
    }
  );

  state.unsubscribers.roomMessages = onSnapshot(
    query(collection(db, "rooms", roomId, "messages"), orderBy("createdAt", "asc"), limit(200)),
    (snapshot) => {
      state.roomMessages = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      renderRooms();
    }
  );
}

async function sendRoomMessage(event) {
  event.preventDefault();
  const text = dom.roomMessageInput.value.trim();
  if (!text || !state.activeRoomId) {
    return;
  }
  if (!canMessageInRoom()) {
    showToast("Only staff can post in this room right now.", "info");
    return;
  }
  try {
    await addDoc(collection(db, "rooms", state.activeRoomId, "messages"), {
      text,
      senderId: state.currentUser.uid,
      createdAt: serverTimestamp(),
      type: "text"
    });
    await updateDoc(doc(db, "rooms", state.activeRoomId), {
      updatedAt: serverTimestamp(),
      lastMessage: {
        text,
        senderId: state.currentUser.uid,
        createdAt: serverTimestamp(),
        type: "text"
      }
    });
    dom.roomMessageInput.value = "";
    incrementChallengeMetric("studyActions", state.activeRoom?.kind === "study" ? 1 : 0).catch(() => {});
  } catch (_error) {
    showToast("Room message failed to send.", "error");
  }
}

async function addRoomMember() {
  if (!state.activeRoom) {
    return;
  }
  if (!canInviteToRoom()) {
    showToast("You do not have permission to invite members to this room.", "info");
    return;
  }
  const username = await openActionPrompt({
    title: "Add room member",
    message: "Enter the username of an accepted friend to add them to this room.",
    label: "Username",
    placeholder: "friend_username",
    confirmText: "Add member"
  });
  if (!username) {
    return;
  }

  const candidate = await findUserByUsername(username);
  if (!candidate) {
    showToast("No matching user found.", "info");
    return;
  }
  if (candidate.uid === state.currentUser?.uid) {
    showToast("You are already in this room.", "info");
    return;
  }
  if ((state.activeRoom.members || []).includes(candidate.uid)) {
    showToast("That user is already a member of this room.", "info");
    return;
  }
  const friendship = getFriendshipWithUser(candidate.uid);
  if (!friendship || friendship.status !== "accepted") {
    showToast("Only accepted friends can be added to rooms right now.", "info");
    return;
  }

  await updateDoc(doc(db, "rooms", state.activeRoom.id), {
    members: arrayUnion(candidate.uid),
    [`roles.${candidate.uid}`]: "member",
    updatedAt: serverTimestamp()
  }).catch(() => {
    showToast("Room member could not be added.", "error");
  });
}

async function renameActiveRoom() {
  if (!state.activeRoom || !canManageRoom()) {
    showToast("Only room admins can rename this room.", "info");
    return;
  }

  const nextName = await openActionPrompt({
    title: "Rename room",
    message: "Give this room a fresh name that still fits the vibe.",
    label: "Room name",
    value: state.activeRoom.name || "",
    placeholder: "Night squad, Study grind, Pixel party",
    confirmText: "Rename room"
  });
  if (!nextName || !nextName.trim()) {
    return;
  }

  await updateDoc(doc(db, "rooms", state.activeRoom.id), {
    name: nextName.trim(),
    updatedAt: serverTimestamp()
  }).then(() => {
    showToast("Room renamed successfully.", "success");
  }).catch(() => {
    showToast("Room could not be renamed.", "error");
  });
}

async function changeRoomMemberRole(memberId, currentRole, memberName) {
  if (!state.activeRoom || !canManageSpecificRoomMember(memberId, state.activeRoom)) {
    showToast("You cannot change that member's role.", "info");
    return;
  }

  const roleInput = await openActionPrompt({
    title: "Change member role",
    message: `Choose a new role for ${memberName}.`,
    label: "Role",
    value: currentRole === "owner" ? "admin" : currentRole,
    selectOptions: [
      { label: "Member", value: "member" },
      { label: "Moderator", value: "moderator" },
      { label: "Admin", value: "admin" }
    ],
    confirmText: "Update role"
  });
  if (!roleInput) {
    return;
  }

  const nextRole = String(roleInput || "").trim().toLowerCase();
  if (!["member", "moderator", "admin"].includes(nextRole)) {
    showToast("Use member, moderator, or admin.", "error");
    return;
  }

  const actingRole = getRoomMemberRole(state.activeRoom, state.currentUser?.uid);
  if (nextRole === "admin" && actingRole !== "owner" && actingRole !== "admin") {
    showToast("Only owners or admins can assign admin roles.", "info");
    return;
  }

  const payload = {
    updatedAt: serverTimestamp()
  };

  if (nextRole === "admin") {
    payload.adminIds = arrayUnion(memberId);
    payload[`roles.${memberId}`] = "admin";
  } else if (nextRole === "moderator") {
    payload.adminIds = arrayRemove(memberId);
    payload[`roles.${memberId}`] = "moderator";
  } else {
    payload.adminIds = arrayRemove(memberId);
    payload[`roles.${memberId}`] = "member";
  }

  await updateDoc(doc(db, "rooms", state.activeRoom.id), payload).then(() => {
    showToast(`${memberName} is now ${nextRole}.`, "success");
  }).catch(() => {
    showToast("That role update did not save.", "error");
  });
}

async function removeRoomMember() {
  if (!state.activeRoom || !canManageRoom()) {
    showToast("Only room admins can remove members.", "info");
    return;
  }

  const username = await openActionPrompt({
    title: "Remove room member",
    message: "Enter the username you want to remove from this room.",
    label: "Username",
    placeholder: "friend_username",
    confirmText: "Remove member"
  });
  if (!username) {
    return;
  }

  const candidate = await findUserByUsername(username);
  if (!candidate || !(state.activeRoom.members || []).includes(candidate.uid)) {
    showToast("That user is not in this room.", "info");
    return;
  }
  if (candidate.uid === state.currentUser?.uid) {
    showToast("Use another admin account if you need to remove yourself.", "info");
    return;
  }

  await updateDoc(doc(db, "rooms", state.activeRoom.id), {
    members: arrayRemove(candidate.uid),
    adminIds: arrayRemove(candidate.uid),
    updatedAt: serverTimestamp()
  }).then(() => {
    showToast("Room member removed.", "success");
  }).catch(() => {
    showToast("Room member could not be removed.", "error");
  });
}

function renderAiFeed() {
  if (!dom.aiChatFeed) {
    return;
  }
  const botConfig = getBotConfig(state.aiBot);
  dom.aiBotTitle.textContent = botConfig.label;
  dom.aiChatFeed.innerHTML = "";

  if (!state.aiMessages.length) {
    const helperText = hasHostedBackendApi()
      ? botConfig.starter
      : `${botConfig.starter} Backend AI is paused in this build, so Nexify Connect will fall back to quick local guidance.`;
    dom.aiChatFeed.innerHTML = `<div class="ai-bubble"><strong>${escapeHtml(botConfig.label)}</strong><span>${escapeHtml(helperText)}</span></div>`;
    return;
  }

  state.aiMessages.forEach((message) => {
    const node = document.createElement("div");
    node.className = `ai-bubble ${message.role === "user" ? "user" : ""}`;
    node.innerHTML =
      message.code
        ? `<strong>${escapeHtml(message.role === "user" ? "You" : botConfig.label)}</strong><pre>${escapeHtml(message.code)}</pre>`
        : `<strong>${escapeHtml(message.role === "user" ? "You" : botConfig.label)}</strong><span>${escapeHtml(message.text)}</span>`;
    dom.aiChatFeed.appendChild(node);
  });
  dom.aiChatFeed.scrollTop = dom.aiChatFeed.scrollHeight;
}

function buildLocalAiFallback(botId, prompt) {
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) {
    return "Ask me something and I will try to help with a quick local fallback.";
  }

  if (botId === "coding") {
    return `Local coding fallback: break the issue into repro, failing area, likely cause, and smallest safe fix. Start by checking the console, network tab, and the event path tied to "${cleanPrompt.slice(0, 80)}".`;
  }
  if (botId === "gaming") {
    return `Local gaming fallback: focus on role clarity, one fast improvement, and one backup plan. For "${cleanPrompt.slice(0, 80)}", start with loadout, communication, and timing.`;
  }
  if (botId === "study") {
    return `Local study fallback: summarize the topic, list the 3 key ideas, and test yourself with one short question. For "${cleanPrompt.slice(0, 80)}", I would start with the definition, example, and memory hook.`;
  }
  return `Local assistant fallback: I cannot reach the live AI right now, but here is a useful next step for "${cleanPrompt.slice(0, 80)}": write the goal, the blocker, and the smallest action you can take in the next 10 minutes.`;
}

function renderScannerResult(result, claim) {
  if (!dom.scannerResults) {
    return;
  }
  dom.scannerResults.innerHTML = `
    <div class="scanner-result-card">
      <div class="stack-item-head">
        <strong>${escapeHtml(claim)}</strong>
        <span class="scanner-badge ${escapeHtml(result.verdict)}">${escapeHtml(result.label)}</span>
      </div>
      <span>${escapeHtml(result.summary)}</span>
      <div class="stack-list">
        ${
          result.sources.length
            ? result.sources.map((source) => `
              <div class="stack-item">
                <strong>${escapeHtml(source.title)}</strong>
                <span>${escapeHtml(source.extract)}</span>
                <a href="${source.url}" target="_blank" rel="noreferrer">Open source</a>
              </div>
            `).join("")
            : '<div class="stack-item"><span>No public source excerpts were returned.</span></div>'
        }
      </div>
    </div>
  `;
}

function renderQuiz() {
  const question = QUIZ_BANK[state.quizIndex % QUIZ_BANK.length];
  dom.quizQuestion.textContent = question.question;
  dom.quizFeedback.textContent = "";
  dom.quizOptions.innerHTML = "";
  question.options.forEach((option, index) => {
    const button = createActionButton(option, "secondary", () => answerQuiz(index));
    dom.quizOptions.appendChild(button);
  });
}

function renderTicTacToe() {
  if (!dom.ticBoard) {
    return;
  }
  const cells = dom.ticBoard.querySelectorAll(".tic-cell");
  cells.forEach((cell, index) => {
    cell.textContent = state.ticTacToe.board[index];
    cell.disabled = Boolean(state.ticTacToe.winner || state.ticTacToe.board[index]);
  });

  if (state.ticTacToe.winner === "draw") {
    dom.ticStatus.textContent = "It is a draw.";
  } else if (state.ticTacToe.winner) {
    dom.ticStatus.textContent = `${state.ticTacToe.winner} wins.`;
  } else {
    dom.ticStatus.textContent = `${state.ticTacToe.current} to play.`;
  }
}

function renderChallenges() {
  if (!dom.challengeList) {
    return;
  }

  const challengeDoc = state.todayChallenge;
  const stats = computeChallengeStats(challengeDoc || {
    dateKey: getTodayKey(),
    metrics: {}
  });

  dom.challengeList.innerHTML = "";
  stats.blueprint.forEach((item) => {
    const progress = Math.min(item.target, challengeDoc?.metrics?.[item.metric] || 0);
    const complete = progress >= item.target;
    const node = document.createElement("div");
    node.className = "stack-item";
    node.innerHTML = `
      <div class="stack-item-head">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${progress}/${item.target}</span>
      </div>
      <span>${escapeHtml(item.description)}</span>
      <span>${complete ? "Completed" : `${item.points} points`}</span>
    `;
    dom.challengeList.appendChild(node);
  });

  dom.challengePointsValue.textContent = String((state.profile?.challengeStats?.points || 0) + stats.points);
  dom.streakValue.textContent = String(state.profile?.challengeStats?.streak || 0);
  dom.rewardBadgeList.innerHTML = (state.profile?.badges || []).length
    ? state.profile.badges.map((badge) => `<span class="badge-pill">${escapeHtml(badge)}</span>`).join("")
    : '<span class="badge-pill">Newcomer</span>';
  renderDashboardSummary();
}

async function changeActiveRoomPhoto() {
  if (!state.activeRoom || !canManageRoom()) {
    showToast("Only room admins can change the room icon.", "info");
    return;
  }
  state.roomPhotoTarget = "update";
  dom.roomPhotoInput?.click();
}

async function incrementChallengeMetric(metric, amount = 1) {
  if (!state.currentUser || !metric || amount <= 0) {
    return;
  }

  const dateKey = getTodayKey();
  const docId = `${state.currentUser.uid}_${dateKey}`;
  const challengeRef = doc(db, "userDailyChallenges", docId);
  await setDoc(challengeRef, {
    userId: state.currentUser.uid,
    dateKey,
    metrics: {
      [metric]: increment(amount)
    },
    updatedAt: serverTimestamp()
  }, { merge: true }).catch(() => {});
}

function startChallengeSubscription() {
  if (!state.currentUser) {
    return;
  }
  if (typeof state.unsubscribers.challenges === "function") {
    state.unsubscribers.challenges();
  }

  const dateKey = getTodayKey();
  const challengeRef = doc(db, "userDailyChallenges", `${state.currentUser.uid}_${dateKey}`);
  state.unsubscribers.challenges = onSnapshot(
    challengeRef,
    async (snapshot) => {
      if (!snapshot.exists()) {
        await setDoc(challengeRef, {
          userId: state.currentUser.uid,
          dateKey,
          metrics: {
            messagesSent: 0,
            aiUses: 0,
            gamesPlayed: 0,
            studyActions: 0
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });
        return;
      }
      state.todayChallenge = snapshot.data();
      state.aiUsageToday = snapshot.data()?.metrics?.aiUses || 0;
      renderChallenges();
      renderPlanSummary();
    }
  );
}

async function handleScannerRun() {
  const claim = dom.scannerInput.value.trim();
  if (!claim) {
    showToast("Enter a claim before scanning.", "info");
    return;
  }
  dom.scannerResults.innerHTML = '<div class="stack-item"><span>Scanning public sources...</span></div>';
  try {
    const result = await scanClaimWithWikipedia(claim);
    renderScannerResult(result, claim);
  } catch (error) {
    dom.scannerResults.innerHTML = `<div class="stack-item"><strong>Scanner unavailable</strong><span>${escapeHtml(error.message || "Could not scan right now.")}</span></div>`;
  }
}

async function handleAiSubmit(event) {
  event.preventDefault();
  const prompt = dom.aiPromptInput.value.trim();
  if (!prompt) {
    return;
  }

  const limit = getAiLimitForPlan(getCurrentPlan());
  if (limit !== 999 && state.aiUsageToday >= limit) {
    showToast("You reached today's AI limit for your plan.", "info");
    setActiveSection("premium");
    return;
  }

  state.aiMessages.push({ role: "user", text: prompt });
  renderAiFeed();
  dom.aiPromptInput.value = "";
  dom.aiSendBtn.disabled = true;

  try {
    if (!hasHostedBackendApi()) {
      throw new Error("Backend AI is paused for this build.");
    }
    const token = state.currentUser ? await state.currentUser.getIdToken() : "";
    const response = await requestAiReply({
      botId: state.aiBot,
      prompt,
      authToken: token
    });
    state.aiMessages.push({ role: "assistant", text: response.reply });
    if (Number.isFinite(Number(response.usageToday))) {
      state.aiUsageToday = Number(response.usageToday);
      renderPlanSummary();
    }
  } catch (error) {
    const fallbackText = buildLocalAiFallback(state.aiBot, prompt);
    state.aiMessages.push({ role: "assistant", text: fallbackText });
    showToast(error.message || "Smart tools are using local fallback mode.", "info");
  } finally {
    dom.aiSendBtn.disabled = false;
    renderAiFeed();
  }
}

function setAiBot(botId) {
  state.aiBot = botId;
  state.aiMessages = [];
  dom.aiBotList.querySelectorAll(".ai-bot-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.bot === botId);
  });
  renderAiFeed();
}

function handleTicCell(index) {
  state.ticTacToe = applyTicMove(state.ticTacToe, index);
  renderTicTacToe();
  if (state.ticTacToe.winner) {
    incrementChallengeMetric("gamesPlayed", 1).catch(() => {});
  }
}

function resetTicTacToe() {
  state.ticTacToe = createTicTacToeState();
  renderTicTacToe();
}

function handleRpsMove(move) {
  const result = playRockPaperScissors(move);
  const label =
    result.outcome === "win"
      ? `You played ${move}, bot played ${result.botMove}. You win.`
      : result.outcome === "lose"
        ? `You played ${move}, bot played ${result.botMove}. You lose.`
        : `You both played ${move}. It's a draw.`;
  dom.rpsResult.textContent = label;
  incrementChallengeMetric("gamesPlayed", 1).catch(() => {});
}

function answerQuiz(optionIndex) {
  const question = QUIZ_BANK[state.quizIndex % QUIZ_BANK.length];
  const correct = optionIndex === question.answer;
  dom.quizFeedback.textContent = correct ? "Correct answer." : `Not quite. Correct: ${question.options[question.answer]}`;
  incrementChallengeMetric(correct ? "studyActions" : "gamesPlayed", 1).catch(() => {});
}

function nextQuiz() {
  state.quizIndex += 1;
  renderQuiz();
}

function renderIncomingCall() {
  if (!state.incomingCall) {
    dom.incomingOverlay.classList.add("hidden");
    return;
  }

  decorateAvatar(dom.incomingAvatar, state.incomingCall.peer || { uid: state.incomingCall.peerId, displayName: "U" });
  dom.incomingName.textContent = state.incomingCall.peer?.displayName || state.incomingCall.peer?.username || "Unknown caller";
  dom.incomingType.textContent = state.incomingCall.type === "video" ? "Video call" : "Voice call";
  const incomingNote = document.querySelector(".incoming-note");
  if (incomingNote) {
    incomingNote.textContent = state.incomingCall.type === "video"
      ? "Answer to open the live video layout with your controls already docked."
      : "Answer to jump back into the conversation with clear, focused call controls.";
  }
  dom.incomingOverlay.classList.remove("hidden");
}

function startIncomingCallsSubscription() {
  if (!state.currentUser) {
    return;
  }

  if (typeof state.unsubscribers.incomingCalls === "function") {
    state.unsubscribers.incomingCalls();
  }

  const callsRef = query(collection(db, "calls"), where("calleeId", "==", state.currentUser.uid));
  state.unsubscribers.incomingCalls = onSnapshot(
    callsRef,
    (snapshot) => {
      handleIncomingCallsSnapshot(snapshot).catch(() => {
        showErrorBanner("Incoming call updates are delayed right now.");
      });
    },
    () => {
      showErrorBanner("Incoming call listening failed. Refresh the page if this persists.");
    }
  );
}

async function handleIncomingCallsSnapshot(snapshot) {
  const callDocs = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));

  if (state.incomingCall) {
    const matching = callDocs.find((callItem) => callItem.id === state.incomingCall.id);
    if (!matching || matching.status !== "ringing") {
      stopRingtone();
      state.incomingCall = null;
      renderIncomingCall();
    }
  }

  const ringingCalls = callDocs
    .filter((callItem) => {
      const callAge = Date.now() - toMillis(callItem.createdAt);
      return ["calling", "ringing"].includes(callItem.status) && callAge < CALL_STALE_MS;
    })
    .sort((left, right) => toMillis(right.createdAt) - toMillis(left.createdAt));

  if (!ringingCalls.length) {
    state.lastRingingCallId = null;
    return;
  }

  const newest = ringingCalls[0];
  if (newest.id === state.call.sessionId || newest.id === state.incomingCall?.id) {
    return;
  }

  if (state.call.sessionId) {
    await Promise.allSettled(
      ringingCalls.map((callItem) => markCallBusy(callItem.id))
    );
    return;
  }

  if (newest.id === state.lastRingingCallId && !state.incomingCall) {
    return;
  }

  state.lastRingingCallId = newest.id;
  const peer = await fetchUserProfile(newest.callerId);
  state.incomingCall = {
    ...newest,
    peer,
    peerId: newest.callerId
  };
  renderIncomingCall();
  startRingtone();
}

function buildVideoConstraints(overrides = {}) {
  const constraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
    ...overrides
  };

  if (!constraints.deviceId && !constraints.facingMode && state.preferences.cameraId) {
    constraints.deviceId = { exact: state.preferences.cameraId };
  } else if (!constraints.facingMode) {
    constraints.facingMode = { ideal: state.preferences.cameraFacing || "user" };
  }

  return constraints;
}

async function acquireLocalMedia(type) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser does not support live calling.");
  }

  const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  };

  if (state.preferences.micId) {
    audioConstraints.deviceId = { exact: state.preferences.micId };
  }

  if (type === "audio") {
    return navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: false
    });
  }

  const videoConstraints = buildVideoConstraints();

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: videoConstraints
    });
  } catch (error) {
    const fallbackNames = new Set(["NotFoundError", "OverconstrainedError"]);
    if (fallbackNames.has(error?.name)) {
      showToast("Camera unavailable. Starting without video.", "info");
      return navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false
      });
    }
    throw error;
  }
}

function attachLocalStream(stream) {
  dom.localVideo.srcObject = stream || null;
  dom.localVideo.play().catch(() => {});
}

function attachRemoteStream(stream) {
  dom.remoteVideo.srcObject = stream || null;
  dom.remoteVideo.play().catch(() => {});
}

function syncCallVisualState() {
  const hasRemoteVideo = Boolean(state.call.remoteStream?.getVideoTracks().find((track) => track.readyState === "live" && track.enabled));
  const hasLocalVideo = Boolean(state.call.localStream?.getVideoTracks().find((track) => track.readyState === "live"));
  const canShareScreen = SCREEN_SHARE_ENABLED
    && state.call.type === "video"
    && Boolean(navigator.mediaDevices?.getDisplayMedia);
  dom.callStage.classList.toggle("has-remote-video", hasRemoteVideo);
  dom.callStage.classList.toggle("no-local-video", !hasLocalVideo && !state.call.isScreenSharing);
  dom.callStage.classList.toggle("muted", Boolean(state.call.isMuted));
  dom.callStage.classList.toggle("sharing-screen", Boolean(state.call.isScreenSharing));
  dom.toggleCameraBtn.disabled = state.call.type !== "video" || (!hasLocalVideo && !state.call.isCameraOff);
  if (dom.shareScreenBtn) {
    dom.shareScreenBtn.disabled = !canShareScreen;
    dom.shareScreenBtn.hidden = !canShareScreen;
  }
  if (dom.flipCameraBtn) {
    dom.flipCameraBtn.disabled = state.call.type !== "video" || state.call.isScreenSharing;
  }
  dom.screenShareBanner?.classList.toggle("hidden", !state.call.isScreenSharing);
  dom.toggleMicBtn.textContent = state.call.isMuted ? "Unmute" : "Mic";
  dom.toggleCameraBtn.textContent = state.call.isCameraOff ? "Camera Off" : "Camera";
  if (dom.shareScreenBtn) {
    dom.shareScreenBtn.textContent = state.call.isScreenSharing ? "Sharing" : "Share";
  }
  if (dom.callLiveNote) {
    dom.callLiveNote.textContent = state.call.isMuted
        ? "Your mic is muted. Tap unmute when you are ready."
        : hasRemoteVideo
          ? "Video is live and your controls are docked below."
          : "Voice is live and your controls stay one thumb away.";
  }
}

function openCallStage(callType, peerProfile, statusText, direction) {
  dom.incomingOverlay.classList.add("hidden");
  decorateAvatar(dom.callAvatar, peerProfile || { uid: "call", displayName: "U" });
  dom.callPeerName.textContent = peerProfile?.displayName || peerProfile?.username || "Unknown";
  dom.callTitle.textContent = direction === "outgoing" ? "Calling..." : "Call in progress";
  dom.callKindLabel.textContent = callType === "video" ? "Video Call" : "Voice Call";
  dom.callStatusText.textContent = statusText;
  const callSubcopy = document.querySelector(".call-subcopy");
  if (callSubcopy) {
    callSubcopy.textContent = callType === "video"
      ? "Remote video stays center stage while your controls stay docked and easy to reach."
      : "A cleaner audio-first layout keeps identity, status, and controls easy to read at a glance.";
  }
  if (dom.callLiveNote) {
    dom.callLiveNote.textContent = direction === "outgoing"
      ? "Ringing now. If they answer, your controls will stay right where your thumb expects them."
      : "You are live. Mute, camera, and device controls stay one move away.";
  }
  if (dom.callLiveChip) {
    dom.callLiveChip.textContent = direction === "outgoing" ? "LIVE SOON" : "LIVE";
  }
  dom.callQuality.textContent = "Waiting";
  dom.callTimer.textContent = "00:00";
  dom.callStage.classList.remove("hidden");
  dom.callStage.dataset.callMode = callType === "video" ? "video" : "audio";
  syncCallVisualState();
}

function hideCallStage() {
  dom.callStage.classList.add("hidden");
  dom.screenShareBanner?.classList.add("hidden");
  dom.callTitle.textContent = "Nexify Connect Call";
  dom.callStatusText.textContent = "Connecting...";
  if (dom.callLiveChip) {
    dom.callLiveChip.textContent = "LIVE";
  }
  if (dom.callLiveNote) {
    dom.callLiveNote.textContent = "Your controls stay one thumb away.";
  }
  const callSubcopy = document.querySelector(".call-subcopy");
  if (callSubcopy) {
    callSubcopy.textContent = "Connect Smarter with a focused layout that keeps the important controls close.";
  }
  dom.callQuality.textContent = "Waiting";
  dom.callTimer.textContent = "00:00";
  dom.callStage.classList.remove("has-remote-video");
  dom.callStage.classList.remove("no-local-video");
  delete dom.callStage.dataset.callMode;
  dom.remoteVideo.srcObject = null;
  dom.localVideo.srcObject = null;
}

function resetCallState() {
  state.call = createEmptyCallState();
}

function cleanupCallResources() {
  const current = state.call;
  window.clearTimeout(current.timeout);
  window.clearTimeout(current.disconnectTimer);
  window.clearTimeout(current.ringingTimer);
  window.clearInterval(current.timer);
  window.clearInterval(current.statsTimer);

  if (typeof current.docUnsub === "function") {
    current.docUnsub();
  }
  if (typeof current.candidateUnsub === "function") {
    current.candidateUnsub();
  }

  if (current.localStream) {
    current.localStream.getTracks().forEach((track) => track.stop());
  }
  if (current.remoteStream) {
    current.remoteStream.getTracks().forEach((track) => track.stop());
  }
  if (current.screenStream) {
    current.screenStream.getTracks().forEach((track) => track.stop());
  }
  if (current.pc) {
    current.pc.ontrack = null;
    current.pc.onicecandidate = null;
    current.pc.onconnectionstatechange = null;
    current.pc.oniceconnectionstatechange = null;
    current.pc.close();
  }

  stopRingtone();
  state.incomingCall = null;
  state.lastRingingCallId = null;
  renderIncomingCall();
  hideCallStage();
  resetCallState();
  renderActiveConversationHeader();
}

async function finalizeCall(reason, remote = false) {
  if (!state.call.sessionId) {
    cleanupCallResources();
    return;
  }

  const callId = state.call.sessionId;

  if (!remote) {
    state.call.localHangupInProgress = true;
    await writeCallStatus(callId, {
      status: reason === "cancelled" ? "ended" : reason,
      endedAt: serverTimestamp(),
      reason
    });
  }

  await cleanupCallCandidateBuckets(callId).catch(() => {});
  cleanupCallResources();
}

function startCallTimer() {
  if (state.call.timer || !state.call.connectedAt) {
    return;
  }
  state.call.timer = window.setInterval(() => {
    const seconds = Math.floor((Date.now() - state.call.connectedAt) / 1000);
    dom.callTimer.textContent = formatClock(seconds);
  }, 1000);
}

function scheduleDisconnectSafetyNet() {
  window.clearTimeout(state.call.disconnectTimer);
  state.call.disconnectTimer = window.setTimeout(() => {
    if (state.call.pc && state.call.pc.connectionState !== "connected") {
      showToast("Connection lost. Ending call.", "error");
      finalizeCall("connection-lost").catch(() => {});
    }
  }, DISCONNECT_TIMEOUT_MS);
}

function clearDisconnectSafetyNet() {
  window.clearTimeout(state.call.disconnectTimer);
}

async function updateCallQuality() {
  if (!state.call.pc) {
    return;
  }

  try {
    const stats = await state.call.pc.getStats();
    let pair = null;
    stats.forEach((report) => {
      if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
        pair = report;
      }
    });

    if (!pair) {
      dom.callQuality.textContent = "Connected";
      return;
    }

    const bitrate = Number(pair.availableOutgoingBitrate || 0);
    const rttMs = Number(pair.currentRoundTripTime || 0) * 1000;

    if (bitrate > 1000000 && rttMs > 0 && rttMs < 60) {
      dom.callQuality.textContent = "Excellent";
    } else if (bitrate > 450000 && (rttMs === 0 || rttMs < 160)) {
      dom.callQuality.textContent = "Good";
    } else {
      dom.callQuality.textContent = "Poor";
    }
  } catch (_error) {
    dom.callQuality.textContent = "Connected";
  }
}

function startCallQualityMonitor() {
  if (state.call.statsTimer) {
    return;
  }
  state.call.statsTimer = window.setInterval(() => {
    updateCallQuality().catch(() => {});
  }, 4000);
}

async function createPeerConnection(callId, role) {
  const pc = new RTCPeerConnection(getEffectiveRtcConfig());
  state.call.pc = pc;
  state.call.remoteStream = new MediaStream();
  attachRemoteStream(state.call.remoteStream);
  warnMissingTurnSupport();

  pc.onicecandidate = (event) => {
    if (!event.candidate || !state.call.sessionId) {
      return;
    }
    const bucket = getCandidateBucketName(role, true);
    addDoc(collection(db, "calls", callId, bucket), event.candidate.toJSON()).catch(() => {});
  };

  pc.ontrack = (event) => {
    event.streams[0].getTracks().forEach((track) => {
      if (!state.call.remoteStream.getTracks().some((existing) => existing.id === track.id)) {
        state.call.remoteStream.addTrack(track);
      }
      track.addEventListener("ended", syncCallVisualState);
      track.addEventListener("mute", syncCallVisualState);
      track.addEventListener("unmute", syncCallVisualState);
    });
    attachRemoteStream(state.call.remoteStream);
    syncCallVisualState();
  };

  pc.onconnectionstatechange = () => {
    const connectionState = pc.connectionState;
    if (connectionState === "connected") {
      state.call.connectedAt = state.call.connectedAt || Date.now();
      dom.callStatusText.textContent = "Connected";
      dom.callTitle.textContent = state.call.peerProfile?.displayName || state.call.peerProfile?.username || "Connected";
      startCallTimer();
      clearDisconnectSafetyNet();
      updateCallQuality().catch(() => {});
      startCallQualityMonitor();
    } else if (connectionState === "connecting") {
      dom.callStatusText.textContent = "Connecting...";
    } else if (connectionState === "disconnected") {
      dom.callStatusText.textContent = "Reconnecting...";
      scheduleDisconnectSafetyNet();
    } else if (connectionState === "failed") {
      showToast(hasTurnRelayConfigured() ? "The peer connection failed." : "The peer connection failed. TURN relay support is likely needed on this network.", "error");
      finalizeCall("failed").catch(() => {});
    } else if (connectionState === "closed") {
      clearDisconnectSafetyNet();
    }
  };

  pc.oniceconnectionstatechange = () => {
    const iceState = pc.iceConnectionState;
    if (iceState === "disconnected") {
      dom.callStatusText.textContent = "Reconnecting...";
      scheduleDisconnectSafetyNet();
    }
    if (iceState === "connected" || iceState === "completed") {
      clearDisconnectSafetyNet();
    }
  };

  state.call.candidateUnsub = onSnapshot(
    collection(db, "calls", callId, getCandidateBucketName(role, false)),
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type !== "added") {
          return;
        }
        if (state.call.remoteCandidateIds.has(change.doc.id)) {
          return;
        }
        state.call.remoteCandidateIds.add(change.doc.id);
        pc.addIceCandidate(new RTCIceCandidate(change.doc.data())).catch(() => {});
      });
    }
  );
}

async function attachLocalTracks() {
  if (!state.call.localStream || !state.call.pc) {
    return;
  }
  state.call.localStream.getTracks().forEach((track) => {
    state.call.pc.addTrack(track, state.call.localStream);
  });
  attachLocalStream(state.call.localStream);
  syncCallVisualState();
}

async function subscribeToCallDocument(callId, role) {
  const callRef = doc(db, "calls", callId);
  state.call.docRef = callRef;
  state.call.docUnsub = onSnapshot(
    callRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        finalizeCall("ended", true).catch(() => {});
        return;
      }

      const payload = snapshot.data();
      if (payload.calleeId && payload.calleeId !== state.currentUser?.uid && role === "callee") {
        finalizeCall("failed", true).catch(() => {});
        return;
      }
      if (role === "caller" && payload.answer && state.call.pc && !state.call.pc.currentRemoteDescription) {
        state.call.pc.setRemoteDescription(new RTCSessionDescription(payload.answer)).catch(() => {});
      }
      if (role === "callee" && payload.offer && state.call.pc && !state.call.pc.currentRemoteDescription) {
        state.call.pc.setRemoteDescription(new RTCSessionDescription(payload.offer)).catch(() => {});
      }
      if (payload.status === "accepted") {
        dom.callStatusText.textContent = "Joining...";
        window.clearTimeout(state.call.timeout);
      }
      if (["rejected", "busy", "ended", "timeout", "failed", "connection-lost"].includes(payload.status)) {
        if (!state.call.localHangupInProgress) {
          const messageMap = {
            rejected: "The call was rejected.",
            busy: "The user is already on another call.",
            ended: "The call ended.",
            timeout: "The call timed out.",
            failed: "The call failed.",
            "connection-lost": "The connection was lost."
          };
          showToast(messageMap[payload.status] || "The call has ended.", payload.status === "failed" ? "error" : "info");
          finalizeCall(payload.status, true).catch(() => {});
        }
      }
    },
    () => {
      showErrorBanner("Live call updates failed. Refresh if the issue continues.");
      finalizeCall("failed", true).catch(() => {});
    }
  );
}

async function startCall(type) {
  if (!state.activePeerId) {
    showToast("Select a conversation before placing a call.", "info");
    return;
  }
  if (state.call.sessionId) {
    showToast("Finish the current call before starting another one.", "info");
    return;
  }
  if (type === "video" && !featureAllowed("videoCall")) {
    showUpgradePrompt("Video calling is available on Moderate and Premium.");
    return;
  }
  if (!navigator.onLine) {
    showToast("You appear offline. Reconnect before starting a call.", "error");
    return;
  }

  const peerProfile = getUserFromCache(state.activePeerId) || await fetchUserProfile(state.activePeerId);
  if (peerProfile?.isOnline === false) {
    showToast("That user looks offline right now. The call may not connect.", "info");
  }
  const conversationId = await ensureConversationForPeer(state.activePeerId);

  try {
    state.call = createEmptyCallState();
    state.call.type = type;
    state.call.direction = "outgoing";
    state.call.peerId = state.activePeerId;
    state.call.peerProfile = peerProfile;
    state.call.localStream = await acquireLocalMedia(type);

    const callRef = await addDoc(collection(db, "calls"), {
      callerId: state.currentUser.uid,
      calleeId: state.activePeerId,
      receiverId: state.activePeerId,
      conversationId,
      type,
      callType: type,
      participants: sortedPair(state.currentUser.uid, state.activePeerId),
      status: "calling",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      startedAt: null,
      endedAt: null,
      reason: "",
      callerDevice: {
        audioinput: state.preferences.micId || "",
        videoinput: state.preferences.cameraId || ""
      }
    });

    state.call.sessionId = callRef.id;
    openCallStage(type, peerProfile, "Ringing...", "outgoing");
    await createPeerConnection(callRef.id, "caller");
    await attachLocalTracks();
    await subscribeToCallDocument(callRef.id, "caller");

    const offer = await state.call.pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: type === "video"
    });
    await state.call.pc.setLocalDescription(offer);

    await updateDoc(callRef, {
      offer: {
        type: offer.type,
        sdp: offer.sdp
      },
      status: "ringing",
      updatedAt: serverTimestamp()
    });

    state.call.timeout = window.setTimeout(() => {
      if (state.call.sessionId === callRef.id) {
        showToast("No answer received.", "info");
        finalizeCall("timeout").catch(() => {});
      }
    }, CALL_TIMEOUT_MS);
  } catch (error) {
    showToast(getFriendlyCallError(error, "The call could not be started."), "error");
    cleanupCallResources();
  }
}

async function acceptIncomingCall() {
  if (!state.incomingCall || state.call.sessionId) {
    return;
  }

  stopRingtone();
  const incoming = state.incomingCall;
  state.lastRingingCallId = incoming.id;
  state.incomingCall = null;
  renderIncomingCall();

  try {
    const latestSnapshot = await getDoc(doc(db, "calls", incoming.id));
    const latestPayload = latestSnapshot.data() || {};
    if (!latestSnapshot.exists() || !["calling", "ringing"].includes(latestPayload.status)) {
      throw new Error("This call is no longer available.");
    }

    state.call = createEmptyCallState();
    state.call.sessionId = incoming.id;
    state.call.type = incoming.type;
    state.call.direction = "incoming";
    state.call.peerId = incoming.callerId;
    state.call.peerProfile = incoming.peer;
    state.call.localStream = await acquireLocalMedia(incoming.type);

    openCallStage(incoming.type, incoming.peer, "Connecting...", "incoming");
    await createPeerConnection(incoming.id, "callee");
    await attachLocalTracks();
    await subscribeToCallDocument(incoming.id, "callee");

    const latestOffer = latestPayload.offer || incoming.offer;
    if (!latestOffer) {
      throw new Error("Missing offer.");
    }

    await state.call.pc.setRemoteDescription(new RTCSessionDescription(latestOffer));
    const answer = await state.call.pc.createAnswer();
    await state.call.pc.setLocalDescription(answer);

    await updateDoc(doc(db, "calls", incoming.id), {
      answer: {
        type: answer.type,
        sdp: answer.sdp
      },
      status: "accepted",
      updatedAt: serverTimestamp(),
      startedAt: serverTimestamp(),
      calleeDevice: {
        audioinput: state.preferences.micId || "",
        videoinput: state.preferences.cameraId || ""
      }
    });
  } catch (error) {
    showToast(getFriendlyCallError(error, "The call could not be answered."), "error");
    await updateDoc(doc(db, "calls", incoming.id), {
      status: "failed",
      updatedAt: serverTimestamp(),
      endedAt: serverTimestamp(),
      reason: "accept-failed"
    }).catch(() => {});
    cleanupCallResources();
  }
}

async function rejectIncomingCall() {
  if (!state.incomingCall) {
    return;
  }
  stopRingtone();
  const callId = state.incomingCall.id;
  state.lastRingingCallId = callId;
  state.incomingCall = null;
  renderIncomingCall();
  await updateDoc(doc(db, "calls", callId), {
    status: "rejected",
    updatedAt: serverTimestamp(),
    endedAt: serverTimestamp(),
    reason: "rejected"
  }).catch(() => {});
}

async function toggleMicrophone() {
  if (!state.call.localStream) {
    return;
  }
  const audioTrack = state.call.localStream.getAudioTracks()[0];
  if (!audioTrack) {
    showToast("No microphone is active for this call.", "info");
    return;
  }
  state.call.isMuted = !state.call.isMuted;
  audioTrack.enabled = !state.call.isMuted;
  syncCallVisualState();
}

async function toggleCamera() {
  if (state.call.type !== "video") {
    showToast("Camera controls are only available on video calls.", "info");
    return;
  }
  if (state.call.isScreenSharing) {
    showToast("Stop screen sharing before changing the camera state.", "info");
    return;
  }
  const videoTrack = state.call.localStream?.getVideoTracks()[0];
  if (!videoTrack) {
    showToast("No camera is active for this call.", "info");
    return;
  }
  state.call.isCameraOff = !state.call.isCameraOff;
  videoTrack.enabled = !state.call.isCameraOff;
  syncCallVisualState();
}

async function startScreenShare() {
  if (!SCREEN_SHARE_ENABLED) {
    showToast("Screen sharing is not part of this launch build yet.", "info");
    return;
  }
  if (!navigator.mediaDevices?.getDisplayMedia) {
    showToast("Screen sharing is not supported in this browser.", "info");
    return;
  }
  if (!state.call.pc || state.call.type !== "video") {
    showToast("Screen sharing is available during active video calls.", "info");
    return;
  }

  try {
    const screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true
    });

    const screenTrack = screenStream.getVideoTracks()[0];
    const sender = state.call.pc.getSenders().find((item) => item.track?.kind === "video");
    if (!sender || !screenTrack) {
      screenStream.getTracks().forEach((track) => track.stop());
      showToast("A video sender was not available for screen sharing.", "error");
      return;
    }

    await sender.replaceTrack(screenTrack);
    state.call.screenStream = screenStream;
    state.call.isScreenSharing = true;
    attachLocalStream(screenStream);
    screenTrack.addEventListener("ended", () => {
      stopScreenShare().catch(() => {});
    });
    syncCallVisualState();
  } catch (error) {
    showToast(getFriendlyCallError(error, "Screen sharing could not be started."), "error");
  }
}

async function stopScreenShare() {
  if (!SCREEN_SHARE_ENABLED) {
    return;
  }
  if (!state.call.isScreenSharing) {
    return;
  }

  try {
    const sender = state.call.pc?.getSenders().find((item) => item.track?.kind === "video");
    const cameraTrack = state.call.localStream?.getVideoTracks()[0];
    if (sender && cameraTrack) {
      await sender.replaceTrack(cameraTrack);
    }
  } catch (_error) {
    return;
  } finally {
    if (state.call.screenStream) {
      state.call.screenStream.getTracks().forEach((track) => track.stop());
    }
    state.call.screenStream = null;
    state.call.isScreenSharing = false;
    attachLocalStream(state.call.localStream);
    syncCallVisualState();
  }
}

async function saveSettings() {
  if (!state.currentUser) {
    return;
  }

  const payload = {
    settings: {
      micId: dom.micSelect.value || "",
      cameraId: dom.cameraSelect.value || "",
      cameraFacing: state.preferences.cameraFacing || "user",
      speakerId: dom.speakerSelect.value || "",
      lastSeen: dom.privacyLastSeen.value || "everyone",
      onlineStatus: dom.privacyOnlineStatus.checked,
      readReceipts: dom.privacyReadReceipts.checked
    },
    updatedAt: serverTimestamp()
  };

  try {
    await updateDoc(doc(db, "users", state.currentUser.uid), payload);
    state.preferences = {
      ...state.preferences,
      ...payload.settings
    };
    await applySelectedSpeaker();
    showToast("Settings saved.", "success");
    closeDialog(dom.settingsModal);
  } catch (_error) {
    showToast("Settings could not be saved right now.", "error");
  }
}

async function uploadFileToCloudinary(file, folder, { onProgress = null, tags = [] } = {}) {
  assertCloudinaryReady();

  const { cloudName, uploadPreset, folder: baseFolder } = getCloudinaryConfig();
  const safeFolder = [baseFolder, folder, state.currentUser?.uid || "guest"]
    .filter(Boolean)
    .join("/");
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/auto/upload`;
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);
  formData.append("folder", safeFolder);
  if (tags.length) {
    formData.append("tags", tags.join(","));
  }

  const result = await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", endpoint, true);
    request.responseType = "json";

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable || typeof onProgress !== "function") {
        return;
      }
      const progress = Math.round((event.loaded / event.total) * 100);
      onProgress(progress);
    });

    request.addEventListener("load", () => {
      const payload = request.response || {};
      if (request.status >= 200 && request.status < 300 && payload.secure_url) {
        resolve(payload);
        return;
      }
      reject(new Error(payload?.error?.message || "Cloudinary upload failed."));
    });

    request.addEventListener("error", () => {
      reject(new Error("Cloudinary upload failed because the network request did not complete."));
    });

    request.send(formData);
  });

  debugLog("file uploaded", {
    folder: safeFolder,
    fileName: String(file.name || "upload"),
    size: file.size || 0,
    mimeType: file.type || "",
    provider: "cloudinary"
  });
  return result.secure_url;
}

async function uploadFileToStorage(file, folder) {
  try {
    const url = await uploadFileToCloudinary(file, folder, {
      onProgress: setAttachmentUploadProgress,
      tags: ["z-chat", folder]
    });
    setAttachmentUploadProgress(null);
    return url;
  } catch (error) {
    setAttachmentUploadProgress(null);
    throw error;
  }
}

async function uploadImageToStorage(file, folder = "images") {
  if (!file?.type?.startsWith("image/")) {
    throw new Error("Please choose a valid image file.");
  }
  return uploadFileToCloudinary(file, folder, {
    tags: ["z-chat", folder, "image"]
  });
}

function getAttachmentPreviewText(payload) {
  return getMessagePreview(payload);
}

async function sendStructuredConversationMessage(payload, previewText = "") {
  if (!state.activeConversationId || !state.currentUser) {
    return;
  }

  const replyMessage = state.messages.find((message) => message.id === state.replyMessageId);
  const replyPayload = replyMessage
    ? {
        replyToId: replyMessage.id,
        replyToText: getMessagePreview(replyMessage).slice(0, 160)
      }
    : {};

  await addDoc(collection(db, "conversations", state.activeConversationId, "messages"), {
    senderId: state.currentUser.uid,
    createdAt: serverTimestamp(),
    deleted: false,
    ...replyPayload,
    ...payload
  });

  await updateDoc(doc(db, "conversations", state.activeConversationId), {
    lastMessage: {
      text: previewText || getAttachmentPreviewText(payload),
      senderId: state.currentUser.uid,
      createdAt: serverTimestamp(),
      type: payload.type || "text"
    },
    updatedAt: serverTimestamp(),
    [`readBy.${state.currentUser.uid}`]: Date.now(),
    [`deliveredBy.${state.currentUser.uid}`]: Date.now(),
    [`unreadCounts.${state.currentUser.uid}`]: 0,
    ...(state.activePeerId ? { [`unreadCounts.${state.activePeerId}`]: increment(1) } : {}),
    [`typing.${state.currentUser.uid}`]: deleteField()
  });

  clearComposerMode(true);
  clearSelectedComposerAttachment();
  autoResizeComposer();
  dom.sendMessageBtn.classList.add("sent-burst");
  window.setTimeout(() => dom.sendMessageBtn.classList.remove("sent-burst"), 260);
  await incrementChallengeMetric("messagesSent", 1);
  debugLog("message sent", {
    conversationId: state.activeConversationId,
    type: payload.type || "text"
  });
}

async function sendStickerMessage(sticker) {
  if (!sticker) {
    return;
  }
  if (!state.activeConversationId) {
    showToast("Open a chat before sending a sticker.", "info");
    return;
  }
  await sendStructuredConversationMessage({
    type: "sticker",
    stickerId: sticker.id,
    stickerEmoji: sticker.emoji,
    stickerLabel: sticker.label,
    stickerCategory: sticker.category
  }, `Sticker: ${sticker.label}`);
  rememberRecentSticker(sticker);
  closeStickerSheet();
  debugLog("sticker sent", {
    stickerId: sticker.id,
    category: sticker.category
  });
}

async function sendGifMessage(gif) {
  if (!gif) {
    return;
  }
  if (!state.activeConversationId) {
    showToast("Open a chat before sending a GIF.", "info");
    return;
  }
  await sendStructuredConversationMessage({
    type: "gif",
    gifId: gif.id,
    gifUrl: gif.url,
    gifTitle: gif.title,
    gifCategory: gif.category
  }, `GIF: ${gif.title}`);
  rememberRecentGif(gif);
  closeStickerSheet();
}

async function sendVoiceNote(blob, durationSeconds = 0) {
  if (!blob || !state.activeConversationId) {
    return;
  }
  const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
  const fileUrl = await uploadFileToStorage(file, "chat-voice");
  await sendStructuredConversationMessage({
    type: "voice",
    fileUrl,
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type,
    durationSeconds
  }, "Voice note");
}

async function sendContactCard() {
  if (!state.activeConversationId) {
    showToast("Open a chat before sharing a contact.", "info");
    return;
  }
  const contactName = await openActionPrompt({
    title: "Share contact",
    message: "Add the contact name you want to share in chat.",
    label: "Contact name",
    placeholder: "Denzil pinto",
    confirmText: "Next"
  });
  if (!contactName?.trim()) {
    return;
  }
  const contactValue = await openActionPrompt({
    title: "Contact details",
    message: "Enter the phone number, email, or username for this contact.",
    label: "Phone, email, or username",
    placeholder: "+91 9876543210",
    confirmText: "Share contact"
  });
  if (!contactValue?.trim()) {
    return;
  }
  await sendStructuredConversationMessage({
    type: "contact",
    contactName: contactName.trim(),
    contactValue: contactValue.trim(),
    contactAction: "Tap to save manually"
  }, `Contact: ${contactName.trim()}`);
  closeAttachmentSheet();
}

async function sendPollCard() {
  if (!state.activeConversationId) {
    showToast("Open a chat before creating a poll.", "info");
    return;
  }
  const question = await openActionPrompt({
    title: "Create poll",
    message: "Ask a clear question your chat can vote on.",
    label: "Poll question",
    placeholder: "Which time works best?",
    confirmText: "Next"
  });
  if (!question?.trim()) {
    return;
  }
  const optionsRaw = await openActionPrompt({
    title: "Poll options",
    message: "Enter options separated by commas.",
    label: "Options",
    value: "Yes,No",
    placeholder: "Yes, No, Maybe",
    confirmText: "Create poll",
    helper: "You can add up to 6 options."
  });
  const options = String(optionsRaw || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (options.length < 2) {
    showToast("Add at least two poll options.", "info");
    return;
  }
  await sendStructuredConversationMessage({
    type: "poll",
    pollQuestion: question.trim(),
    pollOptions: options,
    pollVotes: {}
  }, `Poll: ${question.trim()}`);
  closeAttachmentSheet();
}

async function sendEventCard() {
  if (!state.activeConversationId) {
    showToast("Open a chat before creating an event.", "info");
    return;
  }
  const title = await openActionPrompt({
    title: "Create event",
    message: "Start with a short event title.",
    label: "Event title",
    placeholder: "Squad meeting",
    confirmText: "Next"
  });
  if (!title?.trim()) {
    return;
  }
  const date = await openActionPrompt({
    title: "Event time",
    message: "Add a time, date, or rough schedule.",
    label: "Date or time",
    value: "Tomorrow - 7:00 PM",
    placeholder: "Tomorrow - 7:00 PM",
    confirmText: "Next"
  });
  const location = await openActionPrompt({
    title: "Event location",
    message: "Add a location or link if you have one.",
    label: "Location or link",
    value: "",
    placeholder: "Discord voice, Google Meet, Classroom link...",
    confirmText: "Share event",
    allowEmpty: true
  });
  await sendStructuredConversationMessage({
    type: "event",
    eventTitle: title.trim(),
    eventDate: String(date || "To be announced").trim(),
    eventLocation: String(location || "").trim()
  }, `Event: ${title.trim()}`);
  closeAttachmentSheet();
}

function previewFileAvatar(file, element, fallbackUser = null) {
  if (!file || !element) {
    if (fallbackUser) {
      decorateAvatar(element, fallbackUser);
    }
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    element.textContent = "";
    element.style.background = `center / cover no-repeat url(${reader.result})`;
  };
  reader.readAsDataURL(file);
}

function syncRoomPhotoSelectionUi() {
  if (!dom.createRoomPhotoPreview) {
    return;
  }

  if (state.selectedRoomPhoto) {
    previewFileAvatar(state.selectedRoomPhoto, dom.createRoomPhotoPreview, buildRoomIdentity(state.activeRoom || { name: "Room" }));
    return;
  }

  decorateRoomAvatar(dom.createRoomPhotoPreview, state.activeRoom || { name: "Room" });
}

function clearSelectedRoomPhoto() {
  state.selectedRoomPhoto = null;
  state.roomPhotoTarget = "create";
  if (dom.roomPhotoInput) {
    dom.roomPhotoInput.value = "";
  }
  syncRoomPhotoSelectionUi();
}

function openRoomCreator(kind = "group") {
  state.roomCreationPreset = kind;
  const copy = getRoomCreatorCopy(kind);
  const titleNode = document.getElementById("room-create-title");
  const subtitleNode = document.getElementById("room-create-subtitle");
  if (titleNode) {
    titleNode.textContent = copy.title;
  }
  if (subtitleNode) {
    subtitleNode.textContent = copy.subtitle;
  }
  if (dom.roomCreateForm) {
    dom.roomCreateForm.reset();
  }
  if (dom.roomCreateType) {
    dom.roomCreateType.value = kind;
  }
  if (dom.roomCreateMood) {
    dom.roomCreateMood.value = state.roomCreationPresetMood || getCurrentMood() || inferRoomMoodTag({ kind });
  }
  if (dom.roomCreateName && state.roomCreationPresetName) {
    dom.roomCreateName.value = state.roomCreationPresetName;
  }
  if (dom.roomCreatePostingPolicy) {
    dom.roomCreatePostingPolicy.value = kind === "announcement" ? "staff" : "everyone";
  }
  if (dom.roomCreatePrivacy) {
    dom.roomCreatePrivacy.value = kind === "voice" ? "public" : "private";
  }
  if (dom.roomCreateAllowMemberInvites) {
    dom.roomCreateAllowMemberInvites.checked = false;
  }
  if (dom.roomCreateAllowModeratorSettings) {
    dom.roomCreateAllowModeratorSettings.checked = kind === "study";
  }
  syncRoomPhotoSelectionUi();
  openDialog(dom.roomCreatorModal);
  window.setTimeout(() => dom.roomCreateName?.focus(), 80);
}

function closeRoomCreator() {
  state.roomCreationPreset = "group";
  state.roomCreationPresetMood = "";
  state.roomCreationPresetName = "";
  state.roomCreationGhostPingId = "";
  if (dom.roomCreateForm) {
    dom.roomCreateForm.reset();
  }
  clearSelectedRoomPhoto();
  closeDialog(dom.roomCreatorModal);
}

function syncGhostPingModeCards() {
  const currentMode = String(dom.ghostPingVisibility?.value || "private").trim();
  document.querySelectorAll("[data-ghost-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.ghostMode === currentMode);
  });
  if (dom.ghostPingAnonymous) {
    dom.ghostPingAnonymous.disabled = currentMode === "private";
    if (currentMode === "private") {
      dom.ghostPingAnonymous.checked = false;
    }
  }
  if (dom.ghostPingSubmitBtn) {
    dom.ghostPingSubmitBtn.textContent = currentMode === "room-prompt" ? "Create Room Prompt" : currentMode === "same-vibe" ? "Share To Your Vibe" : "Save Journal Entry";
  }
}

function openGhostPingModal(entry = null) {
  if (!dom.ghostPingModal || !dom.ghostPingForm) {
    return;
  }
  dom.ghostPingForm.reset();
  if (dom.ghostPingText) {
    dom.ghostPingText.value = String(entry?.text || "").trim();
  }
  if (dom.ghostPingMood) {
    dom.ghostPingMood.value = normalizeSearchText(entry?.moodTag || getCurrentMood() || "chill");
  }
  if (dom.ghostPingVisibility) {
    dom.ghostPingVisibility.value = String(entry?.visibility || "private").trim();
  }
  if (dom.ghostPingAnonymous) {
    dom.ghostPingAnonymous.checked = Boolean(entry?.anonymousMode);
  }
  syncGhostPingModeCards();
  openDialog(dom.ghostPingModal);
  window.setTimeout(() => dom.ghostPingText?.focus(), 80);
}

function closeGhostPingModal() {
  dom.ghostPingForm?.reset();
  syncGhostPingModeCards();
  closeDialog(dom.ghostPingModal);
}

function seedRoomCreatorFromGhostPing(entry = {}) {
  const moodTag = normalizeSearchText(entry.moodTag || getCurrentMood());
  const previewText = String(entry.text || "").trim();
  state.roomCreationPresetMood = moodTag;
  state.roomCreationPresetName = previewText
    ? `${getVibeMeta(moodTag).label} - ${previewText.slice(0, 22).trim()}`
    : `${getVibeMeta(moodTag).label} Room`;
  state.roomCreationGhostPingId = String(entry.id || "");
  closeGhostPingModal();
  setActiveSection("rooms");
  openRoomCreator(inferRoomTypeFromMood(moodTag));
}

async function submitGhostPing(event) {
  event?.preventDefault?.();
  if (!state.currentUser) {
    return;
  }
  const text = String(dom.ghostPingText?.value || "").trim();
  const moodTag = normalizeSearchText(dom.ghostPingMood?.value || getCurrentMood() || "chill");
  const visibility = String(dom.ghostPingVisibility?.value || "private").trim();
  const anonymousMode = Boolean(dom.ghostPingAnonymous?.checked);

  if (!text) {
    showToast("Write a little something before sending your Ghost Ping.", "error");
    dom.ghostPingText?.focus();
    return;
  }

  setBusy(dom.ghostPingSubmitBtn, true, visibility === "room-prompt" ? "Saving..." : "Sending...");
  try {
    if (visibility === "private") {
      await addDoc(collection(db, "privateJournal", state.currentUser.uid, "entries"), {
        text,
        moodTag,
        authorId: state.currentUser.uid,
        createdAt: serverTimestamp()
      });
      showToast("Saved to your private journal.", "success");
      closeGhostPingModal();
      return;
    }

    const payload = {
      text,
      moodTag,
      authorId: state.currentUser.uid,
      createdAt: serverTimestamp(),
      visibility,
      anonymousMode,
      roomCreated: false
    };
    const ghostDoc = await addDoc(collection(db, "ghostPings"), payload);

    if (visibility === "room-prompt") {
      seedRoomCreatorFromGhostPing({
        id: ghostDoc.id,
        text,
        moodTag,
        visibility,
        anonymousMode
      });
      showToast("Ghost Ping turned into a room prompt.", "success");
      return;
    }

    showToast("Shared with people in your vibe.", "success");
    closeGhostPingModal();
  } catch (error) {
    showToast(error?.message || "Ghost Ping could not be sent right now.", "error");
  } finally {
    setBusy(dom.ghostPingSubmitBtn, false, visibility === "room-prompt" ? "Saving..." : "Sending...");
  }
}

async function buildRoomMemberListFromInput(rawValue) {
  const usernames = [...new Set(
    String(rawValue || "")
      .split(/[\n,]/)
      .map((value) => normalizeUsername(value))
      .filter(Boolean)
  )];

  const memberIds = [];
  for (const username of usernames) {
    const candidate = await findUserByUsername(username);
    if (!candidate) {
      throw new Error(`@${username} could not be found.`);
    }
    if (candidate.uid === state.currentUser?.uid) {
      continue;
    }
    const friendship = getFriendshipWithUser(candidate.uid);
    if (!friendship || friendship.status !== "accepted") {
      throw new Error(`@${username} must accept your friend request before joining this room.`);
    }
    memberIds.push(candidate.uid);
  }
  return memberIds;
}

async function submitRoomCreator(event) {
  event?.preventDefault?.();
  if (!state.currentUser) {
    return;
  }

  const kind = String(dom.roomCreateType?.value || state.roomCreationPreset || "group").trim().toLowerCase();
  const moodTag = normalizeSearchText(dom.roomCreateMood?.value || state.roomCreationPresetMood || inferRoomMoodTag({ kind }));
  const name = String(dom.roomCreateName?.value || "").trim();
  const membersRaw = String(dom.roomCreateMembers?.value || "");
  const privacy = String(dom.roomCreatePrivacy?.value || "private").trim().toLowerCase();
  const permissions = {
    ...getDefaultRoomPermissions(kind),
    postingPolicy: dom.roomCreatePostingPolicy?.value || (kind === "announcement" ? "staff" : "everyone"),
    allowMembersAdd: dom.roomCreateAllowMemberInvites?.checked === true,
    allowModeratorsAdd: true,
    allowModeratorsChangeSettings: dom.roomCreateAllowModeratorSettings?.checked === true
  };

  if (!name) {
    showToast("Give the room a name first.", "error");
    dom.roomCreateName?.focus();
    return;
  }

  if (kind === "gaming" && !featureAllowed("gamingRoom")) {
    showUpgradePrompt("Gaming rooms are part of Premium.");
    return;
  }

  const ownedRooms = state.rooms.filter((room) => room.ownerId === state.currentUser.uid).length;
  const roomLimit = getRoomCreationLimit(getCurrentPlan());
  if (ownedRooms >= roomLimit) {
    showUpgradePrompt(`Your ${formatPlanName(getCurrentPlan())} plan allows up to ${roomLimit} rooms you own at once.`);
    return;
  }

  setBusy(dom.submitRoomCreateBtn, true, "Creating...");
  setBusy(dom.createRoomBtn, true, "Creating...");

  try {
    const invitedMemberIds = await buildRoomMemberListFromInput(membersRaw);
    let iconUrl = "";
    if (state.selectedRoomPhoto) {
      iconUrl = await uploadImageToStorage(state.selectedRoomPhoto, "room-icons");
    }

    const roomDoc = await addDoc(collection(db, "rooms"), {
      name,
      kind,
      roomType: kind,
      moodTag,
      privacy,
      iconUrl,
      groupIcon: iconUrl,
      ownerId: state.currentUser.uid,
      adminIds: [state.currentUser.uid],
      members: [state.currentUser.uid, ...invitedMemberIds],
      memberCount: 1 + invitedMemberIds.length,
      activeNow: 1 + invitedMemberIds.length,
      roles: Object.fromEntries(invitedMemberIds.map((memberId) => [memberId, "member"])),
      permissions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    if (state.roomCreationGhostPingId) {
      await updateDoc(doc(db, "ghostPings", state.roomCreationGhostPingId), {
        roomCreated: true,
        linkedRoomId: roomDoc.id,
        linkedRoomName: name,
        updatedAt: serverTimestamp()
      }).catch(() => {});
    }

    await incrementChallengeMetric(kind === "study" ? "studyActions" : "gamesPlayed", 1);
    clearSelectedRoomPhoto();
    if (dom.roomCreateForm) {
      dom.roomCreateForm.reset();
    }
    closeRoomCreator();
    showToast(`${name} is ready.`, "success");
    setActiveSection("rooms");
  } catch (error) {
    showToast(error?.message || "Room could not be created.", "error");
  } finally {
    setBusy(dom.submitRoomCreateBtn, false, "Creating...");
    setBusy(dom.createRoomBtn, false, "Creating...");
  }
}

async function handleRoomPhotoSelection(file) {
  if (!file) {
    return;
  }

  if (!file.type?.startsWith("image/")) {
    showToast("Please choose an image for the room icon.", "error");
    if (dom.roomPhotoInput) {
      dom.roomPhotoInput.value = "";
    }
    return;
  }

  if (state.roomPhotoTarget === "update" && state.activeRoom && canManageRoom()) {
    try {
      setBusy(dom.changeRoomPhotoBtn, true, "Uploading...");
      const iconUrl = await uploadImageToStorage(file, "room-icons");
      await updateDoc(doc(db, "rooms", state.activeRoom.id), {
        iconUrl,
        groupIcon: iconUrl,
        updatedAt: serverTimestamp()
      });
      state.activeRoom = {
        ...(state.activeRoom || {}),
        iconUrl,
        groupIcon: iconUrl
      };
      renderRooms();
      clearSelectedRoomPhoto();
      showToast("Room icon updated.", "success");
    } catch (error) {
      showToast(error?.message || "Room icon could not be updated.", "error");
    } finally {
      setBusy(dom.changeRoomPhotoBtn, false, "Uploading...");
      state.roomPhotoTarget = "create";
    }
    return;
  }

  state.selectedRoomPhoto = file;
  state.roomPhotoTarget = "create";
  syncRoomPhotoSelectionUi();
  showToast(`Selected ${file.name} for the next room icon.`, "info");
}

function inferAttachmentKind(file, preferredKind = "") {
  if (preferredKind) {
    return preferredKind;
  }
  const type = String(file?.type || "").toLowerCase();
  if (type.startsWith("image/")) {
    return "image";
  }
  if (type.startsWith("video/")) {
    return "video";
  }
  if (type.startsWith("audio/")) {
    return "audio";
  }
  return "file";
}

function getMediaCategoryMap(tab) {
  if (tab === "emoji") {
    return EMOJI_GROUPS;
  }
  if (tab === "gif") {
    return getAllGifItems().reduce((accumulator, item) => {
      const bucket = accumulator[item.category] || [];
      bucket.push(item);
      accumulator[item.category] = bucket;
      return accumulator;
    }, {});
  }
  return STICKER_PACKS;
}

function ensureActiveMediaCategory() {
  const categoryMap = getMediaCategoryMap(state.activeMediaTab || "sticker");
  const categories = Object.keys(categoryMap);
  if (!categories.length) {
    state.activeStickerCategory = "";
    return;
  }
  if (!state.activeStickerCategory || !categoryMap[state.activeStickerCategory]) {
    state.activeStickerCategory = categories[0];
  }
}

function getRecentMediaItems(tab) {
  if (tab === "emoji") {
    return state.recentEmojis;
  }
  if (tab === "gif") {
    return state.recentGifs;
  }
  return state.recentStickers;
}

function mediaItemMatchesSearch(item, normalizedSearch) {
  if (!normalizedSearch) {
    return true;
  }
  const haystack = [
    item.label,
    item.title,
    item.category,
    ...(Array.isArray(item.keywords) ? item.keywords : [])
  ].join(" ");
  return normalizeSearchText(haystack).includes(normalizedSearch);
}

function formatMediaCategoryLabel(category) {
  return String(category || "")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function renderMediaEmptyState(message) {
  return `
    <div class="media-empty-state">
      <strong>No results yet</strong>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

function insertTextAtCursor(input, text) {
  if (!input) {
    return;
  }
  const start = typeof input.selectionStart === "number" ? input.selectionStart : input.value.length;
  const end = typeof input.selectionEnd === "number" ? input.selectionEnd : input.value.length;
  const prefix = input.value.slice(0, start);
  const suffix = input.value.slice(end);
  const spacer = prefix && !/\s$/.test(prefix) ? " " : "";
  const nextValue = `${prefix}${spacer}${text}${suffix}`;
  input.value = nextValue;
  const nextCursor = (prefix + spacer + text).length;
  input.setSelectionRange(nextCursor, nextCursor);
}

function insertEmojiIntoComposer(emojiItem) {
  if (!emojiItem?.emoji || !dom.messageInput) {
    return;
  }
  insertTextAtCursor(dom.messageInput, emojiItem.emoji);
  rememberRecentEmoji(emojiItem);
  state.stickerSuggestions = suggestStickersFromText(dom.messageInput.value);
  renderStickerSuggestions();
  autoResizeComposer();
  dom.messageInput.focus();
  closeStickerSheet();
}

async function sendSelectedAttachmentMessage() {
  if (!state.selectedComposerAttachment || !state.activeConversationId) {
    showToast("Choose an attachment and select a chat first.", "info");
    return;
  }

  try {
    const attachment = state.selectedComposerAttachment;
    const file = attachment.file;
    const kind = inferAttachmentKind(file, attachment.kind);
    const caption = dom.messageInput.value.trim();
    const sizeLimit = getUploadLimitBytes(kind);

    if (sizeLimit <= 0) {
      showUpgradePrompt("Video, audio, and document uploads are available on Moderate and Premium.");
      return;
    }
    if (file.size > sizeLimit) {
      showToast(`This ${kind} exceeds your ${formatPlanName(getCurrentPlan())} upload limit of ${formatBytes(sizeLimit)}.`, "error");
      return;
    }

    if (kind === "image") {
      const imageUrl = await uploadFileToStorage(file, "chat-images");
      await sendStructuredConversationMessage({
        type: "image",
        imageUrl,
        text: caption
      }, caption ? `Photo: ${caption}` : "Photo");
    } else if (kind === "video") {
      const fileUrl = await uploadFileToStorage(file, "chat-videos");
      await sendStructuredConversationMessage({
        type: "video",
        fileUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        text: caption
      }, caption ? `Video: ${caption}` : "Video");
    } else if (kind === "audio") {
      const fileUrl = await uploadFileToStorage(file, "chat-audio");
      await sendStructuredConversationMessage({
        type: "audio",
        fileUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        text: caption
      }, `Audio: ${file.name}`);
    } else {
      const fileUrl = await uploadFileToStorage(file, "chat-files");
      await sendStructuredConversationMessage({
        type: "file",
        fileUrl,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        text: caption
      }, `Document: ${file.name}`);
    }
  } catch (error) {
    setAttachmentUploadProgress(null);
    showToast(error?.message || "Attachment upload failed.", "error");
  }
}

async function flipCamera() {
  if (state.call.type !== "video") {
    showToast("Camera switching is only available during video calls.", "info");
    return;
  }
  if (state.call.isScreenSharing) {
    showToast("Stop screen sharing before switching the camera.", "info");
    return;
  }
  if (!state.call.pc || !state.call.localStream) {
    showToast("The call is not ready for camera switching yet.", "info");
    return;
  }

  const sender = state.call.pc.getSenders().find((item) => item.track?.kind === "video");
  if (!sender) {
    showToast("A live video sender is not available for switching right now.", "info");
    return;
  }

  const knownCameras = state.devices.videoinput || [];
  const activeTrack = state.call.localStream.getVideoTracks()[0];
  const activeDeviceId = activeTrack?.getSettings?.().deviceId || state.preferences.cameraId || "";
  const currentIndex = knownCameras.findIndex((item) => item.deviceId === activeDeviceId);
  const nextCamera = knownCameras.length > 1
    ? knownCameras[(currentIndex >= 0 ? currentIndex + 1 : 0) % knownCameras.length]
    : null;
  const nextFacing = (state.preferences.cameraFacing || "user") === "user" ? "environment" : "user";

  try {
    const replacementStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: nextCamera
        ? buildVideoConstraints({ deviceId: { exact: nextCamera.deviceId }, facingMode: undefined })
        : buildVideoConstraints({ facingMode: { ideal: nextFacing } })
    });
    const replacementTrack = replacementStream.getVideoTracks()[0];
    if (!replacementTrack) {
      replacementStream.getTracks().forEach((track) => track.stop());
      showToast("A replacement camera could not be started.", "error");
      return;
    }

    await sender.replaceTrack(replacementTrack);

    const nextLocalStream = new MediaStream([
      ...state.call.localStream.getAudioTracks(),
      replacementTrack
    ]);

    state.call.localStream.getVideoTracks().forEach((track) => track.stop());
    state.call.localStream = nextLocalStream;
    state.call.isCameraOff = false;
    state.preferences.cameraId = nextCamera?.deviceId || "";
    state.preferences.cameraFacing = nextCamera ? (state.preferences.cameraFacing || "user") : nextFacing;

    if (dom.cameraSelect && nextCamera?.deviceId) {
      dom.cameraSelect.value = nextCamera.deviceId;
    }

    attachLocalStream(state.call.localStream);
    syncCallVisualState();
    showToast("Camera switched.", "success");
  } catch (error) {
    showToast(getFriendlyCallError(error, "Camera switching could not be completed."), "error");
  }
}

function handleAttachmentSelection(file, preferredKind = "") {
  if (!file) {
    return;
  }
  setSelectedComposerAttachment(file, inferAttachmentKind(file, preferredKind), {
    source: preferredKind || "picker"
  });
  closeAttachmentSheet();
  showToast(`Selected ${file.name}. Add a caption or send it now.`, "info");
}

function resetVoiceRecordingUi() {
  state.recordingState.cancelIntent = false;
  window.clearInterval(state.recordingState.meterTimer);
  state.recordingState.meterTimer = null;
  if (dom.voiceRecordingBar) {
    dom.voiceRecordingBar.classList.add("hidden");
  }
  if (dom.voiceRecordingStatus) {
    dom.voiceRecordingStatus.textContent = "Hold to record";
  }
  if (dom.voiceRecordingMeter) {
    dom.voiceRecordingMeter.style.width = "0%";
  }
}

async function stopVoiceRecording(sendResult = true) {
  const recording = state.recordingState;
  const recorder = recording.recorder;
  if (!recorder) {
    return;
  }

  const stoppedBlob = await new Promise((resolve) => {
    recorder.addEventListener("stop", () => {
      const blob = new Blob(recording.chunks, { type: recorder.mimeType || "audio/webm" });
      resolve(blob);
    }, { once: true });
    recorder.stop();
  });

  recording.stream?.getTracks().forEach((track) => track.stop());
  const durationSeconds = (Date.now() - recording.startedAt) / 1000;
  state.recordingState = {
    recorder: null,
    stream: null,
    chunks: [],
    startedAt: 0,
    pointerId: null,
    startX: 0,
    cancelIntent: false,
    meterTimer: null
  };
  resetVoiceRecordingUi();

  if (!sendResult || durationSeconds < 0.35) {
    showToast("Voice note discarded.", "info");
    return;
  }

  await sendVoiceNote(stoppedBlob, durationSeconds).catch(() => {
    showToast("Voice note failed to send.", "error");
  });
}

async function beginVoiceRecording(event) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showToast("Voice recording is not supported in this browser.", "info");
    return;
  }
  if (!state.activeConversationId) {
    showToast("Open a chat before recording a voice note.", "info");
    return;
  }
  if (state.recordingState.recorder) {
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const recording = {
      recorder,
      stream,
      chunks: [],
      startedAt: Date.now(),
      pointerId: event?.pointerId ?? null,
      startX: event?.clientX ?? 0,
      cancelIntent: false,
      meterTimer: null
    };
    recorder.addEventListener("dataavailable", (chunkEvent) => {
      if (chunkEvent.data?.size) {
        recording.chunks.push(chunkEvent.data);
      }
    });
    recorder.start();
    state.recordingState = recording;
    if (dom.voiceRecordingBar) {
      dom.voiceRecordingBar.classList.remove("hidden");
    }
    if (dom.voiceRecordingStatus) {
      dom.voiceRecordingStatus.textContent = "Recording voice note...";
    }
    if (dom.voiceRecordingMeter) {
      dom.voiceRecordingMeter.style.width = "8%";
    }
    recording.meterTimer = window.setInterval(() => {
      const elapsed = Math.min(100, ((Date.now() - recording.startedAt) / 12000) * 100);
      if (dom.voiceRecordingMeter) {
        dom.voiceRecordingMeter.style.width = `${elapsed}%`;
      }
    }, 90);
  } catch (error) {
    showToast(getFriendlyCallError(error, "Microphone access is required to record voice notes."), "error");
  }
}

function updateVoiceRecordingGesture(event) {
  const recording = state.recordingState;
  if (!recording.recorder) {
    return;
  }
  const movedLeft = recording.startX - (event?.clientX ?? recording.startX);
  const cancelIntent = movedLeft > VOICE_RECORD_CANCEL_THRESHOLD;
  recording.cancelIntent = cancelIntent;
  if (dom.voiceRecordingStatus) {
    dom.voiceRecordingStatus.textContent = cancelIntent ? "Release to cancel" : "Recording voice note...";
  }
  if (dom.voiceRecordingBar) {
    dom.voiceRecordingBar.classList.toggle("cancel-intent", cancelIntent);
  }
}

async function finishVoiceRecording() {
  const shouldSend = !state.recordingState.cancelIntent;
  await stopVoiceRecording(shouldSend);
}

async function saveProfileSettings() {
  if (!state.currentUser) {
    return;
  }

  const nextDisplayName = String(dom.settingsDisplayName?.value || state.profile?.displayName || "").trim();
  const nextUsername = normalizeUsername(dom.settingsUsername?.value || state.profile?.username || "");
  const nextBio = String(dom.settingsBio?.value || "").trim();
  const nextTheme = dom.themeSelect?.value || state.profile?.settings?.theme || "amoled";

  if (!nextDisplayName) {
    showToast("Display name cannot be empty.", "error");
    return;
  }

  const usernameResult = await checkUsernameAvailability(nextUsername, true);
  if (!usernameResult.ok) {
    showToast(usernameResult.message, "error");
    return;
  }

  setBusy(dom.saveSettingsBtn, true, "Saving...");

  const settingsPayload = {
    micId: dom.micSelect?.value || "",
    cameraId: dom.cameraSelect?.value || "",
    cameraFacing: state.preferences.cameraFacing || "user",
    speakerId: dom.speakerSelect?.value || "",
    lastSeen: dom.privacyLastSeen?.value || "everyone",
    onlineStatus: dom.privacyOnlineStatus?.checked !== false,
    readReceipts: dom.privacyReadReceipts?.checked !== false,
    theme: nextTheme
  };

  const currentUsername = normalizeUsername(state.profile?.username || "");
  const userRef = doc(db, "users", state.currentUser.uid);
  const nextUsernameRef = doc(db, "usernames", nextUsername);
  const currentUsernameRef = currentUsername ? doc(db, "usernames", currentUsername) : null;

  try {
    let nextPhotoURL = state.profile?.photoURL || state.currentUser.photoURL || "";
    if (state.selectedProfilePhoto) {
      nextPhotoURL = await uploadImageToStorage(state.selectedProfilePhoto, "profile-photos");
    }

    await runTransaction(db, async (transaction) => {
      const usernameSnapshot = await transaction.get(nextUsernameRef);
      if (usernameSnapshot.exists() && usernameSnapshot.data()?.uid !== state.currentUser.uid) {
        throw new Error("That username is already taken.");
      }

      transaction.set(userRef, {
        displayName: nextDisplayName,
        fullName: nextDisplayName,
        displayNameLower: normalizeSearchText(nextDisplayName),
        fullNameLower: normalizeSearchText(nextDisplayName),
        username: nextUsername,
        usernameLower: nextUsername,
        bio: nextBio,
        photoURL: nextPhotoURL,
        profilePic: nextPhotoURL,
        settings: settingsPayload,
        updatedAt: serverTimestamp()
      }, { merge: true });

      transaction.set(nextUsernameRef, {
        uid: state.currentUser.uid,
        username: nextUsername,
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (currentUsernameRef && currentUsername && currentUsername !== nextUsername) {
        transaction.delete(currentUsernameRef);
      }
    });

    await updateProfile(state.currentUser, {
      displayName: nextDisplayName,
      photoURL: nextPhotoURL
    }).catch(() => {});

    state.preferences = {
      ...state.preferences,
      ...settingsPayload
    };
    state.profile = {
      ...(state.profile || {}),
      uid: state.currentUser.uid,
      email: state.currentUser.email || state.profile?.email || "",
      displayName: nextDisplayName,
      fullName: nextDisplayName,
      displayNameLower: normalizeSearchText(nextDisplayName),
      fullNameLower: normalizeSearchText(nextDisplayName),
      username: nextUsername,
      usernameLower: nextUsername,
      bio: nextBio,
      photoURL: nextPhotoURL,
      profilePic: nextPhotoURL,
      settings: settingsPayload,
      updatedAt: new Date()
    };

    dom.settingsUsername.value = nextUsername;
    dom.settingsDisplayName.value = nextDisplayName;
    dom.settingsBio.value = nextBio;
    state.selectedProfilePhoto = null;
    if (dom.profilePhotoInput) {
      dom.profilePhotoInput.value = "";
    }

    applyTheme(nextTheme);
    renderProfileSummary();
    renderContacts();
    renderConversationList();
    renderFriendPanels();
    renderActiveConversationHeader();
    populateDeviceSelectors();
    await applySelectedSpeaker();
    closeDialog(dom.settingsModal);
    showToast("Profile and settings saved.", "success");
  } catch (error) {
    showToast(error?.message || "Settings could not be saved right now.", "error");
  } finally {
    setBusy(dom.saveSettingsBtn, false, "Saving...");
  }
}

async function loadPaymentHistory() {
  if (!state.currentUser || !dom.paymentHistoryList) {
    return;
  }

  if (!PAYMENTS_LIVE_ENABLED || !hasHostedBackendApi()) {
    dom.paymentHistoryList.innerHTML = `
      <div class="stack-item info-card">
        <strong>Premium preview mode</strong>
        <span>Checkout is paused for this build, so you can explore plans and locked features without starting a live payment flow.</span>
      </div>
    `;
    return;
  }

  try {
    dom.paymentHistoryList.innerHTML = `
      <div class="stack-item info-card payment-history-loading">
        <strong>Loading payments</strong>
        <span>Fetching your latest verified Razorpay activity.</span>
      </div>
    `;
    const token = await state.currentUser.getIdToken();
    state.paymentHistory = await fetchPaymentHistory(token);
    dom.paymentHistoryList.innerHTML = state.paymentHistory.length
      ? state.paymentHistory.map((item) => {
          const amountLabel = `\u20B9${item.amount || 0}`;
          const planLabel = formatPlanName(item.plan || "free");
          const createdLabel = item.createdAt ? formatTime(item.createdAt) : "Pending";
          return `
          <div class="stack-item">
            <div class="stack-item-head">
              <strong>${escapeHtml(planLabel)}</strong>
              <span>${escapeHtml(item.status || "created")}</span>
            </div>
            <span>${escapeHtml(amountLabel)} - ${escapeHtml(createdLabel)} - ${escapeHtml(item.orderId || "")}</span>
          </div>
        `;
        }).join("")
      : '<div class="stack-item"><strong>No payments yet</strong><span>Your verified payment history will appear here.</span></div>';
  } catch (error) {
    dom.paymentHistoryList.innerHTML = `<div class="stack-item"><strong>Payments unavailable</strong><span>${escapeHtml(error.message || "Could not load payment history.")}</span></div>`;
  }
}

async function handleUpgradePlan(planId) {
  if (!state.currentUser) {
    return;
  }

  if (state.paymentInFlight) {
    showToast("A payment is already in progress.", "info");
    return;
  }

  if (getPlanRank(getCurrentPlan()) >= getPlanRank(planId)) {
    showToast("Your current plan already includes this tier.", "info");
    return;
  }

  if (!PAYMENTS_LIVE_ENABLED || !hasHostedBackendApi()) {
    showToast(`Premium checkout is paused for this build. ${getPlanMeta(planId)?.label || "This plan"} is shown as a preview only.`, "info");
    setActiveSection("premium");
    await loadPaymentHistory().catch(() => {});
    return;
  }

  state.paymentInFlight = planId;
  renderPlanSummary();
  try {
    const token = await state.currentUser.getIdToken();
    const order = await createPaymentOrder({
      planId,
      authToken: token
    });
    await openRazorpayCheckout({
      planId,
      order,
      user: state.profile,
      authToken: token,
      onVerified: async () => {
        if (state.profile) {
          state.profile.plan = planId;
          state.profile.premium = planId === "premium";
          renderPlanSummary();
        }
        showToast(`${getPlanMeta(planId)?.label || "Plan"} activated.`, "success");
      }
    });
    await loadPaymentHistory();
  } catch (error) {
    showToast(error.message || "Payment could not be completed.", "error");
  } finally {
    state.paymentInFlight = null;
    renderPlanSummary();
  }
}

async function enumerateDevicesAndRefresh() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    showToast("Device selection is not supported in this browser.", "info");
    return false;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    state.devices.audioinput = devices.filter((device) => device.kind === "audioinput");
    state.devices.videoinput = devices.filter((device) => device.kind === "videoinput");
    state.devices.audiooutput = devices.filter((device) => device.kind === "audiooutput");
    populateDeviceSelectors();
    await applySelectedSpeaker();
    return true;
  } catch (_error) {
    showToast("Device list could not be refreshed.", "error");
    return false;
  }
}

function populateSelectOptions(select, items, placeholder) {
  const currentValue = select.value;
  select.innerHTML = "";

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = placeholder;
  select.appendChild(defaultOption);

  items.forEach((item, index) => {
    const option = document.createElement("option");
    option.value = item.deviceId;
    option.textContent = item.label || `${placeholder} ${index + 1}`;
    select.appendChild(option);
  });

  const desiredValue =
    select === dom.micSelect
      ? state.preferences.micId
      : select === dom.cameraSelect
        ? state.preferences.cameraId
        : state.preferences.speakerId;

  select.value = desiredValue || currentValue || "";
}

function populateDeviceSelectors() {
  populateSelectOptions(dom.micSelect, state.devices.audioinput, "Default microphone");
  populateSelectOptions(dom.cameraSelect, state.devices.videoinput, "Default camera");
  populateSelectOptions(dom.speakerSelect, state.devices.audiooutput, "System default output");

  dom.privacyLastSeen.value = state.preferences.lastSeen || "everyone";
  dom.privacyOnlineStatus.checked = state.preferences.onlineStatus !== false;
  dom.privacyReadReceipts.checked = state.preferences.readReceipts !== false;
  dom.speakerSelect.disabled = !("setSinkId" in HTMLMediaElement.prototype) || !state.devices.audiooutput.length;
}

async function applySelectedSpeaker() {
  if (!("setSinkId" in HTMLMediaElement.prototype)) {
    return;
  }
  const sinkId = dom.speakerSelect.value || "";
  if (!sinkId) {
    return;
  }
  try {
    await dom.remoteVideo.setSinkId(sinkId);
  } catch (_error) {
    showToast("Speaker selection is not available in this browser.", "info");
  }
}

async function copyTextToClipboard(value, successMessage) {
  const text = String(value || "").trim();
  if (!text) {
    return;
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMessage || "Copied to clipboard.", "success");
      return;
    }
  } catch (_error) {
    // Fall back to a hidden textarea copy.
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "true");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  area.remove();
  showToast(successMessage || "Copied to clipboard.", "success");
}

async function copyDirectUpiId() {
  await copyTextToClipboard(DIRECT_UPI_ID, "UPI ID copied.");
}

function openDirectUpiIntent() {
  const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent || "");
  if (!isMobile) {
    showToast("Scan the QR on your phone or copy the UPI ID into your payment app.", "info");
    return;
  }
  const params = new URLSearchParams({
    pa: DIRECT_UPI_ID,
    pn: DIRECT_UPI_NAME,
    tn: "Nexify Connect support"
  });
  window.location.href = `upi://pay?${params.toString()}`;
}

function openLegalDocument(title, content) {
  dom.legalTitle.textContent = title;
  dom.legalContent.textContent = content.trim();
  openDialog(dom.legalModal);
}

function resetAuthForms() {
  dom.signinForm?.reset?.();
  dom.signupForm?.reset?.();
  if (dom.signupPhotoPreview) {
    dom.signupPhotoPreview.textContent = "Add photo";
    dom.signupPhotoPreview.style.backgroundImage = "";
  }
  if (dom.usernameFeedback) {
    dom.usernameFeedback.textContent = "3-20 characters, letters, numbers, underscore.";
    dom.usernameFeedback.classList.remove("error");
  }
  updatePasswordStrengthUi();
  updateConfirmPasswordUi();
  state.selectedSignupPhoto = null;
}

async function performLogout(reason = "signed out") {
  if (state.logoutInFlight) {
    return;
  }

  state.logoutInFlight = true;
  clearPendingProfileProvision();
  stopRingtone();
  if (dom.sidebar?.classList.contains("open")) {
    closeSidebar();
  }
  closeAttachmentSheet();
  closeStickerSheet();
  closeDialog(dom.settingsModal);
  closeDialog(dom.legalModal);
  closeDialog(dom.userProfileModal);
  closeDialog(dom.roomCreatorModal);
  closeDialog(dom.promptModal);
  closeDialog(dom.ghostPingModal);

  try {
    if (state.currentUser) {
      await updatePresence(false, true).catch(() => {});
    }
    cleanupSessionState();
    resetAuthForms();
    showLogin();
    setAuthTab("signin");
    hideSplash();
    if (auth) {
      await signOut(auth);
    }
    startupLog("Logout complete", reason);
  } catch (error) {
    startupLog("Logout error", error, "error");
    showLogin();
    hideSplash();
    setAuthFeedback("We signed you out locally. Refresh if the old session still appears.", "error");
  } finally {
    state.logoutInFlight = false;
  }
}

function renderSignedOutState() {
  cleanupSessionState();
  resetAuthForms();
  clearPendingProfileProvision();
  if (hasCompletedOnboarding()) {
    startupLog("Showing login");
    showLogin();
    setAuthTab("signin");
  } else {
    startupLog("Showing onboarding");
    showOnboarding();
  }
  setAuthFeedback("");
  setBootProgress(100, "Ready to sign in.");
  state.authReady = true;
}

async function renderSignedInState(user) {
  state.currentUser = user;
  setBootProgress(78, "Syncing your account...");
  startupLog("Loading signed-in shell");
  state.profile = buildFallbackProfile(user);
  state.preferences = {
    ...state.preferences,
    ...(state.profile.settings || {})
  };
  try {
    await ensureUserDocument(user);
  } catch (error) {
    if (error?.code === "missing-profile-document" || error?.message === "missing-profile-document") {
      clearPendingProfileProvision(user.uid);
      await signOut(auth).catch(() => {});
      throw new Error("Your account profile is missing. Please sign in again or use Google sign-in to finish setup.");
    }
    if (isRecoverableFirestoreError(error)) {
      startupLog("Profile sync deferred", error, "warn");
      showToast("You're signed in, but profile sync is delayed. Using fallback workspace data.", "info");
    } else {
      throw error;
    }
  }
  startupLog("Showing app");
  showApp();
  renderSignedInShell();
  await Promise.allSettled([
    safeModuleInit("profile-subscription", async () => startProfileSubscription()),
    safeModuleInit("users-subscription", async () => startUsersSubscription()),
    safeModuleInit("friendships-subscription", async () => startFriendshipsSubscription()),
    safeModuleInit("conversations-subscription", async () => startConversationsSubscription()),
    safeModuleInit("rooms-subscription", async () => startRoomsSubscription()),
    safeModuleInit("discoverable-rooms-subscription", async () => startDiscoverableRoomsSubscription()),
    safeModuleInit("ghost-pings-subscription", async () => startGhostPingSubscription()),
    safeModuleInit("private-journal-subscription", async () => startPrivateJournalSubscription()),
    safeModuleInit("incoming-calls-subscription", async () => startIncomingCallsSubscription()),
    safeModuleInit("challenge-subscription", async () => startChallengeSubscription()),
    safeModuleInit("presence", async () => updatePresence(true))
  ]);
  setBootProgress(92, "Loading workspace modules...");
  queueDeferredStartupModules();
  state.authReady = true;
  setBootProgress(100, "Workspace ready.");
  startupLog("Startup checks complete");
}

function cleanupSessionState() {
  Object.keys(state.unsubscribers).forEach((key) => {
    if (typeof state.unsubscribers[key] === "function") {
      state.unsubscribers[key]();
    }
    state.unsubscribers[key] = null;
  });

  clearActiveConversationSubscriptions();
  cleanupCallResources();
  state.currentUser = null;
  state.profile = null;
  state.users = [];
  state.userMap.clear();
  state.conversations = [];
  state.friendships = [];
  state.friends = [];
  state.friendRequests = [];
  state.rooms = [];
  state.discoverableRooms = [];
  state.ghostPings = [];
  state.privateJournalEntries = [];
  state.activeRoomId = null;
  state.activeRoom = null;
  state.roomMessages = [];
  state.activeVibeFilter = "all";
  state.vibeRoomSearch = "";
  state.roomCreationPresetMood = "";
  state.roomCreationPresetName = "";
  state.roomCreationGhostPingId = "";
  state.aiMessages = [];
  state.aiUsageToday = 0;
  state.paymentHistory = [];
  state.todayChallenge = null;
  state.ticTacToe = createTicTacToeState();
  state.quizIndex = 0;
  state.activeSection = "chats";
  state.moduleStatus = {};
  state.deferredModulesQueued = false;
  state.activeConversationId = null;
  state.activeConversation = null;
  state.activePeerId = null;
  state.messages = [];
  state.replyMessageId = null;
  state.editingMessageId = null;
  state.preferences = createDefaultPreferences();
  state.selectedSignupPhoto = null;
  state.selectedProfilePhoto = null;
  state.selectedComposerAttachment = null;
  state.selectedRoomPhoto = null;
  state.roomPhotoTarget = "create";
  state.stickerSuggestions = [];
  state.lastConversationActivity.clear();
  state.lastRoomActivity.clear();
  state.notificationCooldowns.clear();
  state.recordingState.stream?.getTracks?.().forEach((track) => track.stop());
  state.incomingCall = null;
  loadRecentStickers();
  loadRecentEmojis();
  loadRecentGifs();
  loadRecentSearches();
  syncRoomPhotoSelectionUi();
  resetVoiceRecordingUi();
  applyTheme("amoled");
  closeAttachmentSheet();
  closeStickerSheet();
  closeGhostPingModal();
  renderIncomingCall();
  renderContacts();
  renderConversationList();
  updateMobileNavBadges();
  renderMessages();
  renderActiveConversationHeader();
  showConversationShell(false);
  delete document.body.dataset.vibe;
}

async function handleAuthStateChanged(user) {
  try {
    startupLog("Auth state checked", user ? "signed-in" : "signed-out");
    window.clearTimeout(state.startupWatchdog);
    if (!user) {
      renderSignedOutState();
      return;
    }
    await renderSignedInState(user);
  } catch (error) {
    startupLog("Startup error", error, "error");
    if (state.currentUser) {
      showApp();
      showErrorBanner("Workspace sync is unavailable right now. You can still use the shell and auth controls.");
      setBootProgress(100, "Workspace loaded with limited connectivity.");
      state.authReady = true;
      return;
    }
    renderSignedOutState();
    setAuthFeedback("We couldn't restore your session cleanly. Please sign in again.", "error");
  } finally {
    state.initializing = false;
  }
}

function setAuthTab(tab) {
  const showSignin = tab === "signin";
  dom.showSigninBtn.classList.toggle("active", showSignin);
  dom.showSignupBtn.classList.toggle("active", !showSignin);
  dom.signinForm.classList.toggle("hidden-auth", !showSignin);
  dom.signupForm.classList.toggle("hidden-auth", showSignin);
  dom.authScreen?.setAttribute("data-auth-mode", showSignin ? "signin" : "signup");
  if (dom.authPanelTitle) {
    dom.authPanelTitle.innerHTML = showSignin
      ? 'Sign in to <span class="auth-gradient-text">Nexify Connect</span>'
      : 'Create your <span class="auth-gradient-text">Nexify Connect</span> account';
  }
  if (dom.authPanelBadge) {
    dom.authPanelBadge.textContent = showSignin ? "Sign in" : "Create account";
  }
  if (dom.authPanelCopy) {
    dom.authPanelCopy.textContent = showSignin
      ? "Jump back into your chats, calls, and worlds."
      : "Create your identity once, then move straight into rooms, media, and realtime chat.";
  }
  setAuthFeedback("");
  updatePasswordStrengthUi();
  updateConfirmPasswordUi();
  window.setTimeout(() => {
    if (showSignin) {
      dom.signinEmail?.focus();
    } else {
      dom.signupDisplayName?.focus();
    }
  }, 40);
}

function startRingtone() {
  stopRingtone();
  try {
    const context = new AudioContext();
    let active = true;

    const playBeep = () => {
      if (!active) {
        return;
      }
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 660;
      oscillator.connect(gain);
      gain.connect(context.destination);
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(0.15, context.currentTime + 0.05);
      gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.45);
      oscillator.start(context.currentTime);
      oscillator.stop(context.currentTime + 0.45);
      window.setTimeout(playBeep, 1400);
    };

    playBeep();
    startRingtone.context = context;
    startRingtone.stop = () => {
      active = false;
      context.close().catch(() => {});
    };
  } catch (_error) {
    return;
  }
}

function stopRingtone() {
  if (typeof startRingtone.stop === "function") {
    startRingtone.stop();
  }
  startRingtone.stop = null;
  startRingtone.context = null;
}

async function installServiceWorker() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") {
    return;
  }

  const isLocalDevHost = ["localhost", "127.0.0.1"].includes(location.hostname);

  if (isLocalDevHost) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      if ("caches" in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(
          cacheKeys
            .filter((key) => key.startsWith("nexify-connect-shell"))
            .map((key) => caches.delete(key))
        );
      }
    } catch (_error) {
      return;
    }
    return;
  }

  try {
    await navigator.serviceWorker.register("./sw.js?v=6");
  } catch (_error) {
    return;
  }
}

function bindStaticEvents() {
  if (state.eventsBound) {
    return;
  }
  state.eventsBound = true;
  dom.onboardingSkipBtn?.addEventListener("click", completeOnboarding);
  dom.onboardingNextBtn?.addEventListener("click", advanceOnboarding);
  document.querySelectorAll("[data-onboarding-dot]").forEach((dot) => {
    dot.addEventListener("click", () => {
      state.onboardingIndex = Number(dot.dataset.onboardingDot || 0);
      syncOnboardingUi();
    });
  });
  dom.showSigninBtn.addEventListener("click", () => setAuthTab("signin"));
  dom.showSignupBtn.addEventListener("click", () => setAuthTab("signup"));
  document.querySelectorAll("[data-conversation-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.conversationFilter = button.dataset.conversationFilter || "all";
      document.querySelectorAll("[data-conversation-filter]").forEach((entry) => {
        entry.classList.toggle("active", entry === button);
      });
      renderConversationList();
    });
  });
  document.querySelectorAll("[data-rail-target]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.railTarget || "chats";
      setActiveSection(target);
      if (target === "chats") {
        if (button.dataset.railCallShortcut === "true") {
          showToast("Open a friend or chat card to start a voice or video call.", "info");
        }
      }
    });
  });
  dom.signinForm.addEventListener("submit", handleSignin);
  dom.signupForm.addEventListener("submit", handleSignup);
  dom.googleSigninBtn.addEventListener("click", handleGoogleAuth);
  dom.googleSignupBtn.addEventListener("click", handleGoogleAuth);
  dom.forgotPasswordBtn.addEventListener("click", handlePasswordReset);
  dom.toggleSigninPasswordBtn?.addEventListener("click", () => {
    togglePasswordField(dom.signinPassword, dom.toggleSigninPasswordBtn);
  });
  dom.toggleSignupPasswordBtn?.addEventListener("click", () => {
    togglePasswordField(dom.signupPassword, dom.toggleSignupPasswordBtn);
  });
  dom.toggleSignupConfirmPasswordBtn?.addEventListener("click", () => {
    togglePasswordField(dom.signupConfirmPassword, dom.toggleSignupConfirmPasswordBtn);
  });
  [
    dom.signinEmail,
    dom.signinPassword,
    dom.signupDisplayName,
    dom.signupUsername,
    dom.signupEmail,
    dom.signupPhone,
    dom.signupPassword,
    dom.signupConfirmPassword,
    dom.signupBio
  ].filter(Boolean).forEach((field) => {
    field.addEventListener("input", () => setAuthFeedback(""));
  });
  dom.signupPassword?.addEventListener("input", () => {
    updatePasswordStrengthUi();
    updateConfirmPasswordUi();
  });
  dom.signupConfirmPassword?.addEventListener("input", updateConfirmPasswordUi);
  dom.signupUsername.addEventListener("input", handleUsernameInput);
  dom.userSearch.addEventListener("input", () => {
    state.searchTerm = dom.userSearch.value;
    state.userSearchLoading = Boolean(normalizeSearchText(state.searchTerm));
    updateUserSearchUi();
    renderSearchDiscovery();
    window.clearTimeout(state.userSearchTimer);
    state.userSearchTimer = window.setTimeout(() => {
      runUserSearch(state.searchTerm).catch((error) => {
        startupLog("User search failed", error, "warn");
        state.userSearchLoading = false;
        updateUserSearchUi();
        renderContacts();
        renderConversationList();
      });
      if (normalizeSearchText(state.searchTerm)) {
        rememberRecentSearch(state.searchTerm);
        renderSearchDiscovery();
      }
    }, SEARCH_DEBOUNCE_MS);
  });
  document.addEventListener("pointerdown", unlockUiAudio, { passive: true });
  document.addEventListener("keydown", unlockUiAudio);
  dom.newChatBtn.addEventListener("click", () => {
    dom.userSearch.focus();
    dom.userSearch.select();
    showToast("Search for a user in the contacts list to start a chat.", "info");
  });
  dom.dashboardSearchBtn?.addEventListener("click", () => {
    openSidebar();
    window.setTimeout(() => {
      dom.userSearch?.focus();
      dom.userSearch?.select();
    }, 80);
  });
  dom.quickSwitchVibeBtn?.addEventListener("click", async () => {
    const nextMood = await openActionPrompt({
      title: "Quick switch vibe",
      message: "Choose your current mood and we will refresh matching people and rooms instantly.",
      label: "Current vibe",
      value: getCurrentMood(),
      selectOptions: EXTENDED_VIBE_OPTIONS.map((vibe) => ({
        value: vibe.id,
        label: `${vibe.emoji} ${vibe.label}`
      })),
      confirmText: "Update vibe"
    });
    if (nextMood) {
      await setCurrentMood(nextMood);
    }
  });
  dom.quickActionNewChat?.addEventListener("click", () => {
    openSidebar();
    dom.userSearch?.focus();
    dom.userSearch?.select();
    showToast("Search for someone to start a new conversation.", "info");
  });
  dom.quickActionRooms?.addEventListener("click", () => {
    setActiveSection("rooms");
    createRoom("group").catch(() => {});
  });
  dom.quickActionVoiceRoom?.addEventListener("click", () => {
    setActiveSection("rooms");
    createRoom("voice").catch(() => {});
  });
  dom.quickActionSquad?.addEventListener("click", () => {
    setActiveSection("friends");
    openSidebar();
    window.setTimeout(() => {
      if (dom.userSearch) {
        dom.userSearch.value = "gaming";
        state.searchTerm = "gaming";
        dom.userSearch.focus();
      }
      runUserSearch("gaming").catch(() => {});
    }, 80);
  });
  dom.quickActionAi?.addEventListener("click", () => setActiveSection("ai"));
  dom.quickActionPremium?.addEventListener("click", () => setActiveSection("premium"));
  dom.ghostPingOpenBtn?.addEventListener("click", () => openGhostPingModal());
  dom.dashboardOpenLatestBtn?.addEventListener("click", () => {
    if (state.conversations[0]?.id) {
      activateConversation(state.conversations[0].id);
      return;
    }
    dom.userSearch?.focus();
  });
  dom.topbarSearchBtn?.addEventListener("click", () => {
    openSidebar();
    window.setTimeout(() => {
      dom.userSearch?.focus();
      dom.userSearch?.select();
    }, 80);
  });
  dom.jumpLatestBtn?.addEventListener("click", () => {
    dom.messageFeed?.scrollTo({
      top: dom.messageFeed.scrollHeight,
      behavior: "smooth"
    });
    updateJumpLatestButton();
  });
  dom.messageFeed?.addEventListener("scroll", updateJumpLatestButton, { passive: true });
  dom.settingsBtn.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.profileButton.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.topbarProfileBtn?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.settingsPanelOpenBtn?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.settingsAccountShortcut?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.settingsDevicesShortcut?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.settingsPrivacyShortcut?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.settingsPremiumShortcut?.addEventListener("click", () => setActiveSection("premium"));
  dom.settingsHelpShortcut?.addEventListener("click", () => {
    openLegalDocument("Help and legal", `${TERMS_TEXT}\n\n${PRIVACY_TEXT}`);
  });
  dom.settingsLogoutBtn?.addEventListener("click", async () => {
    await performLogout("settings");
  });
  dom.closeSettingsBtn?.addEventListener("click", () => closeDialog(dom.settingsModal));
  dom.promptForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const rawValue = getActionPromptValue();
    const value = typeof rawValue === "string" ? rawValue.trim() : rawValue;
    const options = state.activePromptOptions || {};
    if (!options.allowEmpty && !value) {
      dom.promptHelper.textContent = "Please fill this field to continue.";
      dom.promptHelper.classList.remove("hidden");
      focusActivePromptField();
      return;
    }
    closeActionPrompt(value, true);
  });
  dom.closePromptBtn?.addEventListener("click", () => closeActionPrompt(null, false));
  dom.promptCancelBtn?.addEventListener("click", () => closeActionPrompt(null, false));
  dom.promptModal?.addEventListener("close", () => {
    if (typeof state.activePromptResolver === "function") {
      const resolver = state.activePromptResolver;
      state.activePromptResolver = null;
      state.activePromptOptions = null;
      resetPromptDialogState();
      resolver(null);
    }
  });
  [dom.settingsModal, dom.legalModal, dom.userProfileModal, dom.roomCreatorModal, dom.promptModal, dom.ghostPingModal]
    .filter(Boolean)
    .forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) {
          return;
        }
        if (dialog === dom.roomCreatorModal) {
          closeRoomCreator();
          return;
        }
        if (dialog === dom.promptModal) {
          closeActionPrompt(null, false);
          return;
        }
        if (dialog === dom.ghostPingModal) {
          closeGhostPingModal();
          return;
        }
        closeDialog(dialog);
      });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        if (dialog === dom.roomCreatorModal) {
          closeRoomCreator();
          return;
        }
        if (dialog === dom.promptModal) {
          closeActionPrompt(null, false);
          return;
        }
        if (dialog === dom.ghostPingModal) {
          closeGhostPingModal();
          return;
        }
        closeDialog(dialog);
      });
    });
  dom.ghostPingForm?.addEventListener("submit", submitGhostPing);
  dom.closeGhostPingBtn?.addEventListener("click", closeGhostPingModal);
  dom.ghostPingCancelBtn?.addEventListener("click", closeGhostPingModal);
  dom.ghostPingVisibility?.addEventListener("change", syncGhostPingModeCards);
  dom.ghostPingSuggestions?.querySelectorAll("[data-ghost-suggestion]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!dom.ghostPingText) {
        return;
      }
      dom.ghostPingText.value = button.dataset.ghostSuggestion || "";
      dom.ghostPingText.focus();
      dom.ghostPingText.setSelectionRange?.(dom.ghostPingText.value.length, dom.ghostPingText.value.length);
    });
  });
  document.querySelectorAll("[data-ghost-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      if (dom.ghostPingVisibility) {
        dom.ghostPingVisibility.value = button.dataset.ghostMode || "private";
      }
      syncGhostPingModeCards();
    });
  });
  dom.saveSettingsBtn.addEventListener("click", saveProfileSettings);
  dom.closeUserProfileBtn?.addEventListener("click", () => closeDialog(dom.userProfileModal));
  dom.refreshDevicesBtn.addEventListener("click", async () => {
    const refreshed = await enumerateDevicesAndRefresh();
    if (refreshed) {
      showToast("Device list refreshed.", "success");
    }
  });
  dom.refreshDevicesInsideBtn.addEventListener("click", async () => {
    const refreshed = await enumerateDevicesAndRefresh();
    if (refreshed) {
      showToast("Device list refreshed.", "success");
    }
  });
  dom.mobileOpenSidebar.addEventListener("click", openSidebar);
  dom.mobileCloseSidebar.addEventListener("click", closeSidebar);
  dom.drawerOverlay.addEventListener("click", closeSidebar);
  dom.composerForm.addEventListener("submit", handleSendMessage);
  dom.attachImageBtn.addEventListener("click", openAttachmentSheet);
  dom.closeAttachmentSheetBtn?.addEventListener("click", closeAttachmentSheet);
  dom.closeStickerSheetBtn?.addEventListener("click", closeStickerSheet);
  dom.emojiBtn?.addEventListener("click", () => openStickerSheet("emoji"));
  dom.stickerBtn?.addEventListener("click", () => openStickerSheet("sticker"));
  dom.gifBtn?.addEventListener("click", () => openStickerSheet("gif"));
  dom.attachPhotoVideoBtn?.addEventListener("click", () => dom.imageUploadInput.click());
  dom.attachCameraBtn?.addEventListener("click", () => dom.cameraUploadInput.click());
  dom.attachAudioBtn?.addEventListener("click", () => dom.audioUploadInput.click());
  dom.attachDocumentBtn?.addEventListener("click", () => dom.documentUploadInput.click());
  dom.attachContactBtn?.addEventListener("click", () => sendContactCard().catch(() => {}));
  dom.attachPollBtn?.addEventListener("click", () => sendPollCard().catch(() => {}));
  dom.attachEventBtn?.addEventListener("click", () => sendEventCard().catch(() => {}));
  dom.attachStickerBtn?.addEventListener("click", () => openStickerSheet("sticker"));
  dom.clearAttachmentBtn?.addEventListener("click", clearSelectedComposerAttachment);
  dom.mediaSearchInput?.addEventListener("input", () => {
    state.mediaSearchTerm = dom.mediaSearchInput.value || "";
    renderStickerSheet();
  });
  dom.imageUploadInput.addEventListener("change", () => {
    handleAttachmentSelection(dom.imageUploadInput.files?.[0] || null);
  });
  dom.cameraUploadInput?.addEventListener("change", () => {
    handleAttachmentSelection(dom.cameraUploadInput.files?.[0] || null, "image");
  });
  dom.audioUploadInput?.addEventListener("change", () => {
    handleAttachmentSelection(dom.audioUploadInput.files?.[0] || null, "audio");
  });
  dom.documentUploadInput?.addEventListener("change", () => {
    handleAttachmentSelection(dom.documentUploadInput.files?.[0] || null, "file");
  });
  dom.messageInput.addEventListener("input", () => {
    autoResizeComposer();
    updateTypingPresence().catch(() => {});
  });
  dom.messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      dom.composerForm?.requestSubmit();
    }
  });
  dom.messageInput.addEventListener("blur", () => {
    updateTypingPresence().catch(() => {});
  });
  dom.micMessageBtn?.addEventListener("pointerdown", (event) => {
    dom.micMessageBtn.setPointerCapture?.(event.pointerId);
    beginVoiceRecording(event).catch(() => {});
  });
  dom.micMessageBtn?.addEventListener("pointermove", updateVoiceRecordingGesture);
  dom.micMessageBtn?.addEventListener("pointerup", () => {
    finishVoiceRecording().catch(() => {});
  });
  dom.micMessageBtn?.addEventListener("pointercancel", () => {
    stopVoiceRecording(false).catch(() => {});
  });
  dom.micMessageBtn?.addEventListener("pointerleave", updateVoiceRecordingGesture);
  dom.cancelReplyBtn?.addEventListener("click", () => clearComposerMode(true));
  dom.voiceCallBtn.addEventListener("click", () => startCall("audio"));
  dom.videoCallBtn.addEventListener("click", () => startCall("video"));
  dom.rejectCallBtn.addEventListener("click", rejectIncomingCall);
  dom.acceptCallBtn.addEventListener("click", acceptIncomingCall);
  dom.toggleMicBtn.addEventListener("click", toggleMicrophone);
  dom.toggleCameraBtn.addEventListener("click", toggleCamera);
  dom.flipCameraBtn?.addEventListener("click", () => {
    flipCamera().catch(() => {});
  });
  dom.callDeviceBtn?.addEventListener("click", () => openDialog(dom.settingsModal));
  dom.shareScreenBtn?.addEventListener("click", startScreenShare);
  dom.stopSharingBtn?.addEventListener("click", () => stopScreenShare().catch(() => {}));
  dom.endCallBtn.addEventListener("click", () => finalizeCall("ended").catch(() => {}));
  dom.roomComposerForm.addEventListener("submit", sendRoomMessage);
  dom.roomMessageInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      dom.roomComposerForm?.requestSubmit();
    }
  });
  dom.addRoomMemberBtn.addEventListener("click", addRoomMember);
  dom.changeRoomPhotoBtn?.addEventListener("click", changeActiveRoomPhoto);
  dom.renameRoomBtn?.addEventListener("click", renameActiveRoom);
  dom.removeRoomMemberBtn?.addEventListener("click", removeRoomMember);
  dom.createRoomBtn.addEventListener("click", () => createRoom("group"));
  dom.createGroupRoomBtn.addEventListener("click", () => createRoom("group"));
  dom.createGamingRoomBtn.addEventListener("click", () => createRoom("gaming"));
  dom.createStudyRoomBtn.addEventListener("click", () => createRoom("study"));
  dom.selectRoomPhotoBtn?.addEventListener("click", () => {
    state.roomPhotoTarget = dom.roomCreatorModal?.open ? "create" : "update";
    dom.roomPhotoInput?.click();
  });
  dom.clearRoomPhotoBtn?.addEventListener("click", clearSelectedRoomPhoto);
  dom.roomPhotoInput?.addEventListener("change", () => {
    handleRoomPhotoSelection(dom.roomPhotoInput.files?.[0] || null).catch(() => {});
  });
  dom.roomCreateForm?.addEventListener("submit", submitRoomCreator);
  dom.cancelRoomCreateBtn?.addEventListener("click", closeRoomCreator);
  dom.closeRoomCreatorBtn?.addEventListener("click", closeRoomCreator);
  dom.roomCreateType?.addEventListener("change", () => {
    const nextKind = dom.roomCreateType.value || "group";
    if (dom.roomCreatePostingPolicy) {
      dom.roomCreatePostingPolicy.value = nextKind === "announcement" ? "staff" : "everyone";
    }
    if (dom.roomCreatePrivacy) {
      dom.roomCreatePrivacy.value = nextKind === "voice" ? "public" : "private";
    }
    if (dom.roomCreateAllowModeratorSettings) {
      dom.roomCreateAllowModeratorSettings.checked = nextKind === "study";
    }
    if (dom.roomCreateMood) {
      dom.roomCreateMood.value = inferRoomMoodTag({ kind: nextKind });
    }
  });
  dom.vibeRoomSearch?.addEventListener("input", () => {
    state.vibeRoomSearch = dom.vibeRoomSearch.value || "";
    renderRooms();
  });
  dom.scannerRunBtn.addEventListener("click", handleScannerRun);
  dom.aiComposerForm.addEventListener("submit", handleAiSubmit);
  dom.aiBotList.querySelectorAll(".ai-bot-btn").forEach((button) => {
    button.addEventListener("click", () => setAiBot(button.dataset.bot));
  });
  dom.ticBoard.querySelectorAll(".tic-cell").forEach((button) => {
    button.addEventListener("click", () => handleTicCell(Number(button.dataset.cell)));
  });
  dom.resetTicBtn.addEventListener("click", resetTicTacToe);
  document.querySelectorAll(".rps-btn").forEach((button) => {
    button.addEventListener("click", () => handleRpsMove(button.dataset.move));
  });
  dom.nextQuizBtn.addEventListener("click", nextQuiz);
  dom.refreshChallengesBtn.addEventListener("click", renderChallenges);
  dom.refreshPaymentsBtn.addEventListener("click", loadPaymentHistory);
  dom.buyModerateBtn.addEventListener("click", () => handleUpgradePlan("moderate"));
  dom.buyPremiumBtn.addEventListener("click", () => handleUpgradePlan("premium"));
  dom.copyUpiBtn?.addEventListener("click", () => {
    copyDirectUpiId().catch(() => {});
  });
  dom.openUpiBtn?.addEventListener("click", openDirectUpiIntent);
  dom.supportCreatorBtn?.addEventListener("click", async () => {
    await copyDirectUpiId().catch(() => {});
    setActiveSection("premium");
    showToast("UPI ID copied. Open your payment app to support Nexify Connect.", "success");
  });
  document.addEventListener("pointerdown", attachRippleEffect, { passive: true });
  dom.selectSignupPhotoBtn.addEventListener("click", () => dom.signupPhotoInput.click());
  dom.signupPhotoInput.addEventListener("change", () => {
    state.selectedSignupPhoto = dom.signupPhotoInput.files?.[0] || null;
    previewFileAvatar(state.selectedSignupPhoto, dom.signupPhotoPreview);
  });
  dom.changePhotoBtn.addEventListener("click", () => dom.profilePhotoInput.click());
  dom.profilePhotoInput.addEventListener("change", () => {
    state.selectedProfilePhoto = dom.profilePhotoInput.files?.[0] || null;
    previewFileAvatar(state.selectedProfilePhoto, dom.settingsPhotoPreview, state.profile);
  });
  document.querySelectorAll("[data-status-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!dom.settingsBio) {
        return;
      }
      dom.settingsBio.value = button.dataset.statusPreset || "";
      dom.settingsBio.focus();
      dom.settingsBio.setSelectionRange?.(dom.settingsBio.value.length, dom.settingsBio.value.length);
      setActiveSection("settings");
      openDialog(dom.settingsModal);
    });
  });
  dom.floatingQuickOrb?.addEventListener("click", () => {
    if (state.activeSection === "friends") {
      openGhostPingModal();
      return;
    }
    if (state.activeSection === "rooms") {
      createRoom("group");
      return;
    }
    if (state.activeSection === "premium") {
      copyDirectUpiId().catch(() => {});
      showToast("UPI ID copied for quick support.", "success");
      return;
    }
    if (state.activeSection === "chats") {
      openSidebar();
      dom.userSearch?.focus();
      return;
    }
    openGhostPingModal();
  });
  syncRoomPhotoSelectionUi();
  [
    ["chats", dom.navChatsBtn, dom.mobileNavChatsBtn],
    ["friends", dom.navFriendsBtn, dom.mobileNavFriendsBtn],
    ["rooms", dom.navRoomsBtn, dom.mobileNavRoomsBtn],
    ["ai", dom.navAiBtn, dom.mobileNavAiBtn],
    ["games", dom.navGamesBtn],
    ["challenges", dom.navChallengesBtn],
    ["premium", dom.navPremiumBtn],
    ["settings", dom.navSettingsBtn, dom.mobileNavSettingsBtn]
  ].forEach(([section, ...buttons]) => {
    buttons.filter(Boolean).forEach((button) => {
      button.addEventListener("click", () => setActiveSection(section));
    });
  });
  dom.logoutBtn.addEventListener("click", async () => {
    await performLogout("sidebar");
  });
  dom.openTermsLink.addEventListener("click", () => openLegalDocument("Terms of Service", TERMS_TEXT));
  dom.openPrivacyLink.addEventListener("click", () => openLegalDocument("Privacy Policy", PRIVACY_TEXT));
  dom.authFooterTermsBtn?.addEventListener("click", () => openLegalDocument("Terms of Service", TERMS_TEXT));
  dom.authFooterPrivacyBtn?.addEventListener("click", () => openLegalDocument("Privacy Policy", PRIVACY_TEXT));
  dom.authFooterSupportBtn?.addEventListener("click", () => {
    showToast("Support is available through settings, premium, and legal help shortcuts.", "info");
  });
  dom.bootRetryBtn?.addEventListener("click", () => {
    retryStartup();
  });
  dom.bootRefreshBtn?.addEventListener("click", () => {
    window.location.reload();
  });
  dom.bootOpenLoginBtn?.addEventListener("click", () => {
    openLoginAnyway();
  });
  dom.closeLegalBtn.addEventListener("click", () => closeDialog(dom.legalModal));
  dom.settingsModal.addEventListener("close", populateDeviceSelectors);
  dom.privacyOnlineStatus.addEventListener("change", () => {
    if (!dom.privacyOnlineStatus.checked) {
      dom.privacyLastSeen.value = "nobody";
    }
  });
  dom.themeSelect.addEventListener("change", () => applyTheme(dom.themeSelect.value));
  dom.aiPromptInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      dom.aiComposerForm?.requestSubmit();
    }
  });
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (dom.attachmentSheet && !dom.attachmentSheet.classList.contains("hidden")) {
      const triggeredByAttachButton = target?.closest?.("#attach-image-btn");
      if (!triggeredByAttachButton && !dom.attachmentSheet.contains(target)) {
        closeAttachmentSheet();
      }
    }
    if (dom.stickerSheet && !dom.stickerSheet.classList.contains("hidden")) {
      const triggeredByStickerButton = target?.closest?.("#emoji-btn")
        || target?.closest?.("#sticker-btn")
        || target?.closest?.("#gif-btn")
        || target?.closest?.("#attach-sticker-btn");
      if (!triggeredByStickerButton && !dom.stickerSheet.contains(target)) {
        closeStickerSheet();
      }
    }
  });

  window.addEventListener("online", () => {
    applyOfflineState();
    updatePresence(true).catch(() => {});
  });
  window.addEventListener("offline", () => {
    applyOfflineState();
    showToast("You are offline. Calls may disconnect.", "info");
  });
  window.addEventListener("beforeunload", () => {
    if (state.currentUser) {
      updatePresence(false, true).catch(() => {});
    }
    cleanupCallResources();
  });
  window.addEventListener("popstate", handleAppPopState);
  document.addEventListener("visibilitychange", () => {
    if (!state.currentUser) {
      return;
    }
    updatePresence(document.visibilityState === "visible").catch(() => {});
    if (document.visibilityState === "visible" && state.activeConversationId) {
      markConversationDelivered().catch(() => {});
      markConversationRead().catch(() => {});
    }
  });
}

async function init() {
  if (state.initStarted) {
    startupLog("Init skipped", "already started");
    return;
  }
  state.initStarted = true;
  startupLog("DOM loaded");
  cacheDom();
  validateCriticalDom();
  installGlobalErrorHandlers();
  attachSplashInteractions();
  bindStaticEvents();
  loadRecentStickers();
  loadRecentSearches();
  updateUserSearchUi();
  syncComposerInteractiveState();
  renderStickerSheet();
  renderStickerSuggestions();
  applyOfflineState();
  setAuthTab("signin");
  showSplash("Starting up...", "Preparing Nexify Connect runtime...");
  setBootProgress(10, "Checking runtime...");

  if (location.protocol === "file:") {
    startupLog("Startup error", "file:// is not supported", "error");
    showStartupError(
      "Open Nexify Connect through localhost, Live Server, or another local HTTP server.",
      "file:// is not supported for Firebase modules and WebRTC."
    );
    return;
  }

  if (!window.isSecureContext && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    showErrorBanner("Camera and microphone access require localhost or HTTPS.");
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
    startupLog("Media APIs unavailable", "Continuing without full calling support", "warn");
    showErrorBanner("This browser has limited media support. Chat will still load, but calling may be unavailable.");
  }

  if (firebaseInitError || !auth || !db) {
    startupLog("Startup error", firebaseInitError || "Firebase services unavailable", "error");
    showLogin();
    hideSplash();
    state.initializing = false;
    state.authReady = true;
    setAuthFeedback("Firebase failed to initialize. Check firebase.js configuration and network access.", "error");
    showErrorBanner("Firebase failed to initialize. Startup continued in limited mode.");
    return;
  }

  updateSplashStatus("Preparing device access...", "Detecting microphones, cameras, and speakers if available.", 25);
  startupLog("Preparing device access");
  await safeModuleInit(
    "devices",
    async () => enumerateDevicesAndRefresh(),
    "Device detection is unavailable right now. You can still continue with chat and account features."
  );

  updateSplashStatus("Connecting to Firebase...", "Restoring your session and realtime workspace.", 45);
  startupLog("Firebase initialized");
  window.clearTimeout(state.startupWatchdog);
  state.startupWatchdog = window.setTimeout(() => {
    if (!state.authReady && state.initializing) {
      startupLog("Startup error", "watchdog expired", "error");
      showStartupError(
        "Startup failed. Please refresh or check configuration.",
        "The auth or Firebase startup step took too long."
      );
    }
  }, 7000);
  startupLog("Auth listener attached");
  state.authListenerUnsubscribe = onAuthStateChanged(auth, (user) => {
    handleAuthStateChanged(user).catch(() => {
      showStartupError(
        "Authentication state could not be restored.",
        "Please refresh and check your Firebase Authentication setup."
      );
    });
  });

  await installServiceWorker();
  await delay(350);
  setBootProgress(65, "Waiting for your session...");
  startupLog("Waiting for auth session");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  startupLog("DOMContentLoaded already fired, running init immediately");
  init().catch((error) => {
    startupLog("Startup error", error, "error");
    showStartupError(
      "Startup failed before the app could finish booting.",
      "Please refresh or check browser console logs for details."
    );
  });
}
