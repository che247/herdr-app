import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, panes, run, openOverlay, theme, window, shared, layout, settings, focused, nextCommand, setShared } from "herdr";

const PIXEL = "PxPlus IBM VGA 8x16";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Tabs extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.history = {};
    this.armed = false;
    this.confirming = false;
    this.observeTabs();
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "prefix") this.arm(cx);
      }
    });
    this.pressed = null;
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  // The last two focused panes across every space and tab, shared so any layout's tab bar can toggle.
  observePane() {
    const f = focused();
    if (this.armed || !f?.pane) return;
    const h = shared("user.pane.last") ?? {};
    if (h.current?.pane === f.pane) return;
    setShared("user.pane.last", { current: { pane: f.pane, tab: f.tab, space: f.space }, previous: h.current ?? null });
  }

  // Prefix-l: back to the last active pane, switching space and tab as needed.
  lastPane() {
    const prev = shared("user.pane.last")?.previous;
    const space = prev && spaces().find(s => s.id === prev.space);
    if (!space?.tabs.some(tab => tab.id === prev.tab) || !panes().some(p => p.pane === prev.pane)) return false;
    if (!space.active) run("space.select", { id: space.id });
    if (!space.tabs.find(tab => tab.id === prev.tab)?.active) run("tab.select", { id: prev.tab });
    run("pane.focus", { pane: prev.pane });
    return true;
  }

  // Observe all tab changes, including mouse clicks and existing shortcuts.
  observeTabs() {
    this.observePane();
    for (const space of spaces()) {
      const current = space.tabs.find(tab => tab.active)?.id;
      if (!current) continue;
      const record = this.history[space.id] ?? { current, previous: null };
      if (record.current !== current) {
        if (space.tabs.some(tab => tab.id === record.current)) record.previous = record.current;
        record.current = current;
      }
      if (record.previous === current || !space.tabs.some(tab => tab.id === record.previous)) record.previous = null;
      this.history[space.id] = record;
    }
  }

  arm(cx, target) {
    if (this.armed) { this.release(cx); return; }
    this.observeTabs();
    this.target = target ?? focused();
    this.tabNumber = "";
    this.numberAttempt = null;
    this.armed = true;
    this.confirming = false;
    this.handle.focus();
    cx.notify();
  }

  release(cx) {
    this.armed = false;
    this.numberAttempt = null;
    this.confirming = false;
    const f = this.target;
    // Return keyboard focus before splitting, opening a prompt, or selecting a tab.
    if (f?.pane && panes().some(p => p.pane === f.pane)) run("pane.focus", { pane: f.pane });
    else if (f?.terminal) run("pane.focus", { terminal: f.terminal });
    cx.notify();
  }

  prefixKey(e, cx) {
    if (!this.armed) return;
    cx.stop_propagation();
    if (e.is_held) return;
    if (e.keystroke === "ctrl-b" || e.key === "escape") { this.release(cx); return; }
    if (e.keystroke === "ctrl-t") { this.prefixAction("ctrl-t", cx); return; }
    if (e.modifiers.control || e.modifiers.alt || e.modifiers.platform) return;
    this.prefixAction(e.key_char || (e.modifiers.shift ? e.key.toUpperCase() : e.key), cx);
  }

  prefixAction(key, cx) {
    const f = this.target;
    if (/^[0-9]$/.test(key)) {
      this.tabNumber += key;
      const tabs = spaces().find(s => s.id === f?.space)?.tabs ?? [];
      const matches = tabs.map((_, i) => String(i + 1)).filter(n => n.startsWith(this.tabNumber));
      if (!matches.length) { this.release(cx); return; }
      // Single digits are immediate unless they also begin a larger tab number.
      if (matches.length === 1 && matches[0] === this.tabNumber) { this.selectNumber(cx); return; }
      const attempt = this.numberAttempt = {};
      cx.timer.after(650, cx => {
        if (this.armed && this.numberAttempt === attempt) this.selectNumber(cx);
      });
      return;
    }
    if (this.tabNumber) {
      if (key === "enter") this.selectNumber(cx);
      else this.release(cx);
      return;
    }
    if (key === "x" && f?.pane) {
      this.release(cx);
      openOverlay({ mod: "user-pane-confirm", kind: "dialog", width: 420, height: 190,
        props: { title: "Close pane?", detail: "This ends the terminal in this pane. Y confirms; N or Escape cancels.", command: { name: "pane.close", args: { pane: f.pane } } } });
      return;
    }
    if (key === "ctrl-t" && f?.pane) {
      this.release(cx);
      run("pane.zoom", { pane: f.pane });
      return;
    }
    this.release(cx);
    if (key === "c") run("tab.new", f?.space ? { space: f.space } : {});
    else if (key === "n" || key === "p") run(key === "n" ? "tab.next" : "tab.prev");
    else if (key === "l") {
      if (this.lastPane()) return;
      const previous = this.history[f?.space]?.previous;
      const space = spaces().find(s => s.id === f?.space);
      if (previous && space?.tabs.some(tab => tab.id === previous)) run("tab.select", { id: previous });
    }
    else if ((key === "v" || key === "h") && f?.pane) run("pane.split", { pane: f.pane, direction: key === "v" ? "right" : "down" });
    else if ((key === "," || key === "T") && f?.tab) run("tab.rename", { id: f.tab });
    else if (key === "P" && f?.pane) openOverlay({ mod: "user-pane-rename", kind: "dialog", width: 440, height: 210, props: { pane: f.pane, title: "Rename pane", value: shared("user.pane.names")?.[f.pane] ?? "", hint: "Leave empty to restore the automatic name." } });
    else if (key === "W" && f?.space) run("space.rename", { id: f.space });
    else if (key === "g") {
      const root = layout();
      if (find(root, "panel") && find(root, "panel-body") && find(root, "changes")) {
        const panel = find(root, "panel"), body = find(root, "panel-body");
        if (!panel.hidden && body.active === "changes") run("layout.hide", { id: "panel" });
        else {
          run("layout.select", { stack: "panel-body", child: "changes" });
          run("layout.show", { id: "panel" });
        }
      } else openOverlay({ mod: "user-changes", kind: "dialog", width: 0.85, height: 0.85 });
    }
  }

  selectNumber(cx) {
    const tab = spaces().find(s => s.id === this.target?.space)?.tabs[Number(this.tabNumber) - 1];
    this.release(cx);
    if (tab) run("tab.select", { id: tab.id });
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    this.observeTabs();
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const all = panes();
    const item = (c, i) => {
      const program = all.find(p => p.tab === c.id && p.program?.agent)?.program ?? all.find(p => p.tab === c.id)?.program;
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      // A plain shell's icon says nothing every tab doesn't; agents and programs keep theirs.
      const showIcon = Boolean(program?.icon) && (program.agent || !(program.shell || program.key === "program" || /^wsl/i.test(program.key ?? "")));
      return h_flex().id(`tab-${c.id}`).relative().h(28).pl(8).pr(c.active ? 6 : 10).gap(7).rounded(6).items_center().flex_none().text_size(12.5)
        .border_1().border_color(c.active ? t.border : t.chrome).bg(c.active ? t.raised : t.chrome).text_color(c.active ? t.foreground : t.muted)
        .when(!c.active, el => el.hover(s => s.bg(t.hover).text_color(t.foreground)))
        .when(c.active, el => el.child(div().absolute().left(8).right(8).bottom(-1).h(2).rounded(1).bg(t.accent)))
        .when(i < 9, el => el.child(div().flex_none().font_family(PIXEL).text_size(16).line_height("16px").text_color(c.active ? t.accent : t.dim).child(String(i + 1))))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .when(showIcon, el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)))
        .child(div().max_w(170).truncate().when(c.active, el => el.font_medium()).child(name))
        .when(c.zoomed, el => el.child(svg("mods/pane/zoom.svg").size(11).flex_none().text_color(t.dim)))
        .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).p(2).rounded(4).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)).tooltip("Close tab").on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(26).px(8).gap(6).flex_none().items_center().rounded(6)
        .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.dim)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => {
          if (on) run("layout.hide", { id: "panel" });
          else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
        }).child(svg(icon).size(14)).child(label);
    };
    const divider = () => div().w(1).h(16).mx(4).flex_none().bg(t.border);
    return h_flex().id("pixel-tabs").track_focus(this.handle)
      .on_key_down((e, cx) => this.prefixKey(e, cx))
      .size_full().min_w(0).px(10).pl(lightsPadding).gap(2).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(2).overflow_x_scrollbar().children(shown.map(item))
        .child(button("tab-new", svg("mods/workspace-chrome/plus.svg").size(14), () => openOverlay({ mod: "pixel-new-menu", kind: "popup", width: 250, height: 512 })).ml(2).tooltip("New tab or agent")))
      .child(divider())
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .when(w?.buttons, el => el.child(divider()).child(button("minimize", w.platform === "windows" ? svg("mods/tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
