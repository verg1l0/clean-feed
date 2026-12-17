import React from "react";
import ReactDOM from "react-dom";
import { definePlugin, Millennium } from "@steambrew/client";
import { OfficialFeed } from "./components/OfficialFeed";
import { PluginSettingsPanel } from "./components/PluginSettings";
import { getSettings, subscribeSettings } from "./settings";
import {
  disposeSteamContextEffects,
  extractDocumentFromHookContext,
  getOpenLibraryDocuments,
} from "./steam/context";
import { findActivityAnchors } from "./steam/fiberAnchor";
import { clearFriendsActivityFilters } from "./steam/friendsActivity";
import { ensureFeedStyles, removeFeedStyles } from "./styles/feedStyles";

interface ReactRootLike {
  render: (node: React.ReactNode) => void;
  unmount: () => void;
}

interface DocController {
  doc: Document;
  observer: MutationObserver | null;
  rafId: number | null;
  debounceId: number | null;
  hostEl: HTMLDivElement | null;
  reactRoot: ReactRootLike | null;
  mountedAppId: number | null;
  mountedActivityEl: HTMLElement | null;
  showNativeActivity: boolean;
  hiddenEls: Set<HTMLElement>;
  setShowNativeActivity: (show: boolean) => void;
  scheduleReconcile: () => void;
  reconcile: () => void;
  destroy: () => void;
}

function createCompatRoot(container: HTMLElement): ReactRootLike {
  const rd = ReactDOM as unknown as {
    createRoot?: (el: HTMLElement) => ReactRootLike;
    render?: (node: React.ReactNode, el: HTMLElement) => void;
    unmountComponentAtNode?: (el: HTMLElement) => void;
  };

  if (typeof rd.createRoot === "function") {
    return rd.createRoot(container);
  }

  return {
    render(node: React.ReactNode) {
      rd.render?.(node, container);
    },
    unmount() {
      rd.unmountComponentAtNode?.(container);
    },
  };
}

class OfficialActivityController {
  private controllers = new Map<Document, DocController>();
  private unsubscribeSettings: (() => void) | null = null;
  private startupTimers: number[] = [];
  private disposed = false;

  start(): void {
    this.disposed = false;
    this.scanOpenDocuments();

    try {
      Millennium.AddWindowCreateHook?.((ctx: unknown) => {
        if (this.disposed) return;
        const doc = extractDocumentFromHookContext(ctx);
        if (doc) this.attachDocument(doc);
      });
    } catch (error) {
      console.warn("[CleanFeed] AddWindowCreateHook failed:", error);
    }

    this.unsubscribeSettings = subscribeSettings(() => {
      for (const ctrl of this.controllers.values()) {
        ctrl.scheduleReconcile();
      }
    });

    // Catch desktop windows that finish hydrating shortly after plugin boot.
    for (const delay of [400, 1400, 3000]) {
      const id = window.setTimeout(() => {
        if (!this.disposed) this.scanOpenDocuments();
      }, delay);
      this.startupTimers.push(id);
    }

    console.log("[CleanFeed] Plugin initialized");
  }

  stop(): void {
    this.disposed = true;
    for (const id of this.startupTimers) {
      window.clearTimeout(id);
    }
    this.startupTimers = [];

    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;

    for (const ctrl of this.controllers.values()) {
      ctrl.destroy();
    }
    this.controllers.clear();
    disposeSteamContextEffects();
  }

  private scanOpenDocuments(): void {
    for (const doc of getOpenLibraryDocuments()) {
      this.attachDocument(doc);
    }
  }

