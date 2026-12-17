import { randomInt } from "node:crypto";

const QR_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function createQrToken() {
  return Array.from({ length: 8 }, () =>
    QR_ALPHABET[randomInt(QR_ALPHABET.length)],
  ).join("");
}
