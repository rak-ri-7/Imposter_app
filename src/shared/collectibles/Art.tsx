// 🎨 Collectible artwork on screen: a bomb skin or a card back, any size.
import { memo } from "react";
import { SvgXml } from "react-native-svg";
import { bombXml, cardBackXml } from "./artwork";

export const BombArt = memo(function BombArt({ skin, size }: { skin?: string; size: number }) {
  return <SvgXml xml={bombXml(skin)} width={size} height={size} />;
});

// Stretched to the card's own shape (the drawings are 140 × 196).
export const CardBackArt = memo(function CardBackArt({ skin, width, height }: { skin?: string; width: number; height: number }) {
  return <SvgXml xml={cardBackXml(skin)} width={width} height={height} preserveAspectRatio="none" />;
});

// A Couch Coin, drawn (no emoji font needed).
const COIN = `<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="9" fill="#F5C542" stroke="#B8860B" stroke-width="2"/><circle cx="10" cy="10" r="5" fill="none" stroke="#B8860B" stroke-width="1.5"/></svg>`;
export const Coin = memo(function Coin({ size = 16 }: { size?: number }) {
  return <SvgXml xml={COIN} width={size} height={size} />;
});
