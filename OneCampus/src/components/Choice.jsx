import React from 'react';
import { Field } from './Ui';

const Choice = ({ label, value, options, onChange, error, disabled, hint }) => (
  <Field
    as="select"
    label={label}
    value={value}
    onChangeText={onChange}
    error={error}
    disabled={disabled}
    hint={hint}
    placeholder={`Select ${label.toLowerCase()}`}
  >
    <option value="">Select {label.toLowerCase()}</option>
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </Field>
);

export default Choice;
