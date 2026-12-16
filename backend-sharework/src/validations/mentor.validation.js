import { z } from 'zod';
import { MENTOR_ROLES, MENTOR_SERVICES } from '../constants/mentor.js';
import { contactFreeString } from './contact.validation.js';

export const mentorChatSchema = z
  .object({
    service: z.enum(MENTOR_SERVICES),
    role: z.enum(MENTOR_ROLES),
    message: contactFreeString(z.string().trim().min(1).max(2000)),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: contactFreeString(z.string().trim().min(1).max(2000)),
        }).strict(),
      )
      .max(10)
      .default([]),
  })
  .strict();
