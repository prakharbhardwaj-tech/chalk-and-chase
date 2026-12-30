import './style.css';
import {
  BIKE_SKINS,
  CYCLE_SKINS,
  MAP_THEMES,
  STUDENT_SKINS,
  TEACHER_SKINS,
  loadProfile,
  saveProfile,
  type BaseCatalogItem,
  type CatalogCategory,
  type PlayerProfile,
} from './game/catalog.ts';
import type {
  ControlAction,
  GameMode,
  GuideDifficulty,
  GuideRole,
  HudPopupEvent,
  HudSnapshot,
  PartnersMatchConfig,
  PlayPartSub,
  SpeedDifficulty,
} from './game/constants.ts';
import { GameEngine } from './game/engine.ts';
import { PartnersNet, type VoiceState } from './game/net.ts';

const ICONS = {
  play: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`,
  users: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  shop: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  mic: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
  micOff: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
  soundOn: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  soundOff: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
  pause: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.4"/><rect x="14" y="4" width="4" height="16" rx="1.4"/></svg>`,
  skip: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 4l10 8-10 8V4z"/><rect x="17" y="5" width="3" height="14" rx="1"/></svg>`,
  left: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`,
  right: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>`,
  up: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>`,
  down: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`,
  coin: `<svg class="coin-badge" viewBox="0 0 32 32" aria-hidden="true"><defs><radialGradient id="cg" cx="35%" cy="32%" r="70%"><stop offset="0%" stop-color="#fff8c2"/><stop offset="55%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></radialGradient></defs><circle cx="16" cy="16" r="14" fill="url(#cg)" stroke="#fef08a" stroke-width="2"/><polygon points="16,8 18.4,13 24,13.6 19.8,17.4 20.9,22.8 16,20 11.1,22.8 12.2,17.4 8,13.6 13.6,13" fill="#fffbeb"/></svg>`,
  trophy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="#fbbf24" aria-hidden="true"><path d="M19 4h-2V3a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1H5a1 1 0 0 0-1 1v3a4 4 0 0 0 4 4h.2A5 5 0 0 0 11 14.9V18H8v2h8v-2h-3v-3.1A5 5 0 0 0 15.8 12h.2a4 4 0 0 0 4-4V5a1 1 0 0 0-1-1zM6 8V6h1v3.8A2 2 0 0 1 6 8zm12 0a2 2 0 0 1-1 1.8V6h1z"/></svg>`,
  close: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
};

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="game-shell" id="game-shell">
    <div class="canvas-mount" id="canvas-mount"></div>
    <div class="screen-vignette" id="screen-vignette"></div>
    <div class="popup-layer" id="popup-layer" aria-hidden="true"></div>

    <!-- TITLE SCREEN -->
    <section class="overlay-title" id="screen-title" aria-label="Main Menu">
      <div class="title-top-bar">
        <div class="top-chips-group">
          <div class="best-chip">${ICONS.trophy} Best: <span id="title-best-val">0</span></div>
          <div class="wallet-chip">${ICONS.coin} <span id="wallet-coins-val">0</span></div>
        </div>
        <div class="top-chips-group">
          <button class="btn-secondary hidden" id="btn-install-pwa" style="padding:0.44rem 0.9rem;font-size:0.8rem">Install App</button>
          <button class="icon-btn" id="btn-mute-title" title="Toggle Sound (M)" aria-label="Toggle sound">${ICONS.soundOn}</button>
        </div>
      </div>

      <div class="hero-brand">
        <div class="brand-chalkboard">
          <h1 class="hero-title">Chalk &amp; Chase</h1>
        </div>
        <p class="hero-subtitle">टीचर बाइक पर, स्टूडेंट साइकिल पर — भागो वरना पकड़े जाओगे!</p>
      </div>

      <div class="title-actions">
        <div class="title-cta-row">
          <button class="btn-primary" id="btn-play-main">${ICONS.play} PLAY SOLO</button>
          <button class="btn-partners" id="btn-open-partners">${ICONS.users} PARTNERS</button>
          <button class="btn-secondary btn-store" id="btn-open-store">${ICONS.shop} SKINS &amp; MAPS</button>
        </div>
        <div class="title-cta-row">
          <label class="intro-toggle" for="chk-intro">
            <input type="checkbox" id="chk-intro" checked />
            <span>Intro Cutscene</span>
          </label>
          <div class="upcoming-row">Online Random Matchmaking — Phase 3</div>
        </div>
        <div class="control-strip">
          <span><span class="kbd">←</span> <span class="kbd">→</span> / Swipe Lanes</span>
          <span><span class="kbd">↑</span> / <span class="kbd">Space</span> Jump</span>
          <span><span class="kbd">↓</span> Slide</span>
          <span><span class="kbd">P</span> Pause</span>
        </div>
      </div>
    </section>

    <!-- CUTSCENE OVERLAY -->
    <section class="overlay-cutscene hidden" id="screen-cutscene" aria-label="Intro Cutscene">
      <div class="cutscene-letterbox-top"></div>
      <div class="cutscene-letterbox-bot"></div>
      <div class="cutscene-top-row">
        <span class="scene-tag">Classroom Escape</span>
        <button class="btn-secondary cutscene-skip-btn" id="btn-skip-intro">Skip ${ICONS.skip}</button>
      </div>
      <div class="cutscene-bottom">
        <div class="subtitle-pill" id="cutscene-subtitle"></div>
        <div class="cutscene-bar-track"><div class="cutscene-bar-fill" id="cutscene-progress"></div></div>
      </div>
    </section>

    <!-- IN-GAME HUD -->
    <section class="hud hidden" id="screen-hud" aria-label="Game HUD">
      <div class="hud-top-wrap">
        <div class="hud-top">
          <div class="hud-left">
            <div class="score-card" id="score-card">
              <span class="score-value" id="hud-score">0</span>
              <span class="stat-meta"><span id="hud-dist">0</span>m · <span id="hud-speed">39</span> km/h</span>
            </div>
            <div class="chase-meter" title="Teacher Distance">
              <span class="chase-label">Teacher</span>
              <div class="chase-track"><div class="chase-fill" id="hud-danger-fill"></div></div>
            </div>
          </div>

          <div class="hud-right">
            <div class="coin-pill" id="coin-pill">${ICONS.coin}<span id="hud-coins">0</span></div>
            <button class="icon-btn hidden" id="btn-mic-hud" title="Toggle Mic" aria-label="Toggle microphone">${ICONS.mic}</button>
            <button class="icon-btn" id="btn-mute-hud" title="Toggle Sound (M)" aria-label="Toggle sound">${ICONS.soundOn}</button>
            <button class="icon-btn" id="btn-pause" title="Pause (P)" aria-label="Pause game">${ICONS.pause}</button>
          </div>
        </div>
        <div class="mode-hud-bar hidden" id="hud-mode-bar"></div>
        <div class="toast-banner hidden" id="hud-toast"></div>
      </div>
      <div class="countdown-overlay hidden" id="hud-countdown" aria-live="polite"></div>

      <div class="touch-controls" aria-label="Touch Controls">
        <div class="touch-cluster">
          <button class="touch-btn" id="touch-left" aria-label="Move Left">${ICONS.left}</button>
          <button class="touch-btn" id="touch-right" aria-label="Move Right">${ICONS.right}</button>
        </div>
        <div class="touch-cluster">
          <button class="touch-btn" id="touch-down" aria-label="Slide Down">${ICONS.down}</button>
          <button class="touch-btn" id="touch-up" aria-label="Jump Up">${ICONS.up}</button>
        </div>
      </div>
    </section>

    <!-- STORE / WARDROBE SHEET (keeps live 3D showcase visible above!) -->
    <section class="overlay-store hidden" id="screen-store" aria-label="Skins and Maps Store">
      <div class="store-sheet">
        <div class="sheet-header">
          <h2 class="sheet-title">Skins &amp; Maps Store</h2>
          <div class="top-chips-group">
            <div class="wallet-chip">${ICONS.coin} <span id="store-wallet-val">0</span></div>
            <button class="icon-btn" id="btn-close-store" aria-label="Close store">${ICONS.close}</button>
          </div>
        </div>
        <div class="tab-strip" id="store-tabs">
          <button class="tab-pill active" data-cat="maps">Maps</button>
          <button class="tab-pill" data-cat="students">Student</button>
          <button class="tab-pill" data-cat="cycles">Cycle</button>
          <button class="tab-pill" data-cat="teachers">Teacher</button>
          <button class="tab-pill" data-cat="bikes">Bike</button>
        </div>
        <div class="catalog-grid" id="store-grid"></div>
      </div>
    </section>

    <!-- IAP PREVIEW DIALOG -->
    <section class="overlay-modal hidden" id="screen-iap" aria-label="Premium Item Preview">
      <div class="modal-card">
        <h2 class="modal-title" id="iap-item-title">Premium Skin</h2>
        <p class="modal-subtitle" id="iap-item-price">₹49</p>
        <p class="iap-preview-note">
          Real payment gateway (Google Play Billing / Razorpay) connects at launch. Abhi aap is premium item ko <strong>Free Demo Unlock</strong> karke live 3D me test kar sakte ho!
        </p>
        <div class="modal-actions">
          <button class="btn-primary" id="btn-iap-unlock-demo">Unlock Demo Preview</button>
          <button class="btn-secondary" id="btn-iap-cancel">Close</button>
        </div>
      </div>
    </section>

    <!-- PARTNERS MODE LOBBY MODAL -->
    <section class="overlay-modal hidden" id="screen-partners" aria-label="Partners Mode Lobby">
      <div class="lobby-card">
        <div class="sheet-header">
          <h2 class="sheet-title">Partners Mode (Friend + Voice)</h2>
          <button class="icon-btn" id="btn-close-partners" aria-label="Close lobby">${ICONS.close}</button>
        </div>

        <div class="lobby-section">
          <span class="lobby-label">1. Connect with Friend (Zero-Config Auto Relay)</span>
          <div class="lobby-row">
            <input class="text-input" id="input-player-name" placeholder="Your Name" maxlength="14" value="Player" />
            <button class="btn-secondary" id="btn-host-room">Create Room</button>
          </div>
          <div class="lobby-row">
            <input class="text-input" id="input-join-code" placeholder="ROOM CODE" maxlength="8" style="text-transform:uppercase;letter-spacing:0.1em" />
            <button class="btn-secondary" id="btn-join-room">Join</button>
          </div>
          <div class="lobby-row hidden" id="room-code-row">
            <span class="code-badge" id="lobby-room-code">------</span>
            <button class="btn-secondary" id="btn-copy-invite" style="font-size:0.78rem;padding:0.44rem 0.85rem">Copy Link</button>
            <button class="btn-secondary" id="btn-share-invite" style="font-size:0.78rem;padding:0.44rem 0.85rem">Share</button>
          </div>
          <div class="status-line" id="lobby-net-status">Works on Wi-Fi, 4G &amp; 5G — create a room or enter friend's code.</div>
        </div>

        <div class="lobby-section">
          <span class="lobby-label">2. Live Voice Chat (Direct P2P)</span>
          <div class="lobby-row">
            <button class="btn-secondary" id="btn-lobby-voice">${ICONS.mic} Enable Mic</button>
            <button class="btn-secondary hidden" id="btn-lobby-mic-mute">${ICONS.mic} Mute</button>
            <span style="font-size:0.8rem;color:#cbd5e1;display:inline-flex;align-items:center;gap:0.35rem">
              <span class="voice-dot" id="dot-self-voice"></span> You
            </span>
            <span style="font-size:0.8rem;color:#cbd5e1;display:inline-flex;align-items:center;gap:0.35rem">
              <span class="voice-dot" id="dot-partner-voice"></span> Partner
            </span>
          </div>
          <div class="status-line" id="lobby-voice-status">Voice off — tap Enable Mic so you can guide &amp; coordinate!</div>
          <details class="turn-advanced hidden" id="turn-config-details">
            <summary>Optional: Fix 4G/5G voice with free TURN URL</summary>
            <div class="lobby-row" style="margin-top:0.38rem">
              <input class="text-input" id="input-turn-url" placeholder="Metered TURN API URL (optional)" style="font-size:0.76rem;padding:0.4rem 0.6rem" />
              <button class="btn-secondary" id="btn-save-turn" style="font-size:0.74rem;padding:0.4rem 0.78rem">Save</button>
            </div>
          </details>
        </div>

        <div class="lobby-section">
          <span class="lobby-label">3. Mode &amp; Settings</span>
          <div class="tab-strip" id="lobby-mode-tabs">
            <button class="tab-pill active" data-mode="play_together">Play Together</button>
            <button class="tab-pill" data-mode="guide">Guide Your Partner</button>
            <button class="tab-pill" data-mode="play_part">Play The Part</button>
          </div>

          <div id="opts-speed-row" class="lobby-row">
            <span style="font-size:0.78rem;font-weight:700;color:#cbd5e1">Speed:</span>
            <button class="tab-pill active" data-spd="auto">Auto</button>
            <button class="tab-pill" data-spd="easy">Easy</button>
            <button class="tab-pill" data-spd="medium">Medium</button>
            <button class="tab-pill" data-spd="hard">Hard</button>
          </div>

          <div id="opts-guide" class="hidden" style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="lobby-row">
              <span style="font-size:0.78rem;font-weight:700;color:#cbd5e1">Difficulty:</span>
              <button class="tab-pill active" data-gdiff="easy">Easy</button>
              <button class="tab-pill" data-gdiff="medium">Medium</button>
              <button class="tab-pill" data-gdiff="hard">Hard</button>
            </div>
            <div class="lobby-row">
              <span style="font-size:0.78rem;font-weight:700;color:#cbd5e1">Your Role:</span>
              <button class="tab-pill active" data-grole="controller">P1 Blind Controller</button>
              <button class="tab-pill" data-grole="guide">P2 Guide (See All)</button>
            </div>
            <div class="status-line" id="guide-rule-desc">Easy: P1 sees feet &amp; 3 crystals. P2 always sees P1.</div>
          </div>

          <div id="opts-play-part" class="hidden" style="display:flex;flex-direction:column;gap:0.45rem">
            <div class="lobby-row">
              <button class="tab-pill active" data-psub="one_tap">One Tap (Odd / Even)</button>
              <button class="tab-pill" data-psub="play_assign">Play Assign (2-2 Split)</button>
            </div>
            <div id="assign-matrix-wrap" class="hidden" style="display:flex;flex-direction:column;gap:0.45rem">
              <div class="assign-grid" id="assign-grid">
                <button class="assign-chip host" data-act="left">LEFT<br><small>Host</small></button>
                <button class="assign-chip host" data-act="right">RIGHT<br><small>Host</small></button>
                <button class="assign-chip guest" data-act="jump">JUMP<br><small>Guest</small></button>
                <button class="assign-chip guest" data-act="slide">SLIDE<br><small>Guest</small></button>
              </div>
              <div class="lobby-row">
                <button class="btn-secondary" id="btn-assign-random" style="font-size:0.76rem;padding:0.32rem 0.72rem">Randomize 2-2</button>
                <span style="font-size:0.74rem;color:#cbd5e1">Tap to swap Host (Gold) / Guest (Blue)</span>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button class="btn-primary" id="btn-start-match" disabled>Waiting for Partner...</button>
          <button class="btn-secondary" id="btn-test-mode-local">Solo Preview This Mode (1 Device)</button>
        </div>
      </div>
    </section>

    <!-- PAUSE MODAL -->
    <section class="overlay-modal hidden" id="screen-pause" aria-label="Paused">
      <div class="modal-card">
        <h2 class="modal-title">Paused</h2>
        <p class="modal-subtitle">थोड़ा साँस ले लो — टीचर वेट कर रहे हैं!</p>
        <div class="modal-actions">
          <button class="btn-primary" id="btn-resume">${ICONS.play} Resume</button>
          <div class="modal-sub-actions">
            <button class="btn-secondary" id="btn-restart-pause">Restart</button>
            <button class="btn-secondary" id="btn-menu-pause">Main Menu</button>
          </div>
        </div>
      </div>
    </section>

    <!-- GAME OVER MODAL -->
    <section class="overlay-modal hidden" id="screen-caught" aria-label="Game Over">
      <div class="modal-card">
        <h2 class="modal-title" id="caught-title">पकड़े गए!</h2>
        <p class="modal-subtitle" id="caught-sub">टीचर ने पकड़ लिया — अगली बार और तेज़ भागना!</p>
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-label">Score</div><div class="stat-tile-val" id="over-score">0</div></div>
          <div class="stat-tile"><div class="stat-tile-label">Best</div><div class="stat-tile-val gold" id="over-best">0</div></div>
          <div class="stat-tile"><div class="stat-tile-label">Distance</div><div class="stat-tile-val" id="over-dist">0m</div></div>
          <div class="stat-tile"><div class="stat-tile-label">Coins Earned</div><div class="stat-tile-val gold" id="over-coins">0</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" id="btn-retry">${ICONS.play} Play Again</button>
          <div class="modal-sub-actions">
            <button class="btn-secondary" id="btn-retry-intro">Watch Intro</button>
            <button class="btn-secondary" id="btn-menu-over">Main Menu</button>
          </div>
        </div>
      </div>
    </section>
  </div>
`;

const els = {
  mount: document.getElementById('canvas-mount')!,
  vignette: document.getElementById('screen-vignette')!,
  popupLayer: document.getElementById('popup-layer')!,
  screenTitle: document.getElementById('screen-title')!,
  screenCutscene: document.getElementById('screen-cutscene')!,
  screenHud: document.getElementById('screen-hud')!,
  screenStore: document.getElementById('screen-store')!,
  screenIap: document.getElementById('screen-iap')!,
  screenPartners: document.getElementById('screen-partners')!,
  screenPause: document.getElementById('screen-pause')!,
  screenCaught: document.getElementById('screen-caught')!,
  chkIntro: document.getElementById('chk-intro') as HTMLInputElement,
  titleBestVal: document.getElementById('title-best-val')!,
  walletCoinsVal: document.getElementById('wallet-coins-val')!,
  storeWalletVal: document.getElementById('store-wallet-val')!,
  storeGrid: document.getElementById('store-grid')!,
  cutsceneSubtitle: document.getElementById('cutscene-subtitle')!,
  cutsceneProgress: document.getElementById('cutscene-progress')!,
  scoreCard: document.getElementById('score-card')!,
  coinPill: document.getElementById('coin-pill')!,
  hudScore: document.getElementById('hud-score')!,
  hudDist: document.getElementById('hud-dist')!,
  hudSpeed: document.getElementById('hud-speed')!,
  hudCoins: document.getElementById('hud-coins')!,
  hudDangerFill: document.getElementById('hud-danger-fill')!,
  hudToast: document.getElementById('hud-toast')!,
  hudModeBar: document.getElementById('hud-mode-bar')!,
  hudCountdown: document.getElementById('hud-countdown')!,
  btnMicHud: document.getElementById('btn-mic-hud')!,
  btnMuteTitle: document.getElementById('btn-mute-title')!,
  btnMuteHud: document.getElementById('btn-mute-hud')!,
  btnPause: document.getElementById('btn-pause')!,
  touchLeft: document.getElementById('touch-left')!,
  touchRight: document.getElementById('touch-right')!,
  touchUp: document.getElementById('touch-up')!,
  touchDown: document.getElementById('touch-down')!,
  caughtTitle: document.getElementById('caught-title')!,
  caughtSub: document.getElementById('caught-sub')!,
  overScore: document.getElementById('over-score')!,
  overBest: document.getElementById('over-best')!,
  overDist: document.getElementById('over-dist')!,
  overCoins: document.getElementById('over-coins')!,
  btnInstallPwa: document.getElementById('btn-install-pwa')!,
  inputName: document.getElementById('input-player-name') as HTMLInputElement,
  inputJoinCode: document.getElementById('input-join-code') as HTMLInputElement,
  roomCodeRow: document.getElementById('room-code-row')!,
  lobbyRoomCode: document.getElementById('lobby-room-code')!,
  lobbyNetStatus: document.getElementById('lobby-net-status')!,
  lobbyVoiceStatus: document.getElementById('lobby-voice-status')!,
  btnLobbyVoice: document.getElementById('btn-lobby-voice')!,
  btnLobbyMicMute: document.getElementById('btn-lobby-mic-mute')!,
  dotSelfVoice: document.getElementById('dot-self-voice')!,
  dotPartnerVoice: document.getElementById('dot-partner-voice')!,
  btnStartMatch: document.getElementById('btn-start-match') as HTMLButtonElement,
  optsSpeedRow: document.getElementById('opts-speed-row')!,
  optsGuide: document.getElementById('opts-guide')!,
  guideRuleDesc: document.getElementById('guide-rule-desc')!,
  optsPlayPart: document.getElementById('opts-play-part')!,
  assignMatrixWrap: document.getElementById('assign-matrix-wrap')!,
  iapTitle: document.getElementById('iap-item-title')!,
  iapPrice: document.getElementById('iap-item-price')!,
};

let profile: PlayerProfile = loadProfile();
let activeStoreCat: CatalogCategory = 'maps';
let pendingIapItem: BaseCatalogItem | null = null;
let prevCoins = 0;
let lastHudMode: GameMode = 'solo';

const lobbyState: {
  mode: Exclude<GameMode, 'solo'>;
  speedDifficulty: SpeedDifficulty;
  guideDifficulty: GuideDifficulty;
  playPartSub: PlayPartSub;
  hostGuideRole: GuideRole;
  hostControls: ControlAction[];
  guestControls: ControlAction[];
} = {
  mode: 'play_together',
  speedDifficulty: 'auto',
  guideDifficulty: 'easy',
  playPartSub: 'one_tap',
  hostGuideRole: 'controller',
  hostControls: ['left', 'right'],
  guestControls: ['jump', 'slide'],
};

const net = new PartnersNet();

function syncWalletUi(): void {
  const txt = profile.walletCoins.toLocaleString();
  els.walletCoinsVal.textContent = txt;
  els.storeWalletVal.textContent = txt;
}

function spawnPopup(p: HudPopupEvent): void {
  const el = document.createElement('div');
  el.className = `float-popup ${p.kind}`;
  el.textContent = p.text;
  const jitter = Math.round((Math.random() - 0.5) * 64);
  el.style.setProperty('--dx', `${jitter}px`);
  els.popupLayer.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
}

function pulseEl(el: HTMLElement, cls = 'pop'): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function renderHud(snap: HudSnapshot): void {
  lastHudMode = snap.mode;
  els.screenTitle.classList.toggle('hidden', snap.phase !== 'title');
  els.screenCutscene.classList.toggle('hidden', snap.phase !== 'cutscene');
  els.screenHud.classList.toggle('hidden', snap.phase !== 'playing' && snap.phase !== 'paused');
  els.screenPause.classList.toggle('hidden', snap.phase !== 'paused');
  els.screenCaught.classList.toggle('hidden', snap.phase !== 'caught');
  els.btnPause.classList.toggle('hidden', snap.mode !== 'solo');
  els.btnMicHud.classList.toggle('hidden', snap.mode === 'solo' || !net.voice.enabled);
  els.btnMicHud.innerHTML = net.voice.muted ? ICONS.micOff : ICONS.mic;

  els.vignette.classList.remove('boost', 'danger');
  if (snap.phase === 'playing') {
    if (snap.isBoosting) els.vignette.classList.add('boost');
    else if (snap.teacherDanger > 0.58) els.vignette.classList.add('danger');
  }

  const muteIcon = snap.muted ? ICONS.soundOff : ICONS.soundOn;
  els.btnMuteTitle.innerHTML = muteIcon;
  els.btnMuteHud.innerHTML = muteIcon;
  els.titleBestVal.textContent = snap.bestScore.toLocaleString();

  if (snap.phase === 'cutscene') {
    els.cutsceneSubtitle.textContent = snap.subtitle || 'शांति पब्लिक स्कूल...';
    els.cutsceneProgress.style.width = `${Math.round(snap.cutsceneProgress * 100)}%`;
  }

  if (snap.phase === 'playing' || snap.phase === 'paused') {
    els.hudScore.textContent = snap.score.toLocaleString();
    els.hudDist.textContent = String(snap.distance);
    els.hudSpeed.textContent = String(snap.speedKmh);
    els.hudCoins.textContent = String(snap.coins);

    if (snap.coins > prevCoins) {
      pulseEl(els.coinPill, 'pop');
      pulseEl(els.scoreCard, 'pop');
    }
    prevCoins = snap.coins;

    for (const p of snap.popups) {
      spawnPopup(p);
      if (p.kind === 'bell' || p.kind === 'boost') pulseEl(els.scoreCard, 'pop');
    }

    const pct = Math.round(snap.teacherDanger * 100);
    els.hudDangerFill.style.width = `${Math.max(10, pct)}%`;
    if (pct > 62) {
      els.hudDangerFill.style.background = 'linear-gradient(90deg, #f97316, #ef4444)';
      els.hudDangerFill.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.85)';
    } else if (pct > 30) {
      els.hudDangerFill.style.background = 'linear-gradient(90deg, #facc15, #f97316)';
      els.hudDangerFill.style.boxShadow = '0 0 8px rgba(245, 158, 11, 0.7)';
    } else {
      els.hudDangerFill.style.background = 'linear-gradient(90deg, #4ade80, #16a34a)';
      els.hudDangerFill.style.boxShadow = '0 0 8px rgba(34, 197, 94, 0.65)';
    }

    // Co-op mode HUD chips & dimmed controls
    const touchBtns: Record<ControlAction, HTMLElement> = {
      left: els.touchLeft,
      right: els.touchRight,
      jump: els.touchUp,
      slide: els.touchDown,
    };
    (['left', 'right', 'jump', 'slide'] as const).forEach((act) => {
      const dim =
        (snap.mode === 'guide' && snap.guideRole === 'guide') ||
        (snap.mode === 'play_part' && snap.playPartSub === 'play_assign' && !snap.myAssignedControls.includes(act)) ||
        (snap.mode === 'play_part' && snap.playPartSub === 'one_tap' && !snap.isMyTurn);
      touchBtns[act].classList.toggle('dimmed', dim);
    });

    if (snap.mode === 'solo') {
      els.hudModeBar.classList.add('hidden');
    } else {
      els.hudModeBar.classList.remove('hidden');
      if (snap.mode === 'play_together') {
        els.hudModeBar.innerHTML = `<span class="mode-pill ${snap.selfAlive ? 'turn-me' : 'turn-wait'}">${snap.selfAlive ? 'YOU: RUNNING' : 'SPECTATING'}</span><span class="mode-pill">${snap.partnerName}: ${snap.partnerAlive ? 'ALIVE' : 'OUT'}</span>`;
      } else if (snap.mode === 'guide') {
        if (snap.guideRole === 'controller') {
          els.hudModeBar.innerHTML = `<span class="mode-pill blind">P1 CONTROLLER — LISTEN TO GUIDE</span>`;
        } else {
          const hideBadge = snap.guideHidden
            ? `<span class="mode-pill turn-wait">P1 HIDDEN${snap.guideHiddenCountdown > 0 ? ` (${snap.guideHiddenCountdown}s)` : ''}</span>`
            : `<span class="mode-pill turn-me">P1 VISIBLE</span>`;
          els.hudModeBar.innerHTML = `<span class="mode-pill blind">P2 GUIDE (NO CONTROLS)</span>${hideBadge}`;
        }
      } else {
        if (snap.playPartSub === 'one_tap') {
          els.hudModeBar.innerHTML = `<span class="mode-pill ${snap.isMyTurn ? 'turn-me' : 'turn-wait'}">${snap.isMyTurn ? 'YOUR TURN' : 'PARTNER TURN'}</span><span class="mode-pill">Turn #${snap.turnCount + 1}</span>`;
        } else {
          els.hudModeBar.innerHTML = `<span class="mode-pill blind">YOUR KEYS: ${snap.myAssignedControls.map((k) => k.toUpperCase()).join(' + ')}</span>`;
        }
      }
      if (snap.syncLagging) {
        els.hudModeBar.innerHTML += `<span class="mode-pill turn-wait">RE-SYNCING...</span>`;
      }
    }

    if (snap.countdownText) {
      els.hudCountdown.classList.remove('hidden');
      els.hudCountdown.classList.toggle('syncing', snap.countdownText === 'SYNCING...');
      els.hudCountdown.textContent = snap.countdownText;
    } else {
      els.hudCountdown.classList.add('hidden');
    }

    if (snap.toastText) {
      els.hudToast.classList.remove('hidden', 'boost', 'bonus', 'warn');
      if (snap.toastKind !== 'none') els.hudToast.classList.add(snap.toastKind);
      els.hudToast.textContent = snap.toastText;
    } else {
      els.hudToast.classList.add('hidden');
    }
  } else {
    prevCoins = snap.coins;
  }

  if (snap.phase === 'caught') {
    els.caughtTitle.textContent = snap.catchReason === 'crash' ? 'टक्कर हो गई!' : 'पकड़े गए!';
    els.caughtSub.textContent =
      snap.mode === 'solo'
        ? 'टीचर बाइक लेकर पहुँच गए — अगली बार और तेज़ भागना!'
        : `Team Run खत्म! +${snap.coins} coins added to your wallet.`;
    els.overScore.textContent = snap.score.toLocaleString();
    els.overBest.textContent = snap.bestScore.toLocaleString();
    els.overDist.textContent = `${snap.distance}m`;
    els.overCoins.textContent = `+${snap.coins}`;
  }
}

