import * as z from 'zod';

const SYMBOL_PATTERN = /^[A-Za-z0-9.^=-]+$/;

export const positionFormSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1, 'Enter an investment symbol.')
    .max(20, 'Symbols must be 20 characters or fewer.')
    .regex(SYMBOL_PATTERN, 'Use letters, numbers, dots, hyphens, or exchange suffixes.'),
  quantity: z.number({ message: 'Enter the number of units you own.' }).positive(),
  averageCost: z.number({ message: 'Enter your average cost per unit.' }).positive(),
  notes: z.string().max(200, 'Notes must be 200 characters or fewer.')
});

export type PositionFormValues = z.infer<typeof positionFormSchema>;

export const storedPositionSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().regex(/^[A-Z0-9.^=-]+$/),
  quantity: z.number().positive(),
  averageCost: z.number().positive(),
  notes: z.string()
});

export const portfolioStorageSchema = z
  .object({
    version: z.literal(1),
    positions: z.array(storedPositionSchema),
    lookbackYears: z.union([z.literal(1), z.literal(3), z.literal(5)])
  })
  .superRefine(({ positions }, context) => {
    const seenSymbols = new Set<string>();
    positions.forEach((position, index) => {
      if (seenSymbols.has(position.symbol)) {
        context.addIssue({
          code: 'custom',
          path: ['positions', index, 'symbol'],
          message: 'Only one position per symbol is supported.'
        });
      }
      seenSymbols.add(position.symbol);
    });
  });
