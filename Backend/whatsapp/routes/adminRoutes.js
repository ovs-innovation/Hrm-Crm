import express from 'express';
import { protect } from '../../middlewares/authMiddleware.js';
import { requireStaff } from '../../middlewares/roleMiddleware.js';
import * as admin from '../controllers/adminController.js';

const router = express.Router();
router.use(protect, requireStaff);

router.get('/dashboard', admin.getDashboard);
router.get('/settings', admin.getSettings);
router.put('/settings', admin.updateSettings);

router.get('/keywords', admin.listKeywords);
router.post('/keywords', admin.createKeyword);
router.put('/keywords/:id', admin.updateKeyword);
router.delete('/keywords/:id', admin.deleteKeyword);

router.get('/flow', admin.getFlow);
router.put('/flow', admin.updateFlow);

router.get('/leads/export', admin.exportLeadsCsv);
router.get('/leads', admin.listLeads);
router.patch('/leads/:id/assign', admin.assignLead);
router.delete('/leads/:id', admin.deleteLead);

router.get('/messages', admin.listMessages);
router.post('/messages', admin.sendReply);
router.delete('/conversations/:phone', admin.deleteConversation);

export default router;
