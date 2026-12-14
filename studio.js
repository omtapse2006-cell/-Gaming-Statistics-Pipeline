/**
 * Page 4 JS: 300 DPI Branded Infographic Preview, Accent Restyling & Exports
 */

(() => {
  let activeRunId = null;

  function renderStudio(bundle) {
    if (!bundle || !bundle.run) return;
    const { run, export: exp } = bundle;
    activeRunId = run.id;

    StatPulseAPI.setActiveRunId(activeRunId);
    StatPulseAPI.updateNavRunPill(run);

    document.getElementById("studioSubtitle").textContent =
      `Active topic: "${run.topic}" (Run #${run.id})`;

    if (exp) {
      const chartFile = exp.chart_path.split(/[/\\]/).pop();
      const cacheBust = `?t=${Date.now()}`;
      document.getElementById("infographicPreview").src =
        `${StatPulseAPI.getOutputUrl(chartFile)}${cacheBust}`;
      document.getElementById("chartFilename").textContent = `outputs/${chartFile}`;
      document.getElementById("chartGeneratedAt").textContent = `UTC ${exp.created_at}`;
      document.getElementById("studioAccentBadge").textContent = `Accent: ${exp.accent_color}`;

      document.getElementById("manRunId").textContent = `#${run.id} (${run.topic_slug})`;
      document.getElementById("manDocxPath").textContent = exp.docx_path;
      document.getElementById("manPngPath").textContent = exp.chart_path;
      document.getElementById("manJsonPath").textContent = exp.audit_json_path;

      // Sync active swatch highlight
      document.querySelectorAll(".swatch-btn").forEach((btn) => {
        const c = btn.getAttribute("data-color").toLowerCase();
        btn.classList.toggle("active", c === (exp.accent_color || "").toLowerCase());
      });
    }

    document.getElementById("downloadDocxBtn").href =
      StatPulseAPI.getDownloadUrl("docx", activeRunId);
    document.getElementById("downloadPngBtn").href =
      StatPulseAPI.getDownloadUrl("png", activeRunId);
    document.getElementById("downloadJsonBtn").href =
      StatPulseAPI.getDownloadUrl("audit_json", activeRunId);
  }

  async function handleRestyle(color) {
    const statusEl = document.getElementById("restyleStatus");
    const buttons = document.querySelectorAll(".swatch-btn");
    buttons.forEach((b) => (b.disabled = true));
    statusEl.textContent = `Re-rendering 300 DPI PNG & .docx with ${color}...`;

    try {
      const updated = await StatPulseAPI.restyleExport(color, activeRunId);
      renderStudio(updated);
      statusEl.textContent = `Rendered cleanly with ${color}.`;
      StatPulseAPI.showToast(`Restyled 300 DPI chart & .docx to ${color}.`);
    } catch (err) {
      statusEl.textContent = `Restyle error: ${err.message}`;
      StatPulseAPI.showToast(err.message);
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    document.querySelectorAll(".swatch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const color = btn.getAttribute("data-color");
        handleRestyle(color);
      });
    });

    try {
      const bundle = await StatPulseAPI.loadActiveRun();
      renderStudio(bundle);
    } catch (err) {
      StatPulseAPI.showToast(err.message);
    }
  });
})();
