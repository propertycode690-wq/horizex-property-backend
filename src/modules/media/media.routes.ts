import { Router } from 'express';
import { uploadDirectBase64 } from './media.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { base64UploadSchema } from './media.schema';
import { authenticate } from '../../middlewares/auth.middleware';

const router = Router();

// Protect all media endpoints with authentication
router.use(authenticate);

router.post('/upload-base64', validateRequest(base64UploadSchema), uploadDirectBase64);

export default router;
