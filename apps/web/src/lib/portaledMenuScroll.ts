import { useEffect, type RefObject } from "react";

/**
 * Radix Dialog uses react-remove-scroll, which swallows wheel events on
 * menus portaled to document.body. Drive scrollTop ourselves so the list moves.
 */
export function usePortaledMenuScroll(
  scrollRef: RefObject<HTMLElement | null>,
  active: boolean,
) {
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !active) return;
    el.setAttribute("data-scroll-lock-scrollable", "");
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      el.scrollTop += event.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => {
      el.removeEventListener("wheel", onWheel, true);
    };
  }, [active, scrollRef]);
}
