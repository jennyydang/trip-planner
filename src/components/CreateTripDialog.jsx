import { useState } from 'react';
import { Field, useFormikContext } from 'formik';
import { Dialog, Form, Input, SubmitButton, Button } from '@fluid-design/fluid-ui';
import { MapPinIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { LocationSearch } from './LocationSearch.jsx';
import { searchLocations } from '../lib/geocode.js';
import { navigate, useStore } from '../lib/store.jsx';

function LocationField() {
  const { values, setValues, setFieldValue, setFieldTouched, errors, touched } = useFormikContext();
  const loc = values.location;
  if (loc) {
    return (
      <div>
        <p className="mb-1.5 text-sm font-medium text-gray-600 dark:text-gray-300">Destination</p>
        <div className="flex items-start gap-3 rounded-xl bg-primary-50 px-3 py-2.5 ring-1 ring-primary-200 dark:bg-primary-900/30 dark:ring-primary-800">
          <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary-900 dark:text-primary-100">{loc.name}</p>
            <p className="truncate text-xs text-primary-700/80 dark:text-primary-200/70">{loc.displayName}</p>
          </div>
          <button
            type="button"
            aria-label="Change destination"
            onClick={() => setFieldValue('location', null)}
            className="rounded-md p-1 text-primary-700 hocus:bg-primary-100 dark:text-primary-200 dark:hocus:bg-primary-800"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <LocationSearch
        id="trip-location"
        label="Destination"
        placeholder="Search a city, region or country…"
        search={searchLocations}
        onSelect={(r) => {
          // Set both fields in one update: two setFieldValue calls validate
          // against stale values and leave a bogus "choose a destination" error.
          setValues({ ...values, location: r, name: values.name || `Trip to ${r.name}` });
          setFieldTouched('location', true, false);
        }}
      />
      {touched.location && errors.location && <p className="mt-1.5 text-xs text-rose-600">{errors.location}</p>}
    </div>
  );
}

function DateField({ name, label, min }) {
  return (
    <div className="flex-1">
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-gray-600 dark:text-gray-300">
        {label}
      </label>
      <Field id={name} name={name} type="date" min={min} className="fluid-input" />
    </div>
  );
}

function Dates() {
  const { values } = useFormikContext();
  return (
    <div className="flex gap-3">
      <DateField name="startDate" label="Start date" />
      <DateField name="endDate" label="End date" min={values.startDate || undefined} />
    </div>
  );
}

export function CreateTripDialog({ dismiss }) {
  const { createTrip } = useStore();
  const [submitting, setSubmitting] = useState(false);

  return (
    <Dialog className="w-full max-w-lg !overflow-visible !rounded-2xl !p-0">
      <Dialog.Header className="rounded-t-2xl">
        <div>
          <Dialog.Title>Plan a new trip</Dialog.Title>
          <Dialog.Description className="!mb-0 mt-1 text-sm text-gray-500">
            Pick a destination — you can invite travelers and pin places next.
          </Dialog.Description>
        </div>
        <Dialog.CloseButton dismiss={dismiss} />
      </Dialog.Header>
      <Form
        initialValues={{ name: '', location: null, startDate: '', endDate: '' }}
        validate={(v) => {
          const e = {};
          if (!v.name.trim()) e.name = 'Give your trip a name';
          if (!v.location) e.location = 'Choose a destination';
          if (v.startDate && v.endDate && v.endDate < v.startDate) e.endDate = 'End date is before start';
          return e;
        }}
        onSubmit={(v) => {
          if (submitting) return;
          setSubmitting(true);
          const id = createTrip({ ...v, name: v.name.trim() });
          dismiss();
          navigate(`/trips/${id}`);
        }}
      >
        <div className="space-y-4 px-4 pb-2 pt-4 sm:px-6">
          <LocationField />
          <Input name="name" id="name" label="Trip name" />
          <Dates />
        </div>
        <Dialog.Footer className="rounded-b-2xl">
          <SubmitButton className="btn-bold-primary" title="Create trip" />
          <Button weight="clear" onClick={dismiss}>
            Cancel
          </Button>
        </Dialog.Footer>
      </Form>
    </Dialog>
  );
}
