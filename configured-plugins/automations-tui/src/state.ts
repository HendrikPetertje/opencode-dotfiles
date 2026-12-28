import type { Plugin } from '@opencode/plugin/tui';

export type Context = Plugin.Context;

export type Automation = Awaited<ReturnType<Context['client']['experimental']['automation']['list']>>[number];

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const toastError = (ctx: Context, error: unknown) =>
  ctx.ui.toast.show({ variant: 'error', title: 'Automations', message: errorText(error) });

export const toastInfo = (ctx: Context, message: string) =>
  ctx.ui.toast.show({ variant: 'success', title: 'Automations', message });

export const currentDirectory = (ctx: Context): string | undefined =>
  ctx.location?.directory ?? ctx.data.location.default()?.directory;

/**
 * The server lists automations per project directory, so ask once without a filter and once per known project
 * (and the current directory), then merge by id. Only fails when every request fails.
 */
export async function loadAll(ctx: Context): Promise<Automation[]> {
  const api = ctx.client.experimental.automation;
  const directories = new Set<string>();
  const here = currentDirectory(ctx);
  if (here) directories.add(here);
  for (const project of ctx.data.project.list()) directories.add(project.canonical);

  const results = await Promise.allSettled([
    api.list(),
    ...[...directories].map((directory) => api.list({ directory })),
  ]);
  const byID = new Map<string, Automation>();
  for (const result of results) {
    if (result.status === 'fulfilled') for (const item of result.value) byID.set(item.id, item);
  }
  const failed = results.find((result) => result.status === 'rejected');
  if (byID.size === 0 && failed?.status === 'rejected') throw failed.reason;
  return [...byID.values()].sort((a, b) => a.time.created - b.time.created);
}

export const sessionTitle = (ctx: Context, sessionID: string | undefined): string | undefined =>
  sessionID ? (ctx.data.session.get(sessionID)?.title ?? sessionID) : undefined;
