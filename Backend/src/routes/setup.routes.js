import { Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { loadOwnedSetup } from '../middlewares/setup.middleware.js';
import { syncOnRead } from '../middlewares/syncOnRead.middleware.js';
import {
  validateCreateSetup,
  validateUpdateSetup,
} from '../validators/setup.validator.js';
import { validatePublishBody } from '../validators/sharing.validator.js';
import {
  createSetup,
  getMySetups,
  getSetupById,
  updateSetup,
  archiveSetup,
  setActiveSetup,
  getSetupDeleteImpact,
  deleteSetup,
  getActiveSetup,
} from '../controllers/setup.controller.js';
import { publishSetup } from '../controllers/sharedPublication.controller.js';
import { getHomeBundle, getOfflineBundle } from '../controllers/home.controller.js';

const router = Router();

router.use(verifyJWT);

router.route('/').post(validateCreateSetup, createSetup).get(getMySetups);
router.get('/active', getActiveSetup);
router
  .route('/:setupId')
  .get(loadOwnedSetup, getSetupById)
  .patch(loadOwnedSetup, validateUpdateSetup, updateSetup)
  .delete(loadOwnedSetup, deleteSetup);

router.patch('/:setupId/archive', loadOwnedSetup, archiveSetup);
router.patch('/:setupId/activate', loadOwnedSetup, setActiveSetup);
router.get('/:setupId/home', loadOwnedSetup, syncOnRead, getHomeBundle);
router.get('/:setupId/offline-bundle', loadOwnedSetup, syncOnRead, getOfflineBundle);
router.get('/:setupId/delete-impact', loadOwnedSetup, getSetupDeleteImpact);
router.post('/:setupId/publish', loadOwnedSetup, validatePublishBody, publishSetup);

export default router;