const engine = new GameEngine(els.mount, renderHud, (earned) => {
  profile.walletCoins += earned;
  saveProfile(profile);
  syncWalletUi();
});
engine.applyLoadout(profile.loadout);
engine.attachNet(net);
syncWalletUi();

// ---------------- STORE / WARDROBE ----------------
function getCategoryItems(cat: CatalogCategory): readonly BaseCatalogItem[] {
  if (cat === 'maps') return MAP_THEMES;
  if (cat === 'students') return STUDENT_SKINS;
  if (cat === 'cycles') return CYCLE_SKINS;
  if (cat === 'teachers') return TEACHER_SKINS;
  return BIKE_SKINS;
}

function getEquippedId(cat: CatalogCategory): string {
  if (cat === 'maps') return profile.loadout.mapId;
  if (cat === 'students') return profile.loadout.studentId;
  if (cat === 'cycles') return profile.loadout.cycleId;
  if (cat === 'teachers') return profile.loadout.teacherId;
  return profile.loadout.bikeId;
}

function setEquippedId(cat: CatalogCategory, id: string): void {
  if (cat === 'maps') profile.loadout.mapId = id;
  else if (cat === 'students') profile.loadout.studentId = id;
  else if (cat === 'cycles') profile.loadout.cycleId = id;
  else if (cat === 'teachers') profile.loadout.teacherId = id;
  else profile.loadout.bikeId = id;
  saveProfile(profile);
  engine.applyLoadout(profile.loadout);
}

