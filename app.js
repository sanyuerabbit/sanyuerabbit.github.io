// ==========================================
// 1. CONSTANTS & COLOR-FAMILY THEME GROUPS
// ==========================================
const THEME_STORAGE_KEY = 'ai_butler_theme_v6';
const VALID_THEMES = ['bauhaus', 'bauhaus-dark', 'cobalt-light', 'cobalt', 'violet-light', 'violet', 'pink-light', 'pink'];
const LEGACY_THEME_ALIAS = { 'classic': 'violet', 'classic-light': 'violet-light' };

const THEME_FAMILIES = [
  {
    name: 'BAUHAUS',
    dot: '#d92626',
    options: [
      { id: 'bauhaus', label: 'LIGHT' },
      { id: 'bauhaus-dark', label: 'DARK' }
    ]
  },
  {
    name: 'COBALT',
    dot: '#38bdf8',
    options: [
      { id: 'cobalt-light', label: 'LIGHT' },
      { id: 'cobalt', label: 'DARK' }
    ]
  },
  {
    name: 'VIOLET',
    dot: '#9333ea',
    options: [
      { id: 'violet-light', label: 'LIGHT' },
      { id: 'violet', label: 'DARK' }
    ]
  },
  {
    name: 'HOT PINK',
    dot: '#ff3ea5',
    options: [
      { id: 'pink-light', label: 'LIGHT' },
      { id: 'pink', label: 'DARK' }
    ]
  }
];

const EVENT_COLORS = [
  { id: '',   hex: '#039BE5', label: 'Default' },
  { id: '4',  hex: '#E67C73', label: 'Leave' },
  { id: '9',  hex: '#3F51B5', label: 'Payday' },
  { id: '1',  hex: '#7986CB', label: 'Enrichment' },
  { id: '11', hex: '#D50000', label: 'Important' }
];

const COLOR_LABEL_MAP = {
  '4':  'Leave',
  '9':  'Payday',
  '1':  'Enrichment',
  '11': 'Important'
};

const CONN_STORAGE_KEY = 'ai_butler_conn_v7';
const CACHE_STORAGE_KEY = 'ai_butler_cache_v7';
const THEME_BG_MAP = {
  'bauhaus': '#f4f3ef',
  'bauhaus-dark': '#232426',
  'cobalt-light': '#eef3f8',
  'cobalt': '#0c1624',
  'violet-light': '#f4f1fa',
  'violet': '#120f1a',
  'pink-light': '#faf2f6',
  'pink': '#160f14'
};
const THEME_SCHEME_MAP = {
  'bauhaus': 'only light',
  'bauhaus-dark': 'only dark',
  'cobalt-light': 'only light',
  'cobalt': 'only dark',
  'violet-light': 'only light',
  'violet': 'only dark',
  'pink-light': 'only light',
  'pink': 'only dark'
};

function getConnConfig() {
  try {
    var raw = localStorage.getItem(CONN_STORAGE_KEY);
    if (!raw) return { apiUrl: '', apiToken: '' };
    var parsed = JSON.parse(raw);
    return {
      apiUrl: String((parsed && parsed.apiUrl) || '').trim(),
      apiToken: String((parsed && parsed.apiToken) || '').trim()
    };
  } catch (e) {
    return { apiUrl: '', apiToken: '' };
  }
}

function saveConnConfig(apiUrl, apiToken) {
  try {
    localStorage.setItem(CONN_STORAGE_KEY, JSON.stringify({
      apiUrl: String(apiUrl || '').trim(),
      apiToken: String(apiToken || '').trim()
    }));
  } catch (e) {}
}

function hasNativeAppsScript() {
  return typeof google !== 'undefined' && google.script && google.script.run;
}

function isAppsScript() {
  var c = getConnConfig();
  return Boolean(c.apiUrl && c.apiToken) || hasNativeAppsScript();
}

function callRemoteApi(action, args) {
  var c = getConnConfig();
  if (!c.apiUrl || !c.apiToken) {
    return Promise.reject(new Error('API not connected'));
  }
  return fetch(c.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: c.apiToken, action: action, args: args || [] }),
    redirect: 'follow'
  }).then(function (res) {
    return res.text().then(function (txt) {
      var parsed;
      try {
        parsed = JSON.parse(txt);
      } catch (e) {
        throw new Error('Invalid API response (HTTP ' + res.status + '). Check API URL & deployment access.');
      }
      if (!res.ok || !parsed || parsed.ok === false) {
        throw new Error((parsed && parsed.error) || ('HTTP ' + res.status));
      }
      return parsed.data;
    });
  });
}

function createApiRunner(onSuccess, onFailure) {
  var ALLOWED = {
    ping: true,
    getDashboardData: true,
    markAlertHandled: true,
    markBriefRead: true,
    unmarkBriefRead: true,
    getEmailBody: true,
    recordTopicClick: true,
    getInboxEmails: true,
    getInboxEmailBody: true,
    markEmailReadStatus: true,
    archiveEmailThread: true,
    getScheduleAndTasks: true,
    getCalendarEvents: true,
    getMonthEventDates: true,
    createCalendarEvent: true,
    getTaskListsAndTasks: true,
    createTaskList: true,
    createTask: true,
    updateTask: true,
    completeTask: true,
    deleteTask: true,
    moveTask: true,
    getPreferences: true,
    upsertPreference: true,
    deletePreference: true,
    getFeeds: true,
    upsertFeed: true,
    toggleFeed: true,
    deleteFeed: true,
    testFeed: true,
    getIdeas: true,
    addIdea: true,
    updateIdeaStatus: true,
    deleteIdea: true
  };
  var runner = {
    withSuccessHandler: function (fn) {
      return createApiRunner(fn, onFailure);
    },
    withFailureHandler: function (fn) {
      return createApiRunner(onSuccess, fn);
    }
  };
  Object.keys(ALLOWED).forEach(function (method) {
    runner[method] = function () {
      var args = Array.prototype.slice.call(arguments);
      callRemoteApi(method, args)
        .then(function (data) {
          if (typeof onSuccess === 'function') onSuccess(data);
        })
        .catch(function (err) {
          if (typeof onFailure === 'function') onFailure(err);
          else console.error('API error (' + method + '):', err);
        });
    };
  });
  return runner;
}

function getBackendRun() {
  var c = getConnConfig();
  if (c.apiUrl && c.apiToken) return createApiRunner(null, null);
  if (hasNativeAppsScript()) return google.script.run;
  return createApiRunner(null, null);
}

function saveUiCache() {
  var c = getConnConfig();
  if (!c.apiUrl || !c.apiToken) return;
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({
      updatedAt: state.updatedAt,
      alerts: state.alerts,
      briefs: state.briefs,
      inbox: (state.inbox || []).map(function (m) {
        return {
          threadId: m.threadId,
          subject: m.subject,
          sender: m.sender,
          dateDisplay: m.dateDisplay,
          snippet: m.snippet,
          isUnread: m.isUnread,
          htmlBody: '',
          gmailUrl: m.gmailUrl
        };
      }),
      events: state.events,
      monthDots: state.monthDots,
      taskLists: state.taskLists,
      activeListId: state.activeListId,
      tasks: state.tasks
    }));
  } catch (e) {}
}

function hydrateUiCache() {
  var c = getConnConfig();
  if (!c.apiUrl || !c.apiToken) return false;
  try {
    var raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return false;
    var cached = JSON.parse(raw);
    if (!cached) return false;
    state.updatedAt = cached.updatedAt || '';
    state.alerts = Array.isArray(cached.alerts) ? cached.alerts : [];
    state.briefs = Array.isArray(cached.briefs) ? cached.briefs : [];
    state.inbox = Array.isArray(cached.inbox) ? cached.inbox : [];
    state.events = Array.isArray(cached.events) ? cached.events : [];
    state.monthDots = Array.isArray(cached.monthDots) ? cached.monthDots : [];
    state.taskLists = Array.isArray(cached.taskLists) ? cached.taskLists : [];
    state.activeListId = cached.activeListId || '';
    state.tasks = Array.isArray(cached.tasks) ? cached.tasks : [];
    if (state.updatedAt) {
      var sideEl = document.getElementById('sideUpdated');
      if (sideEl) sideEl.textContent = state.updatedAt;
    }
    updateNavCounts();
    renderSidebarCalendar();
    renderCurrentView();
    return true;
  } catch (e) {
    return false;
  }
}

function updateConnectionUi() {
  var c = getConnConfig();
  var connected = Boolean(c.apiUrl && c.apiToken);
  var pill = document.getElementById('connStatusPill');
  if (pill) {
    pill.textContent = connected ? 'LIVE API' : 'PREVIEW';
    pill.classList.toggle('is-live', connected);
  }
  var banner = document.getElementById('connBanner');
  if (banner) {
    if (connected || hasNativeAppsScript()) {
      banner.innerHTML = '';
    } else {
      banner.innerHTML =
        '<div class="conn-banner">' +
          '<div class="conn-banner-text"><strong>PREVIEW MODE</strong> — Connect your private Apps Script API URL &amp; Token once to sync live Gmail, Calendar, Tasks, and Briefs on this device.</div>' +
          '<button type="button" class="btn btn-sm btn-accent mono" onclick="openConnectModal()">CONNECT TERMINAL</button>' +
        '</div>';
    }
  }
}

function toggleSecretVisibility(inputId, btnEl) {
  var input = document.getElementById(inputId);
  if (!input) return;
  var showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  var btn = btnEl || document.querySelector('[data-toggle-secret="' + inputId + '"]');
  if (btn) {
    btn.textContent = showing ? 'SHOW' : 'HIDE';
    btn.setAttribute('aria-pressed', showing ? 'false' : 'true');
  }
}

function openConnectModal() {
  var modal = document.getElementById('connectModal');
  if (!modal) return;
  var c = getConnConfig();
  var urlEl = document.getElementById('connApiUrl');
  var tokEl = document.getElementById('connApiToken');
  var tokToggle = document.querySelector('[data-toggle-secret="connApiToken"]');
  if (urlEl) urlEl.value = c.apiUrl || '';
  if (tokEl) {
    tokEl.value = c.apiToken || '';
    tokEl.type = 'password';
  }
  if (tokToggle) {
    tokToggle.textContent = 'SHOW';
    tokToggle.setAttribute('aria-pressed', 'false');
  }
  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
  if (urlEl) urlEl.focus();
}

function closeConnectModal() {
  var modal = document.getElementById('connectModal');
  if (modal && modal.open && typeof modal.close === 'function') {
    modal.close();
  }
}

function saveAndConnectTerminal() {
  var urlEl = document.getElementById('connApiUrl');
  var tokEl = document.getElementById('connApiToken');
  var apiUrl = urlEl ? urlEl.value.trim() : '';
  var apiToken = tokEl ? tokEl.value.trim() : '';
  if (!apiUrl || !apiToken) {
    showToast('Both API URL and API Token are required', false);
    return;
  }
  if (apiUrl.indexOf('github.io') !== -1 || apiUrl.indexOf('script.google.com') === -1) {
    showToast('Use your script.google.com/macros/s/.../exec API URL (not github.io)', false);
    return;
  }
  setLoading(true, 'TESTING CONNECTION...');
  saveConnConfig(apiUrl, apiToken);
  callRemoteApi('ping', [])
    .then(function () {
      closeConnectModal();
      updateConnectionUi();
      showToast('Connected! Syncing live data...', false);
      state.emailCache = {};
      refreshAll();
    })
    .catch(function (err) {
      setLoading(false, 'AUTH FAILED');
      showToast('Connect failed: ' + (err.message || err), false);
    });
}

function disconnectTerminal() {
  try {
    localStorage.removeItem(CONN_STORAGE_KEY);
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch (e) {}
  state.emailCache = {};
  closeConnectModal();
  updateConnectionUi();
  showToast('Disconnected (switched to Preview Mode)', false);
  refreshAll();
}

function consumeConnectHash() {
  try {
    var h = window.location.hash || '';
    if (h.indexOf('#connect=') !== 0) return false;
    var encoded = decodeURIComponent(h.slice('#connect='.length));
    var decoded = JSON.parse(atob(encoded));
    if (decoded && decoded.u && decoded.t) {
      saveConnConfig(decoded.u, decoded.t);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      showToast('Device linked via setup link', false);
      return true;
    }
  } catch (e) {
    console.warn('Invalid connect hash:', e);
  }
  return false;
}

// ==========================================
// 2. GLOBAL APPLICATION STATE
// ==========================================
const state = {
  activeTab: 'overview',
  updatedAt: '',
  alerts: [],
  inbox: [],
  inboxFilter: 'ALL',
  briefs: [],
  briefFilter: 'ALL',
  readBriefIds: new Set(),
  emailCache: {},
  lastDismissedBrief: null,
  lastUndoAction: null,
  pendingAlertCommit: null,
  toastTimer: null,

  // Schedule & Tasks
  scheduleLoaded: false,
  scheduleMode: 'next7',
  selectedDate: '',
  rangeLabel: 'NEXT 7 DAYS',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth() + 1,
  monthDots: [],
  events: [],
  newEventColorId: '',

  taskLists: [],
  activeListId: '',
  tasks: [],

  // Kuroneko Link (LAN Bridge) State
  linkState: {
    hostRole: 'preview',
    serviceRunning: false,
    paired: false,
    connected: false,
    peerName: '',
    peerIp: '',
    localIp: '',
    tcpPort: 47822,
    batteryPct: null,
    isCharging: false,
    isRinging: false,
    dndWarning: false,
    autoClipboardPcToPhone: true,
    chatPopupEnabled: true,
    peerSupportsFileTransfer: true,
    permissions: {
      smsOtpGranted: false,
      notifListenerEnabled: false,
      notifListenerConnected: false
    },
    whitelist: {
      smsOtpEnabled: true,
      esenderOtpEnabled: true,
      whatsappEnabled: true,
      messagesEnabled: true,
      wechatPreviewEnabled: true,
      customOtpPackages: ['com.multibyte.esender', 'com.multibyte.esender.jiedian']
    },
    recentOtps: [],
    recentChats: [],
    pairing: {
      active: false,
      code: '',
      expiresAt: 0,
      attemptsRemaining: 3
    },
    discoveredPeers: [],
    recentActivity: [],
    lastError: ''
  },
  linkCountdownTimer: null,
  linkPreviewMode: false,
  linkDraft: { host: '', port: '', code: '', composer: '', customOtpPackages: '', customOtpDirty: false, chatReplies: {} },
  lastLinkRenderSig: '',
  linkRenderDeferred: false,

  // Settings: Briefs Preferences, RSS Feeds, Ideas Queue & PC Desktop Tray State
  preferences: [],
  preferencesLoaded: false,
  feeds: [],
  feedsLoaded: false,
  testingFeedUrl: '',
  ideas: [],
  ideasLoaded: false,
  desktopState: {
    layout: 'right',
    autoHide: true,
    topMost: true,
    autoStart: false,
    hotkey: 'Alt+Q',
    hotkeyActive: true,
    nativeHotkeyRecorder: false
  },
  hotkeyRecording: false
};

// ==========================================
// 3. GROUPED COLOR-FAMILY THEME ENGINE
// ==========================================
function buildGroupedThemeHtml() {
  var activeTheme = document.documentElement.getAttribute('data-theme') || 'bauhaus';
  var rowsHtml = THEME_FAMILIES.map(function (fam) {
    var btns = fam.options.map(function (opt) {
      var isActive = opt.id === activeTheme;
      return '<button type="button" class="theme-seg-btn mono ' + (isActive ? 'active' : '') + '" onclick="setTheme(\'' + opt.id + '\')">' +
        opt.label +
      '</button>';
    }).join('');

    return '<div class="theme-family-row">' +
      '<span class="theme-family-label mono">' +
        '<span class="family-dot" style="background:' + fam.dot + ';"></span>' +
        '<span>' + fam.name + '</span>' +
      '</span>' +
      '<div class="theme-seg-group">' + btns + '</div>' +
    '</div>';
  }).join('');

  return '<div class="theme-panel">' +
    '<div class="theme-panel-header mono">' +
      '<span>THEME</span>' +
      '<span>8 PRESETS</span>' +
    '</div>' +
    rowsHtml +
  '</div>';
}

function renderThemeSwitchers() {
  var html = buildGroupedThemeHtml();
  var desktopEl = document.getElementById('desktopThemePanel');
  var mobileEl = document.getElementById('mobileThemePopover');
  var settingsEl = document.getElementById('settingsThemePanel');
  if (desktopEl) desktopEl.innerHTML = html;
  if (mobileEl) mobileEl.innerHTML = html;
  if (settingsEl) settingsEl.innerHTML = html;
}

function closeMobileThemePopover(returnFocus) {
  var pop = document.getElementById('mobileThemePopover');
  if (!pop) return;
  try {
    if (pop.matches(':popover-open') && typeof pop.hidePopover === 'function') {
      pop.hidePopover();
      if (returnFocus) {
        var trigger = document.getElementById('mobileThemeToggle');
        if (trigger && trigger.offsetParent !== null) trigger.focus();
      }
    }
  } catch (e) {}
}

function setTheme(themeId) {
  var normalized = LEGACY_THEME_ALIAS[themeId] || themeId;
  var target = VALID_THEMES.indexOf(normalized) !== -1 ? normalized : 'bauhaus';
  document.documentElement.setAttribute('data-theme', target);
  var metaTheme = document.getElementById('metaThemeColor');
  if (metaTheme && THEME_BG_MAP[target]) metaTheme.setAttribute('content', THEME_BG_MAP[target]);
  var metaScheme = document.getElementById('metaColorScheme');
  if (metaScheme && THEME_SCHEME_MAP[target]) metaScheme.setAttribute('content', THEME_SCHEME_MAP[target]);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, target);
  } catch (e) {}
  try {
    if (window.KuronekoBridge && typeof window.KuronekoBridge.onThemeChange === 'function') {
      var isDarkTheme = (THEME_SCHEME_MAP[target] || '').indexOf('dark') !== -1;
      window.KuronekoBridge.onThemeChange(target, THEME_BG_MAP[target] || '', isDarkTheme);
    }
  } catch (e) {}
  renderThemeSwitchers();
  closeMobileThemePopover(true);
}

// ==========================================
// 4. DATE & UTILITY HELPERS (DD/MM/YYYY)
// ==========================================
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoDate(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function getTodayIso() {
  return toIsoDate(new Date());
}

function getTomorrowIso() {
  var d = new Date();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
}

function formatDDMMYYYY(iso) {
  if (!iso) return '';
  var p = iso.split('-');
  return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : iso;
}

function formatShortDDMM(iso) {
  if (!iso) return '';
  var p = iso.split('-');
  return p.length === 3 ? (p[2] + '/' + p[1]) : iso;
}

function getWeekRangeFromIso(isoDate) {
  var parts = isoDate.split('-').map(Number);
  var dt = new Date(parts[0], parts[1] - 1, parts[2]);
  var day = dt.getDay();
  var diffToMon = (day === 0 ? -6 : 1 - day);
  var mon = new Date(parts[0], parts[1] - 1, parts[2] + diffToMon, 0, 0, 0);
  var sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 23, 59, 59);
  return {
    startIso: mon.toISOString(),
    endIso: sun.toISOString(),
    monDate: toIsoDate(mon),
    sunDate: toIsoDate(sun)
  };
}

