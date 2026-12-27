// What a page's mascots stand before, and the colours of the signs they make in
// the air: the "?" of a question, the "!" of danger, z's, stars, hearts. White
// on a dark island is nothing on a light one. The desktop mascot cannot know
// what is behind it (Nobi never looks at the screen), so its signs keep to
// colours that show on both.

export type Ground = "dark" | "light" | "any";

export interface Signs {
  z: string;
  bang: string;
  question: string;
  dots: string;
  sweat: string;
  star: string;
  heart: string;
  sound: string;
  ok: string;
  no: string;
  /** The tick and the cross on `ok` and `no`. */
  ink: string;
  huff: string;
  /** Round every sign, thinly: the ground itself, so that one that reaches over fur or a light still reads. */
  edge: string;
}

export const SIGNS: Record<Ground, Signs> = {
  dark: {
    z: "#B9C5FF", bang: "#FF4F5C", question: "#F6F1E6", dots: "#C6B4FF", sweat: "#8BCBFF", star: "#FFD65A",
    heart: "#FF6B8E", sound: "#FFE9C8", ok: "#3DDC84", no: "#FF5A67", ink: "#FFFFFF", huff: "#E8ECF4",
    edge: "#0A0C12",
  },
  light: {
    z: "#5B69C4", bang: "#DE2B38", question: "#2A3045", dots: "#7C60D8", sweat: "#1F7FD6", star: "#B97F00",
    heart: "#E8386A", sound: "#A8701B", ok: "#0F9D58", no: "#D8303D", ink: "#FFFFFF", huff: "#7E899E",
    edge: "#FBFCFF",
  },
  any: {
    z: "#7C8AE8", bang: "#F0424F", question: "#E8791A", dots: "#957AE8", sweat: "#3D97E8", star: "#D99A00",
    heart: "#F4527C", sound: "#CC8A2C", ok: "#1FA864", no: "#EA4653", ink: "#FFFFFF", huff: "#8F9AAF",
    edge: "#FFFFFF",
  },
};

let stands: Ground = "any";
let signs = SIGNS.any;

/** For every mascot of the page, from the next frame on. */
export function standOn(ground: Ground): void {
  stands = ground;
  signs = SIGNS[ground];
}

/** What the page's mascots stand before. */
export function standsOn(): Ground {
  return stands;
}

export function signColors(): Signs {
  return signs;
}
