import { renderOg, ogSize, ogAlt } from "@/lib/ogGraphic";

export const size = ogSize;
export const alt = ogAlt;
export const contentType = "image/png";

export default function Image() {
  return renderOg();
}
