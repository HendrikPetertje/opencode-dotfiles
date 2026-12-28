import { usePlugin } from '@opencode/plugin/tui';
import { type ScrollBoxRenderable, TextAttributes } from '@opentui/core';
import { useTerminalDimensions } from '@opentui/solid';
import { createSignal, For, Show } from 'solid-js';
import { describeTrigger, formatDateTime, relativeTime, type Trigger } from '../schedule.ts';
import { type Automation, sessionTitle } from '../state.ts';
import { DIALOG_CHROME, MODAL_MARGIN, MODAL_MIN, palette } from '../theme.ts';

export interface Actions {
  create: () => void;
  edit: (item: Automation) => void;
  toggle: (item: Automation) => void;
  runNow: (item: Automation) => void;
  remove: (item: Automation) => void;
  openSession: (item: Automation) => void;
  refresh: () => void;
}

const STATUS = { active: 'Active', paused: 'Paused', done: 'Done' } as const;

/** Master/detail list of automations with the keys to act on the selected one. */
export const AutomationsDialog = (props: { items: Automation[]; start: number; actions: Actions }) => {
  const ctx = usePlugin();
  const pal = () => palette(ctx.theme);
  const dims = useTerminalDimensions();
  const height = () => Math.max(MODAL_MIN, Math.min(28, dims().height - 2 * MODAL_MARGIN - DIALOG_CHROME));
  const [selected, setSelected] = createSignal(Math.max(0, Math.min(props.start, props.items.length - 1)));
  const current = (): Automation | undefined => props.items[selected()];
  let scroll: ScrollBoxRenderable | undefined;

  const move = (delta: number) => {
    const next = Math.max(0, Math.min(props.items.length - 1, selected() + delta));
    setSelected(next);
    scroll?.scrollTo(Math.max(0, next * 2 - Math.floor(height() / 3)));
  };
  const act = (run: (item: Automation) => void) => () => {
    const item = current();
    if (!item) return false;
    run(item);
  };

  ctx.keymap.layer(() => ({
    mode: 'global',
    priority: 10,
    commands: [
      { bind: 'j', run: () => move(1) },
      { bind: 'k', run: () => move(-1) },
      { bind: 'down', run: () => move(1) },
      { bind: 'up', run: () => move(-1) },
      { bind: 'g', run: () => move(-100000) },
      { bind: 'shift+g', run: () => move(100000) },
      { bind: 'home', run: () => move(-100000) },
      { bind: 'end', run: () => move(100000) },
      { bind: 'n', run: () => props.actions.create() },
      { bind: 'e', run: act(props.actions.edit) },
      { bind: 'return', run: act(props.actions.edit) },
      { bind: 'p', run: act(props.actions.toggle) },
      { bind: 'r', run: act(props.actions.runNow) },
      { bind: 'd', run: act(props.actions.remove) },
      { bind: 'o', run: act(props.actions.openSession) },
      { bind: 'ctrl+r', run: () => props.actions.refresh() },
    ],
  }));

  const statusColor = (item: Automation) =>
    item.status === 'active' ? pal().foam : item.status === 'paused' ? pal().gold : pal().muted;
  const glyph = (item: Automation) =>
    item.running ? '◐' : item.status === 'active' ? '●' : item.status === 'paused' ? '‖' : '✓';

  return (
    <box flexDirection="column" paddingLeft={2} paddingRight={2} height={height()}>
      <box flexDirection="row" flexShrink={0} gap={1}>
        <text fg={pal().iris} attributes={TextAttributes.BOLD}>
          Automations
        </text>
        <text fg={pal().muted}>{`${props.items.length} in total`}</text>
      </box>
      <box height={1} flexShrink={0} border={['top']} borderColor={pal().muted} />
      <Show
        when={props.items.length > 0}
        fallback={<text fg={pal().muted}>No automations yet. Press n to create one.</text>}
      >
        <box flexDirection="row" flexGrow={1} minHeight={0} gap={2}>
          <scrollbox ref={(el: ScrollBoxRenderable) => (scroll = el)} width={34} flexShrink={0} minHeight={0}>
            <For each={props.items}>
              {(item, index) => (
                <box
                  flexDirection="column"
                  paddingLeft={1}
                  paddingRight={1}
                  backgroundColor={index() === selected() ? pal().surface : undefined}
                  onMouseUp={() => setSelected(index())}
                >
                  <text fg={item.status === 'active' ? pal().text : pal().muted} wrapMode="none">
                    <span style={{ fg: statusColor(item) }}>{`${glyph(item)} `}</span>
                    {item.name}
                  </text>
                  <text fg={pal().muted} wrapMode="none">{`  ${describeTrigger(item.trigger as Trigger)}`}</text>
                </box>
              )}
            </For>
          </scrollbox>
          <Show when={current()}>{(item) => <Detail item={item()} />}</Show>
        </box>
      </Show>
      <box height={1} flexShrink={0} border={['top']} borderColor={pal().muted} />
      <text fg={pal().muted} flexShrink={0} wrapMode="word">
        {'esc close · ↑/↓ move · n new · e edit · p pause/resume · r run now · d delete · o open session · ^r refresh'}
      </text>
    </box>
  );
};

