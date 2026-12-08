(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    lang: "fa",
    durationSec: 15,
    maxSizeMB: 50,
    configUrl: "https://raw.githubusercontent.com/amir2robo/linkspeed/main/servers.json",
    selectedServerId: "cloudflare-anycast-100",
    useCustomUrl: false,
    customUrl: ""
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    servers: [],
    serversUpdatedAt: null,
    history: [],
    isRunning: false,
    abortController: null,
    chartPoints: []
  };

  // DOM Elements
  const el = {
    btnLangToggle: document.getElementById("btnLangToggle"),
    tabBtns: document.querySelectorAll(".tab-btn"),
    views: {
      test: document.getElementById("view-test"),
      history: document.getElementById("view-history"),
      settings: document.getElementById("view-settings")
    },
    serverSelect: document.getElementById("serverSelect"),
    useCustomUrl: document.getElementById("useCustomUrl"),
    customUrlInput: document.getElementById("customUrlInput"),
    btnQuickSync: document.getElementById("btnQuickSync"),
    statusDot: document.getElementById("statusDot"),
    statusText: document.getElementById("statusText"),
    liveMbps: document.getElementById("liveMbps"),
    liveMBs: document.getElementById("liveMBs"),
    progressFill: document.getElementById("progressFill"),
    speedCanvas: document.getElementById("speedCanvas"),
    chartMaxLabel: document.getElementById("chartMaxLabel"),
    valAvg: document.getElementById("valAvg"),
    valPeak: document.getElementById("valPeak"),
    valTtfb: document.getElementById("valTtfb"),
    valDownloaded: document.getElementById("valDownloaded"),
    valMaxSize: document.getElementById("valMaxSize"),
    valElapsed: document.getElementById("valElapsed"),
    valMaxDur: document.getElementById("valMaxDur"),
    valLimitSummary: document.getElementById("valLimitSummary"),
    testBanner: document.getElementById("testBanner"),
    btnStartStop: document.getElementById("btnStartStop"),
    btnStartStopText: document.getElementById("btnStartStopText"),
    historyList: document.getElementById("historyList"),
    btnClearHistory: document.getElementById("btnClearHistory"),
    langChoices: document.querySelectorAll("[data-lang-choice]"),
    durChips: document.querySelectorAll("[data-dur]"),
    sizeChips: document.querySelectorAll("[data-size]"),
    inputDuration: document.getElementById("inputDuration"),
    inputMaxSize: document.getElementById("inputMaxSize"),
    inputConfigUrl: document.getElementById("inputConfigUrl"),
    lastSyncValue: document.getElementById("lastSyncValue"),
    btnSyncServers: document.getElementById("btnSyncServers"),
    settingsBanner: document.getElementById("settingsBanner"),
    btnSaveSettings: document.getElementById("btnSaveSettings"),
    btnResetSettings: document.getElementById("btnResetSettings")
  };

  function t(key, vars = {}) {
    const dict = window.I18N[state.settings.lang] || window.I18N.en;
    let str = dict[key] || window.I18N.en[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(`{${k}}`, v);
    }
    return str;
  }

  // Storage helpers
  async function storageGet(keys) {
    return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
  }

  async function storageSet(obj) {
    return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
  }

  // Apply Language & RTL/LTR
  function applyLanguage() {
    const lang = state.settings.lang;
    const dict = window.I18N[lang] || window.I18N.en;
    document.documentElement.lang = lang;
    document.documentElement.dir = dict.dir;

    el.btnLangToggle.textContent = lang === "fa" ? "EN" : "فا";
    el.btnQuickSync.title = t("refreshTooltip");

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (node === el.btnStartStopText) {
        node.textContent = state.isRunning ? t("stopTest") : t("startTest");
      } else {
        node.textContent = t(key);
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const key = node.getAttribute("data-i18n-placeholder");
      node.placeholder = t(key);
    });

    el.langChoices.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.langChoice === lang);
    });

    renderServerSelect();
    renderLimitsUI();
    renderHistory();
    renderSyncMeta();
  }

  function renderLimitsUI() {
    const dur = state.settings.durationSec;
    const size = state.settings.maxSizeMB;
    el.valMaxSize.textContent = `/ ${size} MB`;
    el.valMaxDur.textContent = `/ ${dur} s`;
    el.valLimitSummary.textContent = `${dur}s · ${size}MB`;
  }

  function renderSyncMeta() {
    if (!state.serversUpdatedAt) {
      el.lastSyncValue.textContent = t("localFallback");
    } else {
      const d = new Date(state.serversUpdatedAt);
      el.lastSyncValue.textContent = d.toLocaleString(state.settings.lang === "fa" ? "fa-IR" : "en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    }
  }

  function getServerDisplayName(srv) {
    if (state.settings.lang === "fa" && srv.name_fa) return srv.name_fa;
    return srv.name || srv.id;
  }

  function inferRegion(srv) {
    if (srv.region) return srv.region.toLowerCase();
    const text = `${srv.id || ""} ${srv.name || ""}`.toLowerCase();
    if (text.includes("ir-") || text.includes("iran")) return "iran";
    return "global";
  }

  function renderServerSelect() {
    const prevVal = state.settings.selectedServerId;
    el.serverSelect.innerHTML = "";

    const groups = { iran: [], global: [], other: [] };
    for (const srv of state.servers) {
      const r = inferRegion(srv);
      if (r === "iran") groups.iran.push(srv);
      else if (r === "global") groups.global.push(srv);
      else groups.other.push(srv);
    }

    const addGroup = (label, items) => {
      if (!items.length) return;
      const optGroup = document.createElement("optgroup");
      optGroup.label = label;
      for (const srv of items) {
        const opt = document.createElement("option");
        opt.value = srv.id;
        opt.textContent = getServerDisplayName(srv);
        optGroup.appendChild(opt);
      }
      el.serverSelect.appendChild(optGroup);
    };

    addGroup(t("regionIran"), groups.iran);
    addGroup(t("regionGlobal"), groups.global);
    addGroup(t("regionOther"), groups.other);

    const exists = state.servers.some((s) => s.id === prevVal);
    if (exists) {
      el.serverSelect.value = prevVal;
    } else if (state.servers.length > 0) {
      el.serverSelect.value = state.servers[0].id;
      state.settings.selectedServerId = state.servers[0].id;
    }
  }

  function syncCustomUrlVisibility() {
    const isCustom = state.settings.useCustomUrl;
    el.useCustomUrl.checked = isCustom;
    el.serverSelect.classList.toggle("hidden", isCustom);
    el.customUrlInput.classList.toggle("hidden", !isCustom);
    el.customUrlInput.value = state.settings.customUrl || "";
  }

  function populateSettingsForm() {
    el.inputDuration.value = state.settings.durationSec;
    el.inputMaxSize.value = state.settings.maxSizeMB;
    el.inputConfigUrl.value = state.settings.configUrl;
    highlightPresetChips();
    renderSyncMeta();
  }

  function highlightPresetChips() {
    const dur = Number(el.inputDuration.value);
    const size = Number(el.inputMaxSize.value);
    el.durChips.forEach((c) => c.classList.toggle("active", Number(c.dataset.dur) === dur));
    el.sizeChips.forEach((c) => c.classList.toggle("active", Number(c.dataset.size) === size));
  }

  function showBanner(bannerEl, type, message) {
    bannerEl.className = `banner ${type}`;
    bannerEl.textContent = message;
    bannerEl.classList.remove("hidden");
  }

  function hideBanner(bannerEl) {
    bannerEl.classList.add("hidden");
  }

  function setStatus(mode, text) {
    el.statusDot.className = `status-dot ${mode}`;
    el.statusText.textContent = text;
  }

  // Load bundled fallback servers.json
  async function loadBundledServers() {
    const res = await fetch(chrome.runtime.getURL("servers.json"));
    const data = await res.json();
    return Array.isArray(data.servers) ? data.servers : [];
  }

  // Fetch remote servers.json from GitHub URL
  async function syncServersFromRemote(silent = false) {
    const url = (el.inputConfigUrl.value || state.settings.configUrl || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      if (!silent) showBanner(el.settingsBanner, "error", t("errInvalidUrl"));
      return false;
    }

    el.btnSyncServers.disabled = true;
    el.btnSyncServers.textContent = t("btnSyncing");
    el.btnQuickSync.classList.add("spinning");
    hideBanner(el.settingsBanner);
    hideBanner(el.testBanner);

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (!data || !Array.isArray(data.servers) || data.servers.length === 0) {
        if (!silent) {
          showBanner(el.settingsBanner, "error", t("syncInvalid"));
          showBanner(el.testBanner, "error", t("syncInvalid"));
        }
        return false;
      }

      const validServers = data.servers.filter((s) => s && s.id && s.url);
      if (validServers.length === 0) {
        if (!silent) showBanner(el.settingsBanner, "error", t("syncInvalid"));
        return false;
      }

      state.servers = validServers;
      state.serversUpdatedAt = Date.now();
      state.settings.configUrl = url;

      await storageSet({
        cachedServers: validServers,
        serversUpdatedAt: state.serversUpdatedAt,
        settings: state.settings
      });

      renderServerSelect();
      renderSyncMeta();

      const msg = t("syncSuccess", { count: validServers.length });
      if (!silent) {
        showBanner(el.settingsBanner, "success", msg);
        showBanner(el.testBanner, "success", msg);
      }
      return true;
    } catch (_err) {
      if (!silent) {
        showBanner(el.settingsBanner, "error", t("syncError"));
        showBanner(el.testBanner, "error", t("syncError"));
      }
      return false;
    } finally {
      el.btnSyncServers.disabled = false;
      el.btnSyncServers.textContent = t("btnSync");
      el.btnQuickSync.classList.remove("spinning");
    }
  }

  // Canvas Sparkline Drawing
  function drawChart(points) {
    const canvas = el.speedCanvas;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 356;
    const height = rect.height || 68;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle horizontal gridlines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const y = (height / 3) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    if (!points.length) {
      el.chartMaxLabel.textContent = "—";
      return;
    }

    const maxVal = Math.max(...points, 5);
    el.chartMaxLabel.textContent = `Max: ${maxVal.toFixed(1)} Mbps`;

    const padTop = 8;
    const padBottom = 4;
    const usableH = height - padTop - padBottom;
    const stepX = points.length > 1 ? width / (points.length - 1) : width;

    ctx.beginPath();
    points.forEach((val, idx) => {
      const x = idx * stepX;
      const y = padTop + usableH - (val / maxVal) * usableH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    // Stroke line
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Fill area under line
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.32)");
    grad.addColorStop(1, "rgba(56, 189, 248, 0.0)");
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Reset Test Display
  function resetTestDisplay() {
    el.liveMbps.textContent = "0.00";
    el.liveMBs.textContent = "0.00";
    el.valAvg.textContent = "0.00";
    el.valPeak.textContent = "0.00";
    el.valTtfb.textContent = "—";
    el.valDownloaded.textContent = "0.0";
    el.valElapsed.textContent = "0.0";
    el.progressFill.style.width = "0%";
    state.chartPoints = [];
    drawChart([]);
    hideBanner(el.testBanner);
  }

  function getActiveTarget() {
    if (state.settings.useCustomUrl) {
      const url = el.customUrlInput.value.trim();
      return { id: "custom", name: url, url };
    }
    const srv = state.servers.find((s) => s.id === el.serverSelect.value);
    if (!srv) return null;
    return { id: srv.id, name: getServerDisplayName(srv), url: srv.url };
  }

  // Core Speed Test Engine
  async function startSpeedTest() {
    const target = getActiveTarget();
    if (!target || !target.url) {
      showBanner(el.testBanner, "error", t("errNoUrl"));
      return;
    }
    if (!/^https?:\/\//i.test(target.url)) {
      showBanner(el.testBanner, "error", t("errInvalidUrl"));
      return;
    }

    resetTestDisplay();
    state.isRunning = true;
    state.abortController = new AbortController();

    el.btnStartStop.classList.add("stopping");
    el.btnStartStopText.textContent = t("stopTest");
    el.serverSelect.disabled = true;
    el.customUrlInput.disabled = true;
    el.useCustomUrl.disabled = true;
    setStatus("running", t("statusConnecting"));

    const maxDurationMs = state.settings.durationSec * 1000;
    const maxBytes = state.settings.maxSizeMB * 1024 * 1024;

    let totalBytes = 0;
    let ttfbMs = null;
    let firstChunkTime = null;
    let peakMbps = 0;
    let currentMbps = 0;
    let stopReason = "file";
    let userStopped = false;

    // Sliding window samples: { t, bytes }
    const windowSamples = [];
    const WINDOW_MS = 1200;

    let lastUiUpdate = 0;
    let lastChartSample = 0;

    // Hard timeout guard so connecting/stalled servers also respect duration limit
    let durationTimer = null;

    const updateUI = (now, force = false) => {
      if (!force && now - lastUiUpdate < 90) return;
      lastUiUpdate = now;

      const elapsedMs = firstChunkTime ? Math.max(1, now - firstChunkTime) : 0;
      const elapsedSec = elapsedMs / 1000;
      const downloadedMB = totalBytes / (1024 * 1024);

      // Trim sliding window
      while (windowSamples.length > 0 && now - windowSamples[0].t > WINDOW_MS) {
        windowSamples.shift();
      }

      if (windowSamples.length >= 2) {
        const dtSec = (windowSamples[windowSamples.length - 1].t - windowSamples[0].t) / 1000;
        const dBytes = windowSamples.reduce((acc, s, idx) => (idx === 0 ? 0 : acc + s.bytes), 0);
        if (dtSec > 0.05) {
          currentMbps = (dBytes * 8) / (dtSec * 1_000_000);
        }
      } else if (elapsedSec > 0.05) {
        currentMbps = (totalBytes * 8) / (elapsedSec * 1_000_000);
      }

      const avgMbps = elapsedSec > 0.05 ? (totalBytes * 8) / (elapsedSec * 1_000_000) : 0;
      if (currentMbps > peakMbps) peakMbps = currentMbps;

      const progressTime = Math.min(1, elapsedMs / maxDurationMs);
      const progressSize = Math.min(1, totalBytes / maxBytes);
      const progressPct = Math.min(100, Math.max(progressTime, progressSize) * 100);

      el.liveMbps.textContent = currentMbps.toFixed(2);
      el.liveMBs.textContent = (currentMbps / 8).toFixed(2);
      el.valAvg.textContent = avgMbps.toFixed(2);
      el.valPeak.textContent = peakMbps.toFixed(2);
      el.valDownloaded.textContent = downloadedMB.toFixed(1);
      el.valElapsed.textContent = elapsedSec.toFixed(1);
      el.progressFill.style.width = `${progressPct.toFixed(1)}%`;

      if (now - lastChartSample >= 220 && currentMbps > 0) {
        lastChartSample = now;
        state.chartPoints.push(currentMbps);
        if (state.chartPoints.length > 60) state.chartPoints.shift();
        drawChart(state.chartPoints);
      }
    };

    try {
      // Loop if file is smaller than maxSizeMB & test duration hasn't expired
      let loopCount = 0;
      const MAX_LOOPS = 8;

      while (state.isRunning && loopCount < MAX_LOOPS) {
        loopCount++;
        const reqStart = performance.now();

        const response = await fetch(target.url, {
          method: "GET",
          cache: "no-store",
          signal: state.abortController.signal
        });

        if (!response.ok) {
          throw new Error(t("errHttp", { code: response.status }));
        }

        const contentType = (response.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html")) {
          throw new Error(t("errHtmlPage"));
        }

        if (ttfbMs === null) {
          ttfbMs = Math.round(performance.now() - reqStart);
          el.valTtfb.textContent = `${ttfbMs}`;
          setStatus("running", t("statusTesting"));
        }

        if (!response.body || !response.body.getReader) {
          throw new Error(t("errNetwork"));
        }

        const reader = response.body.getReader();
        let bytesInThisRequest = 0;

        while (true) {
          const { done, value } = await reader.read();
          const now = performance.now();

          if (done) break;

          if (firstChunkTime === null) {
            firstChunkTime = now;
            // Start precise duration timer from first received byte
            durationTimer = setTimeout(() => {
              if (state.isRunning) {
                stopReason = "time";
                state.abortController.abort();
              }
            }, maxDurationMs);
          }

          const chunkLen = value ? value.byteLength : 0;
          totalBytes += chunkLen;
          bytesInThisRequest += chunkLen;
          windowSamples.push({ t: now, bytes: chunkLen });

          updateUI(now, false);

          if (totalBytes >= maxBytes) {
            stopReason = "size";
            try { await reader.cancel(); } catch (_) {}
            state.abortController.abort();
            break;
          }

          if (now - firstChunkTime >= maxDurationMs) {
            stopReason = "time";
            try { await reader.cancel(); } catch (_) {}
            state.abortController.abort();
            break;
          }
        }

        if (totalBytes >= maxBytes) {
          stopReason = "size";
          break;
        }
        if (firstChunkTime && performance.now() - firstChunkTime >= maxDurationMs) {
          stopReason = "time";
          break;
        }
        if (bytesInThisRequest === 0) {
          stopReason = "file";
          break;
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        if (stopReason !== "time" && stopReason !== "size") {
          userStopped = true;
        }
      } else {
        setStatus("error", t("statusError"));
        showBanner(el.testBanner, "error", err.message || t("errNetwork"));
        cleanupRunState();
        return;
      }
    } finally {
      if (durationTimer) clearTimeout(durationTimer);
    }

    const endNow = performance.now();
    const totalSec = firstChunkTime ? Math.max(0.05, (endNow - firstChunkTime) / 1000) : 0;
    const finalAvgMbps = totalSec > 0 ? (totalBytes * 8) / (totalSec * 1_000_000) : 0;
    const finalPeakMbps = Math.max(peakMbps, finalAvgMbps);
    const finalMB = totalBytes / (1024 * 1024);

    el.liveMbps.textContent = finalAvgMbps.toFixed(2);
    el.liveMBs.textContent = (finalAvgMbps / 8).toFixed(2);
    el.valAvg.textContent = finalAvgMbps.toFixed(2);
    el.valPeak.textContent = finalPeakMbps.toFixed(2);
    el.valDownloaded.textContent = finalMB.toFixed(1);
    el.valElapsed.textContent = totalSec.toFixed(1);
    if (!userStopped) {
      el.progressFill.style.width = "100%";
    }
    drawChart(state.chartPoints);

    if (userStopped) {
      setStatus("idle", t("statusStopped"));
    } else {
      const reasonText =
        stopReason === "time"
          ? t("stopReasonTime")
          : stopReason === "size"
          ? t("stopReasonSize")
          : t("stopReasonFileEnd");
      setStatus("success", `${t("statusCompleted")} (${reasonText})`);

      if (totalBytes > 0) {
        await saveHistoryEntry({
          server: target.name,
          avgMbps: Number(finalAvgMbps.toFixed(2)),
          peakMbps: Number(finalPeakMbps.toFixed(2)),
          ttfbMs: ttfbMs ?? 0,
          downloadedMB: Number(finalMB.toFixed(1)),
          elapsedSec: Number(totalSec.toFixed(1)),
          timestamp: Date.now()
        });
      }
    }

    cleanupRunState();
  }

  function stopSpeedTest() {
    if (!state.isRunning) return;
    if (state.abortController) {
      state.abortController.abort();
    }
  }

  function cleanupRunState() {
    state.isRunning = false;
    state.abortController = null;
    el.btnStartStop.classList.remove("stopping");
    el.btnStartStopText.textContent = t("startTest");
    el.serverSelect.disabled = false;
    el.customUrlInput.disabled = false;
    el.useCustomUrl.disabled = false;
  }

  // History Management
  async function saveHistoryEntry(entry) {
    state.history.unshift(entry);
    if (state.history.length > 15) state.history = state.history.slice(0, 15);
    await storageSet({ history: state.history });
    renderHistory();
  }

  function renderHistory() {
    el.historyList.innerHTML = "";
    if (!state.history.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = t("historyEmpty");
      el.historyList.appendChild(empty);
      return;
    }

    const locale = state.settings.lang === "fa" ? "fa-IR" : "en-US";
    for (const item of state.history) {
      const card = document.createElement("div");
      card.className = "history-item";

      const top = document.createElement("div");
      top.className = "history-top";

      const srvSpan = document.createElement("span");
      srvSpan.className = "history-server";
      srvSpan.textContent = item.server;
      srvSpan.title = item.server;

      const spdSpan = document.createElement("span");
      spdSpan.className = "history-speed";
      spdSpan.dir = "ltr";
      spdSpan.textContent = `${item.avgMbps.toFixed(2)} Mbps`;

      top.appendChild(srvSpan);
      top.appendChild(spdSpan);

      const meta = document.createElement("div");
      meta.className = "history-meta";

      const stats = document.createElement("span");
      stats.dir = "ltr";
      stats.textContent = `${(item.avgMbps / 8).toFixed(2)} MB/s · Peak ${item.peakMbps} · ${item.ttfbMs}ms · ${item.downloadedMB}MB`;

      const time = document.createElement("span");
      time.textContent = new Date(item.timestamp).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit"
      });

      meta.appendChild(stats);
      meta.appendChild(time);

      card.appendChild(top);
      card.appendChild(meta);
      el.historyList.appendChild(card);
    }
  }

  // Event Bindings
  function bindEvents() {
    // Tab switching
    el.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetTab = btn.dataset.tab;
        el.tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
        Object.entries(el.views).forEach(([k, v]) => {
          v.classList.toggle("active", k === targetTab);
        });
        if (targetTab === "settings") {
          hideBanner(el.settingsBanner);
          populateSettingsForm();
        }
      });
    });

    // Quick Language Toggle in Header
    el.btnLangToggle.addEventListener("click", async () => {
      state.settings.lang = state.settings.lang === "fa" ? "en" : "fa";
      await storageSet({ settings: state.settings });
      applyLanguage();
    });

    // Language Choice in Settings
    el.langChoices.forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.settings.lang = btn.dataset.langChoice;
        await storageSet({ settings: state.settings });
        applyLanguage();
      });
    });

    // Server Select & Custom URL
    el.serverSelect.addEventListener("change", async () => {
      state.settings.selectedServerId = el.serverSelect.value;
      await storageSet({ settings: state.settings });
    });

    el.useCustomUrl.addEventListener("change", async () => {
      state.settings.useCustomUrl = el.useCustomUrl.checked;
      syncCustomUrlVisibility();
      await storageSet({ settings: state.settings });
    });

    el.customUrlInput.addEventListener("input", async () => {
      state.settings.customUrl = el.customUrlInput.value.trim();
      await storageSet({ settings: state.settings });
    });

    // Start / Stop Speed Test
    el.btnStartStop.addEventListener("click", () => {
      if (state.isRunning) stopSpeedTest();
      else startSpeedTest();
    });

    // Sync Buttons
    el.btnQuickSync.addEventListener("click", () => syncServersFromRemote(false));
    el.btnSyncServers.addEventListener("click", () => syncServersFromRemote(false));

    // Settings Preset Chips
    el.durChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        el.inputDuration.value = chip.dataset.dur;
        highlightPresetChips();
      });
    });

    el.sizeChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        el.inputMaxSize.value = chip.dataset.size;
        highlightPresetChips();
      });
    });

    el.inputDuration.addEventListener("input", highlightPresetChips);
    el.inputMaxSize.addEventListener("input", highlightPresetChips);

    // Save Settings
    el.btnSaveSettings.addEventListener("click", async () => {
      const dur = Math.min(120, Math.max(3, parseInt(el.inputDuration.value, 10) || DEFAULT_SETTINGS.durationSec));
      const size = Math.min(500, Math.max(1, parseInt(el.inputMaxSize.value, 10) || DEFAULT_SETTINGS.maxSizeMB));
      const cfgUrl = el.inputConfigUrl.value.trim() || DEFAULT_SETTINGS.configUrl;

      state.settings.durationSec = dur;
      state.settings.maxSizeMB = size;
      state.settings.configUrl = cfgUrl;

      el.inputDuration.value = dur;
      el.inputMaxSize.value = size;

      await storageSet({ settings: state.settings });
      renderLimitsUI();
      highlightPresetChips();
      showBanner(el.settingsBanner, "success", t("settingsSaved"));
    });

    // Reset Settings
    el.btnResetSettings.addEventListener("click", async () => {
      const currentLang = state.settings.lang;
      state.settings = { ...DEFAULT_SETTINGS, lang: currentLang };
      state.servers = await loadBundledServers();
      state.serversUpdatedAt = null;
      await storageSet({
        settings: state.settings,
        cachedServers: state.servers,
        serversUpdatedAt: null
      });
      populateSettingsForm();
      syncCustomUrlVisibility();
      applyLanguage();
      showBanner(el.settingsBanner, "info", t("settingsReset"));
    });

    // Clear History
    el.btnClearHistory.addEventListener("click", async () => {
      state.history = [];
      await storageSet({ history: [] });
      renderHistory();
    });
  }

  // Initialization
  async function init() {
    const stored = await storageGet(["settings", "cachedServers", "serversUpdatedAt", "history"]);
    if (stored.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...stored.settings };
    }
    if (Array.isArray(stored.cachedServers) && stored.cachedServers.length > 0) {
      state.servers = stored.cachedServers;
      state.serversUpdatedAt = stored.serversUpdatedAt || null;
    } else {
      state.servers = await loadBundledServers();
    }
    if (Array.isArray(stored.history)) {
      state.history = stored.history;
    }

    bindEvents();
    syncCustomUrlVisibility();
    populateSettingsForm();
    applyLanguage();
    drawChart([]);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