function renderStoreGrid(): void {
  const items = getCategoryItems(activeStoreCat);
  const equippedId = getEquippedId(activeStoreCat);
  els.storeGrid.innerHTML = '';

  for (const item of items) {
    const owned = profile.ownedIds.includes(item.id);
    const equipped = equippedId === item.id;
    const card = document.createElement('div');
    card.className = `item-card ${equipped ? 'equipped' : ''}`;

    let btnClass = 'equip';
    let btnLabel = 'Equip';
    if (equipped) {
      btnClass = 'equipped';
      btnLabel = 'Equipped ✓';
    } else if (!owned && item.tier === 'coins') {
      btnClass = 'coins';
      btnLabel = `Unlock · ${item.coinPrice} Coins`;
    } else if (!owned && item.tier === 'iap') {
      btnClass = 'iap';
      btnLabel = `₹${item.iapPriceInr} (Preview)`;
    }

    card.innerHTML = `
      <div class="item-swatch" style="background:linear-gradient(135deg,${item.swatchA},${item.swatchB})"></div>
      <div class="item-name">${item.name}</div>
      <div class="item-sub">${item.subtitle}</div>
      <button class="item-action ${btnClass}" type="button">${btnLabel}</button>
    `;

    card.addEventListener('click', () => {
      engine.previewItem(activeStoreCat, item.id);
      if (owned) {
        setEquippedId(activeStoreCat, item.id);
        renderStoreGrid();
        return;
      }
      if (item.tier === 'coins') {
        const price = item.coinPrice ?? 0;
        if (profile.walletCoins >= price) {
          profile.walletCoins -= price;
          profile.ownedIds.push(item.id);
          setEquippedId(activeStoreCat, item.id);
          syncWalletUi();
          renderStoreGrid();
        } else {
          alert(`Need ${price} coins! Play Solo or Partners to earn more coins.`);
        }
        return;
      }
      pendingIapItem = item;
      els.iapTitle.textContent = item.name;
      els.iapPrice.textContent = `₹${item.iapPriceInr} (Launch IAP Price)`;
      els.screenIap.classList.remove('hidden');
    });

    els.storeGrid.appendChild(card);
  }
}

