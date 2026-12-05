/** Style guide: form fields in every state. */
import { useState } from "react";
import { BLOOD_GROUPS, Checkbox, SelectField, TextField, TextareaField } from "@/design-system";
import { useI18n } from "@/i18n";
import { StyleSection } from "../StyleSection";

export function FieldSection() {
  const { t } = useI18n();
  const f = t.styleGuide.fields;
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  // Live inline validation demo: the error appears after the first blur while empty.
  const nameError = touched && name.trim().length < 3 ? f.nameError : undefined;

  return (
    <StyleSection id="inputs" title={t.styleGuide.sections.inputs}>
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <TextField
          label={f.nameLabel}
          hint={f.nameHint}
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(true)}
          error={nameError}
          autoComplete="name"
        />
        <TextField label={f.emailLabel} type="email" placeholder={f.emailPlaceholder} leadingIcon="mail" dir="ltr" />
        <TextField label={f.nameLabel} error={f.nameError} defaultValue="Al" />
        <TextField label={f.disabledLabel} disabled defaultValue="BB-2041" dir="ltr" />
        <SelectField
          label={f.groupLabel}
          placeholder={f.groupPlaceholder}
          options={BLOOD_GROUPS.map((group) => ({ value: group, label: group }))}
        />
        <TextareaField label={f.notesLabel} placeholder={f.notesPlaceholder} rows={3} />
        <Checkbox label={f.consentLabel} className="md:col-span-2" />
      </div>
    </StyleSection>
  );
}
