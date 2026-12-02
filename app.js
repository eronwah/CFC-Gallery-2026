/* =========================================================
   Couples for Christ - Nueva Ecija · Mission Core · Christmas Party 2026
   Vanilla JS · no dependencies · mobile-first
   Features:
   - 3-Line Title Hierarchy ("Couples for Christ - Nueva Ecija" / "Mission Core" / "Christmas Party 2026")
   - 3–5s Modern Circular Orbital Ring Preloader
   - Guest List Login verified against Google Sheets 'Guests' tab
   - Always-open Instagram-style Bottom-Sheet Comments Modal (even at 0 comments)
   - 1-Tap Quick Emoji Reaction Bar (❤️ 😂 👍 🔥 💯 👏 🙌 🎄 💙) that posts immediately
   - Per-comment Heart reaction (+1/-1 count) & Reply ("Replying to Name", pre-fills @Name)
   - '@' Mention searchable autocomplete & '#' Hashtag autocomplete + hashtag feed filtering
   - Notifications Bell (🔔) in topbar for @mentions, replies, and comments on your posts
   - Single-post swipeable carousels (2–10 photos) & IndexedDB background upload queue
   ========================================================= */
(function () {
  'use strict';

  /* ============================== CONFIG ============================== */
  const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbwqb_LibN1oINwf_uIjMWychlN2NULLf5lj4DIZlfJ2pzIxsP6J5ukeb-jbUDwP_ERZ/exec',

    TITLE_MAIN: 'Couples for Christ - Nueva Ecija',
    TITLE_CHAPTER: 'Mission Core',
    TITLE_EVENT: 'Christmas Party 2026',
    DATE: 'December 5, 2026',

    QUICK_EMOJIS: ['❤️', '😂', '👍', '🔥', '💯', '👏', '🙌', '🎄', '💙'],
    DEFAULT_HASHTAGS: [
      '#CFCChristmas2026',
      '#CFCNuevaEcija',
      '#MissionCore',
      '#CFCFamily',
      '#MerryChristmas',
      '#ChristInUs',
      '#Fellowship'
    ],

    PRELOAD_MS: 3500,         // 3.5s circular loading screen
    PAGE_SIZE: 10,            // posts per page ("Load More Memories")
    POLL_MS: 20000,           // live sync interval
    MAX_BATCH: 10,            // max photos in 1 single carousel post (Gallery)
    MAX_WIDTH: 1280,          // mobile-data friendly resize (~120-160 KB per photo)
    MAX_HEIGHT: 1600,         // safety cap for vertical portraits
    JPEG_QUALITY: 0.72,       // crisp on phone screens, ~3x smaller on 3G/LTE
    PREVIEW_COMMENTS: 5,      // max 5 comments shown inline on the post; >5 or 💬 opens modal
    ADMIN_TAPS: 5,
    ADMIN_TAP_WINDOW: 2000
  };

  const params = new URLSearchParams(location.search);
  const MOCK = !CONFIG.API_URL || params.get('mock') === '1';

  const K = {
    guest: 'cfc_guest_v1',
    directory: 'cfc_guests_tab_dir_v1',
    likesByGuest: 'cfc_likes_by_guest_v2',
    commentLikesByGuest: 'cfc_comment_likes_by_guest_v2',
    commentLikeCounts: 'cfc_comment_like_counts_v1',
    notifsRead: 'cfc_notifs_read_v1',
    entered: 'cfc_entered_v1',
    admin: 'cfc_admin_v1',
    demoNote: 'cfc_demo_note_v1'
  };

  // Demo-only guest list used ONLY when CONFIG.API_URL is blank (local preview / ?mock=1).
  // In live mode, @mentions and login come strictly from your CFC Google Sheet 'Guests' tab.
  const DEMO_GUESTS_SEED = [
    { firstName: 'Juan', lastName: 'Dela Cruz', nickname: 'Bro. Juan' },
    { firstName: 'Maria', lastName: 'Santos', nickname: '' },
    { firstName: 'Pedro', lastName: 'Reyes', nickname: '' },
    { firstName: 'Ana', lastName: 'Garcia', nickname: 'Sis. Ana' },
    { firstName: 'Jose', lastName: 'Mendoza', nickname: '' },
    { firstName: 'Rosa', lastName: 'Villanueva', nickname: '' },
    { firstName: 'Mark', lastName: 'Bautista', nickname: '' },
    { firstName: 'Grace', lastName: 'Aquino', nickname: '' },
    { firstName: 'Paolo', lastName: 'Ramos', nickname: '' }
  ];

  /* ============================== DOM HELPERS ============================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const kid of kids.flat(3)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const ICONS = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    burst: '<svg class="burst" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.6A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.9c0 6-7.5 10.6-7.5 10.6z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z"/></svg>',
    chevLeft: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    chevRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
  };
  function icon(name) {
    const t = document.createElement('template');
    t.innerHTML = ICONS[name];
    return t.content.firstChild;
  }

  const el = {
    loader: $('#loadingView'),
    loaderCircle: $('#loaderProgressCircle'),
    loaderStatus: $('#loaderStatusText'),
    login: $('#loginView'),
    loginForm: $('#loginForm'),
    loginFirst: $('#loginFirstName'),
    loginLast: $('#loginLastName'),
    loginNick: $('#loginNickname'),
    loginError: $('#loginError'),
    loginBtn: $('#loginSubmitBtn'),
    welcome: $('#welcomeView'),
    welcomeGreeting: $('#welcomeGreeting'),
    enter: $('#enterBtn'),
    feed: $('#feedView'),
    title: $('#galleryTitle'),
    loggedInRow: $('#loggedInRow'),
    loggedInPill: $('#loggedInPill'),
    loggedInName: $('#loggedInName'),
    notifBtn: $('#notifBtn'),
    notifBadge: $('#notifBadge'),
    info: $('#infoBtn'),
    logout: $('#logoutBtn'),
    adminBanner: $('#adminBanner'),
    adminExit: $('#adminExit'),
    camera: $('#cameraBtn'),
    upload: $('#uploadBtn'),
    cameraInput: $('#cameraInput'),
    galleryInput: $('#galleryInput'),
    filters: $('#filters'),
    guestChip: $('#guestChip'),
    hashtagChip: $('#hashtagChip'),
    posts: $('#posts'),
    status: $('#feedStatus'),
    loadMore: $('#loadMoreBtn'),
    feedEnd: $('#feedEnd'),
    newPill: $('#newPill'),
    modalRoot: $('#modalRoot'),
    toasts: $('#toasts')
  };

  /* ============================== STORAGE ============================== */
  function safeArea(name) {
    try {
      const a = window[name];
      a.setItem('__cfc', '1');
      a.removeItem('__cfc');
      return a;
    } catch (e) {
      const m = new Map();
      return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
    }
  }
  function makeStore(area) {
    return {
      get(k, d) { try { const v = area.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { area.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
      del(k) { try { area.removeItem(k); } catch (e) { /* noop */ } }
    };
  }
  const LS = makeStore(safeArea('localStorage'));
  const SS = makeStore(safeArea('sessionStorage'));

  // Per-guest likes map: { [norm(guestDisplayName)]: [postId1, postId2, ...] }
  const likesByGuestMap = LS.get(K.likesByGuest, {});
  const saveLikesByGuest = () => LS.set(K.likesByGuest, likesByGuestMap);

  const commentLikesByGuestMap = LS.get(K.commentLikesByGuest, {});
  const saveCommentLikesByGuest = () => LS.set(K.commentLikesByGuest, commentLikesByGuestMap);

  const localCommentCounts = LS.get(K.commentLikeCounts, {});
  const saveLocalCommentCounts = () => LS.set(K.commentLikeCounts, localCommentCounts);

  const readNotifIds = new Set(LS.get(K.notifsRead, []));
  const saveReadNotifs = () => LS.set(K.notifsRead, Array.from(readNotifIds).slice(-2000));

  function currentGuestKey() {
    const g = LS.get(K.guest, null);
    if (!g) return '';
    const name = g.nickname || g.displayName || ((g.firstName || '') + ' ' + (g.lastName || '')).trim();
    return norm(name);
  }

  function currentGuestCandidateKeys() {
    const g = LS.get(K.guest, null);
    if (!g) return [];
    return [g.displayName, g.nickname, g.fullName, ((g.firstName || '') + ' ' + (g.lastName || '')).trim()]
      .map(norm)
      .filter(Boolean);
  }

  function isPostLikedByCurrentGuest(p) {
    const gKey = currentGuestKey();
    if (!gKey || !p) return false;
    const candidates = currentGuestCandidateKeys();
    if (Array.isArray(p.likedBy) && p.likedBy.some(n => candidates.includes(norm(n)))) {
      return true;
    }
    const arr = likesByGuestMap[gKey] || [];
    return arr.includes(p.id);
  }

  function setPostLikedForCurrentGuest(p, on) {
    const gKey = currentGuestKey();
    const gName = Identity.name;
    if (!gKey || !p) return;
    const arr = new Set(likesByGuestMap[gKey] || []);
    if (on) arr.add(p.id); else arr.delete(p.id);
    likesByGuestMap[gKey] = Array.from(arr).slice(-2000);
    saveLikesByGuest();

    const candidates = currentGuestCandidateKeys();
    const curList = Array.isArray(p.likedBy) ? p.likedBy.filter(n => !candidates.includes(norm(n))) : [];
    if (on && gName) curList.push(gName);
    p.likedBy = curList;
  }

  function isCommentLikedByCurrentGuest(c) {
    const gKey = currentGuestKey();
    if (!gKey || !c) return false;
    const candidates = currentGuestCandidateKeys();
    if (Array.isArray(c.likedBy) && c.likedBy.some(n => candidates.includes(norm(n)))) {
      return true;
    }
    const arr = commentLikesByGuestMap[gKey] || [];
    return arr.includes(c.id);
  }

  function setCommentLikedForCurrentGuest(c, on) {
    const gKey = currentGuestKey();
    const gName = Identity.name;
    if (!gKey || !c) return;
    const arr = new Set(commentLikesByGuestMap[gKey] || []);
    if (on) arr.add(c.id); else arr.delete(c.id);
    commentLikesByGuestMap[gKey] = Array.from(arr).slice(-3000);
    saveCommentLikesByGuest();

    const candidates = currentGuestCandidateKeys();
    const curList = Array.isArray(c.likedBy) ? c.likedBy.filter(n => !candidates.includes(norm(n))) : [];
    if (on && gName) curList.push(gName);
    c.likedBy = curList;
  }

  function refreshAllLikeButtonsForGuest() {
    state.posts.forEach(entry => {
      updateLikeUI(entry);
      renderComments(entry);
    });
  }

  /* ============================== UTILITIES ============================== */
  const norm = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const cleanText = (s, max) => String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const genClientId = () => 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function safeUrl(u) {
    u = String(u || '');
    return /^(https:\/\/|data:image\/|blob:)/i.test(u) ? u : '';
  }
  const thumbUrl = id => 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1600';

  function normalizePostMedia(p) {
    let urls = Array.isArray(p.urls) && p.urls.length ? p.urls.slice() : [];
    if (!urls.length && p.url) {
      urls = String(p.url).split(/[\r\n|]+/).map(s => s.trim()).filter(Boolean);
    }
    let fileIds = Array.isArray(p.fileIds) && p.fileIds.length ? p.fileIds.slice() : [];
    if (!fileIds.length && p.fileId) {
      fileIds = String(p.fileId).split(/[\r\n|]+/).map(s => s.trim()).filter(Boolean);
    }
    p.urls = urls;
    p.fileIds = fileIds;
    p.url = urls[0] || '';
    p.fileId = fileIds[0] || '';
    p.likedBy = Array.isArray(p.likedBy) ? p.likedBy.slice() : [];
    p.likes = Math.max(p.likedBy.length, Number(p.likes) || 0);
    (p.comments || []).forEach(c => {
      c.likedBy = Array.isArray(c.likedBy) ? c.likedBy.slice() : [];
      const serverLikes = Number(c.likes) || 0;
      const localLikes = Number(localCommentCounts[c.id]) || 0;
      c.likes = Math.max(c.likedBy.length, serverLikes, localLikes, isCommentLikedByCurrentGuest(c) ? 1 : 0);
    });
    return p;
  }

  const AVATAR_COLORS = ['#0EA5E9', '#0284C7', '#38BDF8', '#0369A1', '#06B6D4', '#2563EB'];
  function avatar(name, cls) {
    let hsh = 0;
    for (const ch of String(name)) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    const a = h('span', { class: 'avatar' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', text: (String(name).trim()[0] || '?') });
    a.style.background = AVATAR_COLORS[hsh % AVATAR_COLORS.length];
    return a;
  }

  function relTime(ts) {
    const now = Date.now() + state.skew;
    const s = Math.max(0, (now - ts) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 7 * 86400) return Math.round(s / 86400) + 'd ago';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  /* ============================== TOASTS ============================== */
  function toast(msg, type) {
    const t = h('div', { class: 'toast' + (type === 'error' ? ' error' : ''), text: msg });
    el.toasts.append(t);
    while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 260);
    }, type === 'error' ? 4200 : 2800);
  }

  /* ============================== MODALS (no native dialogs) ============================== */
  const Modal = {
    open({ content, label, sheetClass = '', dismissible = true }) {
      const prev = document.activeElement;
      const sheet = h('div', { class: 'sheet' + (sheetClass ? ' ' + sheetClass : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': label || 'Dialog' }, content);
      const wrap = h('div', { class: 'modal' }, sheet);
      let resolve;
      let closed = false;
      const api = {
        el: sheet,
        dismissible,
        result: new Promise(r => { resolve = r; }),
        close(value) {
          if (closed) return;
          closed = true;
          document.removeEventListener('keydown', onKey, true);
          wrap.classList.add('closing');
          setTimeout(() => {
            wrap.remove();
            if (!el.modalRoot.children.length) document.documentElement.classList.remove('no-scroll');
          }, 190);
          try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch (e) { /* noop */ }
          resolve(value === undefined ? null : value);
        }
      };
      function onKey(e) {
        if (e.key === 'Escape' && api.dismissible) { e.preventDefault(); api.close(null); }
        if (e.key === 'Tab') {
          const f = $$('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', sheet);
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      wrap.addEventListener('click', e => { if (e.target === wrap && api.dismissible) api.close(null); });
      document.addEventListener('keydown', onKey, true);
      el.modalRoot.append(wrap);
      document.documentElement.classList.add('no-scroll');
      requestAnimationFrame(() => {
        const f = sheet.querySelector('[data-autofocus]') || sheet.querySelector('.btn-primary');
        if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      });
      return api;
    },

    confirm({ title, message, okText = 'OK', cancelText = 'Cancel', danger = false }) {
      const m = Modal.open({
        label: title,
        content: [
          h('h2', { text: title }),
          message ? h('p', { class: 'sub', text: message }) : null,
          h('div', { class: 'modal-actions' },
            h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: cancelText, onclick: () => m.close(false) }),
            h('button', { class: 'btn btn-lg ' + (danger ? 'btn-danger' : 'btn-primary'), type: 'button', text: okText, onclick: () => m.close(true) }))
        ]
      });
      return m.result.then(Boolean);
    }
  };

  /* ============================== GUEST IDENTITY ============================== */
  const Identity = {
    get guest() { return LS.get(K.guest, null); },
    get name() {
      const g = this.guest;
      if (!g) return '';
      return g.nickname || g.displayName || ((g.firstName || '') + ' ' + (g.lastName || '')).trim();
    },
    set(guestObj) {
      const fullName = ((guestObj.firstName || '') + ' ' + (guestObj.lastName || '')).trim();
      const nick = cleanText(guestObj.nickname, 40);
      const saved = {
        firstName: guestObj.firstName,
        lastName: guestObj.lastName,
        nickname: nick,
        fullName,
        displayName: nick ? nick : fullName
      };
      LS.set(K.guest, saved);
      registerKnownGuest(saved);
      renderLoggedInPill();
      refreshAllLikeButtonsForGuest();
      return saved;
    },
    async require() {
      if (this.name) return this.name;
      showLoginView();
      return '';
    },
    editNickname() {
      const g = this.guest;
      if (!g) return;
      const err = h('p', { class: 'field-error', role: 'alert' });
      const inp = h('input', {
        class: 'field',
        type: 'text',
        maxlength: '40',
        autocapitalize: 'words',
        placeholder: 'Leave blank to use ' + (g.fullName || (g.firstName + ' ' + g.lastName)),
        value: g.nickname || '',
        'data-autofocus': true
      });
      const saveBtn = h('button', { class: 'btn btn-primary btn-lg', type: 'submit', text: 'Save Nickname' });
      const form = h('form', { novalidate: true },
        h('h2', { text: g.nickname ? 'Edit Your Nickname' : 'Add a Nickname' }),
        h('p', { class: 'sub', text: 'Signed in as ' + (g.fullName || (g.firstName + ' ' + g.lastName)) + '. Your nickname will update across all your posts, comments, and @mentions.' }),
        inp,
        err,
        h('div', { class: 'modal-actions' },
          h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: 'Cancel', onclick: () => m.close(null) }),
          saveBtn
        )
      );
      const m = Modal.open({ label: 'Edit Nickname', content: form });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        err.textContent = '';
        const newNick = cleanText(inp.value, 40);
        const oldNames = [g.fullName, g.nickname, g.displayName].filter(Boolean);
        setBusy(saveBtn, true, 'Saving…');
        try {
          let res;
          try {
            res = await Api.post('updateNickname', {
              firstName: g.firstName,
              lastName: g.lastName,
              nickname: newNick
            });
          } catch (firstErr) {
            if (/unknown action/i.test(String(firstErr && firstErr.message || ''))) {
              if (!newNick) {
                throw new Error('To clear a nickname, please deploy the latest Code.gs (New version) in Apps Script.');
              }
              res = await Api.post('login', {
                firstName: g.firstName,
                lastName: g.lastName,
                nickname: newNick
              });
            } else {
              throw firstErr;
            }
          }
          const saved = Identity.set(res);
          if (Array.isArray(res.directory) && res.directory.length) {
            setGuestDirectory(res.directory);
          }
          propagateNicknameLocally(oldNames, saved.displayName);
          toast(saved.nickname ? ('Nickname updated to ' + saved.nickname + '!') : ('Display name set to ' + saved.fullName));
          m.close(saved);
        } catch (ex) {
          err.textContent = ex.message || 'Could not update nickname. Please try again.';
        } finally {
          setBusy(saveBtn, false, 'Save Nickname');
        }
      });
    },
    async logout() {
      const who = this.name || 'your account';
      const yes = await Modal.confirm({
        title: 'Log out of ' + who + '?',
        message: 'You will return to the Guest Check-In screen so another CFC member can sign in.',
        okText: 'Log Out',
        danger: true
      });
      if (!yes) return;
      LS.del(K.guest);
      SS.del(K.entered);
      renderLoggedInPill();
      refreshAllLikeButtonsForGuest();
      el.loginFirst.value = '';
      el.loginLast.value = '';
      el.loginNick.value = '';
      el.loginError.textContent = '';
      if (state.filter.type !== 'all') setFilter('all');
      toast('Logged out');
      showLoginView();
    }
  };

  function renderLoggedInPill() {
    if (!el.loggedInRow || !el.loggedInName) return;
    const name = Identity.name;
    if (name) {
      el.loggedInName.textContent = name;
      el.loggedInRow.hidden = false;
    } else {
      el.loggedInRow.hidden = true;
    }
  }

  /* ============================== API ============================== */
  class ApiError extends Error {}

  const Api = {
    async get(action, data, retries = 1) {
      if (MOCK) return Mock.handle(action, data || {});
      const u = new URL(CONFIG.API_URL);
      u.searchParams.set('action', action);
      for (const [k, v] of Object.entries(data || {})) if (v != null && v !== '') u.searchParams.set(k, v);
      u.searchParams.set('_', Date.now());
      try {
        return await request(u.toString(), { method: 'GET' }, 20000);
      } catch (e) {
        if (retries > 0 && !(e instanceof ApiError)) { await sleep(800); return Api.get(action, data, retries - 1); }
        throw e;
      }
    },
    post(action, body, timeout) {
      if (MOCK) return Mock.handle(action, body || {});
      return request(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action }, body || {}))
      }, timeout || 35000);
    }
  };

  async function request(url, opts, timeout) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), timeout);
    try {
      const res = await fetch(url, Object.assign({ redirect: 'follow', signal: ctrl ? ctrl.signal : undefined }, opts));
      if (!res.ok) throw new Error('Network error (' + res.status + ')');
      let j;
      try { j = await res.json(); } catch (e) { throw new Error('Unexpected response from the gallery server'); }
      if (!j.ok) throw new ApiError(j.error || 'Something went wrong');
      if (j.data && j.data.serverTime) state.skew = j.data.serverTime - Date.now();
      return j.data;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Slow mobile connection — retrying…');
      if (e instanceof TypeError) throw new Error(navigator.onLine === false ? "You're offline" : 'Weak connection — retrying…');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  function read(action, data) {
    return state.admin
      ? Api.post(action, Object.assign({}, data, { pass: state.admin }))
      : Api.get(action, data);
  }

  /* ============================== STATE, DIRECTORY & HASHTAGS ============================== */
  const state = {
    posts: new Map(),
    order: [],
    pending: [],
    needsReload: false,
    hasMore: false,
    loading: false,
    loadedOnce: false,
    gen: 0,
    newestTs: 0,
    cSince: 0,
    skew: 0,
    filter: { type: 'all', uploader: '', hashtag: '' },
    admin: SS.get(K.admin, ''),
    likeQueue: new Map(),
    likeBusy: new Map(),
    commentLikeBusy: new Map(),
    directory: new Map(),   // norm(displayName) -> { displayName, fullName, firstName, lastName, nickname }
    hashtags: new Set(CONFIG.DEFAULT_HASHTAGS),
    notifications: new Map(), // notifId -> { id, postId, commentId, actor, kind, text, ts }
    syncing: false,
    pollTimer: 0
  };

  function registerKnownGuest(g) {
    if (!g) return;
    const first = cleanText(g.firstName, 50);
    const last = cleanText(g.lastName, 50);
    const nick = cleanText(g.nickname, 40);
    const full = cleanText(g.fullName || ((first + ' ' + last).trim()), 60);
    // Strict priority: Nickname first; default to FirstName LastName when no nickname
    const disp = cleanText(nick ? nick : (full || g.displayName), 50);
    if (!disp && !full) return;
    const key = norm(full || disp);
    state.directory.set(key, {
      displayName: disp || full,
      fullName: full || disp,
      firstName: first || disp,
      lastName: last,
      nickname: nick
    });
  }

  /**
   * Resolves any stored guest name (full name or nickname) to the guest's
   * prioritized display label: Nickname if set, otherwise FirstName LastName.
   */
  function resolveGuestLabel(rawName) {
    const raw = cleanText(rawName, 60);
    if (!raw) return '';
    const k = norm(raw);
    for (const g of state.directory.values()) {
      if ((g.nickname && norm(g.nickname) === k) || norm(g.displayName) === k || norm(g.fullName) === k) {
        return g.nickname ? g.nickname : g.fullName;
      }
    }
    return raw;
  }

  function propagateNicknameLocally(oldNames, newDisplay) {
    const target = cleanText(newDisplay, 50);
    if (!target) return;
    const targetKey = norm(target);
    const oldKeys = new Set();
    const olds = [];
    (oldNames || []).forEach(n => {
      const c = cleanText(n, 50);
      if (!c) return;
      const k = norm(c);
      if (k === targetKey || oldKeys.has(k)) return;
      oldKeys.add(k);
      olds.push(c);
    });
    if (!olds.length) {
      refreshAllGuestLabels();
      return;
    }

    // Migrate localStorage per-guest likes map to the new key
    oldKeys.forEach(ok => {
      if (Array.isArray(likesByGuestMap[ok])) {
        const merged = new Set((likesByGuestMap[targetKey] || []).concat(likesByGuestMap[ok]));
        likesByGuestMap[targetKey] = Array.from(merged).slice(-2000);
        delete likesByGuestMap[ok];
        saveLikesByGuest();
      }
      if (Array.isArray(commentLikesByGuestMap[ok])) {
        const merged = new Set((commentLikesByGuestMap[targetKey] || []).concat(commentLikesByGuestMap[ok]));
        commentLikesByGuestMap[targetKey] = Array.from(merged).slice(-3000);
        delete commentLikesByGuestMap[ok];
        saveCommentLikesByGuest();
      }
    });

    olds.sort((a, b) => b.length - a.length);
    const escaped = olds.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const mentionRe = new RegExp('@(?:' + escaped.join('|') + ')(?=$|[\\s.,!?;:()\\]\\}"\'])', 'gi');
    const swapMentions = txt => (txt && txt.includes('@')) ? String(txt).replace(mentionRe, '@' + target) : txt;
    const swapLikedBy = arr => Array.isArray(arr)
      ? Array.from(new Set(arr.map(n => oldKeys.has(norm(n)) ? target : n)))
      : arr;

    state.posts.forEach(entry => {
      const p = entry.data;
      if (oldKeys.has(norm(p.name))) p.name = target;
      if (p.caption) p.caption = swapMentions(p.caption);
      p.likedBy = swapLikedBy(p.likedBy);
      (p.comments || []).forEach(c => {
        if (oldKeys.has(norm(c.name))) c.name = target;
        if (c.text) c.text = swapMentions(c.text);
        if (c.replyTo) {
          const pipe = c.replyTo.indexOf('|');
          if (pipe > 0) {
            const rn = c.replyTo.slice(pipe + 1);
            if (oldKeys.has(norm(rn))) c.replyTo = c.replyTo.slice(0, pipe + 1) + target;
          } else if (oldKeys.has(norm(c.replyTo))) {
            c.replyTo = target;
          }
        }
        c.likedBy = swapLikedBy(c.likedBy);
      });
    });

    if (state.filter.uploader && oldKeys.has(norm(state.filter.uploader))) {
      state.filter.uploader = target;
      if (state.filter.type === 'guest') el.guestChip.textContent = target + ' ✕';
    }

    refreshAllGuestLabels();
  }

  function refreshAllGuestLabels() {
    state.posts.forEach(entry => {
      const p = entry.data;
      const r = entry.refs;
      const author = resolveGuestLabel(p.name);
      if (r.headName) r.headName.textContent = author;
      if (r.headAvatar) {
        const nextAv = avatar(author);
        r.headAvatar.replaceWith(nextAv);
        r.headAvatar = nextAv;
      }
      if (r.captionEl && p.caption) {
        r.captionEl.replaceChildren(h('strong', { text: author }), ...renderRichText(p.caption));
      }
      updateLikeUI(entry);
      renderComments(entry);
    });
  }

  /**
   * Replaces state.directory strictly with the rows from the Google Sheet 'Guests' tab.
   */
  function setGuestDirectory(list) {
    if (!Array.isArray(list) || !list.length) return;
    state.directory.clear();
    list.forEach(registerKnownGuest);
    LS.set(K.directory, Array.from(state.directory.values()));

    // Sync logged-in guest if their nickname was added/changed in the sheet
    const cur = Identity.guest;
    if (cur) {
      const fullKey = norm(cur.fullName || ((cur.firstName || '') + ' ' + (cur.lastName || '')).trim());
      const live = state.directory.get(fullKey);
      if (live && (live.nickname !== cur.nickname || live.displayName !== cur.displayName)) {
        const oldNames = [cur.fullName, cur.nickname, cur.displayName].filter(Boolean);
        LS.set(K.guest, Object.assign({}, cur, {
          nickname: live.nickname,
          displayName: live.displayName
        }));
        renderLoggedInPill();
        propagateNicknameLocally(oldNames, live.displayName);
        return;
      }
    }
    if (state.posts.size) refreshAllGuestLabels();
  }

  function harvestHashtagsAndUsersFromPost(p) {
    if (!p) return;
    extractHashtags(p.caption).forEach(tag => state.hashtags.add(tag));
    (p.comments || []).forEach(c => {
      extractHashtags(c.text).forEach(tag => state.hashtags.add(tag));
    });
  }

  function extractHashtags(text) {
    const out = [];
    const re = /(?:^|\s)(#[a-zA-Z0-9_]{2,40})/g;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      out.push(m[1]);
    }
    return out;
  }

  async function refreshGuestDirectory() {
    try {
      const res = await Api.get('guests', {});
      if (Array.isArray(res.directory) && res.directory.length) {
        setGuestDirectory(res.directory);
      }
    } catch (e) { /* keeps cached Guests tab directory */ }
  }

  const filterUploader = () => ((state.filter.type === 'mine' || state.filter.type === 'guest') ? state.filter.uploader : '');

  function postHasHashtag(p, tag) {
    const target = norm(tag);
    if (!target) return true;
    const inCaption = extractHashtags(p.caption).some(t => norm(t) === target);
    if (inCaption) return true;
    return (p.comments || []).some(c => extractHashtags(c.text).some(t => norm(t) === target));
  }

  function matchesFilter(p) {
    if (state.filter.type === 'all') return true;
    if (state.filter.type === 'hashtag') return postHasHashtag(p, state.filter.hashtag);
    return norm(resolveGuestLabel(p.name)) === norm(resolveGuestLabel(state.filter.uploader)) || norm(p.name) === norm(state.filter.uploader);
  }

  /* ============================== RICH TEXT (@Mentions & #Hashtags) ============================== */
  /**
   * Parses text into DOM nodes with clickable @mentions and #hashtags (100% XSS-safe).
   */
  function renderRichText(text) {
    const str = String(text || '');
    if (!str) return [];

    // Build regex that matches known multi-word @DisplayNames first, or single-word @handle, or #hashtag
    const knownNames = Array.from(state.directory.values())
      .map(g => g.displayName)
      .concat(Array.from(state.directory.values()).map(g => g.fullName))
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const mentionPattern = knownNames.length
      ? '@(?:' + knownNames.join('|') + '|[a-zA-Z0-9_.-]{2,35})'
      : '@[a-zA-Z0-9_.-]{2,35}';
    const tokenRe = new RegExp('(' + mentionPattern + '|#[a-zA-Z0-9_]{2,40})', 'gi');

    const nodes = [];
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(str)) !== null) {
      if (m.index > lastIdx) {
        nodes.push(document.createTextNode(str.slice(lastIdx, m.index)));
      }
      const token = m[0];
      if (token[0] === '#') {
        nodes.push(h('button', {
          class: 'hashtag-link',
          type: 'button',
          text: token,
          onclick: e => {
            e.stopPropagation();
            if (el.modalRoot.children.length) {
              $$('.comments-sheet-close', el.modalRoot).forEach(b => b.click());
            }
            setFilter('hashtag', token);
          }
        }));
      } else {
        const rawMention = token.slice(1);
        const resolvedMention = resolveGuestLabel(rawMention);
        nodes.push(h('button', {
          class: 'mention-link',
          type: 'button',
          text: '@' + resolvedMention,
          onclick: e => {
            e.stopPropagation();
            if (el.modalRoot.children.length) {
              $('.comments-sheet-close', el.modalRoot).forEach(b => b.click());
            }
            setFilter('guest', resolvedMention);
          }
        }));
      }
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < str.length) {
      nodes.push(document.createTextNode(str.slice(lastIdx)));
    }
    return nodes;
  }

  /* ============================== '@' MENTION & '#' HASHTAG AUTOCOMPLETE ============================== */
  function attachAutocomplete(inputEl, wrapEl, placement = 'above') {
    const menu = h('div', {
      class: 'suggest-menu' + (placement === 'below' ? ' below' : ''),
      hidden: true,
      role: 'listbox'
    });
    wrapEl.append(menu);

    let activeItems = [];
    let activeIdx = 0;
    let currentTrigger = null; // { char: '@'|'#', startIdx, endIdx, query }

    function findTrigger() {
      const val = inputEl.value || '';
      const pos = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : val.length;
      const before = val.slice(0, pos);
      // Match @query or #query at start of string or after whitespace
      const m = before.match(/(?:^|\s)([@#])([a-zA-Z0-9_.\s]{0,25})$/);
      if (!m) return null;
      const ch = m[1];
      const q = m[2];
      // For hashtags, do not allow spaces inside the query
      if (ch === '#' && /\s/.test(q)) return null;
      // For @mentions, allow at most 1 space (e.g. First Last)
      if (ch === '@' && (q.match(/\s/g) || []).length > 1) return null;
      const startIdx = before.length - q.length - 1;
      return { char: ch, startIdx, endIdx: pos, query: norm(q) };
    }

    function hideMenu() {
      menu.hidden = true;
      menu.replaceChildren();
      activeItems = [];
      currentTrigger = null;
    }

    function applySuggestion(insertText) {
      if (!currentTrigger) return;
      const val = inputEl.value || '';
      const prefix = val.slice(0, currentTrigger.startIdx);
      const suffix = val.slice(currentTrigger.endIdx);
      const nextVal = prefix + insertText + ' ' + suffix.replace(/^\s+/, '');
      inputEl.value = nextVal;
      const cursor = (prefix + insertText + ' ').length;
      hideMenu();
      inputEl.focus();
      try { inputEl.setSelectionRange(cursor, cursor); } catch (e) {}
      inputEl.dispatchEvent(new Event('input'));
    }

    function updateMenu() {
      const trig = findTrigger();
      if (!trig) {
        hideMenu();
        return;
      }
      currentTrigger = trig;
      const q = trig.query;

      if (trig.char === '@') {
        const allGuests = Array.from(state.directory.values());
        const matches = allGuests.filter(g => {
          if (!q) return true;
          return norm(g.nickname).includes(q) ||
                 norm(g.displayName).includes(q) ||
                 norm(g.fullName).includes(q) ||
                 norm(g.firstName).includes(q) ||
                 norm(g.lastName).includes(q);
        }).sort((a, b) => {
          const aLabel = norm(a.nickname || a.fullName);
          const bLabel = norm(b.nickname || b.fullName);
          const aScore = (q && norm(a.nickname).startsWith(q)) ? 0 : (q && aLabel.startsWith(q) ? 1 : (a.nickname ? 2 : 3));
          const bScore = (q && norm(b.nickname).startsWith(q)) ? 0 : (q && bLabel.startsWith(q) ? 1 : (b.nickname ? 2 : 3));
          return aScore !== bScore ? aScore - bScore : aLabel.localeCompare(bLabel);
        }).slice(0, 6);

        if (!matches.length) {
          hideMenu();
          return;
        }
        activeItems = matches.map(g => {
          const label = g.nickname ? g.nickname : g.fullName;
          return {
            insert: '@' + label,
            el: h('button', {
              class: 'suggest-item',
              type: 'button',
              onmousedown: e => { e.preventDefault(); applySuggestion('@' + label); },
              onclick: e => { e.preventDefault(); applySuggestion('@' + label); }
            },
              avatar(label),
              h('div', { class: 'suggest-item-main' },
                h('strong', { text: '@' + label }),
                g.fullName && norm(g.fullName) !== norm(label)
                  ? h('span', { text: g.fullName })
                  : null
              )
            )
          };
        });
      } else {
        const allTags = Array.from(state.hashtags);
        const matches = allTags.filter(t => !q || norm(t.slice(1)).includes(q)).slice(0, 6);
        if (!matches.length) {
          hideMenu();
          return;
        }
        activeItems = matches.map(tag => ({
          insert: tag,
          el: h('button', {
            class: 'suggest-item',
            type: 'button',
            onmousedown: e => { e.preventDefault(); applySuggestion(tag); },
            onclick: e => { e.preventDefault(); applySuggestion(tag); }
          },
            h('span', { class: 'suggest-tag-icon', text: '#' }),
            h('div', { class: 'suggest-item-main' }, h('strong', { text: tag }))
          )
        }));
      }

      activeIdx = 0;
      menu.replaceChildren(...activeItems.map((it, i) => {
        it.el.classList.toggle('is-active', i === 0);
        return it.el;
      }));
      menu.hidden = false;
    }

    inputEl.addEventListener('input', updateMenu);
    inputEl.addEventListener('click', updateMenu);
    inputEl.addEventListener('keydown', e => {
      if (menu.hidden || !activeItems.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx + (e.key === 'ArrowDown' ? 1 : activeItems.length - 1)) % activeItems.length;
        activeItems.forEach((it, i) => it.el.classList.toggle('is-active', i === activeIdx));
      } else if (e.key === 'Tab') {
        e.preventDefault();
        applySuggestion(activeItems[activeIdx].insert);
      } else if (e.key === 'Escape') {
        hideMenu();
      }
    });
    inputEl.addEventListener('blur', () => setTimeout(hideMenu, 180));
  }

  /* ============================== NOTIFICATIONS CENTER (🔔) ============================== */
  const Notifications = (() => {
    function isMentioningMe(text) {
      const g = Identity.guest;
      if (!g || !text) return false;
      const lower = String(text).toLowerCase();
      const candidates = [g.displayName, g.nickname, g.fullName, g.firstName]
        .map(s => String(s || '').trim().toLowerCase())
        .filter(s => s.length >= 2);
      return candidates.some(c => lower.includes('@' + c));
    }

    function scanPosts(postsList, announceNew) {
      const me = norm(Identity.name);
      if (!me) return;
      let newUnreadToast = null;

      postsList.forEach(p => {
        if (!p || p.status === 'Hidden') return;
        const pAuthor = norm(p.name);

        // 1. Someone @mentioned me in a post caption
        if (pAuthor !== me && isMentioningMe(p.caption)) {
          const nid = 'N_post_' + p.id;
          if (!state.notifications.has(nid)) {
            const item = {
              id: nid,
              postId: p.id,
              commentId: '',
              actor: p.name,
              label: 'mentioned you in a photo caption',
              preview: p.caption,
              ts: p.ts
            };
            state.notifications.set(nid, item);
            if (announceNew && !readNotifIds.has(nid)) newUnreadToast = item;
          }
        }

        // 2. Check comments on this post
        (p.comments || []).forEach(c => {
          if (!c || c.status === 'Hidden' || c.pending) return;
          const cAuthor = norm(c.name);
          if (cAuthor === me) return;

          const replyMeta = parseReplyTo(c.replyTo);
          const repliedToMe = replyMeta.targetName && norm(replyMeta.targetName) === me;
          const mentionedMe = isMentioningMe(c.text);
          const onMyPost = pAuthor === me;

          if (repliedToMe || mentionedMe || onMyPost) {
            const nid = 'N_c_' + c.id;
            if (!state.notifications.has(nid)) {
              const label = repliedToMe
                ? 'replied to your comment'
                : (mentionedMe ? 'mentioned you in a comment' : 'commented on your photo');
              const item = {
                id: nid,
                postId: p.id,
                commentId: c.id,
                actor: c.name,
                label,
                preview: c.text,
                ts: c.ts
              };
              state.notifications.set(nid, item);
              if (announceNew && !readNotifIds.has(nid)) newUnreadToast = item;
            }
          }
        });
      });

      updateBadge();
      if (newUnreadToast) {
        toast('🔔 ' + newUnreadToast.actor + ' ' + newUnreadToast.label);
      }
    }

    function updateBadge() {
      if (!el.notifBadge) return;
      let unread = 0;
      state.notifications.forEach(n => {
        if (!readNotifIds.has(n.id)) unread++;
      });
      el.notifBadge.hidden = unread === 0;
      el.notifBadge.textContent = unread > 9 ? '9+' : String(unread);
    }

    function openDrawer() {
      const all = Array.from(state.notifications.values()).sort((a, b) => b.ts - a.ts);
      const listEl = h('div', { class: 'notif-list' });
      const markAllBtn = h('button', {
        class: 'btn btn-ghost btn-xs',
        type: 'button',
        text: 'Mark all read',
        onclick: () => {
          all.forEach(n => readNotifIds.add(n.id));
          saveReadNotifs();
          updateBadge();
          draw();
        }
      });

      const m = Modal.open({
        label: 'Notifications',
        content: [
          h('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px' },
            h('h2', { style: 'margin:0;text-align:left', text: 'Notifications' }),
            all.length ? markAllBtn : null
          ),
          h('p', { class: 'sub', style: 'text-align:left;margin-bottom:10px', text: 'Mentions, tags, and replies from our CFC family' }),
          listEl,
          h('div', { class: 'modal-actions' },
            h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: 'Close', onclick: () => m.close(null) })
          )
        ]
      });

      function draw() {
        listEl.replaceChildren();
        if (!all.length) {
          listEl.append(h('div', { class: 'guest-list' },
            h('div', { class: 'none', text: 'No mentions or replies yet — tag a friend with @ in a comment!' })
          ));
          return;
        }
        all.forEach(n => {
          const unread = !readNotifIds.has(n.id);
          const row = h('button', {
            class: 'notif-item' + (unread ? ' is-unread' : ''),
            type: 'button',
            onclick: () => {
              readNotifIds.add(n.id);
              saveReadNotifs();
              updateBadge();
              m.close(n);
              jumpToPost(n.postId, !!n.commentId);
            }
          },
            avatar(n.actor),
            h('div', { class: 'notif-item-body' },
              h('span', null, h('strong', { text: n.actor + ' ' }), n.label),
              n.preview ? h('span', { class: 'notif-preview', text: '"' + n.preview + '"' }) : null
            ),
            h('time', { class: 'notif-item-time', text: relTime(n.ts) }),
            unread ? h('span', { class: 'notif-dot', 'aria-label': 'Unread' }) : null
          );
          listEl.append(row);
        });
      }

      draw();
    }

    function jumpToPost(postId, openComments) {
      const entry = state.posts.get(postId);
      if (!entry) {
        if (state.filter.type !== 'all') setFilter('all');
        return;
      }
      entry.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      entry.el.classList.add('is-new');
      if (openComments) {
        setTimeout(() => openCommentsModal(entry), 280);
      }
    }

    return { scanPosts, updateBadge, openDrawer };
  })();

  /* ============================== SWIPEABLE CAROUSEL & FEED RENDERING ============================== */
  function buildSlideImg(src, fileId, alt, idx, onFirstRatio) {
    const img = h('img', {
      alt,
      loading: idx === 0 ? 'eager' : 'lazy',
      decoding: 'async',
      draggable: 'false'
    });
    img.addEventListener('load', () => {
      if (idx === 0 && img.naturalWidth && img.naturalHeight && onFirstRatio) {
        const ratio = Math.min(1.6, Math.max(0.8, img.naturalWidth / img.naturalHeight));
        onFirstRatio(ratio);
      }
      img.classList.add('loaded');
    });
    img.addEventListener('error', () => {
      if (!img.dataset.fallback && fileId) {
        img.dataset.fallback = '1';
        img.src = thumbUrl(fileId);
      } else {
        img.classList.add('loaded');
      }
    });
    img.src = safeUrl(src);
    return img;
  }

  function buildMediaContainer(p, onDoubleTap) {
    normalizePostMedia(p);
    const urls = p.urls.length ? p.urls : [p.url];
    const fileIds = p.fileIds || [];
    const total = urls.length;
    const burst = icon('burst');
    const media = h('div', { class: 'post-media' });

    const setRatio = ratio => {
      media.style.aspectRatio = String(ratio);
      media.classList.add('loaded');
    };

    if (total <= 1) {
      const img = buildSlideImg(urls[0], fileIds[0], 'Photo shared by ' + p.name, 0, setRatio);
      media.append(img, burst);
    } else {
      const track = h('div', { class: 'carousel-track', tabindex: '0', 'aria-label': 'Swipe through ' + total + ' photos' });
      const slides = urls.map((u, i) => {
        const img = buildSlideImg(u, fileIds[i], 'Photo ' + (i + 1) + ' of ' + total + ' shared by ' + p.name, i, setRatio);
        return h('div', { class: 'carousel-slide', 'data-idx': String(i) }, img);
      });
      track.append(...slides);

      const badge = h('span', { class: 'carousel-badge', text: '1 / ' + total });
      const dots = urls.map((_, i) => h('button', {
        class: 'carousel-dot' + (i === 0 ? ' is-active' : ''),
        type: 'button',
        'aria-label': 'Go to photo ' + (i + 1),
        onclick: e => { e.stopPropagation(); goToSlide(i); }
      }));
      const dotsWrap = h('div', { class: 'carousel-dots' }, dots);

      const prevBtn = h('button', {
        class: 'carousel-nav prev',
        type: 'button',
        'aria-label': 'Previous photo',
        hidden: true,
        onclick: e => { e.stopPropagation(); goToSlide(curIdx - 1); }
      }, icon('chevLeft'));

      const nextBtn = h('button', {
        class: 'carousel-nav next',
        type: 'button',
        'aria-label': 'Next photo',
        onclick: e => { e.stopPropagation(); goToSlide(curIdx + 1); }
      }, icon('chevRight'));

      let curIdx = 0;
      function updateIndicators(idx) {
        curIdx = Math.max(0, Math.min(total - 1, idx));
        badge.textContent = (curIdx + 1) + ' / ' + total;
        dots.forEach((d, i) => d.classList.toggle('is-active', i === curIdx));
        prevBtn.hidden = curIdx === 0;
        nextBtn.hidden = curIdx === total - 1;
      }

      function goToSlide(idx) {
        const target = Math.max(0, Math.min(total - 1, idx));
        const w = track.clientWidth || 1;
        track.scrollTo({ left: target * w, behavior: 'smooth' });
        updateIndicators(target);
      }

      let scrollRaf = 0;
      track.addEventListener('scroll', () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          const w = track.clientWidth || 1;
          const idx = Math.round(track.scrollLeft / w);
          if (idx !== curIdx) updateIndicators(idx);
        });
      }, { passive: true });

      media.append(track, badge, dotsWrap, prevBtn, nextBtn, burst);
    }

    let lastTap = 0;
    media.addEventListener('click', e => {
      if (e.target.closest('.carousel-nav') || e.target.closest('.carousel-dot')) return;
      const now = Date.now();
      if (now - lastTap < 320) {
        lastTap = 0;
        burst.classList.remove('go');
        void burst.getBoundingClientRect();
        burst.classList.add('go');
        onDoubleTap();
      } else {
        lastTap = now;
      }
    });

    return media;
  }

  /**
   * Builds the 1-tap quick emoji comment bar (❤️ 😂 👍 🔥 💯 👏 🙌 🎄 💙).
   * Tapping any emoji automatically posts that emoji as a comment!
   */
  function buildEmojiBar(entry, onAfterPost) {
    const chips = CONFIG.QUICK_EMOJIS.map(em => h('button', {
      class: 'emoji-chip',
      type: 'button',
      'aria-label': 'Comment ' + em,
      text: em,
      onclick: async () => {
        await submitCommentText(entry, em, null, null, '');
        if (onAfterPost) onAfterPost();
      }
    }));
    return h('div', { class: 'emoji-bar' },
      h('span', { class: 'emoji-bar-label', text: 'Quick react:' }),
      chips
    );
  }

  /**
   * Parses ReplyTo stored as "parentCommentId|TargetGuestName" (or legacy "TargetGuestName").
   */
  function parseReplyTo(raw) {
    const s = String(raw || '').trim();
    if (!s) return { parentId: '', targetName: '' };
    const idx = s.indexOf('|');
    if (idx > 0) {
      return { parentId: s.slice(0, idx).trim(), targetName: s.slice(idx + 1).trim() };
    }
    return { parentId: '', targetName: s };
  }

  /**
   * Groups flat post comments into Instagram-style 2-level threads:
   * returns { roots: Comment[], repliesByRoot: Map<rootId, Comment[]> }.
   */
  function groupCommentsIntoThreads(comments) {
    const roots = [];
    const byId = new Map();
    const repliesByRoot = new Map();

    (comments || []).forEach(c => { byId.set(c.id, c); });

    (comments || []).forEach(c => {
      const meta = parseReplyTo(c.replyTo);
      let rootId = '';

      if (meta.parentId && byId.has(meta.parentId)) {
        // Walk up to the root comment if parentId itself is a reply
        let cur = byId.get(meta.parentId);
        let guard = 0;
        while (cur && guard < 5) {
          const pMeta = parseReplyTo(cur.replyTo);
          if (pMeta.parentId && byId.has(pMeta.parentId) && pMeta.parentId !== cur.id) {
            cur = byId.get(pMeta.parentId);
            guard++;
          } else {
            break;
          }
        }
        if (cur && cur.id !== c.id) rootId = cur.id;
      } else if (meta.targetName) {
        // Legacy fallback: attach to the most recent prior root comment by targetName
        const targetKey = norm(meta.targetName);
        for (let i = roots.length - 1; i >= 0; i--) {
          if (norm(roots[i].name) === targetKey) {
            rootId = roots[i].id;
            break;
          }
        }
      }

      if (rootId) {
        if (!repliesByRoot.has(rootId)) repliesByRoot.set(rootId, []);
        repliesByRoot.get(rootId).push(c);
      } else {
        roots.push(c);
      }
    });

    return { roots, repliesByRoot };
  }

  function renderPost(p) {
    normalizePostMedia(p);
    harvestHashtagsAndUsersFromPost(p);

    const entry = { data: p, replyTo: '', expandedThreads: new Set(), refs: {} };
    const r = entry.refs;

    r.uploadBar = h('div', { class: 'post-upload-bar', hidden: !p._uploading });
    r.uploadText = h('span', { class: 'post-upload-status' });
    r.uploadRetry = h('button', { class: 'btn btn-outline btn-xs', type: 'button', text: 'Retry Now', hidden: true });
    r.uploadFill = h('span', { class: 'post-upload-fill' });
    r.uploadBar.append(
      h('div', { class: 'post-upload-row' }, r.uploadText, r.uploadRetry),
      h('div', { class: 'post-upload-track' }, r.uploadFill)
    );

    const media = buildMediaContainer(p, () => {
      if (!p._uploading && !isPostLikedByCurrentGuest(p)) toggleLike(entry);
    });
    r.media = media;

    const author = resolveGuestLabel(p.name);
    r.time = h('time', { class: 'post-time', datetime: new Date(p.ts).toISOString(), text: relTime(p.ts) });
    r.headAvatar = avatar(author);
    r.headName = h('strong', { text: author });
    const head = h('header', { class: 'post-head' },
      r.headAvatar,
      h('div', { class: 'post-who' }, r.headName),
      r.time);

    r.likeCount = h('span', { class: 'count' });
    r.likeBtn = h('button', { class: 'act like', type: 'button' }, icon('heart'), r.likeCount);
    r.likeBtn.addEventListener('click', () => { if (!entry.data._uploading) toggleLike(entry); });

    r.commentCount = h('span', { class: 'count' });
    // Requirement 1: Pressing the comment icon on a post ALWAYS opens the Instagram-style Comments Modal (even when 0 comments!)
    const commentBtn = h('button', { class: 'act comment-open-btn', type: 'button', 'aria-label': 'Open comments' }, icon('comment'), r.commentCount);
    commentBtn.addEventListener('click', () => openCommentsModal(entry));

    const actions = h('div', { class: 'post-actions' }, r.likeBtn, commentBtn, h('span', { class: 'act-spacer' }));
    if (state.admin) {
      r.adminBtn = h('button', { class: 'btn btn-ghost btn-xs admin-act', type: 'button' });
      r.adminBtn.addEventListener('click', () => adminTogglePost(entry));
      actions.append(r.adminBtn);
    }

    const caption = p.caption
      ? (r.captionEl = h('p', { class: 'post-caption' }, h('strong', { text: author }), ...renderRichText(p.caption)))
      : null;

    r.comments = h('div', { class: 'comments' });

    // Inline Quick Emoji Bar (ONLY visible when there are 0 comments) + Replying Banner + Comment Composer
    r.emojiBar = buildEmojiBar(entry);
    r.replyBarText = h('span');
    r.replyBar = h('div', { class: 'replying-bar', hidden: true },
      r.replyBarText,
      h('button', {
        class: 'replying-close',
        type: 'button',
        'aria-label': 'Cancel reply',
        text: '✕',
        onclick: () => setInlineReplyTo(entry, '', '')
      })
    );

    r.input = h('input', {
      type: 'text', maxlength: '500', placeholder: 'Add a comment… (use @ to mention, # for tags)',
      'aria-label': 'Add a comment', enterkeyhint: 'send', autocomplete: 'off'
    });
    r.send = h('button', { class: 'btn btn-primary btn-sm', type: 'submit', text: 'Post' });
    const form = h('form', { class: 'comment-form', novalidate: true }, r.input, r.send);
    form.addEventListener('submit', e => { e.preventDefault(); submitComment(entry); });

    const composerWrap = h('div', { class: 'composer-wrap' }, r.replyBar, form);
    attachAutocomplete(r.input, composerWrap, 'above');

    entry.el = h('article', { class: 'post', 'data-id': p.id },
      r.uploadBar, head, media, actions, caption, r.comments, r.emojiBar, composerWrap
    );
    updateLikeUI(entry);
    updateAdminUI(entry);
    renderComments(entry);
    return entry;
  }

  function setInlineReplyTo(entry, targetName, parentId) {
    entry.replyTo = targetName ? (parentId ? parentId + '|' + targetName : targetName) : '';
    const r = entry.refs;
    if (!targetName) {
      r.replyBar.hidden = true;
      return;
    }
    r.replyBarText.textContent = 'Replying to ' + targetName;
    r.replyBar.hidden = false;
    const prefix = '@' + targetName + ' ';
    if (!r.input.value.startsWith('@' + targetName)) {
      r.input.value = prefix + r.input.value.replace(/^@[a-zA-Z0-9_.\s]+\s/, '');
    }
    r.input.focus();
    try { r.input.setSelectionRange(r.input.value.length, r.input.value.length); } catch (e) {}
  }

  function updateUploadBarUI(entry, { uploading, label, pct, error, onRetry }) {
    const r = entry.refs;
    if (!r || !r.uploadBar) return;
    if (!uploading) {
      r.uploadBar.hidden = true;
      entry.data._uploading = false;
      return;
    }
    entry.data._uploading = true;
    r.uploadBar.hidden = false;
    r.uploadBar.classList.toggle('is-error', !!error);
    r.uploadText.replaceChildren();
    if (!error) r.uploadText.append(h('span', { class: 'spinner' }));
    r.uploadText.append(label || 'Sharing memory…');
    r.uploadFill.style.width = Math.max(6, Math.min(100, Math.round(pct || 10))) + '%';
    if (error && onRetry) {
      r.uploadRetry.hidden = false;
      r.uploadRetry.onclick = onRetry;
    } else {
      r.uploadRetry.hidden = true;
    }
  }

  function updateLikeUI(entry) {
    const on = isPostLikedByCurrentGuest(entry.data);
    const n = entry.data.likes;
    entry.refs.likeBtn.classList.toggle('is-liked', on);
    entry.refs.likeBtn.setAttribute('aria-pressed', String(on));
    entry.refs.likeBtn.setAttribute('aria-label', (on ? 'Unheart' : 'Heart') + ' this photo · ' + n + (n === 1 ? ' heart' : ' hearts'));
    entry.refs.likeCount.textContent = n > 0 ? String(n) : '';
  }

  function updateAdminUI(entry) {
    const hidden = entry.data.status === 'Hidden';
    entry.el.classList.toggle('is-hidden', hidden);
    if (entry.refs.adminBtn) entry.refs.adminBtn.textContent = hidden ? 'Restore' : 'Hide / Delete';
  }

  function buildCommentLikeButton(entry, c) {
    const isLiked = isCommentLikedByCurrentGuest(c);
    const count = Math.max(0, Number(c.likes) || 0);
    const btn = h('button', {
      class: 'comment-like-btn' + (isLiked ? ' is-liked' : ''),
      type: 'button',
      'aria-pressed': String(isLiked),
      'aria-label': (isLiked ? 'Unheart' : 'Heart') + ' comment by ' + c.name,
      onclick: () => toggleCommentLike(entry, c, btn)
    },
      icon('heart'),
      h('span', { class: 'c-like-count', text: count > 0 ? String(count) : '' })
    );
    return btn;
  }

  function buildInlineCommentRow(entry, c, rootId, isReply) {
    const author = resolveGuestLabel(c.name);
    const row = h('div', {
      class: 'comment' + (isReply ? ' is-reply' : '') + (c.pending ? ' is-pending' : ''),
      'data-cid': c.id
    },
      h('div', { class: 'comment-main' },
        h('p', null, h('strong', { text: author + ': ' }), ...renderRichText(c.text)),
        h('div', { class: 'comment-sub' },
          h('time', { text: relTime(c.ts) }),
          !c.pending ? h('button', {
            class: 'comment-reply-btn',
            type: 'button',
            text: 'Reply',
            onclick: () => setInlineReplyTo(entry, author, rootId)
          }) : null
        )
      ),
      !c.pending ? buildCommentLikeButton(entry, c) : null
    );
    if (state.admin && !c.pending) {
      row.append(h('button', {
        class: 'comment-x', type: 'button', 'aria-label': 'Hide comment by ' + c.name, text: '✕',
        onclick: () => adminHideComment(entry, c)
      }));
    }
    return row;
  }

  function renderComments(entry) {
    const { data: p, refs: r } = entry;
    const list = p.comments || [];
    const n = list.length;

    // Quick React emoji bar appears ONLY when there are 0 comments
    if (r.emojiBar) r.emojiBar.hidden = n > 0;

    const cap = CONFIG.PREVIEW_COMMENTS; // 5 comments max inline
    const { roots, repliesByRoot } = groupCommentsIntoThreads(list);
    const showRoots = roots.length <= cap ? roots : roots.slice(-cap);

    r.comments.replaceChildren();
    if (n > cap) {
      r.comments.append(h('button', {
        class: 'view-all', type: 'button', text: 'View all ' + n + ' comments',
        onclick: () => openCommentsModal(entry)
      }));
    }

    for (const root of showRoots) {
      const group = h('div', { class: 'comment-group' }, buildInlineCommentRow(entry, root, root.id, false));
      const replies = repliesByRoot.get(root.id) || [];
      if (replies.length) {
        const expanded = entry.expandedThreads.has(root.id);
        const visibleReplies = (replies.length > 2 && !expanded) ? replies.slice(0, 2) : replies;
        const threadEl = h('div', { class: 'comment-thread' },
          ...visibleReplies.map(rep => buildInlineCommentRow(entry, rep, root.id, true))
        );
        if (replies.length > 2) {
          const hiddenCount = replies.length - 2;
          threadEl.append(h('button', {
            class: 'thread-toggle-btn',
            type: 'button',
            text: expanded ? 'Hide replies' : 'View replies (' + hiddenCount + ' more)',
            onclick: () => {
              if (expanded) entry.expandedThreads.delete(root.id);
              else entry.expandedThreads.add(root.id);
              renderComments(entry);
            }
          }));
        }
        group.append(threadEl);
      }
      r.comments.append(group);
    }

    r.commentCount.textContent = n > 0 ? String(n) : '';
    if (typeof entry.modalRefresh === 'function') entry.modalRefresh();
  }

  /**
   * Instagram-style bottom-sheet comments drawer.
   * Always opens when pressing the comment icon (even at 0 comments) or clicking "View all N comments".
   */
  function openCommentsModal(entry, initialReplyName, initialParentId) {
    let modalReplyTo = '';
    const titleEl = h('h2', { text: 'Comments' });
    const listEl = h('div', { class: 'comments-sheet-list' });

    const replyTextEl = h('span');
    const replyBarEl = h('div', { class: 'replying-bar', hidden: true },
      replyTextEl,
      h('button', {
        class: 'replying-close',
        type: 'button',
        'aria-label': 'Cancel reply',
        text: '✕',
        onclick: () => setModalReply('', '')
      })
    );

    const inputEl = h('input', {
      type: 'text', maxlength: '500', placeholder: 'Add a comment… (use @ to mention, # for tags)',
      'aria-label': 'Add a comment', enterkeyhint: 'send', autocomplete: 'off', 'data-autofocus': true
    });
    const sendBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'submit', text: 'Post' });
    const formEl = h('form', { class: 'comments-sheet-form', novalidate: true }, inputEl, sendBtn);
    const closeBtn = h('button', { class: 'comments-sheet-close', type: 'button', 'aria-label': 'Close comments', text: '✕' });

    const emojiBar = buildEmojiBar(entry, () => drawList(true));
    const footEl = h('div', { class: 'comments-sheet-foot composer-wrap' }, emojiBar, replyBarEl, formEl);
    attachAutocomplete(inputEl, footEl, 'above');

    const headEl = h('div', { class: 'comments-sheet-head' }, titleEl, closeBtn);
    const m = Modal.open({
      label: 'Comments',
      sheetClass: 'comments-sheet',
      content: [headEl, listEl, footEl]
    });
    closeBtn.addEventListener('click', () => m.close(null));

    function setModalReply(targetName, parentId) {
      modalReplyTo = targetName ? (parentId ? parentId + '|' + targetName : targetName) : '';
      if (!targetName) {
        replyBarEl.hidden = true;
        return;
      }
      replyTextEl.textContent = 'Replying to ' + targetName;
      replyBarEl.hidden = false;
      const prefix = '@' + targetName + ' ';
      if (!inputEl.value.startsWith('@' + targetName)) {
        inputEl.value = prefix + inputEl.value.replace(/^@[a-zA-Z0-9_.\s]+\s/, '');
      }
      inputEl.focus();
      try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (e) {}
    }

    function buildModalCommentRow(c, rootId, isReply) {
      const author = resolveGuestLabel(c.name);
      const row = h('div', {
        class: 'ig-comment' + (isReply ? ' is-reply' : '') + (c.pending ? ' is-pending' : ''),
        'data-cid': c.id
      },
        avatar(author),
        h('div', { class: 'ig-comment-body' },
          h('div', { class: 'ig-comment-meta' },
            h('strong', { text: author }),
            h('time', { text: relTime(c.ts) })
          ),
          h('p', { class: 'ig-comment-text' }, ...renderRichText(c.text)),
          !c.pending ? h('div', { class: 'ig-comment-actions' },
            h('button', {
              class: 'comment-reply-btn',
              type: 'button',
              text: 'Reply',
              onclick: () => setModalReply(author, rootId)
            })
          ) : null
        ),
        !c.pending ? buildCommentLikeButton(entry, c) : null
      );
      if (state.admin && !c.pending) {
        row.append(h('button', {
          class: 'comment-x', type: 'button', 'aria-label': 'Hide comment by ' + c.name, text: '✕',
          onclick: () => adminHideComment(entry, c)
        }));
      }
      return row;
    }

    function drawList(scrollToBottom) {
      const comments = entry.data.comments || [];
      titleEl.textContent = comments.length ? 'Comments (' + comments.length + ')' : 'Comments';
      // Quick React emoji bar appears ONLY when there are 0 comments
      emojiBar.hidden = comments.length > 0;
      listEl.replaceChildren();
      if (!comments.length) {
        listEl.append(h('div', { class: 'comments-sheet-empty', text: 'No comments yet — tap an emoji below or start the conversation!' }));
        return;
      }
      const { roots, repliesByRoot } = groupCommentsIntoThreads(comments);
      for (const root of roots) {
        const group = h('div', { class: 'ig-comment-group' }, buildModalCommentRow(root, root.id, false));
        const replies = repliesByRoot.get(root.id) || [];
        if (replies.length) {
          const expanded = entry.expandedThreads.has(root.id);
          const visibleReplies = (replies.length > 2 && !expanded) ? replies.slice(0, 2) : replies;
          const threadEl = h('div', { class: 'ig-comment-thread' },
            ...visibleReplies.map(rep => buildModalCommentRow(rep, root.id, true))
          );
          if (replies.length > 2) {
            const hiddenCount = replies.length - 2;
            threadEl.append(h('button', {
              class: 'thread-toggle-btn',
              type: 'button',
              text: expanded ? 'Hide replies' : 'View replies (' + hiddenCount + ' more)',
              onclick: () => {
                if (expanded) entry.expandedThreads.delete(root.id);
                else entry.expandedThreads.add(root.id);
                drawList(false);
              }
            }));
          }
          group.append(threadEl);
        }
        listEl.append(group);
      }
      if (scrollToBottom) {
        requestAnimationFrame(() => { listEl.scrollTop = listEl.scrollHeight; });
      }
    }

    entry.modalRefresh = () => drawList(false);
    m.result.then(() => { entry.modalRefresh = null; });
    drawList(true);
    if (initialReplyName) setModalReply(initialReplyName, initialParentId || '');

    formEl.addEventListener('submit', async e => {
      e.preventDefault();
      const text = cleanText(inputEl.value, 500);
      if (!text) { inputEl.focus(); return; }
      const rTo = modalReplyTo;
      inputEl.value = '';
      setModalReply('', '');
      await submitCommentText(entry, text, sendBtn, failedText => {
        if (!inputEl.value) inputEl.value = failedText;
      }, rTo);
      drawList(true);
    });
  }

  function addPost(p, where, isNew) {
    normalizePostMedia(p);
    harvestHashtagsAndUsersFromPost(p);
    if (state.posts.has(p.id)) return state.posts.get(p.id);
    p.comments = p.comments || [];
    const entry = renderPost(p);
    state.posts.set(p.id, entry);
    if (where === 'prepend') {
      state.order.unshift(p.id);
      el.posts.prepend(entry.el);
    } else {
      state.order.push(p.id);
      el.posts.append(entry.el);
    }
    if (isNew) entry.el.classList.add('is-new');
    state.newestTs = Math.max(state.newestTs, p.ts);
    return entry;
  }

  function removePost(id) {
    const entry = state.posts.get(id);
    if (entry) {
      entry.el.remove();
      state.posts.delete(id);
      state.order = state.order.filter(x => x !== id);
    }
    state.pending = state.pending.filter(p => p.id !== id);
    updatePill();
  }

  function renderSkeletons() {
    el.posts.replaceChildren();
    for (let i = 0; i < 2; i++) {
      el.posts.append(h('div', { class: 'post skeleton', 'aria-hidden': 'true' },
        h('div', { class: 'post-head' }, h('span', { class: 'avatar' }), h('div', { class: 'post-who' }, h('div', { class: 'bar', style: 'width:40%' }))),
        h('div', { class: 'post-media' }),
        h('div', { class: 'comments', style: 'padding:14px' }, h('div', { class: 'bar', style: 'width:70%' }))));
    }
  }

  function renderStatus(error) {
    el.status.replaceChildren();
    if (error) {
      el.status.append(h('div', { class: 'empty' },
        h('h2', { text: "Couldn't load the gallery" }),
        h('p', { text: error }),
        h('button', { class: 'btn btn-primary', type: 'button', text: 'Try Again', onclick: () => loadFeed(true) })));
    } else if (!state.order.length && state.loadedOnce) {
      const isTag = state.filter.type === 'hashtag';
      const who = isTag ? state.filter.hashtag : (state.filter.type === 'all' ? '' : state.filter.uploader);
      el.status.append(h('div', { class: 'empty' },
        h('h2', { text: who ? (isTag ? 'No posts tagged ' + who : 'No photos from ' + who + ' yet') : 'No party memories yet' }),
        h('p', { text: who ? 'Try clearing the filter or share a photo with ' + who + '!' : 'Be the first to share a moment from tonight 💙' }),
        who
          ? h('button', { class: 'btn btn-outline', type: 'button', text: 'Show All Photos', onclick: () => setFilter('all') })
          : h('button', { class: 'btn btn-primary', type: 'button', text: '📷 Share a Photo', onclick: () => startCapture('gallery') })));
    }
    el.loadMore.hidden = !state.hasMore || !state.order.length;
    el.feedEnd.hidden = state.hasMore || state.order.length < CONFIG.PAGE_SIZE;
  }

  function refreshTimes() {
    state.posts.forEach(e => { e.refs.time.textContent = relTime(e.data.ts); });
  }

  /* ============================== FEED LOADING ============================== */
  async function loadFeed(reset) {
    if (reset) {
      state.gen++;
      state.posts.clear();
      state.order = [];
      state.pending = [];
      state.needsReload = false;
      state.hasMore = false;
      state.newestTs = 0;
      updatePill();
      renderSkeletons();
      el.status.replaceChildren();
      el.loadMore.hidden = true;
      el.feedEnd.hidden = true;
    } else if (state.loading) {
      return;
    }
    const gen = state.gen;
    state.loading = true;
    setBusy(el.loadMore, true, 'Loading…');
    try {
      const q = {
        limit: state.filter.type === 'hashtag' ? 30 : CONFIG.PAGE_SIZE,
        uploader: filterUploader() || undefined
      };
      const lastId = state.order.filter(id => !state.posts.get(id)?.data?._uploading).pop();
      if (!reset && lastId) {
        const last = state.posts.get(lastId).data;
        q.before = last.ts;
        q.beforeId = last.id;
      }
      const data = await read('feed', q);
      if (gen !== state.gen) return;
      if (Array.isArray(data.directory) && data.directory.length) {
        setGuestDirectory(data.directory);
      }
      if (reset) {
        el.posts.replaceChildren();
        state.cSince = (data.serverTime || Date.now()) - 60000;
        state.newestTs = data.posts.length ? 0 : (data.serverTime || Date.now()) - 60000;
        UploadQueue.renderActiveCards();
      }
      const allFetched = data.posts || [];
      allFetched.forEach(harvestHashtagsAndUsersFromPost);
      Notifications.scanPosts(allFetched, false);

      const visible = state.filter.type === 'hashtag'
        ? allFetched.filter(p => postHasHashtag(p, state.filter.hashtag))
        : allFetched;
      visible.forEach(p => addPost(p, 'append'));

      state.hasMore = state.filter.type === 'hashtag' ? false : !!data.hasMore;
      state.loadedOnce = true;
      renderStatus();
    } catch (err) {
      if (gen !== state.gen) return;
      if (reset) {
        el.posts.replaceChildren();
        UploadQueue.renderActiveCards();
        renderStatus(err.message);
      } else {
        toast(err.message, 'error');
      }
    } finally {
      if (gen === state.gen) {
        state.loading = false;
        setBusy(el.loadMore, false, 'Load More Memories');
      }
    }
  }

  function setBusy(btn, busy, label) {
    btn.disabled = busy;
    btn.replaceChildren();
    if (busy) btn.append(h('span', { class: 'spinner' }));
    btn.append(label);
  }

  /* ============================== LIVE SYNC ============================== */
  function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(sync, CONFIG.POLL_MS);
  }

  async function sync() {
    if (document.hidden || el.feed.hidden || state.syncing || !state.loadedOnce || state.loading) return;
    state.syncing = true;
    const gen = state.gen;
    try {
      const data = await read('sync', {
        since: state.newestTs,
        cSince: state.cSince,
        uploader: filterUploader() || undefined
      });
      if (gen !== state.gen) return;
      state.cSince = data.serverTime - 60000;
      if (Array.isArray(data.directory) && data.directory.length) setGuestDirectory(data.directory);

      const likedByMap = data.likedBy || {};
      for (const id of Object.keys(data.likes || {})) {
        const entry = state.posts.get(id);
        if (entry && !state.likeBusy.get(id)) {
          if (Array.isArray(likedByMap[id])) entry.data.likedBy = likedByMap[id];
          if (entry.data.likes !== data.likes[id]) entry.data.likes = data.likes[id];
          updateLikeUI(entry);
        }
      }

      const hidden = new Set(data.hiddenPosts || []);
      if (state.admin) {
        state.posts.forEach((entry, id) => {
          if (entry.data._uploading) return;
          const st = hidden.has(id) ? 'Hidden' : 'Active';
          if (entry.data.status !== st) { entry.data.status = st; updateAdminUI(entry); }
        });
      } else {
        hidden.forEach(id => { if (state.posts.has(id) || state.pending.some(p => p.id === id)) removePost(id); });
      }

      const touched = new Set();
      const hiddenC = new Set(data.hiddenComments || []);
      const commentLikesMap = data.commentLikes || {};
      const commentLikedByMap = data.commentLikedBy || {};
      state.posts.forEach(entry => {
        const before = entry.data.comments.length;
        entry.data.comments = entry.data.comments.filter(c => !hiddenC.has(c.id));
        if (entry.data.comments.length !== before) touched.add(entry);
        entry.data.comments.forEach(c => {
          if (Array.isArray(commentLikedByMap[c.id]) && !state.commentLikeBusy.get(c.id)) {
            c.likedBy = commentLikedByMap[c.id];
          }
          if (commentLikesMap[c.id] !== undefined && !state.commentLikeBusy.get(c.id)) {
            const nextLikes = Math.max((c.likedBy || []).length, Number(commentLikesMap[c.id]) || 0, Number(localCommentCounts[c.id]) || 0);
            if (c.likes !== nextLikes) {
              c.likes = nextLikes;
              touched.add(entry);
            }
          }
        });
      });
      (data.comments || []).forEach(c => {
        const entry = state.posts.get(c.postId);
        if (!entry || entry.data.comments.some(x => x.id === c.id)) return;
        c.likes = Math.max(Number(c.likes) || 0, Number(localCommentCounts[c.id]) || 0);
        entry.data.comments.push(c);
        entry.data.comments.sort((a, b) => a.ts - b.ts);
        harvestHashtagsAndUsersFromPost(entry.data);
        touched.add(entry);
      });
      touched.forEach(renderComments);

      // Check notifications on synced posts & comments
      Notifications.scanPosts(Array.from(state.posts.values()).map(e => e.data), true);

      if (data.newCount > (data.fresh || []).length) state.needsReload = true;
      const fresh = (data.fresh || []).filter(p => !state.posts.has(p.id) && !state.pending.some(x => x.id === p.id));
      fresh.forEach(p => {
        state.newestTs = Math.max(state.newestTs, p.ts);
        harvestHashtagsAndUsersFromPost(p);
      });
      Notifications.scanPosts(fresh, true);

      const matchingFresh = fresh.filter(matchesFilter);
      if (matchingFresh.length) {
        if (isNearTop() && !state.needsReload) {
          matchingFresh.slice().reverse().forEach(p => addPost(p, 'prepend', true));
          renderStatus();
        } else {
          state.pending = matchingFresh.concat(state.pending);
        }
      }
      updatePill();
      refreshTimes();
    } catch (e) {
      /* silent */
    } finally {
      state.syncing = false;
    }
  }

  const isNearTop = () => window.scrollY < 80;

  function updatePill() {
    el.newPill.hidden = !(state.pending.length || state.needsReload) || el.feed.hidden;
  }

  function flushPending() {
    if (state.needsReload) {
      loadFeed(true);
    } else if (state.pending.length) {
      state.pending.slice().reverse().forEach(p => addPost(p, 'prepend', true));
      state.pending = [];
      renderStatus();
    }
    updatePill();
  }

  /* ============================== POST LIKES & COMMENT LIKES (Per-Guest) ============================== */
  async function toggleLike(entry) {
    const guestName = await Identity.require();
    if (!guestName) return;

    const p = entry.data;
    const id = p.id;
    const on = !isPostLikedByCurrentGuest(p);
    const delta = on ? 1 : -1;

    setPostLikedForCurrentGuest(p, on);
    p.likes = Math.max((p.likedBy || []).length, p.likes + delta);
    updateLikeUI(entry);
    if (on) {
      entry.refs.likeBtn.classList.remove('pop');
      void entry.refs.likeBtn.offsetWidth;
      entry.refs.likeBtn.classList.add('pop');
    }

    state.likeBusy.set(id, (state.likeBusy.get(id) || 0) + 1);
    const prev = state.likeQueue.get(id) || Promise.resolve();
    const next = prev.then(async () => {
      try {
        const res = await Api.post('like', { postId: id, name: guestName, liked: on, delta });
        if (state.likeBusy.get(id) === 1) {
          if (Array.isArray(res.likedBy)) p.likedBy = res.likedBy;
          if (typeof res.likes === 'number') p.likes = res.likes;
          updateLikeUI(entry);
        }
      } catch (err) {
        setPostLikedForCurrentGuest(p, !on);
        p.likes = Math.max((p.likedBy || []).length, p.likes - delta);
        updateLikeUI(entry);
        toast(err.message || "Couldn't save your heart", 'error');
      } finally {
        const n = (state.likeBusy.get(id) || 1) - 1;
        if (n) state.likeBusy.set(id, n); else state.likeBusy.delete(id);
      }
    });
    state.likeQueue.set(id, next);
  }

  async function toggleCommentLike(entry, c, btnEl) {
    const guestName = await Identity.require();
    if (!guestName) return;

    const cid = c.id;
    const on = !isCommentLikedByCurrentGuest(c);
    const delta = on ? 1 : -1;

    setCommentLikedForCurrentGuest(c, on);
    c.likes = Math.max((c.likedBy || []).length, (Number(c.likes) || 0) + delta);
    localCommentCounts[cid] = c.likes;
    saveLocalCommentCounts();

    if (btnEl && on) {
      btnEl.classList.add('pop');
    }
    renderComments(entry);

    state.commentLikeBusy.set(cid, true);
    try {
      const res = await Api.post('likeComment', { commentId: cid, name: guestName, liked: on, delta });
      if (res) {
        if (Array.isArray(res.likedBy)) c.likedBy = res.likedBy;
        if (typeof res.likes === 'number') c.likes = res.likes;
        localCommentCounts[cid] = c.likes;
        saveLocalCommentCounts();
        renderComments(entry);
      }
    } catch (err) {
      if (!/Unknown action/i.test(err.message || '')) {
        setCommentLikedForCurrentGuest(c, !on);
        c.likes = Math.max((c.likedBy || []).length, (Number(c.likes) || 0) - delta);
        localCommentCounts[cid] = c.likes;
        saveLocalCommentCounts();
        renderComments(entry);
      }
    } finally {
      state.commentLikeBusy.delete(cid);
    }
  }

  /* ============================== COMMENTS ============================== */
  async function submitComment(entry) {
    const text = cleanText(entry.refs.input.value, 500);
    if (!text) { entry.refs.input.focus(); return; }
    const replyTo = entry.replyTo || '';
    entry.refs.input.value = '';
    setInlineReplyTo(entry, '');
    await submitCommentText(entry, text, entry.refs.send, failedText => {
      if (!entry.refs.input.value) entry.refs.input.value = failedText;
    }, replyTo);
  }

  async function submitCommentText(entry, text, btnEl, onRestoreInput, replyTo) {
    if (entry.data._uploading) { toast('Wait a moment for the photo upload to finish'); return; }
    const name = await Identity.require();
    if (!name) return;

    const temp = {
      id: 'tmp' + Date.now(),
      postId: entry.data.id,
      ts: Date.now() + state.skew,
      name,
      text,
      likes: 0,
      replyTo: replyTo || '',
      pending: true
    };
    entry.data.comments.push(temp);
    extractHashtags(text).forEach(tag => state.hashtags.add(tag));
    renderComments(entry);
    if (btnEl) btnEl.disabled = true;
    try {
      const c = await Api.post('comment', { postId: entry.data.id, name, text, replyTo: replyTo || '' });
      c.likes = Number(c.likes) || 0;
      c.replyTo = c.replyTo || replyTo || '';
      const i = entry.data.comments.indexOf(temp);
      if (entry.data.comments.some(x => x.id === c.id)) entry.data.comments.splice(i, 1);
      else if (i >= 0) entry.data.comments[i] = c;
      Notifications.scanPosts([entry.data], false);
    } catch (err) {
      entry.data.comments = entry.data.comments.filter(x => x !== temp);
      if (onRestoreInput) onRestoreInput(text);
      toast(err.message || "Couldn't post your comment", 'error');
    } finally {
      if (btnEl) btnEl.disabled = false;
      renderComments(entry);
    }
  }

  /* ============================== IMAGE COMPRESSION ============================== */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("This photo format isn't supported — try a JPEG or PNG"));
      img.src = src;
    });
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error("Couldn't read the photo"));
      fr.readAsDataURL(blob);
    });
  }

  async function compressImage(file) {
    let source, w, h0, cleanup = () => {};
    try {
      if (!window.createImageBitmap) throw new Error('no bitmap');
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      w = source.width; h0 = source.height;
      cleanup = () => source.close && source.close();
    } catch (e) {
      const url = URL.createObjectURL(file);
      try {
        source = await loadImage(url);
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
      w = source.naturalWidth; h0 = source.naturalHeight;
      cleanup = () => URL.revokeObjectURL(url);
    }
    try {
      if (!w || !h0) throw new Error("Couldn't read this photo");
      const scale = Math.min(1, CONFIG.MAX_WIDTH / w, CONFIG.MAX_HEIGHT / h0);
      const cw = Math.round(w * scale), ch = Math.round(h0 * scale);
      const canvas = document.createElement('canvas');
      canvas.width = cw; canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, cw, ch);
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', CONFIG.JPEG_QUALITY));
      const dataUrl = blob ? await blobToDataURL(blob) : canvas.toDataURL('image/jpeg', CONFIG.JPEG_QUALITY);
      canvas.width = canvas.height = 0;
      return { dataUrl, size: blob ? blob.size : Math.round(dataUrl.length * 0.75), width: cw, height: ch };
    } finally {
      cleanup();
    }
  }

  /* ============================== PERSISTENT BACKGROUND UPLOAD QUEUE (IndexedDB) ============================== */
  const UploadQueue = (() => {
    const DB_NAME = 'cfc_upload_queue_v1';
    const STORE = 'jobs';
    const jobs = new Map();
    let running = false;

    function openDB() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('no idb'));
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function dbPut(job) {
      try {
        const db = await openDB();
        await new Promise((res, rej) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(job);
          tx.oncomplete = () => { db.close(); res(); };
          tx.onerror = () => { db.close(); rej(tx.error); };
        });
      } catch (e) { /* memory map still holds job */ }
    }

    async function dbDelete(id) {
      try {
        const db = await openDB();
        await new Promise((res, rej) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(id);
          tx.oncomplete = () => { db.close(); res(); };
          tx.onerror = () => { db.close(); rej(tx.error); };
        });
      } catch (e) { /* noop */ }
    }

    async function dbLoadAll() {
      try {
        const db = await openDB();
        return await new Promise((res, rej) => {
          const tx = db.transaction(STORE, 'readonly');
          const r = tx.objectStore(STORE).getAll();
          r.onsuccess = () => { db.close(); res(r.result || []); };
          r.onerror = () => { db.close(); rej(r.error); };
        });
      } catch (e) {
        return [];
      }
    }

    function jobToOptimisticPost(job) {
      const urls = job.items.map(it => it.url || it.dataUrl);
      const fileIds = job.items.map(it => it.fileId || '');
      return {
        id: job.id,
        ts: job.ts,
        name: job.name,
        caption: job.caption,
        url: urls[0] || '',
        fileId: fileIds[0] || '',
        urls,
        fileIds,
        likes: 0,
        status: 'Active',
        comments: [],
        _uploading: true
      };
    }

    function ensureCardInFeed(job) {
      if (!matchesFilter(job)) return null;
      let entry = state.posts.get(job.id);
      if (!entry) {
        entry = addPost(jobToOptimisticPost(job), 'prepend', true);
        renderStatus();
      }
      return entry;
    }

    function renderActiveCards() {
      Array.from(jobs.values())
        .sort((a, b) => a.ts - b.ts)
        .forEach(job => {
          const entry = ensureCardInFeed(job);
          if (entry) refreshJobCard(job);
        });
    }

    function refreshJobCard(job, errText) {
      const entry = state.posts.get(job.id);
      if (!entry) return;
      const total = job.items.length;
      const done = job.items.filter(it => it.url).length;
      if (errText) {
        updateUploadBarUI(entry, {
          uploading: true,
          error: true,
          pct: Math.max(10, Math.round((done / total) * 100)),
          label: errText,
          onRetry: () => {
            job.paused = false;
            refreshJobCard(job);
            processQueue();
          }
        });
      } else {
        const label = total > 1
          ? 'Sharing memory (' + Math.min(total, done + 1) + ' of ' + total + ' photos)…'
          : 'Sharing your photo…';
        const pct = Math.round(((done + 0.35) / (total + 0.3)) * 100);
        updateUploadBarUI(entry, { uploading: true, error: false, pct, label });
      }
    }

    async function enqueue({ name, caption, files }) {
      const id = genClientId();
      const ts = Date.now() + state.skew;

      const items = [];
      for (const f of files) {
        const c = await compressImage(f);
        items.push({
          dataUrl: c.dataUrl,
          size: c.size,
          fileId: '',
          url: ''
        });
      }

      const job = { id, ts, name, caption, items, retries: 0, paused: false };
      jobs.set(id, job);
      await dbPut(job);

      ensureCardInFeed(job);
      refreshJobCard(job);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      processQueue();
      return job;
    }

    async function uploadSingleJob(job) {
      const total = job.items.length;

      for (let i = 0; i < total; i++) {
        const it = job.items[i];
        if (it.url) continue;
        refreshJobCard(job);

        const b64 = it.dataUrl.slice(it.dataUrl.indexOf(',') + 1);

        try {
          const mediaRes = await Api.post('uploadMedia', {
            name: job.name,
            caption: job.caption,
            index: i + 1,
            total,
            mime: 'image/jpeg',
            image: b64
          }, 90000);
          it.fileId = mediaRes.fileId || '';
          it.url = mediaRes.url || '';
          await dbPut(job);
        } catch (err) {
          if (/Unknown action/i.test(err.message || '')) {
            const legacyPost = await Api.post('upload', {
              clientId: job.id,
              name: job.name,
              caption: job.caption,
              mime: 'image/jpeg',
              image: b64,
              images: job.items.map(x => x.dataUrl.slice(x.dataUrl.indexOf(',') + 1))
            }, 120000);
            await finalizeJobSuccess(job, legacyPost);
            return;
          }
          throw err;
        }
      }

      const finalPost = await Api.post('createPost', {
        clientId: job.id,
        name: job.name,
        caption: job.caption,
        media: job.items.map(it => ({ fileId: it.fileId, url: it.url }))
      }, 45000);

      await finalizeJobSuccess(job, finalPost);
    }

    async function finalizeJobSuccess(job, serverPost) {
      jobs.delete(job.id);
      await dbDelete(job.id);

      normalizePostMedia(serverPost);
      harvestHashtagsAndUsersFromPost(serverPost);
      state.newestTs = Math.max(state.newestTs, serverPost.ts || job.ts);

      const entry = state.posts.get(job.id);
      if (entry) {
        entry.data._uploading = false;
        entry.data.ts = serverPost.ts || entry.data.ts;
        if (serverPost.id && serverPost.id !== job.id) {
          state.posts.delete(job.id);
          entry.data.id = serverPost.id;
          entry.el.setAttribute('data-id', serverPost.id);
          state.posts.set(serverPost.id, entry);
          const idx = state.order.indexOf(job.id);
          if (idx >= 0) state.order[idx] = serverPost.id;
        }
        updateUploadBarUI(entry, { uploading: false });
      } else if (matchesFilter(serverPost)) {
        addPost(serverPost, 'prepend', true);
        renderStatus();
      }
      toast(job.items.length > 1 ? 'Shared post with ' + job.items.length + ' photos 💙' : 'Memory shared 💙');
    }

    async function processQueue() {
      if (running) return;
      running = true;
      try {
        while (true) {
          const next = Array.from(jobs.values()).find(j => !j.paused);
          if (!next) break;
          try {
            await uploadSingleJob(next);
          } catch (err) {
            next.retries = (next.retries || 0) + 1;
            if (next.retries <= 3 && navigator.onLine !== false) {
              const waitMs = 1500 * Math.pow(2, next.retries - 1);
              refreshJobCard(next, 'Weak signal — auto-retrying (' + next.retries + '/3)…');
              await sleep(waitMs);
            } else {
              next.paused = true;
              refreshJobCard(
                next,
                navigator.onLine === false
                  ? 'Waiting for signal — will auto-resume'
                  : 'Slow connection — tap Retry to resume'
              );
            }
          }
        }
      } finally {
        running = false;
      }
    }

    async function restoreFromDisk() {
      const saved = await dbLoadAll();
      saved.sort((a, b) => a.ts - b.ts);
      for (const job of saved) {
        job.paused = false;
        jobs.set(job.id, job);
      }
      if (saved.length) {
        renderActiveCards();
        processQueue();
      }
    }

    function resumeAll() {
      let hasPaused = false;
      jobs.forEach(j => {
        if (j.paused) {
          j.paused = false;
          j.retries = 0;
          hasPaused = true;
          refreshJobCard(j);
        }
      });
      if (hasPaused || jobs.size) processQueue();
    }

    return {
      enqueue,
      restoreFromDisk,
      renderActiveCards,
      resumeAll,
      hasActive: () => jobs.size > 0
    };
  })();

  /* ============================== CAPTURE / UPLOAD FLOW (with @Mention & #Hashtag Autocomplete) ============================== */
  let addMoreInput = null;

  async function startCapture(kind) {
    const name = await Identity.require();
    if (!name) return;
    (kind === 'camera' ? el.cameraInput : el.galleryInput).click();
  }

  function onFilesChosen(input, sourceKind) {
    let files = Array.from(input.files || []);
    input.value = '';
    files = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name));
    if (!files.length) { toast('Please choose a photo', 'error'); return; }

    const maxAllowed = sourceKind === 'camera' ? 1 : CONFIG.MAX_BATCH;
    if (files.length > maxAllowed) {
      toast('Up to ' + maxAllowed + ' photos in one post — we picked the first ' + maxAllowed);
      files = files.slice(0, maxAllowed);
    }
    openUploadModal(files, sourceKind);
  }

  function openUploadModal(initialFiles, sourceKind) {
    const allowMultiple = sourceKind !== 'camera';
    let selected = initialFiles.map(file => ({ file, url: URL.createObjectURL(file) }));

    const titleEl = h('h2');
    const subEl = h('p', { class: 'sub' });
    const grid = h('div', { class: 'preview-grid' });
    const caption = h('textarea', {
      class: 'field', rows: '2', maxlength: '300',
      placeholder: 'Write a caption… (type @ to mention friends, # for hashtags)',
      'aria-label': 'Caption'
    });
    const counter = h('p', { class: 'field-hint', text: '0/300' });
    caption.addEventListener('input', () => { counter.textContent = caption.value.length + '/300'; });

    const captionWrap = h('div', { class: 'composer-wrap' }, caption);
    attachAutocomplete(caption, captionWrap, 'above');

    const cancelBtn = h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: 'Cancel' });
    const shareBtn = h('button', { class: 'btn btn-primary btn-lg', type: 'button' });

    function renderPreviewGrid() {
      const n = selected.length;
      titleEl.textContent = n > 1 ? 'Share 1 post (' + n + ' photos)' : 'Share this memory';
      subEl.textContent = n > 1
        ? 'Everyone can swipe left & right through all ' + n + ' photos in one post'
        : (allowMultiple ? 'Tap + Add to include up to 10 swipeable photos in this post' : 'Ready to share with the CFC community');
      shareBtn.textContent = n > 1 ? 'Share Post (' + n + ')' : 'Share Photo';
      grid.classList.toggle('single', n === 1 && !allowMultiple);
      grid.replaceChildren();

      selected.forEach((item, idx) => {
        const thumb = h('div', { class: 'thumb' },
          h('img', { src: item.url, alt: 'Selected photo ' + (idx + 1) }),
          n > 1 ? h('span', { class: 'thumb-badge', text: (idx + 1) + '/' + n }) : null,
          n > 1 ? h('button', {
            class: 'thumb-remove',
            type: 'button',
            'aria-label': 'Remove photo ' + (idx + 1),
            text: '✕',
            onclick: () => {
              URL.revokeObjectURL(item.url);
              selected.splice(idx, 1);
              renderPreviewGrid();
            }
          }) : null
        );
        grid.append(thumb);
      });

      if (allowMultiple && n < CONFIG.MAX_BATCH) {
        const addTile = h('button', {
          class: 'thumb-add',
          type: 'button',
          onclick: () => pickMoreFiles()
        }, h('span', { style: 'font-size:20px;line-height:1', text: '＋' }), h('span', { text: 'Add (' + n + '/' + CONFIG.MAX_BATCH + ')' }));
        grid.append(addTile);
      }
    }

    function pickMoreFiles() {
      if (!addMoreInput) {
        addMoreInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
        document.body.append(addMoreInput);
      }
      addMoreInput.onchange = () => {
        const extra = Array.from(addMoreInput.files || [])
          .filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name));
        addMoreInput.value = '';
        if (!extra.length) return;
        const room = CONFIG.MAX_BATCH - selected.length;
        const toAdd = extra.slice(0, room);
        if (extra.length > room) toast('Max ' + CONFIG.MAX_BATCH + ' photos per post');
        toAdd.forEach(file => selected.push({ file, url: URL.createObjectURL(file) }));
        renderPreviewGrid();
      };
      addMoreInput.click();
    }

    renderPreviewGrid();

    const m = Modal.open({
      label: 'Share photos',
      content: [
        titleEl,
        subEl,
        grid,
        captionWrap,
        counter,
        h('div', { class: 'modal-actions' }, cancelBtn, shareBtn)
      ]
    });
    m.result.then(() => setTimeout(() => selected.forEach(it => URL.revokeObjectURL(it.url)), 500));
    cancelBtn.addEventListener('click', () => m.close(false));

    shareBtn.addEventListener('click', async () => {
      if (!selected.length) return;
      setBusy(shareBtn, true, 'Preparing…');
      cancelBtn.disabled = caption.disabled = true;
      const capText = cleanText(caption.value, 300);
      const files = selected.map(it => it.file);
      try {
        await UploadQueue.enqueue({
          name: Identity.name,
          caption: capText,
          files
        });
        m.close(true);
      } catch (err) {
        toast(err.message || "Couldn't read photo", 'error');
        setBusy(shareBtn, false, selected.length > 1 ? 'Share Post (' + selected.length + ')' : 'Share Photo');
        cancelBtn.disabled = caption.disabled = false;
      }
    });
  }

  /* ============================== FILTERS (All, Mine, Guest, Hashtag) ============================== */
  async function onFilterClick(type) {
    if (type === 'mine') {
      const name = await Identity.require();
      if (!name) return;
      setFilter('mine', name);
    } else if (type === 'guest') {
      const name = await pickGuest();
      if (name) setFilter('guest', name);
    } else if (type === 'hashtag') {
      setFilter('all');
    } else {
      setFilter('all');
    }
  }

  function setFilter(type, value) {
    state.filter = {
      type,
      uploader: type === 'mine' ? Identity.name : (type === 'guest' ? (value || '') : ''),
      hashtag: type === 'hashtag' ? (value || '') : ''
    };
    $$('.chip', el.filters).forEach(c => {
      const on = c.dataset.filter === type;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    el.guestChip.textContent = type === 'guest' ? state.filter.uploader + ' ▾' : 'By Guest ▾';
    if (el.hashtagChip) {
      if (type === 'hashtag' && state.filter.hashtag) {
        el.hashtagChip.hidden = false;
        el.hashtagChip.textContent = state.filter.hashtag + ' ✕';
      } else {
        el.hashtagChip.hidden = true;
      }
    }
    window.scrollTo({ top: 0 });
    loadFeed(true);
  }

  function pickGuest() {
    const search = h('input', { class: 'field', type: 'search', placeholder: 'Search guests…', 'aria-label': 'Search guests', autocomplete: 'off', 'data-autofocus': true });
    const list = h('div', { class: 'guest-list' }, h('div', { class: 'center-spin' }, h('span', { class: 'spinner' })));
    const m = Modal.open({
      label: 'Filter by guest',
      content: [
        h('h2', { text: 'Photos by guest' }),
        h('p', { class: 'sub', text: 'See every memory a guest has shared' }),
        search, list,
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: 'Close', onclick: () => m.close(null) }))
      ]
    });
    let guests = [];
    const draw = () => {
      const q = norm(search.value);
      const shown = guests.filter(g => norm(g).includes(q));
      list.replaceChildren();
      if (!shown.length) {
        list.append(h('div', { class: 'none', text: guests.length ? 'No guests match "' + search.value + '"' : 'No photos shared yet' }));
        return;
      }
      shown.forEach(g => list.append(h('button', { type: 'button', onclick: () => m.close(g) }, avatar(g), h('span', { text: g }))));
    };
    search.addEventListener('input', draw);
    Api.get('guests', {}).then(d => {
      guests = d.guests || [];
      if (Array.isArray(d.directory) && d.directory.length) setGuestDirectory(d.directory);
      draw();
    }).catch(err => { list.replaceChildren(h('div', { class: 'none', text: err.message })); });
    return m.result;
  }

  /* ============================== ADMIN ============================== */
  function openAdminLogin() {
    const input = h('input', { class: 'field', type: 'password', autocomplete: 'current-password', placeholder: 'Passcode', 'aria-label': 'Admin passcode', 'data-autofocus': true });
    const err = h('p', { class: 'field-error', role: 'alert' });
    const ok = h('button', { class: 'btn btn-primary btn-lg', type: 'submit', text: 'Unlock' });
    const form = h('form', { novalidate: true },
      h('h2', { text: 'Admin access' }),
      h('p', { class: 'sub', text: 'Enter the moderation passcode' }),
      input, err,
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn btn-ghost btn-lg', type: 'button', text: 'Cancel', onclick: () => m.close(null) }), ok));
    const m = Modal.open({ content: form, label: 'Admin access' });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const pass = input.value;
      if (!pass) { input.focus(); return; }
      setBusy(ok, true, 'Checking…');
      err.textContent = '';
      try {
        await Api.post('adminVerify', { pass });
        m.close(true);
        enableAdmin(pass);
      } catch (ex) {
        err.textContent = ex.message || 'Incorrect passcode';
        input.select();
      } finally {
        setBusy(ok, false, 'Unlock');
      }
    });
  }

  function enableAdmin(pass) {
    state.admin = pass;
    SS.set(K.admin, pass);
    document.body.classList.add('is-admin');
    el.adminBanner.hidden = false;
    toast('Admin mode on');
    loadFeed(true);
  }

  function exitAdmin(silent) {
    state.admin = '';
    SS.del(K.admin);
    document.body.classList.remove('is-admin');
    el.adminBanner.hidden = true;
    if (!silent) toast('Admin mode off');
    loadFeed(true);
  }

  function handleAdminError(err) {
    toast(err.message || 'Action failed', 'error');
    if (/passcode|attempts/i.test(err.message || '')) exitAdmin(true);
  }

  async function adminTogglePost(entry) {
    const hide = entry.data.status !== 'Hidden';
    if (hide) {
      const yes = await Modal.confirm({
        title: 'Hide this post?',
        message: 'It will be removed from the public gallery. The original photos stay safely in Google Drive and you can restore the post anytime.',
        okText: 'Hide Post',
        danger: true
      });
      if (!yes) return;
    }
    const btn = entry.refs.adminBtn;
    btn.disabled = true;
    try {
      const status = hide ? 'Hidden' : 'Active';
      await Api.post('setPostStatus', { pass: state.admin, postId: entry.data.id, status });
      entry.data.status = status;
      updateAdminUI(entry);
      toast(hide ? 'Post hidden from guests' : 'Post restored');
    } catch (err) {
      handleAdminError(err);
    } finally {
      btn.disabled = false;
    }
  }

  async function adminHideComment(entry, c) {
    const yes = await Modal.confirm({ title: 'Hide this comment?', message: '"' + c.text.slice(0, 120) + '" — ' + c.name, okText: 'Hide Comment', danger: true });
    if (!yes) return;
    try {
      await Api.post('hideComment', { pass: state.admin, commentId: c.id });
      entry.data.comments = entry.data.comments.filter(x => x.id !== c.id);
      renderComments(entry);
      toast('Comment hidden');
    } catch (err) {
      handleAdminError(err);
    }
  }

  let titleTaps = [];
  function onTitleTap() {
    const now = Date.now();
    titleTaps = titleTaps.filter(t => now - t < CONFIG.ADMIN_TAP_WINDOW);
    titleTaps.push(now);
    if (titleTaps.length >= CONFIG.ADMIN_TAPS) {
      titleTaps = [];
      if (state.admin) toast('Admin mode is already on');
      else openAdminLogin();
    }
  }

  /* ============================== VIEW TRANSITIONS & 3–5s CIRCULAR PRELOADER ============================== */
  let feedScroll = 0;

  function showOnlyView(targetEl) {
    [el.loader, el.login, el.welcome, el.feed].forEach(v => {
      v.hidden = v !== targetEl;
    });
    updatePill();
  }

  function showLoginView() {
    showOnlyView(el.login);
    window.scrollTo(0, 0);
    setTimeout(() => { try { el.loginFirst.focus(); } catch (e) {} }, 100);
  }

  function showWelcome() {
    if (!el.feed.hidden) feedScroll = window.scrollY;
    const g = Identity.guest;
    if (g && el.welcomeGreeting) {
      el.welcomeGreeting.textContent = 'Welcome, ' + (g.displayName || g.firstName) + '!';
    }
    showOnlyView(el.welcome);
    window.scrollTo(0, 0);
  }

  function enterFeed() {
    SS.set(K.entered, true);
    showOnlyView(el.feed);
    window.scrollTo(0, feedScroll);
    if (!state.loadedOnce && !state.loading) loadFeed(true);
    Notifications.scanPosts(Array.from(state.posts.values()).map(e => e.data), false);
    startPolling();
    updatePill();
    if (params.get('admin') === 'true' && !state.admin) {
      params.delete('admin');
      const qs = params.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      setTimeout(openAdminLogin, 300);
    }
  }

  async function onLoginSubmit(e) {
    e.preventDefault();
    const firstName = cleanText(el.loginFirst.value, 50);
    const lastName = cleanText(el.loginLast.value, 50);
    const nickname = cleanText(el.loginNick.value, 40);

    el.loginError.textContent = '';
    if (!firstName) {
      el.loginError.textContent = 'Please enter your First Name.';
      el.loginFirst.focus();
      return;
    }
    if (!lastName) {
      el.loginError.textContent = 'Please enter your Last Name.';
      el.loginLast.focus();
      return;
    }

    setBusy(el.loginBtn, true, 'Verifying on Guest List…');
    el.loginFirst.disabled = el.loginLast.disabled = el.loginNick.disabled = true;
    try {
      const res = await Api.post('login', { firstName, lastName, nickname });
      const prevEntry = state.directory.get(norm(res.fullName || (firstName + ' ' + lastName)));
      if (Array.isArray(res.directory) && res.directory.length) {
        setGuestDirectory(res.directory);
      }
      const saved = Identity.set(res);
      propagateNicknameLocally(
        [saved.fullName, prevEntry && prevEntry.nickname, prevEntry && prevEntry.displayName],
        saved.displayName
      );
      Notifications.scanPosts(Array.from(state.posts.values()).map(e => e.data), false);
      toast('Welcome, ' + saved.displayName + '! 💙');
      showWelcome();
    } catch (err) {
      el.loginError.textContent = err.message || "Couldn't verify your name on the guest list.";
    } finally {
      setBusy(el.loginBtn, false, 'Verify & Continue');
      el.loginFirst.disabled = el.loginLast.disabled = el.loginNick.disabled = false;
    }
  }

  function runCircularPreloader() {
    const minDuration = CONFIG.PRELOAD_MS; // 3500ms (3.5s)
    const maxDuration = 5000;              // 5000ms (5s cap)
    const circumference = 2 * Math.PI * 66;
    const start = performance.now();

    let assetsDone = false;
    const preloadAssets = Promise.allSettled([
      refreshGuestDirectory(),
      loadFeed(true),
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      loadImage('assets/cfc-seal.png')
    ]).then(() => { assetsDone = true; });

    return new Promise(resolve => {
      function tick(now) {
        const elapsed = Math.max(0, now - start);
        const t = Math.min(1, elapsed / minDuration);
        const eased = 1 - Math.pow(1 - t, 2.2);
        // Hold at 96% if the Guests tab / Feed network call is still finishing (up to 5s cap)
        const pct = (t >= 1 && !assetsDone && elapsed < maxDuration)
          ? 96
          : Math.min(100, Math.round(eased * 100));

        if (el.loaderCircle) {
          const offset = circumference * (1 - pct / 100);
          el.loaderCircle.setAttribute('stroke-dashoffset', offset.toFixed(2));
        }
        if (el.loaderStatus) {
          const phase = pct < 30
            ? 'Loading CFC assets… '
            : (pct < 65 ? 'Loading CFC guest list… ' : (pct < 98 ? 'Syncing party gallery… ' : 'Ready to celebrate… '));
          el.loaderStatus.textContent = phase + pct + '%';
        }

        if (elapsed < minDuration || (!assetsDone && elapsed < maxDuration)) {
          requestAnimationFrame(tick);
        } else {
          if (el.loaderCircle) el.loaderCircle.setAttribute('stroke-dashoffset', '0');
          if (el.loaderStatus) el.loaderStatus.textContent = 'Ready to celebrate… 100%';
          preloadAssets.finally(() => {
            el.loader.classList.add('fade-out');
            setTimeout(resolve, 360);
          });
        }
      }
      requestAnimationFrame(tick);
    });
  }

  /* ============================== MOCK BACKEND (demo mode) ============================== */
  const Mock = (() => {
    const KEY = 'cfc_mock_v1';
    const PASS = 'cfc2026ne';
    const DEFAULT_GUESTS = DEMO_GUESTS_SEED.map(g => Object.assign({}, g));
    const NAMES = DEFAULT_GUESTS.slice(0, 9).map(g => g.nickname ? g.nickname : (g.firstName + ' ' + g.lastName));
    const CAPTIONS = [
      'Merry Christmas @Bro. Juan and our CFC family! #CFCChristmas2026 #MissionCore 🎄💙',
      'Swipe to see our Nueva Ecija fellowship shots! #CFCFamily ✨',
      '',
      'Praised be Jesus and Mary! 🙌 #ChristInUs',
      'Exchange gift time with @Maria Santos and @Pedro Reyes! 🎁 #MerryChristmas',
      '',
      'CFC Nueva Ecija family forever 💙 #CFCNuevaEcija',
      'Worship and fellowship tonight! #Fellowship',
      '',
      'Best Christmas party! #CFCChristmas2026',
      'So grateful for this Mission Core community 😭💙',
      ''
    ];
    const TINTS = [['#E0F2FE', '#0EA5E9'], ['#BAE6FD', '#0284C7'], ['#F0F9FF', '#38BDF8'], ['#E0F2FE', '#0369A1'], ['#CFFAFE', '#06B6D4']];

    function img(i, label) {
      const t = TINTS[i % TINTS.length];
      const tall = i % 3 !== 0;
      const w = 800, hh = tall ? 1000 : 800;
      const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + hh + "' viewBox='0 0 " + w + ' ' + hh + "'>" +
        "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" + t[0] + "'/><stop offset='1' stop-color='" + t[1] + "'/></linearGradient></defs>" +
        "<rect width='100%' height='100%' fill='url(#g)'/>" +
        "<circle cx='" + w / 2 + "' cy='" + (hh / 2 - 40) + "' r='110' fill='none' stroke='white' stroke-opacity='.75' stroke-width='3'/>" +
        "<text x='50%' y='" + (hh / 2 - 22) + "' font-family='sans-serif' font-weight='700' font-size='56' fill='white' text-anchor='middle'>CFC</text>" +
        "<text x='50%' y='" + (hh / 2 + 130) + "' font-family='sans-serif' font-size='34' fill='white' fill-opacity='.9' text-anchor='middle'>" + (label || ('Christmas Memory ' + (i + 1))) + '</text></svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    const id = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

    function seed() {
      const now = Date.now();
      const posts = [], comments = [];
      for (let i = 0; i < 14; i++) {
        const pid = 'Pdemo' + i;
        const ts = now - (i * 9 + 2) * 60000;
        const urls = i === 1
          ? [img(i, 'CFC Fellowship · Shot 1'), img(i + 2, 'CFC Fellowship · Shot 2'), img(i + 4, 'CFC Fellowship · Shot 3')]
          : [img(i)];
        posts.push({ id: pid, ts, name: NAMES[i % NAMES.length], caption: CAPTIONS[i % CAPTIONS.length], url: urls[0], urls, fileId: '', fileIds: urls.map(() => ''), likes: (i * 7) % 23, status: 'Active' });
        // Post #0 has 0 comments so testing 0-comment modal works right out of the box; Post #1 has 7 comments
        const nc = i === 0 ? 0 : (i === 1 ? 7 : (i % 4));
        for (let j = 0; j < nc; j++) {
          comments.push({
            id: 'Cdemo' + i + '_' + j,
            postId: pid,
            ts: ts + (j + 1) * 45000,
            name: NAMES[(i + j + 2) % NAMES.length],
            text: ['@Bro. Juan Merry Christmas! 🎄💙', 'Love this! #CFCChristmas2026', 'God bless CFC Nueva Ecija!', 'Awesome shot! ✨', 'Praised be Jesus and Mary!', 'See you all at the exchange gift! 🎁', 'Best Mission Core Christmas party ever! 💙'][(i + j) % 7],
            status: 'Active',
            likes: j % 3,
            replyTo: j === 0 ? 'Bro. Juan' : ''
          });
        }
      }
      return { guests: DEFAULT_GUESTS, posts, comments };
    }

    let db = LS.get(KEY, null) || seed();
    if (!db.guests) db.guests = DEFAULT_GUESTS;
    function save() {
      if (LS.set(KEY, db)) return;
      const lite = {
        guests: db.guests,
        posts: db.posts.map((p, i) => Object.assign({}, p, {
          url: img(i),
          urls: (p.urls || [p.url]).map((_, k) => img(i + k))
        })),
        comments: db.comments
      };
      LS.set(KEY, lite);
    }
    save();

    const cmp = (a, b) => (b.ts - a.ts) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
    const withComments = list => list.map(p => Object.assign({}, normalizePostMedia(p), {
      comments: db.comments.filter(c => c.postId === p.id && c.status !== 'Hidden').map(c => Object.assign({}, c)).sort((a, b) => a.ts - b.ts)
    }));
    const isAdmin = pass => pass === PASS;
    const requireAdmin = pass => { if (!isAdmin(pass)) throw new ApiError('Incorrect passcode'); };
    function buildMockDirectory() {
      return db.guests.map(g => {
        const fullName = (g.firstName + ' ' + g.lastName).trim();
        return { firstName: g.firstName, lastName: g.lastName, nickname: g.nickname || '', fullName, displayName: g.nickname ? g.nickname : fullName };
      });
    }
    function propagateMockNickname(oldNames, newDisplay) {
      const target = cleanText(newDisplay, 50);
      if (!target) return;
      const targetKey = norm(target);
      const oldKeys = new Set();
      const olds = [];
      (oldNames || []).forEach(nm => {
        const c = cleanText(nm, 50);
        if (!c) return;
        const k = norm(c);
        if (k === targetKey || oldKeys.has(k)) return;
        oldKeys.add(k);
        olds.push(c);
      });
      if (!olds.length) return;
      olds.sort((a, b) => b.length - a.length);
      const escaped = olds.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const mentionRe = new RegExp('@(?:' + escaped.join('|') + ')(?=$|[\\s.,!?;:()\\]\\}"\'])', 'gi');
      const swapTxt = t => (t && t.includes('@')) ? String(t).replace(mentionRe, '@' + target) : t;
      const swapArr = arr => Array.isArray(arr) ? Array.from(new Set(arr.map(x => oldKeys.has(norm(x)) ? target : x))) : arr;
      db.posts.forEach(p => {
        if (oldKeys.has(norm(p.name))) p.name = target;
        if (p.caption) p.caption = swapTxt(p.caption);
        p.likedBy = swapArr(p.likedBy);
      });
      db.comments.forEach(c => {
        if (oldKeys.has(norm(c.name))) c.name = target;
        if (c.text) c.text = swapTxt(c.text);
        if (c.replyTo) {
          const pipe = c.replyTo.indexOf('|');
          if (pipe > 0 && oldKeys.has(norm(c.replyTo.slice(pipe + 1)))) c.replyTo = c.replyTo.slice(0, pipe + 1) + target;
          else if (pipe < 0 && oldKeys.has(norm(c.replyTo))) c.replyTo = target;
        }
        c.likedBy = swapArr(c.likedBy);
      });
    }

    async function handle(action, b) {
      await sleep(action === 'uploadMedia' ? 260 : 140);
      const now = Date.now();
      const admin = isAdmin(b.pass);
      switch (action) {
        case 'login': {
          const f = cleanText(b.firstName, 50);
          const l = cleanText(b.lastName, 50);
          const n = cleanText(b.nickname, 40);
          if (!f || !l) throw new ApiError('Please enter both your First Name and Last Name.');
          const found = db.guests.find(g => norm(g.firstName) === norm(f) && norm(g.lastName) === norm(l));
          if (!found) {
            throw new ApiError('We couldn\'t find "' + f + ' ' + l + '" on the CFC guest list. Please check your First & Last Name.');
          }
          const prevNick = found.nickname || '';
          const fullName = found.firstName + ' ' + found.lastName;
          const finalNick = n || prevNick || '';
          if (n && n !== prevNick) {
            found.nickname = n;
            propagateMockNickname([fullName, prevNick], n);
            save();
          }
          return {
            firstName: found.firstName,
            lastName: found.lastName,
            nickname: finalNick,
            fullName,
            displayName: finalNick ? finalNick : fullName,
            directory: buildMockDirectory(),
            serverTime: now
          };
        }
        case 'updateNickname': {
          const f = cleanText(b.firstName, 50);
          const l = cleanText(b.lastName, 50);
          const n = cleanText(b.nickname, 40);
          const found = db.guests.find(g => norm(g.firstName) === norm(f) && norm(g.lastName) === norm(l));
          if (!found) throw new ApiError('Guest record not found.');
          const prevNick = found.nickname || '';
          const fullName = found.firstName + ' ' + found.lastName;
          const newDisplay = n ? n : fullName;
          if (n !== prevNick) {
            found.nickname = n;
            propagateMockNickname([fullName, prevNick], newDisplay);
            save();
          }
          return {
            firstName: found.firstName,
            lastName: found.lastName,
            nickname: n,
            fullName,
            displayName: newDisplay,
            directory: buildMockDirectory(),
            serverTime: now
          };
        }
        case 'feed': {
          let list = db.posts.filter(p => admin || p.status !== 'Hidden');
          if (b.uploader) list = list.filter(p => norm(p.name) === norm(b.uploader));
          list.sort(cmp);
          if (b.before) list = list.filter(p => p.ts < Number(b.before) || (p.ts === Number(b.before) && p.id < String(b.beforeId || '')));
          const limit = Number(b.limit) || 10;
          return { posts: withComments(list.slice(0, limit)), hasMore: list.length > limit, admin, serverTime: now };
        }
        case 'sync': {
          let fresh = db.posts.filter(p => p.ts > Number(b.since || 0) && (admin || p.status !== 'Hidden'));
          if (b.uploader) fresh = fresh.filter(p => norm(p.name) === norm(b.uploader));
          fresh.sort(cmp);
          const likes = {};
          db.posts.forEach(p => { likes[p.id] = p.likes; });
          const commentLikes = {};
          db.comments.forEach(c => { commentLikes[c.id] = c.likes || 0; });
          return {
            newCount: fresh.length,
            fresh: withComments(fresh.slice(0, 20)),
            likes,
            commentLikes,
            comments: db.comments.filter(c => c.status !== 'Hidden' && c.ts > Number(b.cSince || 0)),
            hiddenPosts: db.posts.filter(p => p.status === 'Hidden').map(p => p.id),
            hiddenComments: db.comments.filter(c => c.status === 'Hidden').map(c => c.id),
            serverTime: now
          };
        }
        case 'guests': {
          const seen = new Map();
          db.posts.filter(p => p.status !== 'Hidden').forEach(p => { if (!seen.has(norm(p.name))) seen.set(norm(p.name), p.name); });
          const directory = db.guests.map(g => {
            const fullName = (g.firstName + ' ' + g.lastName).trim();
            return {
              firstName: g.firstName,
              lastName: g.lastName,
              nickname: g.nickname || '',
              fullName,
              displayName: g.nickname ? g.nickname : fullName
            };
          });
          return {
            guests: Array.from(seen.values()).sort((x, y) => x.localeCompare(y)),
            directory
          };
        }
        case 'uploadMedia': {
          const fid = id('F');
          return {
            fileId: fid,
            url: 'data:' + (b.mime || 'image/jpeg') + ';base64,' + b.image,
            serverTime: now
          };
        }
        case 'createPost': {
          if (!b.name) throw new ApiError('Please sign in with your name first');
          const cid = b.clientId || id('P');
          const existing = db.posts.find(x => x.id === cid);
          if (existing) return Object.assign({}, existing, { comments: [], serverTime: now });
          const media = Array.isArray(b.media) ? b.media : [];
          const urls = media.map(m => m.url);
          const fileIds = media.map(m => m.fileId || '');
          const p = {
            id: cid,
            ts: now,
            name: b.name,
            caption: b.caption || '',
            url: urls[0] || '',
            fileId: fileIds[0] || '',
            urls,
            fileIds,
            likes: 0,
            status: 'Active'
          };
          db.posts.push(p);
          save();
          return Object.assign({}, p, { comments: [], serverTime: now });
        }
        case 'upload': {
          if (!b.name) throw new ApiError('Please sign in with your name first');
          const imgs = Array.isArray(b.images) && b.images.length ? b.images : [b.image];
          const urls = imgs.map(raw => 'data:' + (b.mime || 'image/jpeg') + ';base64,' + raw);
          const p = { id: b.clientId || id('P'), ts: now, name: b.name, caption: b.caption || '', url: urls[0], urls, fileId: '', fileIds: urls.map(() => ''), likes: 0, status: 'Active' };
          db.posts.push(p); save();
          return Object.assign({}, p, { comments: [], serverTime: now });
        }
        case 'like': {
          const p = db.posts.find(x => x.id === b.postId);
          if (!p) throw new ApiError('Post not found');
          p.likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
          const want = b.liked !== undefined ? Boolean(b.liked) : (b.delta > 0);
          if (b.name) {
            const gKey = norm(b.name);
            const had = p.likedBy.some(n => norm(n) === gKey);
            const anon = Math.max(0, (Number(p.likes) || 0) - p.likedBy.length);
            p.likedBy = p.likedBy.filter(n => norm(n) !== gKey);
            if (want) p.likedBy.push(b.name);
            p.likes = p.likedBy.length + (!want && !had && anon > 0 ? anon - 1 : anon);
          } else {
            p.likes = Math.max(0, p.likes + (want ? 1 : -1));
          }
          save();
          return { postId: p.id, likes: p.likes, likedBy: p.likedBy.slice() };
        }
        case 'comment': {
          if (!b.text) throw new ApiError('Comment is empty');
          const c = { id: id('C'), postId: b.postId, ts: now, name: b.name, text: b.text, status: 'Active', likes: 0, likedBy: [], replyTo: b.replyTo || '' };
          db.comments.push(c); save();
          return Object.assign({}, c);
        }
        case 'likeComment': {
          const c = db.comments.find(x => x.id === b.commentId);
          if (!c) throw new ApiError('Comment not found');
          c.likedBy = Array.isArray(c.likedBy) ? c.likedBy : [];
          const want = b.liked !== undefined ? Boolean(b.liked) : (b.delta > 0);
          if (b.name) {
            const gKey = norm(b.name);
            const had = c.likedBy.some(n => norm(n) === gKey);
            const anon = Math.max(0, (Number(c.likes) || 0) - c.likedBy.length);
            c.likedBy = c.likedBy.filter(n => norm(n) !== gKey);
            if (want) c.likedBy.push(b.name);
            c.likes = c.likedBy.length + (!want && !had && anon > 0 ? anon - 1 : anon);
          } else {
            c.likes = Math.max(0, (Number(c.likes) || 0) + (want ? 1 : -1));
          }
          save();
          return { commentId: c.id, likes: c.likes, likedBy: c.likedBy.slice() };
        }
        case 'adminVerify': requireAdmin(b.pass); return { ok: true };
        case 'setPostStatus': {
          requireAdmin(b.pass);
          const p = db.posts.find(x => x.id === b.postId);
          if (!p) throw new ApiError('Post not found');
          p.status = b.status === 'Active' ? 'Active' : 'Hidden'; save();
          return { postId: p.id, status: p.status };
        }
        case 'hideComment': {
          requireAdmin(b.pass);
          const c = db.comments.find(x => x.id === b.commentId);
          if (!c) throw new ApiError('Comment not found');
          c.status = 'Hidden'; save();
          return { commentId: c.id, status: 'Hidden' };
        }
        default: throw new ApiError('Unknown action');
      }
    }

    const hooks = {
      addPost(name, caption) {
        const i = db.posts.length;
        const u = img(i);
        db.posts.push({ id: id('P'), ts: Date.now(), name: name || NAMES[i % NAMES.length], caption: caption || 'Fresh from the CFC Christmas Party! 🎄', url: u, urls: [u], fileId: '', fileIds: [''], likes: 0, status: 'Active' });
        save();
      },
      syncNow: () => sync(),
      reset() { LS.del(KEY); location.reload(); }
    };

    return { handle, hooks, DEFAULT_GUESTS };
  })();

  /* ============================== BOOT ============================== */
  async function boot() {
    $$('[data-title-main]').forEach(n => { n.textContent = CONFIG.TITLE_MAIN; });
    $$('[data-title-chapter]').forEach(n => { n.textContent = CONFIG.TITLE_CHAPTER; });
    $$('[data-title-event]').forEach(n => { n.textContent = CONFIG.TITLE_EVENT; });
    $$('[data-date]').forEach(n => { n.textContent = CONFIG.DATE; });
    document.title = CONFIG.TITLE_MAIN + ' · ' + CONFIG.TITLE_CHAPTER + ' · ' + CONFIG.TITLE_EVENT;

    // Initialize @mention directory from the cached Google Sheets 'Guests' tab (or the Sheet snapshot)
    // and then refresh it live from Google Sheets during runCircularPreloader() below.
    const cachedDir = LS.get(K.directory, null);
    if (Array.isArray(cachedDir) && cachedDir.length) setGuestDirectory(cachedDir); else if (MOCK) setGuestDirectory(DEMO_GUESTS_SEED);
    if (Identity.guest) registerKnownGuest(Identity.guest);
    renderLoggedInPill();

    if (state.admin) { document.body.classList.add('is-admin'); el.adminBanner.hidden = false; }

    el.loginForm.addEventListener('submit', onLoginSubmit);
    el.enter.addEventListener('click', enterFeed);
    el.info.addEventListener('click', showWelcome);
    if (el.notifBtn) el.notifBtn.addEventListener('click', () => Notifications.openDrawer());
    if (el.loggedInPill) el.loggedInPill.addEventListener('click', () => Identity.editNickname());
    if (el.logout) el.logout.addEventListener('click', () => Identity.logout());
    el.title.addEventListener('click', onTitleTap);
    el.adminExit.addEventListener('click', () => exitAdmin());
    el.camera.addEventListener('click', () => startCapture('camera'));
    el.upload.addEventListener('click', () => startCapture('gallery'));
    el.cameraInput.addEventListener('change', () => onFilesChosen(el.cameraInput, 'camera'));
    el.galleryInput.addEventListener('change', () => onFilesChosen(el.galleryInput, 'gallery'));
    el.filters.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) onFilterClick(chip.dataset.filter);
    });
    el.loadMore.addEventListener('click', () => loadFeed(false));
    el.newPill.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      flushPending();
    });

    let scrollRaf = 0;
    window.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        if (isNearTop() && state.pending.length && !state.needsReload) flushPending();
      });
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        UploadQueue.resumeAll();
        sync();
        refreshTimes();
      }
    });
    window.addEventListener('online', () => {
      toast('Back online — resuming uploads');
      UploadQueue.resumeAll();
      sync();
    });
    window.addEventListener('offline', () => toast("You're offline — photos will upload automatically when signal returns", 'error'));
    window.addEventListener('beforeunload', e => { if (UploadQueue.hasActive()) { e.preventDefault(); e.returnValue = ''; } });
    setInterval(refreshTimes, 60000);

    showOnlyView(el.loader);
    await runCircularPreloader();
    UploadQueue.restoreFromDisk();

    if (!Identity.guest) {
      showLoginView();
    } else if (SS.get(K.entered, false)) {
      enterFeed();
    } else {
      showWelcome();
    }

    if (MOCK) {
      window.__cfcMock = Mock.hooks;
    }
  }

  boot();
})();
