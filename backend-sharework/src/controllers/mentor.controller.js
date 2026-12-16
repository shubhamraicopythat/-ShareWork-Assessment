import { HTTP_STATUS } from '../constants/httpStatus.js';
import { createMentorReply } from '../services/mentor.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const chatWithMentor = asyncHandler(async (req, res) => {
  const result = await createMentorReply(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    agent: 'W',
    ...result,
  });
});
