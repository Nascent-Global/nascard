"use client";

import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  id?: string;
  className?: string;
  helperText?: string;
}

export default function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  id,
  className,
  helperText,
}: SelectFieldProps<T>) {
  // Options load asynchronously, so the value can briefly have no matching entry
  const isKnown = options.some((o) => o.value === value);

  return (
    <TextField
      select
      id={id}
      label={label}
      value={isKnown ? value : ""}
      onChange={(e) => onChange(e.target.value as T)}
      className={className}
      helperText={helperText}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}
