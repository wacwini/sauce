/**
 * MenuPopover — the shared popup primitive.
 *
 * The DRY extraction of the desktop-dropdown / mobile-bottom-sheet overlay that
 * space-nav-buttons (_openLauncher), project-nav-buttons (_openMoreMenu) and
 * trip-nav-buttons (_openLauncher) all duplicated. Powers the `Go ▾` launcher,
 * hub `⋯` menus, and per-row task `⋯` menus.
 *
 * customJS class — NO imports/exports; loaded by the filesystem scan. Every
 * method is never-throw + cold-load-safe (missing DOM / doc.body → no-op).
 *
 * Interface:
 *   MenuPopover.open(entries, opts)
 *     entries: [{ label, icon?, onSelect(), danger?, sublabel?, hint? }]
 *              — hint: a sentence shown as the row's tooltip on hover
 *                (the title attribute) and read by screen readers. On a
 *                phone, which has no hover, it is a second line of the row
 *                (a sublabel wins).
 *              — a bare { section: "This project" } marker starts a new group.
 *              — { section: "Vault", layout: "grid" } renders THAT section's
 *                rows in a 2-column grid instead of a stacked full-width list
 *                (opt-in per section; every other marker/caller is unaffected).
 *     opts: { anchor?, doc?, isMobile?, title? }
 *       anchor   = trigger element for desktop getBoundingClientRect positioning
 *                  AND the toggle key (re-open with the same anchor closes the
 *                  prior overlay and opens none).
 *       doc      = document (default global document) — tests inject a stub.
 *       isMobile = force layout; when omitted, derives from Obsidian's
 *                  app.isMobile, falling back to _isMobile(doc) when `app` is
 *                  absent (Node tests / cold load).
 *       title    = optional muted header shown at the top of the panel.
 *       animate  = true opens the panel with motion (see _animateIn).
 *       onClose  = called once, on whichever dismiss path closes it.
 *     Returns the overlay element (with __navClose attached), or null on no-op.
 */
class MenuPopover {
  // NOTE (customjs static-vs-instance trap): the customJS plugin stores classes as
  // INSTANCES (`customJS.MenuPopover = new MenuPopover()`), so every method a caller
  // reaches via `customJS.MenuPopover.open(...)` MUST be an INSTANCE method (on the
  // prototype). These were originally `static`, which made `customJS.MenuPopover.open`
  // undefined at runtime → Go / ⋯ / per-row menus silently no-op'd on all platforms
  // (the guard `typeof customJS.MenuPopover.open === "function"` was false). They are
  // now instance methods; internal calls use `this._x(...)`. See code-conventions.md
  // "Dispatcher contracts". (Unit tests must therefore drive `new MenuPopover()`, not
  // the class — MP.open is undefined on the class now.)

  // Group entries by preceding { section } marker → [{ section, layout, rows }].
  // Rows that appear before any marker land in a leading section with section:null.
  // `layout` carries the marker's opt-in layout hint ("grid" | undefined) through
  // untouched — undefined for every existing caller, so behavior is unchanged
  // unless a caller explicitly asks for a grid section.
  _partitionSections(entries) {
    const list = Array.isArray(entries) ? entries : [];
    const out = [];
    let current = null;
    for (const e of list) {
      if (e && typeof e === "object" && "section" in e && !("label" in e) && !("onSelect" in e)) {
        current = { section: e.section, layout: e.layout, rows: [] };
        out.push(current);
        continue;
      }
      if (!current) { current = { section: null, layout: undefined, rows: [] }; out.push(current); }
      current.rows.push(e);
    }
    return out;
  }

  // clientWidth <= 600 ⇒ mobile. Guarded; default false when doc/body absent.
  // This is only the FALLBACK: open() prefers explicit opts.isMobile, then
  // Obsidian's app.isMobile platform flag, and reaches for this heuristic only
  // when `app` is absent (Node tests / cold load).
  _isMobile(doc) {
    try {
      const cw = doc && doc.body && doc.body.clientWidth;
      return typeof cw === "number" && cw > 0 && cw <= 600;
    } catch (_e) { return false; }
  }

  // Build one muted, non-clickable uppercase section-header row.
  _sectionHeader(doc, label, isMobile) {
    const hdr = doc.createElement("div");
    hdr.className = "menu-popover-section";
    hdr.textContent = String(label == null ? "" : label);
    hdr.style.cssText = "flex: 0 0 auto; text-transform: uppercase; letter-spacing: 0.05em;"
      + " color: var(--text-muted); font-weight: 600; opacity: 0.75;"
      + (isMobile ? " font-size: 0.7em; padding: 8px 12px 4px;" : " font-size: 0.66em; padding: 6px 10px 2px;");
    return hdr;
  }