document.getElementById('btn-open-store')!.addEventListener('click', () => {
  renderStoreGrid();
  els.screenStore.classList.remove('hidden');
});
document.getElementById('btn-close-store')!.addEventListener('click', () => {
  els.screenStore.classList.add('hidden');
  engine.applyLoadout(profile.loadout);
});
document.getElementById('store-tabs')!.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cat]');
  if (!btn) return;
  activeStoreCat = btn.dataset.cat as CatalogCategory;
  document.querySelectorAll('#store-tabs .tab-pill').forEach((b) => b.classList.toggle('active', b === btn));
  renderStoreGrid();
});
document.getElementById('btn-iap-unlock-demo')!.addEventListener('click', () => {
  if (pendingIapItem && !profile.ownedIds.includes(pendingIapItem.id)) {
    profile.ownedIds.push(pendingIapItem.id);
    setEquippedId(activeStoreCat, pendingIapItem.id);
    renderStoreGrid();
  }
  pendingIapItem = null;
  els.screenIap.classList.add('hidden');
});
document.getElementById('btn-iap-cancel')!.addEventListener('click', () => {
  pendingIapItem = null;
  els.screenIap.classList.add('hidden');
  engine.applyLoadout(profile.loadout);
});

// ---------------- PARTNERS LOBBY & WEBRTC ----------------
function refreshLobbyUi(): void {
  const isGuide = lobbyState.mode === 'guide';
  const isPart = lobbyState.mode === 'play_part';

  els.optsSpeedRow.classList.toggle('hidden', isGuide);
  els.optsGuide.classList.toggle('hidden', !isGuide);
  els.optsPlayPart.classList.toggle('hidden', !isPart);
  els.assignMatrixWrap.classList.toggle('hidden', !(isPart && lobbyState.playPartSub === 'play_assign'));

  const rules: Record<GuideDifficulty, string> = {
    easy: 'Easy: P1 sees feet + 3 crystals. P2 always sees P1.',
    medium: 'Medium: P1 sees black screen + 3 crystals. P1 hides 5s every 11s for P2.',
    hard: 'Hard: P1 pure black (no crystals!). P1 visible only first 5s for P2.',
  };
  els.guideRuleDesc.textContent = rules[lobbyState.guideDifficulty];

  // Update 2-2 assign matrix buttons
  document.querySelectorAll<HTMLButtonElement>('#assign-grid .assign-chip').forEach((btn) => {
    const act = btn.dataset.act as ControlAction;
    const isHostKey = lobbyState.hostControls.includes(act);
    btn.classList.toggle('host', isHostKey);
    btn.classList.toggle('guest', !isHostKey);
    btn.innerHTML = `${act.toUpperCase()}<br><small>${isHostKey ? 'Host' : 'Guest'}</small>`;
  });

  const turnDetails = document.getElementById('turn-config-details');
  if (turnDetails) turnDetails.classList.toggle('hidden', !net.natBlocked);

  if (net.partnerConnected) {
    els.btnStartMatch.disabled = !net.isHost;
    els.btnStartMatch.textContent = net.isHost ? 'START MATCH' : 'Connected! Waiting for Host...';
  } else if (net.status === 'connecting') {
    els.btnStartMatch.disabled = true;
    els.btnStartMatch.textContent = 'Connecting...';
  } else if (net.status === 'error') {
    els.btnStartMatch.disabled = true;
    els.btnStartMatch.textContent = 'Connection Issue — See Status Above';
  } else {
    els.btnStartMatch.disabled = true;
    els.btnStartMatch.textContent = 'Waiting for Partner...';
  }
}

