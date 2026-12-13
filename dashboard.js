/**
 * Page 2 JS: Live Roblox & Steam Telemetry Dashboard + Interactive Canvas + 1-Line Add Game
 */

(() => {
  let activeRunId = null;
  let currentMetrics = [];
  let barHitBoxes = [];

  function renderKpis(bundle) {
    const metrics = bundle.live_metrics || [];
    const robloxRows = metrics.filter((m) => m.platform === "roblox");
    const steamRows = metrics.filter((m) => m.platform === "steam");

    const robloxCcu = robloxRows.reduce((s, r) => s + (Number(r.playing) || 0), 0);
    const steamCcu = steamRows.reduce((s, r) => s + (Number(r.playing) || 0), 0);
    const totalVisits = robloxRows.reduce((s, r) => s + (Number(r.visits) || 0), 0);
    const totalFavs = robloxRows.reduce((s, r) => s + (Number(r.favorited_count) || 0), 0);

    document.getElementById("kpiTotalCcu").textContent =
      StatPulseAPI.formatNumber(robloxCcu + steamCcu);
    document.getElementById("kpiCcuSplit").textContent =
      `Roblox: ${StatPulseAPI.formatCompact(robloxCcu)} · Steam: ${StatPulseAPI.formatCompact(steamCcu)}`;

    document.getElementById("kpiTotalVisits").textContent =
      StatPulseAPI.formatCompact(totalVisits);
    document.getElementById("kpiVisitsMeta").textContent =
      `${StatPulseAPI.formatNumber(totalVisits)} total visits`;

    document.getElementById("kpiTotalFavs").textContent =
      StatPulseAPI.formatCompact(totalFavs);
    document.getElementById("kpiFavsMeta").textContent =
      `${StatPulseAPI.formatNumber(totalFavs)} cumulative favorites`;

    const summary = bundle.source_summary || { primary_pct: 0, primary_count: 0, total: 0 };
    document.getElementById("kpiPrimaryPct").textContent = `${summary.primary_pct}%`;
    document.getElementById("kpiPrimaryMeta").textContent =
      `${summary.primary_count} of ${summary.total} sources verified primary`;

    const latestFetch = metrics[0]?.fetched_at || bundle.run?.created_at || "";
    document.getElementById("telemetryTimestamp").innerHTML =
      `Last synced UTC: <code>${latestFetch}</code> · Active Run <code>#${bundle.run.id}</code>`;
  }

  function renderTable(metrics) {
    const tbody = document.getElementById("telemetryTableBody");
    if (!metrics.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="loading-row">No live telemetry records found.</td></tr>';
      return;
    }

    tbody.innerHTML = metrics
      .map((m) => {
        const isRoblox = m.platform === "roblox";
        const platTag = isRoblox
          ? '<span class="platform-tag platform-roblox">Roblox</span>'
          : '<span class="platform-tag platform-steam">Steam</span>';
        const publicUrl = isRoblox
          ? `https://www.roblox.com/games/${m.place_id}`
          : `https://store.steampowered.com/app/${m.place_id}`;
        const shortUrl = isRoblox
          ? `roblox.com/games/${m.place_id}`
          : `store.steampowered.com/app/${m.place_id}`;

        return `
          <tr>
            <td>
              <div class="exp-cell">
                <span class="exp-badge" aria-hidden="true"></span>
                <div class="exp-title-group">
                  <strong>${escapeHtml(m.game_name)}</strong>
                  <a class="exp-ext-link" href="${publicUrl}" target="_blank" rel="noopener noreferrer">${shortUrl}</a>
                </div>
              </div>
            </td>
            <td>${platTag}</td>
            <td class="num-col"><span class="id-pill">${m.place_id}</span></td>
            <td class="num-col">${m.universe_id ? `<span class="id-pill">${m.universe_id}</span>` : "—"}</td>
            <td class="num-col"><strong>${StatPulseAPI.formatNumber(m.playing)}</strong></td>
            <td class="num-col">${m.visits > 0 ? StatPulseAPI.formatCompact(m.visits) : "—"}</td>
            <td class="num-col">${m.favorited_count > 0 ? StatPulseAPI.formatCompact(m.favorited_count) : "—"}</td>
            <td class="num-col">${m.approval_pct > 0 ? `${m.approval_pct.toFixed(1)}%` : "—"}</td>
            <td><span class="badge badge-primary">Primary / Verified</span></td>
          </tr>
        `;
      })
      .join("");
  }

  function drawComparisonChart(metrics) {
    const canvas = document.getElementById("telemetryChartCanvas");
    const wrap = canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = Math.max(360, wrap.clientWidth - 28);
    const rows = [...metrics].sort((a, b) => b.playing - a.playing).slice(0, 10);
    const rowHeight = 36;
    const padTop = 18;
    const padBottom = 26;
    const padLeft = 160;
    const padRight = 85;
    const cssHeight = Math.max(240, padTop + padBottom + rows.length * rowHeight);

    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    barHitBoxes = [];
    if (!rows.length) return;

    const maxVal = Math.max(...rows.map((r) => r.playing), 1);
    const plotW = Math.max(80, cssWidth - padLeft - padRight);

    // Clean horizontal gridlines across rows + subtle vertical axis lines
    ctx.strokeStyle = "#2B2D33";
    ctx.lineWidth = 1;
    ctx.font = "11px JetBrains Mono, monospace";
    ctx.fillStyle = "#808287";
    ctx.textAlign = "center";

    for (let i = 0; i <= 4; i++) {
      const gx = padLeft + (plotW * i) / 4;
      const tickVal = Math.round((maxVal * i) / 4);
      ctx.fillText(StatPulseAPI.formatCompact(tickVal), gx, cssHeight - 8);
    }

    rows.forEach((row, idx) => {
      const y = padTop + idx * rowHeight + 6;
      const barH = 22;
      const barW = Math.max(4, (row.playing / maxVal) * plotW);
      const isRoblox = row.platform === "roblox";

      // Clean horizontal row divider line
      ctx.beginPath();
      ctx.moveTo(padLeft, y + barH / 2);
      ctx.lineTo(padLeft + plotW, y + barH / 2);
      ctx.stroke();

      // Label
      ctx.fillStyle = "#BDBEC2";
      ctx.font = "600 12px Inter, sans-serif";
      ctx.textAlign = "right";
      const label = row.game_name.length > 20 ? row.game_name.slice(0, 18) + "…" : row.game_name;
      ctx.fillText(label, padLeft - 12, y + barH / 2 + 4);

      // Bar (Roblox Play Green #00B06F / Steam Roblox Blue #00A2FF)
      ctx.fillStyle = isRoblox ? "#00B06F" : "#00A2FF";
      ctx.beginPath();
      ctx.roundRect(padLeft, y, barW, barH, 6);
      ctx.fill();

      // Value text
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "600 11.5px JetBrains Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillText(StatPulseAPI.formatCompact(row.playing), padLeft + barW + 8, y + barH / 2 + 4);

      barHitBoxes.push({
        x: padLeft,
        y,
        w: plotW,
        h: barH + 6,
        row,
      });
    });
  }

  function setupChartTooltip() {
    const canvas = document.getElementById("telemetryChartCanvas");
    const tooltip = document.getElementById("chartTooltip");

    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const hit = barHitBoxes.find(
        (b) => mx >= b.x - 150 && mx <= b.x + b.w + 60 && my >= b.y && my <= b.y + b.h
      );

      if (!hit) {
        tooltip.hidden = true;
        return;
      }

      const r = hit.row;
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <div><strong>${escapeHtml(r.game_name)}</strong> (${r.platform.toUpperCase()})</div>
        <div style="margin-top:4px;color:#00B06F;font-weight:700">CCU: ${StatPulseAPI.formatNumber(r.playing)}</div>
        ${r.visits > 0 ? `<div style="color:#BDBEC2">Visits: ${StatPulseAPI.formatCompact(r.visits)}</div>` : ""}
        ${r.approval_pct > 0 ? `<div style="color:#BDBEC2">Approval: ${r.approval_pct.toFixed(1)}%</div>` : ""}
      `;
      tooltip.style.left = `${Math.min(mx + 14, rect.width - 200)}px`;
      tooltip.style.top = `${Math.max(8, my - 24)}px`;
    });

    canvas.addEventListener("mouseleave", () => {
      tooltip.hidden = true;
    });
  }

  function renderAll(bundle) {
    activeRunId = bundle.run.id;
    currentMetrics = bundle.live_metrics || [];
    StatPulseAPI.setActiveRunId(activeRunId);
    StatPulseAPI.updateNavRunPill(bundle.run);
    renderKpis(bundle);
    renderTable(currentMetrics);
    drawComparisonChart(currentMetrics);
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    setupChartTooltip();
    window.addEventListener("resize", () => drawComparisonChart(currentMetrics));

    document.getElementById("refreshLiveBtn").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "Refreshing APIs...";
      try {
        const updated = await StatPulseAPI.refreshLiveTelemetry(activeRunId);
        renderAll(updated);
        StatPulseAPI.showToast("Live Roblox & Steam telemetry, chart, and .docx refreshed.");
      } catch (err) {
        StatPulseAPI.showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Refresh Live Roblox API";
      }
    });

    document.getElementById("addGameForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("addGameBtn");
      const platform = document.getElementById("gamePlatform").value;
      const name = document.getElementById("gameName").value.trim();
      const rawPlaceId = document.getElementById("gameExternalId").value.trim();
      const parsedId = Number(rawPlaceId);

      if (!name || !rawPlaceId) return;
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        StatPulseAPI.showToast("Please enter a valid positive numeric Place ID or Steam App ID.");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Validating & Refreshing...";
      try {
        const updated = await StatPulseAPI.addGame({
          name,
          place_id: parsedId,
          platform,
          run_id: activeRunId,
        });
        renderAll(updated);
        document.getElementById("gameName").value = "";
        document.getElementById("gameExternalId").value = "";
        StatPulseAPI.showToast(`Added "${name}" and refreshed live metrics + exports.`);
      } catch (err) {
        StatPulseAPI.showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Add & Refresh Pipeline";
      }
    });

    document.querySelectorAll(".example-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.getElementById("gamePlatform").value = chip.getAttribute("data-platform");
        document.getElementById("gameName").value = chip.getAttribute("data-name");
        document.getElementById("gameExternalId").value = chip.getAttribute("data-id");
      });
    });

    try {
      const bundle = await StatPulseAPI.loadActiveRun();
      renderAll(bundle);
    } catch (err) {
      StatPulseAPI.showToast(err.message);
    }
  });
})();