  private attachDocument(doc: Document): void {
    if (this.disposed || this.controllers.has(doc)) return;
    if (!doc.body || !doc.head) return;

    const controllers = this.controllers;
    ensureFeedStyles(doc);

    const hiddenEls = new Set<HTMLElement>();

    const clearHidden = () => {
      for (const el of hiddenEls) {
        if (el.isConnected) {
          el.removeAttribute("data-oac-hidden");
        }
      }
      hiddenEls.clear();
    };

    const setHiddenSet = (targets: HTMLElement[]) => {
      const next = new Set(targets);
      for (const prev of Array.from(hiddenEls)) {
        if (!next.has(prev)) {
          if (prev.isConnected) prev.removeAttribute("data-oac-hidden");
          hiddenEls.delete(prev);
        }
      }
      for (const target of targets) {
        if (target.getAttribute("data-oac-hidden") !== "true") {
          target.setAttribute("data-oac-hidden", "true");
        }
        hiddenEls.add(target);
      }
    };

    const unmountFeed = (ctrl: DocController) => {
      clearFriendsActivityFilters(ctrl.mountedActivityEl);
      ctrl.showNativeActivity = false;
      try {
        ctrl.reactRoot?.unmount();
      } catch {
        // ignore
      }
      ctrl.reactRoot = null;
      ctrl.hostEl?.remove();
      ctrl.hostEl = null;
      ctrl.mountedAppId = null;
      ctrl.mountedActivityEl = null;
    };

    const ctrl: DocController = {
      doc,
      observer: null,
      rafId: null,
      debounceId: null,
      hostEl: null,
      reactRoot: null,
      mountedAppId: null,
      mountedActivityEl: null,
      showNativeActivity: false,
      hiddenEls,

      setShowNativeActivity(show: boolean) {
        const effective = Boolean(
          show && getSettings().enabled && getSettings().showFriendsTab && ctrl.mountedActivityEl
        );
        if (ctrl.showNativeActivity === effective) return;
        ctrl.showNativeActivity = effective;
        if (!effective) {
          clearFriendsActivityFilters(ctrl.mountedActivityEl);
        }
        if (ctrl.hostEl) {
          ctrl.hostEl.setAttribute("data-oac-mode", effective ? "friends" : "official");
        }
        ctrl.reconcile();
      },

      scheduleReconcile() {
        if (ctrl.debounceId !== null) {
          window.clearTimeout(ctrl.debounceId);
        }
        ctrl.debounceId = window.setTimeout(() => {
          ctrl.debounceId = null;
          if (ctrl.rafId !== null) {
            window.cancelAnimationFrame(ctrl.rafId);
          }
          ctrl.rafId = window.requestAnimationFrame(() => {
            ctrl.rafId = null;
            ctrl.reconcile();
          });
        }, 60);
      },

      reconcile() {
        if (doc.defaultView?.closed) {
          ctrl.destroy();
          controllers.delete(doc);
          return;
        }

        ensureFeedStyles(doc);
        const settings = getSettings();

        if (!settings.enabled) {
          clearHidden();
          unmountFeed(ctrl);
          return;
        }

        const anchor = findActivityAnchors(doc);
        if (!anchor) {
          if (ctrl.showNativeActivity) {
            clearFriendsActivityFilters(ctrl.mountedActivityEl);
            ctrl.showNativeActivity = false;
          }
          clearHidden();
          if (ctrl.hostEl && !ctrl.hostEl.isConnected) {
            unmountFeed(ctrl);
          }
          return;
        }

        if (
          !settings.showFriendsTab ||
          (ctrl.mountedAppId !== null && ctrl.mountedAppId !== anchor.appid) ||
          (ctrl.mountedActivityEl !== null && ctrl.mountedActivityEl !== anchor.activityEl)
        ) {
          if (ctrl.showNativeActivity) {
            clearFriendsActivityFilters(ctrl.mountedActivityEl);
            ctrl.showNativeActivity = false;
          }
        }

        const toHide: HTMLElement[] = [];
        if (anchor.activityEl && !ctrl.showNativeActivity) {
          toHide.push(anchor.activityEl);
        }
        if (settings.hideFeaturedTile && anchor.featuredEl) {
          toHide.push(anchor.featuredEl);
        }
        setHiddenSet(toHide);
        if (ctrl.hostEl) {
          ctrl.hostEl.setAttribute("data-oac-mode", ctrl.showNativeActivity ? "friends" : "official");
        }

        if (!anchor.activityEl || !anchor.activityEl.parentElement) {
          unmountFeed(ctrl);
          return;
        }

        const parent = anchor.activityEl.parentElement;
        const alreadyInPlace =
          ctrl.hostEl !== null &&
          ctrl.hostEl.isConnected &&
          ctrl.hostEl.parentElement === parent &&
          ctrl.hostEl.nextElementSibling === anchor.activityEl &&
          ctrl.mountedAppId === anchor.appid &&
          ctrl.mountedActivityEl === anchor.activityEl;

        if (alreadyInPlace) {
          return;
        }

        if (!ctrl.hostEl || !ctrl.reactRoot) {
          unmountFeed(ctrl);
          const host = doc.createElement("div");
          host.className = "oac-mount-host";
          host.setAttribute("data-oac-mount", "true");
          host.setAttribute("data-oac-mode", ctrl.showNativeActivity ? "friends" : "official");
          parent.insertBefore(host, anchor.activityEl);
          ctrl.hostEl = host;
          ctrl.reactRoot = createCompatRoot(host);
        } else if (
          ctrl.hostEl.parentElement !== parent ||
          ctrl.hostEl.nextElementSibling !== anchor.activityEl
        ) {
          parent.insertBefore(ctrl.hostEl, anchor.activityEl);
        }

        ctrl.mountedAppId = anchor.appid;
        ctrl.mountedActivityEl = anchor.activityEl;
        ctrl.reactRoot.render(
          <OfficialFeed
            appid={anchor.appid}
            ownerDoc={doc}
            nativeActivityEl={anchor.activityEl}
            onShowNativeActivityChange={ctrl.setShowNativeActivity}
          />
        );
      },

      destroy() {
        if (ctrl.debounceId !== null) window.clearTimeout(ctrl.debounceId);
        if (ctrl.rafId !== null) window.cancelAnimationFrame(ctrl.rafId);
        ctrl.observer?.disconnect();
        ctrl.observer = null;
        unmountFeed(ctrl);
        clearHidden();
        removeFeedStyles(doc);
      },
    };

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const target = mutation.target as Element | null;
        if (target && target.closest?.(".oac-mount-host, .oac-modal-backdrop")) {
          continue;
        }
        ctrl.scheduleReconcile();
        break;
      }
    });

    observer.observe(doc.body, {
      childList: true,
      subtree: true,
    });

    ctrl.observer = observer;
    this.controllers.set(doc, ctrl);
    ctrl.reconcile();
  }
}

const PluginIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
    <rect
      x="3"
      y="4"
      width="18"
      height="16"
      rx="2.5"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M7 9H17M7 13H14M7 16.5H11.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export default definePlugin(() => {
  const controller = new OfficialActivityController();
  controller.start();

  return {
    icon: <PluginIcon />,
    content: <PluginSettingsPanel />,
    onDismount() {
      controller.stop();
    },
  };
});