function buildLobbyConfig(): Omit<PartnersMatchConfig, 'isHost'> {
  return {
    mode: lobbyState.mode,
    speedDifficulty: lobbyState.speedDifficulty,
    guideDifficulty: lobbyState.guideDifficulty,
    playPartSub: lobbyState.playPartSub,
    hostControls: [...lobbyState.hostControls],
    guestControls: [...lobbyState.guestControls],
    hostGuideRole: lobbyState.hostGuideRole,
    mapId: profile.loadout.mapId,
    seed: (Date.now() & 0x7fffffff) || 777,
  };
}

function broadcastConfig(): void {
  if (net.isHost && net.partnerConnected) {
    net.send({ type: 'lobby_config', config: buildLobbyConfig() });
  }
}

net.onStatusChange = (status, text) => {
  els.lobbyNetStatus.textContent = text;
  els.lobbyNetStatus.className = `status-line ${status === 'connected' ? 'connected' : status === 'error' ? 'error' : ''}`;
  if (status === 'connected') {
    net.send({
      type: 'player_name',
      name: els.inputName.value.trim() || 'Partner',
      studentId: profile.loadout.studentId,
      cycleId: profile.loadout.cycleId,
    });
    if (net.isHost) broadcastConfig();
  }
  refreshLobbyUi();
};

