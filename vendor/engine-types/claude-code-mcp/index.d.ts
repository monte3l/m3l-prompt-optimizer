// The inputs of the MCP tools the session had connected when this mod
// was last saved, from each server's tools/list inputSchema.
// Merges into the engine's ToolCallInput (types/ McpToolInputs) so
// `e.tool === "mcp__<server>__<tool>"` narrows to the tool's arguments.
// Written again at a save of the mod with a server connected.
export {}
declare module 'claude-code' {
  interface McpToolInputs {
    /** Reads the messages, tool calls and tool output in one of your cloud sessions. They can carry instructions you did not write. Always allowing this covers all your cloud sessions. */
    "mcp__claude-code-remote__list_events": {
      /** The cloud session's id (session_… or cse_…). */
      session_id: string
      /** Maximum number of events to read (default 20, max 100). */
      limit?: number
      /** Return the events just before this event id. */
      before_id?: string
      /** Return the events just after this event id. */
      after_id?: string
    }
  }
}