function getNext7Range() {
  var start = new Date();
  start.setHours(0, 0, 0, 0);
  var end = new Date(start.getTime() + 7 * 86400000 - 1000);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function setLoading(isLoading, msg) {
  var dot = document.getElementById('statusDot');
  var btn = document.getElementById('refreshBtn');
  var mBtn = document.getElementById('mobileRefreshBtn');
  var statusEl = document.getElementById('statusText');
  if (dot) dot.classList.toggle('loading', isLoading);
  if (btn) btn.disabled = isLoading;
  if (mBtn) mBtn.disabled = isLoading;
  if (msg && statusEl) statusEl.textContent = msg;
  if (window.kuronekoPatrol) window.kuronekoPatrol.setBusy(Boolean(isLoading));
}

function showToast(msg, withUndo) {
  var bar = document.getElementById('toastBar');
  var msgEl = document.getElementById('toastMsg');
  var undoBtn = document.getElementById('toastUndoBtn');
  msgEl.textContent = msg;
  undoBtn.style.display = withUndo ? 'inline-flex' : 'none';
  bar.classList.add('show');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(function () {
    bar.classList.remove('show');
  }, withUndo ? 5500 : 3000);
}

function updateNavCounts() {
  var prevAlerts = Number(document.getElementById('countAlerts').textContent || '0');
  document.getElementById('countAlerts').textContent = state.alerts.length;
  document.getElementById('countInbox').textContent = state.inbox.filter(function (m) { return m.isUnread; }).length;
  document.getElementById('countBriefs').textContent = state.briefs.filter(function (b) { return !state.readBriefIds.has(b.rowIndex); }).length;
  document.getElementById('countTasks').textContent = state.tasks.length;
  if (state.alerts.length > prevAlerts && window.kuronekoPatrol) {
    window.kuronekoPatrol.triggerAlert(2800);
  }
}

// ==========================================
// 5. SINGAPORE-LOCALIZED MOCK FALLBACK DATA
// ==========================================
const mockStore = (function buildMock() {
  var today = getTodayIso();
  var d = new Date();
  var addDays = function (n) { return toIsoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  var dow = function (iso) {
    var p = iso.split('-').map(Number);
    return ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(p[0], p[1] - 1, p[2]).getDay()];
  };
  var mkEv = function (id, tag, title, dateKey, startTime, endTime, loc, colorId, colorHex) {
    return {
      id: id, calendarTag: tag, title: title, dateKey: dateKey,
      dateDisplay: formatDDMMYYYY(dateKey), dayOfWeek: dow(dateKey),
      startTime: startTime, endTime: endTime, isAllDay: startTime === 'ALL DAY',
      location: loc, colorId: colorId, colorHex: colorHex
    };
  };

  return {
    alerts: [
      {
        rowIndex: 2,
        time: formatDDMMYYYY(today) + ' 09:15',
        type: 'SECURITY',
        title: 'DBS digibank: Card Transaction Alert (SGD 48.90)',
        summary: 'A transaction of SGD 48.90 was made at FAIRPRICE FINEST BUKIT TIMAH on card ending 8821.',
        link: 'https://mail.google.com/mail/u/0/#inbox/mockAlert1',
        status: 'Pending'
      },
      {
        rowIndex: 3,
        time: formatDDMMYYYY(today) + ' 11:05',
        type: 'PENDING REPLY',
        title: 'Re: Q1 Project Kickoff & Room Booking',
        summary: 'Alex asked if Tuesday 14:00 works for the kickoff sync and requested confirmation.',
        link: 'https://mail.google.com/mail/u/0/#inbox/mockAlert2',
        status: 'Pending'
      }
    ],
    inbox: [
      {
        threadId: 'th_001',
        sender: 'Alex Tan',
        subject: 'Re: Q1 Project Kickoff & Room Booking',
        dateDisplay: formatDDMMYYYY(today) + ' 11:05',
        snippet: 'Hey, could you confirm if Tuesday 14:00 works for everyone? I will lock Level 4 Training Room once you reply.',
        isUnread: true,
        htmlBody: '<div style="font-family:sans-serif;padding:16px;color:#181b1f;line-height:1.6;"><h3 style="margin:0 0 8px;">Re: Q1 Project Kickoff &amp; Room Booking</h3><p>Hey,</p><p>Could you confirm if Tuesday 14:00 works for everyone? I will lock Level 4 Training Room once you reply.</p><p>Thanks,<br>Alex</p></div>',
        gmailUrl: 'https://mail.google.com/mail/u/0/#inbox/th_001'
      },
      {
        threadId: 'th_002',
        sender: 'HR Payroll',
        subject: 'December Payslip Ready for Download',
        dateDisplay: formatDDMMYYYY(today) + ' 08:30',
        snippet: 'Your electronic payslip for December 2026 is now available in the employee portal.',
        isUnread: true,
        htmlBody: '<div style="font-family:sans-serif;padding:16px;color:#181b1f;line-height:1.6;"><h3 style="margin:0 0 8px;">December Payslip Ready</h3><p>Your electronic payslip for December 2026 is now available in the employee portal.</p></div>',
        gmailUrl: 'https://mail.google.com/mail/u/0/#inbox/th_002'
      },
      {
        threadId: 'th_003',
        sender: 'Grab Singapore',
        subject: 'Your GrabFood receipt from Kopitiam',
        dateDisplay: formatDDMMYYYY(addDays(-1)) + ' 19:42',
        snippet: 'Thank you for ordering with GrabFood. Total paid: SGD 12.60 via GrabPay.',
        isUnread: false,
        htmlBody: '<div style="font-family:sans-serif;padding:16px;color:#181b1f;line-height:1.6;"><h3 style="margin:0 0 8px;">GrabFood Receipt</h3><p>Total paid: <strong>SGD 12.60</strong> via GrabPay.</p></div>',
        gmailUrl: 'https://mail.google.com/mail/u/0/#inbox/th_003'
      }
    ],
    briefs: [
      {
        rowIndex: 2,
        date: formatDDMMYYYY(today),
        category: 'SINGAPORE',
        title: 'LTA announces Thomson-East Coast Line weekend service upgrades',
        summary: 'Peak weekend intervals shortened by 15% starting next month across Bukit Timah and Marina Bay.',
        link: 'https://www.channelnewsasia.com/singapore/mock-lta',
        topic: 'Singapore',
        fullContent: '- Weekend train frequencies on TEL will increase by 15%.\n- Additional shuttle buses support signalling upgrade corridors.\n- Live crowd status available via MyTransport.SG.',
        status: 'Unread',
        imageUrl: 'https://placehold.co/800x320/2c2e31/f0eee9?text=CNA+SINGAPORE'
      },
      {
        rowIndex: 3,
        date: formatDDMMYYYY(today),
        category: 'GAMING',
        title: 'Honkai: Star Rail Special Program Livestream Codes',
        summary: 'Redeem 300 Stellar Jades before midnight SGT and preview upcoming banners.',
        link: 'https://mail.google.com/mail/u/0/#inbox/mockBriefEmail',
        topic: 'Star Rail',
        fullContent: '',
        status: 'Unread',
        imageUrl: ''
      }
    ],
    events: [
      mkEv('e0', 'Work', 'Weekly Standup', today, '10:00', '10:30', 'Google Meet', '', '#039BE5'),
      mkEv('e1', 'Work', 'Monthly Salary Credit', addDays(1), 'ALL DAY', '', '', '9', '#3F51B5'),
      mkEv('e2', 'Work', 'Systems Architecture Workshop', addDays(2), '14:00', '16:30', 'Level 4 Training Room', '1', '#7986CB'),
      mkEv('e3', 'Personal', 'Dinner Gathering', addDays(3), '19:00', '21:30', 'Orchard Ion', '', '#33B679'),
      mkEv('e4', 'Work', 'Annual Leave', addDays(4), 'ALL DAY', '', '', '4', '#E67C73'),
      mkEv('e5', 'Personal', 'Collection of Passport', addDays(5), '10:00', '11:00', 'ICA Building', '11', '#D50000')
    ],
    lists: [
      { id: 'list_main', title: 'My Tasks' },
      { id: 'list_work', title: 'Work' },
      { id: 'list_personal', title: 'Personal' }
    ],
    tasksByList: {
      list_main: [
        { id: 't1', title: 'Renew passport photo & documents', notes: 'Verify ICA appointment slot', due: addDays(-1), dueDisplay: formatDDMMYYYY(addDays(-1)) },
        { id: 't2', title: 'Submit monthly expense claim', notes: 'Attach Grab receipts', due: today, dueDisplay: formatDDMMYYYY(today) },
        { id: 't3', title: 'Book dental checkup', notes: '', due: addDays(3), dueDisplay: formatDDMMYYYY(addDays(3)) },
        { id: 't4', title: 'Update Kuroneko System Project Log', notes: '', due: '', dueDisplay: '' }
      ],
      list_work: [
        { id: 't5', title: 'Prepare Q1 architecture slides', notes: '', due: addDays(2), dueDisplay: formatDDMMYYYY(addDays(2)) }
      ],
      list_personal: [
        { id: 't6', title: 'Buy birthday gift', notes: '', due: '', dueDisplay: '' }
      ]
    }
  };
})();

// ==========================================
// 6. NAVIGATION & DATA LOADERS
// ==========================================
function switchTab(tab) {
  if (state.hotkeyRecording && tab !== 'settings') {
    stopHotkeyRecording(true);
  }
  state.activeTab = tab;
  ['overview', 'alerts', 'inbox', 'briefs', 'schedule', 'link'].forEach(function (t) {
    var el = document.getElementById('nav' + t.charAt(0).toUpperCase() + t.slice(1));
    if (el) el.classList.toggle('active', t === tab);
  });
  var deskSetBtn = document.getElementById('desktopSettingsBtn');
  var mobSetBtn = document.getElementById('mobileSettingsBtn');
  if (deskSetBtn) deskSetBtn.classList.toggle('is-active-settings', tab === 'settings');
  if (mobSetBtn) mobSetBtn.classList.toggle('is-active-settings', tab === 'settings');

  var titles = {
    overview: 'OVERVIEW',
    alerts: 'ALERTS',
    inbox: 'INBOX',
    briefs: 'BRIEFS',
    schedule: 'SCHEDULE',
    link: 'LINK',
    settings: 'SETTINGS'
  };
  document.getElementById('viewTitle').textContent = titles[tab] || 'TERMINAL';

  if (tab === 'schedule' && !state.scheduleLoaded) {
    loadScheduleAndTasks();
  } else if (tab === 'link') {
    requestLinkStateRefresh();
    renderCurrentView(true);
  } else if (tab === 'settings') {
    if (isDesktopTray()) sendDesktopCmd('getState');
    if (!state.preferencesLoaded) loadPreferences();
    if (!state.feedsLoaded) loadFeeds();
    renderCurrentView();
  } else {
    renderCurrentView();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function refreshAll() {
  loadDashboardData();
  loadInboxEmails();
  loadScheduleAndTasks();
}

function loadDashboardData() {
  setLoading(true, 'SYNCING...');
  if (!isAppsScript()) {
    var nowStr = formatDDMMYYYY(getTodayIso()) + ' ' + pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes());
    state.alerts = mockStore.alerts.slice();
    state.briefs = mockStore.briefs.slice();
    state.updatedAt = nowStr;
    document.getElementById('sideUpdated').textContent = nowStr;
    updateNavCounts();
    setLoading(false, 'PREVIEW MODE');
    renderCurrentView();
    return;
  }

  getBackendRun()
    .withSuccessHandler(function (data) {
      state.alerts = (data && data.alerts) ? data.alerts : [];
      state.briefs = (data && data.briefs) ? data.briefs : [];
      state.updatedAt = (data && data.updatedAt) ? data.updatedAt : '';
      document.getElementById('sideUpdated').textContent = state.updatedAt || '--';
      updateNavCounts();
      setLoading(false, 'UPDATED ' + state.updatedAt);
      saveUiCache();
      if (state.activeTab !== 'link' && state.activeTab !== 'settings') renderCurrentView();
      notifyAndroidSyncFinished();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'SYNC ERROR');
      showToast('Dashboard load failed: ' + (err.message || err), false);
      notifyAndroidSyncFinished();
    })
    .getDashboardData();
}

function loadInboxEmails() {
  if (!isAppsScript()) {
    state.inbox = mockStore.inbox.slice();
    updateNavCounts();
    if (state.activeTab !== 'link' && state.activeTab !== 'settings') renderCurrentView();
    return;
  }

  getBackendRun()
    .withSuccessHandler(function (list) {
      state.inbox = Array.isArray(list) ? list : [];
      updateNavCounts();
      saveUiCache();
      if (state.activeTab !== 'link' && state.activeTab !== 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Inbox load failed: ' + (err.message || err), false);
    })
    .getInboxEmails(20);
}

function loadScheduleAndTasks(listIdOverride) {
  var targetListId = listIdOverride !== undefined ? listIdOverride : state.activeListId;
  var range;
  if (state.scheduleMode === 'week' && state.selectedDate) {
    range = getWeekRangeFromIso(state.selectedDate);
    state.rangeLabel = 'WEEK: ' + formatShortDDMM(range.monDate) + ' - ' + formatShortDDMM(range.sunDate);
  } else {
    range = getNext7Range();
    state.rangeLabel = 'NEXT 7 DAYS';
  }

  if (!isAppsScript()) {
    state.scheduleLoaded = true;
    state.events = (state.scheduleMode === 'week' && state.selectedDate)
      ? mockStore.events.filter(function (e) { return e.dateKey >= range.monDate && e.dateKey <= range.sunDate; })
      : mockStore.events.slice();
    state.monthDots = mockStore.events.map(function (e) { return e.dateKey; });
    state.taskLists = mockStore.lists.slice();
    state.activeListId = targetListId || (mockStore.lists[0] ? mockStore.lists[0].id : '');
    state.tasks = (mockStore.tasksByList[state.activeListId] || []).slice();
    updateNavCounts();
    renderSidebarCalendar();
    if (state.activeTab !== 'link' && state.activeTab !== 'settings') renderCurrentView();
    return;
  }

  var runner = getBackendRun()
    .withSuccessHandler(function (res) {
      state.scheduleLoaded = true;
      state.events = (res && res.events) ? res.events : [];
      state.monthDots = (res && res.monthDots) ? res.monthDots : [];
      var td = (res && res.tasksData) ? res.tasksData : { lists: [], activeListId: '', tasks: [] };
      state.taskLists = td.lists || [];
      state.activeListId = td.activeListId || '';
      state.tasks = td.tasks || [];
      updateNavCounts();
      renderSidebarCalendar();
      saveUiCache();
      if (state.activeTab !== 'link' && state.activeTab !== 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Schedule load failed: ' + (err.message || err), false);
    });

  if (typeof runner.getScheduleAndTasks === 'function') {
    runner.getScheduleAndTasks(range.startIso, range.endIso, state.calYear, state.calMonth, targetListId || '');
  } else if (typeof runner.getCalendarAndTasksData === 'function') {
    runner.getCalendarAndTasksData(range.startIso, range.endIso, state.calYear, state.calMonth, targetListId || '');
  }
}

// ==========================================
// 7. SIDEBAR MINI MONTHLY CALENDAR
// ==========================================
function renderSidebarCalendar() {
  var el = document.getElementById('sidebarCalendar');
  if (!el) return;

  var y = state.calYear;
  var m = state.calMonth;
  var todayIso = getTodayIso();
  var dotSet = new Set(state.monthDots || []);

  var firstDay = new Date(y, m - 1, 1);
  var startOffset = (firstDay.getDay() + 6) % 7;
  var daysInMonth = new Date(y, m, 0).getDate();
  var prevMonthDays = new Date(y, m - 1, 0).getDate();

  var cells = [];
  for (var i = startOffset - 1; i >= 0; i--) {
    var dNum = prevMonthDays - i;
    cells.push({ iso: toIsoDate(new Date(y, m - 2, dNum)), num: dNum, other: true });
  }
  for (var d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: y + '-' + pad2(m) + '-' + pad2(d), num: d, other: false });
  }
  while (cells.length % 7 !== 0) {
    var nextIdx = cells.length - (startOffset + daysInMonth) + 1;
    cells.push({ iso: toIsoDate(new Date(y, m, nextIdx)), num: nextIdx, other: true });
  }

  var selDisplay = state.selectedDate ? formatDDMMYYYY(state.selectedDate) : 'TODAY';
  el.innerHTML =
    '<div class="cal-header">' +
      '<button type="button" class="btn btn-xs mono" onclick="changeCalMonth(-1)">&lt;</button>' +
      '<span class="cal-month-title mono">' + y + ' / ' + pad2(m) + '</span>' +
      '<button type="button" class="btn btn-xs mono" onclick="changeCalMonth(1)">&gt;</button>' +
    '</div>' +
    '<div class="cal-weekdays mono">' +
      '<span>MO</span><span>TU</span><span>WE</span><span>TH</span><span>FR</span><span>SA</span><span>SU</span>' +
    '</div>' +
    '<div class="cal-days mono">' +
      cells.map(function (c) {
        var cls = [
          'cal-day',
          c.other ? 'other-month' : '',
          c.iso === todayIso ? 'is-today' : '',
          c.iso === state.selectedDate ? 'is-selected' : ''
        ].join(' ');
        return '<button type="button" class="' + cls + '" onclick="selectCalendarDate(\'' + c.iso + '\')" title="View week">' +
          '<span>' + c.num + '</span>' +
          (dotSet.has(c.iso) ? '<span class="cal-dot"></span>' : '<span style="height:4px;"></span>') +
        '</button>';
      }).join('') +
    '</div>' +
    '<div class="cal-footer mono">' +
      '<span>' + selDisplay + '</span>' +
      '<button type="button" class="btn btn-xs btn-soft mono" onclick="openEventModal(\'' + (state.selectedDate || todayIso) + '\')">+ EVENT</button>' +
    '</div>';
}

function changeCalMonth(delta) {
  var m = state.calMonth + delta;
  var y = state.calYear;
  if (m < 1) { m = 12; y--; }
  if (m > 12) { m = 1; y++; }
  state.calYear = y;
  state.calMonth = m;
  renderSidebarCalendar();

  if (!isAppsScript()) return;
  getBackendRun()
    .withSuccessHandler(function (dots) {
      state.monthDots = dots || [];
      renderSidebarCalendar();
    })
    .getMonthEventDates(y, m);
}

function selectCalendarDate(isoDate) {
  state.selectedDate = isoDate;
  state.scheduleMode = 'week';
  var range = getWeekRangeFromIso(isoDate);
  state.rangeLabel = 'WEEK: ' + formatShortDDMM(range.monDate) + ' - ' + formatShortDDMM(range.sunDate);
  renderSidebarCalendar();

  if (state.activeTab !== 'schedule') switchTab('schedule');
  setLoading(true, 'LOADING WEEK...');

  if (!isAppsScript()) {
    state.events = mockStore.events.filter(function (e) {
      return e.dateKey >= range.monDate && e.dateKey <= range.sunDate;
    });
    setLoading(false, 'PREVIEW MODE');
    renderCurrentView();
    return;
  }

  getBackendRun()
    .withSuccessHandler(function (events) {
      state.events = events || [];
      setLoading(false, 'UPDATED ' + state.updatedAt);
      renderCurrentView();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'ERROR');
      showToast('Week load failed: ' + (err.message || err), false);
    })
    .getCalendarEvents(range.startIso, range.endIso);
}

// ==========================================
// 8. MAIN VIEW DISPATCHER
// ==========================================
function renderCurrentView(force) {
  if (state.activeTab === 'link' && !force && isEditingLinkForm()) {
    state.linkRenderDeferred = true;
    return;
  }
  var container = document.getElementById('viewContainer');
  if (state.activeTab === 'overview') renderOverview(container);
  else if (state.activeTab === 'alerts') renderAlerts(container);
  else if (state.activeTab === 'inbox') renderInbox(container);
  else if (state.activeTab === 'briefs') renderBriefs(container);
  else if (state.activeTab === 'link') renderLinkView(container);
  else if (state.activeTab === 'settings') renderSettingsView(container);
  else renderScheduleView(container);
}

// ==========================================
// 9. OVERVIEW MODULE (COMPACT DIGEST + DYNAMIC HIDE)
// ==========================================
function scrollToSection(sectionId) {
  var target = document.getElementById(sectionId);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  target.classList.remove('section-flash');
  void target.offsetWidth;
  target.classList.add('section-flash');
}

function handleOverviewMetricClick(sectionId, fallbackTab) {
  if (document.getElementById(sectionId)) {
    scrollToSection(sectionId);
  } else if (fallbackTab) {
    switchTab(fallbackTab);
  }
}

