/**
 * Shared FastAPI REST Client & Cross-Page Active Run ID Synchronization
 */

const API_BASE_URL = "https://gaming-statistics-pipeline-backend-nu.vercel.app".replace(/\/+$/, "");

const StatPulseAPI = (() => {
  const STORAGE_KEY = "statpulse_active_run_id";

  function buildUrl(path) {
    const cleanPath = String(path || "").replace(/^\/+/, "");
    return cleanPath ? `${API_BASE_URL}/${cleanPath}` : API_BASE_URL;
  }

  function getActiveRunIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const val = params.get("run_id");
    if (val && /^\d+$/.test(val)) {
      return Number(val);
    }
    return null;
  }

  function getStoredRunId() {
    const urlId = getActiveRunIdFromUrl();
    if (urlId) {
      localStorage.setItem(STORAGE_KEY, String(urlId));
      return urlId;
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && /^\d+$/.test(stored) ? Number(stored) : null;
  }

  function setActiveRunId(runId) {
    if (!runId) return;
    localStorage.setItem(STORAGE_KEY, String(runId));
    syncNavLinks(runId);
    const url = new URL(window.location.href);
    url.searchParams.set("run_id", String(runId));
    window.history.replaceState({}, "", url.toString());
  }

  function syncNavLinks(runId) {
    document.querySelectorAll("a[data-nav-page]").forEach((anchor) => {
      const baseHref = anchor.getAttribute("data-nav-page");
      if (!baseHref) return;
      anchor.setAttribute("href", runId ? `${baseHref}?run_id=${runId}` : baseHref);
    });
  }

  function updateNavRunPill(run) {
    if (!run) return;
    const pill = document.getElementById("navRunPill");
    if (!pill) return;
    const idEl = pill.querySelector(".nav-run-id");
    const topicEl = pill.querySelector(".nav-run-topic");
    if (idEl) idEl.textContent = `#${run.id}`;
    if (topicEl) topicEl.textContent = run.topic;
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    const resp = await fetch(buildUrl(path), {
      ...options,
      headers,
    });
    const text = await resp.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { detail: text };
    }
    if (!resp.ok) {
      let msg = `Request failed (${resp.status})`;
      if (typeof data.detail === "string" && data.detail.trim()) {
        msg = data.detail;
      } else if (Array.isArray(data.detail) && data.detail.length) {
        msg = data.detail.map((d) => (d && d.msg ? d.msg : JSON.stringify(d))).join("; ");
      } else if (data.detail && typeof data.detail === "object") {
        msg = JSON.stringify(data.detail);
      }
      throw new Error(msg);
    }
    return data;
  }

  async function loadActiveRun() {
    const runId = getStoredRunId();
    const query = runId ? `?run_id=${runId}` : "";
    let bundle;
    try {
      bundle = await request(`/api/pipeline/latest${query}`);
    } catch {
      // Fallback to latest if stored run_id does not exist anymore
      bundle = await request("/api/pipeline/latest");
    }
    if (bundle && bundle.run) {
      setActiveRunId(bundle.run.id);
      updateNavRunPill(bundle.run);
    }
    return bundle;
  }

  async function startPipeline(topic) {
    return request("/api/pipeline/start", {
      method: "POST",
      body: JSON.stringify({ topic }),
    });
  }

  async function getPipelineStatus(runId) {
    return request(`/api/pipeline/status/${runId}`);
  }

  async function runPipelineSync(topic) {
    return request("/api/pipeline/run", {
      method: "POST",
      body: JSON.stringify({ topic }),
    });
  }

  async function refreshLiveTelemetry(runId) {
    return request("/api/live/refresh", {
      method: "POST",
      body: JSON.stringify({ run_id: runId }),
    });
  }

  async function addGame({ name, place_id, platform, run_id }) {
    return request("/api/games", {
      method: "POST",
      body: JSON.stringify({ name, place_id: Number(place_id), platform, run_id }),
    });
  }

  async function restyleExport(accentColor, runId) {
    return request("/api/export/restyle", {
      method: "POST",
      body: JSON.stringify({ accent_color: accentColor, run_id: runId }),
    });
  }

  function getDownloadUrl(fileType, runId) {
    const cleanType = encodeURIComponent(String(fileType || "").trim());
    const query = runId ? `?run_id=${encodeURIComponent(String(runId))}` : "";
    return buildUrl(`/api/download/${cleanType}${query}`);
  }

  function getOutputUrl(filename) {
    const cleanFile = String(filename || "").replace(/^\/+/, "");
    return buildUrl(`/outputs/${cleanFile}`);
  }

  function formatNumber(n) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return "0";
    return Number(n).toLocaleString("en-US");
  }

  function formatCompact(n) {
    const num = Number(n) || 0;
    if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`;
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
    return String(num);
  }

  function showToast(message) {
    let toast = document.getElementById("globalToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "globalToast";
      toast.className = "toast-banner";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const runId = getStoredRunId();
    if (runId) syncNavLinks(runId);
  });

  return {
    API_BASE_URL,
    buildUrl,
    getDownloadUrl,
    getOutputUrl,
    getStoredRunId,
    setActiveRunId,
    syncNavLinks,
    updateNavRunPill,
    loadActiveRun,
    startPipeline,
    getPipelineStatus,
    runPipelineSync,
    refreshLiveTelemetry,
    addGame,
    restyleExport,
    formatNumber,
    formatCompact,
    showToast,
  };
})();
