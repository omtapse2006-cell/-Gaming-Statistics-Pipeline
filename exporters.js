/**
 * Client-Side Infographic PNG Renderer (Canvas) & Publish-Ready .DOCX / JSON Exporters
 * Enables 100% frontend-only chart restyling, live pipeline output rendering, and file downloads.
 */

const StatPulseExporters = (() => {
  const BRAND = {
    siteName: "STATPULSE GAMING",
    tagline: "Verified Public API & Primary Source Telemetry",
    primaryColor: "#0F172A",
    defaultAccent: "#10B981",
    secondaryAccent: "#3B82F6",
    chartBg: "#FFFFFF",
  };

  function cleanAscii(text) {
    return String(text || "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function fmtCcu(val) {
    const n = Number(val) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString("en-US");
  }

  function fmtVisits(val) {
    const n = Number(val) || 0;
    if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B visits`;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M visits`;
    return "";
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length === maxLines - 1) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(last + "...").width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}...`;
    }
    return lines;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /**
   * Render a crisp 2300x1400 PNG infographic matching Stage 6 Matplotlib output.
   */
  function renderInfographicPngDataUrl(bundle, accentColor) {
    const run = bundle.run;
    const liveMetrics = bundle.live_metrics || [];
    const sources = bundle.sources || [];
    const audit = bundle.audit || null;

    const accent = accentColor || BRAND.defaultAccent;
    const primary = BRAND.primaryColor;
    const secondary =
      accent.toLowerCase() === BRAND.secondaryAccent.toLowerCase()
        ? "#475569"
        : BRAND.secondaryAccent;

    const W = 2300;
    const H = 1400;
    const padX = 96;
    const contentW = W - padX * 2;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Background
    ctx.fillStyle = BRAND.chartBg;
    ctx.fillRect(0, 0, W, H);

    // Top Accent Hairline
    ctx.fillStyle = accent;
    ctx.fillRect(padX, 46, contentW, 12);

    // Title
    ctx.fillStyle = primary;
    ctx.font = "800 44px Montserrat, Inter, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const titleLines = wrapLines(ctx, run.topic, contentW - 520, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, padX, 82 + idx * 54);
    });

    // Subtitle
    const ts = bundle.export?.created_at || run.created_at || new Date().toISOString();
    ctx.fillStyle = "#475569";
    ctx.font = "500 25px Inter, Arial, sans-serif";
    ctx.fillText(
      `Live Concurrent Player Telemetry & Verification Snapshot  |  UTC: ${ts}  |  Run #${run.id}`,
      padX,
      titleLines.length > 1 ? 202 : 156
    );

    // Top-right Brand Badge
    const badgeW = 430;
    const badgeH = 74;
    const badgeX = W - padX - badgeW;
    const badgeY = 82;
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 14);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 26px Montserrat, Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(BRAND.siteName, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

    // Chart Stage Box
    const chartTop = 264;
    const chartH = 820;
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(padX, chartTop, contentW, chartH);

    const robloxRows = liveMetrics.filter((m) => m.platform === "roblox");
    const steamRows = liveMetrics.filter((m) => m.platform === "steam");
    const plotRows = [...robloxRows, ...steamRows]
      .sort((a, b) => (Number(b.playing) || 0) - (Number(a.playing) || 0))
      .slice(0, 10);

    if (plotRows.length > 0) {
      const leftLabelW = 440;
      const rightLabelW = 480;
      const plotX = padX + leftLabelW;
      const plotW = contentW - leftLabelW - rightLabelW;
      const plotY = chartTop + 36;
      const plotH = chartH - 104;
      const maxVal = Math.max(...plotRows.map((r) => Number(r.playing) || 0), 1);

      // Vertical dashed gridlines + X-axis ticks
      ctx.save();
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      for (let i = 0; i <= 5; i++) {
        const gx = plotX + (plotW * i) / 5;
        ctx.beginPath();
        ctx.moveTo(gx, plotY);
        ctx.lineTo(gx, plotY + plotH);
        ctx.stroke();

        ctx.fillStyle = "#475569";
        ctx.font = "600 22px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(fmtCcu(Math.round((maxVal * i) / 5)), gx, plotY + plotH + 14);
      }
      ctx.restore();

      // Axis borders
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(plotX, plotY);
      ctx.lineTo(plotX, plotY + plotH);
      ctx.lineTo(plotX + plotW, plotY + plotH);
      ctx.stroke();

      // Bars
      const slotH = plotH / plotRows.length;
      const barH = Math.min(48, slotH * 0.62);

      plotRows.forEach((row, idx) => {
        const cy = plotY + idx * slotH + slotH / 2;
        const val = Number(row.playing) || 0;
        const barW = Math.max(8, (val / maxVal) * plotW);
        const barColor = row.platform === "roblox" ? accent : secondary;

        // Y label
        ctx.fillStyle = primary;
        ctx.font = "700 24px Inter, Arial, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        const yLabel = `${cleanAscii(row.game_name)}  (${row.platform.toUpperCase()})`;
        const shortLabel = yLabel.length > 30 ? yLabel.slice(0, 28) + "..." : yLabel;
        ctx.fillText(shortLabel, plotX - 20, cy);

        // Bar
        ctx.fillStyle = barColor;
        roundRectPath(ctx, plotX, cy - barH / 2, barW, barH, 6);
        ctx.fill();

        // Meta label to right of bar
        const parts = [`${fmtCcu(val)} CCU`];
        if (row.platform === "roblox" && Number(row.approval_pct) > 0) {
          parts.push(`${Number(row.approval_pct).toFixed(1)}% Liked`);
        }
        if (Number(row.visits) > 0) {
          parts.push(fmtVisits(row.visits));
        }
        ctx.fillStyle = "#1E293B";
        ctx.font = "600 22px Inter, Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(parts.join("  •  "), plotX + barW + 18, cy);
      });

      // Legend bottom-right
      const legendItems = [];
      if (robloxRows.length) {
        legendItems.push({ color: accent, label: "Roblox Live API (games.roblox.com)" });
      }
      if (steamRows.length) {
        legendItems.push({ color: secondary, label: "Steam Web API (api.steampowered.com)" });
      }
      if (legendItems.length) {
        const legW = 540;
        const legH = legendItems.length * 40 + 24;
        const legX = padX + contentW - legW - 24;
        const legY = plotY + plotH - legH - 18;
        roundRectPath(ctx, legX, legY, legW, legH, 10);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#E2E8F0";
        ctx.stroke();

        legendItems.forEach((it, i) => {
          const iy = legY + 20 + i * 38;
          ctx.fillStyle = it.color;
          ctx.fillRect(legX + 18, iy, 32, 20);
          ctx.fillStyle = "#1E293B";
          ctx.font = "600 21px Inter, Arial, sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(it.label, legX + 64, iy + 10);
        });
      }
    } else {
      // Topic-scoped snapshot cards for non-Roblox/Steam topics
      ctx.fillStyle = "#475569";
      ctx.font = "700 25px Inter, Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(
        "DISCOVERED TOPIC METRICS & PROVENANCE SNAPSHOT (STAGE 1 & 2)",
        padX + 24,
        chartTop + 28
      );

      const displaySources = sources.slice(0, 6);
      if (displaySources.length) {
        displaySources.forEach((src, idx) => {
          const cardY = chartTop + 84 + idx * 116;
          const cardW = contentW - 48;
          const cardH = 92;
          const cardX = padX + 24;
          const isPrimary = src.classification === "Primary / Verified";
          const pillColor = isPrimary ? accent : "#F59E0B";

          roundRectPath(ctx, cardX, cardY, cardW, cardH, 12);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#E2E8F0";
          ctx.stroke();

          ctx.fillStyle = pillColor;
          ctx.fillRect(cardX, cardY, 14, cardH);

          const lbl = cleanAscii(`[${idx + 1}] ${src.metric_label}`).slice(0, 44);
          const val = cleanAscii(src.metric_value).slice(0, 26);
          const dom = cleanAscii(`${src.domain}  ·  ${src.classification}`).slice(0, 44);

          ctx.fillStyle = primary;
          ctx.font = "700 25px Inter, Arial, sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(lbl, cardX + 36, cardY + cardH / 2);

          ctx.fillStyle = pillColor;
          ctx.font = "700 26px 'JetBrains Mono', monospace";
          ctx.fillText(val, cardX + cardW * 0.54, cardY + cardH / 2);

          ctx.fillStyle = "#64748B";
          ctx.font = "500 21px Inter, Arial, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(dom, cardX + cardW - 26, cardY + cardH / 2);
        });
      } else {
        ctx.fillStyle = "#64748B";
        ctx.font = "500 26px Inter, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("No extracted topic metrics available.", W / 2, chartTop + chartH / 2);
      }
    }

    // Footer KPI Strip
    const totalRobloxCcu = robloxRows.reduce((s, r) => s + (Number(r.playing) || 0), 0);
    const totalSteamCcu = steamRows.reduce((s, r) => s + (Number(r.playing) || 0), 0);
    const totalVisits = robloxRows.reduce((s, r) => s + (Number(r.visits) || 0), 0);
    const primaryCnt = sources.filter((s) => s.classification === "Primary / Verified").length;
    const thirdCnt = sources.filter((s) => s.classification === "Third-Party").length;
    const primaryPct = sources.length ? (primaryCnt / sources.length) * 100 : 0;
    const auditVerified = audit ? `${audit.verified_count}/${audit.total_claims}` : "N/A";

    let kpis;
    let footerSrc;
    if (robloxRows.length) {
      kpis = [
        ["TRACKED ROBLOX CCU", fmtCcu(totalRobloxCcu)],
        ["COMBINED VISITS", totalVisits ? `${(totalVisits / 1e9).toFixed(1)}B` : "N/A"],
        ["PRIMARY / VERIFIED", `${primaryPct.toFixed(0)}% (${primaryCnt}/${sources.length})`],
        ["AUDIT CLAIMS PASSED", auditVerified],
      ];
      footerSrc = `Sources: Roblox Public Web APIs (roblox.com/games, games.roblox.com) & Official Filings  |  ${BRAND.tagline}`;
    } else if (steamRows.length) {
      kpis = [
        ["TRACKED STEAM CCU", fmtCcu(totalSteamCcu)],
        ["STEAM TITLES", String(steamRows.length)],
        ["PRIMARY / VERIFIED", `${primaryPct.toFixed(0)}% (${primaryCnt}/${sources.length})`],
        ["AUDIT CLAIMS PASSED", auditVerified],
      ];
      footerSrc = `Sources: Steamworks Web API (store.steampowered.com) & Discovered Reports  |  ${BRAND.tagline}`;
    } else {
      kpis = [
        ["DISCOVERED SOURCES", String(sources.length)],
        ["PRIMARY / VERIFIED", `${primaryCnt} (${primaryPct.toFixed(0)}%)`],
        ["THIRD-PARTY SOURCES", String(thirdCnt)],
        ["AUDIT CLAIMS PASSED", auditVerified],
      ];
      footerSrc = `Sources: Topic-Scoped Web & Document Discovery (Stage 1 & 2)  |  ${BRAND.tagline}`;
    }

    const kpiTop = 1122;
    const kpiH = 148;
    const gap = 32;
    const kpiW = (contentW - gap * 3) / 4;

    kpis.forEach(([lbl, val], idx) => {
      const kx = padX + idx * (kpiW + gap);
      roundRectPath(ctx, kx, kpiTop, kpiW, kpiH, 14);
      ctx.fillStyle = "#F1F5F9";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#CBD5E1";
      ctx.stroke();

      ctx.fillStyle = "#64748B";
      ctx.font = "700 20px Inter, Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(lbl, kx + 26, kpiTop + 26);

      ctx.fillStyle = primary;
      ctx.font = "800 34px Montserrat, Inter, Arial, sans-serif";
      ctx.fillText(val, kx + 26, kpiTop + 72);
    });

    // Attribution line
    ctx.fillStyle = "#64748B";
    ctx.font = "500 21px Inter, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(footerSrc, padX, 1308);

    return canvas.toDataURL("image/png");
  }

  /* --------------------------------------------------------------------------
     Minimal Zero-Dependency OOXML (.docx) Generator (ZIP Method 0 / STORE)
     -------------------------------------------------------------------------- */

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(entries, mimeType) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach(({ name, data }) => {
      const nameBytes = encoder.encode(name);
      const dataBytes = typeof data === "string" ? encoder.encode(data) : data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // STORE
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(localHeader, 30).set(nameBytes);

      localParts.push(new Uint8Array(localHeader), dataBytes);

      const centralHeader = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(centralHeader, 46).set(nameBytes);

      centralParts.push(new Uint8Array(centralHeader));
      offset += 30 + nameBytes.length + size;
    });

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: mimeType,
    });
  }

  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function dataUrlToBytes(dataUrl) {
    const base64 = dataUrl.split(",")[1] || "";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  function xmlParagraph(text, opts = {}) {
    const { bold = false, italic = false, sizeHalfPt = 21, colorHex = null, style = null, spaceAfter = 140 } = opts;
    const pStyle = style ? `<w:pStyle w:val="${style}"/>` : "";
    const pPr = `<w:pPr>${pStyle}<w:spacing w:after="${spaceAfter}"/></w:pPr>`;
    const rPrParts = [
      `<w:sz w:val="${sizeHalfPt}"/>`,
      `<w:szCs w:val="${sizeHalfPt}"/>`,
    ];
    if (bold) rPrParts.push("<w:b/>");
    if (italic) rPrParts.push("<w:i/>");
    if (colorHex) rPrParts.push(`<w:color w:val="${colorHex.replace("#", "")}"/>`);

    // Support inline **bold** segments
    const segments = String(text || "").split(/(\*\*.*?\*\*)/g).filter(Boolean);
    const runsXml = segments
      .map((seg) => {
        const isSegBold = bold || (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4);
        const cleanSeg = seg.startsWith("**") && seg.endsWith("**") && seg.length > 4 ? seg.slice(2, -2) : seg;
        const rPr = [
          `<w:sz w:val="${sizeHalfPt}"/>`,
          `<w:szCs w:val="${sizeHalfPt}"/>`,
          isSegBold ? "<w:b/>" : "",
          italic ? "<w:i/>" : "",
          colorHex ? `<w:color w:val="${colorHex.replace("#", "")}"/>` : "",
        ].join("");
        return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(cleanSeg)}</w:t></w:r>`;
      })
      .join("");

    return `<w:p>${pPr}${runsXml}</w:p>`;
  }

  function xmlTable(headers, rows, headerHex = "0F172A") {
    const cleanHeaderHex = (headerHex || "0F172A").replace("#", "");
    const colCount = headers.length || 1;
    const colWidth = Math.floor(9000 / colCount);
    const gridCols = Array(colCount).fill(`<w:gridCol w:w="${colWidth}"/>`).join("");

    const makeRow = (cells, isHeader, rowIdx) => {
      const fill = isHeader ? cleanHeaderHex : rowIdx % 2 === 1 ? "F8FAFC" : "FFFFFF";
      const cellsXml = cells
        .slice(0, colCount)
        .map((val) => {
          const textColor = isHeader ? "FFFFFF" : "0F172A";
          const sz = isHeader ? 19 : 18;
          const bTag = isHeader ? "<w:b/>" : "";
          return `<w:tc>
            <w:tcPr>
              <w:tcW w:w="${colWidth}" w:type="dxa"/>
              <w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>
              <w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>
            </w:tcPr>
            <w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:rPr>${bTag}<w:sz w:val="${sz}"/><w:color w:val="${textColor}"/></w:rPr><w:t xml:space="preserve">${escapeXml(val)}</w:t></w:r></w:p>
          </w:tc>`;
        })
        .join("");
      return `<w:tr>${cellsXml}</w:tr>`;
    };

    const headerRow = makeRow(headers, true, 0);
    const bodyRows = rows.map((r, idx) => makeRow(r, false, idx)).join("");

    return `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="9000" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid>${gridCols}</w:tblGrid>
      ${headerRow}
      ${bodyRows}
    </w:tbl>`;
  }

  function xmlEmbeddedChart(rId = "rId1") {
    // 6.2 inches wide x 3.77 inches tall in EMUs (914400 EMU per inch)
    const cx = 5669280;
    const cy = 3450000;
    return `<w:p>
      <w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr>
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
            <wp:extent cx="${cx}" cy="${cy}"/>
            <wp:docPr id="1" name="Telemetry Infographic"/>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr><pic:cNvPr id="0" name="chart.png"/><pic:cNvPicPr/></pic:nvPicPr>
                  <pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>`;
  }

  function buildDocxBlob(bundle, pngDataUrl) {
    const run = bundle.run;
    const article = bundle.article || {};
    const sources = bundle.sources || [];
    const audit = bundle.audit || null;
    const accent = (bundle.export?.accent_color || BRAND.defaultAccent).replace("#", "");
    const primary = BRAND.primaryColor.replace("#", "");

    const bodyParts = [];
    bodyParts.push(
      xmlParagraph(article.title || run.topic, {
        bold: true,
        sizeHalfPt: 38,
        colorHex: primary,
        style: "Heading1",
        spaceAfter: 100,
      })
    );

    const metaText = audit
      ? `${BRAND.siteName}  |  Run #${run.id}  |  Generated UTC: ${new Date().toISOString()}  |  Audit Verified: ${audit.verified_count}/${audit.total_claims} claims`
      : `${BRAND.siteName}  |  Run #${run.id}`;
    bodyParts.push(
      xmlParagraph(metaText, {
        italic: true,
        sizeHalfPt: 19,
        colorHex: "64748B",
        spaceAfter: 200,
      })
    );

    let hasImage = false;
    if (pngDataUrl && pngDataUrl.startsWith("data:image/png;base64,")) {
      hasImage = true;
      bodyParts.push(
        xmlParagraph("Verified Telemetry Infographic (300 DPI)", {
          bold: true,
          sizeHalfPt: 28,
          colorHex: primary,
          style: "Heading2",
        })
      );
      bodyParts.push(xmlEmbeddedChart("rId1"));
      bodyParts.push(
        xmlParagraph(
          `Figure 1: Automated branded chart generated from verified telemetry for '${run.topic}'.`,
          { italic: true, sizeHalfPt: 18, colorHex: "64748B", spaceAfter: 220 }
        )
      );
    }

    // Parse Markdown lines cleanly
    const mdLines = String(article.markdown_content || "").split(/\r?\n/);
    let tableRows = [];
    const flushTable = () => {
      if (tableRows.length) {
        const headers = tableRows[0];
        const body = tableRows
          .slice(1)
          .filter((r) => !r.every((c) => /^:?-{3,}:?$/.test(c.trim())));
        bodyParts.push(xmlTable(headers, body, primary));
        bodyParts.push(xmlParagraph("", { spaceAfter: 100 }));
        tableRows = [];
      }
    };

    for (const rawLine of mdLines) {
      const line = rawLine.trim();
      if (!line) {
        flushTable();
        continue;
      }
      if (line.startsWith("# ")) {
        flushTable();
        continue;
      }
      if (line.startsWith("*") && line.endsWith("*") && !line.startsWith("**")) {
        continue;
      }
      if (line.startsWith("|") && line.endsWith("|")) {
        const cells = line.slice(1, -1).split("|").map((c) => c.trim());
        tableRows.push(cells);
        continue;
      }
      flushTable();

      if (line.startsWith("## ")) {
        bodyParts.push(
          xmlParagraph(line.slice(3), {
            bold: true,
            sizeHalfPt: 28,
            colorHex: primary,
            style: "Heading2",
            spaceAfter: 120,
          })
        );
      } else if (line.startsWith("### ")) {
        bodyParts.push(
          xmlParagraph(line.slice(4), {
            bold: true,
            sizeHalfPt: 24,
            colorHex: accent,
            style: "Heading3",
            spaceAfter: 100,
          })
        );
      } else if (line.startsWith("- ")) {
        bodyParts.push(xmlParagraph(`•  ${line.slice(2)}`, { sizeHalfPt: 21, spaceAfter: 90 }));
      } else {
        bodyParts.push(xmlParagraph(line, { sizeHalfPt: 21, spaceAfter: 120 }));
      }
    }
    flushTable();

    if (sources.length) {
      bodyParts.push(
        xmlParagraph("Stage 2 & Stage 4 Source Provenance Appendix", {
          bold: true,
          sizeHalfPt: 28,
          colorHex: primary,
          style: "Heading2",
        })
      );
      const provHeaders = ["#", "Metric Label", "Value", "Domain", "Classification"];
      const provRows = sources.map((s, idx) => [
        String(idx + 1),
        String(s.metric_label || "").slice(0, 42),
        String(s.metric_value || "").slice(0, 24),
        String(s.domain || ""),
        String(s.classification || ""),
      ]);
      bodyParts.push(xmlTable(provHeaders, provRows, accent));
    }

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${hasImage ? '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/chart.png"/>' : ""}
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="21"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="38"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
</w:styles>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join("\n")}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>
  </w:body>
</w:document>`;

    const zipEntries = [
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      { name: "word/styles.xml", data: stylesXml },
      { name: "word/document.xml", data: documentXml },
    ];
    if (hasImage) {
      zipEntries.push({ name: "word/media/chart.png", data: dataUrlToBytes(pngDataUrl) });
    }

    return buildZipBlob(
      zipEntries,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  }

  function buildAuditJsonBlob(bundle) {
    const audit = bundle.audit || null;
    const payload = {
      run: bundle.run,
      generated_at: new Date().toISOString(),
      audit_summary: {
        total_claims: audit ? audit.total_claims : 0,
        verified_count: audit ? audit.verified_count : 0,
        primary_count: audit ? audit.primary_count : 0,
        third_party_count: audit ? audit.third_party_count : 0,
        flagged_count: audit ? audit.flagged_count : 0,
      },
      claims: audit ? audit.claims : [],
      live_metrics: bundle.live_metrics || [],
      sources: bundle.sources || [],
    };
    return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  }

  return {
    renderInfographicPngDataUrl,
    buildDocxBlob,
    buildAuditJsonBlob,
  };
})();
