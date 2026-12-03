/**
 * The jaguar intro film plays once per device. Remembered in localStorage
 * (survives closing the browser); sessionStorage is the fallback when
 * localStorage is blocked, so it still plays at most once per visit.
 */
const KEY = "bj-intro-seen";
const SESSION_KEY = "bj-intro";

export function introSeen(): boolean {
  try {
    if (localStorage.getItem(KEY) === "1") return true;
  } catch {
    // storage unavailable
  }
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // storage unavailable
  }
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // storage unavailable
  }
}
