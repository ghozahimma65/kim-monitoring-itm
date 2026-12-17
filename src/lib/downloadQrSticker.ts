type QrStickerTruck = {
  noPolisi: string;
  namaPt: string;
  jenisMuatan: string;
  kapasitasTangki: string;
  noKim: string;
};

const STICKER_WIDTH = 1000;
const STICKER_HEIGHT = 1360;
const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(
    x + width,
    y + height,
    x + width - radius,
    y + height,
  );
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawHeader(ctx: CanvasRenderingContext2D) {
  const headerHeight = 200;
  const radius = 26;

  ctx.beginPath();
  ctx.moveTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.lineTo(STICKER_WIDTH - radius, 0);
  ctx.quadraticCurveTo(STICKER_WIDTH, 0, STICKER_WIDTH, radius);
  ctx.lineTo(STICKER_WIDTH, headerHeight);
  ctx.lineTo(0, headerHeight);
  ctx.closePath();
  ctx.fillStyle = "#0f172a";
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 50px ${FONT_FAMILY}`;
  ctx.fillText("KIM IT MANGGIS", STICKER_WIDTH / 2, 70);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = `500 20px ${FONT_FAMILY}`;
  ctx.fillText(
    "INTEGRATED TERMINAL MANGGIS · PERTAMINA PATRA NIAGA",
    STICKER_WIDTH / 2,
    128,
  );

  ctx.fillStyle = "#dc2626";
  ctx.fillRect(0, headerHeight - 8, STICKER_WIDTH / 2, 8);
  ctx.fillStyle = "#0284c7";
  ctx.fillRect(STICKER_WIDTH / 2, headerHeight - 8, STICKER_WIDTH / 2, 8);
}

function fitWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  let fittedText = text.trimEnd();
  while (fittedText.length > 0 && ctx.measureText(`${fittedText}…`).width > maxWidth) {
    fittedText = fittedText.slice(0, -1).trimEnd();
  }
  return `${fittedText}…`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = "";
  let truncated = false;

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
      continue;
    }

    if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }
    if (lines.length >= maxLines) {
      truncated = true;
      break;
    }

    if (ctx.measureText(word).width <= maxWidth) {
      currentLine = word;
      continue;
    }

    let chunk = "";
    for (const character of Array.from(word)) {
      if (ctx.measureText(`${chunk}${character}`).width > maxWidth && chunk) {
        lines.push(chunk);
        chunk = character;
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
      } else {
        chunk += character;
      }
    }
    if (truncated) {
      break;
    }
    currentLine = chunk;
  }

  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  if (truncated && lines.length > 0) {
    lines[lines.length - 1] = fitWithEllipsis(
      ctx,
      lines[lines.length - 1],
      maxWidth,
    );
  }
  return lines;
}

function drawSticker(
  qrCanvas: HTMLCanvasElement,
  truck: QrStickerTruck,
) {
  const canvas = document.createElement("canvas");
  canvas.width = STICKER_WIDTH;
  canvas.height = STICKER_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak dapat menyiapkan canvas stiker.");
  }
  if (qrCanvas.width === 0 || qrCanvas.height === 0) {
    throw new Error("QR Code belum siap diunduh.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, STICKER_WIDTH, STICKER_HEIGHT);
  drawHeader(ctx);

  const qrSize = 680;
  const qrX = (STICKER_WIDTH - qrSize) / 2;
  const qrY = 225;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(72, 950, STICKER_WIDTH - 144, 2);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 64px ${FONT_FAMILY}`;
  ctx.fillText(truck.noPolisi, STICKER_WIDTH / 2, 1010);

  ctx.fillStyle = "#334155";
  ctx.font = `600 28px ${FONT_FAMILY}`;
  const companyLines = wrapText(ctx, truck.namaPt, 880, 2);
  const companyStartY = companyLines.length === 2 ? 1072 : 1090;
  companyLines.forEach((line, index) => {
    ctx.fillText(line, STICKER_WIDTH / 2, companyStartY + index * 36);
  });

  ctx.fillStyle = "#0369a1";
  ctx.font = `600 24px ${FONT_FAMILY}`;
  ctx.fillText(
    `${truck.jenisMuatan} · ${truck.kapasitasTangki}`,
    STICKER_WIDTH / 2,
    1172,
  );

  ctx.fillStyle = "#64748b";
  ctx.font = `500 22px ${FONT_FAMILY}`;
  ctx.fillText(`No. KIM: ${truck.noKim}`, STICKER_WIDTH / 2, 1216);

  ctx.fillStyle = "#94a3b8";
  ctx.font = `400 18px ${FONT_FAMILY}`;
  ctx.fillText(
    "Scan QR untuk cek status & masa berlaku dokumen",
    STICKER_WIDTH / 2,
    1310,
  );

  roundedRectPath(ctx, 1, 1, STICKER_WIDTH - 2, STICKER_HEIGHT - 2, 26);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.stroke();

  return canvas;
}

function createFilename(noPolisi: string) {
  const safePlate = noPolisi
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `qr-stiker-${safePlate || "KENDARAAN"}.png`;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function downloadDataUrl(canvas: HTMLCanvasElement, filename: string) {
  triggerDownload(canvas.toDataURL("image/png"), filename);
}

export async function downloadQrStickerPng(
  qrCanvas: HTMLCanvasElement,
  truck: QrStickerTruck,
) {
  await document.fonts?.ready;

  const stickerCanvas = drawSticker(qrCanvas, truck);
  const filename = createFilename(truck.noPolisi);

  await new Promise<void>((resolve, reject) => {
    if (typeof stickerCanvas.toBlob !== "function") {
      try {
        downloadDataUrl(stickerCanvas, filename);
        resolve();
      } catch (error) {
        reject(error);
      }
      return;
    }

    stickerCanvas.toBlob(
      (blob) => {
        if (!blob) {
          try {
            downloadDataUrl(stickerCanvas, filename);
            resolve();
          } catch (error) {
            reject(error);
          }
          return;
        }

        let objectUrl: string | null = null;
        try {
          const url = URL.createObjectURL(blob);
          objectUrl = url;
          triggerDownload(url, filename);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve();
        } catch (error) {
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
          }
          reject(error);
        }
      },
      "image/png",
    );
  });
}
