import { useSyncExternalStore } from "react";

const mobile = window.matchMedia("(max-width: 700px)");

function subscribe(update: () => void) {
  mobile.addEventListener("change", update);
  return () => mobile.removeEventListener("change", update);
}

export function useMobileLayout() {
  return useSyncExternalStore(subscribe, () => mobile.matches);
}
