import { Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { validateObjectIdParam } from '../validators/common.validator.js';
import { validateListQuery } from '../validators/sharing.validator.js';
import {
  listPublications,
  getMyPublications,
  getPublicationById,
  getPublicationFacets,
  getPublicationByCode,
  refreshPublication,
  unpublishPublication,
} from '../controllers/sharedPublication.controller.js';
import { copyPublication, copyPublicationByCode } from '../controllers/setupCopy.controller.js';

const router = Router();

router.use(verifyJWT);

router.get('/', validateListQuery, listPublications);
// Must stay above /:publicationId or "mine", "facets", "code" would be read as an id
router.get('/facets', getPublicationFacets);
router.get('/mine', getMyPublications);
router.get('/code/:code', getPublicationByCode);
router.post('/code/:code/copy', copyPublicationByCode);

const withId = validateObjectIdParam('publicationId');

router.get('/:publicationId', withId, getPublicationById);
router.put('/:publicationId/refresh', withId, refreshPublication);
router.patch('/:publicationId/unpublish', withId, unpublishPublication);
router.post('/:publicationId/copy', withId, copyPublication);

export default router;