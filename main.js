/*
 * OpenCode Bridge - talk to `opencode serve` from an Obsidian sidebar.
 * Plain CommonJS on purpose: no build step, drop the folder in and enable.
 */
const {
  Plugin,
  ItemView,
  PluginSettingTab,
  Setting,
  MarkdownRenderer,
  Notice,
  requestUrl,
} = require("obsidian");

const STYLES = `.ocb-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 0;
  gap: 0;
  width: 100%;
  overflow: hidden;
}

.view-content.ocb-root {
  padding: 0;
}

.ocb-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  background: var(--background-secondary);
  border-bottom: 1px solid var(--background-modifier-border);
}

.ocb-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.ocb-title {
  font-size: var(--font-ui-small);
  font-weight: 600;
}

.ocb-status {
  font-size: var(--font-ui-smaller);
  color: var(--text-faint);
}

.ocb-status.ocb-error {
  color: var(--text-error);
}

.ocb-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ocb-select {
  flex: 1 1 120px;
  min-width: 0;
  height: 26px;
  font-size: var(--font-ui-smaller);
}

.ocb-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: var(--font-ui-smaller);
  white-space: nowrap;
}

.ocb-primary {
  background: var(--interactive-accent);
  color: var(--text-on-accent);
}

.ocb-primary:hover {
  background: var(--interactive-accent-hover);
}

.ocb-model-row {
  display: flex;
}

.ocb-model-select {
  width: 100%;
  height: 26px;
  font-size: var(--font-ui-smaller);
}

.ocb-messages {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
}

.ocb-msg {
  padding: 8px 10px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-primary-alt);
}

.ocb-msg.ocb-user {
  background: var(--background-secondary);
  border-color: transparent;
}

.ocb-msg-label {
  margin-bottom: 4px;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-faint);
}

.ocb-msg-body {
  font-size: var(--font-ui-small);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.ocb-msg-body > :first-child {
  margin-top: 0;
}

.ocb-msg-body > :last-child {
  margin-bottom: 0;
}

.ocb-msg-body pre {
  padding: 8px;
  border-radius: 6px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-primary);
  overflow-x: auto;
  font-size: var(--font-smaller);
}

.ocb-msg-body code {
  font-size: 0.9em;
}

.ocb-msg-body table {
  width: 100%;
  font-size: var(--font-ui-smaller);
}

.ocb-empty {
  margin-top: 24px;
  text-align: center;
  color: var(--text-faint);
  font-size: var(--font-ui-small);
}

.ocb-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 8px 0;
  padding: 10px 12px;
  border: 1px solid var(--background-modifier-border);
  border-radius: 8px;
  background: var(--background-secondary);
}

.ocb-form-title {
  font-size: var(--font-ui-smaller);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.ocb-form-q {
  font-weight: 600;
}

.ocb-form-desc {
  font-size: var(--font-ui-small);
  color: var(--text-muted);
}

.ocb-form-options {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ocb-form-option {
  width: 100%;
  text-align: left;
}

.ocb-form-input {
  width: 100%;
}

.ocb-footer {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px 10px;
  background: var(--background-secondary);
  border-top: 1px solid var(--background-modifier-border);
}

.ocb-input {
  width: 100%;
  min-height: 60px;
  max-height: 200px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--background-modifier-border);
  background: var(--background-primary);
  color: var(--text-normal);
  font-family: var(--font-interface);
  font-size: var(--font-ui-small);
  line-height: 1.4;
  resize: vertical;
}

.ocb-input:focus {
  outline: none;
  border-color: var(--interactive-accent);
  box-shadow: 0 0 0 1px var(--interactive-accent);
}

.ocb-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ocb-file-link {
  cursor: pointer;
  text-decoration: underline dotted;
}
`;

const VIEW_TYPE = "opencode-bridge-view";
const AUTH_USER = "opencode";
const POLL_MS = 700;
const TIMEOUT_MS = 15 * 60 * 1000;
const MAX_CONTEXT_CHARS = 12000;


const DEFAULTS = {
  baseUrl: "http://127.0.0.1:4096",
  password: "",
  directory: "",
  agent: "",
  model: "",
  attachNote: false,
  showProjectSessions: false,
  autoSaveChats: true,
  chatFolder: "OpenCode Chats",
  sessionID: "",
};

function slugifyTitle(text) {
  const slug = String(text || "chat")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "chat";
}