net.onVoiceChange = (v: VoiceState) => {
  els.btnLobbyVoice.classList.toggle('hidden', v.enabled);
  els.btnLobbyMicMute.classList.toggle('hidden', !v.enabled);
  els.btnLobbyMicMute.innerHTML = v.muted ? `${ICONS.micOff} Unmute` : `${ICONS.mic} Mute`;
  els.dotSelfVoice.className = `voice-dot ${v.selfSpeaking ? 'speaking' : v.enabled && !v.muted ? 'live' : ''}`;
  els.dotPartnerVoice.className = `voice-dot ${v.partnerSpeaking ? 'speaking' : v.partnerConnected ? 'live' : ''}`;
  els.lobbyVoiceStatus.className = `status-line ${v.error ? 'error' : v.partnerConnected ? 'connected' : ''}`;
  els.lobbyVoiceStatus.textContent = v.error
    ? v.error
    : v.partnerConnected
      ? 'Live voice connected!'
      : v.enabled
        ? 'Mic active — waiting for partner audio.'
        : 'Voice off — tap Enable Mic so you can guide & coordinate!';
  els.btnMicHud.innerHTML = v.muted ? ICONS.micOff : ICONS.mic;
};

net.onMessage = (msg) => {
  if (msg.type === 'player_name') {
    engine.setPartnerAppearance(msg.name, msg.studentId, msg.cycleId);
  } else if (msg.type === 'lobby_config') {
    lobbyState.mode = msg.config.mode;
    lobbyState.speedDifficulty = msg.config.speedDifficulty;
    lobbyState.guideDifficulty = msg.config.guideDifficulty;
    lobbyState.playPartSub = msg.config.playPartSub;
    lobbyState.hostControls = [...msg.config.hostControls];
    lobbyState.guestControls = [...msg.config.guestControls];
    lobbyState.hostGuideRole = msg.config.hostGuideRole;
    refreshLobbyUi();
  } else if (msg.type === 'start_match') {
    els.screenPartners.classList.add('hidden');
    engine.startPartnersMatch({ ...msg.config, isHost: false }, true);
  } else if (msg.type === 'rematch') {
    els.screenPartners.classList.remove('hidden');
    engine.returnToTitle();
  } else {
    engine.handleNetMessage(msg);
  }
};