  // Build one actionable row button: icon + label (+ optional sublabel). Clicking
  // it closes the overlay first, then runs the entry's onSelect. danger:true
  // colors the label var(--text-error). `compact` (grid sections) trims the
  // padding/gap slightly so 2-up rows don't feel cramped in a narrower column.
  // Labels and sublabels are caller text (project names, task titles), so they
  // are escaped before they reach innerHTML; `icon` stays raw because callers
  // pass trusted SVG markup there.
  _escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  _buildRow(doc, entry, close, isMobile, compact) {
    const row = doc.createElement("button");
    const icon = (entry && entry.icon) || "";
    const label = this._escapeHtml((entry && entry.label) || "");
    const danger = !!(entry && entry.danger);
    const hint = String((entry && entry.hint) || "").trim();
    const ownSub = (entry && entry.sublabel) || "";
    const sublabel = this._escapeHtml(ownSub || (isMobile ? hint : ""));
    const subWrap = ownSub ? "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" : "white-space:normal;line-height:1.3;";
    const labelColor = danger ? "var(--text-error)" : "var(--text-normal)";
    const labelSpan = `<span style="flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${labelColor};">${label}</span>`;
    const iconSpan = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex:0 0 auto;">${icon}</span>`;
    if (sublabel) {
      row.innerHTML = iconSpan
        + `<span style="display:flex;flex-direction:column;min-width:0;flex:1 1 auto;">`
        + labelSpan
        + `<span style="color:var(--text-muted);font-size:0.8em;${subWrap}">${sublabel}</span>`
        + `</span>`;
    } else {
      row.innerHTML = iconSpan + labelSpan;
    }
    row.style.cssText = `cursor: pointer; display: flex; flex: 0 0 auto; align-items: center; gap: ${compact ? "8" : "10"}px;`
      + " width: 100%; text-align: left; box-sizing: border-box; border: none;"
      + " border-radius: 8px; background: transparent; color: var(--text-normal);"
      + " font-family: inherit; line-height: 1.25;"
      + (isMobile
        ? " padding: 12px; font-size: 1em;"
        : (compact ? " padding: 8px; font-size: 0.88em;" : " padding: 8px 10px; font-size: 0.9em;"));
    if (hint) {
      row.title = hint;
      try { if (typeof row.setAttribute === "function") row.setAttribute("aria-description", hint); } catch (_e) {}
    }
    row.onmouseenter = () => { row.style.background = "var(--background-modifier-hover)"; };
    row.onmouseleave = () => { row.style.background = "transparent"; };
    row.onclick = () => {
      close();
      try { if (entry && typeof entry.onSelect === "function") entry.onSelect(); }
      catch (_e) { /* never-throw: a bad handler must not wedge the popup */ }
    };
    return row;
  }

