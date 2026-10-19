const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];

function hasAllowedExtension(fileName = "") {
  const lower = fileName.toLowerCase();
  return allowedExtensions.some((ext) => lower.endsWith(ext));
}

export async function validateFile(file) {
  if (!file) throw new Error("Arquivo não enviado");

  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Arquivo excede 8MB");
  }

  if (!allowedMimeTypes.includes(file.mimetype)) {
    throw new Error("Tipo de arquivo não permitido. Envie PDF, PNG, JPG, JPEG ou WEBP.");
  }

  if (!hasAllowedExtension(file.originalname)) {
    throw new Error("Extensão de arquivo não permitida. Envie PDF, PNG, JPG, JPEG ou WEBP.");
  }
  const bytes: Buffer = file.buffer;
  const valid = file.mimetype === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : file.mimetype === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : file.mimetype === "image/webp" ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    : file.mimetype === "application/pdf" && bytes.toString("ascii", 0, 5) === "%PDF-";
  if (!valid) throw new Error("Conteúdo do arquivo incompatível com o tipo informado");

  return true;
}

export function basicContentScan(file) {
  if (file.mimetype === "application/pdf") return true;

  const suspiciousPatterns = ["<script>", "<?php", "eval(", "base64,"];
  const content = file.buffer.toString("utf-8").toLowerCase();

  for (const pattern of suspiciousPatterns) {
    if (content.includes(pattern.toLowerCase())) {
      throw new Error("Arquivo contém conteúdo suspeito");
    }
  }

  return true;
}
