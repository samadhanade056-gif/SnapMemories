import { z } from 'zod';

const statusEnum = z.enum(['draft', 'live', 'processing', 'archived']);

const settingsSchema = z
  .object({
    allowDownload: z.boolean().optional(),
    requireGuestName: z.boolean().optional(),
    faceSearchEnabled: z.boolean().optional(),
    privateOnlyYou: z.boolean().optional(),
    liveMode: z.boolean().optional(),
    expiryDate: z
      .union([z.string().trim(), z.null()])
      .optional()
      .transform((val) => {
        if (!val) return null;
        const parsed = new Date(val);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }),
    albumQuota: z.coerce.number().int().min(0).max(5000).optional(),
  })
  .optional();

const coverImageSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))
  .refine(
    (val) => {
      if (!val) return true;
      return (
        val.startsWith('/uploads/') ||
        val.startsWith('https://') ||
        val.startsWith('http://')
      );
    },
    { message: 'Cover image must be a valid URL or uploaded path.' }
  );

export const createEventSchema = z.object({
  body: z.object({
    eventName: z
      .string({ required_error: 'Event name is required' })
      .trim()
      .min(2, 'Event name must be at least 2 characters')
      .max(120, 'Event name cannot exceed 120 characters'),
    eventDate: z
      .string({ required_error: 'Event date is required' })
      .trim()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: 'Please provide a valid event date',
      }),
    location: z
      .string()
      .trim()
      .max(160, 'Location cannot exceed 160 characters')
      .optional()
      .default(''),
    coverImage: coverImageSchema.default(''),
    status: statusEnum.optional().default('draft'),
    settings: settingsSchema,
  }),
});

export const updateEventSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid event ID'),
  }),
  body: z.object({
    eventName: z
      .string()
      .trim()
      .min(2, 'Event name must be at least 2 characters')
      .max(120, 'Event name cannot exceed 120 characters')
      .optional(),
    eventDate: z
      .string()
      .trim()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: 'Please provide a valid event date',
      })
      .optional(),
    location: z
      .string()
      .trim()
      .max(160, 'Location cannot exceed 160 characters')
      .optional(),
    coverImage: coverImageSchema,
    status: statusEnum.optional(),
    settings: settingsSchema,
  }),
});

export const eventIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid event ID'),
  }),
});

export const listEventsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(9),
    search: z.string().trim().max(100).optional().default(''),
    status: z.enum(['all', 'draft', 'live', 'processing', 'archived']).optional().default('all'),
    sort: z.enum(['newest', 'oldest', 'date_asc', 'date_desc', 'photos']).optional().default('newest'),
  }),
});
