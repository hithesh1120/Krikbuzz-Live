import { z } from 'zod';
import { PREDICTION_BUCKETS } from '../types/index.js';

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(6).max(128),
  name: z.string().trim().min(1).max(80),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(PREDICTION_BUCKETS),
});

export const chatMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(280, 'Message cannot exceed 280 characters'),
});

export const askQuestionSchema = z.object({
  question: z.string().trim().min(1, 'Question cannot be empty').max(300, 'Question cannot exceed 300 characters'),
});

export const nonNegativeIntSchema = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
