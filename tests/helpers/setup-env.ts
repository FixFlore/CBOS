// Deterministic test environment. Real secrets are never used in tests.
process.env.APP_SECRET ??= "test-app-secret-test-app-secret-test-app-secret";
process.env.BACKUP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.LOG_LEVEL ??= "silent";
process.env.TZ = "UTC";
