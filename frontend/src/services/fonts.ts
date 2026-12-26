import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/architects-daughter/400.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/special-elite/400.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/700.css";
import "@fontsource/caveat/400.css";
import "@fontsource/caveat/700.css";

/** Canvas text does not redraw when a font arrives, so the board waits for its fonts first. */
export const boardFontsReady: Promise<unknown> = Promise.allSettled(
  ['18px "Architects Daughter"', '18px "Courier Prime"', 'bold 18px "Courier Prime"', '18px "Special Elite"',
    '18px "Inter"', 'bold 18px "Inter"', '18px "Lora"', 'bold 18px "Lora"', '18px "Caveat"', 'bold 18px "Caveat"']
    .map((font) => document.fonts.load(font)),
);
