const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .refine(
      (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
      'MONGODB_URI must be a valid MongoDB connection string'
    ),
  MONGODB_TEST_URI: z
    .string()
    .optional()
    .refine(
      (val) => !val || val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
      'MONGODB_TEST_URI must be a valid MongoDB connection string'
    ),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_EXPIRES_IN: z.string().min(1).default('15m'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().min(1).default('7d'),
  CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL').default('http://localhost:5173'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});

function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const parsed = result.data;
  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    mongodbUri:
      parsed.NODE_ENV === 'test' && parsed.MONGODB_TEST_URI
        ? parsed.MONGODB_TEST_URI
        : parsed.MONGODB_URI,
    mongodbTestUri: parsed.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/nexus_test',
    jwtAccessSecret: parsed.JWT_ACCESS_SECRET,
    jwtRefreshSecret: parsed.JWT_REFRESH_SECRET,
    accessTokenExpiresIn: parsed.ACCESS_TOKEN_EXPIRES_IN,
    refreshTokenExpiresIn: parsed.REFRESH_TOKEN_EXPIRES_IN,
    clientUrl: parsed.CLIENT_URL,
    cookieSecure: parsed.COOKIE_SECURE ?? parsed.NODE_ENV === 'production',
  };
}

const env = parseEnv();

module.exports = { env, parseEnv };