function renderOverview(container) {
  var todayIso = getTodayIso();
  var tmrIso = getTomorrowIso();

  var unreadInboxAll = state.inbox.filter(function (m) { return m.isUnread; });
  var recentInbox = unreadInboxAll.slice(0, 3);
  var todayEvents = state.events.filter(function (e) { return e.dateKey === todayIso; });
  var todayTmrEvents = state.events.filter(function (e) { return e.dateKey === todayIso || e.dateKey === tmrIso; });
  var priorityTasks = state.tasks.filter(function (t) { return t.due && t.due <= todayIso; });
  var urgentAlerts = state.alerts.slice(0, 3);
  var unreadBriefsAll = state.briefs.filter(function (b) { return !state.readBriefIds.has(b.rowIndex); });
  var latestBriefs = unreadBriefsAll.slice(0, 3);

  var sections = [];

  if (urgentAlerts.length > 0) {
    var alertsHtml = '<div class="ov-list">' + urgentAlerts.map(function (item, idx) {
      return wrapSwipeCard('alert', String(item.rowIndex),
        '<article class="ov-row is-alert swipe-card" data-swipe-type="alert" data-swipe-id="' + item.rowIndex + '">' +
        '<div class="ov-row-top mono">' +
          '<div class="ov-row-meta">' +
            '<span class="tag tag-danger">' + escapeHtml(item.type || 'ALERT') + '</span>' +
            '<span class="date-text">' + escapeHtml(item.time) + '</span>' +
          '</div>' +
          '<div class="ov-row-actions">' +
            '<button id="ov-al-btn-' + item.rowIndex + '" type="button" class="btn btn-xs mono" onclick="toggleOverviewAlert(' + item.rowIndex + ')">READ</button>' +
            '<button type="button" class="btn btn-xs btn-danger mono" onclick="handleAlert(' + item.rowIndex + ')">DONE</button>' +
          '</div>' +
        '</div>' +
        '<div class="ov-row-title" onclick="toggleOverviewAlert(' + item.rowIndex + ')">' + escapeHtml(item.title) + '</div>' +
        (item.summary ? '<div class="ov-row-sub">' + escapeHtml(item.summary) + '</div>' : '') +
        '<div id="ov-al-panel-' + item.rowIndex + '" class="expand-panel">' +
          '<div id="ov-al-body-' + item.rowIndex + '"></div>' +
        '</div>' +
      '</article>');
    }).join('') + '</div>';

    sections.push(
      '<section id="sec-alerts" class="panel-box ov-panel panel-alert">' +
        '<div class="section-header">' +
          '<div class="section-title mono">URGENT ALERTS <span class="ov-count-badge is-danger">' + state.alerts.length + '</span></div>' +
          '<button type="button" class="btn btn-xs btn-danger mono" onclick="switchTab(\'alerts\')">VIEW ALL →</button>' +
        '</div>' +
        alertsHtml +
      '</section>'
    );
  }

  if (latestBriefs.length > 0) {
    var briefsHtml = '<div class="ov-list">' + latestBriefs.map(function (b) {
      var isEmail = b.link && b.link.indexOf('mail.google.com') !== -1;
      var detailText = (b.fullContent && b.fullContent.trim()) ? b.fullContent : (b.summary || 'No details.');
      var totalImgs = (b.imageUrl ? 1 : 0) + (Array.isArray(b.extraImages) ? b.extraImages.length : 0);
      var desktopThumb = b.imageUrl
        ? '<img class="ov-brief-thumb" src="' + escapeHtml(b.imageUrl) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onclick="toggleOverviewBrief(' + b.rowIndex + ')" onerror="this.style.display=\'none\'" />'
        : '';
      return wrapSwipeCard('brief', String(b.rowIndex),
        '<article class="ov-row swipe-card" id="ov-br-card-' + b.rowIndex + '" data-swipe-type="brief" data-swipe-id="' + b.rowIndex + '">' +
        '<div class="ov-brief-split">' +
          '<div class="ov-brief-main">' +
            '<div class="ov-row-top mono">' +
              '<div class="ov-row-meta">' +
                '<span class="tag tag-accent">' + escapeHtml(b.category) + '</span>' +
                (b.topic ? '<span class="tag">' + escapeHtml(b.topic) + '</span>' : '') +
                (totalImgs > 0 ? '<span class="tag">IMG ×' + totalImgs + '</span>' : '') +
                '<span class="date-text">' + escapeHtml(b.date) + '</span>' +
              '</div>' +
              '<div class="ov-row-actions">' +
                '<button id="ov-br-btn-' + b.rowIndex + '" type="button" class="btn btn-xs btn-soft mono" onclick="toggleOverviewBrief(' + b.rowIndex + ')">READ</button>' +
                '<button id="ov-br-read-btn-' + b.rowIndex + '" type="button" class="btn btn-xs mono" title="Mark read" onclick="toggleBriefRead(' + b.rowIndex + ')">✓</button>' +
              '</div>' +
            '</div>' +
            '<div class="ov-row-title" onclick="toggleOverviewBrief(' + b.rowIndex + ')">' + escapeHtml(b.title) + '</div>' +
          '</div>' +
          desktopThumb +
        '</div>' +
        '<div id="ov-br-panel-' + b.rowIndex + '" class="expand-panel">' +
          (isEmail
            ? '<div id="ov-br-body-' + b.rowIndex + '"></div>'
            : buildBriefExpandedContentHtml(b, detailText)
          ) +
        '</div>' +
      '</article>');
    }).join('') + '</div>';

    sections.push(
      '<section id="sec-briefs" class="panel-box ov-panel">' +
        '<div class="section-header">' +
          '<div class="section-title mono">LATEST BRIEFS <span class="ov-count-badge">' + unreadBriefsAll.length + '</span></div>' +
          '<button type="button" class="btn btn-xs mono" onclick="switchTab(\'briefs\')">VIEW ALL →</button>' +
        '</div>' +
        briefsHtml +
      '</section>'
    );
  }

  if (recentInbox.length > 0) {
    var inboxHtml = '<div class="ov-list">' + recentInbox.map(function (item) {
      var tid = escapeHtml(item.threadId);
      return wrapSwipeCard('inbox', tid,
        '<article class="ov-row is-unread swipe-card" id="ov-inb-card-' + tid + '" data-swipe-type="inbox" data-swipe-id="' + tid + '">' +
        '<div class="ov-row-top mono">' +
          '<div class="ov-row-meta">' +
            '<span class="unread-dot"></span>' +
            '<span class="ov-sender">' + escapeHtml(item.sender) + '</span>' +
            '<span class="date-text">' + escapeHtml(item.dateDisplay || '') + '</span>' +
          '</div>' +
          '<div class="ov-row-actions">' +
            '<button id="ov-inb-btn-' + tid + '" type="button" class="btn btn-xs btn-soft mono" onclick="toggleOverviewInbox(\'' + tid + '\')">READ</button>' +
            '<button type="button" class="btn btn-xs mono" title="Mark read" onclick="toggleInboxReadStatus(\'' + tid + '\', true)">✓</button>' +
            '<button type="button" class="btn btn-xs btn-danger mono" title="Archive" onclick="archiveInboxItem(\'' + tid + '\')">ARC</button>' +
          '</div>' +
        '</div>' +
        '<div class="ov-row-title" onclick="toggleOverviewInbox(\'' + tid + '\')">' + escapeHtml(item.subject) + '</div>' +
        '<div id="ov-inb-panel-' + tid + '" class="expand-panel">' +
          '<div id="ov-inb-body-' + tid + '"></div>' +
        '</div>' +
      '</article>');
    }).join('') + '</div>';

    sections.push(
      '<section id="sec-inbox" class="panel-box ov-panel">' +
        '<div class="section-header">' +
          '<div class="section-title mono">RECENT INBOX <span class="ov-count-badge">' + unreadInboxAll.length + '</span></div>' +
          '<button type="button" class="btn btn-xs mono" onclick="switchTab(\'inbox\')">VIEW ALL →</button>' +
        '</div>' +
        inboxHtml +
      '</section>'
    );
  }

  if (todayTmrEvents.length > 0) {
    var eventsHtml = '<div class="ov-list">' + todayTmrEvents.map(function (ev) {
      var dayTag = ev.dateKey === todayIso ? 'TODAY' : 'TOMORROW';
      var catBadge = ev.colorId && COLOR_LABEL_MAP[String(ev.colorId)]
        ? '<span class="tag tag-accent">' + COLOR_LABEL_MAP[String(ev.colorId)] + '</span>'
        : '';
      return '<div class="ov-event-row" style="border-left-color:' + escapeHtml(ev.colorHex || '#039BE5') + ';">' +
        '<div class="ov-row-top mono" style="margin-bottom:2px;">' +
          '<span class="event-time">' + dayTag + ' · ' + (ev.isAllDay ? 'ALL DAY' : escapeHtml(ev.startTime + (ev.endTime ? ' - ' + ev.endTime : ''))) + '</span>' +
          '<div class="event-tags">' +
            '<span class="tag">' + escapeHtml(ev.calendarTag) + '</span>' +
            catBadge +
          '</div>' +
        '</div>' +
        '<div class="ov-row-title" style="cursor:default;">' + escapeHtml(ev.title) +
          (ev.location ? ' <span class="ov-event-loc">@ ' + escapeHtml(ev.location) + '</span>' : '') +
        '</div>' +
      '</div>';
    }).join('') + '</div>';

    sections.push(
      '<section id="sec-events" class="panel-box ov-panel">' +
        '<div class="section-header">' +
          '<div class="section-title mono">TODAY &amp; TOMORROW <span class="ov-count-badge">' + todayTmrEvents.length + '</span></div>' +
          '<button type="button" class="btn btn-xs mono" onclick="switchTab(\'schedule\')">VIEW ALL →</button>' +
        '</div>' +
        eventsHtml +
      '</section>'
    );
  }

  if (priorityTasks.length > 0) {
    var tasksHtml = '<div class="ov-list">' + priorityTasks.map(function (t) {
      var isOverdue = t.due < todayIso;
      return '<div class="task-row ov-task-row">' +
        '<div class="task-main">' +
          '<input class="task-check" type="checkbox" onclick="completeTaskItem(\'' + escapeHtml(t.id) + '\')" />' +
          '<div class="task-info">' +
            '<div class="task-title-line">' +
              '<span class="task-title">' + escapeHtml(t.title) + '</span>' +
              '<span class="task-due mono ' + (isOverdue ? 'overdue' : '') + '">' + (isOverdue ? 'OVERDUE · ' : 'TODAY · ') + escapeHtml(t.dueDisplay) + '</span>' +
            '</div>' +
            (t.notes ? '<div class="task-notes">' + escapeHtml(t.notes) + '</div>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';

    sections.push(
      '<section id="sec-tasks" class="panel-box ov-panel">' +
        '<div class="section-header">' +
          '<div class="section-title mono">PRIORITY TASKS <span class="ov-count-badge">' + priorityTasks.length + '</span></div>' +
          '<button type="button" class="btn btn-xs mono" onclick="switchTab(\'schedule\')">VIEW ALL →</button>' +
        '</div>' +
        tasksHtml +
      '</section>'
    );
  }

  var sectionsBodyHtml = sections.length > 0
    ? sections.join('')
    : '<div class="empty-box mono">ALL CLEAR // NO PENDING ALERTS, UNREAD INBOX, EVENTS, TASKS OR BRIEFS</div>';

  container.innerHTML =
    '<div class="overview-stack">' +
      '<!-- TOP 4-CARD STAT PANEL (SCROLL TO SECTION OR OPEN TAB IF 0) -->' +
      '<div class="metric-strip mono">' +
        '<button type="button" class="metric-tile ' + (unreadInboxAll.length === 0 ? 'is-zero' : '') + '" onclick="handleOverviewMetricClick(\'sec-inbox\', \'inbox\')">' +
          '<span class="metric-label"><span class="metric-prefix">UNREAD </span>INBOX</span>' +
          '<span class="metric-val">' + unreadInboxAll.length + '</span>' +
        '</button>' +
        '<button type="button" class="metric-tile ' + (todayTmrEvents.length === 0 ? 'is-zero' : '') + '" onclick="handleOverviewMetricClick(\'sec-events\', \'schedule\')">' +
          '<span class="metric-label"><span class="metric-prefix">TODAY </span>EVENTS</span>' +
          '<span class="metric-val">' + todayEvents.length + '</span>' +
        '</button>' +
        '<button type="button" class="metric-tile ' + (priorityTasks.length > 0 ? 'is-warn' : 'is-zero') + '" onclick="handleOverviewMetricClick(\'sec-tasks\', \'schedule\')">' +
          '<span class="metric-label"><span class="metric-prefix">DUE </span>TASKS</span>' +
          '<span class="metric-val">' + priorityTasks.length + '</span>' +
        '</button>' +
        '<button type="button" class="metric-tile ' + (unreadBriefsAll.length === 0 ? 'is-zero' : '') + '" onclick="handleOverviewMetricClick(\'sec-briefs\', \'briefs\')">' +
          '<span class="metric-label"><span class="metric-prefix">UNREAD </span>BRIEFS</span>' +
          '<span class="metric-val">' + unreadBriefsAll.length + '</span>' +
        '</button>' +
      '</div>' +
      sectionsBodyHtml +
    '</div>';
}

function toggleOverviewAlert(rowIndex) {
  var panel = document.getElementById('ov-al-panel-' + rowIndex);
  var bodyEl = document.getElementById('ov-al-body-' + rowIndex);
  var btn = document.getElementById('ov-al-btn-' + rowIndex);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (btn) btn.textContent = opening ? 'HIDE' : 'READ';
  if (opening) {
    var item = state.alerts.find(function (a) { return a.rowIndex === rowIndex; });
    if (item && item.link) {
      loadEmailBody('al_' + rowIndex, item.link, bodyEl);
      syncLinkedInboxReadLocal_(item.link);
    }
  }
}

function toggleOverviewInbox(threadId) {
  var panel = document.getElementById('ov-inb-panel-' + threadId);
  var bodyEl = document.getElementById('ov-inb-body-' + threadId);
  var btn = document.getElementById('ov-inb-btn-' + threadId);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (btn) btn.textContent = opening ? 'HIDE' : 'READ';
  if (opening) {
    var item = state.inbox.find(function (m) { return m.threadId === threadId; });
    if (!item) return;
    mountInboxEmail(item, bodyEl);
    if (item.isUnread) {
      markInboxReadLocallyAndSync(item, 'ov-inb-card-' + threadId);
    }
  }
}

function toggleOverviewBrief(rowIndex) {
  var card = document.getElementById('ov-br-card-' + rowIndex);
  var panel = document.getElementById('ov-br-panel-' + rowIndex);
  var bodyEl = document.getElementById('ov-br-body-' + rowIndex);
  var btn = document.getElementById('ov-br-btn-' + rowIndex);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (card) card.classList.toggle('is-expanded', opening);
  if (btn) btn.textContent = opening ? 'HIDE' : 'READ';
  if (opening) {
    var item = state.briefs.find(function (b) { return b.rowIndex === rowIndex; });
    if (!item) return;
    if (item.link && item.link.indexOf('mail.google.com') !== -1 && bodyEl) {
      loadEmailBody('br_' + rowIndex, item.link, bodyEl);
      syncLinkedInboxReadLocal_(item.link);
    }
    if (item.topic && isAppsScript()) getBackendRun().recordTopicClick(item.topic);
    markBriefReadLocallyAndSync(rowIndex, 'ov-br-card-' + rowIndex, 'ov-br-read-btn-' + rowIndex, '↺');
  }
}

// ==========================================
// 10. ALERTS, INBOX & BRIEFS MODULES
// ==========================================
function renderAlerts(container) {
  if (!state.alerts.length) {
    container.innerHTML = '<div class="empty-box mono">NO PENDING ALERTS // ALL CLEAR</div>';
    return;
  }
  container.innerHTML = '<div class="feed-list">' + state.alerts.map(function (item, idx) {
    return wrapSwipeCard('alert', String(item.rowIndex),
      '<article class="card is-alert swipe-card" data-swipe-type="alert" data-swipe-id="' + item.rowIndex + '">' +
      '<div class="card-meta mono">' +
        '<div class="meta-tags">' +
          '<span class="tag tag-index">AL-' + pad2(idx + 1) + '</span>' +
          '<span class="tag tag-accent">' + escapeHtml(item.type) + '</span>' +
        '</div>' +
        '<span class="date-text">' + escapeHtml(item.time) + '</span>' +
      '</div>' +
      '<h2 class="card-title">' + escapeHtml(item.title) + '</h2>' +
      '<p class="card-summary">' + escapeHtml(item.summary) + '</p>' +
      '<div class="card-actions">' +
        '<div class="action-group">' +
          '<button id="al-btn-' + item.rowIndex + '" class="btn btn-sm mono" onclick="toggleAlertBody(' + item.rowIndex + ')">READ EMAIL</button>' +
          (item.link ? '<a class="source-link mono" href="' + escapeHtml(item.link) + '" target="_blank" rel="noopener">OPEN IN GMAIL ↗</a>' : '') +
        '</div>' +
        '<button class="btn btn-sm btn-danger mono" onclick="handleAlert(' + item.rowIndex + ')">MARK HANDLED</button>' +
      '</div>' +
      '<div id="al-panel-' + item.rowIndex + '" class="expand-panel">' +
        '<div id="al-body-' + item.rowIndex + '"></div>' +
      '</div>' +
    '</article>');
  }).join('') + '</div>';
}

function setInboxFilter(f) {
  state.inboxFilter = f;
  renderCurrentView();
}

function renderInbox(container) {
  var unreadCount = state.inbox.filter(function (m) { return m.isUnread; }).length;
  var filterHtml = '<div class="filter-bar mono">' +
    '<button type="button" class="filter-pill ' + (state.inboxFilter === 'ALL' ? 'active' : '') + '" onclick="setInboxFilter(\'ALL\')">ALL (' + state.inbox.length + ')</button>' +
    '<button type="button" class="filter-pill ' + (state.inboxFilter === 'UNREAD' ? 'active' : '') + '" onclick="setInboxFilter(\'UNREAD\')">UNREAD (' + unreadCount + ')</button>' +
  '</div>';

  var list = state.inboxFilter === 'UNREAD'
    ? state.inbox.filter(function (m) { return m.isUnread; })
    : state.inbox;

  if (!list.length) {
    container.innerHTML = filterHtml + '<div class="empty-box mono">NO MATCHING EMAILS</div>';
    return;
  }

  container.innerHTML = filterHtml + '<div class="feed-list">' + list.map(function (item) {
    var tid = escapeHtml(item.threadId);
    var url = item.gmailUrl || item.link || '';
    var articleHtml = '<article class="inbox-card ' + (item.isUnread ? 'is-unread swipe-card' : '') + '" id="inb-card-' + tid + '"' +
      (item.isUnread ? ' data-swipe-type="inbox" data-swipe-id="' + tid + '"' : '') + '>' +
      '<div class="inbox-header" onclick="toggleInboxBody(\'' + tid + '\')">' +
        '<div class="inbox-top-row">' +
          '<div class="inbox-sender-wrap">' +
            (item.isUnread ? '<span class="unread-dot"></span>' : '') +
            '<span class="inbox-sender">' + escapeHtml(item.sender) + '</span>' +
          '</div>' +
          '<span class="date-text mono">' + escapeHtml(item.dateDisplay || '') + '</span>' +
        '</div>' +
        '<div class="inbox-subject">' + escapeHtml(item.subject) + '</div>' +
        '<div class="inbox-snippet">' + escapeHtml(item.snippet) + '</div>' +
      '</div>' +
      '<div class="card-actions">' +
        '<div class="action-group">' +
          '<button id="inb-btn-' + tid + '" class="btn btn-sm btn-soft mono" onclick="toggleInboxBody(\'' + tid + '\')">READ EMAIL</button>' +
          (url ? '<a class="source-link mono" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">OPEN IN GMAIL ↗</a>' : '') +
        '</div>' +
        '<div class="action-group">' +
          '<button id="inb-read-btn-' + tid + '" class="btn btn-sm mono" onclick="toggleInboxReadStatus(\'' + tid + '\', ' + (item.isUnread ? 'true' : 'false') + ')">' + (item.isUnread ? 'MARK READ' : 'MARK UNREAD') + '</button>' +
          '<button class="btn btn-sm btn-danger mono" onclick="archiveInboxItem(\'' + tid + '\')">ARCHIVE</button>' +
        '</div>' +
      '</div>' +
      '<div id="inb-panel-' + tid + '" class="expand-panel">' +
        '<div id="inb-body-' + tid + '"></div>' +
      '</div>' +
    '</article>';
    return item.isUnread ? wrapSwipeCard('inbox', tid, articleHtml) : articleHtml;
  }).join('') + '</div>';
}

function formatBriefRichHtml(text) {
  var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  var out = [];
  var bullets = [];
  var flushBullets = function () {
    if (!bullets.length) return;
    out.push('<ul class="brief-rich-list">' + bullets.join('') + '</ul>');
    bullets = [];
  };
  lines.forEach(function (rawLine) {
    var line = rawLine.trim();
    if (!line) {
      flushBullets();
      return;
    }
    var bm = line.match(/^(?:[-•*]|\d+\.)\s+(.*)$/);
    if (bm) {
      var body = bm[1].trim();
      var leadMatch = body.match(/^([^:：]{2,36})([:：])\s*(.+)$/);
      if (leadMatch) {
        bullets.push('<li><strong>' + escapeHtml(leadMatch[1] + leadMatch[2]) + '</strong> ' + escapeHtml(leadMatch[3]) + '</li>');
      } else {
        bullets.push('<li>' + escapeHtml(body) + '</li>');
      }
    } else {
      flushBullets();
      out.push('<p class="brief-rich-p">' + escapeHtml(line) + '</p>');
    }
  });
  flushBullets();
  return '<div class="brief-rich-body">' + (out.join('') || escapeHtml(text || 'No details available.')) + '</div>';
}

function openImageLightbox(url, title) {
  var modal = document.getElementById('imageLightbox');
  var img = document.getElementById('lightboxImgEl');
  var cap = document.getElementById('lightboxTitle');
  var link = document.getElementById('lightboxOriginalLink');
  if (!modal || !img || !url) return;
  img.src = url;
  if (cap) cap.textContent = title || 'IMAGE PREVIEW';
  if (link) link.href = url;
  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
}

function handleGalleryImgError(imgEl) {
  if (!imgEl) return;
  imgEl.style.display = 'none';
  var wrap = imgEl.closest('.brief-gallery-wrap');
  if (!wrap) return;
  var visible = Array.prototype.slice.call(wrap.querySelectorAll('.brief-gallery-tile')).filter(function (el) {
    return el.style.display !== 'none';
  });
  if (visible.length === 0) {
    wrap.style.display = 'none';
  }
}

function buildBriefExpandedContentHtml(item, detailText) {
  var safeTitleAttr = escapeHtml(item.title || 'Image Preview').replace(/'/g, '&#39;');
  var coverHtml = '';
  if (item.imageUrl) {
    var safeCoverUrl = escapeHtml(item.imageUrl).replace(/'/g, '&#39;');
    coverHtml = '<img class="brief-cover" src="' + safeCoverUrl + '" alt="" loading="lazy" referrerpolicy="no-referrer" onclick="openImageLightbox(\'' + safeCoverUrl + '\', \'' + safeTitleAttr + '\')" onerror="this.style.display=\'none\'" />';
  }
  var extras = Array.isArray(item.extraImages) ? item.extraImages.filter(Boolean).slice(0, 3) : [];
  var galleryHtml = '';
  if (extras.length > 0) {
    var tiles = extras.map(function (u, i) {
      var safeU = escapeHtml(u).replace(/'/g, '&#39;');
      return '<img class="brief-gallery-tile" src="' + safeU + '" alt="" loading="lazy" referrerpolicy="no-referrer" onclick="openImageLightbox(\'' + safeU + '\', \'' + safeTitleAttr + ' (' + (i + 1) + '/' + extras.length + ')\')" onerror="handleGalleryImgError(this)" />';
    }).join('');
    galleryHtml = '<div class="brief-gallery-wrap">' +
      '<div class="brief-gallery-label mono">ARTICLE PHOTOS (' + extras.length + ') // TAP TO ZOOM</div>' +
      '<div class="brief-gallery-grid ' + (extras.length === 1 ? 'is-single' : '') + '">' + tiles + '</div>' +
    '</div>';
  }
  return coverHtml + formatBriefRichHtml(detailText) + galleryHtml;
}

function renderBriefs(container) {
  if (!state.briefs.length) {
    container.innerHTML = '<div class="empty-box mono">NO UNREAD BRIEFS // ALL CAUGHT UP</div>';
    return;
  }

  var cats = ['ALL'];
  state.briefs.forEach(function (b) {
    if (b.category && cats.indexOf(b.category) === -1) cats.push(b.category);
  });

  var filtered = state.briefFilter === 'ALL'
    ? state.briefs
    : state.briefs.filter(function (b) { return b.category === state.briefFilter; });

  var filterHtml = '<div class="filter-bar mono">' + cats.map(function (c) {
    return '<button type="button" class="filter-pill ' + (state.briefFilter === c ? 'active' : '') + '" onclick="setBriefFilter(\'' + escapeHtml(c) + '\')">' + escapeHtml(c) + '</button>';
  }).join('') + '</div>';

  container.innerHTML = filterHtml + '<div class="feed-list">' + filtered.map(function (item, idx) {
    var isEmail = item.link && item.link.indexOf('mail.google.com') !== -1;
    var isRead = state.readBriefIds.has(item.rowIndex);
    var detailText = (item.fullContent && item.fullContent.trim()) ? item.fullContent : (item.summary || 'No details available.');
    var totalImgs = (item.imageUrl ? 1 : 0) + (Array.isArray(item.extraImages) ? item.extraImages.length : 0);
    var cardThumb = item.imageUrl
      ? '<img class="brief-card-thumb" src="' + escapeHtml(item.imageUrl) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onclick="toggleBriefBody(' + item.rowIndex + ')" onerror="this.style.display=\'none\'" />'
      : '';

    var cardHtml = '<article class="card ' + (isRead ? 'is-read' : 'swipe-card') + '" id="br-card-' + item.rowIndex + '"' +
      (!isRead ? ' data-swipe-type="brief" data-swipe-id="' + item.rowIndex + '"' : '') + '>' +
      '<div class="brief-card-head">' +
        '<div class="brief-card-main">' +
          '<div class="card-meta mono">' +
            '<div class="meta-tags">' +
              '<span class="tag tag-index">BR-' + pad2(idx + 1) + '</span>' +
              '<span class="tag tag-accent">' + escapeHtml(item.category) + '</span>' +
              (item.topic ? '<span class="tag">' + escapeHtml(item.topic) + '</span>' : '') +
              (totalImgs > 1 ? '<span class="tag">' + totalImgs + ' PHOTOS</span>' : '') +
            '</div>' +
            '<span class="date-text">' + escapeHtml(item.date) + '</span>' +
          '</div>' +
          '<h2 class="card-title" style="cursor:pointer;" onclick="toggleBriefBody(' + item.rowIndex + ')">' + escapeHtml(item.title) + '</h2>' +
          '<p class="card-summary">' + escapeHtml(item.summary) + '</p>' +
        '</div>' +
        cardThumb +
      '</div>' +
      '<div class="card-actions">' +
        '<div class="action-group">' +
          '<button id="br-btn-' + item.rowIndex + '" class="btn btn-sm btn-soft mono" onclick="toggleBriefBody(' + item.rowIndex + ')">EXPAND</button>' +
          (item.link ? '<a class="source-link mono" href="' + escapeHtml(item.link) + '" target="_blank" rel="noopener">' + (isEmail ? 'GMAIL ↗' : 'SOURCE ↗') + '</a>' : '') +
        '</div>' +
        '<button id="br-read-btn-' + item.rowIndex + '" class="btn btn-sm mono" onclick="toggleBriefRead(' + item.rowIndex + ')">' + (isRead ? 'UNDO' : 'MARK READ') + '</button>' +
      '</div>' +
      '<div id="br-panel-' + item.rowIndex + '" class="expand-panel">' +
        (isEmail
          ? '<div id="br-body-' + item.rowIndex + '"></div>'
          : buildBriefExpandedContentHtml(item, detailText)
        ) +
      '</div>' +
    '</article>';
    return isRead ? cardHtml : wrapSwipeCard('brief', String(item.rowIndex), cardHtml);
  }).join('') + '</div>';
}

function setBriefFilter(cat) {
  state.briefFilter = cat;
  renderCurrentView();
}

// Email Iframe & Actions
function mountEmailIframe(containerEl, html) {
  containerEl.innerHTML = '';
  var iframe = document.createElement('iframe');
  iframe.className = 'email-frame';
  iframe.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox allow-same-origin');
  iframe.srcdoc = html || '<p style="font-family:sans-serif;padding:12px;">(Empty email body)</p>';
  iframe.onload = function () {
    try {
      var h = iframe.contentDocument.documentElement.scrollHeight;
      if (h > 100) iframe.style.height = Math.min(h + 24, 720) + 'px';
    } catch (e) {}
  };
  containerEl.appendChild(iframe);
}

function loadEmailBody(cacheKey, link, containerEl) {
  if (state.emailCache[cacheKey]) {
    mountEmailIframe(containerEl, state.emailCache[cacheKey]);
    return;
  }
  if (!isAppsScript()) {
    var mockHtml = '<div style="font-family:sans-serif;padding:16px;color:#111;line-height:1.6;"><h3 style="margin-top:0;">Native HTML Email Preview</h3><p>This sandboxed iframe safely renders the original email layout and images.</p></div>';
    state.emailCache[cacheKey] = mockHtml;
    mountEmailIframe(containerEl, mockHtml);
    return;
  }
  containerEl.innerHTML = '<div class="mono" style="font-size:11px;color:var(--text-muted);padding:8px 0;">LOADING EMAIL...</div>';
  getBackendRun()
    .withSuccessHandler(function (html) {
      state.emailCache[cacheKey] = html;
      mountEmailIframe(containerEl, html);
    })
    .withFailureHandler(function (err) {
      containerEl.innerHTML = '<div class="mono" style="font-size:11px;color:var(--danger);">ERROR: ' + escapeHtml(err.message || err) + '</div>';
    })
    .getEmailBody(link);
}

function mountInboxEmail(item, bodyEl) {
  var cacheKey = 'inb_' + item.threadId;
  if (state.emailCache[cacheKey]) {
    mountEmailIframe(bodyEl, state.emailCache[cacheKey]);
    return;
  }
  if (item.htmlBody) {
    state.emailCache[cacheKey] = item.htmlBody;
    mountEmailIframe(bodyEl, item.htmlBody);
    return;
  }
  if (isAppsScript() && item.threadId) {
    bodyEl.innerHTML = '<div class="mono" style="font-size:11px;color:var(--text-muted);padding:8px 0;">LOADING EMAIL...</div>';
    getBackendRun()
      .withSuccessHandler(function (html) {
        state.emailCache[cacheKey] = html;
        item.htmlBody = html;
        mountEmailIframe(bodyEl, html);
      })
      .withFailureHandler(function (err) {
        bodyEl.innerHTML = '<div class="mono" style="font-size:11px;color:var(--danger);">ERROR: ' + escapeHtml(err.message || err) + '</div>';
      })
      .getInboxEmailBody(item.threadId);
    return;
  }
  if (item.gmailUrl || item.link) {
    loadEmailBody(cacheKey, item.gmailUrl || item.link, bodyEl);
  } else {
    mountEmailIframe(bodyEl, '<p style="font-family:sans-serif;padding:12px;">' + escapeHtml(item.snippet || '(Empty)') + '</p>');
  }
}

function syncLinkedInboxReadLocal_(link) {
  if (!link) return;
  var m = String(link).match(/#(?:inbox|all|label\/[^\/]+)\/([a-zA-Z0-9]+)/);
  if (!m || !m[1]) return;
  var msgId = m[1];
  var changed = false;
  state.inbox.forEach(function (item) {
    if (item.isUnread && (item.threadId === msgId || (item.gmailUrl && item.gmailUrl.indexOf(msgId) !== -1))) {
      item.isUnread = false;
      changed = true;
    }
  });
  if (changed) {
    updateNavCounts();
    saveUiCache();
  }
}

function markInboxReadLocallyAndSync(item, cardElementId) {
  item.isUnread = false;
  var cardEl = document.getElementById(cardElementId);
  if (cardEl) {
    cardEl.classList.remove('is-unread');
    var dot = cardEl.querySelector('.unread-dot');
    if (dot) dot.remove();
  }
  var readBtn = document.getElementById('inb-read-btn-' + item.threadId);
  if (readBtn) {
    readBtn.textContent = 'MARK UNREAD';
    readBtn.setAttribute('onclick', "toggleInboxReadStatus('" + escapeHtml(item.threadId) + "', false)");
  }
  updateNavCounts();
  saveUiCache();
  if (isAppsScript()) {
    getBackendRun().markEmailReadStatus(item.threadId, true);
  } else {
    var mItem = mockStore.inbox.find(function (m) { return m.threadId === item.threadId; });
    if (mItem) mItem.isUnread = false;
  }
}

function markBriefReadLocallyAndSync(rowIndex, cardElementId, readBtnId, undoLabel) {
  if (state.readBriefIds.has(rowIndex)) return;
  state.readBriefIds.add(rowIndex);
  state.lastDismissedBrief = rowIndex;
  var cardEl = document.getElementById(cardElementId);
  if (cardEl) cardEl.classList.add('is-read');
  var readBtn = document.getElementById(readBtnId);
  if (readBtn) {
    readBtn.textContent = undoLabel || 'UNDO';
    readBtn.setAttribute('title', 'Mark unread');
  }
  updateNavCounts();
  saveUiCache();
  if (isAppsScript()) {
    getBackendRun().markBriefRead(rowIndex);
  }
}

function toggleInboxBody(threadId) {
  var panel = document.getElementById('inb-panel-' + threadId);
  var bodyEl = document.getElementById('inb-body-' + threadId);
  var btn = document.getElementById('inb-btn-' + threadId);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (btn) btn.textContent = opening ? 'COLLAPSE' : 'READ EMAIL';
  if (opening) {
    var item = state.inbox.find(function (m) { return m.threadId === threadId; });
    if (!item) return;
    mountInboxEmail(item, bodyEl);
    if (item.isUnread) {
      markInboxReadLocallyAndSync(item, 'inb-card-' + threadId);
      showToast('Synced as read in Gmail', false);
    }
  }
}

function toggleInboxReadStatus(threadId, markAsRead) {
  var item = state.inbox.find(function (m) { return m.threadId === threadId; });
  if (!item) return;
  item.isUnread = !markAsRead;
  updateNavCounts();
  renderCurrentView();
  showToast(markAsRead ? 'Marked as read in Gmail' : 'Marked as unread in Gmail', false);

  if (isAppsScript()) getBackendRun().markEmailReadStatus(threadId, markAsRead);
  else {
    var mItem = mockStore.inbox.find(function (m) { return m.threadId === threadId; });
    if (mItem) mItem.isUnread = !markAsRead;
  }
}

function archiveInboxItem(threadId) {
  state.inbox = state.inbox.filter(function (m) { return m.threadId !== threadId; });
  updateNavCounts();
  renderCurrentView();
  showToast('Thread archived in Gmail', false);
  if (isAppsScript()) getBackendRun().archiveEmailThread(threadId);
  else mockStore.inbox = mockStore.inbox.filter(function (m) { return m.threadId !== threadId; });
}

function toggleAlertBody(rowIndex) {
  var panel = document.getElementById('al-panel-' + rowIndex);
  var bodyEl = document.getElementById('al-body-' + rowIndex);
  var btn = document.getElementById('al-btn-' + rowIndex);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  btn.textContent = opening ? 'COLLAPSE' : 'READ EMAIL';
  if (opening) {
    var item = state.alerts.find(function (a) { return a.rowIndex === rowIndex; });
    if (item && item.link) {
      loadEmailBody('al_' + rowIndex, item.link, bodyEl);
      syncLinkedInboxReadLocal_(item.link);
    }
  }
}

function handleAlert(rowIndex) {
  flushPendingAlertCommit();
  var item = state.alerts.find(function (a) { return a.rowIndex === rowIndex; });
  if (item && item.link) syncLinkedInboxReadLocal_(item.link);
  state.alerts = state.alerts.filter(function (a) { return a.rowIndex !== rowIndex; });
  updateNavCounts();
  saveUiCache();
  renderCurrentView();
  showToast('Alert marked handled', false);
  if (isAppsScript()) getBackendRun().markAlertHandled(rowIndex);
}

function flushPendingAlertCommit() {
  if (!state.pendingAlertCommit) return;
  var pending = state.pendingAlertCommit;
  state.pendingAlertCommit = null;
  if (pending.timer) clearTimeout(pending.timer);
  if (pending.item && pending.item.link) syncLinkedInboxReadLocal_(pending.item.link);
  if (isAppsScript()) getBackendRun().markAlertHandled(pending.rowIndex);
}

function wrapSwipeCard(type, id, innerHtml) {
  var isAlert = type === 'alert';
  var label = isAlert ? 'DONE' : 'MARK READ';
  return '<div class="swipe-wrap ' + (isAlert ? 'is-alert-swipe' : '') + '">' +
    '<div class="swipe-bg mono" aria-hidden="true">' +
      '<span>✓ ' + label + '</span>' +
      '<span>' + label + ' ✓</span>' +
    '</div>' +
    innerHtml +
  '</div>';
}

function commitSwipeDismiss(type, rawId) {
  flushPendingAlertCommit();

  if (type === 'brief') {
    var rowIndex = Number(rawId);
    if (!rowIndex || state.readBriefIds.has(rowIndex)) return;
    state.readBriefIds.add(rowIndex);
    state.lastDismissedBrief = rowIndex;
    state.lastUndoAction = { type: 'brief', rowIndex: rowIndex };
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
    showToast('Marked as read', true);
    if (isAppsScript()) getBackendRun().markBriefRead(rowIndex);
    return;
  }

  if (type === 'inbox') {
    var threadId = String(rawId || '');
    var item = state.inbox.find(function (m) { return m.threadId === threadId; });
    if (!item) return;
    item.isUnread = false;
    state.lastUndoAction = { type: 'inbox', threadId: threadId };
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
    showToast('Marked as read in Gmail', true);
    if (isAppsScript()) getBackendRun().markEmailReadStatus(threadId, true);
    else {
      var mItem = mockStore.inbox.find(function (m) { return m.threadId === threadId; });
      if (mItem) mItem.isUnread = false;
    }
    return;
  }

  if (type === 'alert') {
    var alRow = Number(rawId);
    var idx = state.alerts.findIndex(function (a) { return a.rowIndex === alRow; });
    if (idx === -1) return;
    var removed = state.alerts[idx];
    state.alerts.splice(idx, 1);
    state.lastUndoAction = { type: 'alert', rowIndex: alRow, item: removed, idx: idx };
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
    showToast('Alert marked done', true);
    state.pendingAlertCommit = {
      rowIndex: alRow,
      item: removed,
      timer: setTimeout(function () {
        flushPendingAlertCommit();
      }, 5600)
    };
  }
}

function initSwipeToDismiss() {
  var root = document.getElementById('viewContainer');
  if (!root || root.dataset.swipeBound === '1') return;
  root.dataset.swipeBound = '1';

  var active = null;

  root.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1) return;
    if (e.target.closest('button, a, input, textarea, select, iframe')) return;
    var card = e.target.closest('.swipe-card');
    if (!card) return;
    if (card.classList.contains('is-expanded') || card.querySelector('.expand-panel.open')) return;
    var wrap = card.closest('.swipe-wrap');
    if (!wrap) return;

    var t = e.touches[0];
    var width = card.offsetWidth || 320;
    active = {
      card: card,
      wrap: wrap,
      startX: t.clientX,
      startY: t.clientY,
      dx: 0,
      width: width,
      threshold: Math.min(130, Math.max(84, width * 0.34)),
      axis: null,
      armed: false
    };
  }, { passive: true });

  root.addEventListener('touchmove', function (e) {
    if (!active || !e.touches || e.touches.length !== 1) return;
    var t = e.touches[0];
    var dx = t.clientX - active.startX;
    var dy = t.clientY - active.startY;

    if (!active.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        active.axis = 'y';
        return;
      }
      active.axis = 'x';
      active.card.classList.remove('is-returning');
      active.card.classList.add('is-dragging');
      active.wrap.classList.add('is-swiping');
    }

    if (active.axis !== 'x') return;
    e.preventDefault();

    active.dx = dx;
    var dampened = Math.max(-active.width * 0.85, Math.min(active.width * 0.85, dx));
    active.card.style.transform = 'translate3d(' + dampened + 'px, 0, 0)';

    var nowArmed = Math.abs(dx) >= active.threshold;
    if (nowArmed !== active.armed) {
      active.armed = nowArmed;
      active.wrap.classList.toggle('is-armed', nowArmed);
      if (nowArmed && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(10); } catch (vibErr) {}
      }
    }
  }, { passive: false });

  function finishTouch() {
    if (!active) return;
    var cur = active;
    active = null;
    cur.card.classList.remove('is-dragging');

    if (cur.axis !== 'x') return;

    if (cur.armed) {
      var dir = cur.dx >= 0 ? 1 : -1;
      var swipeType = cur.card.getAttribute('data-swipe-type');
      var swipeId = cur.card.getAttribute('data-swipe-id');
      cur.wrap.style.maxHeight = cur.wrap.offsetHeight + 'px';
      cur.card.classList.add('is-dismissing');
      cur.card.style.transform = 'translate3d(' + (dir * (cur.width + 32)) + 'px, 0, 0)';
      cur.card.style.opacity = '0';
      setTimeout(function () {
        cur.wrap.classList.add('is-collapsing');
      }, 150);
      setTimeout(function () {
        commitSwipeDismiss(swipeType, swipeId);
      }, 330);
    } else {
      cur.card.classList.add('is-returning');
      cur.card.style.transform = 'translate3d(0, 0, 0)';
      setTimeout(function () {
        cur.card.classList.remove('is-returning');
        cur.card.style.transform = '';
        cur.wrap.classList.remove('is-swiping', 'is-armed');
      }, 230);
    }
  }

  root.addEventListener('touchend', finishTouch, { passive: true });
  root.addEventListener('touchcancel', finishTouch, { passive: true });
  window.addEventListener('pagehide', flushPendingAlertCommit);
}

function toggleBriefBody(rowIndex) {
  var card = document.getElementById('br-card-' + rowIndex);
  var panel = document.getElementById('br-panel-' + rowIndex);
  var bodyEl = document.getElementById('br-body-' + rowIndex);
  var btn = document.getElementById('br-btn-' + rowIndex);
  if (!panel) return;
  var opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (card) card.classList.toggle('is-expanded', opening);
  btn.textContent = opening ? 'COLLAPSE' : 'EXPAND';
  if (opening) {
    var item = state.briefs.find(function (b) { return b.rowIndex === rowIndex; });
    if (!item) return;
    if (item.link && item.link.indexOf('mail.google.com') !== -1 && bodyEl) {
      loadEmailBody('br_' + rowIndex, item.link, bodyEl);
      syncLinkedInboxReadLocal_(item.link);
    }
    if (item.topic && isAppsScript()) getBackendRun().recordTopicClick(item.topic);
    markBriefReadLocallyAndSync(rowIndex, 'br-card-' + rowIndex, 'br-read-btn-' + rowIndex, 'UNDO');
  }
}

function toggleBriefRead(rowIndex) {
  var isCurrentlyRead = state.readBriefIds.has(rowIndex);
  if (isCurrentlyRead) {
    state.readBriefIds.delete(rowIndex);
    updateNavCounts();
    renderCurrentView();
    showToast('Marked unread', false);
    if (isAppsScript()) getBackendRun().unmarkBriefRead(rowIndex);
  } else {
    state.readBriefIds.add(rowIndex);
    state.lastDismissedBrief = rowIndex;
    state.lastUndoAction = { type: 'brief', rowIndex: rowIndex };
    updateNavCounts();
    renderCurrentView();
    showToast('Marked as read', true);
    if (isAppsScript()) getBackendRun().markBriefRead(rowIndex);
  }
}

function undoLastAction() {
  var act = state.lastUndoAction;
  if (!act && state.lastDismissedBrief !== null) {
    act = { type: 'brief', rowIndex: state.lastDismissedBrief };
  }
  if (!act) return;
  state.lastUndoAction = null;
  document.getElementById('toastBar').classList.remove('show');

  if (act.type === 'brief') {
    state.lastDismissedBrief = null;
    state.readBriefIds.delete(act.rowIndex);
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
    if (isAppsScript()) getBackendRun().unmarkBriefRead(act.rowIndex);
    return;
  }

  if (act.type === 'inbox') {
    var item = state.inbox.find(function (m) { return m.threadId === act.threadId; });
    if (item) item.isUnread = true;
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
    if (isAppsScript()) getBackendRun().markEmailReadStatus(act.threadId, false);
    else {
      var mItem = mockStore.inbox.find(function (m) { return m.threadId === act.threadId; });
      if (mItem) mItem.isUnread = true;
    }
    return;
  }

  if (act.type === 'alert') {
    if (state.pendingAlertCommit && state.pendingAlertCommit.rowIndex === act.rowIndex) {
      if (state.pendingAlertCommit.timer) clearTimeout(state.pendingAlertCommit.timer);
      state.pendingAlertCommit = null;
    }
    if (act.item && !state.alerts.some(function (a) { return a.rowIndex === act.rowIndex; })) {
      var insertAt = Math.max(0, Math.min(act.idx || 0, state.alerts.length));
      state.alerts.splice(insertAt, 0, act.item);
    }
    updateNavCounts();
    saveUiCache();
    renderCurrentView();
  }
}

function undoLastBrief() {
  undoLastAction();
}

// ==========================================
// 11. SCHEDULE MODULE (EVENTS + TASKS)
// ==========================================
function renderScheduleView(container) {
  var todayIso = getTodayIso();

  var groups = {};
  state.events.forEach(function (ev) {
    if (!groups[ev.dateKey]) groups[ev.dateKey] = [];
    groups[ev.dateKey].push(ev);
  });
  var dateKeys = Object.keys(groups).sort();

  var eventsHtml = dateKeys.length === 0
    ? '<div class="empty-box mono">NO EVENTS IN THIS RANGE</div>'
    : dateKeys.map(function (dk) {
        var evs = groups[dk];
        var first = evs[0];
        var prefix = dk === todayIso ? 'TODAY' : (first.dayOfWeek || '');
        return '<div class="day-group">' +
          '<div class="day-header mono">' + prefix + ' · ' + escapeHtml(first.dateDisplay) + '</div>' +
          '<div class="event-list">' +
            evs.map(function (ev) {
              var catBadge = ev.colorId && COLOR_LABEL_MAP[String(ev.colorId)]
                ? '<span class="tag tag-accent">' + COLOR_LABEL_MAP[String(ev.colorId)] + '</span>'
                : '';
              return '<div class="event-card" style="border-left-color:' + escapeHtml(ev.colorHex || '#039BE5') + ';">' +
                '<div class="event-row-1">' +
                  '<span class="event-time mono">' + (ev.isAllDay ? 'ALL DAY' : escapeHtml(ev.startTime + (ev.endTime ? ' - ' + ev.endTime : ''))) + '</span>' +
                  '<div class="event-tags mono">' +
                    '<span class="tag">' + escapeHtml(ev.calendarTag) + '</span>' +
                    catBadge +
                  '</div>' +
                '</div>' +
                '<div class="event-title">' + escapeHtml(ev.title) + '</div>' +
                (ev.location ? '<div class="event-loc">@ ' + escapeHtml(ev.location) + '</div>' : '') +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>';
      }).join('');

  var listTabsHtml = state.taskLists.map(function (l) {
    return '<button type="button" class="list-tab-btn mono ' + (l.id === state.activeListId ? 'active' : '') + '" onclick="switchTaskList(\'' + escapeHtml(l.id) + '\')">' +
      escapeHtml(l.title) +
    '</button>';
  }).join('');

  var buckets = { overdue: [], today: [], upcoming: [], nodate: [] };
  state.tasks.forEach(function (t) {
    if (!t.due) buckets.nodate.push(t);
    else if (t.due < todayIso) buckets.overdue.push(t);
    else if (t.due === todayIso) buckets.today.push(t);
    else buckets.upcoming.push(t);
  });

  var taskSections = [
    { title: 'OVERDUE', cls: 'is-overdue', items: buckets.overdue },
    { title: 'TODAY', cls: 'is-today', items: buckets.today },
    { title: 'UPCOMING', cls: '', items: buckets.upcoming },
    { title: 'NO DUE DATE', cls: '', items: buckets.nodate }
  ];

  var tasksHtml = !state.tasks.length
    ? '<div class="empty-box mono">NO ACTIVE TASKS</div>'
    : taskSections.filter(function (s) { return s.items.length > 0; }).map(function (s) {
        return '<div class="task-group-title mono ' + s.cls + '">' + s.title + ' (' + s.items.length + ')</div>' +
          s.items.map(function (t) {
            var isOverdue = t.due && t.due < todayIso;
            var tid = escapeHtml(t.id);
            return '<div class="task-row">' +
              '<div class="task-main">' +
                '<input class="task-check" type="checkbox" onclick="completeTaskItem(\'' + tid + '\')" />' +
                '<div class="task-info">' +
                  '<div class="task-title-line">' +
                    '<span class="task-title">' + escapeHtml(t.title) + '</span>' +
                    (t.dueDisplay ? '<span class="task-due mono ' + (isOverdue ? 'overdue' : '') + '">' + escapeHtml(t.dueDisplay) + '</span>' : '') +
                  '</div>' +
                  (t.notes ? '<div class="task-notes">' + escapeHtml(t.notes) + '</div>' : '') +
                '</div>' +
                '<button type="button" class="btn btn-xs btn-danger mono" onclick="deleteTaskItem(\'' + tid + '\')">DEL</button>' +
              '</div>' +
            '</div>';
          }).join('');
      }).join('');

  container.innerHTML =
    '<div class="schedule-grid">' +
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">' +
            '<span>EVENTS</span>' +
            '<span class="range-badge">' + escapeHtml(state.rangeLabel) + '</span>' +
          '</div>' +
          '<div class="action-group">' +
            '<button type="button" class="btn btn-sm mono" onclick="resetToNext7Days()">TODAY</button>' +
            '<button type="button" class="btn btn-sm btn-accent mono" onclick="openEventModal()">+ NEW EVENT</button>' +
          '</div>' +
        '</div>' +
        eventsHtml +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">GOOGLE TASKS</div>' +
        '</div>' +
        '<div class="list-tabs">' + listTabsHtml + '</div>' +
        '<div class="quick-add-box">' +
          '<input id="quickTaskTitle" class="input" type="text" placeholder="Quick add task..." onkeydown="if(event.key===\'Enter\')submitQuickTask()" />' +
          '<input id="quickTaskDue" class="input mono" type="date" />' +
          '<button type="button" class="btn btn-accent mono" onclick="submitQuickTask()">ADD</button>' +
        '</div>' +
        tasksHtml +
      '</section>' +
    '</div>';
}

// Event Modal & Actions (Native <dialog> + closedby fallback)
function openEventModal(isoDate) {
  var modal = document.getElementById('eventModal');
  if (!modal) return;
  document.getElementById('evTitle').value = '';
  document.getElementById('evDate').value = isoDate || state.selectedDate || getTodayIso();
  document.getElementById('evAllDay').checked = false;
  document.getElementById('evLocation').value = '';
  state.newEventColorId = '';
  toggleEventTimeInputs();
  renderEventColorPicker();
  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
  document.getElementById('evTitle').focus();
}

function closeEventModal() {
  var modal = document.getElementById('eventModal');
  if (modal && modal.open && typeof modal.close === 'function') {
    modal.close();
  }
}

// ==========================================
// 11.5 QUICK IDEA / FEEDBACK INBOX MODAL
// ==========================================
function openIdeaModal() {
  var modal = document.getElementById('ideaModal');
  if (!modal) return;
  var txt = document.getElementById('ideaContent');
  if (txt) txt.value = '';
  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
  loadIdeasList(false);
  if (txt) txt.focus();
}

function renderIdeaList() {
  var el = document.getElementById('ideaListContainer');
  if (!el) return;
  if (!state.ideas.length) {
    el.innerHTML = '<div class="mono" style="font-size:11px;color:var(--text-muted);padding:6px 0;">NO IDEAS IN QUEUE YET</div>';
    return;
  }
  el.innerHTML = state.ideas.slice(0, 12).map(function (it) {
    var isDone = it.status === 'DONE';
    var eid = escapeHtml(it.id);
    return '<div class="idea-item ' + (isDone ? 'is-done' : '') + '">' +
      '<div class="idea-item-top mono">' +
        '<div class="meta-tags">' +
          '<span class="tag ' + (it.mode === 'AUTO' ? 'tag-accent' : '') + '">' + escapeHtml(it.mode || 'PLAN') + '</span>' +
          '<span class="tag">' + escapeHtml(it.project || 'Kuroneko System') + '</span>' +
          '<span class="date-text">' + escapeHtml(it.time || '') + '</span>' +
        '</div>' +
        '<div class="action-group">' +
          '<button type="button" class="btn btn-xs mono" onclick="toggleIdeaDone(\'' + eid + '\', ' + (isDone ? 'false' : 'true') + ')">' + (isDone ? 'REOPEN' : 'DONE') + '</button>' +
          '<button type="button" class="btn btn-xs btn-danger mono" onclick="removeIdeaItem(\'' + eid + '\')">DEL</button>' +
        '</div>' +
      '</div>' +
      '<div class="idea-item-text">' + escapeHtml(it.content) + '</div>' +
      (it.note ? '<div class="mono" style="font-size:10.5px;color:var(--text-muted);">NOTE: ' + escapeHtml(it.note) + '</div>' : '') +
    '</div>';
  }).join('');
}

function loadIdeasList(forceRefresh) {
  if (!isAppsScript()) {
    if (!state.ideasLoaded) {
      state.ideas = [
        { id: 'IDEA-MOCK-1', time: formatDDMMYYYY(getTodayIso()) + ' 08:30', project: 'Kuroneko System', mode: 'PLAN', content: 'Preview mode sample idea: Add image gallery to newsletter cards', status: 'PENDING', note: '' }
      ];
      state.ideasLoaded = true;
    }
    renderIdeaList();
    return;
  }
  if (state.ideasLoaded && !forceRefresh) {
    renderIdeaList();
    return;
  }
  var el = document.getElementById('ideaListContainer');
  if (el) el.innerHTML = '<div class="mono" style="font-size:11px;color:var(--text-muted);padding:6px 0;">LOADING IDEAS...</div>';
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.ideas = Array.isArray(list) ? list : [];
      state.ideasLoaded = true;
      renderIdeaList();
    })
    .withFailureHandler(function (err) {
      if (el) el.innerHTML = '<div class="mono" style="font-size:11px;color:var(--danger);">LOAD FAILED: ' + escapeHtml(err.message || err) + '</div>';
    })
    .getIdeas();
}

function submitNewIdea() {
  var txt = document.getElementById('ideaContent');
  var proj = document.getElementById('ideaProject');
  var mode = document.getElementById('ideaMode');
  var btn = document.getElementById('ideaSubmitBtn');
  var content = txt ? txt.value.trim() : '';
  if (!content) {
    showToast('Please enter an idea or feedback first', false);
    if (txt) txt.focus();
    return;
  }
  var payload = {
    content: content,
    project: proj ? proj.value : 'Kuroneko System',
    mode: mode ? mode.value : 'PLAN'
  };

  if (!isAppsScript()) {
    state.ideas.unshift({
      id: 'IDEA-LOCAL-' + Date.now(),
      time: formatDDMMYYYY(getTodayIso()) + ' ' + pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()),
      project: payload.project,
      mode: payload.mode,
      content: payload.content,
      status: 'PENDING',
      note: ''
    });
    state.ideasLoaded = true;
    if (txt) txt.value = '';
    renderIdeaList();
    showToast('Idea saved (Preview Mode)', false);
    return;
  }

  if (btn) btn.disabled = true;
  getBackendRun()
    .withSuccessHandler(function (list) {
      if (btn) btn.disabled = false;
      state.ideas = Array.isArray(list) ? list : [];
      state.ideasLoaded = true;
      if (txt) txt.value = '';
      renderIdeaList();
      showToast('Idea saved to inbox queue', false);
    })
    .withFailureHandler(function (err) {
      if (btn) btn.disabled = false;
      showToast('Save idea failed: ' + (err.message || err), false);
    })
    .addIdea(payload);
}

function toggleIdeaDone(id, markDone) {
  var nextStatus = markDone ? 'DONE' : 'PENDING';
  if (!isAppsScript()) {
    state.ideas.forEach(function (it) { if (it.id === id) it.status = nextStatus; });
    renderIdeaList();
    return;
  }
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.ideas = Array.isArray(list) ? list : [];
      renderIdeaList();
      showToast(markDone ? 'Marked idea done' : 'Reopened idea', false);
    })
    .withFailureHandler(function (err) {
      showToast('Update failed: ' + (err.message || err), false);
    })
    .updateIdeaStatus(id, nextStatus);
}

