import type { MetadataRoute } from "next";

/**
 * `/analytics` ist nicht verlinkt und trägt `noindex` im Kopf. Der Eintrag
 * hier ist die zweite Absicherung: kein Crawler soll die Zahlen sehen (und
 * schon gar nicht in einen Index aufnehmen).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/analytics"],
      },
    ],
  };
}
