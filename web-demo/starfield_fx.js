/*!
 * Brain Star Map (Xingtu) — 60fps 3D Neural Constellation & Gate Interception FX Engine
 * Pure vanilla HTML5 Canvas, zero external dependencies, offline file:// compatible.
 * Observes authoritative app.js DOM state non-invasively (zero mutation to projection payloads).
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  var EXP_EASE = function (a, b, speed, dt) {
    return a + (b - a) * (1 - Math.exp(-speed * dt));
  };

  // State visual profiles: low-to-medium tasteful saturation inspired by DeepMind / Gemini / Stripe
  var STATE_PROFILES = {
    relaxed: {
      primary: [139, 156, 255],   // soft aurora periwinkle
      secondary: [246, 212, 143], // warm starlight gold
      ring: [176, 188, 255],
      radiusScale: 1.10,
      rotSpeed: 0.24,
      breathAmp: 0.045,
      breathFreq: 1.15,
      linkAlpha: 0.24,
      coreGlow: 0.42,
      flattenY: 1.0
    },
    calm: {
      primary: [132, 204, 255],   // clear Gemini cyan-silver
      secondary: [226, 236, 255], // crisp starlight white
      ring: [165, 216, 255],
      radiusScale: 1.0,
      rotSpeed: 0.32,
      breathAmp: 0.028,
      breathFreq: 0.95,
      linkAlpha: 0.21,
      coreGlow: 0.34,
      flattenY: 1.0
    },
    restrained: {
      primary: [136, 162, 194],   // ice slate-blue crystal
      secondary: [182, 198, 218],
      ring: [130, 152, 180],
      radiusScale: 0.81,
      rotSpeed: 0.13,
      breathAmp: 0.014,
      breathFreq: 0.65,
      linkAlpha: 0.26,
      coreGlow: 0.22,
      flattenY: 0.96
    },
    alert: {
      primary: [251, 174, 72],    // crisp amber
      secondary: [248, 113, 113], // crimson-coral accent
      ring: [251, 156, 76],
      radiusScale: 0.97,
      rotSpeed: 0.58,
      breathAmp: 0.05,
      breathFreq: 2.6,
      linkAlpha: 0.30,
      coreGlow: 0.46,
      flattenY: 1.0
    },
    isolated: {
      primary: [98, 106, 126],    // collapsed quiet dark ring
      secondary: [128, 136, 156],
      ring: [92, 100, 120],
      radiusScale: 0.58,
      rotSpeed: 0.045,
      breathAmp: 0.006,
      breathFreq: 0.4,
      linkAlpha: 0.06,
      coreGlow: 0.10,
      flattenY: 0.36
    }
  };

  function lerpRgb(cur, target, speed, dt) {
    cur[0] = EXP_EASE(cur[0], target[0], speed, dt);
    cur[1] = EXP_EASE(cur[1], target[1], speed, dt);
    cur[2] = EXP_EASE(cur[2], target[2], speed, dt);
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
      alpha.toFixed(3) +
      ")"
    );
  }

  function buildFibonacciSphere(count) {
    var nodes = [];
    var goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < count; i++) {
      var t = i / (count - 1);
      var y = 1 - t * 2;
      var r = Math.sqrt(Math.max(0, 1 - y * y));
      var theta = goldenAngle * i;
      // Mix outer shell (75%) and inner neural sub-shell (25%)
      var shell = (i % 5 === 0) ? (0.54 + (i % 7) * 0.03) : (0.92 + ((i * 17) % 11) * 0.012);
      nodes.push({
        bx: Math.cos(theta) * r * shell,
        by: y * shell,
        bz: Math.sin(theta) * r * shell,
        phase: (i * 1.37) % (Math.PI * 2),
        size: (i % 9 === 0) ? 2.45 : ((i % 3 === 0) ? 1.75 : 1.25),
        warmMix: (i * 29) % 100 / 100,
        jx: Math.sin(i * 7.13),
        jy: Math.cos(i * 5.71),
        jz: Math.sin(i * 3.97)
      });
    }
    return nodes;
  }

  function initFlagshipVisuals() {
    var sphereCanvas = document.getElementById("starfield-canvas");
    var bridgeCanvas = document.getElementById("bridge-fx-canvas");
    var stageEl = document.getElementById("companion-stage");
    if (!sphereCanvas || !stageEl) return;

    var reduceMotionQuery = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : { matches: false };

    var sCtx = sphereCanvas.getContext("2d");
    var bCtx = bridgeCanvas ? bridgeCanvas.getContext("2d") : null;

    var nodes = buildFibonacciSphere(136);
    var projected = new Array(nodes.length);

    // Precompute sparse constellation neighbor pairs on base unit sphere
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

    var live = {
      primary: STATE_PROFILES.calm.primary.slice(),
      secondary: STATE_PROFILES.calm.secondary.slice(),
      ring: STATE_PROFILES.calm.ring.slice(),
      radiusScale: 1.0,
      rotSpeed: 0.32,
      breathAmp: 0.028,
      breathFreq: 0.95,
      linkAlpha: 0.21,
      coreGlow: 0.34,
      flattenY: 1.0,
      staleDim: 1.0,
      yaw: 0.35,
      pitch: -0.18,
      targetMouseX: 0,
      targetMouseY: 0,
      mouseX: 0,
      mouseY: 0,
      tremor: 0,
      shockwaves: [], // radial ripples inside the 3D sphere canvas
      pulses: []      // cross-pane signal pulses on bridge-fx-canvas
    };

    var sWidth = 320;
    var sHeight = 320;
    var bWidth = window.innerWidth;
    var bHeight = window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resizeCanvases() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = sphereCanvas.parentElement.getBoundingClientRect();
      sWidth = Math.max(220, Math.round(rect.width || 300));
      sHeight = Math.max(220, Math.round(rect.height || 260));
      sphereCanvas.width = sWidth * dpr;
      sphereCanvas.height = sHeight * dpr;
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (bridgeCanvas && bCtx) {
        bWidth = window.innerWidth;
        bHeight = window.innerHeight;
        bridgeCanvas.width = bWidth * dpr;
        bridgeCanvas.height = bHeight * dpr;
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    resizeCanvases();
    window.addEventListener("resize", resizeCanvases, { passive: true });

    // -----------------------------------------------------------------------
    // Cursor Radial Spotlight on Glass Panels + Sphere Parallax
    // -----------------------------------------------------------------------
    var spotlightCards = document.querySelectorAll(".spotlight-card");
    var pointerRafPending = false;
    var lastClientX = window.innerWidth * 0.5;
    var lastClientY = window.innerHeight * 0.4;

    window.addEventListener(
      "pointermove",
      function (ev) {
        lastClientX = ev.clientX;
        lastClientY = ev.clientY;
        live.targetMouseX = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        live.targetMouseY = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;

        if (!pointerRafPending) {
          pointerRafPending = true;
          window.requestAnimationFrame(function () {
            pointerRafPending = false;
            for (var c = 0; c < spotlightCards.length; c++) {
              var card = spotlightCards[c];
              var r = card.getBoundingClientRect();
              card.style.setProperty("--spot-x", (lastClientX - r.left).toFixed(1) + "px");
              card.style.setProperty("--spot-y", (lastClientY - r.top).toFixed(1) + "px");
            }
          });
        }
      },
      { passive: true }
    );

    // -----------------------------------------------------------------------
    // Sphere Shockwaves & Cross-Pane Gate Interception Pulses
    // -----------------------------------------------------------------------
    function triggerSphereShockwave(colorRgb, isAlert) {
      if (reduceMotionQuery.matches) return;
      live.shockwaves.push({
        t: 0,
        duration: isAlert ? 1.05 : 0.9,
        rgb: colorRgb.slice(),
        maxRadiusFactor: isAlert ? 1.48 : 1.25
      });
      if (isAlert) {
        live.tremor = 1.0;
      }
    }

    function spawnGateBridgePulse(sourceEl, verdictText) {
      var isRejected =
        verdictText.indexOf("REJECTED") !== -1 ||
        verdictText.indexOf("BLOCKED") !== -1 ||
        verdictText.indexOf("HIDDEN") !== -1;
      var isAdmitted = verdictText.indexOf("ADMITTED") !== -1;

      if (isRejected) {
        triggerSphereShockwave([248, 113, 113], true);
      } else if (isAdmitted) {
        triggerSphereShockwave([96, 215, 255], false);
      }

      if (!bridgeCanvas || !bCtx || reduceMotionQuery.matches) return;

      var gateBadge = document.getElementById("gate-badge");
      var axesBox = document.getElementById("axes-container");
      if (!gateBadge) return;

      var srcRect = (sourceEl || gateBadge).getBoundingClientRect();
      var gateRect = gateBadge.getBoundingClientRect();
      var orbRect = sphereCanvas.getBoundingClientRect();
      var axesRect = axesBox ? axesBox.getBoundingClientRect() : gateRect;

      var startPt = {
        x: srcRect.left + srcRect.width * 0.65,
        y: srcRect.top + srcRect.height * 0.5
      };
      var gatePt = {
        x: gateRect.left + gateRect.width * 0.5,
        y: gateRect.top + gateRect.height * 0.5
      };
      var orbPt = {
        x: orbRect.left + orbRect.width * 0.5,
        y: orbRect.top + orbRect.height * 0.5
      };
      var axesPt = {
        x: axesRect.left + axesRect.width * 0.52,
        y: axesRect.top + axesRect.height * 0.38
      };

      var mode = isRejected ? "rejected" : (isAdmitted ? "admitted" : "noop");
      var sparks = [];
      if (isRejected) {
        for (var s = 0; s < 14; s++) {
          var ang = Math.PI * 0.55 + (s / 13) * Math.PI * 0.9 + (Math.sin(s * 3.1) * 0.15);
          var spd = 70 + (s % 4) * 32;
          sparks.push({ vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd });
        }
      }

      live.pulses.push({
        t: 0,
        duration: isRejected ? 0.92 : 1.05,
        mode: mode,
        start: startPt,
        gate: gatePt,
        orb: orbPt,
        axes: axesPt,
        sparks: sparks
      });
    }

    // Track last user interaction trigger element so bridge pulse starts accurately
    var lastTriggerEl = null;
    document.addEventListener(
      "click",
      function (ev) {
        var btn = ev.target.closest(".act-btn, #btn-next-act, .chip-btn, .btn-submit");
        if (btn) {
          lastTriggerEl = btn;
        }
      },
      true
    );

    // Observe #gate-badge and #companion-stage mutations after app.js runs
    var gateBadgeEl = document.getElementById("gate-badge");
    var pendingPulseScheduled = false;
    function scheduleVerdictReaction() {
      if (pendingPulseScheduled) return;
      pendingPulseScheduled = true;
      window.requestAnimationFrame(function () {
        pendingPulseScheduled = false;
        var verdict = gateBadgeEl ? gateBadgeEl.textContent.trim() : "";
        if (verdict && verdict !== "IDLE / READY") {
          spawnGateBridgePulse(lastTriggerEl, verdict);
        }
        lastTriggerEl = null;
      });
    }

    if (gateBadgeEl && typeof MutationObserver !== "undefined") {
      new MutationObserver(scheduleVerdictReaction).observe(gateBadgeEl, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true
      });
    }

    // Animate 4D numeric badge micro-pop on score change (without mutating textContent)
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

    // Collapsible Raw JSON Drawer Toggle
    var drawerToggle = document.getElementById("btn-json-drawer");
    var drawerShell = document.getElementById("json-drawer-shell");
    if (drawerToggle && drawerShell) {
      drawerToggle.addEventListener("click", function () {
        var expanded = drawerToggle.getAttribute("aria-expanded") === "true";
        var next = !expanded;
        drawerToggle.setAttribute("aria-expanded", String(next));
        drawerShell.classList.toggle("is-open", next);
      });
    }

    // -----------------------------------------------------------------------
    // 3D Orbit Ring Helper (draws front or back half for proper occlusion)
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
        var isFront = z >= 0;
        if (isFront !== frontHalf) {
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
      ctx.lineWidth = frontHalf ? 1.2 : 0.85;
      ctx.stroke();
      ctx.restore();
    }

    // -----------------------------------------------------------------------
    // Cross-Pane Bridge Pulse Renderer
    // -----------------------------------------------------------------------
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
      var samples = 18;
      for (var i = 0; i < samples; i++) {
        var f0 = tStart + ((tEnd - tStart) * i) / samples;
        var f1 = tStart + ((tEnd - tStart) * (i + 1)) / samples;
        var a = quadPoint(p0, ctrl, p2, f0);
        var b = quadPoint(p0, ctrl, p2, f1);
        var prog = (i + 1) / samples;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = rgbStr(rgb, prog * 0.82);
        ctx.lineWidth = width * (0.35 + prog * 0.75);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      var head = quadPoint(p0, ctrl, p2, tEnd);
      var glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 14);
      glow.addColorStop(0, rgbStr([255, 255, 255], 0.95));
      glow.addColorStop(0.35, rgbStr(rgb, 0.7));
      glow.addColorStop(1, rgbStr(rgb, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 14, 0, Math.PI * 2);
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
          y: Math.min(pulse.start.y, pulse.gate.y) - 36
        };

        if (pulse.mode === "rejected") {
          var impactU = 0.34;
          if (u <= impactU + 0.08) {
            var legT = Math.min(1, u / impactU);
            drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, legT, 0.36, [251, 146, 120], 2.4);
          }
          if (u >= impactU) {
            // Red Fail-Closed Energy Shield & Deflection Wave at Evidence Gate
            var su = (u - impactU) / (1 - impactU);
            var easeOut = 1 - Math.pow(1 - su, 3);
            var fade = Math.max(0, 1 - su);

            // Shield Barrier Arc facing incoming signal
            var shieldR = 26 + easeOut * 22;
            bCtx.save();
            bCtx.translate(pulse.gate.x, pulse.gate.y);
            bCtx.beginPath();
            bCtx.arc(0, 0, shieldR, Math.PI * 0.58, Math.PI * 1.42);
            bCtx.strokeStyle = rgbStr([248, 113, 113], fade * 0.92);
            bCtx.lineWidth = 2.6;
            bCtx.stroke();

            // Outer shock ring
            bCtx.beginPath();
            bCtx.arc(0, 0, 12 + easeOut * 58, 0, Math.PI * 2);
            bCtx.strokeStyle = rgbStr([248, 113, 113], fade * 0.45);
            bCtx.lineWidth = 1.2;
            bCtx.stroke();

            // Deflected recoil sparks bouncing left
            for (var sp = 0; sp < pulse.sparks.length; sp++) {
              var spark = pulse.sparks[sp];
              var sx = spark.vx * easeOut * 0.75;
              var sy = spark.vy * easeOut * 0.75;
              bCtx.fillStyle = rgbStr([253, 164, 175], fade * 0.85);
              bCtx.beginPath();
              bCtx.arc(sx, sy, 1.8 * fade + 0.5, 0, Math.PI * 2);
              bCtx.fill();
            }
            bCtx.restore();
          }
        } else if (pulse.mode === "admitted") {
          var gatePassU = 0.30;
          if (u <= gatePassU + 0.14) {
            drawCometSegment(bCtx, pulse.start, ctrlIn, pulse.gate, Math.min(1, u / gatePassU), 0.38, [96, 215, 255], 2.5);
          }
          if (u >= gatePassU) {
            var au = (u - gatePassU) / (1 - gatePassU);
            var gateFade = Math.max(0, 1 - au * 1.6);
            if (gateFade > 0) {
              bCtx.beginPath();
              bCtx.arc(pulse.gate.x, pulse.gate.y, 10 + au * 28, 0, Math.PI * 2);
              bCtx.strokeStyle = rgbStr([110, 231, 183], gateFade * 0.65);
              bCtx.lineWidth = 1.5;
              bCtx.stroke();
            }

            // Stream 1 -> Right 3D Star Sphere
            var ctrlOrb = {
              x: (pulse.gate.x + pulse.orb.x) * 0.5,
              y: Math.min(pulse.gate.y, pulse.orb.y) - 48
            };
            drawCometSegment(bCtx, pulse.gate, ctrlOrb, pulse.orb, Math.min(1.22, au * 1.22), 0.34, [96, 215, 255], 2.8);

            // Stream 2 -> Left 4D Orthogonal Axes
            var ctrlAxes = {
              x: pulse.gate.x - 42,
              y: (pulse.gate.y + pulse.axes.y) * 0.5
            };
            drawCometSegment(bCtx, pulse.gate, ctrlAxes, pulse.axes, Math.min(1.25, au * 1.28), 0.32, [110, 231, 183], 2.1);
          }
        } else {
          // Benign noop gentle silver stream to orb
          var ctrlNoop = {
            x: (pulse.start.x + pulse.orb.x) * 0.5,
            y: Math.min(pulse.start.y, pulse.orb.y) - 32
          };
          drawCometSegment(bCtx, pulse.start, ctrlNoop, pulse.orb, u * 1.18, 0.28, [186, 214, 255], 1.7);
        }
      }
    }

    // -----------------------------------------------------------------------
    // Main 60fps Render Loop
    // -----------------------------------------------------------------------
    var lastTs = performance.now();

    function renderFrame(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      var timeS = now * 0.001;

      var expr = stageEl.getAttribute("data-expression") || "calm";
      var intensity = stageEl.getAttribute("data-intensity") || "low";
      var isStale = stageEl.getAttribute("data-link") === "stale";
      var target = STATE_PROFILES[expr] || STATE_PROFILES.calm;

      var intensityMult = intensity === "high" ? 1.45 : (intensity === "mid" ? 1.15 : 0.92);

      // Smooth spring-like interpolation toward target profile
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

      live.mouseX = EXP_EASE(live.mouseX, live.targetMouseX, 5.5, dt);
      live.mouseY = EXP_EASE(live.mouseY, live.targetMouseY, 5.5, dt);
      live.tremor = Math.max(0, live.tremor - dt * 1.15);

      if (!reduceMotionQuery.matches) {
        live.yaw += live.rotSpeed * dt;
      }

      var cx = sWidth * 0.5;
      var cy = sHeight * 0.5;
      var baseR = Math.min(sWidth, sHeight) * 0.345;
      var breath = reduceMotionQuery.matches ? 1 : (1 + Math.sin(timeS * live.breathFreq) * live.breathAmp);
      var sphereR = baseR * live.radiusScale * breath;
      var fov = baseR * 3.2;

      sCtx.clearRect(0, 0, sWidth, sHeight);

      // 1. Deep atmospheric core aura
      var auraR = sphereR * 1.65;
      var aura = sCtx.createRadialGradient(cx, cy, 0, cx, cy, auraR);
      aura.addColorStop(0, rgbStr(live.primary, live.coreGlow * 0.52 * live.staleDim));
      aura.addColorStop(0.45, rgbStr(live.secondary, live.coreGlow * 0.16 * live.staleDim));
      aura.addColorStop(1, rgbStr(live.primary, 0));
      sCtx.fillStyle = aura;
      sCtx.beginPath();
      sCtx.arc(cx, cy, auraR, 0, Math.PI * 2);
      sCtx.fill();

      // 2. Back halves of dual 3D orbital rings
      var ringPhase = timeS * live.rotSpeed * 0.65;
      drawOrbitalRing(
        sCtx, cx, cy,
        sphereR * 1.24, 1.12 + live.mouseY * 0.14, -0.34 + live.mouseX * 0.12,
        live.ring, 0.18 * live.staleDim, false, ringPhase
      );
      drawOrbitalRing(
        sCtx, cx, cy,
        sphereR * 1.38, 1.24 - live.mouseY * 0.10, 0.48 - live.mouseX * 0.08,
        live.secondary, 0.12 * live.staleDim, false, -ringPhase * 0.7
      );

      // 3. Project 136 3D neural star nodes with mouse micro-parallax & alert tremor
      var yaw = live.yaw + live.mouseX * 0.28;
      var pitch = live.pitch + live.mouseY * 0.22;
      var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      var tremorAmp = live.tremor * live.tremor * 0.065;

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        var jitter = tremorAmp > 0 ? Math.sin(timeS * 44 + n.phase * 5) * tremorAmp : 0;
        var nx = n.bx + n.jx * jitter;
        var ny = n.by * live.flattenY + n.jy * jitter;
        var nz = n.bz + n.jz * jitter;

        // Rotate Y then X
        var x1 = nx * cosY - nz * sinY;
        var z1 = nx * sinY + nz * cosY;
        var y2 = ny * cosP - z1 * sinP;
        var z2 = ny * sinP + z1 * cosP;

        var scale = fov / (fov - z2 * sphereR * 0.78);
        projected[i] = {
          x: cx + x1 * sphereR * scale,
          y: cy + y2 * sphereR * scale,
          z: z2,
          scale: scale,
          node: n
        };
      }

      // 4. Dynamic neural constellation edges + traveling synaptic sparks
      if (live.linkAlpha > 0.015) {
        for (var e = 0; e < edges.length; e++) {
          var edge = edges[e];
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
          sCtx.lineWidth = 0.75;
          sCtx.stroke();

          // Subtle neural signal packet gliding along select front links
          if (!reduceMotionQuery.matches && e % 7 === 0 && avgZ > 0.05 && expr !== "isolated") {
            var st = (timeS * (0.45 + live.rotSpeed * 0.6) + edge[2]) % 1;
            var sx = pa.x + (pb.x - pa.x) * st;
            var sy = pa.y + (pb.y - pa.y) * st;
            sCtx.fillStyle = rgbStr(live.secondary, alpha * 2.1);
            sCtx.beginPath();
            sCtx.arc(sx, sy, 1.35, 0, Math.PI * 2);
            sCtx.fill();
          }
        }
      }

      // 5. Depth-sorted glowing star particles
      var order = projected.slice().sort(function (a, b) { return a.z - b.z; });
      for (var k = 0; k < order.length; k++) {
        var p = order[k];
        var nd = p.node;
        var depthNorm = Math.max(0.12, Math.min(1, (p.z + 1.15) / 2.1));
        var twinkle = reduceMotionQuery.matches
          ? 0.9
          : (0.78 + 0.22 * Math.sin(timeS * 2.1 + nd.phase));
        var ptAlpha = depthNorm * twinkle * live.staleDim;
        var ptRadius = nd.size * p.scale * (0.72 + depthNorm * 0.48);
        var ptColor = nd.warmMix > 0.62 ? live.secondary : live.primary;

        if (depthNorm > 0.62 && nd.size > 1.6) {
          var halo = sCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, ptRadius * 3.8);
          halo.addColorStop(0, rgbStr(ptColor, ptAlpha * 0.42));
          halo.addColorStop(1, rgbStr(ptColor, 0));
          sCtx.fillStyle = halo;
          sCtx.beginPath();
          sCtx.arc(p.x, p.y, ptRadius * 3.8, 0, Math.PI * 2);
          sCtx.fill();
        }

        sCtx.fillStyle = rgbStr(ptColor, ptAlpha);
        sCtx.beginPath();
        sCtx.arc(p.x, p.y, ptRadius, 0, Math.PI * 2);
        sCtx.fill();
      }

      // 6. Central star nucleus
      var coreR = 4.2 * live.radiusScale;
      var nucGlow = sCtx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 6.5);
      nucGlow.addColorStop(0, rgbStr([255, 255, 255], 0.85 * live.staleDim * (expr === "isolated" ? 0.25 : 1)));
      nucGlow.addColorStop(0.3, rgbStr(live.primary, 0.42 * live.staleDim));
      nucGlow.addColorStop(1, rgbStr(live.primary, 0));
      sCtx.fillStyle = nucGlow;
      sCtx.beginPath();
      sCtx.arc(cx, cy, coreR * 6.5, 0, Math.PI * 2);
      sCtx.fill();

      // 7. Front halves of dual 3D orbital rings
      drawOrbitalRing(
        sCtx, cx, cy,
        sphereR * 1.24, 1.12 + live.mouseY * 0.14, -0.34 + live.mouseX * 0.12,
        live.ring, 0.38 * live.staleDim, true, ringPhase
      );
      drawOrbitalRing(
        sCtx, cx, cy,
        sphereR * 1.38, 1.24 - live.mouseY * 0.10, 0.48 - live.mouseX * 0.08,
        live.secondary, 0.24 * live.staleDim, true, -ringPhase * 0.7
      );

      // 8. Expanding shockwave ripples (alert / admission absorption)
      for (var w = live.shockwaves.length - 1; w >= 0; w--) {
        var sw = live.shockwaves[w];
        sw.t += dt;
        var wu = sw.t / sw.duration;
        if (wu >= 1) {
          live.shockwaves.splice(w, 1);
          continue;
        }
        var ease = 1 - Math.pow(1 - wu, 3);
        var swR = sphereR * (0.18 + ease * sw.maxRadiusFactor);
        var swAlpha = (1 - wu) * 0.75;
        sCtx.beginPath();
        sCtx.arc(cx, cy, swR, 0, Math.PI * 2);
        sCtx.strokeStyle = rgbStr(sw.rgb, swAlpha);
        sCtx.lineWidth = 2.0 * (1 - wu * 0.5);
        sCtx.stroke();
      }

      // 9. Cross-pane Gate Interception / Admission signal pulse
      renderBridgePulses(dt);

      if (!reduceMotionQuery.matches) {
        window.requestAnimationFrame(renderFrame);
      }
    }

    window.requestAnimationFrame(renderFrame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initFlagshipVisuals);
  } else {
    initFlagshipVisuals();
  }
})();
