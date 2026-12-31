const SIZE = 512;

/**
 * Crops a picture to a small square JPEG. Redrawing it also drops hidden data,
 * such as the place where a photo was taken.
 */
export async function toAvatar(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("This file is not a picture that your browser can read");
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot process pictures");
  context.fillStyle = "white";
  context.fillRect(0, 0, SIZE, SIZE);
  const [x, y] = [(image.width - side) / 2, (image.height - side) / 2];
  context.drawImage(image, x, y, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be processed"))),
      "image/jpeg",
      0.85,
    );
  });
}
