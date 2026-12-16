import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { newPasswordIssue } from '../validations/passwordPolicy.js';

export const hashPassword = async (password) => {
  const issue = newPasswordIssue(password);
  if (issue) {
    throw new AppError(issue, HTTP_STATUS.BAD_REQUEST);
  }
  return bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
};

export const comparePassword = async (password, passwordHash) =>
  bcrypt.compare(password, passwordHash);
