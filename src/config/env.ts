import dotenv from 'dotenv';

dotenv.config();

export const env = {
  PORT: process.env.PORT || '5000',
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: process.env.DATABASE_URL || '',
  JWT_SECRET: process.env.JWT_SECRET || 'horizex_access_token_secret_32_chars_min_key',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'horizex_refresh_token_secret_32_chars_min_key',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  UPLOAD_DIR: process.env.UPLOAD_DIR || '',
};
