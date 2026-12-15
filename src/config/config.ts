import dotenv from 'dotenv';

dotenv.config();

export interface EnvConfig {
    PORT: string;
    DATABASE_URL: string;
    INTERNAL_API_SECRET: string;
}

export const config: EnvConfig = {
    PORT: process.env.PORT || '3000',
    DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:your_password@localhost:5432/ppit_center_db',
    INTERNAL_API_SECRET: process.env.INTERNAL_API_SECRET || 'PPIT_SUPER_SECRET_KEY_2026',
};

export default config;