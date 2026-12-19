import qrcode from "qrcode-generator";

// Keep a five-module quiet zone in the image itself. The invitation's padding
// separates text from the image and is independent of the QR version.
export function invitationQR(url: string) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const cell = 8;
  return qr.createDataURL(cell, 5 * cell);
}
