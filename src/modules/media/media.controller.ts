import { Request, Response, NextFunction } from 'express';
import { saveBase64File } from '../../config/storage';
import { sendSuccess } from '../../utils/apiResponse.util';

export const uploadDirectBase64 = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { imageBase64, folder, fileName } = req.body;
    const uploadResult = await saveBase64File(imageBase64, `media/${folder}`, { fileName, kind: 'media' });
    return sendSuccess(res, uploadResult, 201);
  } catch (err) {
    return next(err);
  }
};
