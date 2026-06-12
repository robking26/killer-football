import { renderOg, ogSize, ogAlt } from "@/lib/ogGraphic";

export const size = ogSize;
export const alt = ogAlt("pl");
export const contentType = "image/png";

export default function Image() {
  return renderOg("pl");
}