function removeIdeaItem(id) {
  if (!isAppsScript()) {
    state.ideas = state.ideas.filter(function (it) { return it.id !== id; });
    renderIdeaList();
    return;
  }
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.ideas = Array.isArray(list) ? list : [];
      renderIdeaList();
      showToast('Idea deleted', false);
    })
    .withFailureHandler(function (err) {
      showToast('Delete failed: ' + (err.message || err), false);
    })
    .deleteIdea(id);
}

(function initDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  ['eventModal', 'connectModal', 'ideaModal', 'imageLightbox'].forEach(function (id) {
    var dialog = document.getElementById(id);
    if (!dialog) return;
  dialog.addEventListener('click', function (event) {
    if (event.target !== dialog) return;
    var rect = dialog.getBoundingClientRect();
    var isDialogContent = (
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width
    );
      if (!isDialogContent) dialog.close();
    });
  });
})();

function renderEventColorPicker() {
  var el = document.getElementById('eventColorPicker');
  if (!el) return;
  el.innerHTML = EVENT_COLORS.map(function (c) {
    return '<button type="button" class="color-chip ' + (state.newEventColorId === c.id ? 'active' : '') + '" onclick="selectEventColor(\'' + c.id + '\')">' +
      '<span class="color-swatch" style="background:' + c.hex + ';"></span>' +
      '<span>' + c.label + '</span>' +
    '</button>';
  }).join('');
}

function selectEventColor(colorId) {
  state.newEventColorId = colorId;
  renderEventColorPicker();
}

function toggleEventTimeInputs() {
  var allDay = document.getElementById('evAllDay').checked;
  document.getElementById('evTimeStartWrap').style.display = allDay ? 'none' : 'flex';
  document.getElementById('evTimeEndWrap').style.display = allDay ? 'none' : 'flex';
}

function resetToNext7Days() {
  state.scheduleMode = 'next7';
  state.selectedDate = '';
  var now = new Date();
  state.calYear = now.getFullYear();
  state.calMonth = now.getMonth() + 1;
  loadScheduleAndTasks();
}

function submitNewEvent() {
  var title = document.getElementById('evTitle').value.trim();
  var date = document.getElementById('evDate').value;
  var isAllDay = document.getElementById('evAllDay').checked;
  var startTime = document.getElementById('evStartTime').value || '09:00';
  var endTime = document.getElementById('evEndTime').value || '10:00';
  var location = document.getElementById('evLocation').value.trim();
  var calendarTarget = document.getElementById('evCalTarget').value;
  var colorId = state.newEventColorId;

  if (!title || !date) {
    showToast('Title and date are required', false);
    return;
  }

  var payload = { title: title, date: date, isAllDay: isAllDay, startTime: startTime, endTime: endTime, location: location, calendarTarget: calendarTarget, colorId: colorId };
  setLoading(true, 'SAVING EVENT...');

  if (!isAppsScript()) {
    var meta = EVENT_COLORS.find(function (c) { return c.id === colorId; }) || EVENT_COLORS[0];
    mockStore.events.push({
      id: 'mock_' + Date.now(),
      calendarTag: calendarTarget,
      title: title,
      dateKey: date,
      dateDisplay: formatDDMMYYYY(date),
      dayOfWeek: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(date + 'T00:00:00').getDay()],
      startTime: isAllDay ? 'ALL DAY' : startTime,
      endTime: isAllDay ? '' : endTime,
      isAllDay: isAllDay,
      location: location,
      colorId: colorId,
      colorHex: colorId ? meta.hex : (calendarTarget === 'Personal' ? '#33B679' : '#039BE5')
    });
    closeEventModal();
    setLoading(false, 'PREVIEW MODE');
    showToast('Event added (Preview)', false);
    loadScheduleAndTasks();
    return;
  }

  getBackendRun()
    .withSuccessHandler(function () {
      closeEventModal();
      setLoading(false, 'UPDATED ' + state.updatedAt);
      showToast('Event saved to Google Calendar', false);
      loadScheduleAndTasks();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'SAVE ERROR');
      showToast('Save failed: ' + (err.message || err), false);
    })
    .createCalendarEvent(payload);
}

// Tasks Actions
function switchTaskList(listId) {
  if (!listId || listId === state.activeListId) return;
  state.activeListId = listId;
  setLoading(true, 'LOADING LIST...');

  if (!isAppsScript()) {
    state.tasks = (mockStore.tasksByList[listId] || []).slice();
    updateNavCounts();
    setLoading(false, 'PREVIEW MODE');
    renderCurrentView();
    return;
  }

  getBackendRun()
    .withSuccessHandler(function (td) {
      state.taskLists = td.lists || state.taskLists;
      state.activeListId = td.activeListId || listId;
      state.tasks = td.tasks || [];
      updateNavCounts();
      setLoading(false, 'UPDATED ' + state.updatedAt);
      renderCurrentView();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'LIST ERROR');
      showToast('List switch failed: ' + (err.message || err), false);
    })
    .getTaskListsAndTasks(listId);
}

function submitQuickTask() {
  var titleEl = document.getElementById('quickTaskTitle');
  var dueEl = document.getElementById('quickTaskDue');
  var title = (titleEl ? titleEl.value : '').trim();
  var due = dueEl ? dueEl.value : '';
  if (!title) {
    showToast('Enter a task title', false);
    return;
  }
  var listId = state.activeListId;
  setLoading(true, 'ADDING TASK...');

  if (!isAppsScript()) {
    var newTask = { id: 't_' + Date.now(), title: title, notes: '', due: due, dueDisplay: formatDDMMYYYY(due) };
    if (!mockStore.tasksByList[listId]) mockStore.tasksByList[listId] = [];
    mockStore.tasksByList[listId].unshift(newTask);
    state.tasks = mockStore.tasksByList[listId].slice();
    updateNavCounts();
    setLoading(false, 'PREVIEW MODE');
    showToast('Task added', false);
    renderCurrentView();
    return;
  }

  var runner = getBackendRun()
    .withSuccessHandler(function () {
      showToast('Task added', false);
      loadScheduleAndTasks(listId);
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'ERROR');
      showToast('Add failed: ' + (err.message || err), false);
    });

  if (typeof runner.createTask === 'function') {
    runner.createTask(listId, { title: title, due: due, notes: '' });
  } else if (typeof runner.addTaskItem === 'function') {
    runner.addTaskItem(listId, { title: title, due: due, notes: '' });
  }
}