  // Open the popup as a viewport overlay appended to opts.doc.body (default
  // document.body) so it is never clipped by the note container: a full-width
  // bottom sheet on mobile, an anchored dropdown on desktop. Backdrop-tap /
  // Escape / re-open (same anchor) closes it.
  open(entries, opts = {}) {
    const doc = opts.doc
      || (typeof activeDocument !== "undefined" && activeDocument)
      || (typeof document !== "undefined" ? document : null);
    if (!doc || !doc.body) return null;
    const list = Array.isArray(entries) ? entries : [];
    if (list.length === 0) return null;

    const anchor = opts.anchor || null;
    // A grid section needs 2 real columns of room; widen the desktop dropdown's
    // minimum width so neither column feels squeezed (mobile is already a
    // near-full-width sheet — untouched).
    const hasGridSection = list.some((e) => e && typeof e === "object" && "section" in e && e.layout === "grid");

    // Toggle: if an overlay from THIS anchor is already open, close it and open
    // none — route through its own teardown (__navClose) so the keydown listener
    // is removed too. (Mirrors the guards in the three source implementations.)
    let existing = null;
    try {
      const opened = doc.body.querySelectorAll ? doc.body.querySelectorAll(".menu-popover-overlay") : [];
      for (const o of opened) { if (o && o.__navAnchor === anchor) { existing = o; break; } }
    } catch (_e) { existing = null; }
    if (existing) {
      if (existing.__navClose) existing.__navClose();
      else if (existing.remove) existing.remove();
      return null;
    }

    // Mobile flag precedence (match the source overlays): explicit opts.isMobile
    // → Obsidian's app.isMobile platform flag → the _isMobile(doc) clientWidth
    // fallback (used only when `app` is absent, e.g. Node tests / cold load).
    const isMobile = (typeof opts.isMobile === "boolean")
      ? opts.isMobile
      : ((typeof app !== "undefined" && app && typeof app.isMobile === "boolean")
          ? app.isMobile
          : this._isMobile(doc));

    const overlay = doc.createElement("div");
    overlay.className = "menu-popover-overlay";
    overlay.__navAnchor = anchor;
    overlay.style.cssText = "position: fixed; inset: 0; z-index: 1000;"
      + (isMobile
        ? " background: rgba(0,0,0,0.45); display: flex; align-items: flex-end; justify-content: center;"
        : " background: transparent;");

    const panel = doc.createElement("div");
    panel.className = "menu-popover-panel";
    const panelBase = "box-sizing: border-box; background: var(--background-primary);"
      + " border: 1px solid var(--background-modifier-border);"
      + " box-shadow: 0 8px 30px rgba(0,0,0,0.30); overflow-y: auto;"
      + " display: flex; flex-direction: column;";
    if (isMobile) {
      panel.style.cssText = panelBase
        + " width: 100%; max-width: 620px; max-height: 72vh;"
        + " border-radius: 16px 16px 0 0;"
        + " padding: 8px 8px calc(10px + env(safe-area-inset-bottom, 0px));"
        + " gap: 2px;";
      const handle = doc.createElement("div");
      handle.style.cssText = "flex: 0 0 auto; width: 40px; height: 4px; border-radius: 2px; background: var(--background-modifier-border); margin: 4px auto 8px;";
      panel.appendChild(handle);
    } else {
      const rect = (anchor && anchor.getBoundingClientRect) ? anchor.getBoundingClientRect() : { left: 0, top: 0, bottom: 0, width: 0 };
      const vw = (typeof window !== "undefined" && window.innerWidth) || 1024;
      const vh = (typeof window !== "undefined" && window.innerHeight) || 768;
      const minWidth = hasGridSection ? 340 : 300;
      const width = Math.min(vw - 16, Math.max(minWidth, Math.round(rect.width) || 0));
      let left = Math.round(rect.left || 0);
      if (left + width > vw - 8) left = Math.max(8, vw - 8 - width);
      const place = this._placement(rect, vh);
      panel.__placement = place.side;
      panel.style.cssText = panelBase
        + ` position: fixed; ${place.side === "above" ? "bottom" : "top"}: ${place.at}px; left: ${left}px;`
        + ` width: ${width}px; max-height: ${place.maxHeight}px; border-radius: 8px; padding: 6px; gap: 1px;`;
    }

    // Single teardown for ALL dismiss paths (backdrop, Escape, re-open toggle,
    // row select) — removes the overlay AND the capture-phase keydown listener
    // so a stale Escape handler can never swallow keys elsewhere.
    let closed = false;
    const close = () => {
      if (overlay.remove) overlay.remove();
      else if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (doc.removeEventListener) doc.removeEventListener("keydown", onKey, true);
      if (closed) return;
      closed = true;
      try { if (typeof opts.onClose === "function") opts.onClose(); } catch (_e) { /* never throw */ }
    };
    const onKey = (e) => { if (e && e.key === "Escape") { if (e.preventDefault) e.preventDefault(); close(); } };
    overlay.__navClose = close;

    // Opening-gesture guard (mobile). A tap synthesizes a delayed "ghost" click
    // at the tap coordinates ~300ms after touchend; the full-screen backdrop now
    // covers that point, so that click lands on the backdrop and self-dismisses
    // the just-opened sheet (opens-then-closes = "tapping does nothing"). Ignore
    // any backdrop dismiss within the opening window so only a deliberate later
    // tap / Escape / re-open closes it. Belt-and-suspenders vs the trigger's own
    // click (sync callers) AND the ~300ms ghost (both sync + async callers).
    const openedAt = (typeof Date !== "undefined" && Date.now) ? Date.now() : 0;
    const withinOpeningGesture = () => {
      if (!openedAt) return false;
      const now = (typeof Date !== "undefined" && Date.now) ? Date.now() : 0;
      return now - openedAt < 400;
    };
    overlay.__navOpenedAt = openedAt;

    // Optional muted title header at the very top of the panel.
    if (opts.title) {
      const titleEl = doc.createElement("div");
      titleEl.className = "menu-popover-title";
      titleEl.textContent = String(opts.title);
      titleEl.style.cssText = "flex: 0 0 auto; color: var(--text-muted); font-weight: 600;"
        + (isMobile ? " font-size: 0.9em; padding: 4px 12px 6px;" : " font-size: 0.8em; padding: 2px 10px 4px;");
      panel.appendChild(titleEl);
    }

    // Render each section (a leading header when named) followed by its rows.
    // A section marked layout:"grid" (desktop only — mobile's near-full-width
    // sheet keeps a single stacked column, where 2-up would cramp long labels)
    // renders its rows into a 2-column grid wrapper instead of appending them
    // straight to the panel.
    const sections = this._partitionSections(list);
    for (const sec of sections) {
      if (sec.section != null && sec.section !== "") {
        panel.appendChild(this._sectionHeader(doc, sec.section, isMobile));
      }
      const useGrid = sec.layout === "grid" && !isMobile;
      const rowHost = useGrid ? doc.createElement("div") : panel;
      if (useGrid) {
        rowHost.style.cssText = "display: grid; grid-template-columns: 1fr 1fr; gap: 1px 6px;";
        panel.appendChild(rowHost);
      }
      for (const entry of sec.rows) {
        rowHost.appendChild(this._buildRow(doc, entry, close, isMobile, useGrid));
      }
    }

    overlay.onclick = (e) => {
      if (!e || e.target !== overlay) return;
      if (withinOpeningGesture()) return; // ignore the opening tap's ghost/bleed-through click
      close();
    };
    if (doc.addEventListener) doc.addEventListener("keydown", onKey, true);

    overlay.appendChild(panel);
    doc.body.appendChild(overlay);
    if (opts.animate) this._animateIn(overlay, panel, isMobile, anchor);
    return overlay;
  }

