// Production-safe logging. Keeps the console quiet in production builds while
// preserving useful diagnostics during local development.

const isDev = Boolean(import.meta.env?.DEV);

export const logger = {
  error: (...args) => {
    if (isDev) console.error(...args);
  },
  warn: (...args) => {
    if (isDev) console.warn(...args);
  },
  log: (...args) => {
    if (isDev) console.log(...args);
  },
};
