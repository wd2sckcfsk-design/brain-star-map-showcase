/*!
 * Brain Star Map (Xingtu) — Standalone Hash Router, Silhouette Scene Controller & Role Views
 * Zero external requests, offline file:// compatible, zero edits to app.js contract core.
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  var ROLE_META = {
    xingtu: {
      pill: "XINGTU \u00b7 CORE",
      protocol: "xingtu.projection/0.1.0",
      title: "Provenance-Gated Memory & Read-Only Neural Projection",
      subtitle: "Untrusted LLM proposals pass a deterministic Fail-Closed evidence gate before mutating 4D relational axes or streaming discrete states downstream.",
      feedback: "Selected: XINGTU \u00b7 CORE \u2014 Kernel-backed 4D ledger & Fail-Closed evidence gate (double-click to dive)"
    },
    executor: {
      pill: "EXECUTOR \u00b7 DISPLAY_ONLY",
      protocol: "xingtu.agent_status/0.1.0",
      title: "Executor Runtime Status Orbit",
      subtitle: "Self-reported discrete status pings locked to const \"display_only\" \u2014 zero relational graph, zero ledger write access.",
      feedback: "Selected: EXECUTOR \u00b7 DISPLAY_ONLY \u2014 Discrete status orbit with zero ledger authority (double-click to dive)"
    },
    auditor: {
      pill: "AUDITOR \u00b7 READ_ONLY",
      protocol: "xingtu.agent_status/0.1.0",
      title: "Auditor Read-Only Verdict Ring",
      subtitle: "Independent review outcomes rendered as discrete verdict segments \u2014 read_only_audit with zero write permissions.",
      feedback: "Selected: AUDITOR \u00b7 READ_ONLY \u2014 Independent review verdict ring, zero write access (double-click to dive)"
    }
  };

  var EXEC_STATE_LABELS = {
    working: "Working on task",
    done: "Submitted code",
    idle: "Idle",
    fail: "Verification failed"
  };

  var STATE_COLORS = {
    working: "#9CC2E6",
    done: "#6EE7B7",
    idle: "#717A8E",
    fail: "#F87171",
    notes: "#E5A93C"
  };

  function getTier() {
    return window.__XINGTU_FX_TIER__ || document.body.getAttribute("data-fx-tier") || "T1";
  }

  function getDpr() {
    return getTier() === "T1" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function initRoleViews() {
    var router = window.XingtuRouter;
    var sampleData = window.__DEMO_AGENT_STATUS__ || {};
    if (!router) return;

    var anchors = Array.prototype.slice.call(document.querySelectorAll(".char-anchor"));
    var feedbackLine = document.getElementById("scene-feedback-line");
    var btnEnter = document.getElementById("btn-enter-console");
    var btnQuick = document.getElementById("btn-skip-intro");
    var btnBackScene = document.getElementById("btn-back-scene");
    var btnReset = document.getElementById("btn-reset");

    var activeRolePill = document.getElementById("active-role-pill");
    var activeProtocolPill = document.getElementById("active-protocol-pill");
    var heroTitle = document.getElementById("console-hero-title");
    var heroSubtitle = document.getElementById("console-hero-subtitle");

    var viewXingtu = document.getElementById("view-xingtu");
    var viewExecutor = document.getElementById("view-executor");
    var viewAuditor = document.getElementById("view-auditor");

    var execCanvas = document.getElementById("executor-orbit-canvas");
    var audCanvas = document.getElementById("auditor-ring-canvas");
    var execJsonEl = document.getElementById("executor-json-viewer");
    var audJsonEl = document.getElementById("auditor-json-viewer");
    var execProbeBadge = document.getElementById("executor-probe-status");

    var tallyPassEl = document.getElementById("tally-pass");
    var tallyNotesEl = document.getElementById("tally-notes");
    var tallyFailEl = document.getElementById("tally-fail");
    var audLatestBadge = document.getElementById("auditor-latest-badge");
    var audLatestNote = document.getElementById("auditor-latest-note");

    var selectedChar = "xingtu";
    var activeChar = null;
    var isDiving = false;
    var diveTimers = [];

    // Live interactive copies (never mutating fixture baseline)
    var execEnvelope = sampleData.executor ? cloneJson(sampleData.executor) : null;
    var audEnvelope = sampleData.auditor ? cloneJson(sampleData.auditor) : null;
    var auditTally = { pass: 6, notes: 2, fail: 1, latest: "PASS", note: "Verification passed \u00b7 Zero write authority to Line A ledger" };

    function clearDiveTimers() {
      while (diveTimers.length > 0) {
        window.clearTimeout(diveTimers.pop());
      }
      isDiving = false;
      document.body.classList.remove("is-diving-step1", "is-diving-step2", "is-returning-scene");
    }

    function setSelectedChar(charId) {
      if (router.VALID_CHARS.indexOf(charId) === -1) return;
      selectedChar = charId;
      anchors.forEach(function (el) {
        var match = el.getAttribute("data-char") === charId;
        el.classList.toggle("is-selected", match);
        el.setAttribute("aria-pressed", match ? "true" : "false");
        if (match) {
          el.classList.remove("is-pinged");
          void el.offsetWidth;
          el.classList.add("is-pinged");
        }
      });
      if (feedbackLine && ROLE_META[charId]) {
        feedbackLine.textContent = ROLE_META[charId].feedback;
      }
    }

    function applyHash(hashStr) {
      try {
        window.history.replaceState(null, "", window.location.pathname + window.location.search + hashStr);
      } catch (_) {
        window.location.hash = hashStr;
      }
    }

    function drawExecutorOrbitRing() {
      if (!execCanvas || !execEnvelope) return;
      var host = execCanvas.parentElement;
      if (!host) return;
      var rect = host.getBoundingClientRect();
      var w = Math.max(260, Math.round(rect.width || 420));
      var h = Math.max(220, Math.round(rect.height || 260));
      var dpr = getDpr();
      execCanvas.width = w * dpr;
      execCanvas.height = h * dpr;
      var ctx = execCanvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.54;
      var maxR = Math.min(w, h) * 0.37;
      var buckets = [
        { key: "lt_1h", label: "lt_1h", r: maxR * 0.56 },
        { key: "lt_1d", label: "lt_1d", r: maxR * 0.80 },
        { key: "older", label: "older", r: maxR * 1.04 }
      ];

      // Draw concentric discrete time-bucket rings (zero relational graph lines)
      buckets.forEach(function (b, idx) {
        ctx.beginPath();
        ctx.arc(cx, cy, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = idx === 0 ? "rgba(156,194,230,0.34)" : "rgba(255,255,255,0.12)";
        ctx.lineWidth = idx === 0 ? 1.2 : 1.0;
        ctx.setLineDash(idx === 2 ? [4, 6] : []);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label cleanly at top of each orbit ring with dark pill backing
        var ly = cy - b.r;
        ctx.fillStyle = "rgba(8,10,16,0.92)";
        ctx.fillRect(cx - 19, ly - 7, 38, 13);
        ctx.fillStyle = "rgba(160,167,184,0.82)";
        ctx.font = "9.5px 'JetBrains Mono', Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText(b.label, cx, ly + 3);
      });

      // Plot discrete recent items on their respective age_bucket ring
      var recent = execEnvelope.body.recent || [];
      var byBucket = { lt_1h: [], lt_1d: [], older: [] };
      recent.forEach(function (item) {
        if (byBucket[item.age_bucket]) byBucket[item.age_bucket].push(item);
      });

      buckets.forEach(function (b, bIdx) {
        var list = byBucket[b.key];
        list.forEach(function (item, i) {
          var angle = -Math.PI * 0.25 + (i / Math.max(1, list.length)) * Math.PI * 2 + bIdx * 0.42;
          var px = cx + Math.cos(angle) * b.r;
          var py = cy + Math.sin(angle) * b.r;
          var color = STATE_COLORS[item.state] || STATE_COLORS.idle;

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px, py, 5.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(6,7,10,0.9)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      });

      // Center core readout: current state + display_only seal (spacious r=39 circle)
      var curState = execEnvelope.body.state || "idle";
      var curColor = STATE_COLORS[curState] || STATE_COLORS.idle;
      ctx.beginPath();
      ctx.arc(cx, cy, 39, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(13,15,21,0.94)";
      ctx.fill();
      ctx.strokeStyle = curColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "#F7F8FA";
      ctx.font = "600 11px 'JetBrains Mono', Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(curState.toUpperCase(), cx, cy - 2);
      ctx.fillStyle = "rgba(160,167,184,0.82)";
      ctx.font = "8.5px 'JetBrains Mono', Consolas, monospace";
      ctx.fillText("display_only", cx, cy + 12);
    }

    function drawAuditorVerdictRing() {
      if (!audCanvas) return;
      var host = audCanvas.parentElement;
      if (!host) return;
      var rect = host.getBoundingClientRect();
      var w = Math.max(260, Math.round(rect.width || 420));
      var h = Math.max(220, Math.round(rect.height || 260));
      var dpr = getDpr();
      audCanvas.width = w * dpr;
      audCanvas.height = h * dpr;
      var ctx = audCanvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.52;
      var radius = Math.min(w, h) * 0.34;
      var total = Math.max(1, auditTally.pass + auditTally.notes + auditTally.fail);
      var gap = 0.06;

      var segments = [
        { count: auditTally.pass, color: STATE_COLORS.done },
        { count: auditTally.notes, color: STATE_COLORS.notes },
        { count: auditTally.fail, color: STATE_COLORS.fail }
      ];

      // Subtle outer precision tick ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 10]);
      ctx.stroke();
      ctx.setLineDash([]);

      var angle = -Math.PI * 0.5;
      segments.forEach(function (seg) {
        if (seg.count <= 0) return;
        var span = (seg.count / total) * (Math.PI * 2);
        var start = angle + gap * 0.5;
        var end = angle + span - gap * 0.5;
        if (end > start) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, start, end);
          ctx.strokeStyle = seg.color;
          ctx.lineWidth = 14;
          ctx.lineCap = "butt";
          ctx.stroke();
        }
        angle += span;
      });

      // Inner center badge
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 22, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(13,15,21,0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#F7F8FA";
      ctx.font = "600 12px 'JetBrains Mono', Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(auditTally.latest === "PASS_WITH_NOTES" ? "NOTES" : auditTally.latest, cx, cy - 2);
      ctx.fillStyle = "rgba(160,167,184,0.78)";
      ctx.font = "9.5px 'JetBrains Mono', Consolas, monospace";
      ctx.fillText(total + " REVIEWS", cx, cy + 14);
    }

    function renderRoleJsonAndTally() {
      if (execJsonEl && execEnvelope) {
        execJsonEl.textContent = JSON.stringify(execEnvelope, null, 2);
      }
      if (audJsonEl && audEnvelope) {
        audJsonEl.textContent = JSON.stringify(audEnvelope, null, 2);
      }
      if (tallyPassEl) tallyPassEl.textContent = String(auditTally.pass);
      if (tallyNotesEl) tallyNotesEl.textContent = String(auditTally.notes);
      if (tallyFailEl) tallyFailEl.textContent = String(auditTally.fail);
      if (audLatestNote) audLatestNote.textContent = auditTally.note;
      if (audLatestBadge) {
        audLatestBadge.textContent = "LATEST: " + auditTally.latest;
        audLatestBadge.className = "verdict-badge mono " + (
          auditTally.latest === "PASS" ? "verdict-pass" : (auditTally.latest === "FAIL" ? "verdict-reject" : "verdict-warn")
        );
      }
    }

    function showRoleView(charId, opts) {
      opts = opts || {};
      if (router.VALID_CHARS.indexOf(charId) === -1) {
        charId = "xingtu";
      }
      activeChar = charId;
      selectedChar = charId;
      setSelectedChar(charId);

      var meta = ROLE_META[charId];
      if (activeRolePill) activeRolePill.textContent = meta.pill;
      if (activeProtocolPill) activeProtocolPill.textContent = meta.protocol;
      if (heroTitle) heroTitle.textContent = meta.title;
      if (heroSubtitle) heroSubtitle.textContent = meta.subtitle;

      if (viewXingtu) viewXingtu.hidden = charId !== "xingtu";
      if (viewExecutor) viewExecutor.hidden = charId !== "executor";
      if (viewAuditor) viewAuditor.hidden = charId !== "auditor";
      if (btnReset) btnReset.hidden = charId !== "xingtu";

      document.querySelectorAll(".role-pill-btn").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-switch-char") === charId);
      });

      document.body.setAttribute("data-active-char", charId);
      document.body.classList.add("is-console-active");

      if (!opts.skipHash) {
        applyHash(router.formatCharHash(charId));
      }

      if (window.XingtuFX && typeof window.XingtuFX.syncViewState === "function") {
        window.XingtuFX.syncViewState(true, charId);
      }

      window.requestAnimationFrame(function () {
        renderRoleJsonAndTally();
        if (charId === "executor") drawExecutorOrbitRing();
        if (charId === "auditor") drawAuditorVerdictRing();
      });
    }

    function returnToScene(opts) {
      opts = opts || {};
      clearDiveTimers();
      if (window.XingtuFX && typeof window.XingtuFX.closeOrbFocus === "function") {
        window.XingtuFX.closeOrbFocus();
      }
      activeChar = null;
      document.body.classList.add("is-returning-scene");
      document.body.classList.remove("is-console-active");
      if (!opts.skipHash) {
        applyHash("");
      }
      if (window.XingtuFX && typeof window.XingtuFX.syncViewState === "function") {
        window.XingtuFX.syncViewState(false, selectedChar);
      }
      var t = window.setTimeout(function () {
        document.body.classList.remove("is-returning-scene");
      }, 520);
      diveTimers.push(t);
    }

    function diveIntoChar(charId) {
      if (isDiving) return;
      if (router.VALID_CHARS.indexOf(charId) === -1) charId = "xingtu";
      setSelectedChar(charId);

      // T3 static mode skips multi-step choreography for instant opacity switch
      if (getTier() === "T3") {
        showRoleView(charId);
        return;
      }

      clearDiveTimers();
      isDiving = true;

      // 0-200ms: fade out non-selected silhouettes
      document.body.classList.add("is-diving-step1");

      // 200-700ms: push camera forward & cross-fade pre-blurred 1280px backdrop
      diveTimers.push(window.setTimeout(function () {
        document.body.classList.add("is-diving-step2");
      }, 200));

      // 700-1000ms: particle gather & burst flash before revealing inner perspective
      diveTimers.push(window.setTimeout(function () {
        if (window.XingtuFX && typeof window.XingtuFX.triggerDiveBurst === "function") {
          window.XingtuFX.triggerDiveBurst();
        }
      }, 690));

      diveTimers.push(window.setTimeout(function () {
        clearDiveTimers();
        showRoleView(charId);
      }, 980));
    }

    // Bind Silhouette Click (select only) & Double-Click (3-step dive)
    anchors.forEach(function (el) {
      var charId = el.getAttribute("data-char");
      el.addEventListener("click", function () {
        setSelectedChar(charId);
      });
      el.addEventListener("dblclick", function () {
        diveIntoChar(charId);
      });
      el.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          if (selectedChar === charId) {
            diveIntoChar(charId);
          } else {
            setSelectedChar(charId);
          }
        }
      });
    });

    if (btnEnter) {
      btnEnter.addEventListener("click", function () {
        diveIntoChar(selectedChar);
      });
    }
    if (btnQuick) {
      btnQuick.addEventListener("click", function () {
        clearDiveTimers();
        showRoleView(selectedChar || "xingtu");
      });
    }
    if (btnBackScene) {
      btnBackScene.addEventListener("click", function () {
        returnToScene();
      });
    }

    document.querySelectorAll(".role-pill-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextChar = btn.getAttribute("data-switch-char");
        showRoleView(nextChar);
      });
    });

    // Executor interactive probes
    document.querySelectorAll("[data-exec-state]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!execEnvelope) return;
        var st = btn.getAttribute("data-exec-state");
        execEnvelope.seq += 1;
        execEnvelope.body.state = st;
        execEnvelope.body.label = EXEC_STATE_LABELS[st] || "Working on task";
        execEnvelope.body.evidence_tier = "display_only";
        execEnvelope.body.recent = [{ state: st, age_bucket: "lt_1h" }].concat((execEnvelope.body.recent || []).slice(0, 7));
        if (execProbeBadge) {
          execProbeBadge.textContent = "CONST DISPLAY_ONLY";
          execProbeBadge.className = "verdict-badge verdict-neutral mono";
        }
        renderRoleJsonAndTally();
        drawExecutorOrbitRing();
      });
    });

    var spoofBtn = document.querySelector('[data-exec-probe="spoof_tier"]');
    if (spoofBtn) {
      spoofBtn.addEventListener("click", function () {
        if (execProbeBadge) {
          execProbeBadge.textContent = "REJECTED: TIER LOCKED";
          execProbeBadge.className = "verdict-badge verdict-reject mono";
        }
      });
    }

    // Auditor interactive review simulation
    document.querySelectorAll("[data-audit-sim]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var verdict = btn.getAttribute("data-audit-sim");
        if (verdict === "PASS") {
          auditTally.pass += 1;
          auditTally.note = "Verification passed \u00b7 Zero write authority to Line A ledger";
          if (audEnvelope) {
            audEnvelope.body.state = "done";
            audEnvelope.body.label = "Verification passed";
          }
        } else if (verdict === "PASS_WITH_NOTES") {
          auditTally.notes += 1;
          auditTally.note = "Non-blocking review note logged \u00b7 Zero write authority to Line A ledger";
          if (audEnvelope) {
            audEnvelope.body.state = "done";
            audEnvelope.body.label = "Verification passed";
          }
        } else {
          auditTally.fail += 1;
          auditTally.note = "Audit rejected candidate \u00b7 Line A kernel remains unchanged";
          if (audEnvelope) {
            audEnvelope.body.state = "fail";
            audEnvelope.body.label = "Verification failed";
          }
        }
        auditTally.latest = verdict;
        if (audEnvelope) {
          audEnvelope.seq += 1;
          audEnvelope.body.recent = [{ state: audEnvelope.body.state, age_bucket: "lt_1h" }].concat((audEnvelope.body.recent || []).slice(0, 8));
        }
        renderRoleJsonAndTally();
        drawAuditorVerdictRing();
      });
    });

    // Keyboard: Esc returns to scene (unless 1.6x Orb Focus modal is open); Enter on scene dives
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (document.body.classList.contains("is-orb-focused")) return;
        if (document.body.classList.contains("is-console-active")) {
          ev.preventDefault();
          returnToScene();
        }
      } else if (ev.key === "Enter" && !document.body.classList.contains("is-console-active")) {
        var tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : "";
        if (tag !== "button" && tag !== "div") {
          ev.preventDefault();
          diveIntoChar(selectedChar);
        }
      }
    });

    // Hash routing listener (#char=xingtu | #char=executor | #char=auditor | fallback scene)
    function syncFromUrl(isInitial) {
      var route = router.parseRoute(window.location.hash, window.location.search);
      if (route.view === "character" && route.char) {
        showRoleView(route.char, { skipHash: true });
      } else if (isInitial && route.skipIntro) {
        showRoleView("xingtu", { skipHash: true });
      } else {
        returnToScene({ skipHash: true });
      }
    }

    window.addEventListener("hashchange", function () {
      syncFromUrl(false);
    });

    window.addEventListener("resize", function () {
      if (activeChar === "executor") drawExecutorOrbitRing();
      if (activeChar === "auditor") drawAuditorVerdictRing();
    }, { passive: true });

    // Expose safe read-only hooks for automated inspection
    window.XingtuRoles = {
      select: setSelectedChar,
      dive: showRoleView,
      returnToScene: returnToScene,
      redrawRings: function () {
        if (activeChar === "executor") drawExecutorOrbitRing();
        if (activeChar === "auditor") drawAuditorVerdictRing();
      }
    };

    renderRoleJsonAndTally();
    syncFromUrl(true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRoleViews);
  } else {
    initRoleViews();
  }
})();
