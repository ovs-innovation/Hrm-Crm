import express from 'express';
import { inboundWebhook, verifyWebhook } from '../controllers/webhookController.js';

const router = express.Router();
router.get('/verify', verifyWebhook);
router.post('/whatsapp', inboundWebhook);
export default router;
