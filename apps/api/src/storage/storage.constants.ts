const configuredLimit = Number(process.env.MAX_STORAGE_FILE_BYTES ?? 10 * 1024 * 1024);

if (!Number.isSafeInteger(configuredLimit) || configuredLimit < 1 || configuredLimit > 50 * 1024 * 1024) {
  throw new Error('MAX_STORAGE_FILE_BYTES must be an integer between 1 and 52428800');
}

export const MAX_STORAGE_FILE_BYTES = configuredLimit;
