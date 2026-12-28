import { type Actions, AutomationsDialog } from './components/AutomationsDialog.tsx';
import { draftOf, editDraft, newDraft } from './edit.ts';
import type { Trigger } from './schedule.ts';
import { type Automation, type Context, currentDirectory, loadAll, toastError, toastInfo } from './state.ts';

/** Loads the automations and shows the dialog with `selectedID` selected. Every change reopens it (no live update). */
export async function openAutomations(ctx: Context, selectedID?: string): Promise<void> {
  let items: Automation[];
  try {
    items = await loadAll(ctx);
  } catch (error) {
    toastError(ctx, error);
    return;
  }

  const reopen = (id?: string) => void openAutomations(ctx, id ?? selectedID);
  /** Runs one change, reports the result, and reopens the dialog on `id`. */
  const change = async (id: string | undefined, work: () => Promise<string | undefined>) => {
    try {
      const message = await work();
      if (message) toastInfo(ctx, message);
    } catch (error) {
      toastError(ctx, error);
    }
    reopen(id);
  };
  const api = ctx.client.experimental.automation;

  const actions: Actions = {
    create: () => {
      void change(undefined, async () => {
        const draft = await editDraft(ctx, newDraft(), 'New automation', 'Create');
        if (!draft) return undefined;
        const route = ctx.ui.router.current();
        const sessionID = route?.type === 'session' ? route.sessionID : undefined;
        const created = await api.create({
          name: draft.name,
          trigger: draft.trigger as never,
          action:
            draft.kind === 'shell' ? { type: 'shell', command: draft.text } : { type: 'prompt', prompt: draft.text },
          ...(sessionID ? { sessionID } : { directory: currentDirectory(ctx) }),
        });
        selectedID = created.id;
        return `Created "${created.name}"`;
      });
    },
    edit: (item) => {
      void change(item.id, async () => {
        const before = draftOf(item);
        const draft = await editDraft(ctx, before, 'Edit automation', 'Save');
        if (!draft) return undefined;
        const trigger = JSON.stringify(draft.trigger) !== JSON.stringify(before.trigger);
        const action =
          draft.text !== before.text
            ? item.action.type === 'shell'
              ? { type: 'shell' as const, command: draft.text }
              : item.action.type === 'prompt'
                ? { type: 'prompt' as const, prompt: draft.text, to: item.action.to as never }
                : undefined
            : undefined;
        if (draft.name === before.name && !trigger && !action) return undefined;
        await api.update({
          automationID: item.id,
          ...(draft.name !== before.name ? { name: draft.name } : {}),
          ...(trigger ? { trigger: draft.trigger as Trigger as never } : {}),
          ...(action ? { action } : {}),
        });
        return `Saved "${draft.name}"`;
      });
    },
    toggle: (item) => {
      void change(item.id, async () => {
        if (item.status === 'done') return 'Done automations cannot be resumed; edit the schedule instead.';
        if (item.status === 'paused') await api.resume({ automationID: item.id });
        else await api.pause({ automationID: item.id });
        return item.status === 'paused' ? `Resumed "${item.name}"` : `Paused "${item.name}"`;
      });
    },
    runNow: (item) => {
      void change(item.id, async () => {
        await api.run({ automationID: item.id });
        return `Started "${item.name}"`;
      });
    },
    remove: (item) => {
      void change(undefined, async () => {
        const ok = await ctx.ui.dialog.confirm({
          title: 'Delete automation',
          message: `Delete "${item.name}"? This cannot be undone.`,
          label: { confirm: 'Delete' },
        });
        if (!ok) {
          selectedID = item.id;
          return undefined;
        }
        await api.delete({ automationID: item.id });
        selectedID = undefined;
        return `Deleted "${item.name}"`;
      });
    },
    openSession: (item) => {
      const target =
        item.action.type === 'prompt' && item.action.to && 'session' in item.action.to
          ? item.action.to.session
          : undefined;
      const sessionID = item.sessionID ?? target;
      if (!sessionID) return toastError(ctx, 'This automation has no session.');
      ctx.ui.dialog.clear();
      ctx.ui.router.navigate({ type: 'session', sessionID });
    },
    refresh: () => reopen(selectedID),
  };

  const start = Math.max(
    0,
    items.findIndex((item) => item.id === selectedID),
  );
  ctx.ui.dialog.show(() => <AutomationsDialog items={items} start={start} actions={actions} />);
  ctx.ui.dialog.set({ size: 'xlarge', centered: true });
}