document.getElementById('btn-open-partners')!.addEventListener('click', () => {
  refreshLobbyUi();
  els.screenPartners.classList.remove('hidden');
});
document.getElementById('btn-close-partners')!.addEventListener('click', () => {
  els.screenPartners.classList.add('hidden');
});
document.getElementById('btn-host-room')!.addEventListener('click', async () => {
  els.roomCodeRow.classList.remove('hidden');
  els.lobbyRoomCode.textContent = '......';
  const code = await net.hostRoom();
  els.lobbyRoomCode.textContent = code;
});
document.getElementById('btn-join-room')!.addEventListener('click', () => {
  void net.joinRoom(els.inputJoinCode.value);
});
document.getElementById('btn-copy-invite')!.addEventListener('click', async () => {
  const url = `${window.location.origin}${window.location.pathname}?room=${net.roomCode}&r=${net.brokerIndex}`;
  try {
    await navigator.clipboard.writeText(url);
    els.lobbyNetStatus.textContent = `Invite link copied! Share room ${net.roomCode} & keep this tab open.`;
  } catch {
    els.lobbyNetStatus.textContent = `Share room code: ${net.roomCode} (or copy URL bar).`;
  }
});
document.getElementById('btn-share-invite')!.addEventListener('click', async () => {
  const url = `${window.location.origin}${window.location.pathname}?room=${net.roomCode}&r=${net.brokerIndex}`;
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Chalk & Chase — Join My Room!',
        text: `Aaja Chalk & Chase khelte hain! Room Code: ${net.roomCode}`,
        url,
      });
      return;
    } catch {
      // user cancelled or unsupported fallback
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    els.lobbyNetStatus.textContent = `Link copied! Paste in WhatsApp. Keep this tab open!`;
  } catch {
    els.lobbyNetStatus.textContent = `Share room code: ${net.roomCode}`;
  }
});
document.getElementById('btn-save-turn')!.addEventListener('click', async () => {
  const input = document.getElementById('input-turn-url') as HTMLInputElement;
  els.lobbyVoiceStatus.textContent = 'Testing TURN URL for 4G/5G voice...';
  const ok = await net.setTurnApiUrl(input.value);
  els.lobbyVoiceStatus.textContent = ok
    ? 'TURN saved for voice! Re-create or re-join room to apply.'
    : 'Invalid TURN API URL — check link and try again.';
  els.lobbyVoiceStatus.className = `status-line ${ok ? 'connected' : 'error'}`;
});
els.btnLobbyVoice.addEventListener('click', () => void net.enableVoice());
els.btnLobbyMicMute.addEventListener('click', () => net.toggleMicMute());
els.btnMicHud.addEventListener('click', () => net.toggleMicMute());

