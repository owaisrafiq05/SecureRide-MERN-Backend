import crypto from "crypto";

const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const captchaStore = new Map();

const hashAnswer = (answer) =>
  crypto.createHash("sha256").update(String(answer)).digest("hex");

const clearExpired = () => {
  const now = Date.now();
  for (const [id, challenge] of captchaStore.entries()) {
    if (challenge.expiresAt <= now || challenge.used) {
      captchaStore.delete(id);
    }
  }
};

export const createCaptchaChallenge = () => {
  clearExpired();
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  const id = crypto.randomBytes(12).toString("hex");
  const answerHash = hashAnswer(a + b);

  captchaStore.set(id, {
    answerHash,
    expiresAt: Date.now() + CAPTCHA_TTL_MS,
    used: false,
  });

  return {
    captchaId: id,
    question: `${a} + ${b} = ?`,
    expiresInMs: CAPTCHA_TTL_MS,
  };
};

export const verifyCaptchaChallenge = (captchaId, captchaAnswer) => {
  clearExpired();
  const challenge = captchaStore.get(captchaId);
  if (!challenge || challenge.used || challenge.expiresAt <= Date.now()) {
    return false;
  }

  if (challenge.answerHash !== hashAnswer(captchaAnswer)) {
    return false;
  }

  challenge.used = true;
  captchaStore.set(captchaId, challenge);
  return true;
};