function completeTaskItem(taskId) {
  state.tasks = state.tasks.filter(function (t) { return t.id !== taskId; });
  updateNavCounts();
  renderCurrentView();
  showToast('Task completed', false);
  if (!isAppsScript()) {
    mockStore.tasksByList[state.activeListId] = state.tasks.slice();
    return;
  }
  if (typeof getBackendRun().completeTask === 'function') {
    getBackendRun().completeTask(state.activeListId, taskId);
  } else if (typeof getBackendRun().toggleTaskItem === 'function') {
    getBackendRun().toggleTaskItem(state.activeListId, taskId);
  }
}

function deleteTaskItem(taskId) {
  state.tasks = state.tasks.filter(function (t) { return t.id !== taskId; });
  updateNavCounts();
  renderCurrentView();
  showToast('Task deleted', false);
  if (!isAppsScript()) {
    mockStore.tasksByList[state.activeListId] = state.tasks.slice();
    return;
  }
  getBackendRun().deleteTask(state.activeListId, taskId);
}

// ==========================================
// 11B. SETTINGS VIEW, DESKTOP TRAY BRIDGE & PREFERENCES
// ==========================================
function isDesktopTray() {
  return Boolean(window.__KURONEKO_DESKTOP__ || window.__AI_BUTLER_DESKTOP__ || (window.chrome && window.chrome.webview));
}

function isAndroidShell() {
  return Boolean(window.__KURONEKO_ANDROID__ || window.KuronekoBridge);
}

function sendDesktopCmd(cmd, value) {
  try {
    if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function') {
      window.chrome.webview.postMessage({ cmd: cmd, value: value });
    }
  } catch (e) {}
}

function getLinkRenderSignature(ls) {
  if (!ls) return '';
  var peers = (ls.discoveredPeers || []).map(function (p) {
    return [p.deviceId || '', p.deviceName || '', p.host || '', p.tcpPort || 47822, Boolean(p.pairingOpen)];
  });
  return JSON.stringify({
    hostRole: ls.hostRole,
    serviceRunning: ls.serviceRunning,
    paired: ls.paired,
    connected: ls.connected,
    peerName: ls.peerName,
    peerIp: ls.peerIp,
    localIp: ls.localIp,
    tcpPort: ls.tcpPort,
    batteryPct: ls.batteryPct,
    isCharging: ls.isCharging,
    isRinging: ls.isRinging,
    dndWarning: ls.dndWarning,
    autoClipboardPcToPhone: ls.autoClipboardPcToPhone,
    chatPopupEnabled: ls.chatPopupEnabled,
    peerSupportsFileTransfer: ls.peerSupportsFileTransfer,
    permissions: ls.permissions,
    whitelist: ls.whitelist,
    recentOtps: ls.recentOtps,
    recentChats: ls.recentChats,
    transfers: ls.transfers,
    pairing: ls.pairing ? {
      active: ls.pairing.active,
      code: ls.pairing.code,
      attemptsRemaining: ls.pairing.attemptsRemaining
    } : null,
    peers: peers,
    recentActivity: ls.recentActivity,
    lastError: ls.lastError
  });
}

function isEditingLinkForm() {
  var el = document.activeElement;
  if (!el) return false;
  var tag = el.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
  var container = document.getElementById('viewContainer');
  return Boolean(container && container.contains(el));
}

function updateLinkDraft(field, value) {
  if (!state.linkDraft) state.linkDraft = { host: '', port: '', code: '', composer: '', customOtpPackages: '', customOtpDirty: false, chatReplies: {} };
  state.linkDraft[field] = String(value == null ? '' : value);
  if (field === 'customOtpPackages') state.linkDraft.customOtpDirty = true;
}

function updateChatReplyDraft(chatId, value) {
  if (!state.linkDraft) state.linkDraft = { host: '', port: '', code: '', composer: '', customOtpPackages: '', customOtpDirty: false, chatReplies: {} };
  if (!state.linkDraft.chatReplies) state.linkDraft.chatReplies = {};
  state.linkDraft.chatReplies[chatId] = String(value == null ? '' : value);
}

function normalizeLinkWhitelist(raw) {
  var src = raw && typeof raw === 'object' ? raw : {};
  var pkgs = Array.isArray(src.customOtpPackages)
    ? src.customOtpPackages.filter(function (p) { return typeof p === 'string' && p.trim().length > 0; }).map(function (p) { return p.trim(); })
    : ['com.multibyte.esender', 'com.multibyte.esender.jiedian'];
  return {
    smsOtpEnabled: src.smsOtpEnabled !== false,
    esenderOtpEnabled: src.esenderOtpEnabled !== false,
    whatsappEnabled: src.whatsappEnabled !== false,
    messagesEnabled: src.messagesEnabled !== false,
    wechatPreviewEnabled: src.wechatPreviewEnabled !== false,
    customOtpPackages: pkgs
  };
}

function flushDeferredLinkRender() {
  if (!state.linkRenderDeferred || state.activeTab !== 'link') return;
  setTimeout(function () {
    if (!state.linkRenderDeferred || state.activeTab !== 'link' || isEditingLinkForm()) return;
    state.linkRenderDeferred = false;
    state.lastLinkRenderSig = getLinkRenderSignature(state.linkState);
    renderCurrentView();
  }, 80);
}

function applyIncomingLinkState(raw) {
  if (!raw || typeof raw !== 'object') return;
  var wasConnected = Boolean(state.linkState && state.linkState.connected);
  var wasPaired = Boolean(state.linkState && state.linkState.paired);
  state.linkPreviewMode = false;
  state.linkState = {
    hostRole: raw.hostRole || (isDesktopTray() ? 'pc' : (isAndroidShell() ? 'android' : 'preview')),
    serviceRunning: Boolean(raw.serviceRunning),
    paired: Boolean(raw.paired),
    connected: Boolean(raw.connected),
    peerName: raw.peerName || '',
    peerIp: raw.peerIp || '',
    localIp: raw.localIp || '',
    tcpPort: Number(raw.tcpPort) || 47822,
    batteryPct: typeof raw.batteryPct === 'number' ? raw.batteryPct : null,
    isCharging: Boolean(raw.isCharging),
    isRinging: Boolean(raw.isRinging),
    dndWarning: Boolean(raw.dndWarning),
    autoClipboardPcToPhone: raw.autoClipboardPcToPhone !== false,
    chatPopupEnabled: raw.chatPopupEnabled !== false,
    peerSupportsFileTransfer: Boolean(raw.peerSupportsFileTransfer),
    permissions: raw.permissions && typeof raw.permissions === 'object' ? {
      smsOtpGranted: Boolean(raw.permissions.smsOtpGranted),
      notifListenerEnabled: Boolean(raw.permissions.notifListenerEnabled),
      notifListenerConnected: Boolean(raw.permissions.notifListenerConnected)
    } : { smsOtpGranted: false, notifListenerEnabled: false, notifListenerConnected: false },
    whitelist: normalizeLinkWhitelist(raw.whitelist),
    recentOtps: Array.isArray(raw.recentOtps) ? raw.recentOtps : [],
    recentChats: Array.isArray(raw.recentChats) ? raw.recentChats : [],
    transfers: Array.isArray(raw.transfers) ? raw.transfers : [],
    pairing: raw.pairing && typeof raw.pairing === 'object' ? {
      active: Boolean(raw.pairing.active),
      code: String(raw.pairing.code || ''),
      expiresAt: Number(raw.pairing.expiresAt) || 0,
      attemptsRemaining: Number(raw.pairing.attemptsRemaining) || 0
    } : { active: false, code: '', expiresAt: 0, attemptsRemaining: 0 },
    discoveredPeers: Array.isArray(raw.discoveredPeers) ? raw.discoveredPeers : [],
    recentActivity: Array.isArray(raw.recentActivity) ? raw.recentActivity : [],
    lastError: String(raw.lastError || '')
  };
  if (state.linkState.connected && !wasConnected && state.linkDraft) {
    state.linkDraft.code = '';
  }
  syncLinkPairingCountdown();
  renderLinkBadges();
  if (state.activeTab === 'link') {
    var nextSig = getLinkRenderSignature(state.linkState);
    if (nextSig === state.lastLinkRenderSig) return;
    var connectionFlipped = (wasConnected !== state.linkState.connected) || (wasPaired !== state.linkState.paired);
    if (isEditingLinkForm() && !connectionFlipped) {
      state.linkRenderDeferred = true;
      return;
    }
    state.linkRenderDeferred = false;
    state.lastLinkRenderSig = nextSig;
    renderCurrentView(connectionFlipped);
  }
}

function initPreviewLinkState() {
  if (isDesktopTray() || isAndroidShell()) return;
  state.linkPreviewMode = true;
  state.linkState = {
    hostRole: 'preview',
    serviceRunning: true,
    paired: true,
    connected: true,
    peerName: 'Galaxy Z Fold 8',
    peerIp: '192.168.1.42',
    localIp: '192.168.1.10',
    tcpPort: 47822,
    batteryPct: 84,
    isCharging: true,
    isRinging: false,
    dndWarning: false,
    autoClipboardPcToPhone: true,
    chatPopupEnabled: true,
    peerSupportsFileTransfer: true,
    permissions: {
      smsOtpGranted: true,
      notifListenerEnabled: true,
      notifListenerConnected: true
    },
    whitelist: {
      smsOtpEnabled: true,
      esenderOtpEnabled: true,
      whatsappEnabled: true,
      messagesEnabled: true,
      wechatPreviewEnabled: true,
      customOtpPackages: ['com.multibyte.esender', 'com.multibyte.esender.jiedian']
    },
    recentOtps: [
      {
        id: 'otp-prev-1',
        source: 'notification',
        appLabel: 'eSender',
        sender: '+852 6789 0000',
        maskedCode: '48••••',
        previewText: '【易博通】您的验证码为 ••••••，5分钟内有效。',
        ts: Date.now() - 45000,
        expiresAt: Date.now() + 255000
      }
    ],
    recentChats: [
      {
        id: 'chat-prev-1',
        notifKey: '0|com.whatsapp|1|alice',
        replyToken: 'rt-preview-1',
        packageName: 'com.whatsapp',
        appLabel: 'WhatsApp',
        sender: 'Alice',
        conversationTitle: 'Weekend Plans',
        text: 'Are we still meeting near Bugis at 7pm?',
        canReply: true,
        ts: Date.now() - 95000,
        lastReplyText: '',
        lastReplyStatus: '',
        lastReplyError: '',
        lastReplyAt: 0
      },
      {
        id: 'chat-prev-2',
        notifKey: '0|com.tencent.mm|2|mom',
        replyToken: '',
        packageName: 'com.tencent.mm',
        appLabel: 'WeChat',
        sender: 'Mom',
        conversationTitle: '',
        text: 'Remember to bring an umbrella, it is raining heavily.',
        canReply: false,
        ts: Date.now() - 240000,
        lastReplyText: '',
        lastReplyStatus: '',
        lastReplyError: '',
        lastReplyAt: 0
      }
    ],
    transfers: [
      {
        transferId: 'tr-prev-1',
        direction: 'phone_to_pc',
        label: 'Marina Bay Photos (6 files)',
        status: 'completed',
        fileCount: 6,
        completedFiles: 6,
        currentFileName: 'IMG_4026.jpg',
        bytesTransferred: 24641536,
        totalBytes: 24641536,
        speedBps: 19400000,
        savedPath: 'Downloads/Kuroneko/Marina Bay Photos',
        canOpen: true,
        error: '',
        ts: Date.now() - 120000
      }
    ],
    pairing: { active: false, code: '', expiresAt: 0, attemptsRemaining: 3 },
    discoveredPeers: [
      { deviceId: 'pc-demo', deviceName: 'DESKTOP-KURONEKO', host: '192.168.1.10', tcpPort: 47822, pairingOpen: false, lastSeenMs: Date.now() }
    ],
    recentActivity: [
      {
        id: 'prev-1',
        kind: 'open_url',
        direction: 'pc_to_phone',
        summary: 'https://maps.google.com/?q=Marina+Bay+Sands',
        detail: 'maps.google.com',
        ts: Date.now() - 180000
      },
      {
        id: 'prev-2',
        kind: 'clipboard_text',
        direction: 'phone_to_pc',
        summary: 'Meeting moved to Level 4 room B at 15:30',
        detail: '40 chars',
        ts: Date.now() - 420000
      },
      {
        id: 'prev-3',
        kind: 'clipboard_image',
        direction: 'pc_to_phone',
        summary: 'Image (1280x720)',
        detail: '312 KB',
        ts: Date.now() - 960000
      }
    ],
    lastError: ''
  };
  renderLinkBadges();
}

function requestLinkStateRefresh() {
  if (isDesktopTray()) {
    sendDesktopCmd('link.getState');
    return;
  }
  if (isAndroidShell()) {
    try {
      if (window.KuronekoBridge && typeof window.KuronekoBridge.getLinkState === 'function') {
        var raw = window.KuronekoBridge.getLinkState();
        if (raw) applyIncomingLinkState(JSON.parse(raw));
      }
    } catch (e) {}
    return;
  }
  if (!state.linkPreviewMode) initPreviewLinkState();
}

function sendLinkCommand(cmd, payload) {
  if (isDesktopTray()) {
    sendDesktopCmd(cmd, payload);
    return;
  }
  if (isAndroidShell()) {
    try {
      if (window.KuronekoBridge && typeof window.KuronekoBridge.sendLinkCommand === 'function') {
        window.KuronekoBridge.sendLinkCommand(cmd, JSON.stringify(payload || {}));
      }
    } catch (e) {}
    return;
  }
  handlePreviewLinkCommand(cmd, payload);
}

function handlePreviewLinkCommand(cmd, payload) {
  var ls = state.linkState;
  if (cmd === 'link.startPairing') {
    var code = String(Math.floor(100000 + Math.random() * 900000));
    ls.pairing = { active: true, code: code, expiresAt: Date.now() + 30000, attemptsRemaining: 3 };
    syncLinkPairingCountdown();
    showToast('Preview pairing code generated (30s)', false);
  } else if (cmd === 'link.cancelPairing') {
    ls.pairing = { active: false, code: '', expiresAt: 0, attemptsRemaining: 0 };
    syncLinkPairingCountdown();
  } else if (cmd === 'link.setAutoClipboard') {
    ls.autoClipboardPcToPhone = Boolean(payload);
    showToast('PC to Phone auto clipboard ' + (ls.autoClipboardPcToPhone ? 'enabled' : 'paused'), false);
  } else if (cmd === 'link.ringPhone') {
    var act = (payload && payload.action) || payload || 'start';
    ls.isRinging = act === 'start';
    ls.recentActivity.unshift({
      id: 'prev-' + Date.now(),
      kind: 'ring',
      direction: 'pc_to_phone',
      summary: ls.isRinging ? 'Ring Fold 8 triggered' : 'Ring stopped',
      detail: 'Preview',
      ts: Date.now()
    });
    showToast(ls.isRinging ? 'Ringing Fold 8 (Preview)' : 'Stopped ringing (Preview)', false);
  } else if (cmd === 'link.sendClipboardText' && typeof payload === 'string') {
    ls.recentActivity.unshift({
      id: 'prev-' + Date.now(),
      kind: 'clipboard_text',
      direction: 'pc_to_phone',
      summary: payload.slice(0, 120),
      detail: payload.length + ' chars',
      ts: Date.now()
    });
    showToast('Sent clipboard text to Fold 8 (Preview)', false);
  } else if (cmd === 'link.sendCurrentClipboard') {
    ls.recentActivity.unshift({
      id: 'prev-' + Date.now(),
      kind: 'clipboard_text',
      direction: 'pc_to_phone',
      summary: 'Pushed PC clipboard snapshot',
      detail: 'Native tray',
      ts: Date.now()
    });
    showToast('Pushed PC clipboard (Preview)', false);
  } else if (cmd === 'link.sendUrl' && typeof payload === 'string') {
    ls.recentActivity.unshift({
      id: 'prev-' + Date.now(),
      kind: 'open_url',
      direction: 'pc_to_phone',
      summary: payload.slice(0, 120),
      detail: 'Handoff',
      ts: Date.now()
    });
    showToast('Opened link on Fold 8 (Preview)', false);
  } else if (cmd === 'link.unpair') {
    ls.paired = false;
    ls.connected = false;
    ls.peerName = '';
    ls.peerIp = '';
    ls.batteryPct = null;
    ls.isRinging = false;
    ls.recentOtps = [];
    ls.recentChats = [];
    ls.transfers = [];
    ls.peerSupportsFileTransfer = false;
    showToast('Device unpaired (Preview)', false);
  } else if (cmd === 'link.copyOtp') {
    showToast('Copied OTP via native clipboard guard (Preview)', false);
  } else if (cmd === 'link.dismissOtp') {
    var dismissId = (payload && payload.id) || payload || '';
    ls.recentOtps = (ls.recentOtps || []).filter(function (o) { return o.id !== dismissId; });
  } else if (cmd === 'link.replyChat' && payload && payload.replyToken && payload.text) {
    (ls.recentChats || []).forEach(function (c) {
      if (c.replyToken === payload.replyToken) {
        c.lastReplyText = payload.text;
        c.lastReplyStatus = 'sent';
        c.lastReplyError = '';
        c.lastReplyAt = Date.now();
        c.canReply = false;
        c.replyToken = '';
      }
    });
    showToast('Reply dispatched to phone (Preview)', false);
  } else if (cmd === 'link.setWhitelist' && payload && typeof payload === 'object') {
    ls.whitelist = normalizeLinkWhitelist(payload);
    showToast('Whitelist updated (Preview)', false);
  } else if (cmd === 'link.setChatPopupEnabled') {
    ls.chatPopupEnabled = Boolean(payload);
    showToast('Desktop chat mini-cards ' + (ls.chatPopupEnabled ? 'enabled' : 'off'), false);
  } else if (cmd === 'link.clearChats') {
    ls.recentChats = [];
  } else if (cmd === 'link.pickSendFiles' || cmd === 'link.pickSendFolder') {
    var isFolder = cmd === 'link.pickSendFolder';
    var tid = 'tr-prev-' + Date.now();
    var totalBytes = isFolder ? 38500000 : 12400000;
    var fCount = isFolder ? 8 : 2;
    ls.transfers = ls.transfers || [];
    ls.transfers.unshift({
      transferId: tid,
      direction: 'pc_to_phone',
      label: isFolder ? 'Design Assets (8 files)' : '2 files',
      status: 'transferring',
      fileCount: fCount,
      completedFiles: 1,
      currentFileName: isFolder ? 'hero-layout.png' : 'invoice-2026.pdf',
      bytesTransferred: Math.round(totalBytes * 0.42),
      totalBytes: totalBytes,
      speedBps: 21500000,
      savedPath: isFolder ? 'Download/Kuroneko/Design Assets' : 'Download/Kuroneko',
      canOpen: false,
      error: '',
      ts: Date.now()
    });
    ls.transfers = ls.transfers.slice(0, 15);
    showToast(isFolder ? 'Folder transfer started (Preview)' : 'File transfer started (Preview)', false);
  } else if (cmd === 'link.cancelTransfer') {
    var cancelTid = (payload && payload.transferId) || payload || '';
    (ls.transfers || []).forEach(function (t) {
      if (t.transferId === cancelTid && t.status === 'transferring') {
        t.status = 'cancelled';
        t.speedBps = 0;
        t.error = 'Cancelled';
      }
    });
    showToast('Transfer cancelled (Preview)', false);
  } else if (cmd === 'link.clearTransfers') {
    ls.transfers = (ls.transfers || []).filter(function (t) { return t.status === 'transferring'; });
  } else if (cmd === 'link.openTransferTarget') {
    showToast('Opens Downloads/Kuroneko in native app (Preview)', false);
  } else if (cmd === 'link.requestSmsPermission' || cmd === 'link.openNotificationSettings' || cmd === 'link.openAppInfoSettings') {
    showToast('Open in Kuroneko Android app to configure phone permissions', false);
  }
  ls.recentActivity = ls.recentActivity.slice(0, 20);
  renderLinkBadges();
  if (state.activeTab === 'link') renderCurrentView();
}

function syncLinkPairingCountdown() {
  if (state.linkCountdownTimer) {
    clearInterval(state.linkCountdownTimer);
    state.linkCountdownTimer = null;
  }
  if (!state.linkState.pairing || !state.linkState.pairing.active) return;
  state.linkCountdownTimer = setInterval(function () {
    var remMs = state.linkState.pairing.expiresAt - Date.now();
    var el = document.getElementById('linkPairingTimer');
    if (remMs <= 0) {
      state.linkState.pairing.active = false;
      clearInterval(state.linkCountdownTimer);
      state.linkCountdownTimer = null;
      if (state.activeTab === 'link') renderCurrentView();
      return;
    }
    if (el) {
      el.textContent = Math.ceil(remMs / 1000) + 's remaining';
    }
  }, 500);
}

function renderLinkBadges() {
  var ls = state.linkState;
  var peerLabel = ls.hostRole === 'android' ? (ls.peerName || 'PC') : 'FOLD 8';
  var battStr = typeof ls.batteryPct === 'number'
    ? (ls.batteryPct + '%' + (ls.isCharging ? ' ⚡' : ''))
    : (ls.connected ? 'ON' : 'OFF');

  var navCount = document.getElementById('countLink');
  if (navCount) {
    if (ls.isRinging) navCount.textContent = 'RING';
    else if (ls.connected && typeof ls.batteryPct === 'number') navCount.textContent = ls.batteryPct + '%';
    else if (ls.connected) navCount.textContent = 'ON';
    else navCount.textContent = 'OFF';
  }

  var badgeText = ls.isRinging
    ? (peerLabel + ' · RINGING')
    : (ls.connected
        ? (peerLabel + ' · ' + battStr)
        : (ls.paired ? (peerLabel + ' · OFFLINE') : 'LINK · OFF'));

  var tb = document.getElementById('topbarLinkBadge');
  var tbt = document.getElementById('topbarLinkText');
  if (tb && tbt) {
    tbt.textContent = badgeText;
    tb.classList.toggle('is-online', ls.connected && !ls.isRinging);
    tb.classList.toggle('is-ringing', ls.isRinging);
  }
}

function submitLinkClipboardText() {
  var el = document.getElementById('linkComposerInput');
  var val = el ? el.value.trim() : '';
  if (!val) {
    showToast('Enter text or a URL first', false);
    return;
  }
  if (isAndroidShell()) {
    sendLinkCommand('link.sendClipboardText', { text: val });
  } else {
    sendLinkCommand('link.sendClipboardText', val);
  }
  if (el) el.value = '';
  updateLinkDraft('composer', '');
}

function submitLinkOpenUrl() {
  var el = document.getElementById('linkComposerInput');
  var val = el ? el.value.trim() : '';
  if (!/^(https?:\/\/|geo:)/i.test(val)) {
    showToast('Enter an http://, https://, or geo: link', false);
    return;
  }
  if (isAndroidShell()) {
    sendLinkCommand('link.sendUrl', { url: val });
  } else {
    sendLinkCommand('link.sendUrl', val);
  }
  if (el) el.value = '';
  updateLinkDraft('composer', '');
}

function submitAndroidPair() {
  var hostEl = document.getElementById('linkAndroidHost');
  var portEl = document.getElementById('linkAndroidPort');
  var codeEl = document.getElementById('linkAndroidCode');
  var host = (hostEl ? hostEl.value : (state.linkDraft.host || '')).trim();
  var port = Number(portEl ? portEl.value : (state.linkDraft.port || 47822)) || 47822;
  var code = (codeEl ? codeEl.value : (state.linkDraft.code || '')).trim();
  if (!host || !/^\d{6}$/.test(code)) {
    showToast('Enter PC LAN IP and the 6-digit pairing code', false);
    return;
  }
  updateLinkDraft('host', host);
  updateLinkDraft('port', String(port));
  updateLinkDraft('code', code);
  sendLinkCommand('link.pair', { host: host, port: port, code: code });
  showToast('Pairing with ' + host + '...', false);
}

