/**
 * Native TUI for OpenCode automations: `/automation-tui` opens a list with details and keys to create, edit, pause,
 * resume, run and delete them. Everything goes through the client's `experimental.automation` API; no server half.
 */
import { Plugin } from '@opencode/plugin/tui';
import { setupApp } from './src/app.tsx';

export default Plugin.define({ id: 'automations-tui', setup: setupApp });
