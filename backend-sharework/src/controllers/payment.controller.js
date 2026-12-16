import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as paymentService from '../services/payment.service.js';
import { handleRazorpayWebhook } from '../services/razorpayPayment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createOrder = asyncHandler(async (req, res) => {
  const result = await paymentService.createOrder(req.user.id, req.body.projectId);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const verifyCheckout = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyCheckoutPayment(req.user.id, req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const result = await handleRazorpayWebhook({
    rawBody: req.rawBody,
    signature: req.get('x-razorpay-signature'),
    eventId: req.get('x-razorpay-event-id'),
  });
  res.status(result.statusCode).json({ success: result.statusCode === HTTP_STATUS.OK });
});
