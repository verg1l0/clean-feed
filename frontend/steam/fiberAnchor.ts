import { getActiveRouteAppId } from "./context";

export interface ActivityAnchorResult {
  appid: number;
  activityEl: HTMLElement | null;
  featuredEl: HTMLElement | null;
}

export interface ReactFiberNode {
  child?: ReactFiberNode | null;
  sibling?: ReactFiberNode | null;
  return?: ReactFiberNode | null;
  alternate?: ReactFiberNode | null;
  stateNode?: unknown;
  memoizedProps?: Record<string, unknown> | null;
}

/**
 * Resolves the live committed React Fiber when React's double-buffering has swapped
 * the FiberRoot's `current` pointer to `alternate` without rewriting `el.__reactFiber$`.
 */
export function resolveCurrentFiber(fiber: ReactFiberNode | null): ReactFiberNode | null {
  if (!fiber || !fiber.alternate) return fiber;
  let top: ReactFiberNode = fiber;
  let steps = 0;
  while (top.return && steps < 250) {
    top = top.return;
    steps += 1;
  }
  const rootCurrent = (top.stateNode as { current?: ReactFiberNode } | null)?.current;
  if (rootCurrent && rootCurrent !== top) {
    return fiber.alternate;
  }
  return fiber;
}

export function getElementFiber(el: Element | null): ReactFiberNode | null {
  if (!el) return null;
  try {
    for (const key of Object.keys(el)) {
      if (key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$")) {
        return resolveCurrentFiber(
          (el as unknown as Record<string, unknown>)[key] as ReactFiberNode
        );
      }
      if (key.startsWith("__reactContainer$")) {
        const container = (el as unknown as Record<string, unknown>)[key] as
          | { current?: ReactFiberNode }
          | ReactFiberNode;
        if (container && typeof container === "object" && "current" in container && container.current) {
          return container.current;
        }
        return container as ReactFiberNode;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function collectSeedFibers(doc: Document): ReactFiberNode[] {
  const seeds: ReactFiberNode[] = [];
  const seen = new Set<ReactFiberNode>();

  const tryPush = (el: Element | null) => {
    const fiber = getElementFiber(el);
    if (fiber && !seen.has(fiber)) {
      seen.add(fiber);
      seeds.push(fiber);
    }
  };

  const root = doc.getElementById("root") ?? doc.getElementById("popup_target");
  if (root) {
    tryPush(root);
    for (const child of Array.from(root.children)) {
      tryPush(child);
    }
  }

  if (doc.body) {
    tryPush(doc.body);
    for (const child of Array.from(doc.body.children)) {
      tryPush(child);
      if (seeds.length === 0) {
        for (const grandChild of Array.from(child.children)) {
          tryPush(grandChild);
        }
      }
    }
  }

  return seeds;
}

/**
 * Traverses React Fibers inside a Steam window document with a cycle-safe budget.
 * Return `true` from `visitor` to stop traversal early.
 */
export function walkDocumentFibers(
  doc: Document,
  visitor: (node: ReactFiberNode) => boolean | void,
  maxNodes = 25000
): void {
  const seeds = collectSeedFibers(doc);
  if (seeds.length === 0) return;

  const visited = new Set<ReactFiberNode>();
  const stack: ReactFiberNode[] = [...seeds];
  let budget = maxNodes;

  while (stack.length > 0 && budget > 0) {
    const node = stack.pop()!;
    budget -= 1;

    if (visited.has(node)) continue;
    visited.add(node);

    if (visitor(node) === true) return;

    if (node.sibling) stack.push(node.sibling);
    if (node.child) stack.push(node.child);
  }
}

export function findFirstHostElement(
  fiber: ReactFiberNode | null | undefined,
  maxSteps = 24
): HTMLElement | null {
  let curr = fiber;
  let steps = 0;
  while (curr && steps < maxSteps) {
    if (
      curr.stateNode &&
      typeof curr.stateNode === "object" &&
      (curr.stateNode as Node).nodeType === 1
    ) {
      return curr.stateNode as HTMLElement;
    }
    curr = curr.child;
    steps += 1;
  }
  return null;
}

function extractAppIdFromParent(parent: unknown): number | null {
  if (!parent || typeof parent !== "object") return null;
  const p = parent as {
    props?: {
      overview?: { appid?: number };
      appid?: number;
    };
  };
  const candidate = p.props?.overview?.appid ?? p.props?.appid;
  if (typeof candidate === "number" && Number.isInteger(candidate) && candidate > 0) {
    return candidate;
  }
  return null;
}

/**
 * Locates Steam's AppDetails "activity" and "activityrollup" (Featured tile)
 * section containers via React Fiber metadata rather than brittle hashed CSS classes.
 */
export function findActivityAnchors(doc: Document): ActivityAnchorResult | null {
  const byAppId = new Map<number, ActivityAnchorResult>();

  walkDocumentFibers(doc, (node) => {
    const props = node.memoizedProps;
    if (
      props &&
      (props.name === "activity" || props.name === "activityrollup") &&
      props.parent &&
      typeof (props.parent as { RegisterSection?: unknown }).RegisterSection === "function"
    ) {
      const appid = extractAppIdFromParent(props.parent);
      const hostEl = findFirstHostElement(node.child);

      if (appid && hostEl && hostEl.isConnected) {
        let entry = byAppId.get(appid);
        if (!entry) {
          entry = { appid, activityEl: null, featuredEl: null };
          byAppId.set(appid, entry);
        }
        if (props.name === "activity") {
          entry.activityEl = hostEl;
        } else {
          entry.featuredEl = hostEl;
        }
      }
    }
  });

  if (byAppId.size === 0) return null;

  const routeAppId = getActiveRouteAppId();
  if (routeAppId && byAppId.has(routeAppId)) {
    return byAppId.get(routeAppId)!;
  }

  for (const entry of byAppId.values()) {
    const container = entry.activityEl?.parentElement ?? entry.featuredEl?.parentElement;
    if (container && container.offsetParent !== null) {
      return entry;
    }
  }

  return byAppId.values().next().value ?? null;
}
