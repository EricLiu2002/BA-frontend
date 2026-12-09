import { useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { usePickerContext } from '@mui/x-date-pickers/hooks';
import { formatMonthLabel, shiftMonth } from '../lib/month';

/** Stands in for the picker's text field: the month label itself is the button that opens the picker. */
function MonthLabelButton() {
  const picker = usePickerContext<Dayjs | null>();
  const value = picker.value;
  return (
    <Button
      ref={picker.triggerRef}
      color="inherit"
      aria-live="polite"
      aria-haspopup="dialog"
      onClick={() => picker.setOpen((open) => !open)}
      sx={{ minWidth: '9rem', fontWeight: 600, fontSize: '1rem' }}
    >
      {value ? formatMonthLabel(value.format('YYYY-MM')) : ''}
    </Button>
  );
}

interface MonthPickerProps {
  month: string;
  onChange: (month: string) => void;
}

export function MonthPicker({ month, onChange }: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const arrowSx = { border: 1, borderColor: 'divider', borderRadius: 1.5, width: '2rem', height: '2rem' } as const;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <IconButton aria-label="Previous month" onClick={() => onChange(shiftMonth(month, -1))} sx={arrowSx}>
        ‹
      </IconButton>
      <DatePicker
        views={['year', 'month']}
        openTo="month"
        value={dayjs(`${month}-01`)}
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        // Choosing a month is the last step, so it should apply straight away on every screen size.
        closeOnSelect
        onAccept={(value) => {
          if (value?.isValid()) onChange(value.format('YYYY-MM'));
        }}
        slots={{ field: MonthLabelButton }}
      />
      <IconButton aria-label="Next month" onClick={() => onChange(shiftMonth(month, 1))} sx={arrowSx}>
        ›
      </IconButton>
    </Box>
  );
}
