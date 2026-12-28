import { openAutomations } from './open.tsx';
import type { Context } from './state.ts';

/** Registers `/automation-tui` (slash command and palette entry). Returns nothing to clean up: the host drops the layer. */
export function setupApp(context: Context) {
  // `bind` is left off on purpose; set one in cli.json under keybinds by command id "automations-tui.open".
  context.keymap.layer(() => ({
    mode: 'global',
    commands: [
      {
        id: 'automations-tui.open',
        title: 'Automations',
        description: 'List, create, edit, pause, run and delete automations',
        group: 'Automations',
        palette: true,
        slash: { name: 'automation-tui', aliases: ['automations-tui'] },
        run: () => void openAutomations(context),
      },
    ],
    bindings: ['automations-tui.open'],
  }));
}
