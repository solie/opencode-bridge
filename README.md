# OpenCode Bridge

Use a local [OpenCode](https://opencode.ai/) server from an Obsidian desktop sidebar. Choose a model, resume conversations, send a selection, and browse local Markdown history with links to vault notes. No build step or separate vault index required.

## Install

1. Install and configure OpenCode with your model provider. This plugin needs a server exposing `/api/session`, `/api/model` and `/api/session/{id}/prompt`. Servers with only the unprefixed `/session` API are not compatible.
2. Copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/opencode-bridge/` (adjust for a custom configuration folder). Reload Obsidian desktop 1.7.2 or newer and enable **OpenCode Bridge** under **Settings → Community plugins**.
3. In a terminal in the desired working directory, run `opencode serve --port 4096 --hostname 127.0.0.1`. Leave the process running.
4. Under **Settings → OpenCode Bridge**, check the server URL (default `http://127.0.0.1:4096`), working directory and optional server password. The basic-auth username is `opencode`.
5. Run **OpenCode Bridge: Open chat**. Choose a model or use the server default. If you see a 401, verify the password. For a 404, check the server API version and base URL.

## History and privacy

The active note body is not attached by default. The plugin may record links to active notes in local history. Automatic Markdown saving defaults to `OpenCode Chats/`; change the folder or disable automatic saving in settings. Sync pulls recent server sessions. Treat generated chat notes as managed files: updates can overwrite manual edits.

Use a trusted local server. The agent can access files, run commands and transmit content to your provider. Settings including any server password are stored in plaintext in `data.json`; prompts and conversations are cached in `history-cache.json` even when automatic Markdown saving is off. Do not publish these files. Review vault sync settings before use.
