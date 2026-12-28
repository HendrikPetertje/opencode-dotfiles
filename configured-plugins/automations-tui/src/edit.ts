import {
  cronToDays,
  DAY_NAMES,
  daysToCron,
  describeTrigger,
  formatDays,
  parseDays,
  parseTime,
  type Trigger,
} from './schedule.ts';
import { type Automation, type Context, toastError } from './state.ts';

export interface Draft {
  name: string;
  trigger: Trigger;
  /** The prompt, or the command of a shell action. Code actions are not edited here. */
  text: string;
  kind: 'prompt' | 'shell' | 'code';
}

export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const newDraft = (): Draft => ({
  name: '',
  trigger: { type: 'cron', cron: '0 9 * * 1-5', tz: timezone() },
  text: '',
  kind: 'prompt',
});

export function draftOf(item: Automation): Draft {
  const action = item.action;
  const trigger = (item.trigger.type === 'event' ? item.trigger : { ...item.trigger, tz: item.tz }) as Trigger;
  return {
    name: item.name,
    trigger,
    kind: action.type,
    text: action.type === 'prompt' ? action.prompt : action.type === 'shell' ? action.command : action.code,
  };
}

const shorten = (text: string, max = 60) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

type Kind = 'once' | 'interval' | 'days' | 'cron';

const kindOf = (trigger: Trigger): Kind =>
  trigger.type === 'at'
    ? 'once'
    : trigger.type === 'every'
      ? 'interval'
      : trigger.type === 'cron' && cronToDays(trigger.cron)
        ? 'days'
        : 'cron';

/** Asks until `parse` accepts the answer; undefined when the user cancels. */
async function askUntil<T>(
  ctx: Context,
  options: { title: string; description: string; placeholder?: string; value?: string },
  parse: (text: string) => T | undefined,
): Promise<T | undefined> {
  let value = options.value;
  for (;;) {
    const answer = await ctx.ui.dialog.prompt({ ...options, value });
    if (answer === undefined) return undefined;
    const parsed = parse(answer.trim());
    if (parsed !== undefined) return parsed;
    ctx.ui.toast.show({ variant: 'warning', title: 'Automations', message: `Not understood: ${answer}` });
    value = answer;
  }
}

/** Picks a schedule type, then asks for its details. Undefined when cancelled. */
export async function askSchedule(ctx: Context, current: Trigger): Promise<Trigger | undefined> {
  const tz = current.type === 'event' ? timezone() : (current.tz ?? timezone());
  const kind = await ctx.ui.dialog.select<Kind>({
    title: 'Schedule',
    current: kindOf(current),
    options: [
      { title: 'Once', value: 'once', description: 'one time, at a moment or after a delay' },
      { title: 'Interval', value: 'interval', description: 'every N minutes, hours or days' },
      { title: 'Days', value: 'days', description: 'chosen weekdays at a time of day' },
      { title: 'Cron', value: 'cron', description: 'a cron expression' },
    ],
  });
  if (!kind) return undefined;

  if (kind === 'once') {
    const at = await askUntil(
      ctx,
      {
        title: 'Run once',
        description: 'A delay such as "in 20 minutes", or a local time such as 2026-10-27T09:00',
        value: current.type === 'at' ? current.at : '',
      },
      (text) => text || undefined,
    );
    return at === undefined ? undefined : { type: 'at', at, tz };
  }
  if (kind === 'interval') {
    const every = await askUntil(
      ctx,
      {
        title: 'Run every',
        description: 'For example "30 minutes", "2 hours" or "1 day"',
        value: current.type === 'every' ? current.every : '',
      },
      (text) => (/^\d+(\.\d+)?\s*[a-z]+$/i.test(text) ? text : undefined),
    );
    return every === undefined ? undefined : { type: 'every', every, tz };
  }
  if (kind === 'days') {
    const known = current.type === 'cron' ? cronToDays(current.cron) : undefined;
    const days = await askUntil(
      ctx,
      {
        title: 'Days',
        description: `${DAY_NAMES.join(', ')}; ranges like mon-fri; or weekdays, weekends, daily`,
        value: known
          ? formatDays(known.days)
              .replace(/^Weekdays$/, 'weekdays')
              .replace(/^Daily$/, 'daily')
          : 'weekdays',
      },
      parseDays,
    );
    if (days === undefined) return undefined;
    const time = await askUntil(
      ctx,
      {
        title: 'Time of day',
        description: '24-hour clock, for example 09:00',
        value: known ? `${String(known.hour).padStart(2, '0')}:${String(known.minute).padStart(2, '0')}` : '09:00',
      },
      parseTime,
    );
    return time === undefined ? undefined : { type: 'cron', cron: daysToCron({ days, ...time }), tz };
  }
  const cron = await askUntil(
    ctx,
    {
      title: 'Cron expression',
      description: 'Five fields: minute hour day-of-month month day-of-week',
      value: current.type === 'cron' ? current.cron : '0 9 * * 1-5',
    },
    (text) => (text.split(/\s+/).length === 5 ? text : undefined),
  );
  return cron === undefined ? undefined : { type: 'cron', cron, tz };
}

/** A small menu that edits a draft field by field until the user saves. Undefined when cancelled. */
export async function editDraft(
  ctx: Context,
  draft: Draft,
  title: string,
  saveLabel: string,
): Promise<Draft | undefined> {
  const next = { ...draft };
  type Choice = 'name' | 'schedule' | 'text' | 'save';
  let last: Choice = 'name';
  for (;;) {
    const choice: Choice | undefined = await ctx.ui.dialog.select<Choice>({
      title,
      current: last,
      options: [
        { title: 'Name', value: 'name', description: next.name || '(required)' },
        {
          title: 'Schedule',
          value: 'schedule',
          description: describeTrigger(next.trigger),
          disabled: next.trigger.type === 'event',
        },
        {
          title: next.kind === 'shell' ? 'Command' : 'Prompt',
          value: 'text',
          description:
            next.kind === 'code' ? 'Code actions are edited by the agent' : shorten(next.text) || '(required)',
          disabled: next.kind === 'code',
        },
        { title: saveLabel, value: 'save', description: 'esc cancels without saving' },
      ],
    });
    if (!choice) return undefined;
    last = choice;
    if (choice === 'name') {
      const name = await ctx.ui.dialog.prompt({ title: 'Name', value: next.name, placeholder: 'Summarize open PRs' });
      if (name?.trim()) next.name = name.trim();
    } else if (choice === 'schedule') {
      next.trigger = (await askSchedule(ctx, next.trigger)) ?? next.trigger;
    } else if (choice === 'text') {
      const text = await ctx.ui.dialog.prompt({
        title: next.kind === 'shell' ? 'Command' : 'Prompt',
        description: next.kind === 'shell' ? 'The shell command to run' : 'What the agent is asked to do on each run',
        value: next.text,
      });
      if (text?.trim()) next.text = text.trim();
    } else if (!next.name.trim() || !next.text.trim()) {
      toastError(ctx, 'A name and a prompt are required.');
    } else {
      return next;
    }
  }
}
