import type { Metadata } from "next";
import { XCardPreview } from "@/components/x/XCardPreview";
import { X_CARD_THUMBNAIL } from "@/lib/xEmbed";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.planets.ooo";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: "Orbit — fly the solar system",
  description: "Press play to look around the solar system.",
  twitter: {
    card: "player",
    title: "Orbit — fly the solar system",
    description: "Press play to look around the solar system.",
    images: [X_CARD_THUMBNAIL],
    players: {
      playerUrl: `${site}/embed`,
      streamUrl: "",
      width: 640,
      height: 640,
    },
  },
  openGraph: {
    title: "Orbit — fly the solar system",
    description: "Press play to look around the solar system.",
    images: [{ url: X_CARD_THUMBNAIL, width: 1280, height: 1280, alt: "Earth" }],
    url: `${site}/x`,
  },
};

export default function XSharePage() {
  return <XCardPreview />;
}
