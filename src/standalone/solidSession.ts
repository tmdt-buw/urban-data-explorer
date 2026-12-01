import {Session} from "@inrupt/solid-client-authn-browser";
import {isDataspaceManagerEmbed} from "../embedMode";

type State = {isLoggedIn: boolean; webId: string | null};
type Bridge = {getState: () => State; getFetch: () => typeof fetch; subscribe: (fn: (s: State) => void) => () => void};
export function bridge(): Bridge | undefined {
  if (isDataspaceManagerEmbed()) return (window.parent as Window & {__SOLID_DATASPACE_AUTH__?: Bridge}).__SOLID_DATASPACE_AUTH__;
}

// Keep using the existing standalone session when upgrading the map app.
const prefix = "urban-map-chat:";
const storage = {
  get: async (key: string) => sessionStorage.getItem(prefix + key) ?? undefined,
  set: async (key: string, value: string) => { sessionStorage.setItem(prefix + key, value); },
  delete: async (key: string) => { sessionStorage.removeItem(prefix + key); },
};
let local: Session | undefined;
let restoring: Promise<void> | undefined;
function session() {
  return local ??= new Session({secureStorage: storage, insecureStorage: storage}, "urban-map-chat");
}
export async function identity(): Promise<string | null> {
  const host = bridge();
  if (host) {
    const state = host.getState();
    return state.isLoggedIn ? state.webId : null;
  }
  if (!sessionStorage.getItem(prefix + "signed")) return null;
  // Both the header and authorized map tools can ask for the same callback.
  restoring ??= session().handleIncomingRedirect({url: location.href, restorePreviousSession: true}).then(() => {
    const url = new URL(location.href);
    if (url.searchParams.has("state") && (url.searchParams.has("code") || url.searchParams.has("error"))) {
      for (const key of ["state", "code", "iss", "session_state", "error", "error_description"]) url.searchParams.delete(key);
      history.replaceState(history.state, "", url.href);
    }
    if (!session().info.isLoggedIn) sessionStorage.removeItem(prefix + "signed");
  }).catch(() => {
    // A temporarily unreachable provider leaves the session available for a retry.
    restoring = undefined;
  });
  await restoring;
  return session().info.isLoggedIn ? session().info.webId ?? null : null;
}
export async function signIn(issuer: string) {
  const url = new URL(location.href);
  for (const key of ["state", "code", "iss", "session_state", "error", "error_description"]) url.searchParams.delete(key);
  sessionStorage.setItem(prefix + "signed", "1");
  try {
    await session().login({oidcIssuer: issuer, redirectUrl: url.href, clientName: "Urban Data Explorer"});
  } catch (error) {
    sessionStorage.removeItem(prefix + "signed");
    throw error;
  }
}
export const signOutEvent = "urban-data-explorer:signed-out";
export async function signOut() {
  if (!local || bridge()) return;
  await local.logout({logoutType: "app"});
  sessionStorage.removeItem(prefix + "signed");
  sessionStorage.removeItem(prefix + "reopen");
  restoring = undefined;
  local = undefined;
  window.dispatchEvent(new Event(signOutEvent));
}
export function authenticatedFetch() {
  const host = bridge();
  return host ? host.getFetch() : session().fetch.bind(session());
}

