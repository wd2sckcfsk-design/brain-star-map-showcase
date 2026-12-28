/*!
 * Brain Star Map (Xingtu) — Pure Hash Router & Performance Tier Resolver
 * Zero DOM dependencies at load time, zero external requests, Node-testable.
 */
(function (root) {
  "use strict";

  var VALID_CHARS = Object.freeze(["xingtu", "executor", "auditor"]);
  var CHAR_HASH_RE = /^char=(xingtu|executor|auditor)$/;
  var FX_OFF_RE = /(?:^|[?&])fx=0(?:&|$)/;
  var SKIP_INTRO_RE = /(?:^|[?&])skipIntro=1(?:&|$)/;

  /**
   * Parse URL hash + search string into a strictly whitelisted route descriptor.
   * Anything outside `#char=xingtu | #char=executor | #char=auditor` falls back to scene.
   */
  function parseRoute(hashStr, searchStr) {
    var rawHash = String(hashStr || "").replace(/^#/, "").trim();
    var rawSearch = String(searchStr || "");
    var match = CHAR_HASH_RE.exec(rawHash);
    var matchedChar = match ? match[1] : null;
    var fxDisabled = FX_OFF_RE.test(rawSearch);
    var skipIntro = SKIP_INTRO_RE.test(rawSearch);

    return {
      view: matchedChar ? "character" : "scene",
      char: matchedChar,
      fxDisabled: fxDisabled,
      skipIntro: skipIntro
    };
  }

  function formatCharHash(charId) {
    return VALID_CHARS.indexOf(charId) !== -1 ? "#char=" + charId : "";
  }

  /**
   * Resolve adaptive performance tier:
   *  - T3 (static): fxDisabled, prefersReducedMotion, or avgFrameMs > 24ms
   *  - T2 (lite):   16ms <= avgFrameMs <= 24ms
   *  - T1 (full):   avgFrameMs < 16ms
   */
  function resolveTier(opts) {
    opts = opts || {};
    if (opts.fxDisabled || opts.prefersReducedMotion) {
      return "T3";
    }
    var avg = opts.avgFrameMs;
    if (typeof avg === "number" && Number.isFinite(avg)) {
      if (avg > 24) return "T3";
      if (avg >= 16) return "T2";
    }
    return "T1";
  }

  var api = {
    VALID_CHARS: VALID_CHARS,
    parseRoute: parseRoute,
    formatCharHash: formatCharHash,
    resolveTier: resolveTier
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.XingtuRouter = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
