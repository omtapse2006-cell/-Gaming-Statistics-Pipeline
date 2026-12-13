/**
 * Page 4 JS: 300 DPI Branded Infographic Preview, Accent Restyling & Client-Side Exports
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
      const chartFile = (exp.chart_path || `${run.topic_slug}_chart.png`).split(/[/\\]/).pop();
      const docxFile = (exp.docx_path || `${run.topic_slug}.docx`).split(/[/\\]/).pop();
      const jsonFile = (exp.audit_json_path || `${run.topic_slug}_audit.json`).split(/[/\\]/).pop();

      const previewEl = document.getElementById("infographicPreview");
      if (exp.chart_data_url) {
        previewEl.src = exp.chart_data_url;
      } else {
        previewEl.src = chartFile;
        previewEl.onerror = () => {
          if (typeof StatPulseExporters !== "undefined") {
            previewEl.src = StatPulseExporters.renderInfographicPngDataUrl(
              bundle,
              exp.accent_color || "#10B981"
            );
          }
        };
      }

      document.getElementById("chartFilename").textContent = chartFile;
      document.getElementById("chartGeneratedAt").textContent = `UTC ${exp.created_at}`;
      document.getElementById("studioAccentBadge").textContent = `Accent: ${exp.accent_color}`;

      document.getElementById("manRunId").textContent = `#${run.id} (${run.topic_slug})`;
      document.getElementById("manDocxPath").textContent = exp.docx_path || docxFile;
      document.getElementById("manPngPath").textContent = exp.chart_path || chartFile;
      document.getElementById("manJsonPath").textContent = exp.audit_json_path || jsonFile;

      document.querySelectorAll(".swatch-btn").forEach((btn) => {
        const c = btn.getAttribute("data-color").toLowerCase();
        btn.classList.toggle("active", c === (exp.accent_color || "").toLowerCase());
      });

      document.getElementById("downloadDocxBtn").href = docxFile;
      document.getElementById("downloadPngBtn").href = exp.chart_data_url || chartFile;
      document.getElementById("downloadJsonBtn").href = jsonFile;
    }
  }

  async function handleRestyle(color) {
    const statusEl = document.getElementById("restyleStatus");
    const buttons = document.querySelectorAll(".swatch-btn");
    buttons.forEach((b) => (b.disabled = true));
    statusEl.textContent = `Re-rendering PNG & .docx with ${color}...`;

    try {
      const updated = await StatPulseAPI.restyleExport(color, activeRunId);
      renderStudio(updated);
      statusEl.textContent = `Rendered cleanly with ${color}.`;
      StatPulseAPI.showToast(`Restyled infographic & .docx to ${color}.`);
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

    document.getElementById("downloadDocxBtn").addEventListener("click", (e) => {
      e.preventDefault();
      StatPulseAPI.downloadArtifact("docx", activeRunId);
    });
    document.getElementById("downloadPngBtn").addEventListener("click", (e) => {
      e.preventDefault();
      StatPulseAPI.downloadArtifact("png", activeRunId);
    });
    document.getElementById("downloadJsonBtn").addEventListener("click", (e) => {
      e.preventDefault();
      StatPulseAPI.downloadArtifact("audit_json", activeRunId);
    });

    try {
      const bundle = await StatPulseAPI.loadActiveRun();
      renderStudio(bundle);
    } catch (err) {
      StatPulseAPI.showToast(err.message);
    }
  });
})();
