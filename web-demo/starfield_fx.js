/*!
 * Brain Star Map (Xingtu) — Adaptive T1/T2/T3 Starfield, Offscreen Glow Sprites, & Gate Pulse FX
 * - Offscreen glow sprites (drawImage; zero per-particle createRadialGradient inside frame loop)
 * - DPR cap 1.5 (T1) / 1.0 (T2, T3)
 * - Sparse ambient winter snow on scene stage <= 60 particles (T1: 52, T2: 24, T3: 0)
 * - 30-frame adaptive probe with wall-clock fallback for software renderers (--disable-gpu)
 * - Pauses rAF on document.hidden and skips hidden canvases per active view
 * - Zero external dependencies, zero edits to app.js contract core
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  var EXP_EASE = function (a, b, speed, dt) {
    return a + (b - a) * (1 - Math.exp(-speed * dt));
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function rgbKey(rgb) {
    return Math.round(rgb[0]) + "," + Math.round(rgb[1]) + "," + Math.round(rgb[2]);
  }

  function rgbStr(rgb, alpha) {
    return "rgba(" + rgbKey(rgb) + "," + clamp(alpha, 0, 1).toFixed(3) + ")";
  }

  function lerpRgb(cur, target, speed, dt) {
    cur[0] = EXP_EASE(cur[0], target[0], speed, dt);
    cur[1] = EXP_EASE(cur[1], target[1], speed, dt);
    cur[2] = EXP_EASE(cur[2], target[2], speed, dt);
  }

  var STATE_PROFILES = {
    relaxed: {
      primary: [194, 212, 242],
      secondary: [242, 216, 164],
      ring: [212, 224, 245],
      radiusScale: 1.09,
      rotSpeed: 0.23,
      breathAmp: 0.04,
      breathFreq: 1.1,
      linkAlpha: 0.23,
      coreGlow: 0.38,
      flattenY: 1.0
    },
    calm: {
      primary: [182, 214, 246],
      secondary: [240, 245, 252],
      ring: [196, 222, 248],
      radiusScale: 1.0,
      rotSpeed: 0.30,
      breathAmp: 0.025,
      breathFreq: 0.9,
      linkAlpha: 0.21,
      coreGlow: 0.32,
      flattenY: 1.0
    },
    restrained: {
      primary: [142, 164, 190],
      secondary: [186, 200, 216],
      ring: [136, 156, 180],
      radiusScale: 0.82,
      rotSpeed: 0.12,
      breathAmp: 0.012,
      breathFreq: 0.6,
      linkAlpha: 0.25,
      coreGlow: 0.20,
      flattenY: 0.96
    },
    alert: {
      primary: [238, 174, 82],
      secondary: [244, 118, 114],
      ring: [238, 162, 78],
      radiusScale: 0.98,
      rotSpeed: 0.54,
      breathAmp: 0.045,
      breathFreq: 2.5,
      linkAlpha: 0.29,
      coreGlow: 0.44,
      flattenY: 1.0
    },
    isolated: {
      primary: [104, 112, 128],
      secondary: [134, 142, 158],
      ring: [96, 104, 120],
      radiusScale: 0.58,
      rotSpeed: 0.04,
      breathAmp: 0.005,
      breathFreq: 0.4,
      linkAlpha: 0.06,
      coreGlow: 0.10,
      flattenY: 0.36
    }
  };

  // Pre-rendered offscreen radial glow sprite cache (replaces per-particle createRadialGradient)
  var spriteCache = {};
  function getGlowSprite(r, g, b) {
    var key = (r >> 3) + "_" + (g >> 3) + "_" + (b >> 3);
    if (spriteCache[key]) return spriteCache[key];
    var cv = document.createElement("canvas");
    cv.width = 32;
    cv.height = 32;
    var cx = cv.getContext("2d");
    var grad = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",1)");
    grad.addColorStop(0.32, "rgba(" + r + "," + g + "," + b + ",0.42)");
    grad.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 32, 32);
    if (Object.keys(spriteCache).length > 32) {
      spriteCache = {};
    }
    spriteCache[key] = cv;
    return cv;
  }

  function buildFibonacciSphere(count) {
    var nodes = [];
    var goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < count; i++) {
      var t = i / (count - 1);
      var y = 1 - t * 2;
      var r = Math.sqrt(Math.max(0, 1 - y * y));
      var theta = goldenAngle * i;
      var shell = (i % 5 === 0) ? (0.55 + (i % 7) * 0.03) : (0.92 + ((i * 17) % 11) * 0.012);
      nodes.push({
        bx: Math.cos(theta) * r * shell,
        by: y * shell,
        bz: Math.sin(theta) * r * shell,
        phase: (i * 1.37) % (Math.PI * 2),
        size: (i % 9 === 0) ? 2.4 : ((i % 3 === 0) ? 1.7 : 1.2),
        warmMix: ((i * 29) % 100) / 100,
        jx: Math.sin(i * 7.13),
        jy: Math.cos(i * 5.71),
        jz: Math.sin(i * 3.97)
      });
    }
    return nodes;
  }

  function buildSphereEdges(nodes) {
    var edges = [];
    for (var i = 0; i < nodes.length; i++) {
      var linked = 0;
      for (var j = i + 1; j < nodes.length && linked < 3; j++) {
        var dx = nodes[i].bx - nodes[j].bx;
        var dy = nodes[i].by - nodes[j].by;
        var dz = nodes[i].bz - nodes[j].bz;
        var distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > 0.035 && distSq < 0.23) {
          edges.push([i, j, (i + j) * 0.41]);
          linked++;
        }
      }
    }
    return edges;
  }

  function seeded(i) {
    var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function initStarfieldFX() {
    var bgPhoto = document.getElementById("cinema-bg-photo");
    var introCanvas = document.getElementById("intro-fx-canvas");
    var sphereCanvas = document.getElementById("starfield-canvas");
    var canvasStage = document.getElementById("canvas-stage");
    var orbBackdrop = document.getElementById("orb-focus-backdrop");
    var orbPortal = document.getElementById("orb-focus-portal");
    var orbHud = document.getElementById("orb-focus-hud");
    var btnCloseFocus = document.getElementById("btn-close-focus");
    var bridgeCanvas = document.getElementById("bridge-fx-canvas");
    var stageEl = document.getElementById("companion-stage");
    var tierBadgeScene = document.getElementById("fx-tier-badge");
    var tierBadgeConsole = document.getElementById("console-fx-tier");

    if (!sphereCanvas || !stageEl) return;

    var stagePlaceholder = document.createElement("div");
    stagePlaceholder.className = "canvas-stage-placeholder";

    var router = window.XingtuRouter;
    var route = router ? router.parseRoute(window.location.hash, window.location.search) : { fxDisabled: false };
    var prefersReduced = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
    var fxDisabled = !!route.fxDisabled;

    var currentTier = router
      ? router.resolveTier({ avgFrameMs: 0, prefersReducedMotion: prefersReduced, fxDisabled: fxDisabled })
      : (fxDisabled || prefersReduced ? "T3" : "T1");

    function applyTier(tier, avgMs) {
      currentTier = tier;
      window.__XINGTU_FX_TIER__ = tier;
      if (typeof avgMs === "number") {
        window.__XINGTU_FX_AVG_MS__ = Math.round(avgMs * 10) / 10;
      }
      document.body.setAttribute("data-fx-tier", tier);
      var label = "FX \u00b7 " + tier;
      if (tierBadgeScene) tierBadgeScene.textContent = label;
      if (tierBadgeConsole) tierBadgeConsole.textContent = label;
      resizeAll();
    }

    var sCtx = sphereCanvas.getContext("2d");
    var bCtx = bridgeCanvas ? bridgeCanvas.getContext("2d") : null;
    var iCtx = introCanvas ? introCanvas.getContext("2d") : null;

    var sphereNodes = buildFibonacciSphere(136);
    var sphereEdges = buildSphereEdges(sphereNodes);
    var projected = new Array(sphereNodes.length);

    // Sparse ambient winter snow capped at 52 particles (<= 60 hard constraint!)
    var snowParticles = [];
    for (var p = 0; p < 52; p++) {
      var isFg = p % 4 === 0;
      snowParticles.push({
        nx: seeded(p * 3 + 1),
        ny: seeded(p * 3 + 2),
        fallSpeed: isFg ? (26 + seeded(p * 5) * 18) : (12 + seeded(p * 7) * 14),
        swayAmp: isFg ? (16 + seeded(p * 11) * 14) : (7 + seeded(p * 13) * 8),
        swayPhase: seeded(p * 17) * Math.PI * 2,
        radius: isFg ? (2.1 + seeded(p * 19) * 1.6) : (0.9 + seeded(p * 23) * 0.9),
        alpha: isFg ? (0.34 + seeded(p * 29) * 0.24) : (0.30 + seeded(p * 31) * 0.32),
        isFg: isFg,
        spiralDir: (p % 2 === 0 ? 1 : -1) * (0.9 + seeded(p * 37) * 0.5)
      });
    }

    var sWidth = 320, sHeight = 256;
    var bWidth = window.innerWidth, bHeight = window.innerHeight;
    var iWidth = window.innerWidth, iHeight = window.innerHeight;
    var bridgeDirty = false;
    var diveBurstTimer = -1;
    var rafId = null;
    var paused = false;

    function getDpr() {
      return currentTier === "T1" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1.0;
    }

    function resizeAll() {
      var dpr = getDpr();
      var rect = canvasStage.getBoundingClientRect();
      sWidth = Math.max(220, Math.round(rect.width || 320));
      sHeight = Math.max(200, Math.round(rect.height || 256));
      sphereCanvas.width = Math.round(sWidth * dpr);
      sphereCanvas.height = Math.round(sHeight * dpr);
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bWidth = window.innerWidth;
      bHeight = window.innerHeight;
      if (bridgeCanvas && bCtx) {
        bridgeCanvas.width = Math.round(bWidth * dpr);
        bridgeCanvas.height = Math.round(bHeight * dpr);
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (introCanvas && iCtx) {
        iWidth = window.innerWidth;
        iHeight = window.innerHeight;
        introCanvas.width = Math.round(iWidth * dpr);
        introCanvas.height = Math.round(iHeight * dpr);
        iCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    // -----------------------------------------------------------------------
    // 1.6x Focus Inspection Modal
    // -----------------------------------------------------------------------
    var focusState = {
      open: false,
      dragging: false,
      lastX: 0,
      lastY: 0,
      userYaw: 0,
      userPitch: 0,
      velYaw: 0,
      velPitch: 0,
      zoom: 1.0,
      targetZoom: 1.0
    };

    function openOrbFocus() {
      if (!document.body.classList.contains("is-console-active") || focusState.open || !orbPortal || !canvasStage.parentNode) return;
      focusState.open = true;
      focusState.targetZoom = 1.15;
      canvasStage.parentNode.insertBefore(stagePlaceholder, canvasStage);
      orbPortal.appendChild(canvasStage);
      document.body.classList.add("is-orb-focused");
      if (orbBackdrop) orbBackdrop.hidden = false;
      orbPortal.hidden = false;
      if (orbHud) orbHud.hidden = false;
      window.requestAnimationFrame(resizeAll);
      window.setTimeout(resizeAll, 360);
      if (currentTier === "T3") drawSphereFrame(0, 0.016);
    }

    function closeOrbFocus() {
      if (!focusState.open) return;
      focusState.open = false;
      focusState.dragging = false;
      focusState.targetZoom = 1.0;
      if (stagePlaceholder.parentNode) {
        stagePlaceholder.parentNode.insertBefore(canvasStage, stagePlaceholder);
        stagePlaceholder.parentNode.removeChild(stagePlaceholder);
      }
      document.body.classList.remove("is-orb-focused");
      if (orbBackdrop) orbBackdrop.hidden = true;
      if (orbPortal) orbPortal.hidden = true;
      if (orbHud) orbHud.hidden = true;
      window.requestAnimationFrame(resizeAll);
      window.setTimeout(resizeAll, 360);
      if (currentTier === "T3") drawSphereFrame(0, 0.016);
    }

    if (canvasStage) {
      canvasStage.addEventListener("click", function (ev) {
        if (ev.target.closest("#btn-close-focus")) return;
        if (!focusState.open) openOrbFocus();
      });
      canvasStage.addEventListener("pointerdown", function (ev) {
        if (!focusState.open || ev.target.closest("#btn-close-focus")) return;
        focusState.dragging = true;
        focusState.lastX = ev.clientX;
        focusState.lastY = ev.clientY;
        if (canvasStage.setPointerCapture) {
          try { canvasStage.setPointerCapture(ev.pointerId); } catch (_) {}
        }
      });
      canvasStage.addEventListener("pointermove", function (ev) {
        if (!focusState.open || !focusState.dragging) return;
        var dx = ev.clientX - focusState.lastX;
        var dy = ev.clientY - focusState.lastY;
        focusState.lastX = ev.clientX;
        focusState.lastY = ev.clientY;
        focusState.velYaw = dx * 0.0075;
        focusState.velPitch = dy * 0.0065;
        focusState.userYaw += focusState.velYaw;
        focusState.userPitch = clamp(focusState.userPitch + focusState.velPitch, -1.15, 1.15);
        if (currentTier === "T3") drawSphereFrame(0, 0.016);
      });
      var endDrag = function () { focusState.dragging = false; };
      canvasStage.addEventListener("pointerup", endDrag);
      canvasStage.addEventListener("pointercancel", endDrag);
      canvasStage.addEventListener(
        "wheel",
        function (ev) {
          if (!focusState.open) return;
          ev.preventDefault();
          focusState.targetZoom = clamp(focusState.targetZoom + (ev.deltaY > 0 ? -0.09 : 0.09), 0.72, 1.82);
          if (currentTier === "T3") {
            focusState.zoom = focusState.targetZoom;
            drawSphereFrame(0, 0.016);
          }
        },
        { passive: false }
      );
    }

    if (orbBackdrop) orbBackdrop.addEventListener("click", closeOrbFocus);
    if (btnCloseFocus) {
      btnCloseFocus.addEventListener("click", function (ev) {
        ev.stopPropagation();
        closeOrbFocus();
      });
    }

    window.addEventListener("keydown", function (ev) {
      if (focusState.open && ev.key === "Escape") {
        ev.preventDefault();
        closeOrbFocus();
      }
    });

    // -----------------------------------------------------------------------
    // Live Animation State & Mouse Parallax
    // -----------------------------------------------------------------------
    var spotlightCards = document.querySelectorAll(".spotlight-card");
    var live = {
      primary: STATE_PROFILES.calm.primary.slice(),
      secondary: STATE_PROFILES.calm.secondary.slice(),
      ring: STATE_PROFILES.calm.ring.slice(),
      radiusScale: 1.0,
      rotSpeed: 0.30,
      breathAmp: 0.025,
      breathFreq: 0.9,
      linkAlpha: 0.21,
      coreGlow: 0.32,
      flattenY: 1.0,
      staleDim: 1.0,
      yaw: 0.38,
      pitch: -0.18,
      targetNormX: 0,
      targetNormY: 0,
      normX: 0,
      normY: 0,
      tremor: 0,
      shockwaves: [],
      pulses: []
    };

    var pointerRaf = false;
    var lastCx = window.innerWidth * 0.5;
    var lastCy = window.innerHeight * 0.45;
    window.addEventListener(
      "pointermove",
      function (ev) {
        if (currentTier === "T3") return;
        lastCx = ev.clientX;
        lastCy = ev.clientY;
        live.targetNormX = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        live.targetNormY = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        if (!pointerRaf) {
          pointerRaf = true;
          window.requestAnimationFrame(function () {
            pointerRaf = false;
            if (currentTier !== "T1") return;
            for (var c = 0; c < spotlightCards.length; c++) {
              var card = spotlightCards[c];
              var r = card.getBoundingClientRect();
              card.style.setProperty("--spot-x", (lastCx - r.left).toFixed(1) + "px");
              card.style.setProperty("--spot-y", (lastCy - r.top).toFixed(1) + "px");
            }
          });
        }
      },
      { passive: true }
    );

    // DOF reactions on Act switch & Privacy toggle
    var telemetryTable = document.getElementById("telemetry-table");
    var bubbleMount = document.getElementById("bubble-mount");
    var btnPublic = document.getElementById("btn-mode-public");
    var btnPrivate = document.getElementById("btn-mode-private");

    function triggerTelemetryDof() {
      if (!telemetryTable || currentTier === "T3") return;
      telemetryTable.classList.remove("dof-refocus");
      void telemetryTable.offsetWidth;
      telemetryTable.classList.add("dof-refocus");
    }

    function triggerPrivacySweep() {
      if (!bubbleMount || currentTier === "T3") return;
      bubbleMount.classList.remove("privacy-blur-sweep");
      void bubbleMount.offsetWidth;
      bubbleMount.classList.add("privacy-blur-sweep");
    }

    if (btnPublic) btnPublic.addEventListener("click", triggerPrivacySweep);
    if (btnPrivate) btnPrivate.addEventListener("click", triggerPrivacySweep);

    // Verdict pulse bridge
    function triggerSphereShockwave(colorRgb, isAlert) {
      if (currentTier === "T3") return;
      live.shockwaves.push({ t: 0, duration: isAlert ? 0.95 : 0.85, rgb: colorRgb.slice(), maxRadiusFactor: isAlert ? 1.44 : 1.24 });
      live.tremor = isAlert ? 1.0 : 0.4;
    }

    function spawnGateBridgePulse(sourceEl, verdictText) {
      var activeChar = document.body.getAttribute("data-active-char") || "xingtu";
      if (!document.body.classList.contains("is-console-active") || activeChar !== "xingtu") return;

      var isRejected = verdictText.indexOf("REJECTED") !== -1 || verdictText.indexOf("BLOCKED") !== -1 || verdictText.indexOf("HIDDEN") !== -1;
      var isAdmitted = verdictText.indexOf("ADMITTED") !== -1;

      triggerTelemetryDof();
      if (currentTier === "T3") {
        drawSphereFrame(0, 0.016);
        return;
      }

      if (isRejected) triggerSphereShockwave([248, 113, 113], true);
      else if (isAdmitted) triggerSphereShockwave([176, 216, 248], false);
      else triggerSphereShockwave([203, 213, 225], false);

      if (!bridgeCanvas || !bCtx) return;
      var gateBadge = document.getElementById("gate-badge");
      var axesBox = document.getElementById("axes-container");
      if (!gateBadge) return;
      var srcRect = (sourceEl || gateBadge).getBoundingClientRect();
      var gateRect = gateBadge.getBoundingClientRect();
      var orbRect = sphereCanvas.getBoundingClientRect();
      var axesRect = axesBox ? axesBox.getBoundingClientRect() : gateRect;

      var sparks = [];
      if (isRejected) {
        for (var s = 0; s < 12; s++) {
          var ang = Math.PI * 0.55 + (s / 11) * Math.PI * 0.9;
          var spd = 66 + (s % 4) * 28;
          sparks.push({ vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd });
        }
      }

      live.pulses.push({
        t: 0,
        duration: isRejected ? 0.88 : 1.0,
        mode: isRejected ? "rejected" : (isAdmitted ? "admitted" : "noop"),
        start: { x: srcRect.left + srcRect.width * 0.6, y: srcRect.top + srcRect.height * 0.5 },
        gate: { x: gateRect.left + gateRect.width * 0.5, y: gateRect.top + gateRect.height * 0.5 },
        orb: { x: orbRect.left + orbRect.width * 0.5, y: orbRect.top + orbRect.height * 0.5 },
        axes: { x: axesRect.left + axesRect.width * 0.5, y: axesRect.top + axesRect.height * 0.38 },
        sparks: sparks
      });
      bridgeDirty = true;
    }

    var lastTriggerEl = null;
    document.addEventListener("click", function (ev) {
      var btn = ev.target.closest(".act-btn, #btn-next-act, .chip-btn, .btn-submit");
      if (btn) lastTriggerEl = btn;
    }, true);

    var gateBadgeEl = document.getElementById("gate-badge");
    var pulseQueued = false;
    if (gateBadgeEl && typeof MutationObserver !== "undefined") {
      new MutationObserver(function () {
        if (pulseQueued) return;
        pulseQueued = true;
        window.requestAnimationFrame(function () {
          pulseQueued = false;
          var verdict = gateBadgeEl.textContent.trim();
          if (verdict && verdict !== "IDLE / READY") {
            spawnGateBridgePulse(lastTriggerEl, verdict);
          }
          lastTriggerEl = null;
        });
      }).observe(gateBadgeEl, { childList: true, characterData: true, subtree: true, attributes: true });
    }

    ["val-trust", "val-closeness", "val-commitment", "val-conflict"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || typeof MutationObserver === "undefined") return;
      var prev = el.textContent;
      new MutationObserver(function () {
        if (el.textContent !== prev) {
          prev = el.textContent;
          if (currentTier !== "T3") {
            el.classList.remove("score-pop");
            void el.offsetWidth;
            el.classList.add("score-pop");
          }
        }
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });

    // Collapsible Custom Probe Drawer (default collapsed)
    var probeToggle = document.getElementById("btn-probe-drawer");
    var probeShell = document.getElementById("probe-drawer-shell");
    if (probeToggle && probeShell) {
      probeToggle.addEventListener("click", function () {
        var next = probeToggle.getAttribute("aria-expanded") !== "true";
        probeToggle.setAttribute("aria-expanded", String(next));
        probeShell.classList.toggle("is-open", next);
      });
    }

    // Collapsible JSON Drawer
    var drawerToggle = document.getElementById("btn-json-drawer");
    var drawerShell = document.getElementById("json-drawer-shell");
    if (drawerToggle && drawerShell) {
      drawerToggle.addEventListener("click", function () {
        var next = drawerToggle.getAttribute("aria-expanded") !== "true";
        drawerToggle.setAttribute("aria-expanded", String(next));
        drawerShell.classList.toggle("is-open", next);
      });
    }

    // -----------------------------------------------------------------------
    // Render Surface Scene Sparse Winter Snow & Dive Burst (<= 52 particles)
    // -----------------------------------------------------------------------
    function drawSceneSnow(timeS, dt) {
      if (!introCanvas || !iCtx) return;
      iCtx.clearRect(0, 0, iWidth, iHeight);
      if (currentTier === "T3") return;

      var count = currentTier === "T2" ? 24 : snowParticles.length;
      var cx = iWidth * 0.5;
      var cy = iHeight * 0.45;
      var burstActive = diveBurstTimer >= 0;
      var bt = burstActive ? diveBurstTimer : 0;
      if (burstActive) {
        diveBurstTimer += dt;
        if (diveBurstTimer > 0.36) diveBurstTimer = -1;
      }

      var spriteIce = getGlowSprite(216, 232, 248);
      for (var i = 0; i < count; i++) {
        var pt = snowParticles[i];
        var x = pt.nx * iWidth + Math.sin(timeS * 0.45 + pt.swayPhase) * pt.swayAmp;
        var y = ((pt.ny * iHeight + timeS * pt.fallSpeed) % iHeight);
        var alpha = pt.alpha;

        if (burstActive) {
          var u = clamp(bt / 0.34, 0, 1);
          var dx = x - cx;
          var dy = y - cy;
          var dist = Math.sqrt(dx * dx + dy * dy);
          var ang = Math.atan2(dy, dx) + pt.spiralDir * u * 1.4;
          var rad = u < 0.55 ? dist * (1 - (u / 0.55) * 0.85) : dist * (0.15 + ((u - 0.55) / 0.45) * 1.25);
          x = cx + Math.cos(ang) * rad;
          y = cy + Math.sin(ang) * rad;
          alpha = clamp(pt.alpha + 0.35, 0, 0.9);
        }

        if (currentTier === "T1" && pt.isFg) {
          var sz = pt.radius * 5.2;
          iCtx.globalAlpha = alpha * 0.8;
          iCtx.drawImage(spriteIce, x - sz * 0.5, y - sz * 0.5, sz, sz);
          iCtx.globalAlpha = 1;
        } else {
          iCtx.fillStyle = "rgba(226,238,252," + alpha.toFixed(3) + ")";
          iCtx.beginPath();
          iCtx.arc(x, y, pt.radius, 0, Math.PI * 2);
          iCtx.fill();
        }
      }

      if (burstActive) {
        var su = clamp(bt / 0.34, 0, 1);
        iCtx.beginPath();
        iCtx.arc(cx, cy, 24 + su * Math.min(iWidth, iHeight) * 0.38, 0, Math.PI * 2);
        iCtx.strokeStyle = "rgba(220,236,252," + ((1 - su) * 0.65).toFixed(3) + ")";
        iCtx.lineWidth = 1.6;
        iCtx.stroke();
      }
    }

    // -----------------------------------------------------------------------
    // 3D Star-Map Sphere Renderer (Offscreen Glow Sprites; Zero Per-Node Grad)
    // -----------------------------------------------------------------------
    function drawOrbitalRing(ctx, cx, cy, radius, tiltX, tiltZ, colorRgb, alpha, frontHalf, phase) {
      var steps = currentTier === "T2" ? 48 : 72;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltZ);
      ctx.beginPath();
      var started = false;
      for (var s = 0; s <= steps; s++) {
        var a = (s / steps) * Math.PI * 2 + phase;
        var z = Math.sin(a) * Math.sin(tiltX);
        if ((z >= 0) !== frontHalf) {
          started = false;
          continue;
        }
        var x = Math.cos(a) * radius;
        var y = Math.sin(a) * radius * Math.cos(tiltX);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else { ctx.lineTo(x, y); }
      }
      ctx.strokeStyle = rgbStr(colorRgb, alpha);
      ctx.lineWidth = frontHalf ? 1.15 : 0.8;
      ctx.stroke();
      ctx.restore();
    }

    function drawSphereFrame(timeS, dt) {
      var expr = stageEl.getAttribute("data-expression") || "calm";
      var intensity = stageEl.getAttribute("data-intensity") || "low";
      var isStale = stageEl.getAttribute("data-link") === "stale";
      var target = STATE_PROFILES[expr] || STATE_PROFILES.calm;
      var intensityMult = intensity === "high" ? 1.42 : (intensity === "mid" ? 1.14 : 0.92);

      if (currentTier === "T3") {
        live.primary = target.primary.slice();
        live.secondary = target.secondary.slice();
        live.ring = target.ring.slice();
        live.radiusScale = target.radiusScale;
        live.linkAlpha = target.linkAlpha;
        live.coreGlow = target.coreGlow;
        live.flattenY = target.flattenY;
        live.staleDim = isStale ? 0.42 : 1.0;
      } else {
        lerpRgb(live.primary, target.primary, 4.2, dt);
        lerpRgb(live.secondary, target.secondary, 4.2, dt);
        lerpRgb(live.ring, target.ring, 4.2, dt);
        live.radiusScale = EXP_EASE(live.radiusScale, target.radiusScale, 4.0, dt);
        live.rotSpeed = EXP_EASE(live.rotSpeed, target.rotSpeed * intensityMult * (isStale ? 0.25 : 1), 3.6, dt);
        live.breathAmp = EXP_EASE(live.breathAmp, target.breathAmp, 3.8, dt);
        live.breathFreq = EXP_EASE(live.breathFreq, target.breathFreq, 3.5, dt);
        live.linkAlpha = EXP_EASE(live.linkAlpha, target.linkAlpha, 4.0, dt);
        live.coreGlow = EXP_EASE(live.coreGlow, target.coreGlow, 4.0, dt);
        live.flattenY = EXP_EASE(live.flattenY, target.flattenY, 3.8, dt);
        live.staleDim = EXP_EASE(live.staleDim, isStale ? 0.42 : 1.0, 4.5, dt);
        live.tremor = Math.max(0, live.tremor - dt * 1.2);
        focusState.zoom = EXP_EASE(focusState.zoom, focusState.targetZoom, 7.5, dt);
        if (!focusState.dragging) {
          focusState.velYaw *= Math.exp(-4.5 * dt);
          focusState.velPitch *= Math.exp(-4.5 * dt);
          focusState.userYaw += focusState.velYaw;
          focusState.userPitch = clamp(focusState.userPitch + focusState.velPitch, -1.15, 1.15);
          live.yaw += live.rotSpeed * dt;
        }
      }

      var cx = sWidth * 0.5;
      var cy = sHeight * 0.5;
      var baseR = Math.min(sWidth, sHeight) * 0.345 * focusState.zoom;
      var breath = currentTier === "T3" ? 1 : (1 + Math.sin(timeS * live.breathFreq) * live.breathAmp);
      var sphereR = baseR * live.radiusScale * breath;
      var fov = Math.max(220, baseR * 3.2);

      sCtx.clearRect(0, 0, sWidth, sHeight);

      // Core atmospheric aura via pre-rendered offscreen sprite
      var spritePrimary = getGlowSprite(Math.round(live.primary[0]), Math.round(live.primary[1]), Math.round(live.primary[2]));
      var spriteSecondary = getGlowSprite(Math.round(live.secondary[0]), Math.round(live.secondary[1]), Math.round(live.secondary[2]));
      var auraSize = sphereR * 3.1;
      sCtx.globalAlpha = clamp(live.coreGlow * 0.52 * live.staleDim, 0, 1);
      sCtx.drawImage(spritePrimary, cx - auraSize * 0.5, cy - auraSize * 0.5, auraSize, auraSize);
      sCtx.globalAlpha = 1;

      var ringPhase = timeS * live.rotSpeed * 0.65;
      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.24, 1.12, -0.34, live.ring, 0.18 * live.staleDim, false, ringPhase);

      var yaw = live.yaw + focusState.userYaw + (focusState.open || currentTier === "T3" ? 0 : live.normX * 0.24);
      var pitch = clamp(live.pitch + focusState.userPitch + (focusState.open || currentTier === "T3" ? 0 : live.normY * 0.18), -1.3, 1.3);
      var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      var tremorAmp = currentTier === "T3" ? 0 : (live.tremor * live.tremor * 0.06);

      var stride = currentTier === "T2" ? 2 : 1;
      for (var i = 0; i < sphereNodes.length; i++) {
        var n = sphereNodes[i];
        var jitter = tremorAmp > 0 ? Math.sin(timeS * 44 + n.phase * 5) * tremorAmp : 0;
        var nx = n.bx + n.jx * jitter;
        var ny = n.by * live.flattenY + n.jy * jitter;
        var nz = n.bz + n.jz * jitter;
        var x1 = nx * cosY - nz * sinY;
        var z1 = nx * sinY + nz * cosY;
        var y2 = ny * cosP - z1 * sinP;
        var z2 = ny * sinP + z1 * cosP;
        var scale = fov / (fov - z2 * sphereR * 0.76);
        projected[i] = { x: cx + x1 * sphereR * scale, y: cy + y2 * sphereR * scale, z: z2, scale: scale, node: n };
      }

      if (live.linkAlpha > 0.015) {
        sCtx.lineWidth = focusState.open ? 0.95 : 0.75;
        for (var e = 0; e < sphereEdges.length; e += stride) {
          var edge = sphereEdges[e];
          var pa = projected[edge[0]];
          var pb = projected[edge[1]];
          var avgZ = (pa.z + pb.z) * 0.5;
          if (avgZ < -0.55) continue;
          var alpha = live.linkAlpha * Math.max(0.08, (avgZ + 1) * 0.52) * live.staleDim;
          sCtx.beginPath();
          sCtx.moveTo(pa.x, pa.y);
          sCtx.lineTo(pb.x, pb.y);
          sCtx.strokeStyle = rgbStr(live.primary, alpha);
          sCtx.stroke();
        }
      }

      var sizeBoost = focusState.open ? 1.24 : 1.0;
      for (var k = 0; k < sphereNodes.length; k += stride) {
        var p = projected[k];
        var nd = p.node;
        var depthNorm = clamp((p.z + 1.15) / 2.1, 0.14, 1);
        var ptAlpha = depthNorm * live.staleDim;
        var ptRadius = nd.size * sizeBoost * p.scale * (0.72 + depthNorm * 0.45);
        var useSec = nd.warmMix > 0.62;
        if (currentTier === "T1" && depthNorm > 0.62 && nd.size > 1.6) {
          var hs = ptRadius * 6.5;
          sCtx.globalAlpha = ptAlpha * 0.55;
          sCtx.drawImage(useSec ? spriteSecondary : spritePrimary, p.x - hs * 0.5, p.y - hs * 0.5, hs, hs);
          sCtx.globalAlpha = 1;
        }
        sCtx.fillStyle = rgbStr(useSec ? live.secondary : live.primary, ptAlpha);
        sCtx.beginPath();
        sCtx.arc(p.x, p.y, ptRadius, 0, Math.PI * 2);
        sCtx.fill();
      }

      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.24, 1.12, -0.34, live.ring, 0.36 * live.staleDim, true, ringPhase);

      for (var w = live.shockwaves.length - 1; w >= 0; w--) {
        var sw = live.shockwaves[w];
        sw.t += dt;
        var wu = sw.t / sw.duration;
        if (wu >= 1) { live.shockwaves.splice(w, 1); continue; }
        var ease = 1 - Math.pow(1 - wu, 3);
        sCtx.beginPath();
        sCtx.arc(cx, cy, sphereR * (0.18 + ease * sw.maxRadiusFactor), 0, Math.PI * 2);
        sCtx.strokeStyle = rgbStr(sw.rgb, (1 - wu) * 0.72);
        sCtx.lineWidth = 1.9 * (1 - wu * 0.5);
        sCtx.stroke();
      }
    }

    function quadPoint(p0, p1, p2, t) {
      var inv = 1 - t;
      return { x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x, y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y };
    }

    function drawCometSegment(ctx, p0, ctrl, p2, headT, tailLen, rgb, width) {
      var tStart = Math.max(0, headT - tailLen);
      var tEnd = Math.min(1, headT);
      if (tEnd <= tStart) return;
      for (var i = 0; i < 14; i++) {
        var f0 = tStart + ((tEnd - tStart) * i) / 14;
        var f1 = tStart + ((tEnd - tStart) * (i + 1)) / 14;
        var a = quadPoint(p0, ctrl, p2, f0);
        var b = quadPoint(p0, ctrl, p2, f1);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = rgbStr(rgb, ((i + 1) / 14) * 0.8);
        ctx.lineWidth = width * (0.35 + ((i + 1) / 14) * 0.75);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      var head = quadPoint(p0, ctrl, p2, tEnd);
      var sp = getGlowSprite(rgb[0], rgb[1], rgb[2]);
      ctx.drawImage(sp, head.x - 13, head.y - 13, 26, 26);
    }

    function renderBridgePulses(dt) {
      if (!bridgeCanvas || !bCtx) return;
      if (live.pulses.length === 0) {
        if (bridgeDirty) {
          bCtx.clearRect(0, 0, bWidth, bHeight);
          bridgeDirty = false;
        }
        return;
      }
      bCtx.clearRect(0, 0, bWidth, bHeight);
      for (var p = live.pulses.length - 1; p >= 0; p--) {
        var pulse = live.pulses[p];
        pulse.t += dt;
        var u = pulse.t / pulse.duration;
        if (u >= 1) { live.pulses.splice(p, 1); continue; }
        var ctrlIn = { x: (pulse.start.x + pulse.gate.x) * 0.5, y: Math.min(pulse.start.y, pulse.gate.y) - 34 };
        if (pulse.mode === "rejected") {
          var impactU = 0.34;
          if (u <= impactU + 0.08) drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, Math.min(1, u / impactU), 0.36, [248, 136, 120], 2.3);
          if (u >= impactU) {
            var su = (u - impactU) / (1 - impactU);
            var easeOut = 1 - Math.pow(1 - su, 3);
            var fade = Math.max(0, 1 - su);
            bCtx.save();
            bCtx.translate(pulse.gate.x, pulse.gate.y);
            bCtx.beginPath();
            bCtx.arc(0, 0, 24 + easeOut * 22, Math.PI * 0.58, Math.PI * 1.42);
            bCtx.strokeStyle = rgbStr([248, 113, 113], fade * 0.9);
            bCtx.lineWidth = 2.4;
            bCtx.stroke();
            bCtx.restore();
          }
        } else if (pulse.mode === "admitted") {
          var gatePassU = 0.30;
          if (u <= gatePassU + 0.14) drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, Math.min(1, u / gatePassU), 0.38, [176, 218, 250], 2.4);
          if (u >= gatePassU) {
            var au = (u - gatePassU) / (1 - gatePassU);
            drawCometSegment(bCtx, pulse.gate, { x: (pulse.gate.x + pulse.orb.x) * 0.5, y: Math.min(pulse.gate.y, pulse.orb.y) - 46 }, pulse.orb, Math.min(1.22, au * 1.22), 0.34, [176, 218, 250], 2.6);
            drawCometSegment(bCtx, pulse.gate, { x: pulse.gate.x - 40, y: (pulse.gate.y + pulse.axes.y) * 0.5 }, pulse.axes, Math.min(1.25, au * 1.28), 0.32, [110, 231, 183], 2.0);
          }
        } else {
          drawCometSegment(bCtx, pulse.start, { x: (pulse.start.x + pulse.orb.x) * 0.5, y: Math.min(pulse.start.y, pulse.orb.y) - 30 }, pulse.orb, u * 1.18, 0.28, [203, 213, 225], 1.6);
        }
      }
    }

    // -----------------------------------------------------------------------
    // 30-Frame Adaptive Probe + Smart rAF Loop (Pauses on hidden & T3 static)
    // -----------------------------------------------------------------------
    var probe = { done: currentTier === "T3", count: 0, sumMs: 0, wallStart: 0 };
    var lastTs = performance.now();

    function scheduleNext() {
      if (paused || currentTier === "T3" || document.hidden) {
        rafId = null;
        return;
      }
      rafId = window.requestAnimationFrame(loop);
    }

    function loop(now) {
      var rawDtMs = Math.max(0.5, now - lastTs);
      var dt = Math.min(0.05, rawDtMs / 1000);
      lastTs = now;
      var timeS = now * 0.001;

      if (!probe.done) {
        // Skip first 3 cold-start compositor frames before accumulating 30-frame average
        if (probe.count < 3) {
          probe.count += 1;
          if (probe.count === 3) probe.wallStart = now;
        } else {
          probe.sumMs += rawDtMs;
          var measuredFrames = probe.count - 2;
          var wallElapsed = now - probe.wallStart;
          if (measuredFrames >= 30 || (measuredFrames >= 10 && wallElapsed > 900 && (probe.sumMs / measuredFrames) > 24)) {
            var avgMs = probe.sumMs / measuredFrames;
            probe.done = true;
            var decided = router
              ? router.resolveTier({ avgFrameMs: avgMs, prefersReducedMotion: prefersReduced, fxDisabled: fxDisabled })
              : (avgMs > 24 ? "T3" : (avgMs >= 16 ? "T2" : "T1"));
            applyTier(decided, avgMs);
            if (decided === "T3") {
              if (introCanvas && iCtx) iCtx.clearRect(0, 0, iWidth, iHeight);
              drawSphereFrame(timeS, 0.016);
              if (window.XingtuRoles && typeof window.XingtuRoles.redrawRings === "function") {
                window.XingtuRoles.redrawRings();
              }
              rafId = null;
              return;
            }
          }
          probe.count += 1;
        }
      }

      live.normX = EXP_EASE(live.normX, live.targetNormX, 5.2, dt);
      live.normY = EXP_EASE(live.normY, live.targetNormY, 5.2, dt);
      if (bgPhoto && currentTier === "T1") {
        bgPhoto.style.setProperty("--bg-px", (-live.normX * 14).toFixed(2) + "px");
        bgPhoto.style.setProperty("--bg-py", (-live.normY * 14).toFixed(2) + "px");
      }

      var inConsole = document.body.classList.contains("is-console-active");
      var activeChar = document.body.getAttribute("data-active-char") || "xingtu";

      if (!inConsole || diveBurstTimer >= 0) {
        drawSceneSnow(timeS, dt);
      } else if (introCanvas && iCtx && diveBurstTimer < 0) {
        iCtx.clearRect(0, 0, iWidth, iHeight);
      }

      if (inConsole && activeChar === "xingtu") {
        drawSphereFrame(timeS, dt);
      }

      renderBridgePulses(dt);
      scheduleNext();
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        paused = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        paused = false;
        lastTs = performance.now();
        if (currentTier !== "T3" && rafId === null) {
          scheduleNext();
        }
      }
    });

    window.addEventListener("resize", function () {
      resizeAll();
      if (currentTier === "T3") drawSphereFrame(0, 0.016);
    }, { passive: true });

    applyTier(currentTier, undefined);
    drawSphereFrame(0, 0.016);

    window.XingtuFX = {
      openOrbFocus: openOrbFocus,
      closeOrbFocus: closeOrbFocus,
      triggerDiveBurst: function () {
        if (currentTier !== "T3") {
          diveBurstTimer = 0;
        }
      },
      syncViewState: function (inConsole, charId) {
        resizeAll();
        if (inConsole && charId === "xingtu") {
          drawSphereFrame(performance.now() * 0.001, 0.016);
        }
      }
    };

    if (currentTier !== "T3") {
      scheduleNext();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStarfieldFX);
  } else {
    initStarfieldFX();
  }
})();
