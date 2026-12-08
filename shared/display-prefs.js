// Display preferences for every Access Day page: text size, contrast, motion and spacing.
//
// The visitor sets them with the "Display" menu in the page header, and on the planner
// the assistant can set them too (website_set_display). They are saved in this browser
// only, under one key, so the planner and the venue sites on the same origin share them.
// They hold no personal data.

/**
 * Each preference, its allowed values (the first is the default) and the words the menu
 * shows.
 */
export const DISPLAY_OPTIONS = {
  text: {
    label: "Text size",
    values: { standard: "Standard", large: "Large", larger: "Larger" },
  },
  contrast: {
    label: "Contrast",
    values: { standard: "Standard", high: "High contrast" },
  },
  motion: {
    label: "Motion",
    values: { standard: "Standard", reduced: "Reduce motion" },
  },
  spacing: {
    label: "Text spacing",
    values: { standard: "Standard", wide: "Wider, easier to read" },
  },
};

const STORAGE_KEY = "access-day-display";

/**
 * Reads, checks, saves and applies the display preferences.
 */
export class DisplayPrefs {
  /**
   * The default value of every preference.
   */
  static defaults() {
    return Object.fromEntries(Object.entries(DISPLAY_OPTIONS).map(([key, option]) => [key, Object.keys(option.values)[0]]));
  }

  /**
   * Check a partial set of preferences.
   *
   * :param changes: Some of {text, contrast, motion, spacing}.
   * :return: {ok: true} or {ok: false, reason, field}.
   */
  static check(changes) {
    for (const [key, value] of Object.entries(changes || {})) {
      if (value === undefined) {
        continue;
      }
      const option = DISPLAY_OPTIONS[key];
      if (!option) {
        return { ok: false, reason: `There is no display setting called "${key}".`, field: key };
      }
      if (!Object.hasOwn(option.values, value)) {
        return { ok: false, reason: `${option.label} can be ${Object.keys(option.values).join(" or ")}.`, field: key };
      }
    }
    return { ok: true };
  }

  /**
   * The saved preferences, or the defaults when none are saved or storage is blocked.
   */
  static load() {
    const prefs = DisplayPrefs.defaults();
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "{}");
      for (const key of Object.keys(prefs)) {
        if (DisplayPrefs.check({ [key]: saved[key] }).ok && saved[key] !== undefined) {
          prefs[key] = saved[key];
        }
      }
    } catch {
      // Storage can be blocked or hold something else. The defaults are fine.
    }
    return prefs;
  }

  /**
   * Change some preferences, save them and show them on the page.
   *
   * :param changes: Some of {text, contrast, motion, spacing}.
   * :return: {ok: true, display} or {ok: false, reason, field}.
   */
  static set(changes) {
    const check = DisplayPrefs.check(changes);
    if (!check.ok) {
      return check;
    }
    const prefs = { ...DisplayPrefs.current() };
    for (const [key, value] of Object.entries(changes || {})) {
      if (value !== undefined) {
        prefs[key] = value;
      }
    }
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Without storage the change still applies until the page reloads.
      DisplayPrefs.unsaved = prefs;
    }
    DisplayPrefs.apply(prefs);
    return { ok: true, display: prefs };
  }

  /**
   * The preferences in use now.
   */
  static current() {
    return DisplayPrefs.unsaved || DisplayPrefs.load();
  }

  /**
   * Put the preferences on the <html> element as data attributes, which the stylesheet
   * reads, and update the menu's radio buttons.
   */
  static apply(prefs) {
    if (typeof document === "undefined") {
      return;
    }
    const root = document.documentElement;
    for (const [key, value] of Object.entries(prefs)) {
      root.dataset[key] = value;
    }
    for (const input of document.querySelectorAll(".display-menu input[type=radio]")) {
      input.checked = prefs[input.name.replace("display-", "")] === input.value;
    }
  }

  /**
   * Build the "Display" menu in #display-controls, when the page has one, and apply the
   * saved preferences.
   */
  static mount() {
    if (typeof document === "undefined") {
      return;
    }
    DisplayPrefs.apply(DisplayPrefs.current());
    const host = document.querySelector("#display-controls");
    if (!host || host.childElementCount) {
      return;
    }
    const menu = document.createElement("details");
    menu.className = "display-menu";
    const summary = document.createElement("summary");
    summary.textContent = "Display";
    const panel = document.createElement("div");
    panel.className = "display-panel";
    const intro = document.createElement("p");
    intro.textContent = "Saved in this browser for every Access Day page.";
    panel.append(intro);
    for (const [key, option] of Object.entries(DISPLAY_OPTIONS)) {
      const group = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = option.label;
      group.append(legend);
      for (const [value, words] of Object.entries(option.values)) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "radio";
        input.name = `display-${key}`;
        input.value = value;
        input.addEventListener("change", () => DisplayPrefs.set({ [key]: value }));
        label.append(input, ` ${words}`);
        group.append(label);
      }
      panel.append(group);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "secondary";
    reset.textContent = "Back to standard";
    reset.addEventListener("click", () => DisplayPrefs.set(DisplayPrefs.defaults()));
    panel.append(reset);
    menu.append(summary, panel);
    // Escape closes the menu and puts focus back on its button.
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        summary.focus();
      }
    });
    host.append(menu);
    DisplayPrefs.apply(DisplayPrefs.current());
  }
}

DisplayPrefs.unsaved = null;
DisplayPrefs.mount();
