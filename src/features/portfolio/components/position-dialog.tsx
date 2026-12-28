'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { useAppForm } from '@/lib/form';
import { positionFormSchema, type PositionFormValues } from '../schemas/position';
import type { PortfolioPosition } from '../types';

interface PositionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  position?: PortfolioPosition;
  availableSymbols: string[];
  onSave: (position: PortfolioPosition) => boolean;
}

export function PositionDialog({
  open,
  onOpenChange,
  position,
  availableSymbols,
  onSave
}: PositionDialogProps) {
  const formSchema = useMemo(
    () =>
      positionFormSchema.superRefine(({ symbol }, context) => {
        const normalizedSymbol = symbol.trim().toUpperCase();
        const isUnchangedPositionSymbol = normalizedSymbol === position?.symbol;

        if (
          normalizedSymbol &&
          !availableSymbols.includes(normalizedSymbol) &&
          !isUnchangedPositionSymbol
        ) {
          context.addIssue({
            code: 'custom',
            path: ['symbol'],
            message: 'Download local price history for this symbol before adding it.'
          });
        }
      }),
    [availableSymbols, position?.symbol]
  );
  const form = useAppForm({
    defaultValues: {
      symbol: position?.symbol ?? '',
      quantity: position?.quantity,
      averageCost: position?.averageCost,
      notes: position?.notes ?? ''
    } as PositionFormValues,
    validators: { onSubmit: formSchema },
    onSubmit: ({ value }) => {
      const saved = onSave({
        id: position?.id ?? crypto.randomUUID(),
        symbol: value.symbol.trim().toUpperCase(),
        quantity: value.quantity,
        averageCost: value.averageCost,
        notes: value.notes.trim()
      });
      if (!saved) {
        return;
      }
      handleOpenChange(false);
    }
  });

  function handleOpenChange(isOpen: boolean) {
    if (!isOpen) {
      form.reset();
    }
    onOpenChange(isOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{position ? 'Edit investment' : 'Add investment'}</DialogTitle>
          <DialogDescription>
            Enter your position. It will be saved in this browser only.
          </DialogDescription>
        </DialogHeader>
        <form
          id='position-form'
          className='flex flex-col gap-5'
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            <div className='grid gap-4 sm:grid-cols-2'>
              <form.AppField
                name='symbol'
                children={(field) => (
                  <field.TextField
                    label='Symbol'
                    required
                    placeholder='BTC or BTC-USD'
                    description={
                      availableSymbols.length > 0
                        ? `Downloaded symbols: ${availableSymbols.join(', ')}.`
                        : 'No local price history has been downloaded yet.'
                    }
                  />
                )}
              />
              <form.AppField
                name='quantity'
                children={(field) => (
                  <field.TextField
                    label='Units held'
                    type='number'
                    min='0'
                    step='any'
                    required
                    placeholder='0.25'
                  />
                )}
              />
              <form.AppField
                name='averageCost'
                children={(field) => (
                  <field.TextField
                    label='Average cost per unit (USD)'
                    type='number'
                    min='0'
                    step='any'
                    required
                    placeholder='25000'
                  />
                )}
              />
              <form.AppField
                name='notes'
                children={(field) => (
                  <field.TextField label='Notes' placeholder='Optional' maxLength={200} />
                )}
              />
            </div>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button type='button' variant='outline' onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button type='submit' form='position-form'>
            {position ? 'Save changes' : 'Add investment'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
