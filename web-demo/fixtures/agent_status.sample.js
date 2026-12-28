/*!
 * Synthetic Executor / Auditor fixtures conforming strictly to xingtu.agent_status/0.1.0.
 * Zero real data, zero private titles, zero floats, zero graph topology fields.
 */
(function (root) {
  "use strict";

  var DEMO_AGENT_STATUS = {
    executor: {
      protocol: "xingtu.agent_status",
      schema_version: "0.1.0",
      seq: 18,
      generated_at: "2026-12-28T11:30:00+08:00",
      body: {
        agent: "executor",
        state: "working",
        evidence_tier: "display_only",
        label: "Submitted code",
        recent: [
          { state: "done", age_bucket: "lt_1h" },
          { state: "working", age_bucket: "lt_1h" },
          { state: "done", age_bucket: "lt_1h" },
          { state: "idle", age_bucket: "lt_1d" },
          { state: "done", age_bucket: "lt_1d" },
          { state: "fail", age_bucket: "lt_1d" },
          { state: "done", age_bucket: "older" },
          { state: "idle", age_bucket: "older" }
        ]
      }
    },
    auditor: {
      protocol: "xingtu.agent_status",
      schema_version: "0.1.0",
      seq: 24,
      generated_at: "2026-12-28T11:42:00+08:00",
      body: {
        agent: "auditor",
        state: "done",
        evidence_tier: "display_only",
        label: "Verification passed",
        recent: [
          { state: "done", age_bucket: "lt_1h" },
          { state: "done", age_bucket: "lt_1h" },
          { state: "working", age_bucket: "lt_1h" },
          { state: "done", age_bucket: "lt_1d" },
          { state: "done", age_bucket: "lt_1d" },
          { state: "working", age_bucket: "lt_1d" },
          { state: "fail", age_bucket: "older" },
          { state: "done", age_bucket: "older" },
          { state: "done", age_bucket: "older" }
        ]
      }
    }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = DEMO_AGENT_STATUS;
  } else {
    root.__DEMO_AGENT_STATUS__ = DEMO_AGENT_STATUS;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