  // Whether the viewer asked for less motion. False when it cannot be read.
  _reducedMotion() {
    try {
      return typeof window !== "undefined" && typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
    } catch (_e) { return false; }
  }

  // Where the desktop dropdown goes: below the anchor, unless the room
  // below is short of 320px and there is more room above, then above it.
  // maxHeight keeps the whole panel inside the window (8px margin), so a
  // long menu scrolls inside the panel instead of running off the bottom.
  // → { side: "below" | "above", at (top or bottom, px), maxHeight (px) }.
  _placement(rect, vh) {
    const r = rect || {};
    const h = Number(vh) || 768;
    const top = Number(r.top) || 0;
    const bottom = Number(r.bottom) || top;
    const gap = 6;
    const margin = 8;
    const below = Math.max(0, h - bottom - gap - margin);
    const above = Math.max(0, top - gap - margin);
    const cap = Math.round(h * 0.8);
    if (below < 320 && above > below) {
      return { side: "above", at: Math.round(h - top + gap), maxHeight: Math.max(120, Math.min(cap, Math.round(above))) };
    }
    return { side: "below", at: Math.round(bottom + gap), maxHeight: Math.max(120, Math.min(cap, Math.round(below))) };
  }

  // opts.animate: the panel grows out of its anchor (desktop) or slides up
  // with a fading backdrop (mobile), and its rows rise in one after another.
  // Web Animations only, so nothing is left behind when it ends; skipped
  // under prefers-reduced-motion and wherever element.animate is missing.
  _animateIn(overlay, panel, isMobile, anchor) {
    try {
      if (this._reducedMotion() || !panel || typeof panel.animate !== "function") return;
      if (isMobile) {
        if (typeof overlay.animate === "function") overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
        panel.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }],
          { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      } else {
        let origin = "top left";
        try {
          const a = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
          const p = panel.getBoundingClientRect ? panel.getBoundingClientRect() : null;
          if (a && p) origin = Math.round(a.left + a.width / 2 - p.left) + (panel.__placement === "above" ? "px bottom" : "px top");
        } catch (_e) { /* default origin */ }
        panel.style.transformOrigin = origin;
        panel.animate([
          { opacity: 0, transform: (panel.__placement === "above" ? "translateY(6px)" : "translateY(-6px)") + " scale(0.94)" },
          { opacity: 1, transform: "translateY(0) scale(1)" },
        ], { duration: 220, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" });
      }
      const rows = panel.querySelectorAll ? Array.from(panel.querySelectorAll("button")) : [];
      rows.slice(0, 12).forEach((row, i) => {
        if (typeof row.animate !== "function") return;
        row.animate([
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], { duration: 200, delay: 50 + i * 30, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" });
      });
    } catch (_e) { /* animation is decoration; never throw */ }
  }
}
