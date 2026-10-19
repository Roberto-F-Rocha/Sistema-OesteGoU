import rateLimit from "express-rate-limit";
import helmet from "helmet";

export const securityMiddleware = helmet();
export const passwordRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { error: "Muitas tentativas de alteração de senha. Aguarde." } });

export const loginRateLimit = rateLimit({
  skipSuccessfulRequests: true,
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    error: "Muitas tentativas de login. Tente novamente mais tarde.",
  },
});

export const maintenanceTicketRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: {
    error: "Muitos chamados enviados em pouco tempo. Aguarde alguns instantes.",
  },
});
