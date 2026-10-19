"use client";

import { useEffect, useState } from "react";

const QUERY = "(max-width: 720px)";

/**
 * Renders one layout branch instead of hiding a duplicate with CSS — otherwise
 * both copies exist in the DOM and confuse tests and screen readers.
 */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return mobile;
}
