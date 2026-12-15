// Enhanced Authentication System for PPIT Doc
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const winston = require('winston');
const NodeCache = require('node-cache');

// Logger setup
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Cache for token management
const tokenCache = new NodeCache({ stdTTL: 3600 }); // 1 hour TTL

// Enhanced JWT secret handling
const JWT_SECRET = process.env.JWT_SECRET || 'default-jwt-secret-please-change-in-production';
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || 'default-refresh-secret-please-change-in-production';

// Enhanced token management functions
function generateAccessToken(user) {
  try {
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role,
        email: user.email
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Cache the token for monitoring
    tokenCache.set(`access_${user.id}`, token);

    logger.info('Access token generated successfully', { userId: user.id });
    return token;
  } catch (error) {
    logger.error('Failed to generate access token', { error: error.message });
    throw new Error('Token generation failed');
  }
}

function generateRefreshToken(user) {
  try {
    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role
      },
      REFRESH_TOKEN_SECRET,
      { expiresIn: '7d' }
    );

    // Cache the refresh token
    tokenCache.set(`refresh_${user.id}`, token);

    logger.info('Refresh token generated successfully', { userId: user.id });
    return token;
  } catch (error) {
    logger.error('Failed to generate refresh token', { error: error.message });
    throw new Error('Refresh token generation failed');
  }
}

function verifyAccessToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    logger.info('Access token verified successfully', { userId: decoded.userId });
    return decoded;
  } catch (error) {
    logger.error('Access token verification failed', { error: error.message });
    throw new Error('Invalid or expired access token');
  }
}

function verifyRefreshToken(token) {
  try {
    const decoded = jwt.verify(token, REFRESH_TOKEN_SECRET);
    logger.info('Refresh token verified successfully', { userId: decoded.userId });
    return decoded;
  } catch (error) {
    logger.error('Refresh token verification failed', { error: error.message });
    throw new Error('Invalid or expired refresh token');
  }
}

// Token revocation mechanism
function revokeToken(userId, tokenType = 'all') {
  try {
    if (tokenType === 'access' || tokenType === 'all') {
      tokenCache.del(`access_${userId}`);
    }
    if (tokenType === 'refresh' || tokenType === 'all') {
      tokenCache.del(`refresh_${userId}`);
    }

    logger.info('Token revoked successfully', { userId, tokenType });
  } catch (error) {
    logger.error('Failed to revoke token', { error: error.message });
  }
}

// Enhanced password hashing
async function hashPassword(password) {
  try {
    const saltRounds = 12; // Increased security
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    return hashedPassword;
  } catch (error) {
    logger.error('Password hashing failed', { error: error.message });
    throw new Error('Password encryption failed');
  }
}

async function comparePassword(password, hashedPassword) {
  try {
    const isMatch = await bcrypt.compare(password, hashedPassword);
    return isMatch;
  } catch (error) {
    logger.error('Password comparison failed', { error: error.message });
    return false;
  }
}

// Rate limiting for authentication
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_TIME = 15 * 60 * 1000; // 15 minutes

function checkLoginRateLimit(ip, username) {
  const key = `${ip}:${username}`;
  const attempts = loginAttempts.get(key) || { count: 0, locked: false };

  if (attempts.locked && Date.now() - attempts.lockoutTime < LOCKOUT_TIME) {
    return true; // Locked
  }

  if (attempts.count >= MAX_LOGIN_ATTEMPTS) {
    attempts.locked = true;
    attempts.lockoutTime = Date.now();
    loginAttempts.set(key, attempts);
    return true; // Locked
  }

  return false; // Not locked
}

function incrementLoginAttempt(ip, username) {
  const key = `${ip}:${username}`;
  const attempts = loginAttempts.get(key) || { count: 0 };
  attempts.count++;
  loginAttempts.set(key, attempts);
}

function resetLoginAttempts(ip, username) {
  const key = `${ip}:${username}`;
  loginAttempts.delete(key);
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  revokeToken,
  hashPassword,
  comparePassword,
  checkLoginRateLimit,
  incrementLoginAttempt,
  resetLoginAttempts
};