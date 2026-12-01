import express from 'express';
import { protect } from '../../middlewares/authMiddleware.js';
import { requireEngineering, requireEngineeringAdmin } from '../middleware/access.js';
import * as ctrl from '../controllers/githubController.js';

const router = express.Router();

router.post('/webhooks', ctrl.webhook);

router.use(protect, requireEngineering);

router.get('/access', (req, res) => res.json({ level: req.engineeringLevel }));
router.get('/executive', ctrl.getExecutive);
router.get('/team', ctrl.getTeam);
router.get('/people', ctrl.getPeople);
router.get('/people/:login', ctrl.getProfile);
router.get('/repositories', ctrl.getRepos);
router.get('/summary', ctrl.getSummary);
router.get('/productivity', ctrl.getProductivity);
router.get('/timeline', ctrl.getTimeline);
router.get('/projects', ctrl.getProjects);
router.get('/notices', ctrl.getNotices);
router.patch('/notices/:id/read', ctrl.readNotice);
router.get('/briefing', ctrl.getBriefing);
router.get('/scorecards', ctrl.getScorecards);
router.get('/project-health', ctrl.getProjectHealth);
router.get('/feed', ctrl.getFeed);
router.get('/search', ctrl.getSearch);
router.get('/record', ctrl.getRecord);
router.get('/activity/:id', ctrl.getDetail);
router.get('/reports/:kind', ctrl.getReport);
router.get('/sync-logs', requireEngineeringAdmin, ctrl.syncLogs);

router.get('/settings', ctrl.getSettings);
router.put('/settings', requireEngineeringAdmin, ctrl.putSettings);
router.post('/settings/test', requireEngineeringAdmin, ctrl.testConnection);
router.get('/remote/orgs', requireEngineeringAdmin, ctrl.orgs);
router.get('/remote/repos', requireEngineeringAdmin, ctrl.remoteRepos);
router.post('/sync', requireEngineeringAdmin, ctrl.syncNow);

export default router;