function isoTime(value) {
  if (!value) return new Date().toISOString();
  const d = typeof value === "number" ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function stripInjectedPromptContext(text) {
  const attachedNotes = [];
  let cleaned = String(text || "");
  const noteRe = /^Context from note ([^\n:]+):\n\n```markdown\n[\s\S]*?\n```\n\n/gm;
  cleaned = cleaned.replace(noteRe, (_, notePath) => {
    if (notePath) attachedNotes.push(notePath.trim());
    return "";
  });
  cleaned = cleaned.replace(/^Context from selection:\n\n```markdown\n[\s\S]*?\n```\n\n/gm, "");
  cleaned = cleaned.replace(/^<prior_chat_context>\n[\s\S]*?\n<\/prior_chat_context>\n\n/gm, "");
  return { text: cleaned.trim() || String(text || "").trim(), attachedNotes };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


function messageText(message) {
  if (message.type === "user") return message.text || "";
  if (message.type === "assistant") {
    return (message.content || [])
      .filter((part) => part.type === "text" && part.text)
      .map((part) => part.text)
      .join("\n\n");
  }
  return "";
}

class OpenCodeView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.messages = [];
    this.forms = [];
    this.busy = false;
    this.renderedSignature = "";
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return "OpenCode";
  }

  getIcon() {
    return "message-square";
  }

  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass("ocb-root");

    const header = root.createDiv({ cls: "ocb-header" });
    const titleRow = header.createDiv({ cls: "ocb-title-row" });
    titleRow.createSpan({ cls: "ocb-title", text: "OpenCode" });
    this.statusEl = titleRow.createSpan({ cls: "ocb-status", text: "idle" });

    const controls = header.createDiv({ cls: "ocb-controls" });
    this.sessionSelect = controls.createEl("select", { cls: "ocb-select dropdown" });
    this.sessionSelect.onchange = () => this.pickSession(this.sessionSelect.value, false);
    this.loadButton = controls.createEl("button", { text: "Load", cls: "ocb-btn" });
    this.loadButton.onclick = () => this.pickSession(this.sessionSelect.value, true);
    this.newButton = controls.createEl("button", { text: "New", cls: "ocb-btn" });
    this.newButton.onclick = () => this.plugin.resetSession(this);
    this.noteButton = controls.createEl("button", { text: "Note", cls: "ocb-btn", attr: { title: "Open or save this chat as a vault note" } });
    this.noteButton.onclick = () => this.openCurrentNote();
    this.syncButton = controls.createEl("button", { text: "Sync", cls: "ocb-btn", attr: { title: "Sync all vault sessions from OpenCode server to the configured chat folder" } });
    this.syncButton.onclick = () => this.plugin.syncAllSessionsToVault(this);
    this.stopButton = controls.createEl("button", { text: "Stop", cls: "ocb-btn" });
    this.stopButton.onclick = () => this.stop();
    this.stopButton.disabled = true;

    const modelRow = header.createDiv({ cls: "ocb-model-row" });
    this.modelSelect = modelRow.createEl("select", { cls: "ocb-select ocb-model-select" });
    this.modelSelect.onchange = () => this.pickModel(this.modelSelect.value);

    this.messagesEl = root.createDiv({ cls: "ocb-messages" });
    this.registerDomEvent(this.messagesEl, "click", (evt) => {
      const link = evt.target.closest("a.internal-link");
      if (!link) return;
      evt.preventDefault();
      const href = link.getAttribute("data-href") || link.getAttribute("href");
      if (href) this.app.workspace.openLinkText(href, "", false);
    });

    const footer = root.createDiv({ cls: "ocb-footer" });
    this.inputEl = footer.createEl("textarea", {
      cls: "ocb-input",
      attr: { placeholder: "Ask OpenCode. Enter sends, Shift+Enter newline, ↑/↓ history.", rows: "3" },
    });
    this.promptHistoryIndex = -1;
    this.draftInput = "";
    this.inputEl.oninput = () => {
      this.promptHistoryIndex = -1;
    };
    this.inputEl.onkeydown = (evt) => {
      if (evt.key === "Enter" && !evt.shiftKey) {
        evt.preventDefault();
        this.send();
        return;
      }
      if (evt.key === "ArrowUp" && !evt.shiftKey && !evt.altKey && !evt.ctrlKey && !evt.metaKey) {
        const val = this.inputEl.value;
        const pos = this.inputEl.selectionStart;
        const end = this.inputEl.selectionEnd;
        if (pos === end && !val.slice(0, pos).includes("\n")) {
          const prompts = this.plugin.getPromptHistory();
          if (!prompts.length) return;
          evt.preventDefault();
          if (this.promptHistoryIndex === -1) {
            this.draftInput = val;
            this.promptHistoryIndex = prompts.length - 1;
          } else if (this.promptHistoryIndex > 0) {
            this.promptHistoryIndex -= 1;
          }
          this.inputEl.value = prompts[this.promptHistoryIndex];
          this.inputEl.setSelectionRange(this.inputEl.value.length, this.inputEl.value.length);
        }
        return;
      }
      if (evt.key === "ArrowDown" && !evt.shiftKey && !evt.altKey && !evt.ctrlKey && !evt.metaKey) {
        if (this.promptHistoryIndex === -1) return;
        const val = this.inputEl.value;
        const pos = this.inputEl.selectionStart;
        const end = this.inputEl.selectionEnd;
        if (pos === end && !val.slice(end).includes("\n")) {
          const prompts = this.plugin.getPromptHistory();
          evt.preventDefault();
          if (this.promptHistoryIndex < prompts.length - 1) {
            this.promptHistoryIndex += 1;
            this.inputEl.value = prompts[this.promptHistoryIndex];
          } else {
            this.promptHistoryIndex = -1;
            this.inputEl.value = this.draftInput || "";
          }
          this.inputEl.setSelectionRange(this.inputEl.value.length, this.inputEl.value.length);
        }
      }
    };
    const actions = footer.createDiv({ cls: "ocb-actions" });
    this.sendButton = actions.createEl("button", { text: "Send", cls: "ocb-btn ocb-primary" });
    this.sendButton.onclick = () => this.send();
    this.insertButton = actions.createEl("button", { text: "Insert", cls: "ocb-btn" });
    this.insertButton.onclick = () => this.insertLastReply();
    this.contextButton = actions.createEl("button", {
      cls: "ocb-btn",
      attr: { title: "Toggle whole active note as context for each prompt" },
    });
    this.contextButton.onclick = async () => {
      this.plugin.settings.attachNote = !this.plugin.settings.attachNote;
      await this.plugin.saveSettings();
      this.updateContextLabel();
    };
    this.selectionButton = actions.createEl("button", {
      text: "Selection",
      cls: "ocb-btn",
      attr: { title: "Copy current editor selection into the input box" },
    });
    this.selectionButton.onclick = () => this.insertSelection();
    this.updateContextLabel();

    this.renderMessages();
    await this.loadSessionList();
    await this.loadModels();
    if (this.plugin.settings.sessionID) {
      const local = this.plugin.getLocalSession(this.plugin.settings.sessionID);
      if (local && local.messages && local.messages.length) {
        this.messages = this.plugin.hydrateLocalMessages(local.messages);
        this.renderedSignature = "";
        this.renderMessages();
      }
      this.setStatus("loading history");
      try {
        await this.refresh(true);
        await this.loadSessionModel();
        this.setStatus(this.plugin.settings.sessionID ? "idle" : "new chat");
      } catch (err) {
        if (local && local.messages && local.messages.length) {
          this.setStatus("local history (offline)");
        } else {
          this.setStatus(String(err.message || err), true);
        }
      }
    }
  }

  async openCurrentNote() {
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) {
      new Notice("OpenCode: no active session to save");
      return;
    }
    const meta = this.remoteSessionMeta && this.remoteSessionMeta.get(sessionID);
    if (this.messages.length) {
      await this.plugin.persistSession(sessionID, meta || null, this.messages, { writeNote: true });
    }
    await this.plugin.openSessionNote(sessionID);
  }

  async loadSessionList() {
    const merged = new Map();
    for (const local of this.plugin.listLocalSessions()) {
      merged.set(local.sessionID, {
        id: local.sessionID,
        title: local.title || "untitled",
        updated: new Date(local.updated || local.created || 0).getTime(),
        source: "local",
      });
    }
    this.remoteSessionMeta = new Map();
    let serverError = null;
    try {
      const res = await this.plugin.api("GET", "/api/session?limit=50");
      if (res.status < 400) {
        const all = (res.json && res.json.data) || [];
        const data = this.plugin.filterVaultSessions(all);
        for (const session of data) {
          this.remoteSessionMeta.set(session.id, session);
          const when = session.time && (session.time.updated || session.time.created);
          const ts = when ? new Date(when).getTime() : 0;
          const prev = merged.get(session.id);
          merged.set(session.id, {
            id: session.id,
            title: session.title || (prev && prev.title) || "untitled",
            updated: Math.max(ts, prev ? prev.updated : 0),
            source: prev ? "synced" : "server",
          });
        }
      } else {
        serverError = this.plugin.errorText(res);
      }
    } catch (err) {
      serverError = (err && (err.message || err)) || "offline";
    }

    const list = [...merged.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0));
    this.sessionSelect.empty();
    this.sessionSelect.createEl("option", { text: "- select session -", attr: { value: "" } });
    if (!list.length) {
      this.sessionSelect.createEl("option", { text: "no sessions yet", attr: { value: "", disabled: "true" } });
      if (serverError) this.setStatus(`history: ${serverError}`, true);
      return;
    }
    for (const item of list) {
      const dateStr = item.updated ? new Date(item.updated).toLocaleDateString() : "";
      const tag = item.source === "local" ? " [local]" : "";
      const label = `${item.title}${tag}${dateStr ? " - " + dateStr : ""}`;
      this.sessionSelect.createEl("option", { text: label, attr: { value: item.id } });
    }
    this.sessionSelect.value = this.plugin.settings.sessionID || "";
    if (serverError) {
      this.setStatus(`offline (${list.length} local)`);
    }
    // New chat stays empty: never auto-load the newest session here.
  }

  async loadModels() {
    const dir = this.plugin.settings.directory;
    if (!dir) return;
    try {
      const query = `?location%5Bdirectory%5D=${encodeURIComponent(dir)}`;
      const res = await this.plugin.api("GET", `/api/model${query}`);
      if (res.status >= 400) return;
      const models = ((res.json && res.json.data) || [])
        .filter((model) => !model.type || model.type === "chat")
        .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
      this.modelSelect.empty();
      this.modelSelect.createEl("option", { text: "server default model", attr: { value: "" } });
      for (const model of models) {
        const value = `${model.providerID}/${model.id}`;
        const label = `${model.name || model.id} (${model.providerID})`;
        this.modelSelect.createEl("option", { text: label, attr: { value } });
      }
      this.setModelSelect(this.plugin.settings.model || "");
    } catch (err) {
      this.setStatus(`models: ${err.message || err}`, true);
    }
  }

  setModelSelect(value) {
    if (!this.modelSelect) return;
    const has = [...this.modelSelect.options].some((opt) => opt.value === value);
    this.modelSelect.value = has ? value : "";
  }

  async pickModel(value) {
    if (!value) return;
    this.plugin.settings.model = value;
    await this.plugin.saveSettings();
    const slash = value.indexOf("/");
    const providerID = value.slice(0, slash);
    const id = value.slice(slash + 1);
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) {
      this.setStatus(`model for new chats: ${id}`);
      return;
    }
    const res = await this.plugin.api("POST", `/api/session/${sessionID}/model`, {
      model: { providerID, id },
    });
    if (res.status >= 400) {
      this.setStatus(this.plugin.errorText(res), true);
    } else {
      this.setStatus(`model: ${id}`);
    }
  }

  async loadSessionModel() {
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) return;
    const res = await this.plugin.api("GET", `/api/session/${sessionID}`);
    if (res.status >= 400) return;
    const model = res.json && res.json.data && res.json.data.model;
    if (model && model.providerID && model.id) {
      this.plugin.settings.model = `${model.providerID}/${model.id}`;
      this.setModelSelect(this.plugin.settings.model);
    }
  }

  async pickSession(sessionID, force = false) {
    if (!sessionID) {
      this.setStatus("pick a session first", true);
      return;
    }
    if (this.busy) return;
    if (!force && sessionID === this.plugin.settings.sessionID) return;
    this.plugin.settings.sessionID = sessionID;
    await this.plugin.saveSettings();
    const local = this.plugin.getLocalSession(sessionID);
    this.messages = local && local.messages ? this.plugin.hydrateLocalMessages(local.messages) : [];
    this.renderedSignature = "";
    this.renderMessages();
    if (local && local.model) {
      this.setModelSelect(local.model);
    }
    this.setStatus(local ? "syncing history" : "loading history");
    try {
      await this.plugin.adoptSession(sessionID).catch(() => {});
      const state = await this.refresh(true);
      if (state === "local_only") {
        this.setStatus("local archive (send to continue)");
      } else {
        await this.loadSessionModel().catch(() => {});
        this.setStatus("idle");
      }
    } catch (err) {
      if (local && local.messages && local.messages.length) {
        this.setStatus("local history (offline)");
      } else {
        this.setStatus(String(err.message || err), true);
      }
    }
  }

  onClose() {
    this.busy = false;
  }

  updateContextLabel() {
    if (!this.contextButton) return;
    const on = !!this.plugin.settings.attachNote;
    this.contextButton.setText(on ? "Context: note" : "Context: off");
    this.contextButton.toggleClass("ocb-primary", on);
  }

  insertSelection() {
    const editor = this.plugin.getEditor();
    const selected = editor ? editor.getSelection() : "";
    if (!selected) {
      new Notice("OpenCode: nothing selected");
      return;
    }
    this.inputEl.value = selected;
    this.inputEl.focus();
    this.inputEl.setSelectionRange(selected.length, selected.length);
  }

  setStatus(text, isError = false) {
    this.statusEl.setText(text);
    this.statusEl.toggleClass("ocb-error", isError);
  }

  async send() {
    const text = this.inputEl.value.trim();
    if (!text || this.busy) return;
    const generation = this.plugin.viewGeneration;
    this.plugin.pushPromptHistory(text);
    this.promptHistoryIndex = -1;
    this.draftInput = "";
    this.inputEl.value = "";
    this.busy = true;
    this.sendButton.disabled = true;
    this.sessionSelect.disabled = true;
    this.stopButton.disabled = false;
    this.setStatus("sending");
    try {
      const sessionID = await this.plugin.ensureSession();
      if (generation !== this.plugin.viewGeneration) return;
      if (this.plugin.createdSession) {
        this.plugin.createdSession = false;
        await this.plugin.api("PATCH", `/api/session/${sessionID}`, { title: text.slice(0, 60) });
      }
      this.plugin.recordActiveContext(sessionID);
      await this.loadSessionList();
      this.sessionSelect.value = sessionID;
      this.setModelSelect(this.plugin.settings.model || "");
      const prompt = await this.plugin.buildPrompt(text);
      if (generation !== this.plugin.viewGeneration) return;
      const res = await this.plugin.api("POST", `/api/session/${sessionID}/prompt`, { text: prompt });
      if (res.status >= 400) throw new Error(this.plugin.errorText(res));
      if (generation !== this.plugin.viewGeneration) return;
      this.messages = [];
      this.renderedSignature = "";
      await this.pollUntilIdle(generation);
      if (generation !== this.plugin.viewGeneration) return;
      const meta = this.remoteSessionMeta && this.remoteSessionMeta.get(sessionID);
      await this.plugin.persistSession(sessionID, meta || { title: text.slice(0, 60) }, this.messages);
      await this.loadSessionList();
    } catch (err) {
      if (generation === this.plugin.viewGeneration) {
        this.setStatus(String(err.message || err), true);
        new Notice(`OpenCode: ${err.message || err}`);
      }
    } finally {
      if (generation === this.plugin.viewGeneration) {
        this.busy = false;
        this.sendButton.disabled = false;
        this.sessionSelect.disabled = false;
        this.stopButton.disabled = true;
        this.updateContextLabel();
      }
    }
  }

  async pollUntilIdle(generation) {
    const deadline = Date.now() + TIMEOUT_MS;
    let stable = 0;
    while (this.busy && generation === this.plugin.viewGeneration && Date.now() < deadline) {
      const changed = await this.refresh();
      if (this.forms && this.forms.length) {
        // the turn is parked on a question; polling cannot end it
        this.busy = false;
        this.sendButton.disabled = false;
        this.stopButton.disabled = true;
        this.setStatus("waiting for answer");
        return;
      }
      const last = this.messages[this.messages.length - 1];
      if (last && last.type === "idle") {
        const outcome = last.outcome || "succeeded";
        this.setStatus(outcome === "succeeded" ? "done" : outcome, outcome === "failed");
        return;
      }
      const terminal =
        last && last.type === "assistant" && ["stop", "error", "length"].includes(last.finish);
      if (terminal) {
        // idle marker can be missing on interrupted sessions; settle after no change
        stable = changed ? 0 : stable + 1;
        this.setStatus(last.finish === "error" ? "error" : "done", last.finish === "error");
        if (stable >= 3) return;
      } else {
        stable = 0;
        if (changed) this.setStatus("streaming");
      }
      await sleep(POLL_MS);
    }
    if (this.busy && generation === this.plugin.viewGeneration) this.setStatus("timed out", true);
  }

  async refresh(persist = false) {
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) return false;
    // newest 200, then reversed: long sessions show recent turns, not the oldest ones
    const res = await this.plugin.api("GET", `/api/session/${sessionID}/message?order=desc&limit=200`);
    if (res.status === 404) {
      const local = this.plugin.getLocalSession(sessionID);
      if (local && local.messages && local.messages.length) {
        this.messages = this.plugin.hydrateLocalMessages(local.messages);
        this.forms = [];
        this.renderedSignature = "";
        this.renderMessages();
        return "local_only";
      }
      this.plugin.settings.sessionID = "";
      await this.plugin.saveSettings();
      this.messages = [];
      this.renderedSignature = "";
      this.renderMessages();
      return false;
    }
    if (res.status >= 400) throw new Error(this.plugin.errorText(res));
    const data = ((res.json && res.json.data) || []).slice().reverse();
    // a question tool parks the turn until the form is answered; without it the
    // poll loop can only spin, because no message ever reaches a terminal finish
    this.forms = await this.loadForms(sessionID);
    const signature = JSON.stringify([
      data.map((m) => { const t = messageText(m); return [m.id, m.type, t.length, t.slice(0, 32)]; }),
      this.forms.map((f) => f.id),
    ]);
    this.messages = data;
    const changed = signature !== this.renderedSignature;
    if (changed) {
      this.renderedSignature = signature;
      this.renderMessages();
    }
    if (persist && data.length) {
      const meta = this.remoteSessionMeta && this.remoteSessionMeta.get(sessionID);
      await this.plugin.persistSession(sessionID, meta || null, data);
    }
    return changed;
  }

  async loadForms(sessionID) {
    try {
      const res = await this.plugin.api("GET", `/api/session/${sessionID}/form`);
      if (res.status >= 400) return [];
      return (res.json && res.json.data) || [];
    } catch (err) {
      return [];
    }
  }

  renderMessages() {
    const el = this.messagesEl;
    el.empty();
    let shown = 0;
    for (const message of this.messages) {
      if (message.type === "idle") continue;
      const text = messageText(message);
      if (!text) continue;
      shown++;
      const wrap = el.createDiv({ cls: `ocb-msg ocb-${message.type}` });
      const label = wrap.createDiv({ cls: "ocb-msg-label" });
      label.setText(message.type === "user" ? "you" : message.model ? message.model.id : "opencode");
      const body = wrap.createDiv({ cls: "ocb-msg-body" });
      MarkdownRenderer.render(this.app, text, body, "", this);
      if (message.type === "assistant") this.plugin.linkifyFiles(body);
    }
    if (!shown && !(this.forms && this.forms.length)) {
      el.createDiv({ cls: "ocb-empty", text: "No messages yet. Ask something below." });
    }
    this.renderForms(el);
    el.scrollTop = el.scrollHeight;
  }

  renderForms(el) {
    if (!this.forms || !this.forms.length) return;
    for (const form of this.forms) {
      const box = el.createDiv({ cls: "ocb-form" });
      box.createDiv({ cls: "ocb-form-title", text: form.title || "OpenCode is asking" });
      for (const field of form.fields || []) {
        if (field.hidden) continue;
        if (field.title) box.createDiv({ cls: "ocb-form-q", text: field.title });
        if (field.description) box.createDiv({ cls: "ocb-form-desc", text: field.description });
        const row = box.createDiv({ cls: "ocb-form-options" });
        for (const option of field.options || []) {
          const btn = row.createEl("button", { text: option.label || option.value, cls: "ocb-btn ocb-form-option" });
          if (option.description) btn.title = option.description;
          btn.onclick = () => this.answerForm(form, field, option.value);
        }
        if (field.custom) {
          const input = row.createEl("input", { cls: "ocb-form-input", attr: { type: "text", placeholder: "type an answer" } });
          const send = row.createEl("button", { text: "Send", cls: "ocb-btn ocb-primary" });
          send.onclick = () => {
            const value = input.value.trim();
            if (value) this.answerForm(form, field, value);
          };
        }
      }
    }
  }

  async answerForm(form, field, value) {
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) return;
    const generation = this.plugin.viewGeneration;
    this.setStatus("answering");
    try {
      const res = await this.plugin.api("POST", `/api/session/${sessionID}/form/${form.id}/reply`, {
        answer: { [field.key]: value },
      });
      if (res.status >= 400) throw new Error(this.plugin.errorText(res));
      this.forms = this.forms.filter((f) => f.id !== form.id);
      this.renderedSignature = "";
      this.busy = true;
      this.sendButton.disabled = true;
      this.stopButton.disabled = false;
      await this.pollUntilIdle(generation);
      if (generation !== this.plugin.viewGeneration) return;
      const meta = this.remoteSessionMeta && this.remoteSessionMeta.get(sessionID);
      await this.plugin.persistSession(sessionID, meta || null, this.messages);
    } catch (err) {
      if (generation === this.plugin.viewGeneration) {
        this.setStatus(String(err.message || err), true);
      }
    } finally {
      if (generation === this.plugin.viewGeneration) {
        this.busy = false;
        this.sendButton.disabled = false;
        this.stopButton.disabled = true;
      }
    }
  }

  async stop() {
    const sessionID = this.plugin.settings.sessionID;
    if (!sessionID) return;
    this.busy = false;
    try {
      await this.plugin.api("POST", `/api/session/${sessionID}/interrupt`);
      this.setStatus("interrupted");
    } catch (err) {
      this.setStatus(String(err.message || err), true);
    }
  }

  insertLastReply() {
    const reply = [...this.messages].reverse().find((m) => m.type === "assistant");
    const text = reply ? messageText(reply) : "";
    if (!text) {
      new Notice("OpenCode: no reply to insert");
      return;
    }
    const editor = this.plugin.getEditor();
    if (!editor) {
      new Notice("OpenCode: no active editor");
      return;
    }
    editor.replaceSelection(text);
  }
}

class OpenCodeSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "OpenCode Bridge" });

    containerEl.createEl("p", {
      text: "Start the server with `opencode serve --port 4096 --hostname 127.0.0.1`, then enter the server password if required.",
    });

    new Setting(containerEl)
      .setName("Server URL")
      .setDesc("Base URL of the running opencode server.")
      .addText((text) =>
        text
          .setPlaceholder("http://127.0.0.1:4096")
          .setValue(this.plugin.settings.baseUrl)
          .onChange(async (value) => {
            this.plugin.settings.baseUrl = value.trim().replace(/\/+$/, "");
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Server password")
      .setDesc("Optional. Stored in plaintext in this plugin’s data.json.")
      .addText((text) => {
        text.inputEl.type = "password";
        text
          .setPlaceholder("paste password")
          .setValue(this.plugin.settings.password)
          .onChange(async (value) => {
            this.plugin.settings.password = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Working directory")
      .setDesc("Project directory the server runs in. Empty uses the vault folder.")
      .addText((text) =>
        text
          .setPlaceholder("/path/to/project")
          .setValue(this.plugin.settings.directory)
          .onChange(async (value) => {
            this.plugin.settings.directory = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Agent")
      .setDesc("Optional agent id, for example build or plan.")
      .addText((text) =>
        text
          .setPlaceholder("build")
          .setValue(this.plugin.settings.agent)
          .onChange(async (value) => {
            this.plugin.settings.agent = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default model")
      .setDesc("provider/model. The chat header picker writes this value; empty uses the server default.")
      .addText((text) =>
        text
          .setPlaceholder("freellmapi/auto")
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Attach current note")
      .setDesc("When nothing is selected, send the whole active note as context.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.attachNote).onChange(async (value) => {
          this.plugin.settings.attachNote = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Show all project sessions")
      .setDesc("Include sessions started outside this vault (TUI, desktop, other folders in the project). Picking one adds it to this vault's history.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showProjectSessions).onChange(async (value) => {
          this.plugin.settings.showProjectSessions = value;
          await this.plugin.saveSettings();
          const view = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
          if (view && view.view && view.view.loadSessionList) await view.view.loadSessionList();
        })
      );

    new Setting(containerEl)
      .setName("Auto-save chats to vault")
      .setDesc("Save conversations as local Markdown notes (with wikilinks to active notes) so history works offline and appears in Backlinks and Graph View.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoSaveChats).onChange(async (value) => {
          this.plugin.settings.autoSaveChats = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Chat history folder")
      .setDesc("Vault-relative folder where OpenCode chat transcripts are saved.")
      .addText((text) =>
        text
          .setPlaceholder("OpenCode Chats")
          .setValue(this.plugin.settings.chatFolder)
          .onChange(async (value) => {
            this.plugin.settings.chatFolder = value.trim().replace(/^\/+|\/+$/g, "") || "OpenCode Chats";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Sync server sessions to vault")
      .setDesc(`Pull vault sessions from OpenCode server into ${this.plugin.settings.chatFolder}/ and local offline cache.`)
      .addButton((button) =>
        button.setButtonText("Sync now").onClick(async () => {
          const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
          await this.plugin.syncAllSessionsToVault(leaf ? leaf.view : null);
        })
      );

    new Setting(containerEl)
      .setName("New chat")
      .setDesc(`Current session: ${this.plugin.settings.sessionID || "none"}. Past sessions stay in ${this.plugin.settings.chatFolder}/ and on the server.`)
      .addButton((button) =>
        button.setButtonText("New").onClick(async () => {
          await this.plugin.resetSession(null);
          this.display();
        })
      );
  }
}

module.exports = class OpenCodeBridge extends Plugin {
  async onload() {
    await this.loadSettings();
    this.cachePath = `${this.manifest.dir || `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/history-cache.json`;
    await this.loadHistoryCache();
    this.injectStyles();
    this.createdSession = false;
    this.pendingPriorContext = "";
    this.viewGeneration = 0;

    this.registerView(VIEW_TYPE, (leaf) => new OpenCodeView(leaf, this));

    this.addRibbonIcon("message-square", "OpenCode chat", () => this.activateView());

    this.addCommand({
      id: "open-chat",
      name: "Open chat",
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: "open-chat-note",
      name: "Open current chat note",
      callback: async () => {
        const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
        if (leaf && leaf.view && leaf.view.openCurrentNote) {
          await leaf.view.openCurrentNote();
        } else if (this.settings.sessionID) {
          await this.openSessionNote(this.settings.sessionID);
        } else {
          new Notice("OpenCode: no active session");
        }
      },
    });

    this.addCommand({
      id: "sync-sessions",
      name: "Sync OpenCode sessions to vault",
      callback: async () => {
        const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
        await this.syncAllSessionsToVault(leaf ? leaf.view : null);
      },
    });

    this.addCommand({
      id: "send-selection",
      name: "Send selection to chat",
      editorCallback: async (editor) => {
        const selected = editor.getSelection();
        if (!selected) {
          new Notice("OpenCode: nothing selected");
          return;
        }
        const view = await this.activateView();
        view.inputEl.value = selected;
        view.inputEl.focus();
      },
    });

    this.addSettingTab(new OpenCodeSettingTab(this.app, this));
  }

  onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE);
    const style = document.getElementById("opencode-bridge-styles");
    if (style) style.remove();
  }

  injectStyles() {
    if (document.getElementById("opencode-bridge-styles")) return;
    const style = document.createElement("style");
    style.id = "opencode-bridge-styles";
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  async activateView() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
    return leaf.view;
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    if (!this.settings.directory) this.settings.directory = this.vaultPath();
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  vaultPath() {
    const adapter = this.app.vault.adapter;
    if (!adapter) return "";
    if (adapter.basePath) return adapter.basePath;
    if (typeof adapter.getBasePath === "function") return adapter.getBasePath();
    if (typeof adapter.getFullPath === "function") {
      const full = adapter.getFullPath("");
      if (full) return full.replace(/\/+$/, "");
    }
    return "";
  }

  vaultKey() {
    return this.vaultPath() || this.app.vault.getName();
  }

  /**
   * The model writes paths as inline code or bare text, not as wikilinks.
   * Turn any that resolve to a single vault file into clickable internal links.
   */
  linkifyFiles(el) {
    const inline = [];
    el.querySelectorAll("code").forEach((code) => {
      if (code.closest("pre")) return;
      const raw = code.textContent.trim();
      if (raw) inline.push([code, raw]);
    });

    const textNodes = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement && node.parentElement.closest("a, code, pre")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    for (const [code, raw] of inline) {
      const file = this.resolveFile(raw);
      if (!file) continue;
      const a = this.makeFileLink(file, raw);
      code.replaceWith(a);
    }

    const pathRe = /(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8}/g;
    for (const node of textNodes) {
      const text = node.nodeValue;
      if (!text || !text.includes("/")) continue;
      const matches = [...text.matchAll(pathRe)];
      if (!matches.length) continue;
      const frag = document.createDocumentFragment();
      let last = 0;
      for (const match of matches) {
        const raw = match[0];
        const file = this.resolveFile(raw);
        if (!file) continue;
        frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        frag.appendChild(this.makeFileLink(file, raw));
        last = match.index + raw.length;
      }
      if (!last) continue;
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.replaceWith(frag);
    }
  }

  makeFileLink(file, label) {
    const a = document.createElement("a");
    a.className = "internal-link ocb-file-link";
    a.setAttribute("data-href", file.path);
    a.setAttribute("href", file.path);
    a.textContent = label;
    return a;
  }

  resolveFile(raw) {
    const clean = raw
      .trim()
      .replace(/^[\[(<'"`]+/, "")
      .replace(/[\])>.,;:'"`]+$/, "")
      .replace(/^\.?\//, "")
      .replace(/\/+$/, "");
    if (!clean || !clean.includes(".")) return null;
    const vault = this.app.vault;
    const direct = vault.getAbstractFileByPath(clean);
    if (direct && direct.extension) return direct;

    const hits = vault
      .getFiles()
      .filter((f) => f.path === clean || f.path.endsWith("/" + clean));
    return hits.length === 1 ? hits[0] : null;
  }

  async loadHistoryCache() {
    this.history = { version: 1, prompts: [], sessions: {} };
    try {
      const raw = await this.app.vault.adapter.read(this.cachePath);
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        this.history = {
          version: 1,
          prompts: Array.isArray(parsed.prompts) ? parsed.prompts.filter((p) => typeof p === "string" && p.trim()) : [],
          sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
        };
      }
    } catch (err) {
      /* first run: no cache yet */
    }
  }

  async saveHistoryCache() {
    try {
      await this.app.vault.adapter.write(this.cachePath, JSON.stringify(this.history, null, 2));
    } catch (err) {
      new Notice("OpenCode: could not save history cache.");
    }
  }

  getPromptHistory() {
    const prompts = (this.history && Array.isArray(this.history.prompts)) ? this.history.prompts : [];
    if (prompts.length) return prompts;
    // Fallback seed from local session user messages if prompt list is empty
    const seeded = [];
    for (const s of this.listLocalSessions().slice().reverse()) {
      for (const m of s.messages || []) {
        if (m.type !== "user" || !m.text) continue;
        const clean = stripInjectedPromptContext(m.text).text;
        if (clean && seeded[seeded.length - 1] !== clean) seeded.push(clean);
      }
    }
    return seeded.slice(-100);
  }

  pushPromptHistory(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    if (!this.history) this.history = { version: 1, prompts: [], sessions: {} };
    if (!Array.isArray(this.history.prompts)) this.history.prompts = [];
    if (this.history.prompts[this.history.prompts.length - 1] !== clean) {
      this.history.prompts.push(clean);
      if (this.history.prompts.length > 100) {
        this.history.prompts = this.history.prompts.slice(-100);
      }
      this.saveHistoryCache();
    }
  }

  getLocalSession(sessionID) {
    if (!sessionID || !this.history || !this.history.sessions) return null;
    return this.history.sessions[sessionID] || null;
  }

  listLocalSessions() {
    if (!this.history || !this.history.sessions) return [];
    return Object.values(this.history.sessions).sort(
      (a, b) => new Date(b.updated || b.created || 0).getTime() - new Date(a.updated || a.created || 0).getTime()
    );
  }

  hydrateLocalMessages(localMessages) {
    return (localMessages || []).map((m, idx) => {
      if (m.type === "user") {
        return { id: m.id || `local-u-${idx}`, type: "user", text: m.text || "" };
      }
      return {
        id: m.id || `local-a-${idx}`,
        type: "assistant",
        model: m.model ? { id: m.model } : undefined,
        content: [{ type: "text", text: m.text || "" }],
        finish: "stop",
      };
    });
  }

  filterVaultSessions(all) {
    const vaultName = this.app.vault.getName();
    const vaultKey = this.vaultKey();
    const projectDir = this.settings.directory;
    return (all || []).filter((session) => {
      const meta = session.metadata || {};
      if (meta.source === "opencode-bridge" && (meta.vaultPath ? meta.vaultPath === vaultKey : meta.vault === vaultName)) {
        return true;
      }
      if (!this.settings.showProjectSessions || !projectDir) return false;
      const at = (session.location && session.location.directory) || "";
      return at === projectDir || at.startsWith(projectDir + "/");
    });
  }

  async ensureFolder(folderPath) {
    const clean = String(folderPath || "").replace(/^\/+|\/+$/g, "");
    if (!clean) return;
    const parts = clean.split("/");
    let cur = "";
    for (const part of parts) {
      cur = cur ? `${cur}/${part}` : part;
      try {
        const exists = await this.app.vault.adapter.exists(cur);
        if (!exists) await this.app.vault.adapter.mkdir(cur);
      } catch (err) {
        /* ignore race if already exists */
      }
    }
  }

  recordActiveContext(sessionID) {
    if (!sessionID) return;
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "md") return;
    const chatFolder = (this.settings.chatFolder || "OpenCode Chats").replace(/^\/+|\/+$/g, "");
    if (file.path.startsWith(chatFolder + "/")) return;
    if (!this.history) this.history = { version: 1, prompts: [], sessions: {} };
    const existing = this.history.sessions[sessionID] || {
      sessionID,
      title: "untitled",
      model: this.settings.model || "",
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
      contextNotes: [],
      messages: [],
    };
    const notes = new Set(existing.contextNotes || []);
    notes.add(file.path);
    existing.contextNotes = [...notes];
    this.history.sessions[sessionID] = existing;
  }

  extractVaultLinksFromText(text) {
    const found = new Set();
    if (!text) return [];
    const stripped = String(text).replace(/```[\s\S]*?```/g, " ");
    const inlineRe = /`([^`\n]+)`/g;
    for (const m of stripped.matchAll(inlineRe)) {
      const f = this.resolveFile(m[1]);
      if (f && f.extension === "md") found.add(f.path);
    }
    const pathRe = /(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.md/g;
    for (const m of stripped.matchAll(pathRe)) {
      const f = this.resolveFile(m[0]);
      if (f && f.extension === "md") found.add(f.path);
    }
    const wikiRe = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
    for (const m of stripped.matchAll(wikiRe)) {
      const raw = m[1].trim();
      const f = this.resolveFile(raw.endsWith(".md") ? raw : raw + ".md");
      if (f && f.extension === "md") found.add(f.path);
    }
    return [...found];
  }

  async persistSession(sessionID, remoteMeta, messages, opts = {}) {
    if (!sessionID) return null;
    const writeNote = opts.writeNote !== undefined ? opts.writeNote : !!this.settings.autoSaveChats;
    if (!this.history) this.history = { version: 1, prompts: [], sessions: {} };
    const prev = this.history.sessions[sessionID] || {};
    const normalized = [];
    const noteSet = new Set(prev.contextNotes || []);
    let detectedModel = prev.model || this.settings.model || "";

    for (const m of messages || []) {
      if (!m || m.type === "idle") continue;
      const text = messageText(m);
      if (!text) continue;
      const modelId = m.type === "assistant" && m.model
        ? (m.model.providerID ? `${m.model.providerID}/${m.model.id}` : m.model.id)
        : "";
      if (modelId) detectedModel = modelId;
      const ts = m.time && (m.time.created || m.time.updated) ? isoTime(m.time.created || m.time.updated) : null;
      if (m.type === "user") {
        const parsed = stripInjectedPromptContext(text);
        for (const np of parsed.attachedNotes) {
          const resolved = this.resolveFile(np);
          if (resolved && resolved.extension === "md") noteSet.add(resolved.path);
        }
        for (const p of this.extractVaultLinksFromText(parsed.text)) noteSet.add(p);
      } else {
        for (const p of this.extractVaultLinksFromText(text)) noteSet.add(p);
      }
      normalized.push({
        id: m.id || "",
        type: m.type,
        text,
        model: modelId || "",
        created: ts,
      });
    }


    const firstUser = normalized.find((m) => m.type === "user");
    const fallbackTitle = firstUser ? stripInjectedPromptContext(firstUser.text).text.slice(0, 60) : "untitled";
    const title = (remoteMeta && remoteMeta.title) || (prev.title && prev.title !== "untitled" ? prev.title : fallbackTitle) || "untitled";
    const created = isoTime((remoteMeta && remoteMeta.time && remoteMeta.time.created) || prev.created || Date.now());
    const updated = isoTime((remoteMeta && remoteMeta.time && remoteMeta.time.updated) || Date.now());
    const chatFolder = (this.settings.chatFolder || "OpenCode Chats").replace(/^\/+|\/+$/g, "") || "OpenCode Chats";
    const datePrefix = created.slice(0, 10);
    const shortId = String(sessionID).replace(/[^A-Za-z0-9]/g, "").slice(-8) || "local";
    const notePath = prev.notePath || `${chatFolder}/${datePrefix}_${slugifyTitle(title)}_${shortId}.md`;

    const entry = {
      sessionID,
      title,
      model: detectedModel,
      created,
      updated,
      notePath,
      contextNotes: [...noteSet].sort(),
      messages: normalized,
    };
    this.history.sessions[sessionID] = entry;
    await this.saveHistoryCache();

    if (writeNote && normalized.length > 0) {
      try {
        await this.ensureFolder(chatFolder);
        const md = this.renderChatMarkdown(entry);
        await this.app.vault.adapter.write(notePath, md);
      } catch (err) {
        new Notice("OpenCode: could not write chat note.");
      }
    }
    return entry;
  }

  renderChatMarkdown(entry) {
    const fm = [
      "---",
      "type: opencode-chat",
      `session_id: ${JSON.stringify(entry.sessionID)}`,
      `title: ${JSON.stringify(entry.title)}`,
      `model: ${JSON.stringify(entry.model || "")}`,
      `created: ${JSON.stringify(entry.created)}`,
      `updated: ${JSON.stringify(entry.updated)}`,
      `message_count: ${entry.messages.length}`,
      `context_notes: ${JSON.stringify(entry.contextNotes || [])}`,
      "tags: [opencode-chat]",
      "---",
      "",
      `# ${entry.title}`,
      "",
      `- **Session:** \`${entry.sessionID}\``,
      `- **Model:** \`${entry.model || "default"}\``,
      `- **Updated:** ${entry.updated}`,
      "",
    ];

    const hasLinks = (entry.contextNotes && entry.contextNotes.length);
    if (hasLinks) {
      fm.push("## Linked Context", "");
      for (const np of entry.contextNotes || []) {
        const noExt = np.endsWith(".md") ? np.slice(0, -3) : np;
        fm.push(`- Note: [[${noExt}]]`);
      }
      fm.push("");
    }

    fm.push("## Transcript", "");
    for (const m of entry.messages || []) {
      if (m.type === "user") {
        const parsed = stripInjectedPromptContext(m.text);
        fm.push("### You", "");
        if (parsed.attachedNotes.length) {
          for (const np of parsed.attachedNotes) {
            const noExt = np.endsWith(".md") ? np.slice(0, -3) : np;
            fm.push(`> *Attached note:* [[${noExt}]]`);
          }
          fm.push("");
        }
        fm.push(parsed.text, "");
      } else {
        const who = m.model ? `OpenCode (${m.model})` : "OpenCode";
        fm.push(`### ${who}`, "", m.text, "");
      }
    }
    return fm.join("\n");
  }

  async openSessionNote(sessionID) {
    const entry = this.getLocalSession(sessionID);
    if (!entry || !entry.notePath) {
      new Notice("OpenCode: send or load a message first before opening the chat note");
      return;
    }
    const exists = await this.app.vault.adapter.exists(entry.notePath);
    if (!exists && entry.messages && entry.messages.length) {
      await this.ensureFolder(this.settings.chatFolder || "OpenCode Chats");
      await this.app.vault.adapter.write(entry.notePath, this.renderChatMarkdown(entry));
    }
    await this.app.workspace.openLinkText(entry.notePath, "", false);
  }

  async syncAllSessionsToVault(view) {
    if (view) view.setStatus("syncing sessions...");
    try {
      const res = await this.api("GET", "/api/session?limit=50");
      if (res.status >= 400) throw new Error(this.errorText(res));
      const all = (res.json && res.json.data) || [];
      const matched = this.filterVaultSessions(all);
      let synced = 0;
      for (const session of matched) {
        const mRes = await this.api("GET", `/api/session/${session.id}/message?order=desc&limit=200`);
        if (mRes.status >= 400) continue;
        const msgs = ((mRes.json && mRes.json.data) || []).slice().reverse();
        if (!msgs.length) continue;
        await this.persistSession(session.id, session, msgs, { writeNote: true });
        synced++;
      }
      const folder = this.settings.chatFolder || "OpenCode Chats";
      new Notice(`OpenCode: synced ${synced} session(s) to ${folder}/`);
      if (view) {
        view.setStatus(`synced ${synced} to ${folder}/`);
        await view.loadSessionList();
      }
    } catch (err) {
      const msg = String((err && err.message) || err);
      new Notice(`OpenCode sync failed: ${msg}`);
      if (view) view.setStatus(`sync failed: ${msg}`, true);
    }
  }

  getEditor() {
    const active = this.app.workspace.activeEditor;
    return active && active.editor ? active.editor : null;
  }

  async buildPrompt(text) {
    const parts = [];
    if (this.pendingPriorContext) {
      parts.push(`<prior_chat_context>\n${this.pendingPriorContext}\n</prior_chat_context>`);
      this.pendingPriorContext = "";
    }
    // Document context is opt-in. Selection goes through "Send selection to chat".
    if (this.settings.attachNote) {
      const file = this.app.workspace.getActiveFile();
      if (file && file.extension === "md") {
        const editor = this.getEditor();
        let raw = "";
        if (editor) {
          raw = editor.getValue();
        } else {
          try {
            raw = await this.app.vault.cachedRead(file);
          } catch (err) {
            raw = "";
          }
        }
        if (raw) {
          const body = raw.slice(0, MAX_CONTEXT_CHARS);
          parts.push(`Context from note ${file.path}:\n\n\`\`\`markdown\n${body}\n\`\`\``);
        }
      }
    }
    parts.push(text);
    return parts.join("\n\n");
  }

  authHeader() {
    const raw = `${AUTH_USER}:${this.settings.password}`;
    return `Basic ${btoa(raw)}`;
  }

  async api(method, path, body) {
    const headers = this.settings.password ? { Authorization: this.authHeader() } : {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return requestUrl({
      url: `${this.settings.baseUrl}${path}`,
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      throw: false,
    });
  }

  errorText(res) {
    if (res.status === 401) {
      return "authentication failed. Paste the password printed by `opencode serve`.";
    }
    try {
      const json = res.json || JSON.parse(res.text);
      return json.message || json.error || `HTTP ${res.status}`;
    } catch (err) {
      return `HTTP ${res.status}`;
    }
  }

  async ensureSession() {
    let inheritedLocal = null;
    if (this.settings.sessionID) {
      const check = await this.api("GET", `/api/session/${this.settings.sessionID}`);
      if (check.status < 400) {
        const meta = (check.json && check.json.data && check.json.data.metadata) || {};
        if (meta.source !== "opencode-bridge" || meta.vaultPath !== this.vaultKey()) {
          await this.api("PATCH", `/api/session/${this.settings.sessionID}`, {
            metadata: {
              source: "opencode-bridge",
              vault: this.app.vault.getName(),
              vaultPath: this.vaultKey(),
            },
          });
        }
        return this.settings.sessionID;
      }
      // Server lost this session: carry forward recent local turns into a new server session
      inheritedLocal = this.getLocalSession(this.settings.sessionID);
      if (inheritedLocal && inheritedLocal.messages && inheritedLocal.messages.length) {
        const recent = inheritedLocal.messages.slice(-6).map((m) => {
          const role = m.type === "user" ? "User" : "Assistant";
          const txt = m.type === "user" ? stripInjectedPromptContext(m.text).text : m.text;
          return `${role}: ${txt.slice(0, 1200)}`;
        });
        this.pendingPriorContext = recent.join("\n\n").slice(0, 6000);
      }
      this.settings.sessionID = "";
      await this.saveSettings();
    }
    const payload = {
      title: (inheritedLocal && inheritedLocal.title) || `Obsidian: ${this.app.vault.getName()}`,
      location: { directory: this.settings.directory || this.vaultPath() },
      metadata: {
        source: "opencode-bridge",
        vault: this.app.vault.getName(),
        vaultPath: this.vaultKey(),
      },
    };
    if (this.settings.agent) payload.agent = this.settings.agent;
    if (this.settings.model) {
      const slash = this.settings.model.indexOf("/");
      if (slash > 0) {
        payload.model = {
          providerID: this.settings.model.slice(0, slash),
          id: this.settings.model.slice(slash + 1),
        };
      }
    }
    const res = await this.api("POST", "/api/session", payload);
    if (res.status >= 400) throw new Error(this.errorText(res));
    const data = res.json && res.json.data;
    if (!data || !data.id) throw new Error("server did not return a session id");
    this.settings.sessionID = data.id;
    this.createdSession = !inheritedLocal;
    await this.saveSettings();
    if (inheritedLocal) {
      // Carry forward context notes to the newly created continuation session
      this.history.sessions[data.id] = {
        ...inheritedLocal,
        sessionID: data.id,
        updated: new Date().toISOString(),
      };
      await this.saveHistoryCache();
    }
    return data.id;
  }

  async adoptSession(sessionID) {
    await this.api("PATCH", `/api/session/${sessionID}`, {
      metadata: {
        source: "opencode-bridge",
        vault: this.app.vault.getName(),
        vaultPath: this.vaultKey(),
      },
    });
  }

  async resetSession(view) {
    if (!view) {
      const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
      view = leaf && leaf.view;
    }
    // Bump generation so an in-flight send/answer cannot persist into this new chat.
    this.viewGeneration += 1;
    if (view && view.busy) await view.stop();
    this.pendingPriorContext = "";
    this.createdSession = false;
    this.settings.sessionID = "";
    await this.saveSettings();
    if (view) {
      view.busy = false;
      view.forms = [];
      view.messages = [];
      view.renderedSignature = "";
      view.renderMessages();
      view.sendButton.disabled = false;
      view.sessionSelect.disabled = false;
      view.stopButton.disabled = true;
      view.setStatus("new chat");
      await view.loadSessionList();
      view.sessionSelect.value = "";
      view.updateContextLabel();
    }
  }
};
