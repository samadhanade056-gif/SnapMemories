import { z } from 'zod';

const phoneRegex = /^[+]?[\d\s()-]{7,20}$/;

export const registerSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters'),
    email: z
      .string({ required_error: 'Email address is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password cannot exceed 72 characters')
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
      .regex(/[a-z]/, 'Password must include at least one lowercase letter')
      .regex(/\d/, 'Password must include at least one number'),
    studioName: z
      .string()
      .trim()
      .min(2, 'Studio name must be at least 2 characters')
      .max(100, 'Studio name cannot exceed 100 characters'),
    phone: z
      .string()
      .trim()
      .optional()
      .or(z.literal(''))
      .refine((val) => !val || phoneRegex.test(val), {
        message: 'Please provide a valid phone number',
      }),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email address is required' })
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required'),
  }),
});
