// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: from scripts/lib/codex.mjs;
// there is no shared runtime, so the status is always a direct startup.
export function getSessionRuntimeStatus() {
  return {
    mode: "direct",
    label: "direct startup",
    detail: "Each review or task command starts its own agy process.",
    endpoint: null
  };
}
