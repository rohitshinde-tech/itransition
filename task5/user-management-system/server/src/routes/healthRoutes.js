const express = require('express');
const prisma = require('../config/prisma');
const { getEmailHealthStatus, getSmtpHealthStatus } = require('../config/mailer');

const router = express.Router();

router.get('/', async (req, res) => {
  const email =
    typeof getEmailHealthStatus === 'function'
      ? getEmailHealthStatus()
      : typeof getSmtpHealthStatus === 'function'
        ? getSmtpHealthStatus()
        : undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
      ...(email ? { email } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
      ...(email ? { email } : {}),
      timestamp: new Date().toISOString(),
    });
  }
});

module.exports = router;
