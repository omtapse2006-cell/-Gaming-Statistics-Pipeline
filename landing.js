/**
 * Page 1 JS: Topic Runner & 7-Stage Pipeline Execution Stepper
 */

(() => {
  const EXECUTION_ORDER = [
    { stage: 1, title: "Source Discovery & PDFs", desc: "ddgs + BeautifulSoup + pypdf" },
    { stage: 2, title: "Primary vs. Third-Party", desc: "SQL provenance classifier" },
    { stage: 5, title: "Live Roblox & Steam APIs", desc: "Public keyless JSON telemetry" },
    { stage: 3, title: "Grounded Article Draft", desc: "Zero-hallucination synthesis" },
    { stage: 4, title: "Fact-Check & Audit Pass", desc: "Numeric claim cross-check" },
    { stage: 6, title: "300 DPI Infographic", desc: "Matplotlib branded PNG" },
    { stage: 7, title: "Google Docs .docx Export", desc: "python-docx + audit JSON" },
  ];

  let pollTimer = null;

  function renderStepper(run, stageMetrics = []) {
    const grid = document.getElementById("stepperGrid");
    const metricMap = new Map(stageMetrics.map((m) => [m.stage, m]));
    const activeStage = run ? Number(run.current_stage) : 0;
    const isCompleted = run && run.status === "completed";
    const isFailed = run && run.status === "failed";

    const activeIdx = EXECUTION_ORDER.findIndex((s) => s.stage === activeStage);

    grid.innerHTML = EXECUTION_ORDER.map((item, idx) => {
      const m = metricMap.get(item.stage);
      let stateClass = "is-pending";
      let footLeft = item.desc;
      let footRight = "Pending";

      if (isCompleted || (m && m.status === "done") || (!isFailed && activeIdx > idx)) {
        stateClass = "is-done";
        footRight = m ? `${m.latency_ms}ms` : "Done";
        footLeft = m ? `${m.record_count} recs` : "Verified";
      } else if (isFailed && activeStage === -1) {
        stateClass = "is-failed";
        footRight = "Error";
      } else if (run && run.status === "running" && (activeStage === item.stage || (activeStage === 0 && idx === 0))) {
        stateClass = "is-running";
        footRight = "Running...";
      }

      return `
        <div class="stage-card ${stateClass}">
          <div>
            <div class="stage-top">
              <span class="stage-num">STAGE ${item.stage}</span>
              <span class="stage-indicator"></span>
            </div>
            <div class="stage-name">${item.title}</div>
          </div>
          <div class="stage-foot">
            <span>${footLeft}</span>
            <span>${footRight}</span>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderBundleSummary(bundle) {
    if (!bundle || !bundle.run) return;
    const { run, live_metrics, audit, source_summary, export: exp, runs_history, stage_metrics } = bundle;

    StatPulseAPI.setActiveRunId(run.id);
    StatPulseAPI.updateNavRunPill(run);

    document.getElementById("activeRunBadge").textContent = `Run #${run.id}`;
    const statusBadge = document.getElementById("activeStatusBadge");
    statusBadge.textContent = run.status.toUpperCase();
    statusBadge.className = `badge ${run.status === "completed" ? "badge-primary" : "badge-neutral"}`;

    document.getElementById("stepperStatusText").textContent =
      `Active topic: "${run.topic}" · Stored in SQLite (pipeline.db)`;

    renderStepper(run, stage_metrics || []);

    const totalCcu = (live_metrics || []).reduce((acc, r) => acc + (Number(r.playing) || 0), 0);
    const robloxCount = (live_metrics || []).filter((r) => r.platform === "roblox").length;
    const steamCount = (live_metrics || []).filter((r) => r.platform === "steam").length;

    document.getElementById("cardLiveCcu").textContent =
      `${StatPulseAPI.formatCompact(totalCcu)} Live CCU`;
    document.getElementById("cardLiveDesc").textContent =
      `${robloxCount} Roblox experiences & ${steamCount} Steam benchmarks · ${source_summary?.primary_pct ?? 0}% Primary sources`;

    if (audit) {
      document.getElementById("cardAuditScore").textContent =
        `${audit.verified_count}/${audit.total_claims} Verified`;
      document.getElementById("cardAuditDesc").textContent =
        `${audit.primary_count} Primary / Verified · ${audit.third_party_count} Third-Party · ${audit.flagged_count} Flagged`;
    }

    if (exp) {
      document.getElementById("cardExportReady").textContent = "Ready (.PNG + .DOCX)";
      document.getElementById("cardExportDesc").textContent =
        `Accent ${exp.accent_color} · Generated ${exp.created_at}`;
    }

    renderHistory(runs_history || [], run.id);
  }

  function renderHistory(runs, activeId) {
    const tbody = document.getElementById("runsHistoryBody");
    if (!runs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No runs recorded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = runs
      .map((r) => {
        const isCurrent = r.id === activeId;
        const badgeCls = r.status === "completed" ? "badge-primary" : "badge-neutral";
        return `
          <tr>
            <td class="tabular-nums"><strong>#${r.id}</strong></td>
            <td>${escapeHtml(r.topic)}</td>
            <td><span class="badge ${badgeCls}">${escapeHtml(r.status)}</span></td>
            <td class="tabular-nums">Stage ${r.current_stage}/7</td>
            <td class="tabular-nums">${escapeHtml(r.created_at || "")}</td>
            <td>
              <button class="history-load-btn" data-load-run="${r.id}" ${isCurrent ? "disabled" : ""}>
                ${isCurrent ? "Active" : "Inspect Run"}
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("button[data-load-run]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const rid = Number(btn.getAttribute("data-load-run"));
        StatPulseAPI.setActiveRunId(rid);
        const bundle = await StatPulseAPI.loadActiveRun();
        renderBundleSummary(bundle);
        document.getElementById("topicInput").value = bundle.run.topic;
        StatPulseAPI.showToast(`Loaded Run #${rid}`);
      });
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  async function handleRunSubmit(e) {
    e.preventDefault();
    const input = document.getElementById("topicInput");
    const btn = document.getElementById("runPipelineBtn");
    const topic = input.value.trim();
    if (!topic) return;

    if (pollTimer) clearInterval(pollTimer);
    btn.disabled = true;
    btn.textContent = "Executing Stages 1–7...";

    try {
      const started = await StatPulseAPI.startPipeline(topic);
      const runId = started.run.id;
      StatPulseAPI.setActiveRunId(runId);
      StatPulseAPI.updateNavRunPill(started.run);
      document.getElementById("activeRunBadge").textContent = `Run #${runId}`;
      document.getElementById("activeStatusBadge").textContent = "RUNNING";
      document.getElementById("activeStatusBadge").className = "badge badge-neutral";
      document.getElementById("stepperStatusText").textContent =
        `Executing pipeline for "${topic}"...`;

      renderStepper(started.run, []);

      pollTimer = setInterval(async () => {
        try {
          const st = await StatPulseAPI.getPipelineStatus(runId);
          renderStepper(st.run, st.stage_metrics || []);

          if (st.run.status === "completed" && st.bundle) {
            clearInterval(pollTimer);
            pollTimer = null;
            renderBundleSummary(st.bundle);
            btn.disabled = false;
            btn.textContent = "Run 7-Stage Pipeline";
            StatPulseAPI.showToast(`Run #${runId} completed — all 7 stages verified!`);
          } else if (st.run.status === "failed") {
            clearInterval(pollTimer);
            pollTimer = null;
            btn.disabled = false;
            btn.textContent = "Run 7-Stage Pipeline";
            StatPulseAPI.showToast("Pipeline execution failed. Check server logs.");
          }
        } catch (err) {
          clearInterval(pollTimer);
          pollTimer = null;
          btn.disabled = false;
          btn.textContent = "Run 7-Stage Pipeline";
          StatPulseAPI.showToast(err.message);
        }
      }, 450);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Run 7-Stage Pipeline";
      StatPulseAPI.showToast(err.message);
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("pipelineForm").addEventListener("submit", handleRunSubmit);

    document.querySelectorAll(".preset-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const topic = pill.getAttribute("data-topic");
        document.getElementById("topicInput").value = topic;
      });
    });

    try {
      const bundle = await StatPulseAPI.loadActiveRun();
      renderBundleSummary(bundle);
      if (bundle?.run?.topic) {
        document.getElementById("topicInput").value = bundle.run.topic;
      }
    } catch (err) {
      StatPulseAPI.showToast(`Failed to load active run: ${err.message}`);
    }
  });
})();