function selectDiscoveredPeer(host, port) {
  var portStr = String(port || 47822);
  updateLinkDraft('host', host);
  updateLinkDraft('port', portStr);
  var hostEl = document.getElementById('linkAndroidHost');
  var portEl = document.getElementById('linkAndroidPort');
  if (hostEl) hostEl.value = host;
  if (portEl) portEl.value = portStr;
  var codeEl = document.getElementById('linkAndroidCode');
  if (codeEl) {
    // Avoid programmatic .focus() from button click on Android WebView (causes detached IME)
    if (!isAndroidShell()) {
      codeEl.focus();
    } else if (typeof codeEl.scrollIntoView === 'function') {
      codeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  showToast('PC IP filled (' + host + ') — tap the 6-digit code box', false);
}

function copyLinkActivitySummary(idx) {
  var item = state.linkState.recentActivity[idx];
  if (!item || !item.summary) return;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(item.summary)
      .then(function () { showToast('Copied to clipboard', false); })
      .catch(function () { showToast('Copy failed', false); });
  }
}

function copyLinkOtpByIdx(idx) {
  var otp = (state.linkState.recentOtps || [])[idx];
  if (!otp || !otp.id) return;
  sendLinkCommand('link.copyOtp', { id: otp.id });
}

function dismissLinkOtpByIdx(idx) {
  var otp = (state.linkState.recentOtps || [])[idx];
  if (!otp || !otp.id) return;
  sendLinkCommand('link.dismissOtp', { id: otp.id });
}

function submitLinkChatReplyByIdx(idx) {
  var chat = (state.linkState.recentChats || [])[idx];
  if (!chat || !chat.canReply || !chat.replyToken) {
    showToast('Reply window expired for this message', false);
    return;
  }
  var inputEl = document.getElementById('linkChatReplyInput_' + idx);
  var text = (inputEl ? inputEl.value : ((state.linkDraft.chatReplies || {})[chat.id] || '')).trim();
  if (!text) {
    showToast('Type a reply first', false);
    return;
  }
  if (inputEl) inputEl.value = '';
  updateChatReplyDraft(chat.id, '');
  sendLinkCommand('link.replyChat', { replyToken: chat.replyToken, text: text });
}

function onLinkChatReplyKeydown(ev, idx) {
  if (ev && ev.key === 'Enter' && !ev.shiftKey) {
    ev.preventDefault();
    submitLinkChatReplyByIdx(idx);
  }
}

function toggleLinkWhitelistFlag(flagName) {
  var wl = normalizeLinkWhitelist(state.linkState.whitelist);
  wl[flagName] = !wl[flagName];
  sendLinkCommand('link.setWhitelist', wl);
}

function saveCustomOtpPackages() {
  var el = document.getElementById('linkCustomOtpInput');
  var raw = (el ? el.value : (state.linkDraft.customOtpPackages || '')).trim();
  var parts = raw ? raw.split(/[\s,;]+/).filter(Boolean) : [];
  var pkgRegex = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
  var valid = [];
  var invalid = [];
  parts.forEach(function (p) {
    var clean = p.trim();
    if (!clean) return;
    if (pkgRegex.test(clean)) {
      if (valid.indexOf(clean) === -1 && valid.length < 10) valid.push(clean);
    } else {
      invalid.push(clean);
    }
  });
  if (invalid.length) {
    showToast('Invalid package name: ' + invalid[0], false);
    return;
  }
  var wl = normalizeLinkWhitelist(state.linkState.whitelist);
  wl.customOtpPackages = valid;
  state.linkDraft.customOtpDirty = false;
  state.linkDraft.customOtpPackages = valid.join(', ');
  sendLinkCommand('link.setWhitelist', wl);
  showToast('OTP packages updated', false);
}

function focusLinkChatById(chatId) {
  if (state.activeTab !== 'link') {
    switchTab('link');
  } else {
    renderCurrentView(true);
  }
  setTimeout(function () {
    var chats = state.linkState.recentChats || [];
    var idx = -1;
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === chatId) { idx = i; break; }
    }
    var target = idx >= 0 ? document.getElementById('linkChatReplyInput_' + idx) : null;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.focus();
    } else {
      var section = document.getElementById('linkChatInboxSection');
      if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, 60);
}

