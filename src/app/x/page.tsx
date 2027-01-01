import type { Metadata } from "next";
import { XCardPreview } from "@/components/x/XCardPreview";
import { X_CARD_THUMBNAIL } from "@/lib/xEmbed";

const site = "https://www.planets.ooo";
const thumbnail = `${site}${X_CARD_THUMBNAIL}`;
const cardTitle = "Planets | Orbit Explorer";
const cardDescription = "Press play to look around the solar system.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: cardTitle,
  description: cardDescription,
  twitter: {
    card: "player",
    site: "@OrbitExplore",
    title: cardTitle,
    description: cardDescription,
    images: [thumbnail],
    // Next.js 16 always emits twitter:player:stream when players are set.
    players: [],
  },
  other: {
    "twitter:player": `${site}/embed`,
    "twitter:player:width": "1280",
    "twitter:player:height": "720",
  },
  openGraph: {
    title: cardTitle,
    description: cardDescription,
    images: [{ url: thumbnail, width: 1280, height: 720, alt: "Earth from the explorer opening view" }],
    url: `${site}/x`,
  },
};

export default function XSharePage() {
  return <XCardPreview />;
}
