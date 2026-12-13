// Switch the session's agent from any client. Made for the mobile app, where the agent picker is missing
// (https://github.com/anomalyco/opencode/issues/62332).
//   /build, /plan          switch at once to a default agent
//   /ap, /agent-picker     ask with a native form (a choice list); the TUI and desktop do not draw it
import { Plugin } from "@opencode/plugin";

const DEFAULTS = [
  { name: "build", description: "Switch this session to the Build agent" },
  { name: "plan", description: "Switch this session to the Plan agent (read-only)" },
];
const PICKER_NAMES = ["agent-picker", "ap"];

export default Plugin.define({
  id: "agent.picker",
  async setup(ctx) {
    /** Forms we created: form id -> session id. Only these replies are ours. */
    const pending = new Map();

    const switchTo = (sessionID, agentID) => ctx.session.switchAgent({ sessionID, agent: agentID });

    /** Agents a session can switch to: not hidden, not subagent-only. */
    const choices = async () => {
      const list = await ctx.agent.list();
      const agents = Array.isArray(list) ? list : (list?.data ?? []);
      return agents.filter((agent) => !agent.hidden && agent.mode !== "subagent");
    };

    const pick = async ({ sessionID }) => {
      const agents = await choices();
      if (agents.length === 0) return;
      const session = await ctx.session.get({ sessionID });
      const form = await ctx.session.form.create({
        sessionID,
        title: "Switch agent",
        fields: [
          {
            key: "agent",
            type: "string",
            title: "Agent",
            required: true,
            default: agents.some((agent) => agent.id === session?.agent) ? session.agent : agents[0].id,
            options: agents.map((agent) => ({
              value: agent.id,
              label: agent.name ?? agent.id,
              description: agent.description || undefined,
            })),
          },
        ],
      });
      pending.set(form.id, sessionID);
    };

    const controller = new AbortController();
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ types: ["form.replied", "form.cancelled"], signal: controller.signal })) {
          const sessionID = pending.get(event.data?.id);
          if (!sessionID) continue;
          pending.delete(event.data.id);
          const agentID = event.type === "form.replied" ? event.data.answer?.agent : undefined;
          if (typeof agentID === "string") await switchTo(sessionID, agentID).catch((error) => console.error("agent-picker:", error));
        }
      } catch (error) {
        if (!controller.signal.aborted) console.error("agent-picker events:", error);
      }
    })();

    const registration = await ctx.command.transform((editor) => {
      for (const agent of DEFAULTS) {
        editor.add({ name: agent.name, description: agent.description, execute: ({ sessionID }) => switchTo(sessionID, agent.name) });
      }
      for (const name of PICKER_NAMES) {
        editor.add({ name, description: "Pick the agent for this session (mobile app only)", execute: pick });
      }
    });

    return async () => {
      controller.abort();
      await registration.dispose();
    };
  },
});