function formatLinkTime(ts) {
  if (!ts) return '';
  var d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function formatLinkBytes(bytes) {
  var n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

function cancelLinkTransferByIdx(idx) {
  var t = (state.linkState.transfers || [])[idx];
  if (!t || !t.transferId) return;
  sendLinkCommand('link.cancelTransfer', { transferId: t.transferId });
}

function openLinkTransferByIdx(idx) {
  var t = (state.linkState.transfers || [])[idx];
  sendLinkCommand('link.openTransferTarget', { transferId: (t && t.transferId) || '' });
}

function renderLinkView(container) {
  var ls = state.linkState;
  state.lastLinkRenderSig = getLinkRenderSignature(ls);
  var draft = state.linkDraft || { host: '', port: '', code: '', composer: '' };
  var isAndroid = ls.hostRole === 'android' || isAndroidShell();
  var isPc = !isAndroid;
  var peerTitle = ls.paired ? (ls.peerName || (isAndroid ? 'Windows PC' : 'Galaxy Z Fold 8')) : 'Not paired yet';
  var statusLine = ls.connected
    ? ('Connected on local Wi-Fi · ' + (ls.peerIp || 'local') + ':' + ls.tcpPort)
    : (ls.paired
        ? ('Paired · Waiting for same Wi-Fi' + (ls.localIp ? (' · PC IP ' + ls.localIp) : ''))
        : ('Same Wi-Fi required' + (ls.localIp ? (' · This PC IP: ' + ls.localIp) : '')));

  var batteryHtml = typeof ls.batteryPct === 'number'
    ? '<div class="link-battery-readout mono">' +
        '<div class="link-battery-bar"><div class="link-battery-fill" style="width:' + Math.max(0, Math.min(100, ls.batteryPct)) + '%;"></div></div>' +
        '<span>' + ls.batteryPct + '%' + (ls.isCharging ? ' Charging' : '') + '</span>' +
      '</div>'
    : '<span class="link-device-meta mono">' + (ls.connected ? 'Battery syncing' : 'Offline') + '</span>';

  var ringBtnHtml = '';
  if (isPc) {
    ringBtnHtml = ls.isRinging
      ? '<button type="button" class="btn btn-sm btn-danger mono" onclick="sendLinkCommand(\'link.ringPhone\', { action: \'stop\' })">Stop ringing</button>'
      : '<button type="button" class="btn btn-sm btn-accent mono" ' + (ls.connected ? '' : 'disabled') + ' onclick="sendLinkCommand(\'link.ringPhone\', { action: \'start\' })">Ring Fold 8</button>';
  } else if (ls.isRinging) {
    ringBtnHtml = '<button type="button" class="btn btn-sm btn-danger mono" onclick="sendLinkCommand(\'link.stopRing\', {})">Stop ringing</button>';
  }

  var errorHtml = ls.lastError
    ? '<div class="link-error-note">' + escapeHtml(ls.lastError) + '</div>'
    : '';

  var dndHtml = ls.dndWarning
    ? '<div class="link-hint-note">Fold 8 is in Total Silence Do Not Disturb mode. Alarm audio may be muted by Android, so vibration and a high-priority stop alert were triggered.</div>'
    : '';

  var previewNoteHtml = state.linkPreviewMode
    ? '<div class="link-hint-note">You are viewing this in a web browser. To link your devices, open the installed <strong>Windows Tray app</strong> on PC and the <strong>Kuroneko Android app</strong> on Fold 8.</div>'
    : '';

  // Activity feed
  var feedHtml = !ls.recentActivity.length
    ? '<div class="empty-box mono">No clipboard or link handoff activity yet</div>'
    : '<div class="link-feed">' + ls.recentActivity.map(function (item, idx) {
        var dirLabel = item.direction === 'phone_to_pc' ? 'Fold 8 -> PC' : 'PC -> Fold 8';
        var kindLabel = item.kind === 'open_url' ? 'Link handoff'
          : (item.kind === 'clipboard_image' ? 'Clipboard image'
          : (item.kind === 'file_transfer' ? 'File transfer'
          : (item.kind === 'ring' ? 'Find My Phone' : 'Clipboard text')));
        var isUrl = item.kind === 'open_url' && /^https?:\/\//i.test(item.summary || '');
        return '<div class="link-feed-row">' +
          '<div class="link-feed-main">' +
            '<div class="link-feed-meta mono">' + escapeHtml(dirLabel) + ' · ' + escapeHtml(kindLabel) + (item.detail ? (' · ' + escapeHtml(item.detail)) : '') + ' · ' + formatLinkTime(item.ts) + '</div>' +
            '<div class="link-feed-summary">' + escapeHtml(item.summary) + '</div>' +
          '</div>' +
          '<div class="action-group">' +
            (isUrl
              ? '<a class="btn btn-xs mono" href="' + escapeHtml(item.summary) + '" target="_blank" rel="noopener">Open</a>'
              : '') +
            (item.kind === 'clipboard_text' || isUrl
              ? '<button type="button" class="btn btn-xs mono" onclick="copyLinkActivitySummary(' + idx + ')">Copy</button>'
              : '') +
          '</div>' +
        '</div>';
      }).join('') + '</div>';

  // Host-specific pairing & connection controls
  var controlPanelHtml = '';
  if (isPc) {
    var pcIpLabel = ls.localIp || 'detecting...';
    var pcStepsHtml = !ls.paired
      ? '<ol class="link-steps">' +
          '<li>Connect PC and Fold 8 to the <strong>same Wi-Fi</strong>.</li>' +
          '<li>On Fold 8, open the <strong>Kuroneko Android app</strong> (not Chrome) → <strong>LINK</strong> → tap <strong>Scan LAN</strong> (or type PC IP <code class="mono">' + escapeHtml(pcIpLabel) + '</code>).</li>' +
          '<li>Click <strong>Start pairing</strong> below, then type the 6-digit code on Fold 8 and tap <strong>Pair with PC</strong>.</li>' +
        '</ol>'
      : '';

    var pairingHtml = '';
    if (ls.pairing && ls.pairing.active) {
      var remSec = Math.max(0, Math.ceil((ls.pairing.expiresAt - Date.now()) / 1000));
      pairingHtml =
        '<div class="link-pairing-box">' +
          '<div class="link-code-meta mono">Type this 6-digit code on Fold 8 (PC IP: ' + escapeHtml(pcIpLabel) + ')</div>' +
          '<div class="link-code-display mono">' + escapeHtml(ls.pairing.code) + '</div>' +
          '<div class="link-code-meta mono">' +
            '<span id="linkPairingTimer">' + remSec + 's remaining</span> · ' +
            'Attempts left: ' + escapeHtml(ls.pairing.attemptsRemaining) + '/3' +
          '</div>' +
          '<div class="action-group">' +
            '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.cancelPairing\')">Cancel pairing</button>' +
          '</div>' +
        '</div>';
    } else {
      pairingHtml =
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">' + (ls.paired ? 'Re-pair phone' : 'Get 6-digit pairing code') + '</span>' +
            '<span class="settings-row-desc">' + (ls.paired ? 'Generate a new one-time code if you want to re-link Fold 8.' : 'Click when your phone is ready on the LINK tab.') + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-accent mono" onclick="sendLinkCommand(\'link.startPairing\')">' + (ls.paired ? 'Re-pair' : 'Start pairing') + '</button>' +
        '</div>';
    }

    controlPanelHtml =
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">' + (ls.paired ? 'Pairing &amp; sync settings' : 'How to pair with Fold 8') + '</h2>' +
        '</div>' +
        pcStepsHtml +
        pairingHtml +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Auto-sync PC clipboard to Fold 8</span>' +
            '<span class="settings-row-desc">Automatically sends text &amp; screenshots you copy on PC (up to 10 MB) to your phone.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ls.autoClipboardPcToPhone ? 'btn-accent' : '') + '" onclick="sendLinkCommand(\'link.setAutoClipboard\', ' + (!ls.autoClipboardPcToPhone) + ')">' + (ls.autoClipboardPcToPhone ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Desktop chat mini-cards</span>' +
            '<span class="settings-row-desc">Show a non-focus-stealing bottom-right preview when whitelisted chats arrive. OTP popups stay on.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ls.chatPopupEnabled ? 'btn-accent' : '') + '" onclick="sendLinkCommand(\'link.setChatPopupEnabled\', ' + (!ls.chatPopupEnabled) + ')">' + (ls.chatPopupEnabled ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">This PC\'s Wi-Fi IP</span>' +
            '<span class="settings-row-desc mono">' + escapeHtml(pcIpLabel + ' (Port ' + ls.tcpPort + ')') + '</span>' +
          '</div>' +
          (ls.paired
            ? '<button type="button" class="btn btn-xs btn-danger mono" onclick="sendLinkCommand(\'link.unpair\')">Unpair</button>'
            : '') +
        '</div>' +
      '</section>';
  } else {
    var autoHost = draft.host || ls.peerIp || (ls.discoveredPeers.length === 1 ? (ls.discoveredPeers[0].host || '') : '');
    var autoPort = draft.port || String(ls.tcpPort || (ls.discoveredPeers.length === 1 ? (ls.discoveredPeers[0].tcpPort || 47822) : 47822));
    var phoneStepsHtml = !ls.paired
      ? '<ol class="link-steps">' +
          '<li>Make sure Fold 8 and Windows PC are on the <strong>same Wi-Fi</strong>.</li>' +
          '<li>Tap <strong>Scan LAN</strong> below and tap <strong>Use</strong> on your PC (or type your PC\'s IP manually).</li>' +
          '<li>On your PC app, open <strong>LINK</strong> → click <strong>Start pairing</strong>, type the 6-digit code below, and tap <strong>Pair with PC</strong>.</li>' +
        '</ol>'
      : '';

    var peersHtml = ls.discoveredPeers.length
      ? '<div class="link-peer-list">' + ls.discoveredPeers.map(function (p) {
          var jsHost = String(p.host || '').replace(/'/g, "\\'");
          return '<div class="link-peer-row">' +
            '<div class="settings-row-info">' +
              '<span class="settings-row-label">' + escapeHtml(p.deviceName || 'Windows PC') + '</span>' +
              '<span class="settings-row-desc mono">' + escapeHtml(p.host + ':' + p.tcpPort) + (p.pairingOpen ? ' · Ready to pair' : '') + '</span>' +
            '</div>' +
            '<button type="button" class="btn btn-xs btn-soft mono" onclick="selectDiscoveredPeer(\'' + jsHost + '\', ' + (Number(p.tcpPort) || 47822) + ')">Use</button>' +
          '</div>';
        }).join('') + '</div>'
      : '<div class="link-device-meta">No PC found yet. Tap <strong>Scan LAN</strong> or type your PC IP from the desktop app below.</div>';

    controlPanelHtml =
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">' + (ls.paired ? 'PC connection' : 'How to pair with PC') + '</h2>' +
          '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.discover\', {})">Scan LAN</button>' +
        '</div>' +
        phoneStepsHtml +
        peersHtml +
        '<div class="form-grid" style="margin-top:10px;">' +
          '<div class="form-field">' +
            '<label class="field-label mono" for="linkAndroidHost">1. PC IP ADDRESS</label>' +
            '<input id="linkAndroidHost" class="input mono" type="text" value="' + escapeHtml(autoHost) + '" placeholder="e.g. 192.168.1.10" oninput="updateLinkDraft(\'host\', this.value)" onblur="flushDeferredLinkRender()" />' +
          '</div>' +
          '<div class="form-field">' +
            '<label class="field-label mono" for="linkAndroidPort">PORT (DEFAULT 47822)</label>' +
            '<input id="linkAndroidPort" class="input mono" type="number" value="' + escapeHtml(autoPort) + '" oninput="updateLinkDraft(\'port\', this.value)" onblur="flushDeferredLinkRender()" />' +
          '</div>' +
          '<div class="form-field full">' +
            '<label class="field-label mono" for="linkAndroidCode">2. 6-DIGIT CODE FROM PC</label>' +
            '<input id="linkAndroidCode" class="input mono" type="tel" inputmode="numeric" maxlength="6" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="' + escapeHtml(draft.code || '') + '" placeholder="Enter 6-digit code shown on PC" oninput="updateLinkDraft(\'code\', this.value)" onblur="flushDeferredLinkRender()" />' +
          '</div>' +
        '</div>' +
        '<div class="action-group" style="margin-top:10px;justify-content:space-between;">' +
          '<button type="button" class="btn btn-sm btn-accent mono" onclick="submitAndroidPair()">Pair with PC</button>' +
          (ls.paired
            ? '<button type="button" class="btn btn-xs btn-danger mono" onclick="sendLinkCommand(\'link.unpair\', {})">Unpair</button>'
            : '') +
        '</div>' +
        '<div class="settings-row" style="margin-top:12px;">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Keep Link running in background</span>' +
            '<span class="settings-row-desc">Keeps Wi-Fi connection alive and adds a quick "Send clipboard" button in the notification shade.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ls.serviceRunning ? 'btn-accent' : '') + '" onclick="sendLinkCommand(\'link.setServiceEnabled\', { enabled: ' + (!ls.serviceRunning) + ' })">' + (ls.serviceRunning ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Samsung battery setting</span>' +
            '<span class="settings-row-desc">Set battery usage to Unrestricted so One UI doesn\'t pause the Wi-Fi link.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.openBatterySettings\', {})">Battery settings</button>' +
        '</div>' +
      '</section>';
  }

  // Phase 2: OTP Alerts & Whitelisted Chat Quick-Reply (PC / Preview)
  var perms = ls.permissions || { smsOtpGranted: false, notifListenerEnabled: false, notifListenerConnected: false };
  var wl = normalizeLinkWhitelist(ls.whitelist);
  var customPkgValue = draft.customOtpDirty ? (draft.customOtpPackages || '') : (wl.customOtpPackages || []).join(', ');

  var otps = Array.isArray(ls.recentOtps) ? ls.recentOtps : [];
  var otpPanelHtml = '';
  if (isPc) {
    var otpRowsHtml = !otps.length
      ? '<div class="link-standby-note">Waiting for SMS or eSender verification codes. Popups appear bottom-right and never overwrite your clipboard automatically.</div>'
      : '<div class="link-otp-list">' + otps.map(function (o, idx) {
          var remMin = o.expiresAt ? Math.max(1, Math.ceil((o.expiresAt - Date.now()) / 60000)) : 5;
          var srcLabel = o.source === 'sms' ? 'SMS' : (o.appLabel || 'OTP');
          return '<div class="link-otp-row">' +
            '<div class="link-otp-main">' +
              '<div class="link-feed-meta mono">' + escapeHtml(srcLabel) + (o.sender ? (' · ' + escapeHtml(o.sender)) : '') + ' · ' + formatLinkTime(o.ts) + ' · ' + remMin + 'm left</div>' +
              '<div class="link-otp-code mono">' + escapeHtml(o.maskedCode || '••••••') + '</div>' +
              (o.previewText ? '<div class="link-otp-preview">' + escapeHtml(o.previewText) + '</div>' : '') +
            '</div>' +
            '<div class="action-group">' +
              '<button type="button" class="btn btn-xs btn-accent mono" onclick="copyLinkOtpByIdx(' + idx + ')">Copy code</button>' +
              '<button type="button" class="btn btn-xs mono" onclick="dismissLinkOtpByIdx(' + idx + ')">Dismiss</button>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

    otpPanelHtml =
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">Verification codes (OTP)</h2>' +
          '<span class="link-device-meta mono">1-click copy · 5m memory TTL</span>' +
        '</div>' +
        otpRowsHtml +
      '</section>';
  }

  var chats = Array.isArray(ls.recentChats) ? ls.recentChats : [];
  var chatInboxHtml = '';
  if (isPc) {
    var chatRowsHtml = !chats.length
      ? '<div class="empty-box mono">No whitelisted chat messages yet</div>'
      : '<div class="link-chat-list">' + chats.map(function (c, idx) {
          var who = c.sender || c.appLabel || 'Chat';
          var groupSuffix = (c.conversationTitle && c.conversationTitle !== c.sender) ? (' · ' + c.conversationTitle) : '';
          var replyDraftVal = (draft.chatReplies && draft.chatReplies[c.id]) || '';
          var statusNote = '';
          if (c.lastReplyStatus === 'sending') {
            statusNote = '<div class="link-chat-status mono">Sending reply...</div>';
          } else if (c.lastReplyStatus === 'sent') {
            statusNote = '<div class="link-chat-status is-ok mono">Dispatched to phone: ' + escapeHtml(c.lastReplyText || '') + '</div>';
          } else if (c.lastReplyStatus === 'failed') {
            statusNote = '<div class="link-chat-status is-err mono">Reply failed (' + escapeHtml(c.lastReplyError || 'error') + ')</div>';
          }

          var replyControls = '';
          if (c.canReply && c.replyToken && ls.connected) {
            replyControls =
              '<div class="link-chat-reply-bar">' +
                '<input id="linkChatReplyInput_' + idx + '" class="input link-chat-input" type="text" maxlength="1000" value="' + escapeHtml(replyDraftVal) + '" placeholder="Reply via ' + escapeHtml(c.appLabel || 'phone') + '..." oninput="updateChatReplyDraft(\'' + escapeHtml(c.id).replace(/'/g, '') + '\', this.value)" onkeydown="onLinkChatReplyKeydown(event, ' + idx + ')" onblur="flushDeferredLinkRender()" />' +
                '<button type="button" class="btn btn-xs btn-accent mono" onclick="submitLinkChatReplyByIdx(' + idx + ')">Reply</button>' +
              '</div>';
          } else if (c.packageName === 'com.tencent.mm') {
            replyControls = '<div class="link-device-meta mono">Read-only preview (WeChat)</div>';
          } else if (!c.lastReplyStatus) {
            replyControls = '<div class="link-device-meta mono">Reply window expired</div>';
          }

          return '<div class="link-chat-row">' +
            '<div class="link-chat-head">' +
              '<span class="link-chat-sender">' + escapeHtml(who) + '<span class="link-chat-group">' + escapeHtml(groupSuffix) + '</span></span>' +
              '<span class="link-feed-meta mono">' + escapeHtml(c.appLabel || 'Chat') + ' · ' + formatLinkTime(c.ts) + '</span>' +
            '</div>' +
            '<div class="link-chat-body">' + escapeHtml(c.text || '') + '</div>' +
            statusNote +
            replyControls +
          '</div>';
        }).join('') + '</div>';

    chatInboxHtml =
      '<section id="linkChatInboxSection" class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">Whitelisted chat quick-reply</h2>' +
          (chats.length ? '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.clearChats\')">Clear</button>' : '') +
        '</div>' +
        chatRowsHtml +
      '</section>';
  }

  var smsPermText = perms.smsOtpGranted ? 'Granted' : 'Not granted';
  var notifPermText = perms.notifListenerConnected
    ? 'Connected'
    : (perms.notifListenerEnabled ? 'Enabled (reconnecting)' : 'Not enabled');

  var phase2WhitelistPanelHtml =
    '<section class="panel-box">' +
      '<div class="section-header">' +
        '<h2 class="section-title mono">OTP &amp; chat whitelist</h2>' +
      '</div>' +
      '<div class="link-perm-strip">' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Phone SMS permission (Channel A)</span>' +
            '<span class="settings-row-desc mono">' + escapeHtml(smsPermText) + '</span>' +
          '</div>' +
          (isAndroid
            ? '<button type="button" class="btn btn-xs mono ' + (perms.smsOtpGranted ? '' : 'btn-accent') + '" onclick="sendLinkCommand(\'link.requestSmsPermission\', {})">' + (perms.smsOtpGranted ? 'Granted' : 'Grant SMS') + '</button>'
            : '<span class="link-perm-state mono ' + (perms.smsOtpGranted ? 'is-ok' : '') + '">' + escapeHtml(smsPermText) + '</span>') +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Phone notification access (Channel B)</span>' +
            '<span class="settings-row-desc mono">' + escapeHtml(notifPermText) + '</span>' +
          '</div>' +
          (isAndroid
            ? '<button type="button" class="btn btn-xs mono ' + (perms.notifListenerConnected ? '' : 'btn-accent') + '" onclick="sendLinkCommand(\'link.openNotificationSettings\', {})">' + (perms.notifListenerConnected ? 'Settings' : 'Enable') + '</button>'
            : '<span class="link-perm-state mono ' + (perms.notifListenerConnected ? 'is-ok' : '') + '">' + escapeHtml(notifPermText) + '</span>') +
        '</div>' +
        (isAndroid && (!perms.smsOtpGranted || !perms.notifListenerEnabled)
          ? '<div class="link-hint-note">If Android greys out Notification Access or SMS for a sideloaded APK, open <strong>App info</strong> → top-right ⋮ menu → <strong>Allow restricted settings</strong> first. <button type="button" class="btn btn-xs mono" style="margin-left:6px;" onclick="sendLinkCommand(\'link.openAppInfoSettings\', {})">App info</button></div>'
          : '') +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-row-info">' +
          '<span class="settings-row-label">Local SIM SMS OTP</span>' +
          '<span class="settings-row-desc">Extracts 4–8 digit OTPs locally on phone and shows 1-click Copy popup on PC.</span>' +
        '</div>' +
        '<button type="button" class="btn btn-xs mono ' + (wl.smsOtpEnabled ? 'btn-accent' : '') + '" onclick="toggleLinkWhitelistFlag(\'smsOtpEnabled\')">' + (wl.smsOtpEnabled ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-row-info">' +
          '<span class="settings-row-label">eSender OTP notifications</span>' +
          '<span class="settings-row-desc">Best-effort on Android 15 (only parses if Android does not redact the notification).</span>' +
        '</div>' +
        '<button type="button" class="btn btn-xs mono ' + (wl.esenderOtpEnabled ? 'btn-accent' : '') + '" onclick="toggleLinkWhitelistFlag(\'esenderOtpEnabled\')">' + (wl.esenderOtpEnabled ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-row-info">' +
          '<span class="settings-row-label">WhatsApp quick reply</span>' +
          '<span class="settings-row-desc">Reply directly from PC using Android standard RemoteInput.</span>' +
        '</div>' +
        '<button type="button" class="btn btn-xs mono ' + (wl.whatsappEnabled ? 'btn-accent' : '') + '" onclick="toggleLinkWhitelistFlag(\'whatsappEnabled\')">' + (wl.whatsappEnabled ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-row-info">' +
          '<span class="settings-row-label">Samsung / Google Messages</span>' +
          '<span class="settings-row-desc">Quick reply for regular SMS conversations (OTPs route to the OTP popup instead).</span>' +
        '</div>' +
        '<button type="button" class="btn btn-xs mono ' + (wl.messagesEnabled ? 'btn-accent' : '') + '" onclick="toggleLinkWhitelistFlag(\'messagesEnabled\')">' + (wl.messagesEnabled ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-row-info">' +
          '<span class="settings-row-label">WeChat preview (read-only)</span>' +
          '<span class="settings-row-desc">Preview incoming messages without Accessibility hooks.</span>' +
        '</div>' +
        '<button type="button" class="btn btn-xs mono ' + (wl.wechatPreviewEnabled ? 'btn-accent' : '') + '" onclick="toggleLinkWhitelistFlag(\'wechatPreviewEnabled\')">' + (wl.wechatPreviewEnabled ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="link-custom-pkg-box">' +
        '<label class="field-label mono" for="linkCustomOtpInput">OTP-ONLY APP PACKAGES (COMMA SEPARATED)</label>' +
        '<div class="link-chat-reply-bar">' +
          '<input id="linkCustomOtpInput" class="input mono" type="text" value="' + escapeHtml(customPkgValue) + '" placeholder="com.multibyte.esender, com.multibyte.esender.jiedian" oninput="updateLinkDraft(\'customOtpPackages\', this.value)" onblur="flushDeferredLinkRender()" />' +
          '<button type="button" class="btn btn-xs mono" onclick="saveCustomOtpPackages()">Save</button>' +
        '</div>' +
        '<div class="link-device-meta">Non-whitelisted apps are dropped locally on Fold 8 and never sent over Wi-Fi.</div>' +
      '</div>' +
    '</section>';

  var quickClipActionHtml = isPc
    ? '<button type="button" class="btn btn-sm btn-soft mono" ' + (ls.connected ? '' : 'disabled') + ' onclick="sendLinkCommand(\'link.sendCurrentClipboard\')">Push PC clipboard</button>'
    : '<button type="button" class="btn btn-sm btn-soft mono" ' + (ls.connected ? '' : 'disabled') + ' onclick="sendLinkCommand(\'link.pushClipboard\', {})">Send phone clipboard to PC</button>';

  // Phase 3: Bidirectional LAN File & Folder Transfer
  var transfers = Array.isArray(ls.transfers) ? ls.transfers : [];
  var canSendFiles = Boolean(ls.connected && ls.peerSupportsFileTransfer);
  var hasInactiveTransfers = transfers.some(function (t) { return t.status !== 'transferring'; });
  var transferHintText = ls.connected && !ls.peerSupportsFileTransfer
    ? 'Update the paired device app to enable Wi-Fi file transfer.'
    : (isPc
        ? 'Auto-saves incoming files to Downloads/Kuroneko (256 KB encrypted chunks, SHA-256 verified).'
        : 'Auto-saves incoming files to Download/Kuroneko. You can also use Android Share -> Send Files to PC.');

  var transferRowsHtml = !transfers.length
    ? '<div class="link-standby-note">No file transfers yet. Pick files or a whole folder to send directly over Wi-Fi.</div>'
    : '<div class="link-transfer-list">' + transfers.map(function (t, idx) {
        var dirLabel = t.direction === 'phone_to_pc' ? 'Fold 8 -> PC' : 'PC -> Fold 8';
        var pct = t.totalBytes > 0
          ? Math.max(0, Math.min(100, Math.round((t.bytesTransferred / t.totalBytes) * 100)))
          : (t.status === 'completed' ? 100 : 0);
        var statusText = t.status === 'transferring' ? (pct + '%')
          : (t.status === 'completed' ? 'Saved'
          : (t.status === 'cancelled' ? 'Cancelled' : 'Failed'));
        var statusCls = t.status === 'completed' ? 'is-ok'
          : ((t.status === 'failed' || t.status === 'cancelled') ? 'is-err' : '');
        var speedText = (t.status === 'transferring' && t.speedBps > 0)
          ? (' · ' + formatLinkBytes(t.speedBps) + '/s')
          : '';
        var detailLine = t.status === 'transferring'
          ? ((t.currentFileName ? (t.currentFileName + ' · ') : '') + t.completedFiles + '/' + t.fileCount + ' files · ' + formatLinkBytes(t.bytesTransferred) + ' / ' + formatLinkBytes(t.totalBytes) + speedText)
          : (t.status === 'completed'
              ? (t.fileCount + (t.fileCount === 1 ? ' file' : ' files') + ' · ' + formatLinkBytes(t.totalBytes) + (t.savedPath ? (' · ' + t.savedPath) : ''))
              : (t.error || statusText));

        var actionBtn = t.status === 'transferring'
          ? '<button type="button" class="btn btn-xs btn-danger mono" onclick="cancelLinkTransferByIdx(' + idx + ')">Cancel</button>'
          : (t.canOpen
              ? '<button type="button" class="btn btn-xs mono" onclick="openLinkTransferByIdx(' + idx + ')">Open</button>'
              : '');

        return '<div class="link-transfer-row">' +
          '<div class="link-transfer-main">' +
            '<div class="link-transfer-head">' +
              '<span class="link-transfer-title">' + escapeHtml(t.label || 'File transfer') + '</span>' +
              '<span class="link-transfer-status mono ' + statusCls + '">' + escapeHtml(statusText) + '</span>' +
            '</div>' +
            '<div class="link-feed-meta mono">' + escapeHtml(dirLabel) + ' · ' + escapeHtml(detailLine) + '</div>' +
            (t.status === 'transferring'
              ? '<div class="link-transfer-bar"><div class="link-transfer-fill" style="width:' + pct + '%;"></div></div>'
              : '') +
          '</div>' +
          (actionBtn ? ('<div class="action-group">' + actionBtn + '</div>') : '') +
        '</div>';
      }).join('') + '</div>';

  var fileTransferPanelHtml =
    '<section class="panel-box">' +
      '<div class="section-header">' +
        '<h2 class="section-title mono">Wi-Fi file transfer</h2>' +
        '<div class="action-group">' +
          '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.openTransferTarget\', { transferId: \'\' })">Open folder</button>' +
          (hasInactiveTransfers ? '<button type="button" class="btn btn-xs mono" onclick="sendLinkCommand(\'link.clearTransfers\', {})">Clear</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="link-transfer-actions">' +
        '<button type="button" class="btn btn-sm btn-accent mono" ' + (canSendFiles ? '' : 'disabled') + ' onclick="sendLinkCommand(\'link.pickSendFiles\', {})">Send files</button>' +
        '<button type="button" class="btn btn-sm btn-soft mono" ' + (canSendFiles ? '' : 'disabled') + ' onclick="sendLinkCommand(\'link.pickSendFolder\', {})">Send folder</button>' +
      '</div>' +
      '<div class="link-device-meta" style="margin-bottom:8px;">' + escapeHtml(transferHintText) + '</div>' +
      transferRowsHtml +
    '</section>';

  var mainToolsColHtml =
    '<div class="link-col">' +
      otpPanelHtml +
      chatInboxHtml +
      fileTransferPanelHtml +
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">Clipboard &amp; link handoff</h2>' +
          quickClipActionHtml +
        '</div>' +
        '<div class="link-composer">' +
          '<textarea id="linkComposerInput" class="link-textarea" placeholder="Paste text, a URL, or a map link to send over Wi-Fi..." oninput="updateLinkDraft(\'composer\', this.value)" onblur="flushDeferredLinkRender()">' + escapeHtml(draft.composer || '') + '</textarea>' +
          '<div class="link-actions-bar">' +
            '<span class="link-device-meta">Direct encrypted transfer over local Wi-Fi</span>' +
            '<div class="action-group">' +
              '<button type="button" class="btn btn-sm mono" ' + (ls.connected ? '' : 'disabled') + ' onclick="submitLinkOpenUrl()">Open link on ' + (isAndroid ? 'PC' : 'Fold 8') + '</button>' +
              '<button type="button" class="btn btn-sm btn-accent mono" ' + (ls.connected ? '' : 'disabled') + ' onclick="submitLinkClipboardText()">Send text</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<h2 class="section-title mono">Recent handoff activity</h2>' +
        '</div>' +
        feedHtml +
      '</section>' +
    '</div>';

  var pairingColHtml =
    '<div class="link-col">' +
      controlPanelHtml +
      phase2WhitelistPanelHtml +
    '</div>';

  container.innerHTML =
    '<div class="link-workspace">' +
      previewNoteHtml +
      errorHtml +
      dndHtml +

      '<section class="link-status-bar">' +
        '<div class="link-device-block">' +
          '<div class="link-device-title">' +
            '<span class="link-mini-dot" style="background:' + (ls.isRinging ? 'var(--danger)' : (ls.connected ? '#16a34a' : 'var(--text-muted)')) + ';"></span>' +
            '<span>' + escapeHtml(peerTitle) + '</span>' +
          '</div>' +
          '<div class="link-device-meta mono">' + escapeHtml(statusLine) + '</div>' +
        '</div>' +
        '<div class="link-telemetry-row">' +
          batteryHtml +
          ringBtnHtml +
        '</div>' +
      '</section>' +

      '<div class="link-grid">' +
        (ls.paired ? (mainToolsColHtml + pairingColHtml) : (pairingColHtml + mainToolsColHtml)) +
      '</div>' +
    '</div>';
}

function notifyAndroidSyncFinished() {
  try {
    if (window.KuronekoBridge && typeof window.KuronekoBridge.onSyncFinished === 'function') {
      window.KuronekoBridge.onSyncFinished();
    }
  } catch (e) {}
}

function initAndroidBridge() {
  window.onKuronekoFoldChange = function (mode) {
    if (mode === 'inner' || mode === 'cover') {
      document.documentElement.dataset.fold = mode;
    }
  };
  window.onKuronekoSharedText = function (text) {
    var clean = String(text || '').trim();
    if (!clean) return;
    openIdeaModal();
    var txt = document.getElementById('ideaContent');
    if (txt) {
      txt.value = clean;
      txt.focus();
    }
  };
  window.onKuronekoLinkState = function (linkObj) {
    applyIncomingLinkState(linkObj);
  };
  try {
    if (window.KuronekoBridge) {
      if (typeof window.KuronekoBridge.getFoldState === 'function') {
        var mode = window.KuronekoBridge.getFoldState();
        if (mode === 'inner' || mode === 'cover') {
          document.documentElement.dataset.fold = mode;
        }
      }
      if (typeof window.KuronekoBridge.getLinkState === 'function') {
        var rawLink = window.KuronekoBridge.getLinkState();
        if (rawLink) applyIncomingLinkState(JSON.parse(rawLink));
      }
      if (typeof window.KuronekoBridge.notifyReady === 'function') {
        window.KuronekoBridge.notifyReady();
      }
    }
  } catch (e) {}
}

function initDesktopBridge() {
  if (!isDesktopTray()) return;
  try {
    if (window.chrome && window.chrome.webview && typeof window.chrome.webview.addEventListener === 'function') {
      window.chrome.webview.addEventListener('message', function (ev) {
        var data = ev && ev.data;
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (e) { return; }
        }
        if (data && data.type === 'desktopState') {
          state.desktopState = {
            layout: data.layout || 'right',
            autoHide: data.autoHide !== false,
            topMost: Boolean(data.topMost),
            autoStart: Boolean(data.autoStart),
            hotkey: data.hotkey || 'Alt+Q',
            hotkeyActive: data.hotkeyActive !== false,
            nativeHotkeyRecorder: Boolean(data.nativeHotkeyRecorder)
          };
          if (typeof data.hotkeyRecording === 'boolean') {
            state.hotkeyRecording = data.hotkeyRecording;
            if (!data.hotkeyRecording) {
              window.removeEventListener('keydown', onHotkeyRecordKeydown, true);
              window.removeEventListener('blur', onHotkeyRecordBlur);
            }
          }
          if (data.error) showToast(data.error, false);
          if (state.activeTab === 'settings') renderCurrentView();
        } else if (data && data.type === 'linkState') {
          applyIncomingLinkState(data);
        } else if (data && data.type === 'linkOtpCopied') {
          showToast(data.ok ? 'OTP copied to PC clipboard (sync excluded)' : 'OTP expired', false);
        } else if (data && data.type === 'linkFocusChat') {
          focusLinkChatById(data.chatId || '');
        }
      });
      sendDesktopCmd('getState');
      sendDesktopCmd('link.getState');
    }
  } catch (e) {}
}

function loadPreferences() {
  if (!isAppsScript()) {
    state.preferencesLoaded = true;
    state.preferences = [
      { topic: 'Singapore', weight: 10, lastActive: formatDDMMYYYY(getTodayIso()) },
      { topic: 'Star Rail', weight: 12, lastActive: formatDDMMYYYY(getTodayIso()) },
      { topic: 'ACG', weight: 9, lastActive: formatDDMMYYYY(getTodayIso()) }
    ];
    if (state.activeTab === 'settings') renderCurrentView();
    return;
  }
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.preferencesLoaded = true;
      state.preferences = Array.isArray(list) ? list : [];
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Preferences load failed: ' + (err.message || err), false);
    })
    .getPreferences();
}

function submitNewPreference() {
  var topicEl = document.getElementById('prefNewTopic');
  var weightEl = document.getElementById('prefNewWeight');
  var topic = topicEl ? topicEl.value.trim() : '';
  var weight = weightEl ? (Number(weightEl.value) || 5) : 5;
  if (!topic) {
    showToast('Enter a topic name', false);
    return;
  }
  if (!isAppsScript()) {
    state.preferences = state.preferences.filter(function (p) { return p.topic.toLowerCase() !== topic.toLowerCase(); });
    state.preferences.unshift({ topic: topic, weight: weight, lastActive: formatDDMMYYYY(getTodayIso()) });
    showToast('Topic saved (Preview)', false);
    renderCurrentView();
    return;
  }
  setLoading(true, 'SAVING TOPIC...');
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.preferences = Array.isArray(list) ? list : state.preferences;
      setLoading(false, 'UPDATED ' + state.updatedAt);
      showToast('Preference saved to Google Sheet', false);
      renderCurrentView();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'ERROR');
      showToast('Save failed: ' + (err.message || err), false);
    })
    .upsertPreference(topic, weight);
}

function adjustPreferenceWeight(topic, delta) {
  var found = state.preferences.find(function (p) { return p.topic === topic; });
  if (!found) return;
  var nextWeight = Math.max(0, (Number(found.weight) || 0) + delta);
  found.weight = nextWeight;
  state.preferences.sort(function (a, b) { return b.weight - a.weight; });
  renderCurrentView();
  if (!isAppsScript()) return;
  getBackendRun()
    .withSuccessHandler(function (list) {
      if (Array.isArray(list)) state.preferences = list;
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Update failed: ' + (err.message || err), false);
    })
    .upsertPreference(topic, nextWeight);
}

function removePreference(topic) {
  state.preferences = state.preferences.filter(function (p) { return p.topic !== topic; });
  renderCurrentView();
  showToast('Topic removed', false);
  if (!isAppsScript()) return;
  getBackendRun()
    .withSuccessHandler(function (list) {
      if (Array.isArray(list)) state.preferences = list;
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Delete failed: ' + (err.message || err), false);
    })
    .deletePreference(topic);
}

var FEED_CATEGORY_OPTIONS = ['新加坡大事', '世界大事', '本地生活', '游戏动态', '科技前沿'];

function loadFeeds() {
  if (!isAppsScript()) {
    state.feedsLoaded = true;
    state.feeds = [
      { name: 'CNA Singapore', category: '新加坡大事', url: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=10416', enabled: true, limit: 5, lastStatus: 'OK (5 RSS) · Preview' },
      { name: 'The Straits Times SG', category: '新加坡大事', url: 'https://www.straitstimes.com/news/singapore/rss.xml', enabled: true, limit: 5, lastStatus: 'OK (5 RSS) · Preview' },
      { name: 'BBC World News', category: '世界大事', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', enabled: true, limit: 5, lastStatus: 'OK (5 RSS) · Preview' },
      { name: '联合早报 · 国际', category: '世界大事', url: 'https://plink.anyfeeder.com/zaobao/realtime/world', enabled: true, limit: 5, lastStatus: 'OK (5 RSS) · Preview' },
      { name: 'The Verge', category: '科技前沿', url: 'https://www.theverge.com/rss/index.xml', enabled: true, limit: 5, lastStatus: 'OK (5 Atom) · Preview' }
    ];
    if (state.activeTab === 'settings') renderCurrentView();
    return;
  }
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.feedsLoaded = true;
      state.feeds = Array.isArray(list) ? list : [];
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      state.feedsLoaded = true;
      showToast('Feeds load failed: ' + (err.message || err), false);
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .getFeeds();
}

function submitNewFeed() {
  var nameEl = document.getElementById('feedNewName');
  var catEl = document.getElementById('feedNewCategory');
  var urlEl = document.getElementById('feedNewUrl');
  var name = nameEl ? nameEl.value.trim() : '';
  var category = catEl ? catEl.value.trim() : '世界大事';
  var url = urlEl ? urlEl.value.trim() : '';

  if (!name) {
    showToast('Enter a feed name', false);
    return;
  }
  if (!/^https?:\/\/\S+$/i.test(url)) {
    showToast('Enter a valid http(s) RSS or Atom URL', false);
    return;
  }

  var payload = { name: name, category: category || '世界大事', url: url, enabled: true, limit: 5 };

  if (!isAppsScript()) {
    state.feeds = state.feeds.filter(function (f) { return f.url.toLowerCase() !== url.toLowerCase(); });
    state.feeds.unshift(Object.assign({}, payload, { lastStatus: 'Preview' }));
    showToast('Feed added (Preview)', false);
    renderCurrentView();
    return;
  }

  setLoading(true, 'SAVING FEED...');
  getBackendRun()
    .withSuccessHandler(function (list) {
      state.feeds = Array.isArray(list) ? list : state.feeds;
      setLoading(false, 'UPDATED ' + state.updatedAt);
      showToast('RSS feed saved to Google Sheet', false);
      renderCurrentView();
    })
    .withFailureHandler(function (err) {
      setLoading(false, 'ERROR');
      showToast('Save feed failed: ' + (err.message || err), false);
    })
    .upsertFeed(payload);
}

function toggleFeedByIndex(idx) {
  var feed = state.feeds[idx];
  if (!feed) return;
  var nextEnabled = !feed.enabled;
  feed.enabled = nextEnabled;
  renderCurrentView();
  if (!isAppsScript()) {
    showToast(feed.name + (nextEnabled ? ' enabled (Preview)' : ' paused (Preview)'), false);
    return;
  }
  getBackendRun()
    .withSuccessHandler(function (list) {
      if (Array.isArray(list)) state.feeds = list;
      if (state.activeTab === 'settings') renderCurrentView();
      showToast(feed.name + (nextEnabled ? ' enabled' : ' paused'), false);
    })
    .withFailureHandler(function (err) {
      feed.enabled = !nextEnabled;
      if (state.activeTab === 'settings') renderCurrentView();
      showToast('Toggle failed: ' + (err.message || err), false);
    })
    .toggleFeed(feed.url, nextEnabled);
}

function testFeedByIndex(idx) {
  var feed = state.feeds[idx];
  if (!feed) return;
  if (!isAppsScript()) {
    showToast('Preview OK: ' + feed.name + ' (5 items)', false);
    return;
  }
  state.testingFeedUrl = feed.url;
  renderCurrentView();
  getBackendRun()
    .withSuccessHandler(function (res) {
      state.testingFeedUrl = '';
      if (res && res.statusText) feed.lastStatus = res.statusText;
      if (state.activeTab === 'settings') renderCurrentView();
      if (res && res.ok) {
        showToast(feed.name + ': OK (' + res.count + ' ' + (res.format || 'RSS') + ')', false);
      } else {
        showToast(feed.name + ' failed: ' + ((res && res.error) || 'Unknown error'), false);
      }
    })
    .withFailureHandler(function (err) {
      state.testingFeedUrl = '';
      if (state.activeTab === 'settings') renderCurrentView();
      showToast('Test failed: ' + (err.message || err), false);
    })
    .testFeed(feed.url);
}

function removeFeedByIndex(idx) {
  var feed = state.feeds[idx];
  if (!feed) return;
  var targetUrl = feed.url;
  state.feeds.splice(idx, 1);
  renderCurrentView();
  showToast('Feed removed: ' + feed.name, false);
  if (!isAppsScript()) return;
  getBackendRun()
    .withSuccessHandler(function (list) {
      if (Array.isArray(list)) state.feeds = list;
      if (state.activeTab === 'settings') renderCurrentView();
    })
    .withFailureHandler(function (err) {
      showToast('Delete feed failed: ' + (err.message || err), false);
      loadFeeds();
    })
    .deleteFeed(targetUrl);
}

function saveSettingsApiConnection() {
  var urlEl = document.getElementById('setApiUrl');
  var tokEl = document.getElementById('setApiToken');
  var apiUrl = urlEl ? urlEl.value.trim() : '';
  var apiToken = tokEl ? tokEl.value.trim() : '';
  if (!apiUrl || !apiToken) {
    showToast('Both API URL and API Token are required', false);
    return;
  }
  if (apiUrl.indexOf('github.io') !== -1 || apiUrl.indexOf('script.google.com') === -1) {
    showToast('Use your script.google.com/macros/s/.../exec API URL (not github.io)', false);
    return;
  }
  setLoading(true, 'TESTING CONNECTION...');
  saveConnConfig(apiUrl, apiToken);
  callRemoteApi('ping', [])
    .then(function () {
      updateConnectionUi();
      showToast('Connected! Syncing live data...', false);
      state.emailCache = {};
      state.preferencesLoaded = false;
      state.feedsLoaded = false;
      refreshAll();
      loadPreferences();
      loadFeeds();
    })
    .catch(function (err) {
      setLoading(false, 'AUTH FAILED');
      showToast('Connect failed: ' + (err.message || err), false);
    });
}

function clearLocalUiCache() {
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch (e) {}
  state.emailCache = {};
  showToast('Clearing app cache & reloading...', false);

  var tasks = [];
  if (window.caches && typeof window.caches.keys === 'function') {
    tasks.push(
      window.caches.keys()
        .then(function (keys) {
          return Promise.all(keys.map(function (k) { return window.caches.delete(k); }));
        })
        .catch(function () {})
    );
  }
  if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
    tasks.push(
      navigator.serviceWorker.getRegistrations()
        .then(function (regs) {
          return Promise.all(regs.map(function (r) { return r.unregister(); }));
        })
        .catch(function () {})
    );
  }

  Promise.all(tasks).finally(function () {
    window.location.reload();
  });
}

function copyDevicePairingLink() {
  var c = getConnConfig();
  if (!c.apiUrl || !c.apiToken) {
    showToast('Connect API first before creating a pairing link', false);
    return;
  }
  var payload = btoa(JSON.stringify({ u: c.apiUrl, t: c.apiToken }));
  var baseUrl = window.location.origin + window.location.pathname;
  var setupUrl = baseUrl + '#connect=' + encodeURIComponent(payload);
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(setupUrl)
      .then(function () {
        showToast('Setup link copied! Open it on your phone to auto-connect', false);
      })
      .catch(function () {
        window.prompt('Copy this private one-tap setup link:', setupUrl);
      });
  } else {
    window.prompt('Copy this private one-tap setup link:', setupUrl);
  }
}

function mapKeyboardCodeToHotkeyName(code) {
  if (!code) return '';
  if (/^Key([A-Z])$/.test(code)) return code.slice(3);
  if (/^Digit([0-9])$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  if (/^Numpad([0-9])$/.test(code)) return 'Num' + code.slice(6);
  var map = {
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    Insert: 'Insert',
    Delete: 'Delete',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: '\'',
    Comma: ',',
    Period: '.',
    Slash: '/',
    NumpadAdd: 'Num+',
    NumpadSubtract: 'Num-',
    NumpadMultiply: 'Num*',
    NumpadDivide: 'Num/',
    NumpadDecimal: 'Num.'
  };
  return map[code] || '';
}

function onHotkeyRecordBlur() {
  if (state.hotkeyRecording) {
    stopHotkeyRecording(true);
  }
}

function onHotkeyRecordKeydown(ev) {
  if (!state.hotkeyRecording) return;
  ev.preventDefault();
  ev.stopPropagation();

  if (ev.code === 'Escape' && !ev.ctrlKey && !ev.altKey && !ev.shiftKey && !ev.metaKey) {
    stopHotkeyRecording(true);
    showToast('Hotkey recording cancelled', false);
    return;
  }

  // Ignore pure modifier presses until a main key is pressed
  if (
    ev.code === 'ControlLeft' || ev.code === 'ControlRight' ||
    ev.code === 'AltLeft' || ev.code === 'AltRight' ||
    ev.code === 'ShiftLeft' || ev.code === 'ShiftRight' ||
    ev.code === 'MetaLeft' || ev.code === 'MetaRight'
  ) {
    return;
  }

  var mainKey = mapKeyboardCodeToHotkeyName(ev.code);
  if (!mainKey) {
    showToast('Unsupported key — try A–Z, 0–9, F1–F12, Space, arrows, or punctuation', false);
    return;
  }

  var isFunctionKey = /^F([1-9]|1[0-2])$/.test(mainKey);
  var hasModifier = ev.ctrlKey || ev.altKey || ev.shiftKey || ev.metaKey;
  if (!isFunctionKey && !hasModifier) {
    showToast('Include Ctrl, Alt, Shift, or Win (or press F1–F12)', false);
    return;
  }

  if (ev.altKey && !ev.ctrlKey && !ev.shiftKey && !ev.metaKey && (mainKey === 'F4' || mainKey === 'Tab')) {
    showToast('System shortcut reserved — try another combo', false);
    return;
  }

  var parts = [];
  if (ev.ctrlKey) parts.push('Ctrl');
  if (ev.altKey) parts.push('Alt');
  if (ev.shiftKey) parts.push('Shift');
  if (ev.metaKey) parts.push('Win');
  parts.push(mainKey);
  var combo = parts.join('+');

  stopHotkeyRecording(false);
  sendDesktopCmd('setHotkey', combo);
}

function startHotkeyRecording() {
  if (!isDesktopTray()) return;
  if (state.hotkeyRecording) return;
  state.hotkeyRecording = true;
  sendDesktopCmd('setHotkeyRecording', true);
  // Only attach JS keydown fallback if running an older tray build without native WH_KEYBOARD_LL recorder
  if (!state.desktopState.nativeHotkeyRecorder) {
    window.addEventListener('keydown', onHotkeyRecordKeydown, true);
    window.addEventListener('blur', onHotkeyRecordBlur);
  }
  if (state.activeTab === 'settings') renderCurrentView();
}

function stopHotkeyRecording(resumePrevious) {
  if (!state.hotkeyRecording) return;
  state.hotkeyRecording = false;
  window.removeEventListener('keydown', onHotkeyRecordKeydown, true);
  window.removeEventListener('blur', onHotkeyRecordBlur);
  if (resumePrevious) {
    sendDesktopCmd('setHotkeyRecording', false);
  }
  if (state.activeTab === 'settings') renderCurrentView();
}

function renderSettingsView(container) {
  var c = getConnConfig();
  var connected = Boolean(c.apiUrl && c.apiToken);
  var ds = state.desktopState;

  var desktopSectionHtml = '';
  if (isDesktopTray()) {
    var hotkeyControlHtml = state.hotkeyRecording
      ? '<div class="hotkey-recorder">' +
          '<span class="hotkey-kbd is-recording mono">PRESS KEYS...</span>' +
          '<button type="button" class="btn btn-xs mono" onclick="stopHotkeyRecording(true)">CANCEL</button>' +
        '</div>'
      : '<div class="hotkey-recorder">' +
          '<span class="hotkey-kbd mono ' + (ds.hotkeyActive ? '' : 'is-error') + '">' + escapeHtml(ds.hotkey || 'Alt+Q') + '</span>' +
          '<button type="button" class="btn btn-xs btn-accent mono" onclick="startHotkeyRecording()">RECORD</button>' +
          (ds.hotkey && ds.hotkey !== 'Alt+Q'
            ? '<button type="button" class="btn btn-xs mono" onclick="sendDesktopCmd(\'setHotkey\', \'Alt+Q\')">RESET</button>'
            : '') +
        '</div>';

    desktopSectionHtml =
      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">' +
            '<span>DESKTOP TRAY</span>' +
            '<span class="range-badge">PC ONLY</span>' +
          '</div>' +
          '<div class="action-group">' +
            '<button type="button" class="btn btn-xs mono" onclick="sendDesktopCmd(\'hide\')">HIDE TO TRAY</button>' +
            '<button type="button" class="btn btn-xs btn-danger mono" onclick="sendDesktopCmd(\'exit\')">EXIT APP</button>' +
          '</div>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Window Dock &amp; Layout</span>' +
            '<span class="settings-row-desc">Dock on either Left or Right edge (you can also drag the window to either edge to snap).</span>' +
          '</div>' +
          '<div class="action-group">' +
            '<button type="button" class="btn btn-xs mono ' + (ds.layout === 'left' ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setLayout\', \'left\')">LEFT EDGE</button>' +
            '<button type="button" class="btn btn-xs mono ' + (ds.layout === 'right' ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setLayout\', \'right\')">RIGHT EDGE</button>' +
            '<button type="button" class="btn btn-xs mono ' + (ds.layout === 'wide' ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setLayout\', \'wide\')">WIDE CENTER</button>' +
          '</div>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Edge Auto-Hide (QQ Style)</span>' +
            '<span class="settings-row-desc">Tucks into a 5px crimson strip on whichever side (Left or Right) you dock to; slides out on mouse hover.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ds.autoHide ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setAutoHide\', ' + (!ds.autoHide) + ')">' + (ds.autoHide ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Always on Top</span>' +
            '<span class="settings-row-desc">Keep Kuroneko System floating above other desktop windows.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ds.topMost ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setTopMost\', ' + (!ds.topMost) + ')">' + (ds.topMost ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Start with Windows</span>' +
            '<span class="settings-row-desc">Launch automatically in the system tray when you sign in.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono ' + (ds.autoStart ? 'btn-accent' : '') + '" onclick="sendDesktopCmd(\'setAutoStart\', ' + (!ds.autoStart) + ')">' + (ds.autoStart ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">Global Toggle Hotkey</span>' +
            '<span class="settings-row-desc">' +
              (state.hotkeyRecording
                ? 'Press your desired key combo (Ctrl/Alt/Shift/Win + key, or F1–F12). Press Esc to cancel.'
                : (ds.hotkeyActive
                    ? 'Active: press ' + escapeHtml(ds.hotkey) + ' from anywhere. Click RECORD to set any custom shortcut.'
                    : 'Current hotkey conflicted with another app — click RECORD to choose another.')) +
            '</span>' +
          '</div>' +
          hotkeyControlHtml +
        '</div>' +
      '</section>';
  }

  var enabledFeedCount = state.feeds.filter(function (f) { return f.enabled; }).length;
  var feedsHtml = !state.feedsLoaded
    ? '<div class="empty-box mono">LOADING RSS FEEDS...</div>'
    : (!state.feeds.length
        ? '<div class="empty-box mono">NO RSS FEEDS CONFIGURED</div>'
        : '<div class="feed-mgr-list">' + state.feeds.map(function (f, idx) {
            var isTesting = state.testingFeedUrl === f.url;
            var statusStr = f.lastStatus || '';
            var isErr = /^(ERR|HTTP|EMPTY)/i.test(statusStr);
            return '<div class="feed-row ' + (f.enabled ? '' : 'is-disabled') + '">' +
              '<div class="feed-row-info">' +
                '<div class="feed-row-head">' +
                  '<span class="pref-topic">' + escapeHtml(f.name) + '</span>' +
                  '<span class="tag tag-accent mono">' + escapeHtml(f.category || '世界大事') + '</span>' +
                '</div>' +
                '<div class="feed-url mono" title="' + escapeHtml(f.url) + '">' + escapeHtml(f.url) + '</div>' +
                (statusStr
                  ? '<div class="feed-status mono ' + (isErr ? 'feed-status-err' : '') + '">' + escapeHtml(statusStr) + '</div>'
                  : '') +
              '</div>' +
              '<div class="pref-controls mono">' +
                '<button type="button" class="btn btn-xs mono" ' + (isTesting ? 'disabled' : '') + ' onclick="testFeedByIndex(' + idx + ')">' + (isTesting ? '...' : 'TEST') + '</button>' +
                '<button type="button" class="btn btn-xs mono ' + (f.enabled ? 'btn-accent' : '') + '" onclick="toggleFeedByIndex(' + idx + ')">' + (f.enabled ? 'ON' : 'OFF') + '</button>' +
                '<button type="button" class="btn btn-xs btn-danger mono" onclick="removeFeedByIndex(' + idx + ')">DEL</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>');

  var feedCatOptsHtml = FEED_CATEGORY_OPTIONS.map(function (c) {
    return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>';
  }).join('');

  var prefsHtml = !state.preferencesLoaded
    ? '<div class="empty-box mono">LOADING PREFERENCES...</div>'
    : (!state.preferences.length
        ? '<div class="empty-box mono">NO INTEREST TOPICS CONFIGURED</div>'
        : '<div class="pref-list">' + state.preferences.map(function (p) {
            var safeTopic = escapeHtml(p.topic);
            var jsTopic = p.topic.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            return '<div class="pref-row">' +
              '<div>' +
                '<div class="pref-topic">' + safeTopic + '</div>' +
                (p.lastActive ? '<div class="pref-meta mono">LAST ACTIVE · ' + escapeHtml(p.lastActive) + '</div>' : '') +
              '</div>' +
              '<div class="pref-controls mono">' +
                '<button type="button" class="btn btn-xs mono" onclick="adjustPreferenceWeight(\'' + jsTopic + '\', -1)">-1</button>' +
                '<span class="pref-weight">' + escapeHtml(p.weight) + '</span>' +
                '<button type="button" class="btn btn-xs mono" onclick="adjustPreferenceWeight(\'' + jsTopic + '\', 1)">+1</button>' +
                '<button type="button" class="btn btn-xs btn-danger mono" onclick="removePreference(\'' + jsTopic + '\')">DEL</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>');

  container.innerHTML =
    '<div class="overview-stack">' +
      desktopSectionHtml +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">' +
            '<span>API CONNECTION</span>' +
            '<span class="range-badge">' + (connected ? 'LIVE API' : 'PREVIEW') + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono" onclick="clearLocalUiCache()">CLEAR CACHE</button>' +
        '</div>' +
        '<p class="modal-hint">Stored strictly in this device\'s local browser storage. Never synced to GitHub.</p>' +
        '<div class="form-grid">' +
          '<div class="form-field full">' +
            '<label class="field-label mono" for="setApiUrl">APPS SCRIPT API URL</label>' +
            '<input id="setApiUrl" class="input mono" type="url" value="' + escapeHtml(c.apiUrl) + '" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="off" />' +
          '</div>' +
          '<div class="form-field full">' +
            '<label class="field-label mono" for="setApiToken">API TOKEN</label>' +
            '<div class="input-with-action">' +
              '<input id="setApiToken" class="input mono" type="password" value="' + escapeHtml(c.apiToken) + '" placeholder="Paste your secret API_TOKEN..." autocomplete="off" />' +
              '<button type="button" class="btn btn-xs mono input-action-btn" data-toggle-secret="setApiToken" aria-pressed="false" onclick="toggleSecretVisibility(\'setApiToken\', this)">SHOW</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="action-group" style="justify-content:space-between;">' +
          '<button type="button" class="btn btn-sm btn-danger mono" onclick="disconnectTerminal()">DISCONNECT</button>' +
          '<button type="button" class="btn btn-sm btn-accent mono" onclick="saveSettingsApiConnection()">CONNECT &amp; SYNC</button>' +
        '</div>' +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">DEVICE QUICK PAIRING</div>' +
        '</div>' +
        '<div class="settings-row">' +
          '<div class="settings-row-info">' +
            '<span class="settings-row-label">One-Tap Setup Link (Phone / New PC)</span>' +
            '<span class="settings-row-desc">Copies a private link using a URL fragment (#connect=...) that auto-links your device and wipes itself from the address bar. Do not share publicly.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-soft mono" ' + (connected ? '' : 'disabled') + ' onclick="copyDevicePairingLink()">COPY SETUP LINK</button>' +
        '</div>' +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">APPEARANCE // THEME</div>' +
        '</div>' +
        '<div id="settingsThemePanel">' + buildGroupedThemeHtml() + '</div>' +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">' +
            '<span>RSS NEWS FEEDS</span>' +
            '<span class="range-badge">' + enabledFeedCount + '/' + state.feeds.length + ' ON</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono" onclick="loadFeeds()">RELOAD</button>' +
        '</div>' +
        '<p class="modal-hint">Supports both RSS 2.0 and Atom XML feeds. Daily brief selects 6–9 items (新加坡大事 top priority incl. govt policy, ≥2 世界大事, plus balanced 本地生活/ODEX/ACG/Gaming/Tech) with URL deduplication.</p>' +
        '<div class="feed-add-grid">' +
          '<input id="feedNewName" class="input" type="text" placeholder="Feed name (e.g. Reuters World)..." />' +
          '<select id="feedNewCategory" class="select">' + feedCatOptsHtml + '</select>' +
          '<input id="feedNewUrl" class="input mono feed-add-url" type="url" placeholder="https://example.com/feed.xml" onkeydown="if(event.key===\'Enter\')submitNewFeed()" />' +
          '<button type="button" class="btn btn-accent mono" onclick="submitNewFeed()">ADD</button>' +
        '</div>' +
        feedsHtml +
      '</section>' +

      '<section class="panel-box">' +
        '<div class="section-header">' +
          '<div class="section-title mono">' +
            '<span>BRIEFS INTEREST PREFERENCES</span>' +
            '<span class="range-badge">CLOUD SYNCED</span>' +
          '</div>' +
          '<button type="button" class="btn btn-xs mono" onclick="loadPreferences()">RELOAD</button>' +
        '</div>' +
        '<div class="pref-add-row">' +
          '<input id="prefNewTopic" class="input" type="text" placeholder="Add topic (e.g. 新加坡本地, ACG)..." onkeydown="if(event.key===\'Enter\')submitNewPreference()" />' +
          '<input id="prefNewWeight" class="input mono" type="number" min="1" max="100" value="8" placeholder="Weight" />' +
          '<button type="button" class="btn btn-accent mono" onclick="submitNewPreference()">ADD</button>' +
        '</div>' +
        prefsHtml +
      '</section>' +
    '</div>';
}

// ==========================================
// 11.5 KURONEKO V2-C PIXEL PATROL CATS
// ==========================================
var kuronekoPatrol = (function initKuronekoPatrol() {
  var HEAD_A = [
    '....................',
    '....................',
    '...KK...............',
    '..KK........K...K...',
    '..K.........KK.KK...',
    '..K........KKKKKKK..',
    '..KK.......KKKKKKKK.',
    '...KK......KKKKKKKK.',
    '....KK.....KKKKKKK..'
  ];
  var HEAD_B = [
    '....................',
    '....................',
    '....KK..............',
    '...KK.......K...K...',
    '...K........KK.KK...',
    '...K.......KKKKKKK..',
    '...KK......KKKKKKKK.',
    '....KK.....KKKKKKKK.',
    '....KK.....KKKKKKK..'
  ];
  var HEAD_ALERT = [
    '....................',
    '...K................',
    '...K................',
    '...K........K...K...',
    '...K........KK.KK...',
    '...K.......KKKKKKK..',
    '...K.......KKKKKKKK.',
    '...KK......KKKKKKKK.',
    '....KK.....KKKKKKK..'
  ];
  var TORSO_A = [
    '.....KKKKKKKKKTTT...',
    '.....KKKKKKKKKTK....',
    '.....KKKKKKKTTKK....',
    '......KKKKKKKKKK....'
  ];
  var TORSO_B = [
    '.....KKKKKKKKKTTT...',
    '.....KKKKKKKKKTK....',
    '.....KKKKKKKKTKK....',
    '......KKKKKKTKKK....'
  ];
  var WALK_LEGS = [
    ['......KKK....KKK....', '.....K..K...K..K....', '.....K..KK..K...K...'],
    ['......KKK....KKK....', '......K.K....K.K....', '......KK......KK....'],
    ['......KKK....KKK....', '.......KK...KK......', '......K.K...K.K.....'],
    ['......KKK....KKK....', '.....K.K.....K.K....', '.......KK...KK......']
  ];
  var IDLE_LEGS = [
    ['......KK......KK....', '......KK......KK....', '......KK......KK....'],
    ['......KK......KK....', '......KK......KK....', '......KK......KK....']
  ];
  var ALERT_LEGS = [
    ['......KK......KK....', '.....KK........KK...', '.....KK........KK...']
  ];

  function buildSvg(rows) {
    var h = rows.length;
    var w = rows[0].length;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var rimRects = '';
    var bodyRects = '';
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var ch = rows[y][x];
        if (ch === '.') {
          for (var d = 0; d < 4; d++) {
            var ny = y + dirs[d][1];
            var nx = x + dirs[d][0];
            if (ny >= 0 && ny < h && nx >= 0 && nx < w && rows[ny][nx] !== '.') {
              rimRects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="var(--cat-rim)"/>';
              break;
            }
          }
        } else {
          var fill = ch === 'T' ? 'var(--accent)' : 'var(--cat-fur)';
          bodyRects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + fill + '"/>';
        }
      }
    }
    return '<svg class="cat-pixel-svg" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg">' + rimRects + bodyRects + '</svg>';
  }

  var FRAMES = {
    walk: WALK_LEGS.map(function (legs, i) {
      return buildSvg((i % 2 === 0 ? HEAD_A : HEAD_B).concat(i % 2 === 0 ? TORSO_A : TORSO_B, legs));
    }),
    idle: IDLE_LEGS.map(function (legs, i) {
      return buildSvg((i % 2 === 0 ? HEAD_A : HEAD_B).concat(TORSO_B, legs));
    }),
    alert: ALERT_LEGS.map(function (legs) {
      return buildSvg(HEAD_ALERT.concat(TORSO_A, legs));
    })
  };

  // Stationary rooftop lounging poses for #sidebarCatTrack (L1: upright tail sway, L4: roof-edge J-hook dangling tail)
  var L1_BODY = [
    '.....KKKKKKKKKTTT.....',
    '....KKKKKKKKKKTKK.....',
    '....KKKKKKKKTTKKKK....',
    '....KKKKKKKKKKKKKKK...',
    '.....KKKKKKKKKKKKKKK..'
  ];
  var L1_TAIL_L = [
    '......................',
    '......................',
    '..KK..................',
    '.KK..........K...K....',
    '.K...........KK.KK....',
    '.K..........KKKKKKK...',
    '.KK.........KKKKKKKK..',
    '..KK........KKKKKKKK..',
    '...KK.......KKKKKKK...'
  ];
  var L1_TAIL_M = [
    '......................',
    '......................',
    '...KK.................',
    '..KK.........K...K....',
    '..K..........KK.KK....',
    '..K.........KKKKKKK...',
    '..KK........KKKKKKKK..',
    '...KK.......KKKKKKKK..',
    '....KK......KKKKKKK...'
  ];
  var L1_TAIL_R = [
    '......................',
    '......................',
    '.....KK...............',
    '....KK.......K...K....',
    '....K........KK.KK....',
    '...KK.......KKKKKKK...',
    '...K........KKKKKKKK..',
    '...KK.......KKKKKKKK..',
    '....KK......KKKKKKK...'
  ];
  var L4_UPPER = [
    '........................',
    '........................',
    '..............K...K.....',
    '..............KK.KK.....',
    '.............KKKKKKK....',
    '.............KKKKKKKK...',
    '.............KKKKKKKK...',
    '.............KKKKKKK....',
    '......KKKKKKKKKTTT......',
    '.....KKKKKKKKKKTKK......',
    '....KKKKKKKKKTTKKKKKK...',
    '....KKKKKKKKKKKKKKKKKK..'
  ];
  var L4_DROP_L = [
    '...KK...................',
    '..KK....................',
    '..K.....................',
    '.KK.....................',
    '.KK.....................',
    '..KK....................',
    '...K....................',
    '........................'
  ];
  var L4_DROP_M = [
    '...KK...................',
    '...K....................',
    '..KK....................',
    '..K.....................',
    '..KK....................',
    '...KK...................',
    '....KK..................',
    '........................'
  ];
  var L4_DROP_R = [
    '...KK...................',
    '...KK...................',
    '....K...................',
    '....KK..................',
    '.....K..................',
    '.....KK.................',
    '......K.................',
    '........................'
  ];
  var LOUNGE_FRAMES = {
    l1: [L1_TAIL_L, L1_TAIL_M, L1_TAIL_R, L1_TAIL_M].map(function (t) { return buildSvg(t.concat(L1_BODY)); }),
    l4: [L4_DROP_L, L4_DROP_M, L4_DROP_R, L4_DROP_M].map(function (d) { return buildSvg(L4_UPPER.concat(d)); })
  };

  var isBusy = false;
  var globalAlertUntil = 0;
  var actors = [];
  var loungeHosts = [];
  var loungeState = {
    pose: Math.random() < 0.5 ? 'l1' : 'l4',
    frameTick: 1,
    frameAccum: 0,
    fastUntil: 0,
    lastSvg: ''
  };
  var rafId = 0;
  var lastTs = 0;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function applyLoungePose(pose) {
    loungeState.pose = pose;
    var svg = LOUNGE_FRAMES[pose][loungeState.frameTick % 4];
    loungeState.lastSvg = svg;
    for (var i = 0; i < loungeHosts.length; i++) {
      var h = loungeHosts[i];
      h.el.classList.toggle('is-l1', pose === 'l1');
      h.el.classList.toggle('is-l4', pose === 'l4');
      h.el.innerHTML = svg;
      h.track.setAttribute('title', 'Kuroneko Lounge (' + pose.toUpperCase() + ') // Click to switch L1 / L4');
    }
  }

  function registerLounge(trackId) {
    var track = document.getElementById(trackId);
    if (!track) return;
    var el = track.querySelector('.cat-lounge-actor');
    if (!el) return;

    loungeHosts.push({ track: track, el: el });
    track.addEventListener('click', function () {
      loungeState.fastUntil = performance.now() + 1800;
      loungeState.frameAccum = 0;
      applyLoungePose(loungeState.pose === 'l1' ? 'l4' : 'l1');
    });
  }

  function registerTrack(trackId, opts) {
    var track = document.getElementById(trackId);
    if (!track) return;
    var el = track.querySelector('.cat-actor');
    if (!el) return;

    var actor = {
      track: track,
      el: el,
      x: opts.startX || 12,
      dir: opts.dir || 1,
      speedWalk: opts.speedWalk || 0.028,
      speedBusy: opts.speedBusy || 0.068,
      targetX: null,
      pauseUntil: 0,
      nextPauseAt: performance.now() + (opts.firstPauseMs || 6500),
      alertUntil: 0,
      frameTick: opts.phase || 0,
      frameAccum: 0,
      lastSvg: ''
    };

    track.addEventListener('click', function (e) {
      var rect = track.getBoundingClientRect();
      var clickX = e.clientX - rect.left;
      var spriteW = el.offsetWidth || 30;
      var now = performance.now();
      // Clicking directly on the cat triggers a brief playful alert perk-up
      if (clickX >= actor.x - 4 && clickX <= actor.x + spriteW + 4) {
        actor.alertUntil = now + 1200;
        actor.targetX = null;
        return;
      }
      var maxX = Math.max(4, rect.width - spriteW - 4);
      actor.targetX = Math.max(4, Math.min(maxX, clickX - spriteW / 2));
      actor.pauseUntil = 0;
      actor.alertUntil = 0;
    });

    el.innerHTML = FRAMES.idle[0];
    actor.lastSvg = FRAMES.idle[0];
    el.style.transform = 'translate3d(' + Math.round(actor.x) + 'px,0,0) scaleX(' + actor.dir + ')';
    actors.push(actor);
  }

  function step(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(50, Math.max(0, ts - lastTs));
    lastTs = ts;

    for (var i = 0; i < actors.length; i++) {
      var a = actors[i];
      var trackW = a.track.clientWidth;
      if (!trackW) continue;
      var spriteW = a.el.offsetWidth || 30;
      var minX = 4;
      var maxX = Math.max(minX, trackW - spriteW - 4);
      if (a.x > maxX) a.x = maxX;

      var mode = 'walk';
      if (ts < globalAlertUntil || ts < a.alertUntil) {
        mode = 'alert';
      } else if (isBusy) {
        mode = 'busy';
      } else if (a.targetX === null && ts < a.pauseUntil) {
        mode = 'idle';
      } else if (a.targetX === null && ts >= a.nextPauseAt && maxX > minX + 16) {
        a.pauseUntil = ts + 1600 + ((i * 700 + Math.floor(ts) % 1400));
        a.nextPauseAt = a.pauseUntil + 6500 + (i * 2300);
        mode = 'idle';
      }

      var stepMs = mode === 'busy' ? 115 : (mode === 'walk' ? 200 : 480);
      a.frameAccum += dt;
      if (a.frameAccum >= stepMs) {
        a.frameAccum = 0;
        a.frameTick = (a.frameTick + 1) % 8;
      }

      if (mode === 'walk' || mode === 'busy') {
        var spd = mode === 'busy' ? a.speedBusy : (a.targetX !== null ? a.speedWalk * 1.65 : a.speedWalk);
        if (a.targetX !== null) {
          var diff = a.targetX - a.x;
          if (Math.abs(diff) <= 2.5) {
            a.x = a.targetX;
            a.targetX = null;
            a.pauseUntil = ts + 1400;
            a.nextPauseAt = ts + 7500;
          } else {
            a.dir = diff > 0 ? 1 : -1;
            a.x += a.dir * spd * dt;
          }
        } else if (maxX > minX + 2) {
          a.x += a.dir * spd * dt;
          if (a.x >= maxX) {
            a.x = maxX;
            a.dir = -1;
          } else if (a.x <= minX) {
            a.x = minX;
            a.dir = 1;
          }
        }
      }

      var seq = mode === 'alert' ? FRAMES.alert : (mode === 'idle' ? FRAMES.idle : FRAMES.walk);
      var svg = seq[a.frameTick % seq.length];
      if (svg !== a.lastSvg) {
        a.el.innerHTML = svg;
        a.lastSvg = svg;
      }
      a.el.style.transform = 'translate3d(' + Math.round(a.x) + 'px,0,0) scaleX(' + a.dir + ')';
    }

    if (loungeHosts.length > 0) {
      var anyVisible = false;
      for (var j = 0; j < loungeHosts.length; j++) {
        if (loungeHosts[j].track.clientWidth > 0) { anyVisible = true; break; }
      }
      if (anyVisible) {
        var lStepMs = (isBusy || ts < globalAlertUntil || ts < loungeState.fastUntil) ? 240 : 560;
        loungeState.frameAccum += dt;
        if (loungeState.frameAccum >= lStepMs) {
          loungeState.frameAccum = 0;
          loungeState.frameTick = (loungeState.frameTick + 1) % 4;
          var lSvg = LOUNGE_FRAMES[loungeState.pose][loungeState.frameTick];
          if (lSvg !== loungeState.lastSvg) {
            loungeState.lastSvg = lSvg;
            for (var k = 0; k < loungeHosts.length; k++) {
              if (loungeHosts[k].track.clientWidth > 0) {
                loungeHosts[k].el.innerHTML = lSvg;
              }
            }
          }
        }
      }
    }

    rafId = requestAnimationFrame(step);
  }

  function start() {
    if (actors.length === 0) {
      registerTrack('topbarCatTrack', { startX: 48, dir: -1, speedWalk: 0.032, speedBusy: 0.078, firstPauseMs: 8500, phase: 2 });
    }
    if (loungeHosts.length === 0) {
      registerLounge('sidebarCatTrack');
      registerLounge('mobileLoungeCat');
      applyLoungePose(loungeState.pose);
    }
    if (reducedMotion || rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(step);
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  return {
    start: start,
    setBusy: function (busy) { isBusy = Boolean(busy); },
    triggerAlert: function (ms) { globalAlertUntil = performance.now() + (ms || 2500); }
  };
})();
window.kuronekoPatrol = kuronekoPatrol;

// ==========================================
// 12. BOOTSTRAP & SERVICE WORKER
// ==========================================
consumeConnectHash();
initDesktopBridge();
initAndroidBridge();
if (!isDesktopTray() && !isAndroidShell()) initPreviewLinkState();
initSwipeToDismiss();
renderThemeSwitchers();
kuronekoPatrol.start();
updateConnectionUi();
switchTab(state.activeTab);
renderSidebarCalendar();
hydrateUiCache();
loadDashboardData();
loadInboxEmails();
loadScheduleAndTasks();

if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
  window.addEventListener('load', function () {
    var hadController = Boolean(navigator.serviceWorker.controller);
    var reloadedOnSwUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloadedOnSwUpdate) return;
      reloadedOnSwUpdate = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(function (reg) {
        if (reg && typeof reg.update === 'function') reg.update().catch(function () {});
      })
      .catch(function () {});
  });
}
