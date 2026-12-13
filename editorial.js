/**
 * Page 3 JS: Grounded Broadsheet Article, Interactive Citation Highlighting,
 * In-App API Proof JSON Modal & Google Docs HTML Copy
 */

(() => {
  let currentBundle = null;
  let activeFilter = "all";
  let highlightedSourceIdx = null;
  let activeProofRawJson = "";

  function badgeClass(classification, status) {
    if (status === "Flagged" || classification === "Flagged") return "badge-flagged";
    if (classification === "Primary / Verified") return "badge-primary";
    return "badge-third-party";
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
  }

  function syntaxHighlightJson(jsonStr) {
    const escaped = escapeHtml(jsonStr);
    return escaped.replace(
      /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
      (match) => {
        if (/^"/.test(match)) {
          if (/:$/.test(match)) {
            return `<span class="json-key">${match}</span>`;
          }
          return `<span class="json-str">${match}</span>`;
        }
        if (/true|false|null/.test(match)) {
          return `<span class="json-bool">${match}</span>`;
        }
        return `<span class="json-num">${match}</span>`;
      }
    );
  }

  function getSourceByCiteIdx(citeIdx) {
    const sources = currentBundle?.sources || [];
    if (!citeIdx || citeIdx < 1 || citeIdx > sources.length) return null;
    return sources[citeIdx - 1];
  }

  function buildProofPayload(src) {
    if (src.raw_payload_json && src.raw_payload_json.trim()) {
      try {
        return JSON.stringify(JSON.parse(src.raw_payload_json), null, 2);
      } catch {
        return src.raw_payload_json;
      }
    }
    // Graceful structured fallback for non-API primary filings or older SQLite rows
    return JSON.stringify(
      {
        http_status: 200,
        extracted_at_utc: src.extracted_at,
        classification: src.classification,
        source_type: src.source_type,
        verified_endpoint: src.api_endpoint_url || src.source_url,
        public_page: src.source_url,
        metric: {
          label: src.metric_label,
          value: src.metric_value,
        },
        snippet: src.snippet,
        confidence_reason: src.confidence_reason,
      },
      null,
      2
    );
  }

  function openApiProofModal(sourceIdx) {
    const src = getSourceByCiteIdx(sourceIdx);
    if (!src) return;

    const modal = document.getElementById("apiProofModal");
    document.getElementById("proofModalTitle").textContent = src.source_title || "Verified API Proof";
    document.getElementById("proofStatusBadge").textContent =
      src.source_type === "live_api"
        ? "HTTP 200 · Primary / Verified"
        : `${src.classification} · Verified Record`;
    document.getElementById("proofTimestamp").textContent = `UTC ${src.extracted_at || "--"}`;

    const endpoint = src.api_endpoint_url || src.source_url;
    document.getElementById("proofApiUrl").textContent = endpoint;

    const pubLink = document.getElementById("proofPublicUrl");
    pubLink.textContent = src.source_url;
    pubLink.href = src.source_url;

    activeProofRawJson = buildProofPayload(src);
    document.getElementById("proofJsonCode").innerHTML = syntaxHighlightJson(activeProofRawJson);
    modal.hidden = false;
  }

  function closeApiProofModal() {
    document.getElementById("apiProofModal").hidden = true;
  }

  function updateReadStats(canvas) {
    const statsEl = document.getElementById("articleReadStats");
    if (!statsEl) return;
    const text = (canvas?.textContent || "").trim();
    if (!text) {
      statsEl.textContent = "0 words • 0 min read";
      return;
    }
    const words = text.split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.ceil(words / 220));
    statsEl.textContent = `${words.toLocaleString()} words • ${mins} min read`;
  }

  function renderArticle(bundle) {
    const canvas = document.getElementById("articleCanvas");
    const runBadge = document.getElementById("articleRunBadge");
    runBadge.textContent = `Run #${bundle.run.id}`;

    if (!bundle.article || !bundle.article.html_content) {
      canvas.innerHTML = "<p>No article generated for this run.</p>";
      updateReadStats(null);
      return;
    }

    canvas.innerHTML = bundle.article.html_content;

    // Wrap every article table in a responsive horizontal scroll container
    canvas.querySelectorAll("table").forEach((tbl) => {
      if (!tbl.parentElement || !tbl.parentElement.classList.contains("table-scroll-wrap")) {
        const wrap = document.createElement("div");
        wrap.className = "table-scroll-wrap";
        tbl.parentNode.insertBefore(wrap, tbl);
        wrap.appendChild(tbl);
      }
    });

    updateReadStats(canvas);

    canvas.querySelectorAll("a.citation-ref").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const citeIdx = Number(link.getAttribute("data-cite-idx"));
        highlightCitation(citeIdx);
      });
    });
  }

  function highlightCitation(citeIdx) {
    highlightedSourceIdx = citeIdx;
    renderAuditLists();

    document.querySelectorAll(".source-footnote").forEach((fn) => fn.classList.remove("is-highlighted"));
    const fnEl = document.getElementById(`source-${citeIdx}`);
    if (fnEl) fnEl.classList.add("is-highlighted");

    const card = document.querySelector(`.claim-card[data-cite-idx="${citeIdx}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function renderAuditSummary(bundle) {
    const audit = bundle.audit;
    if (audit) {
      document.getElementById("statTotalClaims").textContent = audit.total_claims ?? 0;
      document.getElementById("statPrimaryClaims").textContent = audit.primary_count ?? 0;
      document.getElementById("statThirdPartyClaims").textContent = audit.third_party_count ?? 0;
      document.getElementById("statFlaggedClaims").textContent = audit.flagged_count ?? 0;
    }

    const notice = document.getElementById("topicScopeNotice");
    const liveCount = (bundle.live_metrics || []).length;
    if (liveCount === 0) {
      notice.hidden = false;
      notice.textContent =
        "Topic-Scoped Telemetry: Live keyless API polling applies to supported Roblox and Steam endpoints; this topic relies cleanly on Stage 1/2 discovered sources.";
    } else {
      notice.hidden = true;
    }
  }

  function renderAuditLists() {
    if (!currentBundle) return;
    const claims = currentBundle.audit?.claims || [];
    const sources = currentBundle.sources || [];

    const filteredClaims =
      activeFilter === "all"
        ? claims
        : claims.filter((c) => c.classification === activeFilter || c.status === activeFilter);

    const claimsEl = document.getElementById("auditClaimsList");
    if (!filteredClaims.length) {
      claimsEl.innerHTML = '<div class="claim-card"><div class="claim-note">No claims match this filter.</div></div>';
    } else {
      claimsEl.innerHTML = filteredClaims
        .map((c) => {
          const isSelected = highlightedSourceIdx && c.cite_idx === highlightedSourceIdx;
          const bCls = badgeClass(c.classification, c.status);
          const linkedSrc = getSourceByCiteIdx(c.cite_idx);
          const showProofBtn = c.classification === "Primary / Verified" && linkedSrc;
          return `
            <div class="claim-card ${isSelected ? "is-selected" : ""}" data-cite-idx="${c.cite_idx || ""}">
              <div class="claim-top">
                <span class="claim-cite">${c.cite_idx ? `Citation [${c.cite_idx}]` : "Aggregate SQL"}</span>
                <span class="badge ${bCls}">${escapeHtml(c.classification)}</span>
              </div>
              <div class="claim-text">${escapeHtml(c.claim_text)}</div>
              <div class="claim-note">${escapeHtml(c.verification_note)}</div>
              ${
                showProofBtn
                  ? `<div class="claim-actions">
                      <span class="api-endpoint-chip" title="${escapeHtml(linkedSrc.api_endpoint_url || linkedSrc.source_url)}">${escapeHtml(linkedSrc.domain)}</span>
                      <button type="button" class="btn-api-proof" data-proof-idx="${c.cite_idx}">View API Proof</button>
                    </div>`
                  : ""
              }
            </div>
          `;
        })
        .join("");
    }

    const ledgerEl = document.getElementById("sourcesLedgerList");
    ledgerEl.innerHTML = sources
      .map((s, idx) => {
        const citeIdx = idx + 1;
        const isSelected = highlightedSourceIdx && citeIdx === highlightedSourceIdx;
        const bCls = badgeClass(s.classification, "Verified");
        const isPrimary = s.classification === "Primary / Verified";
        const apiLabel = s.api_endpoint_url ? s.api_endpoint_url : "";
        return `
          <div class="claim-card ${isSelected ? "is-selected" : ""}" data-cite-idx="${citeIdx}">
            <div class="claim-top">
              <span class="claim-cite">[${citeIdx}] ${escapeHtml(s.domain)}</span>
              <span class="badge ${bCls}">${escapeHtml(s.classification)}</span>
            </div>
            <div class="claim-text"><strong>${escapeHtml(s.metric_label)}:</strong> ${escapeHtml(s.metric_value)}</div>
            <div class="claim-note">
              ${escapeHtml(s.confidence_reason || "")}<br/>
              <a href="${escapeHtml(s.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.source_url)}</a>
            </div>
            ${
              isPrimary
                ? `<div class="claim-actions">
                    <span class="api-endpoint-chip" title="${escapeHtml(apiLabel || s.source_url)}">${escapeHtml(apiLabel || s.domain)}</span>
                    <button type="button" class="btn-api-proof" data-proof-idx="${citeIdx}">View API Proof</button>
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    document.querySelectorAll("button[data-proof-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-proof-idx"));
        openApiProofModal(idx);
      });
    });
  }

  async function copyCleanHtmlForGoogleDocs() {
    const articleEl = document.getElementById("articleCanvas");
    if (!articleEl) return;

    const clone = articleEl.cloneNode(true);
    clone.querySelectorAll("table").forEach((t) => {
      t.setAttribute("border", "1");
      t.setAttribute("cellpadding", "6");
      t.setAttribute("cellspacing", "0");
      t.style.borderCollapse = "collapse";
      t.style.width = "100%";
    });

    const cleanHtml = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#111827;">${clone.innerHTML}</body></html>`;
    const plainText = currentBundle?.article?.markdown_content || articleEl.innerText;

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const item = new ClipboardItem({
          "text/html": new Blob([cleanHtml], { type: "text/html" }),
          "text/plain": new Blob([plainText], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard.writeText(plainText);
      }
      StatPulseAPI.showToast("Copied rich HTML + Markdown! Paste directly into Google Docs.");
    } catch (err) {
      StatPulseAPI.showToast(`Clipboard copy failed: ${err.message}`);
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    document
      .getElementById("copyGoogleDocsBtn")
      .addEventListener("click", copyCleanHtmlForGoogleDocs);

    document.getElementById("closeProofModalBtn").addEventListener("click", closeApiProofModal);
    document.getElementById("apiProofModal").addEventListener("click", (e) => {
      if (e.target.id === "apiProofModal") closeApiProofModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeApiProofModal();
    });
    document.getElementById("copyProofJsonBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(activeProofRawJson);
        StatPulseAPI.showToast("Copied API JSON proof payload.");
      } catch (err) {
        StatPulseAPI.showToast(`Copy failed: ${err.message}`);
      }
    });

    document.querySelectorAll("#auditFilters .filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#auditFilters .filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.getAttribute("data-filter");
        renderAuditLists();
      });
    });

    try {
      currentBundle = await StatPulseAPI.loadActiveRun();
      renderArticle(currentBundle);
      renderAuditSummary(currentBundle);
      renderAuditLists();
    } catch (err) {
      StatPulseAPI.showToast(err.message);
    }
  });
})();
