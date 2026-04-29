import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

const getEncryptionKey = () => {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length !== 64) {
    return null;
  }
  return Buffer.from(key, "hex");
};

const isEncryptedPayload = (value) =>
  typeof value === "string" && value.split(":").length === 3;

export const encryptValue = (plainText) => {
  if (plainText === undefined || plainText === null || plainText === "") {
    return plainText;
  }

  if (isEncryptedPayload(plainText)) {
    return plainText;
  }

  const key = getEncryptionKey();
  if (!key) {
    return plainText;
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
};

export const decryptValue = (cipherText) => {
  if (cipherText === undefined || cipherText === null || cipherText === "") {
    return cipherText;
  }

  if (!isEncryptedPayload(cipherText)) {
    return cipherText;
  }

  const key = getEncryptionKey();
  if (!key) {
    return cipherText;
  }

  try {
    const [ivHex, authTagHex, encryptedHex] = cipherText.split(":");
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return cipherText;
  }
};
