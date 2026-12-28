const express = require('express');
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Every user management endpoint requires a valid JWT and live DB status check
router.use(authMiddleware);

router.get('/', userController.listUsers);
router.patch('/block', userController.blockUsers);
router.patch('/unblock', userController.unblockUsers);
router.delete('/unverified', userController.deleteUnverifiedUsers);
router.delete('/', userController.deleteUsers);

module.exports = router;