document.getElementById('lobby-mode-tabs')!.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]');
  if (!btn) return;
  lobbyState.mode = btn.dataset.mode as Exclude<GameMode, 'solo'>;
  document.querySelectorAll('#lobby-mode-tabs .tab-pill').forEach((b) => b.classList.toggle('active', b === btn));
  refreshLobbyUi();
  broadcastConfig();
});
els.optsSpeedRow.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-spd]');
  if (!btn) return;
  lobbyState.speedDifficulty = btn.dataset.spd as SpeedDifficulty;
  els.optsSpeedRow.querySelectorAll('.tab-pill').forEach((b) => b.classList.toggle('active', b === btn));
  broadcastConfig();
});
els.optsGuide.addEventListener('click', (e) => {
  const db = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-gdiff]');
  if (db) {
    lobbyState.guideDifficulty = db.dataset.gdiff as GuideDifficulty;
    els.optsGuide.querySelectorAll('[data-gdiff]').forEach((b) => b.classList.toggle('active', b === db));
  }
  const rb = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-grole]');
  if (rb) {
    lobbyState.hostGuideRole = rb.dataset.grole as GuideRole;
    els.optsGuide.querySelectorAll('[data-grole]').forEach((b) => b.classList.toggle('active', b === rb));
  }
  refreshLobbyUi();
  broadcastConfig();
});
els.optsPlayPart.addEventListener('click', (e) => {
  const sb = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-psub]');
  if (sb) {
    lobbyState.playPartSub = sb.dataset.psub as PlayPartSub;
    els.optsPlayPart.querySelectorAll('[data-psub]').forEach((b) => b.classList.toggle('active', b === sb));
    refreshLobbyUi();
    broadcastConfig();
  }
});
document.getElementById('assign-grid')!.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act as ControlAction;
  const all: ControlAction[] = ['left', 'right', 'jump', 'slide'];
  if (lobbyState.hostControls.includes(act)) {
    const swapOut = lobbyState.guestControls[0];
    lobbyState.hostControls = lobbyState.hostControls.filter((k) => k !== act).concat(swapOut);
  } else {
    const swapOut = lobbyState.hostControls[0];
    lobbyState.hostControls = lobbyState.hostControls.filter((k) => k !== swapOut).concat(act);
  }
  lobbyState.guestControls = all.filter((k) => !lobbyState.hostControls.includes(k));
  refreshLobbyUi();
  broadcastConfig();
});
document.getElementById('btn-assign-random')!.addEventListener('click', () => {
  const shuffled: ControlAction[] = ['left', 'right', 'jump', 'slide'].sort(() => Math.random() - 0.5) as ControlAction[];
  lobbyState.hostControls = shuffled.slice(0, 2);
  lobbyState.guestControls = shuffled.slice(2, 4);
  refreshLobbyUi();
  broadcastConfig();
});
els.btnStartMatch.addEventListener('click', () => {
  if (!net.isHost || !net.partnerConnected) return;
  const cfg = buildLobbyConfig();
  els.screenPartners.classList.add('hidden');
  engine.startPartnersMatch({ ...cfg, isHost: true }, true);
  net.send({ type: 'start_match', config: cfg });
});
document.getElementById('btn-test-mode-local')!.addEventListener('click', () => {
  const cfg = buildLobbyConfig();
  els.screenPartners.classList.add('hidden');
  engine.startPartnersMatch({ ...cfg, isHost: true });
});

// ---------------- CORE GAME BUTTONS ----------------
document.getElementById('btn-play-main')!.addEventListener('click', () => {
  engine.startGame(els.chkIntro.checked);
});
document.getElementById('btn-skip-intro')!.addEventListener('click', () => engine.skipCutscene());
els.btnPause.addEventListener('click', () => engine.togglePause());
document.getElementById('btn-resume')!.addEventListener('click', () => engine.togglePause());
document.getElementById('btn-restart-pause')!.addEventListener('click', () => engine.startGame(false));
document.getElementById('btn-menu-pause')!.addEventListener('click', () => engine.returnToTitle());
document.getElementById('btn-retry')!.addEventListener('click', () => {
  if (lastHudMode === 'solo') engine.startGame(false);
  else {
    net.send({ type: 'rematch' });
    engine.returnToTitle();
    els.screenPartners.classList.remove('hidden');
  }
});
document.getElementById('btn-retry-intro')!.addEventListener('click', () => engine.startGame(true));
document.getElementById('btn-menu-over')!.addEventListener('click', () => engine.returnToTitle());
els.btnMuteTitle.addEventListener('click', () => engine.toggleMute());
els.btnMuteHud.addEventListener('click', () => engine.toggleMute());

els.touchLeft.addEventListener('pointerdown', () => engine.triggerAction('left'));
els.touchRight.addEventListener('pointerdown', () => engine.triggerAction('right'));
els.touchUp.addEventListener('pointerdown', () => engine.triggerAction('jump'));
els.touchDown.addEventListener('pointerdown', () => engine.triggerAction('slide'));

// ---------------- AUTO-JOIN INVITE LINK + PWA INSTALL ----------------
const urlParams = new URLSearchParams(window.location.search);
const urlRoom = urlParams.get('room');
const rawBroker = urlParams.get('r');
const brokerHint = rawBroker !== null && /^\d+$/.test(rawBroker) ? Number(rawBroker) : undefined;
if (urlRoom) {
  const cleanRoom = urlRoom.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanRoom.length >= 4) {
    els.inputJoinCode.value = cleanRoom;
    refreshLobbyUi();
    els.screenPartners.classList.remove('hidden');
    els.lobbyNetStatus.textContent = `Invite link detected — auto-joining room ${cleanRoom}...`;
    window.setTimeout(() => {
      void net.joinRoom(cleanRoom, brokerHint);
    }, 350);
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}
let deferredPrompt: BeforeInstallPromptEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e as BeforeInstallPromptEvent;
  els.btnInstallPwa.classList.remove('hidden');
});
els.btnInstallPwa.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  await deferredPrompt.prompt();
  deferredPrompt = null;
  els.btnInstallPwa.classList.add('hidden');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

(window as unknown as { __chalkAndChase?: GameEngine }).__chalkAndChase = engine;
