const DATASPACE_MANAGER_SOURCE = "solid-dataspace-manager";

type DataspaceManagerBridge = {
  source?: unknown;
  isReady?: unknown;
};

type HostWindow = Window & {
  __SOLID_DATASPACE_AUTH__?: DataspaceManagerBridge;
};

/**
 * The Dataspace Manager exposes its same-origin host bridge before loading
 * embedded applications. Reusing that contract keeps embed detection separate
 * from deployment paths and query parameters.
 */
export function isDataspaceManagerEmbed(currentWindow?: Window): boolean {
  const activeWindow =
    currentWindow ?? (typeof window === "undefined" ? undefined : window);

  if (!activeWindow || activeWindow.parent === activeWindow) return false;

  try {
    if (activeWindow.parent.location.origin !== activeWindow.location.origin) {
      return false;
    }

    const bridge = (activeWindow.parent as HostWindow).__SOLID_DATASPACE_AUTH__;
    return (
      bridge?.source === DATASPACE_MANAGER_SOURCE && bridge.isReady === true
    );
  } catch {
    return false;
  }
}
