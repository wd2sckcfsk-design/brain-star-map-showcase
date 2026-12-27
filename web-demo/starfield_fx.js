/*!
 * Brain Star Map (Xingtu) — 4K Intro Choreography, 60fps 3D Star-Map Sphere & DOF FX Engine
 * Zero external dependencies, offline file:// compatible, non-invasive to app.js contract core.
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

  function rgbStr(rgb, alpha) {
    return (
      "rgba(" +
      Math.round(rgb[0]) +
      "," +
      Math.round(rgb[1]) +
      "," +
      Math.round(rgb[2]) +
      "," +
      clamp(alpha, 0, 1).toFixed(3) +
      ")"
    );
  }

  function lerpRgb(cur, target, speed, dt) {
    cur[0] = EXP_EASE(cur[0], target[0], speed, dt);
    cur[1] = EXP_EASE(cur[1], target[1], speed, dt);
    cur[2] = EXP_EASE(cur[2], target[2], speed, dt);
  }

  // Authentic astronomical color temperatures (zero plastic neon purple/cyan)
  var STATE_PROFILES = {
    relaxed: {
      primary: [194, 212, 242],   // soft starlight silver-blue
      secondary: [242, 216, 164], // warm stellar gold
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
      primary: [182, 214, 246],   // crisp optical ice-silver
      secondary: [240, 245, 252], // pure white starlight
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
      primary: [142, 164, 190],   // cooled slate crystal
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
      primary: [238, 174, 82],    // optical amber
      secondary: [244, 118, 114], // crimson warning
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
      primary: [104, 112, 128],   // collapsed dark ring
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

  //Deterministic pseudo-random helper for repeatable snow & burst choreography
  function seeded(i) {
    var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function initShowcaseFX() {
    var bgPhoto = document.getElementById("cinema-bg-photo");
    var introStage = document.getElementById("intro-stage");
    var introCanvas = document.getElementById("intro-fx-canvas");
    var introHero = document.getElementById("intro-hero-overlay");
    var btnSkipIntro = document.getElementById("btn-skip-intro");
    var btnEnterConsole = document.getElementById("btn-enter-console");
    var btnReplayIntro = document.getElementById("btn-replay-intro");

    var sphereCanvas = document.getElementById("starfield-canvas");
    var canvasStage = document.getElementById("canvas-stage");
    var orbBackdrop = document.getElementById("orb-focus-backdrop");
    var orbPortal = document.getElementById("orb-focus-portal");
    var orbHud = document.getElementById("orb-focus-hud");
    var btnCloseFocus = document.getElementById("btn-close-focus");
    var bridgeCanvas = document.getElementById("bridge-fx-canvas");
    var stageEl = document.getElementById("companion-stage");
    var stagePlaceholder = document.createElement("div");
    stagePlaceholder.className = "canvas-stage-placeholder";

    if (!sphereCanvas || !stageEl) return;

    var reduceMotion = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;
    var urlSkip = /[?&]skipIntro=1\b/i.test(window.location.search || "");

    var sCtx = sphereCanvas.getContext("2d");
    var bCtx = bridgeCanvas ? bridgeCanvas.getContext("2d") : null;
    var iCtx = introCanvas ? introCanvas.getContext("2d") : null;

    var sphereNodes = buildFibonacciSphere(136);
    var sphereEdges = buildSphereEdges(sphereNodes);
    var projected = new Array(sphereNodes.length);

    // Build 180 Intro particles (first 136 map 1:1 onto Fibonacci 3D Star-Map sphere nodes; 44 ambient bokeh snow)
    var introParticles = [];
    for (var p = 0; p < 180; p++) {
      var isBokeh = p >= 136;
      introParticles.push({
        nx: seeded(p * 3 + 1),
        ny: seeded(p * 3 + 2),
        fallSpeed: isBokeh ? (55 + seeded(p * 5) * 45) : (22 + seeded(p * 7) * 26),
        swayAmp: isBokeh ? (18 + seeded(p * 11) * 16) : (8 + seeded(p * 13) * 10),
        swayPhase: seeded(p * 17) * Math.PI * 2,
        radius: isBokeh ? (3.2 + seeded(p * 19) * 3.8) : (1.0 + seeded(p * 23) * 1.15),
        alpha: isBokeh ? (0.18 + seeded(p * 29) * 0.22) : (0.48 + seeded(p * 31) * 0.44),
        isBokeh: isBokeh,
        spiralDir: (p % 2 === 0 ? 1 : -1) * (0.8 + seeded(p * 37) * 0.6),
        burstOvershoot: 1.18 + seeded(p * 41) * 0.45,
        targetNode: p < 136 ? sphereNodes[p] : null
      });
    }

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var sWidth = 320, sHeight = 256;
    var bWidth = window.innerWidth, bHeight = window.innerHeight;
    var iWidth = window.innerWidth, iHeight = window.innerHeight;

    function resizeAll() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = canvasStage.getBoundingClientRect();
      sWidth = Math.max(220, Math.round(rect.width || 320));
      sHeight = Math.max(200, Math.round(rect.height || 256));
      sphereCanvas.width = sWidth * dpr;
      sphereCanvas.height = sHeight * dpr;
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bWidth = window.innerWidth;
      bHeight = window.innerHeight;
      if (bridgeCanvas && bCtx) {
        bridgeCanvas.width = bWidth * dpr;
        bridgeCanvas.height = bHeight * dpr;
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (introCanvas && iCtx) {
        iWidth = window.innerWidth;
        iHeight = window.innerHeight;
        introCanvas.width = iWidth * dpr;
        introCanvas.height = iHeight * dpr;
        iCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    // -----------------------------------------------------------------------
    // Intro <-> Console State Machine & 1.6x Focus Inspection Modal
    // -----------------------------------------------------------------------
    var introState = {
      active: !(reduceMotion || urlSkip),
      elapsed: 0,
      frozenTime: null,
      heroRevealed: false
    };

    var focusState = {
      open: false,
      dragging: false,
      moved: false,
      lastX: 0,
      lastY: 0,
      userYaw: 0,
      userPitch: 0,
      velYaw: 0,
      velPitch: 0,
      zoom: 1.0,
      targetZoom: 1.0
    };

    function enterConsole() {
      if (!introState.active && document.body.classList.contains("is-console-active")) return;
      introState.active = false;
      introState.frozenTime = null;
      document.body.classList.add("is-console-active");
      window.setTimeout(resizeAll, 60);
    }

    function replayIntro() {
      closeOrbFocus();
      introState.active = true;
      introState.elapsed = 0;
      introState.frozenTime = null;
      introState.heroRevealed = false;
      if (introHero) introHero.classList.remove("is-revealed");
      document.body.classList.remove("is-console-active");
      resizeAll();
    }

    function openOrbFocus() {
      if (introState.active || focusState.open || !orbPortal || !canvasStage.parentNode) return;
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
    }

    if (!introState.active) {
      document.body.classList.add("is-console-active");
    }

    if (btnSkipIntro) btnSkipIntro.addEventListener("click", enterConsole);
    if (btnEnterConsole) btnEnterConsole.addEventListener("click", enterConsole);
    if (btnReplayIntro) btnReplayIntro.addEventListener("click", replayIntro);

    window.addEventListener("keydown", function (ev) {
      if (introState.active && (ev.key === "Escape" || ev.key === "Enter")) {
        ev.preventDefault();
        enterConsole();
      } else if (focusState.open && ev.key === "Escape") {
        ev.preventDefault();
        closeOrbFocus();
      }
    });

    window.addEventListener(
      "wheel",
      function (ev) {
        if (introState.active && ev.deltaY > 18) {
          enterConsole();
        }
      },
      { passive: true }
    );

    // 1.6x Focus Inspection interaction (click to open, drag to rotate, wheel to zoom)
    if (canvasStage) {
      canvasStage.addEventListener("click", function (ev) {
        if (ev.target.closest("#btn-close-focus")) return;
        if (!focusState.open) {
          openOrbFocus();
        }
      });

      canvasStage.addEventListener("pointerdown", function (ev) {
        if (!focusState.open || ev.target.closest("#btn-close-focus")) return;
        focusState.dragging = true;
        focusState.moved = false;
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
        if (Math.abs(dx) + Math.abs(dy) > 2) focusState.moved = true;
        focusState.velYaw = dx * 0.0075;
        focusState.velPitch = dy * 0.0065;
        focusState.userYaw += focusState.velYaw;
        focusState.userPitch = clamp(focusState.userPitch + focusState.velPitch, -1.15, 1.15);
      });

      var endDrag = function () { focusState.dragging = false; };
      canvasStage.addEventListener("pointerup", endDrag);
      canvasStage.addEventListener("pointercancel", endDrag);

      canvasStage.addEventListener(
        "wheel",
        function (ev) {
          if (!focusState.open) return;
          ev.preventDefault();
          var delta = ev.deltaY > 0 ? -0.09 : 0.09;
          focusState.targetZoom = clamp(focusState.targetZoom + delta, 0.72, 1.82);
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

    resizeAll();
    window.addEventListener("resize", resizeAll, { passive: true });

    // -----------------------------------------------------------------------
    // Mouse Parallax (±14px on 4K Observatory Photo) & Card Radial Spotlight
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
      bgPx: 0,
      bgPy: 0,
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
        lastCx = ev.clientX;
        lastCy = ev.clientY;
        live.targetNormX = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        live.targetNormY = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;

        if (!pointerRaf) {
          pointerRaf = true;
          window.requestAnimationFrame(function () {
            pointerRaf = false;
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

    // -----------------------------------------------------------------------
    // DOF Micro-Focus Reactions on Act Switch & Private -> Public Sweep
    // -----------------------------------------------------------------------
    var telemetryTable = document.getElementById("telemetry-table");
    var bubbleMount = document.getElementById("bubble-mount");
    var btnPublic = document.getElementById("btn-mode-public");
    var btnPrivate = document.getElementById("btn-mode-private");

    function triggerTelemetryDof() {
      if (!telemetryTable || reduceMotion) return;
      telemetryTable.classList.remove("dof-refocus");
      void telemetryTable.offsetWidth;
      telemetryTable.classList.add("dof-refocus");
    }

    function triggerPrivacyBlurSweep() {
      if (!bubbleMount || reduceMotion) return;
      bubbleMount.classList.remove("privacy-blur-sweep");
      void bubbleMount.offsetWidth;
      bubbleMount.classList.add("privacy-blur-sweep");
    }

    if (btnPublic) btnPublic.addEventListener("click", triggerPrivacyBlurSweep);
    if (btnPrivate) btnPrivate.addEventListener("click", triggerPrivacyBlurSweep);

    // -----------------------------------------------------------------------
    // Sphere Shockwaves & Cross-Pane Gate Interception Pulses
    // -----------------------------------------------------------------------
    function triggerSphereShockwave(colorRgb, isAlert) {
      if (reduceMotion) return;
      live.shockwaves.push({
        t: 0,
        duration: isAlert ? 1.0 : 0.88,
        rgb: colorRgb.slice(),
        maxRadiusFactor: isAlert ? 1.45 : 1.24
      });
      live.tremor = isAlert ? 1.0 : 0.42;
    }

    function spawnGateBridgePulse(sourceEl, verdictText) {
      var isRejected =
        verdictText.indexOf("REJECTED") !== -1 ||
        verdictText.indexOf("BLOCKED") !== -1 ||
        verdictText.indexOf("HIDDEN") !== -1;
      var isAdmitted = verdictText.indexOf("ADMITTED") !== -1;

      triggerTelemetryDof();
      if (isRejected) {
        triggerSphereShockwave([248, 113, 113], true);
      } else if (isAdmitted) {
        triggerSphereShockwave([176, 216, 248], false);
      } else {
        triggerSphereShockwave([203, 213, 225], false);
      }

      if (!bridgeCanvas || !bCtx || reduceMotion || introState.active) return;

      var gateBadge = document.getElementById("gate-badge");
      var axesBox = document.getElementById("axes-container");
      if (!gateBadge) return;

      var srcRect = (sourceEl || gateBadge).getBoundingClientRect();
      var gateRect = gateBadge.getBoundingClientRect();
      var orbRect = sphereCanvas.getBoundingClientRect();
      var axesRect = axesBox ? axesBox.getBoundingClientRect() : gateRect;

      var sparks = [];
      if (isRejected) {
        for (var s = 0; s < 14; s++) {
          var ang = Math.PI * 0.55 + (s / 13) * Math.PI * 0.9;
          var spd = 68 + (s % 4) * 30;
          sparks.push({ vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd });
        }
      }

      live.pulses.push({
        t: 0,
        duration: isRejected ? 0.9 : 1.02,
        mode: isRejected ? "rejected" : (isAdmitted ? "admitted" : "noop"),
        start: { x: srcRect.left + srcRect.width * 0.6, y: srcRect.top + srcRect.height * 0.5 },
        gate: { x: gateRect.left + gateRect.width * 0.5, y: gateRect.top + gateRect.height * 0.5 },
        orb: { x: orbRect.left + orbRect.width * 0.5, y: orbRect.top + orbRect.height * 0.5 },
        axes: { x: axesRect.left + axesRect.width * 0.5, y: axesRect.top + axesRect.height * 0.38 },
        sparks: sparks
      });
    }

    var lastTriggerEl = null;
    document.addEventListener(
      "click",
      function (ev) {
        var btn = ev.target.closest(".act-btn, #btn-next-act, .chip-btn, .btn-submit");
        if (btn) lastTriggerEl = btn;
      },
      true
    );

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
          el.classList.remove("score-pop");
          void el.offsetWidth;
          el.classList.add("score-pop");
        }
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });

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
    // 4K Intro Canvas Renderer: 0.0-0.8s Snow -> 0.8-1.4s Vortex -> 1.4-1.8s Burst
    // -----------------------------------------------------------------------
    var introProj = new Array(136);

    function renderIntroStage(t) {
      if (!introCanvas || !iCtx) return;
      iCtx.clearRect(0, 0, iWidth, iHeight);

      var cx = iWidth * 0.5 + live.normX * 16;
      var cy = iHeight * 0.39 + live.normY * 12;
      var sphereR = Math.min(iWidth, iHeight) * 0.215;
      var fov = sphereR * 3.4;

      // Trigger Hero Typography Reveal at t >= 1.44s
      var shouldReveal = t >= 1.44;
      if (shouldReveal !== introState.heroRevealed) {
        introState.heroRevealed = shouldReveal;
        if (introHero) introHero.classList.toggle("is-revealed", shouldReveal);
      }

      // Pre-project 3D Star-Map target positions for t >= 1.2s
      var introYaw = 0.4 + Math.max(0, t - 1.4) * 0.24 + live.normX * 0.22;
      var introPitch = -0.18 + live.normY * 0.16;
      var cosY = Math.cos(introYaw), sinY = Math.sin(introYaw);
      var cosP = Math.cos(introPitch), sinP = Math.sin(introPitch);

      for (var nIdx = 0; nIdx < 136; nIdx++) {
        var nd = sphereNodes[nIdx];
        var x1 = nd.bx * cosY - nd.bz * sinY;
        var z1 = nd.bx * sinY + nd.bz * cosY;
        var y2 = nd.by * cosP - z1 * sinP;
        var z2 = nd.by * sinP + z1 * cosP;
        var sc = fov / (fov - z2 * sphereR * 0.76);
        introProj[nIdx] = {
          x: cx + x1 * sphereR * sc,
          y: cy + y2 * sphereR * sc,
          z: z2,
          scale: sc,
          node: nd
        };
      }

      // Singularity core glow during collapse & burst (0.82s .. 2.2s)
      if (t >= 0.80) {
        var coreIntensity = 0;
        var coreRad = sphereR * 0.45;
        if (t < 1.40) {
          var cu = (t - 0.80) / 0.60;
          coreIntensity = cu * cu * 0.92;
          coreRad = sphereR * (0.15 + (1 - cu) * 0.35 + Math.sin(cu * 18) * 0.03);
        } else {
          var bu = clamp((t - 1.40) / 0.75, 0, 1);
          coreIntensity = 0.95 * (1 - bu * 0.72);
          coreRad = sphereR * (0.35 + bu * 1.15);
        }
        var cg = iCtx.createRadialGradient(cx, cy, 0, cx, cy, coreRad);
        cg.addColorStop(0, rgbStr([255, 255, 255], coreIntensity * 0.9));
        cg.addColorStop(0.26, rgbStr([188, 220, 250], coreIntensity * 0.48));
        cg.addColorStop(1, rgbStr([188, 220, 250], 0));
        iCtx.fillStyle = cg;
        iCtx.beginPath();
        iCtx.arc(cx, cy, coreRad, 0, Math.PI * 2);
        iCtx.fill();
      }

      // Shockwave rings at burst (1.40s .. 2.35s)
      if (t >= 1.40 && t <= 2.45) {
        var su = (t - 1.40) / 1.05;
        var easeOut = 1 - Math.pow(1 - su, 3);
        var ringR1 = sphereR * (0.12 + easeOut * 2.15);
        var ringR2 = sphereR * (0.06 + easeOut * 1.42);
        iCtx.beginPath();
        iCtx.arc(cx, cy, ringR1, 0, Math.PI * 2);
        iCtx.strokeStyle = rgbStr([226, 238, 252], (1 - su) * 0.65);
        iCtx.lineWidth = 1.4 * (1 - su * 0.5);
        iCtx.stroke();

        iCtx.beginPath();
        iCtx.arc(cx, cy, ringR2, 0, Math.PI * 2);
        iCtx.strokeStyle = rgbStr([172, 210, 246], (1 - su) * 0.38);
        iCtx.lineWidth = 0.9;
        iCtx.stroke();
      }

      // 3D Star-Map Constellation Links emerging smoothly after burst (t >= 1.46s)
      if (t >= 1.46) {
        var linkProg = clamp((t - 1.46) / 0.42, 0, 1);
        drawOrbitalRing(iCtx, cx, cy, sphereR * 1.24, 1.12, -0.32, [196, 222, 248], 0.28 * linkProg, false, t * 0.2);
        for (var e = 0; e < sphereEdges.length; e++) {
          var ed = sphereEdges[e];
          var pa = introProj[ed[0]];
          var pb = introProj[ed[1]];
          var az = (pa.z + pb.z) * 0.5;
          if (az < -0.5) continue;
          var dAlpha = Math.max(0.08, (az + 1) * 0.5) * 0.26 * linkProg;
          iCtx.beginPath();
          iCtx.moveTo(pa.x, pa.y);
          iCtx.lineTo(pb.x, pb.y);
          iCtx.strokeStyle = rgbStr([190, 218, 248], dAlpha);
          iCtx.lineWidth = 0.8;
          iCtx.stroke();
        }
        drawOrbitalRing(iCtx, cx, cy, sphereR * 1.24, 1.12, -0.32, [196, 222, 248], 0.42 * linkProg, true, t * 0.2);
      }

      // Render all 180 particles across the 3 phases
      for (var i = 0; i < introParticles.length; i++) {
        var pt = introParticles[i];
        var snowT = Math.min(t, 0.80);
        var snowX = pt.nx * iWidth + Math.sin(snowT * 1.8 + pt.swayPhase) * pt.swayAmp;
        var snowY = ((pt.ny * iHeight + snowT * pt.fallSpeed) % iHeight);

        var px = snowX;
        var py = snowY;
        var pRad = pt.radius;
        var pAlpha = pt.alpha;
        var drawStreak = false;
        var tailX = snowX, tailY = snowY;

        if (t > 0.80 && t < 1.40) {
          // Phase 2: Vortex Gravitational Collapse into (cx, cy)
          var u = (t - 0.80) / 0.60;
          var pull = u * u * (3 - 2 * u); // smoothstep
          var accelPull = Math.pow(u, 2.35);
          var dx0 = snowX - cx;
          var dy0 = snowY - cy;
          var dist0 = Math.sqrt(dx0 * dx0 + dy0 * dy0);
          var ang0 = Math.atan2(dy0, dx0) + pt.spiralDir * accelPull * 2.4;
          var curDist = dist0 * (1 - accelPull * 0.985);

          px = cx + Math.cos(ang0) * curDist;
          py = cy + Math.sin(ang0) * curDist;

          var prevAng = ang0 - pt.spiralDir * 0.14 * u;
          var prevDist = curDist + dist0 * 0.11 * Math.sin(u * Math.PI);
          tailX = cx + Math.cos(prevAng) * prevDist;
          tailY = cy + Math.sin(prevAng) * prevDist;
          drawStreak = true;
          pRad = pt.isBokeh ? EXP_EASE(pt.radius, 1.6, 4, pull) : pt.radius;
          pAlpha = Math.min(0.95, pt.alpha + u * 0.4);
        } else if (t >= 1.40) {
          // Phase 3: Supernova Burst & Damped Lock onto 3D Star-Map Sphere
          var bt = t - 1.40;
          if (pt.isBokeh) {
            // Outer bokeh dust expands gently into ambient deep-field stars
            var outAng = pt.swayPhase;
            var outDist = sphereR * (0.2 + (1 - Math.exp(-bt * 3.2)) * (1.55 + (i % 5) * 0.25));
            px = cx + Math.cos(outAng) * outDist;
            py = cy + Math.sin(outAng) * outDist * 0.72;
            pRad = 1.2;
            pAlpha = Math.max(0.08, 0.34 * Math.exp(-bt * 0.45));
          } else {
            var target3d = introProj[i];
            var tx = target3d.x - cx;
            var ty = target3d.y - cy;
            // Fast outward impulse with subtle damped overshoot settling onto 1.0x target3d
            var spring = 1 - Math.exp(-bt * 6.8) * Math.cos(bt * 7.5);
            var overshoot = bt < 0.38 ? (1 + Math.sin((bt / 0.38) * Math.PI) * (pt.burstOvershoot - 1) * 0.45) : 1;
            var factor = spring * overshoot;
            px = cx + tx * factor;
            py = cy + ty * factor;
            if (bt < 0.24) {
              drawStreak = true;
              tailX = cx + tx * factor * 0.74;
              tailY = cy + ty * factor * 0.74;
            }
            var depthN = clamp((target3d.z + 1.15) / 2.1, 0.15, 1);
            pRad = target3d.node.size * target3d.scale * (0.72 + depthN * 0.45);
            pAlpha = depthN * 0.92;
          }
        }

        if (drawStreak) {
          iCtx.beginPath();
          iCtx.moveTo(tailX, tailY);
          iCtx.lineTo(px, py);
          iCtx.strokeStyle = rgbStr([216, 234, 252], pAlpha * 0.62);
          iCtx.lineWidth = Math.max(0.8, pRad * 0.65);
          iCtx.lineCap = "round";
          iCtx.stroke();
        }

        if (pt.isBokeh && t <= 0.85) {
          var bg = iCtx.createRadialGradient(px, py, 0, px, py, pRad * 2.1);
          bg.addColorStop(0, rgbStr([236, 244, 255], pAlpha));
          bg.addColorStop(1, rgbStr([200, 224, 250], 0));
          iCtx.fillStyle = bg;
          iCtx.beginPath();
          iCtx.arc(px, py, pRad * 2.1, 0, Math.PI * 2);
          iCtx.fill();
        } else {
          iCtx.fillStyle = rgbStr([236, 244, 255], pAlpha);
          iCtx.beginPath();
          iCtx.arc(px, py, pRad, 0, Math.PI * 2);
          iCtx.fill();
        }
      }
    }

    // -----------------------------------------------------------------------
    // 3D Orbit Ring & Bridge Signal Helpers
    // -----------------------------------------------------------------------
    function drawOrbitalRing(ctx, cx, cy, radius, tiltX, tiltZ, colorRgb, alpha, frontHalf, phase) {
      var steps = 72;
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
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = rgbStr(colorRgb, alpha);
      ctx.lineWidth = frontHalf ? 1.15 : 0.8;
      ctx.stroke();
      ctx.restore();
    }

    function quadPoint(p0, p1, p2, t) {
      var inv = 1 - t;
      return {
        x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
        y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y
      };
    }

    function drawCometSegment(ctx, p0, ctrl, p2, headT, tailLen, rgb, width) {
      var tStart = Math.max(0, headT - tailLen);
      var tEnd = Math.min(1, headT);
      if (tEnd <= tStart) return;
      var samples = 16;
      for (var i = 0; i < samples; i++) {
        var f0 = tStart + ((tEnd - tStart) * i) / samples;
        var f1 = tStart + ((tEnd - tStart) * (i + 1)) / samples;
        var a = quadPoint(p0, ctrl, p2, f0);
        var b = quadPoint(p0, ctrl, p2, f1);
        var prog = (i + 1) / samples;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = rgbStr(rgb, prog * 0.8);
        ctx.lineWidth = width * (0.35 + prog * 0.75);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      var head = quadPoint(p0, ctrl, p2, tEnd);
      var glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 13);
      glow.addColorStop(0, rgbStr([255, 255, 255], 0.92));
      glow.addColorStop(0.35, rgbStr(rgb, 0.65));
      glow.addColorStop(1, rgbStr(rgb, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 13, 0, Math.PI * 2);
      ctx.fill();
    }

    function renderBridgePulses(dt) {
      if (!bridgeCanvas || !bCtx) return;
      bCtx.clearRect(0, 0, bWidth, bHeight);
      if (live.pulses.length === 0) return;

      for (var p = live.pulses.length - 1; p >= 0; p--) {
        var pulse = live.pulses[p];
        pulse.t += dt;
        var u = pulse.t / pulse.duration;
        if (u >= 1) {
          live.pulses.splice(p, 1);
          continue;
        }
        var ctrlIn = {
          x: (pulse.start.x + pulse.gate.x) * 0.5,
          y: Math.min(pulse.start.y, pulse.gate.y) - 34
        };

        if (pulse.mode === "rejected") {
          var impactU = 0.34;
          if (u <= impactU + 0.08) {
            drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, Math.min(1, u / impactU), 0.36, [248, 136, 120], 2.3);
          }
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

            bCtx.beginPath();
            bCtx.arc(0, 0, 12 + easeOut * 54, 0, Math.PI * 2);
            bCtx.strokeStyle = rgbStr([248, 113, 113], fade * 0.42);
            bCtx.lineWidth = 1.1;
            bCtx.stroke();

            for (var sp = 0; sp < pulse.sparks.length; sp++) {
              var spark = pulse.sparks[sp];
              bCtx.fillStyle = rgbStr([253, 164, 175], fade * 0.85);
              bCtx.beginPath();
              bCtx.arc(spark.vx * easeOut * 0.72, spark.vy * easeOut * 0.72, 1.7 * fade + 0.5, 0, Math.PI * 2);
              bCtx.fill();
            }
            bCtx.restore();
          }
        } else if (pulse.mode === "admitted") {
          var gatePassU = 0.30;
          if (u <= gatePassU + 0.14) {
            drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, Math.min(1, u / gatePassU), 0.38, [176, 218, 250], 2.4);
          }
          if (u >= gatePassU) {
            var au = (u - gatePassU) / (1 - gatePassU);
            var ctrlOrb = {
              x: (pulse.gate.x + pulse.orb.x) * 0.5,
              y: Math.min(pulse.gate.y, pulse.orb.y) - 46
            };
            drawCometSegment(bCtx, pulse.gate, ctrlOrb, pulse.orb, Math.min(1.22, au * 1.22), 0.34, [176, 218, 250], 2.6);

            var ctrlAxes = {
              x: pulse.gate.x - 40,
              y: (pulse.gate.y + pulse.axes.y) * 0.5
            };
            drawCometSegment(bCtx, pulse.gate, ctrlAxes, pulse.axes, Math.min(1.25, au * 1.28), 0.32, [110, 231, 183], 2.0);
          }
        } else {
          var ctrlNoop = {
            x: (pulse.start.x + pulse.orb.x) * 0.5,
            y: Math.min(pulse.start.y, pulse.orb.y) - 30
          };
          drawCometSegment(bCtx, pulse.start, ctrlNoop, pulse.orb, u * 1.18, 0.28, [203, 213, 225], 1.6);
        }
      }
    }

    // -----------------------------------------------------------------------
    // Main 60fps Loop (Drives 4K Parallax, Intro Stage & Console 3D Sphere)
    // -----------------------------------------------------------------------
    var lastTs = performance.now();

    function renderFrame(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      var timeS = now * 0.001;

      // Smooth ±14px depth-of-field parallax on 4K Atacama Observatory background
      live.normX = EXP_EASE(live.normX, live.targetNormX, 5.2, dt);
      live.normY = EXP_EASE(live.normY, live.targetNormY, 5.2, dt);
      if (bgPhoto && !reduceMotion) {
        var px = (-live.normX * 14).toFixed(2) + "px";
        var py = (-live.normY * 14).toFixed(2) + "px";
        bgPhoto.style.setProperty("--bg-px", px);
        bgPhoto.style.setProperty("--bg-py", py);
      }

      if (introState.active) {
        if (introState.frozenTime !== null) {
          introState.elapsed = introState.frozenTime;
        } else {
          introState.elapsed += dt;
        }
        renderIntroStage(introState.elapsed);
      }

      // Update Console 3D Star-Map Sphere
      var expr = stageEl.getAttribute("data-expression") || "calm";
      var intensity = stageEl.getAttribute("data-intensity") || "low";
      var isStale = stageEl.getAttribute("data-link") === "stale";
      var target = STATE_PROFILES[expr] || STATE_PROFILES.calm;
      var intensityMult = intensity === "high" ? 1.42 : (intensity === "mid" ? 1.14 : 0.92);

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
      }

      if (!reduceMotion && !focusState.dragging) {
        live.yaw += live.rotSpeed * dt;
      }

      var cx = sWidth * 0.5;
      var cy = sHeight * 0.5;
      var baseR = Math.min(sWidth, sHeight) * 0.345 * focusState.zoom;
      var breath = reduceMotion ? 1 : (1 + Math.sin(timeS * live.breathFreq) * live.breathAmp);
      var sphereR = baseR * live.radiusScale * breath;
      var fov = Math.max(220, baseR * 3.2);

      sCtx.clearRect(0, 0, sWidth, sHeight);

      // Core atmospheric aura
      var auraR = sphereR * 1.6;
      var aura = sCtx.createRadialGradient(cx, cy, 0, cx, cy, auraR);
      aura.addColorStop(0, rgbStr(live.primary, live.coreGlow * 0.48 * live.staleDim));
      aura.addColorStop(0.45, rgbStr(live.secondary, live.coreGlow * 0.14 * live.staleDim));
      aura.addColorStop(1, rgbStr(live.primary, 0));
      sCtx.fillStyle = aura;
      sCtx.beginPath();
      sCtx.arc(cx, cy, auraR, 0, Math.PI * 2);
      sCtx.fill();

      var ringPhase = timeS * live.rotSpeed * 0.65;
      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.24, 1.12 + live.normY * 0.12, -0.34 + live.normX * 0.10, live.ring, 0.18 * live.staleDim, false, ringPhase);
      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.38, 1.24 - live.normY * 0.09, 0.48 - live.normX * 0.08, live.secondary, 0.12 * live.staleDim, false, -ringPhase * 0.7);

      var yaw = live.yaw + focusState.userYaw + (focusState.open ? 0 : live.normX * 0.25);
      var pitch = clamp(live.pitch + focusState.userPitch + (focusState.open ? 0 : live.normY * 0.20), -1.3, 1.3);
      var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      var tremorAmp = live.tremor * live.tremor * 0.06;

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
        projected[i] = {
          x: cx + x1 * sphereR * scale,
          y: cy + y2 * sphereR * scale,
          z: z2,
          scale: scale,
          node: n
        };
      }

      if (live.linkAlpha > 0.015) {
        for (var e = 0; e < sphereEdges.length; e++) {
          var edge = sphereEdges[e];
          var pa = projected[edge[0]];
          var pb = projected[edge[1]];
          var avgZ = (pa.z + pb.z) * 0.5;
          if (avgZ < -0.55) continue;
          var depthFade = Math.max(0.08, (avgZ + 1) * 0.52);
          var alpha = live.linkAlpha * depthFade * live.staleDim;

          sCtx.beginPath();
          sCtx.moveTo(pa.x, pa.y);
          sCtx.lineTo(pb.x, pb.y);
          sCtx.strokeStyle = rgbStr(live.primary, alpha);
          sCtx.lineWidth = focusState.open ? 0.95 : 0.75;
          sCtx.stroke();

          if (!reduceMotion && e % 7 === 0 && avgZ > 0.05 && expr !== "isolated") {
            var st = (timeS * (0.45 + live.rotSpeed * 0.6) + edge[2]) % 1;
            sCtx.fillStyle = rgbStr(live.secondary, alpha * 2.1);
            sCtx.beginPath();
            sCtx.arc(pa.x + (pb.x - pa.x) * st, pa.y + (pb.y - pa.y) * st, focusState.open ? 1.7 : 1.35, 0, Math.PI * 2);
            sCtx.fill();
          }
        }
      }

      var order = projected.slice().sort(function (a, b) { return a.z - b.z; });
      var sizeBoost = focusState.open ? 1.24 : 1.0;
      for (var k = 0; k < order.length; k++) {
        var p = order[k];
        var nd = p.node;
        var depthNorm = clamp((p.z + 1.15) / 2.1, 0.12, 1);
        var twinkle = reduceMotion ? 0.9 : (0.78 + 0.22 * Math.sin(timeS * 2.1 + nd.phase));
        var ptAlpha = depthNorm * twinkle * live.staleDim;
        var ptRadius = nd.size * sizeBoost * p.scale * (0.72 + depthNorm * 0.48);
        var ptColor = nd.warmMix > 0.62 ? live.secondary : live.primary;

        if (depthNorm > 0.62 && nd.size > 1.6) {
          var halo = sCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, ptRadius * 3.6);
          halo.addColorStop(0, rgbStr(ptColor, ptAlpha * 0.4));
          halo.addColorStop(1, rgbStr(ptColor, 0));
          sCtx.fillStyle = halo;
          sCtx.beginPath();
          sCtx.arc(p.x, p.y, ptRadius * 3.6, 0, Math.PI * 2);
          sCtx.fill();
        }

        sCtx.fillStyle = rgbStr(ptColor, ptAlpha);
        sCtx.beginPath();
        sCtx.arc(p.x, p.y, ptRadius, 0, Math.PI * 2);
        sCtx.fill();
      }

      var coreR = 4.2 * live.radiusScale * sizeBoost;
      var nucGlow = sCtx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 6.2);
      nucGlow.addColorStop(0, rgbStr([255, 255, 255], 0.85 * live.staleDim * (expr === "isolated" ? 0.25 : 1)));
      nucGlow.addColorStop(0.3, rgbStr(live.primary, 0.40 * live.staleDim));
      nucGlow.addColorStop(1, rgbStr(live.primary, 0));
      sCtx.fillStyle = nucGlow;
      sCtx.beginPath();
      sCtx.arc(cx, cy, coreR * 6.2, 0, Math.PI * 2);
      sCtx.fill();

      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.24, 1.12 + live.normY * 0.12, -0.34 + live.normX * 0.10, live.ring, 0.38 * live.staleDim, true, ringPhase);
      drawOrbitalRing(sCtx, cx, cy, sphereR * 1.38, 1.24 - live.normY * 0.09, 0.48 - live.normX * 0.08, live.secondary, 0.24 * live.staleDim, true, -ringPhase * 0.7);

      for (var w = live.shockwaves.length - 1; w >= 0; w--) {
        var sw = live.shockwaves[w];
        sw.t += dt;
        var wu = sw.t / sw.duration;
        if (wu >= 1) {
          live.shockwaves.splice(w, 1);
          continue;
        }
        var ease = 1 - Math.pow(1 - wu, 3);
        sCtx.beginPath();
        sCtx.arc(cx, cy, sphereR * (0.18 + ease * sw.maxRadiusFactor), 0, Math.PI * 2);
        sCtx.strokeStyle = rgbStr(sw.rgb, (1 - wu) * 0.72);
        sCtx.lineWidth = 1.9 * (1 - wu * 0.5);
        sCtx.stroke();
      }

      renderBridgePulses(dt);

      if (!reduceMotion) {
        window.requestAnimationFrame(renderFrame);
      }
    }

    // Expose deterministic control hooks for headless inspection & screenshot capture
    window.XingtuFX = {
      enterConsole: enterConsole,
      replayIntro: replayIntro,
      openOrbFocus: openOrbFocus,
      closeOrbFocus: closeOrbFocus,
      freezeIntroAt: function (sec) {
        introState.active = true;
        introState.frozenTime = sec;
        introState.elapsed = sec;
        document.body.classList.remove("is-console-active");
        renderIntroStage(sec);
      }
    };

    window.requestAnimationFrame(renderFrame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initShowcaseFX);
  } else {
    initShowcaseFX();
  }
})();
