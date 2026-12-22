// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: ported from
// app-server-protocol.d.ts. agy publishes no schema for its stream, so these types are written by hand.
// They hold only the events and fields that the adapter reads.

export interface InitPayload {
  permission_mode?: string;
  agent?: string;
  cwd?: string;
}

export interface ToolInfo {
  name?: string;
  parameters?: { Path?: unknown } & Record<string, unknown>;
  error?: { type?: string; message?: string };
}

export interface StepUpdatePayload {
  conversation_id?: string;
  step_type?: string;
  state?: string;
  tool_name?: string;
  tool_info?: ToolInfo;
  subagent_info?: unknown;
}

export interface ResultPayload {
  conversation_id?: string;
  status?: string;
  response?: string;
  error?: unknown;
  denied_actions?: Array<{ action?: string; display_name?: string }>;
}

export interface InitEvent {
  event: "init";
  conversation_id?: string;
  init: InitPayload;
}

export interface StepUpdateEvent {
  event: "step_update";
  step_update: StepUpdatePayload;
}

export interface ResultEvent {
  event: "result";
  result: ResultPayload;
}

export type PrintModeEvent = InitEvent | StepUpdateEvent | ResultEvent;

/** The one line on stdin. */
export interface UserMessage {
  event: "user";
  message: { role: "user"; content: Array<{ type: "text"; text: string }> };
}

/** Throws to stop the run with that error. */
export type PrintModeEventHandler = (event: PrintModeEvent) => void;

export interface AgyPrintModeClientOptions {
  command: string;
  args: string[];
  /** The line that is written to stdin once onInit has returned. */
  message: string;
  env?: NodeJS.ProcessEnv;
  /** Throws to stop the run before the message is sent. */
  onInit: (event: InitEvent) => void;
  onEvent?: PrintModeEventHandler;
  initTimeoutMs?: number;
  resultGraceMs?: number;
  timeoutMs?: number;
  terminateImpl?: (pid: number) => Promise<{ delivered?: boolean } | undefined>;
}

export interface PrintModeExit {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  error: Error | null;
}

export interface ShortCommandResult extends PrintModeExit {
  pid: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  stopError: (Error & { stillRunning?: number[]; orphans?: boolean }) | null;
  /** Only after a stop: the command itself has ended. */
  ended?: boolean;
}
