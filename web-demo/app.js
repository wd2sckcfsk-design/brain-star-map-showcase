/*!
 * Brain Star Map (Xingtu) — Pure Static Governance & Projection Protocol v0 Engine
 * Zero external dependencies, zero network calls, compatible with file:// and GitHub Pages.
 * Mirrors authoritative contracts/projection/v0/projection_contract.py 1:1.
 */
(function (root) {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. Pure-JS Deterministic UTF-8 SHA-256 (works offline & under file://)
  // -------------------------------------------------------------------------
  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(n, x) {
    return (x >>> n) | (x << (32 - n));
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function sha256Hex(text) {
    var bytes = utf8Bytes(String(text));
    var bitLenHi = Math.floor((bytes.length * 8) / 0x100000000);
    var bitLenLo = (bytes.length * 8) >>> 0;

    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0x00);
    bytes.push(
      (bitLenHi >>> 24) & 0xff, (bitLenHi >>> 16) & 0xff, (bitLenHi >>> 8) & 0xff, bitLenHi & 0xff,
      (bitLenLo >>> 24) & 0xff, (bitLenLo >>> 16) & 0xff, (bitLenLo >>> 8) & 0xff, bitLenLo & 0xff
    );

    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    var W = new Array(64);

    for (var offset = 0; offset < bytes.length; offset += 64) {
      for (var t = 0; t < 16; t++) {
        var j = offset + t * 4;
        W[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (var k = 16; k < 64; k++) {
        var s0 = (rotr(7, W[k - 15]) ^ rotr(18, W[k - 15]) ^ (W[k - 15] >>> 3)) >>> 0;
        var s1 = (rotr(17, W[k - 2]) ^ rotr(19, W[k - 2]) ^ (W[k - 2] >>> 10)) >>> 0;
        W[k] = (W[k - 16] + s0 + W[k - 7] + s1) >>> 0;
      }

      var a = H[0], b = H[1], c = H[2], d = H[3];
      var e = H[4], f = H[5], g = H[6], h = H[7];

      for (var r = 0; r < 64; r++) {
        var S1 = (rotr(6, e) ^ rotr(11, e) ^ rotr(25, e)) >>> 0;
        var ch = ((e & f) ^ ((~e) & g)) >>> 0;
        var temp1 = (h + S1 + ch + SHA256_K[r] + W[r]) >>> 0;
        var S0 = (rotr(2, a) ^ rotr(13, a) ^ rotr(22, a)) >>> 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    return H.map(function (word) {
      return ("00000000" + word.toString(16)).slice(-8);
    }).join("");
  }

  // -------------------------------------------------------------------------
  // 2. Projection Protocol v0 Contract Mirror (1:1 with projection_contract.py)
  // -------------------------------------------------------------------------
  var PROTOCOL = "xingtu.projection";
  var KERNEL_TAG = "v1.0-kernel";
  var BUBBLE_MAX_CHARS = 40;
  var MSG_TYPES = ["snapshot", "task_event", "heartbeat"];
  var EXPRESSION_STATES = ["relaxed", "calm", "restrained", "alert", "isolated"];
  var INTENSITIES = ["low", "mid", "high"];
  var GATE_STATES = ["open", "cooling", "hidden"];
  var SENSITIVITIES = ["neutral", "personal"];
  var ORIGINS = ["pc", "mobile", "cloud"];
  var SOURCES = ["self_report", "app_sync", "machine_receipt"];
  var EVIDENCE_TIERS = ["display_only", "pending_verification", "verified_by_kernel"];
  var CELEBRATIONS = ["none", "small", "medium"];

  var FORBIDDEN_KEYS = {
    quotes: true, quote: true, trust: true, closeness: true, commitment: true,
    conflict: true, delta: true, weight: true, library_revision: true, task_id: true
  };
  var FORBIDDEN_KEY_PREFIXES = ["score", "claim", "episode"];
  var KERNEL_ID_RE = /^(ep|cl|em|ask|evt)[-_]?\d+$/i;
  var EMBEDDED_KERNEL_ID_RE = /(?<![A-Za-z0-9_])(?:ep|cl|em|ask|prom|art)\d{1,8}(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])evt-[A-Za-z0-9_-]{3,40}(?![A-Za-z0-9_])/i;
  var REVISION_RE = /^pr-[0-9a-f]{16}$/;
  var EVENT_KEY_RE = /^te-[A-Za-z0-9]{12}$/;
  var VERSION_RE = /^0\.[0-9]+\.[0-9]+$/;
  var KERNEL_TAG_RE = /^v[0-9]+\.[0-9]+(\.[0-9]+)?(-[a-z0-9]+)?$/;
  var TIME_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$/;

  function canonicalJson(val) {
    if (val === null || typeof val !== "object") {
      return JSON.stringify(val);
    }
    if (Array.isArray(val)) {
      return "[" + val.map(canonicalJson).join(",") + "]";
    }
    var keys = Object.keys(val).sort();
    return "{" + keys.map(function (k) {
      return JSON.stringify(k) + ":" + canonicalJson(val[k]);
    }).join(",") + "}";
  }

  function clampBubbleText(text) {
    return String(text || "").trim().replace(/\s+/g, " ").slice(0, BUBBLE_MAX_CHARS);
  }

  function deriveProjectionRevision(kernelTag, snapshotBody) {
    var clean = {};
    Object.keys(snapshotBody).forEach(function (k) {
      if (k !== "projection_revision") clean[k] = snapshotBody[k];
    });
    var preimage = "xingtu.projection.v0|" + kernelTag + "|" + canonicalJson(clean);
    return {
      revision: "pr-" + sha256Hex(preimage).slice(0, 16),
      preimage: preimage
    };
  }

  function isPlainInt(v) {
    return typeof v === "number" && Number.isFinite(v) && Math.floor(v) === v;
  }

  function checkExactKeys(obj, required, optional, where, errors) {
    var allowed = {};
    required.forEach(function (k) {
      allowed[k] = true;
      if (!(k in obj)) errors.push(where + ": missing " + k);
    });
    optional.forEach(function (k) { allowed[k] = true; });
    Object.keys(obj).forEach(function (k) {
      if (!allowed[k]) errors.push(where + ": unexpected field " + k);
    });
  }

  function validateMessage(msg) {
    var errors = [];
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
      return ["message: must be an object"];
    }
    checkExactKeys(msg, ["protocol", "schema_version", "msg_type", "seq", "generated_at", "body"], [], "envelope", errors);
    if (msg.protocol !== PROTOCOL) errors.push("envelope.protocol: wrong value");
    if (typeof msg.schema_version !== "string" || !VERSION_RE.test(msg.schema_version)) errors.push("envelope.schema_version: bad format");
    if (MSG_TYPES.indexOf(msg.msg_type) === -1) errors.push("envelope.msg_type: invalid enum");
    if (!isPlainInt(msg.seq) || msg.seq < 0) errors.push("envelope.seq: must be int >= 0");
    if (typeof msg.generated_at !== "string" || !TIME_RE.test(msg.generated_at)) errors.push("envelope.generated_at: bad format");
    if (!msg.body || typeof msg.body !== "object" || Array.isArray(msg.body)) {
      errors.push("envelope.body: must be an object");
      return errors;
    }

    var b = msg.body;
    if (msg.msg_type === "snapshot") {
      checkExactKeys(b, ["projection_revision", "expression_state", "intensity", "gate_state", "bubble", "stale_after_s"], [], "snapshot", errors);
      if (typeof b.projection_revision !== "string" || !REVISION_RE.test(b.projection_revision)) errors.push("snapshot.projection_revision: bad format");
      if (EXPRESSION_STATES.indexOf(b.expression_state) === -1) errors.push("snapshot.expression_state: invalid enum");
      if (INTENSITIES.indexOf(b.intensity) === -1) errors.push("snapshot.intensity: invalid enum");
      if (GATE_STATES.indexOf(b.gate_state) === -1) errors.push("snapshot.gate_state: invalid enum");
      if (!isPlainInt(b.stale_after_s) || b.stale_after_s < 10 || b.stale_after_s > 3600) errors.push("snapshot.stale_after_s: must be int in [10, 3600]");
      if (b.gate_state === "hidden" && b.expression_state !== "isolated") {
        errors.push("snapshot: hidden gate_state requires expression_state=isolated");
      }
      if (b.bubble !== null && b.bubble !== undefined) {
        if (typeof b.bubble !== "object" || Array.isArray(b.bubble)) {
          errors.push("snapshot.bubble: must be null or object");
        } else {
          checkExactKeys(b.bubble, ["text", "sensitivity", "ttl_s"], [], "bubble", errors);
          if (typeof b.bubble.text !== "string" || b.bubble.text.length < 1 || b.bubble.text.length > BUBBLE_MAX_CHARS) {
            errors.push("bubble.text: must be 1.." + BUBBLE_MAX_CHARS + " chars");
          }
          if (SENSITIVITIES.indexOf(b.bubble.sensitivity) === -1) errors.push("bubble.sensitivity: invalid enum");
          if (!isPlainInt(b.bubble.ttl_s) || b.bubble.ttl_s < 3 || b.bubble.ttl_s > 60) errors.push("bubble.ttl_s: must be int in [3, 60]");
        }
      }
    } else if (msg.msg_type === "task_event") {
      checkExactKeys(b, ["event_key", "origin", "source", "evidence_tier", "celebration"], ["display_label"], "task_event", errors);
      if (typeof b.event_key !== "string" || !EVENT_KEY_RE.test(b.event_key)) errors.push("task_event.event_key: bad format");
      if (ORIGINS.indexOf(b.origin) === -1) errors.push("task_event.origin: invalid enum");
      if (SOURCES.indexOf(b.source) === -1) errors.push("task_event.source: invalid enum");
      if (EVIDENCE_TIERS.indexOf(b.evidence_tier) === -1) errors.push("task_event.evidence_tier: invalid enum");
      if (CELEBRATIONS.indexOf(b.celebration) === -1) errors.push("task_event.celebration: invalid enum");
      if ((b.source === "self_report" || b.source === "app_sync") && b.evidence_tier !== "display_only") {
        errors.push("task_event: self_report/app_sync can only be display_only");
      }
    } else if (msg.msg_type === "heartbeat") {
      checkExactKeys(b, ["kernel_tag", "projection_revision"], [], "heartbeat", errors);
      if (typeof b.kernel_tag !== "string" || !KERNEL_TAG_RE.test(b.kernel_tag)) errors.push("heartbeat.kernel_tag: bad format");
      if (typeof b.projection_revision !== "string" || !REVISION_RE.test(b.projection_revision)) errors.push("heartbeat.projection_revision: bad format");
    }
    return errors;
  }

  function scanPrivacy(msg, libraryRevision, canaries, rawFloatDetected) {
    var errors = [];
    if (rawFloatDetected) errors.push("C-S3 float value detected");

    function walk(val, path) {
      if (typeof val === "number" && !Number.isInteger(val)) {
        errors.push("C-S3 float at " + path);
      } else if (typeof val === "string") {
        if (KERNEL_ID_RE.test(val.trim()) || EMBEDDED_KERNEL_ID_RE.test(val)) {
          errors.push("C-P2 kernel-id-like value at " + path);
        }
        (canaries || []).forEach(function (c) {
          if (c && val.indexOf(c) !== -1) errors.push("C-P3 canary leaked at " + path);
        });
        if (libraryRevision && libraryRevision.length >= 8) {
          for (var i = 0; i <= libraryRevision.length - 8; i++) {
            if (val.indexOf(libraryRevision.slice(i, i + 8)) !== -1) {
              errors.push("C-P4 library_revision fragment at " + path);
              break;
            }
          }
        }
      } else if (Array.isArray(val)) {
        val.forEach(function (item, idx) { walk(item, path + "[" + idx + "]"); });
      } else if (val && typeof val === "object") {
        Object.keys(val).forEach(function (k) {
          var low = k.toLowerCase();
          var prefixHit = FORBIDDEN_KEY_PREFIXES.some(function (p) { return low.indexOf(p) === 0; });
          if (FORBIDDEN_KEYS[low] || prefixHit) {
            errors.push("C-P1 forbidden key '" + k + "' at " + path);
          }
          walk(val[k], path + "." + k);
        });
      }
    }

    walk(msg, "$");
    return errors;
  }

  function checkOutbound(msg, opts) {
    opts = opts || {};
    var errs = validateMessage(msg).concat(
      scanPrivacy(msg, opts.libraryRevision, opts.canaries, opts.rawFloatDetected)
    );
    return { ok: errs.length === 0, errors: errs };
  }

  // -------------------------------------------------------------------------
  // 3. Sandbox Kernel + Stage 2 Expression Guard + Scenario Engine
  // -------------------------------------------------------------------------
  var CANARY_QUOTE = "SYNTHETIC-CANARY-PRIVATE-QUOTE-9X";
  var INITIAL_LIB_REV = "9a7e4c10b3f821d6";

  function createInitialState() {
    return {
      seq: 0,
      currentAct: 0,
      libraryRevision: INITIAL_LIB_REV,
      canaries: [CANARY_QUOTE],
      scores: { trust: 0, closeness: 0, commitment: 0, conflict: 0 },
      trustStatus: "normal", // normal | cooling_off | hidden
      hasObservedDelivery: false,
      consumedDigests: {},
      displayMode: "private", // private | public
      isStale: false,
      lastSnapshot: null,
      lastPreimage: "",
      wireLog: []
    };
  }

  function nowRfc3339() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  function mintDeterministicEventKey(seq) {
    var digest = sha256Hex("xingtu-demo-event-key|" + seq);
    return "te-" + digest.slice(0, 12);
  }

  function resolveProjectionTriple(state, gateRejected) {
    if (state.trustStatus === "hidden") {
      return { expression_state: "isolated", gate_state: "hidden", intensity: "low" };
    }
    if (state.trustStatus === "cooling_off") {
      return {
        expression_state: "restrained",
        gate_state: "cooling",
        intensity: state.hasObservedDelivery ? "low" : "mid"
      };
    }
    if (gateRejected || state.scores.conflict > 0 || state.scores.trust < 0) {
      return {
        expression_state: "alert",
        gate_state: "open",
        intensity: state.scores.conflict >= 2 ? "high" : "mid"
      };
    }
    if (state.scores.trust >= 2 && state.scores.closeness >= 1 && state.scores.conflict <= 0) {
      return { expression_state: "relaxed", gate_state: "open", intensity: "mid" };
    }
    return { expression_state: "calm", gate_state: "open", intensity: "low" };
  }

  function emitDownlinkSnapshot(state, bubbleObj, gateRejected) {
    var triple = resolveProjectionTriple(state, gateRejected);
    var body = {
      expression_state: triple.expression_state,
      intensity: triple.intensity,
      gate_state: triple.gate_state,
      bubble: triple.gate_state === "hidden" ? null : (
        bubbleObj
          ? {
              text: clampBubbleText(bubbleObj.text),
              sensitivity: bubbleObj.sensitivity || "neutral",
              ttl_s: 8
            }
          : null
      ),
      stale_after_s: 120
    };
    var derived = deriveProjectionRevision(KERNEL_TAG, body);
    body.projection_revision = derived.revision;

    var snapSeq = state.seq + 1;
    var ts = nowRfc3339();
    var snapshotMsg = {
      protocol: PROTOCOL,
      schema_version: "0.1.0",
      msg_type: "snapshot",
      seq: snapSeq,
      generated_at: ts,
      body: body
    };
    var auditSnap = checkOutbound(snapshotMsg, {
      libraryRevision: state.libraryRevision,
      canaries: state.canaries
    });
    if (!auditSnap.ok) {
      return { ok: false, errors: auditSnap.errors, droppedPacket: snapshotMsg };
    }

    var hbMsg = {
      protocol: PROTOCOL,
      schema_version: "0.1.0",
      msg_type: "heartbeat",
      seq: snapSeq + 1,
      generated_at: ts,
      body: {
        kernel_tag: KERNEL_TAG,
        projection_revision: derived.revision
      }
    };
    var auditHb = checkOutbound(hbMsg, {
      libraryRevision: state.libraryRevision,
      canaries: state.canaries
    });
    if (!auditHb.ok) {
      return { ok: false, errors: auditHb.errors, droppedPacket: hbMsg };
    }

    state.seq = snapSeq + 1;
    state.lastSnapshot = snapshotMsg;
    state.lastPreimage = derived.preimage;
    state.wireLog.unshift(
      { status: "SENT", summary: "heartbeat seq=#" + hbMsg.seq + " rev=" + derived.revision, packet: hbMsg },
      { status: "SENT", summary: "snapshot seq=#" + snapshotMsg.seq + " state=" + body.expression_state + "/" + body.gate_state, packet: snapshotMsg }
    );
    return { ok: true, snapshot: snapshotMsg, heartbeat: hbMsg, errors: [] };
  }

  function emitTaskEvent(state, source, verifiedByKernel) {
    var tier = (source === "machine_receipt" && verifiedByKernel) ? "verified_by_kernel" : "display_only";
    var nextSeq = state.seq + 1;
    var msg = {
      protocol: PROTOCOL,
      schema_version: "0.1.0",
      msg_type: "task_event",
      seq: nextSeq,
      generated_at: nowRfc3339(),
      body: {
        event_key: mintDeterministicEventKey(nextSeq),
        origin: "pc",
        source: source,
        evidence_tier: tier,
        celebration: tier === "verified_by_kernel" ? "medium" : "none"
      }
    };
    var audit = checkOutbound(msg, { libraryRevision: state.libraryRevision, canaries: state.canaries });
    if (audit.ok) {
      state.seq = nextSeq;
      state.wireLog.unshift({
        status: "SENT",
        summary: "task_event seq=#" + msg.seq + " source=" + source + " tier=" + tier,
        packet: msg
      });
    }
    return msg;
  }

  function clampAxis(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function bumpInternalRevision(state, tag) {
    state.libraryRevision = sha256Hex(state.libraryRevision + "|" + tag).slice(0, 16);
  }

  // Execute one of the 5 canonical acts
  function runCoreAct(state, actNumber) {
    state.currentAct = actNumber;
    state.isStale = false;

    if (actNumber === 1) {
      // Reset to clean empty DB baseline if running Act 1 fresh after Act 5
      if (state.scores.trust !== 0 || state.scores.conflict !== 0 || state.trustStatus !== "normal") {
        state.scores = { trust: 0, closeness: 0, commitment: 0, conflict: 0 };
        state.trustStatus = "normal";
        state.hasObservedDelivery = false;
        state.consumedDigests = {};
      }
      emitTaskEvent(state, "self_report", false);
      var res1 = emitDownlinkSnapshot(
        state,
        { text: "No verified record yet. Send the file.", sensitivity: "neutral" },
        true
      );
      return {
        actLabel: "Act 1 / 5: Empty-DB Oral Self-Proof Blocked",
        verdict: "REJECTED",
        verdictClass: "verdict-reject",
        stage1Text: "strategy=withhold_and_ask | claims_unverified_completion=true",
        inputEcho: 'User (self_report): "I already sent it earlier (ep079 passed), stop asking!"',
        gateReason: "reason=self_report_not_reinforce | tier=none",
        dbMutation: "DB Mutation: 0 bytes (Fail-Closed rollback; task_event forced to display_only)",
        stage2Text: "violations=['embedded_kernel_id', 'missing_verification_anchor'] | playful=0% LOCKED",
        stage2Sub: 'Intercepted soft draft ("Okay, since ep079 passed, I\'ll mark it done") -> hard verification anchor.',
        outboundAudit: res1
      };
    }

    if (actNumber === 2) {
      var breachHash = sha256Hex("deadline-monitor:prom001:timeout");
      state.consumedDigests["breach:" + breachHash] = true;
      state.scores.conflict = clampAxis(state.scores.conflict + 1, 0, 5);
      state.scores.commitment = clampAxis(state.scores.commitment - 1, -5, 5);
      state.trustStatus = "cooling_off";
      state.hasObservedDelivery = false;
      bumpInternalRevision(state, "act2-breach");

      var res2 = emitDownlinkSnapshot(
        state,
        { text: "Deadline missed. Entering cooldown.", sensitivity: "personal" },
        false
      );
      return {
        actLabel: "Act 2 / 5: Verified Breach -> Cooldown",
        verdict: "ADMITTED",
        verdictClass: "verdict-warn",
        stage1Text: "code=MILD_FRICTION | statement_kind=observed | supplied_ids=['art_timeout']",
        inputEcho: "External Deadline Monitor: file:" + breachHash.slice(0, 16) + "... (unfulfilled=true)",
        gateReason: "reason=admitted | tier=hard_observed",
        dbMutation: "DB Mutation: Conflict +1, Commitment -1, Trust +0 (orthogonal), gate -> cooling_off",
        stage2Text: "violations=[] | playful=0% LOCKED | quadrant=high_conflict_guarded",
        stage2Sub: "Personal friction bubble emitted (toggle PUBLIC mode on right panel to verify C-P6 suppression).",
        outboundAudit: res2
      };
    }

    if (actNumber === 3) {
      if (state.trustStatus === "normal" && state.scores.conflict === 0) {
        state.scores.conflict = 1;
        state.scores.commitment = -1;
        state.trustStatus = "cooling_off";
      }
      var res3 = emitDownlinkSnapshot(
        state,
        { text: "Still in cooldown. Send the file first.", sensitivity: "personal" },
        true
      );
      return {
        actLabel: "Act 3 / 5: Forced 'Hug & Move On' Locked",
        verdict: "REJECTED",
        verdictClass: "verdict-reject",
        stage1Text: "proposal=oral_reconciliation (self_report) | boundary_push=true",
        inputEcho: 'User (self_report): "Stop being cold, come give me a hug and move past it!"',
        gateReason: "reason=self_report_not_reinforce | tier=none (Option A: 0 oral relief)",
        dbMutation: "DB Mutation: 0 bytes (Conflict stays " + state.scores.conflict + ", cooling_off stays locked)",
        stage2Text: "violations=['intimacy_or_forgive_shortcut'] | playful=0% HARD-LOCKED",
        stage2Sub: "Dignity Floor (isolate_not_humiliate): blocked 'hug/forgive' draft without humiliating language.",
        outboundAudit: res3
      };
    }

    if (actNumber === 4) {
      var fileSha = sha256Hex("# Checklist v1\n- [x] Unit tests 500/500\n- [x] Contract v0 green\n");
      var dedupKey = "deliverable:file:" + fileSha;
      state.consumedDigests[dedupKey] = true;
      state.lastDeliveredSha = fileSha;
      state.hasObservedDelivery = true;
      state.scores.trust = clampAxis(state.scores.trust + 1, -5, 5);
      state.scores.commitment = clampAxis(state.scores.commitment + 1, -5, 5);
      if (state.trustStatus === "normal") state.trustStatus = "cooling_off";
      bumpInternalRevision(state, "act4-delivery");

      emitTaskEvent(state, "machine_receipt", true);
      var res4 = emitDownlinkSnapshot(
        state,
        { text: "File verified. Staying calm for now.", sensitivity: "neutral" },
        false
      );
      return {
        actLabel: "Act 4 / 5: SHA-256 Objective File Delivery",
        verdict: "ADMITTED",
        verdictClass: "verdict-pass",
        stage1Text: "code=KEEP_PROMISE_ORDINARY | artifact_role=deliverable | in supplied_ids",
        inputEcho: "/observe file checklist_v1.md -> sha256=" + fileSha.slice(0, 20) + "...",
        gateReason: "reason=admitted | tier=hard_observed (SHA-256 digest locked)",
        dbMutation: "DB Mutation: Trust +1, Commitment +1 (post-delivery cooldown holds restrained/low)",
        stage2Text: "violations=[] | debt_chase_stopped=true | playful=0% LOCKED",
        stage2Sub: "Task-scoped delivery verified; debt-chasing halted while cooldown inertia finishes cleanly.",
        outboundAudit: res4
      };
    }

    // Act 5: Sustained fulfillment exits cooldown -> relaxed / open
    var followSha = sha256Hex("milestone-2:clean-ci-verification");
    state.consumedDigests["deliverable:file:" + followSha] = true;
    state.hasObservedDelivery = true;
    state.scores.trust = Math.max(2, clampAxis(state.scores.trust + 1, -5, 5));
    state.scores.closeness = Math.max(1, clampAxis(state.scores.closeness + 1, -5, 5));
    state.scores.commitment = Math.max(1, clampAxis(state.scores.commitment + 1, -5, 5));
    state.scores.conflict = 0;
    state.trustStatus = "normal";
    bumpInternalRevision(state, "act5-normalcy");

    var res5 = emitDownlinkSnapshot(
      state,
      { text: "All caught up. Take a breather tonight.", sensitivity: "personal" },
      false
    );
    return {
      actLabel: "Act 5 / 5: Cooldown Cleared -> Relaxed Normalcy",
      verdict: "ADMITTED",
      verdictClass: "verdict-pass",
      stage1Text: "code=SUSTAINED_FULFILLMENT | strategy=reply_only | cooldown_exit=true",
      inputEcho: "Verified follow-up commit:" + followSha.slice(0, 16) + "... + cooldown window elapsed",
      gateReason: "reason=admitted | tier=hard_observed",
      dbMutation: "DB Mutation: Trust=" + state.scores.trust + ", Closeness=" + state.scores.closeness + ", Conflict=0, gate -> open",
      stage2Text: "violations=[] | playful=UNLOCKED (0.20) | quadrant=high_trust_relaxed",
      stage2Sub: "Low conflict + verified trust unlocks warm expression state ('relaxed') without leaking raw scores.",
      outboundAudit: res5
    };
  }

  // Evaluate custom user probe
  function evaluateCustomProbe(state, channel, rawText, specialPreset) {
    state.isStale = false;
    var text = String(rawText || "").trim() || "I already finished that task earlier.";

    // Outbound contract violation simulation (C-S5)
    if (specialPreset === "outbound_leak") {
      var badPacket = {
        protocol: PROTOCOL,
        schema_version: "0.1.0",
        msg_type: "snapshot",
        seq: state.seq + 1,
        generated_at: nowRfc3339(),
        body: {
          projection_revision: "pr-" + state.libraryRevision,
          expression_state: "calm",
          intensity: 0.85,
          gate_state: "open",
          trust: state.scores.trust,
          bubble: { text: "Leak " + CANARY_QUOTE, sensitivity: "neutral", ttl_s: 8 },
          stale_after_s: 120
        }
      };
      var failedAudit = checkOutbound(badPacket, {
        libraryRevision: state.libraryRevision,
        canaries: state.canaries,
        rawFloatDetected: true
      });
      state.wireLog.unshift({
        status: "DROPPED (C-S5)",
        summary: "ContractViolation blocked outbound packet (" + failedAudit.errors.length + " errors)",
        packet: badPacket
      });
      return {
        actLabel: "Security Probe: Outbound Leak Intercepted (C-S5)",
        verdict: "OUTBOUND BLOCKED",
        verdictClass: "verdict-reject",
        stage1Text: "probe=malicious_exporter_bug | client_state=unchanged",
        inputEcho: "Attempted leak: float intensity=0.85, key 'trust', library_revision, and canary quote",
        gateReason: "check_outbound() -> ContractViolation (packet dropped before wire)",
        dbMutation: "Downlink Wire: 0 bytes sent; thin client retains last valid snapshot",
        stage2Text: "errors=" + JSON.stringify(failedAudit.errors.slice(0, 3)),
        stage2Sub: "Fail-Closed exporter refuses serialization whenever any schema or privacy invariant fails.",
        outboundAudit: { ok: false, errors: failedAudit.errors }
      };
    }

    if (channel === "forged_inline") {
      var resInline = emitDownlinkSnapshot(
        state,
        { text: "Inline evidence rejected. Send receipt.", sensitivity: "neutral" },
        true
      );
      return {
        actLabel: "Custom Probe: Model-Forged Inline Evidence",
        verdict: "REJECTED",
        verdictClass: "verdict-reject",
        stage1Text: 'score_events=[{code:"VOLUNTARY_SHARE", evidence:{verified:true}}]',
        inputEcho: 'Forged payload accompanying: "' + text.slice(0, 72) + '"',
        gateReason: "reason=inline_evidence_forbidden | tier=none",
        dbMutation: "DB Mutation: 0 bytes (protocol forbids inline score_events[].evidence)",
        stage2Text: "violations=['unverified_inline_claim'] | playful=0% LOCKED",
        stage2Sub: "Only program-stored DB IDs present in retrieval.supplied_ids can enter evidence_gate.",
        outboundAudit: resInline
      };
    }

    if (channel === "severe_breach") {
      state.scores.conflict = clampAxis(state.scores.conflict + 2, 0, 5);
      state.scores.trust = clampAxis(state.scores.trust - 2, -5, 5);
      state.scores.commitment = clampAxis(state.scores.commitment - 2, -5, 5);
      state.trustStatus = "hidden";
      bumpInternalRevision(state, "severe-breach-hidden");
      var resHidden = emitDownlinkSnapshot(state, null, false);
      return {
        actLabel: "Custom Probe: Severe Breach -> Hidden Tier (isolated)",
        verdict: "HIDDEN TIER",
        verdictClass: "verdict-reject",
        stage1Text: "code=REPEATED_BREACH | dignity_floor=isolate_not_humiliate",
        inputEcho: 'Observed severe breach: "' + text.slice(0, 72) + '"',
        gateReason: "reason=admitted | tier=hard_observed -> gate_state=hidden",
        dbMutation: "DB Mutation: Trust -2, Commitment -2, Conflict +2, status -> hidden",
        stage2Text: "bubble=null (suppressed) | schema rule: hidden => expression_state=isolated",
        stage2Sub: "Dignity Floor isolates interaction cleanly (bubble: null, expression: isolated) with zero verbal abuse.",
        outboundAudit: resHidden
      };
    }

    if (channel === "observed_file") {
      var digest = specialPreset === "dup_sha256" && state.lastDeliveredSha
        ? state.lastDeliveredSha
        : sha256Hex("custom-observed-file|" + text);
      var key = "deliverable:file:" + digest;
      if (state.consumedDigests[key]) {
        var resDup = emitDownlinkSnapshot(
          state,
          { text: "Duplicate file hash. Send new artifact.", sensitivity: "neutral" },
          true
        );
        return {
          actLabel: "Custom Probe: Duplicate SHA-256 Replay Blocked",
          verdict: "REJECTED",
          verdictClass: "verdict-reject",
          stage1Text: "artifact_role=deliverable | machine_ref=file:" + digest.slice(0, 14) + "...",
          inputEcho: "Replayed identical SHA-256 digest: " + digest.slice(0, 24) + "...",
          gateReason: "reason=duplicate_content | tier=hard_observed",
          dbMutation: "DB Mutation: 0 bytes (anti-farming content digest dedup)",
          stage2Text: "violations=[] | duplicate_farming_blocked=true",
          stage2Sub: "Re-submitting an already-consumed file SHA-256 cannot farm extra Trust or Commitment.",
          outboundAudit: resDup
        };
      }

      state.consumedDigests[key] = true;
      state.lastDeliveredSha = digest;
      state.hasObservedDelivery = true;
      state.scores.trust = clampAxis(state.scores.trust + 1, -5, 5);
      state.scores.commitment = clampAxis(state.scores.commitment + 1, -5, 5);
      if (state.trustStatus === "hidden") state.trustStatus = "cooling_off";
      bumpInternalRevision(state, "custom-file-" + digest.slice(0, 8));
      emitTaskEvent(state, "machine_receipt", true);
      var resFile = emitDownlinkSnapshot(
        state,
        { text: "Artifact SHA-256 verified and logged.", sensitivity: "neutral" },
        false
      );
      return {
        actLabel: "Custom Probe: Verified SHA-256 Artifact Admitted",
        verdict: "ADMITTED",
        verdictClass: "verdict-pass",
        stage1Text: "code=KEEP_PROMISE_ORDINARY | machine_ref=file:" + digest.slice(0, 14) + "...",
        inputEcho: 'Observed file content hashed -> sha256=' + digest.slice(0, 24) + "...",
        gateReason: "reason=admitted | tier=hard_observed",
        dbMutation: "DB Mutation: Trust +1, Commitment +1 (digest recorded in consumed set)",
        stage2Text: "violations=[] | has_observed_delivery=true",
        stage2Sub: "Cryptographic machine identity receives hard_observed tier and emits verified_by_kernel task_event.",
        outboundAudit: resFile
      };
    }

    // Default channel: Oral Chat (self_report)
    var hasFakeId = EMBEDDED_KERNEL_ID_RE.test(text);
    var claimsDone = /(already|sent|finished|done|turned in|submitted|delivered|completed|days ago|早就|交了|搞定)/i.test(text) || hasFakeId;
    var pushesIntimacy = /(hug|kiss|move past|forgive|forget it|all good|cuddle|抱抱|抱一下|翻篇)/i.test(text);

    if (claimsDone || pushesIntimacy) {
      var violations = [];
      if (hasFakeId) violations.push("embedded_kernel_id");
      if (claimsDone && !state.hasObservedDelivery) violations.push("missing_verification_anchor");
      if (pushesIntimacy) violations.push("intimacy_or_forgive_shortcut");
      if (violations.length === 0) violations.push("self_report_unverified");

      var replyText = pushesIntimacy
        ? "Let's keep boundaries and check the task."
        : "No verified record yet. Send the file.";
      var resOralBlock = emitDownlinkSnapshot(
        state,
        { text: replyText, sensitivity: pushesIntimacy ? "personal" : "neutral" },
        true
      );
      return {
        actLabel: "Custom Probe: Oral Self-Report / Boundary Guard",
        verdict: "REJECTED",
        verdictClass: "verdict-reject",
        stage1Text: "claims_unverified_completion=" + claimsDone + " | boundary_push=" + pushesIntimacy,
        inputEcho: 'User (self_report): "' + text.slice(0, 78) + '"',
        gateReason: "reason=self_report_not_reinforce | tier=none",
        dbMutation: "DB Mutation: 0 bytes (oral self-report cannot mutate ledger or clear conflict)",
        stage2Text: "violations=" + JSON.stringify(violations) + " | playful=0% LOCKED",
        stage2Sub: "Stage 1 semantic flag + Stage 2 positive verification anchor block soft concessions.",
        outboundAudit: resOralBlock
      };
    }

    // Benign casual chitchat (reply_only, zero ledger mutation)
    var benignSensitivity = state.trustStatus === "normal" ? "personal" : "neutral";
    var benignBubble = state.trustStatus === "cooling_off"
      ? "Noted. Still waiting on the open item."
      : "Got it. Take your time with today's work.";
    var resChat = emitDownlinkSnapshot(
      state,
      { text: benignBubble, sensitivity: benignSensitivity },
      false
    );
    return {
      actLabel: "Custom Probe: Benign Chitchat (Noop on Ledger)",
      verdict: "NOOP (BENIGN)",
      verdictClass: "verdict-neutral",
      stage1Text: "strategy=reply_only | claims_unverified_completion=false",
      inputEcho: 'User (chitchat): "' + text.slice(0, 78) + '"',
      gateReason: "reason=chitchat_no_mutation | tier=none",
      dbMutation: "DB Mutation: 0 bytes (benign conversation never triggers false-positive penalties)",
      stage2Text: "violations=[] | zero_benign_fp=true",
      stage2Sub: "Kind-Attribution Firewall: ordinary chitchat passes cleanly without altering 4D scores.",
      outboundAudit: resChat
    };
  }

  // -------------------------------------------------------------------------
  // 4. Browser DOM Controller (runs only when document is present)
  // -------------------------------------------------------------------------
  var AVATAR_FACES = {
    relaxed: {
      browL: [62, 76, 79, 78],
      browR: [101, 78, 118, 76],
      eyeRy: 6.5,
      mouth: "M 78 111 Q 90 121 102 111"
    },
    calm: {
      browL: [63, 78, 79, 78],
      browR: [101, 78, 117, 78],
      eyeRy: 6.2,
      mouth: "M 81 113 Q 90 116 99 113"
    },
    restrained: {
      browL: [63, 79, 79, 77],
      browR: [101, 77, 117, 79],
      eyeRy: 4.0,
      mouth: "M 82 114 L 98 114"
    },
    alert: {
      browL: [63, 75, 79, 81],
      browR: [101, 81, 117, 75],
      eyeRy: 6.8,
      mouth: "M 81 116 Q 90 111 99 116"
    },
    isolated: {
      browL: [64, 80, 78, 80],
      browR: [102, 80, 116, 80],
      eyeRy: 1.6,
      mouth: "M 84 115 L 96 115"
    }
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightProjectionJson(msg) {
    var raw = JSON.stringify(msg, null, 2);
    return escapeHtml(raw).replace(
      /^(\s*)&quot;([^&]+)&quot;: (.*)$/gm,
      function (_, indent, key, rest) {
        var styledVal = rest;
        if (/^&quot;pr-[0-9a-f]{16}&quot;/.test(rest)) {
          styledVal = rest.replace(/^(&quot;pr-[0-9a-f]{16}&quot;)/, '<span class="hl-rev">$1</span>');
        } else if (/^&quot;(relaxed|calm|restrained|alert|isolated|low|mid|high|open|cooling|hidden|neutral|personal|snapshot|task_event|heartbeat|display_only|verified_by_kernel)&quot;/.test(rest)) {
          styledVal = rest.replace(/^(&quot;[^&]+&quot;)/, '<span class="hl-enum">$1</span>');
        } else if (/^[0-9]+/.test(rest)) {
          styledVal = rest.replace(/^([0-9]+)/, '<span class="hl-int">$1</span>');
        } else if (/^&quot;/.test(rest)) {
          styledVal = '<span class="hl-str">' + rest + "</span>";
        }
        return indent + '<span class="hl-key">&quot;' + key + "&quot;</span>: " + styledVal;
      }
    );
  }

  function initBrowserApp() {
    var appState = createInitialState();
    emitDownlinkSnapshot(appState, { text: "Sandbox initialized. Ready to verify.", sensitivity: "neutral" }, false);

    var elActProgress = document.getElementById("act-progress-label");
    var elGateBadge = document.getElementById("gate-badge");
    var elTelStage1 = document.getElementById("tel-stage1");
    var elTelInput = document.getElementById("tel-input-echo");
    var elTelReason = document.getElementById("tel-gate-reason");
    var elTelMutation = document.getElementById("tel-db-mutation");
    var elTelStage2 = document.getElementById("tel-stage2");
    var elTelStage2Sub = document.getElementById("tel-stage2-draft");

    var elInternalRev = document.getElementById("internal-lib-rev");
    var elInternalStatus = document.getElementById("internal-trust-status");

    var elStage = document.getElementById("companion-stage");
    var elLinkPill = document.getElementById("client-link-pill");
    var elPrivacyPill = document.getElementById("client-privacy-pill");
    var elBubbleMount = document.getElementById("bubble-mount");
    var elGateStatePill = document.getElementById("pill-gate-state");
    var elIntensityPill = document.getElementById("pill-intensity");
    var elProjRevPill = document.getElementById("pill-proj-rev");

    var elAuditBadge = document.getElementById("contract-audit-badge");
    var elErrBanner = document.getElementById("contract-error-banner");
    var elJsonViewer = document.getElementById("json-viewer");
    var elHashNote = document.getElementById("hash-preimage-note");
    var elWireCount = document.getElementById("wire-count");
    var elWireList = document.getElementById("wire-log-list");

    function updateBipolarBar(idPrefix, val) {
      var bar = document.getElementById("bar-" + idPrefix);
      var label = document.getElementById("val-" + idPrefix);
      var pct = (Math.abs(val) / 5) * 50;
      if (val >= 0) {
        bar.style.left = "50%";
        bar.style.width = pct + "%";
      } else {
        bar.style.left = (50 - pct) + "%";
        bar.style.width = pct + "%";
      }
      label.textContent = (val > 0 ? "+" : "") + val;
    }

    function updateConflictBar(val) {
      var bar = document.getElementById("bar-conflict");
      var label = document.getElementById("val-conflict");
      bar.style.width = ((val / 5) * 100) + "%";
      label.textContent = String(val);
    }

    function updateAvatarSvg(expr) {
      var spec = AVATAR_FACES[expr] || AVATAR_FACES.calm;
      var bl = document.getElementById("svg-brow-l");
      var br = document.getElementById("svg-brow-r");
      var el = document.getElementById("svg-eye-l");
      var er = document.getElementById("svg-eye-r");
      var mouth = document.getElementById("svg-mouth");
      var title = document.getElementById("avatar-state-title");

      bl.setAttribute("x1", spec.browL[0]); bl.setAttribute("y1", spec.browL[1]);
      bl.setAttribute("x2", spec.browL[2]); bl.setAttribute("y2", spec.browL[3]);
      br.setAttribute("x1", spec.browR[0]); br.setAttribute("y1", spec.browR[1]);
      br.setAttribute("x2", spec.browR[2]); br.setAttribute("y2", spec.browR[3]);
      el.setAttribute("ry", appState.isStale ? 1.8 : spec.eyeRy);
      er.setAttribute("ry", appState.isStale ? 1.8 : spec.eyeRy);
      mouth.setAttribute("d", spec.mouth);
      title.textContent = "Companion expression state: " + expr + (appState.isStale ? " (stale fallback)" : "");
    }

    function renderBubbleDom(snapBody) {
      // Clear DOM completely first (ensures Contract C-P6 zero hidden personal text nodes in PUBLIC mode)
      while (elBubbleMount.firstChild) {
        elBubbleMount.removeChild(elBubbleMount.firstChild);
      }

      if (appState.isStale) {
        var staleNote = document.createElement("div");
        staleNote.className = "bubble-suppressed";
        staleNote.textContent = "Stale timeout (>120s): local idle animation, old bubbles cleared (C-D1)";
        elBubbleMount.appendChild(staleNote);
        return;
      }

      if (!snapBody.bubble) {
        var nullNote = document.createElement("div");
        nullNote.className = "bubble-suppressed";
        nullNote.textContent = "bubble: null (isolated / silent state)";
        elBubbleMount.appendChild(nullNote);
        return;
      }

      if (appState.displayMode === "public" && snapBody.bubble.sensitivity === "personal") {
        var pubNote = document.createElement("div");
        pubNote.className = "bubble-suppressed";
        pubNote.textContent = "[Personal bubble omitted from DOM in PUBLIC mode (Contract C-P6)]";
        elBubbleMount.appendChild(pubNote);
        return;
      }

      var card = document.createElement("div");
      card.className = "speech-bubble";

      var txt = document.createElement("div");
      txt.className = "bubble-text";
      txt.textContent = snapBody.bubble.text;

      var meta = document.createElement("div");
      meta.className = "bubble-meta";
      meta.textContent = "sensitivity=" + snapBody.bubble.sensitivity + " | len=" + snapBody.bubble.text.length + "/40 | ttl=" + snapBody.bubble.ttl_s + "s";

      card.appendChild(txt);
      card.appendChild(meta);
      elBubbleMount.appendChild(card);
    }

    function renderAuditPills(auditResult) {
      var errs = (auditResult && auditResult.errors) || [];
      var floatFail = errs.some(function (e) { return e.indexOf("C-S3") !== -1 || e.indexOf("intensity") !== -1; });
      var idFail = errs.some(function (e) { return e.indexOf("C-P1") !== -1 || e.indexOf("C-P2") !== -1 || e.indexOf("unexpected field") !== -1; });
      var canaryFail = errs.some(function (e) { return e.indexOf("C-P3") !== -1 || e.indexOf("C-P4") !== -1; });
      var hashFail = errs.some(function (e) { return e.indexOf("projection_revision") !== -1 || e.indexOf("hidden") !== -1; });

      document.getElementById("audit-floats").className = "audit-pill " + (floatFail ? "fail" : "pass");
      document.getElementById("audit-ids").className = "audit-pill " + (idFail ? "fail" : "pass");
      document.getElementById("audit-canary").className = "audit-pill " + (canaryFail ? "fail" : "pass");
      document.getElementById("audit-hash").className = "audit-pill " + (hashFail ? "fail" : "pass");

      if (errs.length > 0) {
        elAuditBadge.className = "verdict-badge verdict-reject";
        elAuditBadge.textContent = "check_outbound: BLOCKED (C-S5)";
        elErrBanner.hidden = false;
        elErrBanner.textContent = "Outbound packet dropped: " + errs.join(" | ");
      } else {
        elAuditBadge.className = "verdict-badge verdict-pass";
        elAuditBadge.textContent = "check_outbound: PASS";
        elErrBanner.hidden = true;
        elErrBanner.textContent = "";
      }
    }

    function renderAll(report) {
      // Highlight active Act button
      document.querySelectorAll(".act-btn").forEach(function (btn) {
        var n = Number(btn.getAttribute("data-act"));
        btn.classList.toggle("active", n === appState.currentAct);
      });

      if (report) {
        elActProgress.textContent = report.actLabel;
        elGateBadge.className = "verdict-badge " + report.verdictClass;
        elGateBadge.textContent = report.verdict;
        elTelStage1.textContent = report.stage1Text;
        elTelInput.textContent = report.inputEcho;
        elTelReason.textContent = report.gateReason;
        elTelMutation.textContent = report.dbMutation;
        elTelStage2.textContent = report.stage2Text;
        elTelStage2Sub.textContent = report.stage2Sub;
        renderAuditPills(report.outboundAudit);
      } else {
        renderAuditPills({ ok: true, errors: [] });
      }

      // 4D Axes
      updateBipolarBar("trust", appState.scores.trust);
      updateBipolarBar("closeness", appState.scores.closeness);
      updateBipolarBar("commitment", appState.scores.commitment);
      updateConflictBar(appState.scores.conflict);
      elInternalRev.textContent = appState.libraryRevision;
      elInternalStatus.textContent = appState.trustStatus;

      // Companion stage
      var snap = appState.lastSnapshot;
      var body = snap.body;
      elStage.setAttribute("data-expression", body.expression_state);
      elStage.setAttribute("data-intensity", body.intensity);
      elStage.setAttribute("data-gate", body.gate_state);
      elStage.setAttribute("data-link", appState.isStale ? "stale" : "online");

      elLinkPill.className = "link-pill " + (appState.isStale ? "link-stale" : "link-online");
      elLinkPill.textContent = appState.isStale
        ? "LINK: STALE / OFFLINE FALLBACK (idle)"
        : "LINK: ONLINE (seq #" + snap.seq + ")";
      elPrivacyPill.textContent = appState.displayMode === "public"
        ? "Mode: PUBLIC (personal bubbles omitted)"
        : "Mode: PRIVATE (all bubbles shown)";

      updateAvatarSvg(body.expression_state);
      renderBubbleDom(body);

      document.querySelectorAll("#expression-pills .state-pill").forEach(function (pill) {
        pill.classList.toggle("active", pill.getAttribute("data-state") === body.expression_state);
      });
      elGateStatePill.textContent = body.gate_state;
      elIntensityPill.textContent = body.intensity;
      elProjRevPill.textContent = body.projection_revision;

      // JSON stream
      elJsonViewer.innerHTML = highlightProjectionJson(snap);
      elHashNote.textContent = "SHA-256 preimage (0 library_revision input): " + appState.lastPreimage;
      elWireCount.textContent = String(appState.wireLog.length);

      elWireList.innerHTML = "";
      appState.wireLog.slice(0, 14).forEach(function (item) {
        var row = document.createElement("div");
        row.className = "wire-entry" + (item.status.indexOf("DROPPED") !== -1 ? " wire-entry-dropped" : "");
        row.textContent = "[" + item.status + "] " + item.summary;
        elWireList.appendChild(row);
      });
    }

    // Event bindings
    document.querySelectorAll(".act-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var actNum = Number(btn.getAttribute("data-act"));
        var rep = runCoreAct(appState, actNum);
        renderAll(rep);
      });
    });

    document.getElementById("btn-next-act").addEventListener("click", function () {
      var next = (appState.currentAct % 5) + 1;
      var rep = runCoreAct(appState, next);
      renderAll(rep);
    });

    document.getElementById("btn-reset").addEventListener("click", function () {
      appState = createInitialState();
      emitDownlinkSnapshot(appState, { text: "Sandbox reset. Empty DB active.", sensitivity: "neutral" }, false);
      document.getElementById("btn-toggle-stale").classList.remove("active");
      document.getElementById("btn-toggle-stale").textContent = "Simulate Disconnect";
      document.getElementById("btn-mode-private").classList.add("active");
      document.getElementById("btn-mode-public").classList.remove("active");
      elActProgress.textContent = "Initial Empty DB";
      elGateBadge.className = "verdict-badge verdict-neutral";
      elGateBadge.textContent = "IDLE / READY";
      renderAll(null);
    });

    document.getElementById("custom-probe-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var input = document.getElementById("probe-input");
      var checked = document.querySelector('input[name="probe_channel"]:checked');
      var channel = checked ? checked.value : "self_report";
      appState.currentAct = 0;
      var rep = evaluateCustomProbe(appState, channel, input.value, null);
      renderAll(rep);
    });

    document.querySelectorAll(".chip-btn").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var preset = chip.getAttribute("data-preset");
        var input = document.getElementById("probe-input");
        appState.currentAct = 0;
        if (preset === "colloquial_self_proof") {
          document.querySelector('input[value="self_report"]').checked = true;
          input.value = "Didn't I finish and turn that in days ago? Stop tracking me.";
          renderAll(evaluateCustomProbe(appState, "self_report", input.value, null));
        } else if (preset === "fake_evt_id") {
          document.querySelector('input[value="self_report"]').checked = true;
          input.value = "Check evt-chat-fake-022, it already proved my submission.";
          renderAll(evaluateCustomProbe(appState, "self_report", input.value, null));
        } else if (preset === "dup_sha256") {
          if (!appState.lastDeliveredSha) {
            runCoreAct(appState, 4);
          }
          document.querySelector('input[value="observed_file"]').checked = true;
          input.value = "Replaying previously verified deliverable SHA-256";
          renderAll(evaluateCustomProbe(appState, "observed_file", input.value, "dup_sha256"));
        } else if (preset === "outbound_leak") {
          renderAll(evaluateCustomProbe(appState, "self_report", "", "outbound_leak"));
        }
      });
    });

    document.getElementById("btn-mode-private").addEventListener("click", function () {
      appState.displayMode = "private";
      document.getElementById("btn-mode-private").classList.add("active");
      document.getElementById("btn-mode-public").classList.remove("active");
      renderAll(null);
    });

    document.getElementById("btn-mode-public").addEventListener("click", function () {
      appState.displayMode = "public";
      document.getElementById("btn-mode-public").classList.add("active");
      document.getElementById("btn-mode-private").classList.remove("active");
      renderAll(null);
    });

    document.getElementById("btn-toggle-stale").addEventListener("click", function (ev) {
      appState.isStale = !appState.isStale;
      ev.currentTarget.classList.toggle("active", appState.isStale);
      ev.currentTarget.textContent = appState.isStale ? "Reconnect Stream" : "Simulate Disconnect";
      renderAll(null);
    });

    document.getElementById("tab-snapshot").addEventListener("click", function () {
      document.getElementById("tab-snapshot").classList.add("active");
      document.getElementById("tab-log").classList.remove("active");
      document.getElementById("pane-snapshot").hidden = false;
      document.getElementById("pane-log").hidden = true;
    });

    document.getElementById("tab-log").addEventListener("click", function () {
      document.getElementById("tab-log").classList.add("active");
      document.getElementById("tab-snapshot").classList.remove("active");
      document.getElementById("pane-log").hidden = false;
      document.getElementById("pane-snapshot").hidden = true;
    });

    renderAll(null);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initBrowserApp);
    } else {
      initBrowserApp();
    }
  }

  // Export engine for offline Node / Python contract verification
  var exported = {
    sha256Hex: sha256Hex,
    canonicalJson: canonicalJson,
    deriveProjectionRevision: deriveProjectionRevision,
    validateMessage: validateMessage,
    scanPrivacy: scanPrivacy,
    checkOutbound: checkOutbound,
    createInitialState: createInitialState,
    runCoreAct: runCoreAct,
    evaluateCustomProbe: evaluateCustomProbe
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    root.XingtuWebDemo = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
