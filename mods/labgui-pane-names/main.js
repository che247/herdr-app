import { View, div } from "gpui-kit";
import { props, shared, setShared, spaces, run } from "herdr";

// Apply names through Herdr so its background writer preserves other UI state.
export default class PaneNames extends View {
  init(_props, cx) {
    const request = props();
    cx.timer.after(1, () => {
      const space = spaces().find((space) => space.id === request.space);
      const tab = space?.tabs.find((tab) => tab.name === request.name);
      if (!tab) return;
      setShared("user.pane.names", { ...(shared("user.pane.names") ?? {}), ...request.names });
      // Leave the helper before closing it so Herd never selects a neighbor.
      run("tab.select", { id: request.returnTab });
      run("tab.close", { id: tab.id, confirmed: true });
    });
  }

  render() { return div().child("Restoring labgui pane names…"); }
}
