import { t } from "./i18n";
const ICON_SIZE = 256;

/** Crops the middle square of an image and shrinks it to the size an icon needs. */
export async function squareIcon(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(t("Não foi possível ler a imagem"));
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ICON_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("Não foi possível preparar a imagem"));
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, ICON_SIZE, ICON_SIZE);
  image.close();
  return canvas.toDataURL("image/png");
}