const Detail = (props: { item: Automation }) => {
  const ctx = usePlugin();
  const pal = () => palette(ctx.theme);
  const item = () => props.item;
  const action = () => item().action;
  const target = () => {
    const a = action();
    if (a.type !== 'prompt') return undefined;
    return a.to && 'session' in a.to && a.to.session ? sessionTitle(ctx, a.to.session) : undefined;
  };
  const body = () => {
    const a = action();
    return a.type === 'prompt' ? a.prompt : a.type === 'shell' ? a.command : a.code;
  };
  const summary = () => {
    const a = action();
    if (a.type === 'prompt') return target() ? `Sends a prompt to ${target()}` : 'Sends a prompt';
    return a.type === 'shell' ? 'Runs a shell command' : 'Runs a Code Mode program';
  };
  const line = (label: string, value: string | undefined) =>
    value === undefined ? null : (
      <box flexDirection="row" gap={1}>
        <text fg={pal().muted} flexShrink={0}>{`${label}:`}</text>
        <text fg={pal().text} wrapMode="word" flexShrink={1}>
          {value}
        </text>
      </box>
    );

  return (
    <scrollbox flexGrow={1} minHeight={0}>
      <text fg={pal().text} attributes={TextAttributes.BOLD} wrapMode="word">
        {item().name}
      </text>
      <text fg={pal().muted}>
        {`${STATUS[item().status]} · ${describeTrigger(item().trigger as Trigger)}${item().running ? ' · running' : ''}`}
      </text>
      <box height={1} />
      <text fg={pal().iris} attributes={TextAttributes.BOLD}>
        Action
      </text>
      <text fg={pal().muted}>{summary()}</text>
      <text fg={pal().text} wrapMode="word">
        {body()}
      </text>
      <box height={1} />
      <text fg={pal().iris} attributes={TextAttributes.BOLD}>
        Details
      </text>
      {line(
        'Next run',
        item().nextDueAt
          ? `${relativeTime(item().nextDueAt as number)} · ${formatDateTime(item().nextDueAt as number, item().tz)}`
          : item().status === 'active'
            ? 'on its event'
            : '—',
      )}
      {line(
        'Last run',
        item().lastRunAt
          ? `${relativeTime(item().lastRunAt as number)}${item().lastOutcome ? ` · ${item().lastOutcome}` : ''}`
          : 'never',
      )}
      {line('Runs', String(item().runCount))}
      {line('Runs in', ctx.ui.format.path(item().directory))}
      {line('Time zone', item().tz)}
      {line('Created by', sessionTitle(ctx, item().sessionID))}
      {item().expires ? line('Ends', formatDateTime(item().expires as number, item().tz)) : null}
      <Show when={item().lastOutput}>
        <box height={1} />
        <text fg={pal().iris} attributes={TextAttributes.BOLD}>
          Last output
        </text>
        <text fg={pal().muted} wrapMode="word">
          {item().lastOutput}
        </text>
      </Show>
    </scrollbox>
  );
};
