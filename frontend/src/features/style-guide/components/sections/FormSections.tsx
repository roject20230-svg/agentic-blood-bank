/** Style guide: form fields in every state. */
import { useState } from "react";
import {
  BLOOD_GROUPS,
  Checkbox,
  ChoiceGroup,
  PasswordField,
  ProgressBar,
  SegmentedControl,
  SelectField,
  TextField,
  TextareaField,
} from "@/design-system";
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
        <PasswordField label={f.passwordLabel} autoComplete="off" defaultValue="Demo-2026-pass" />
        <TextareaField label={f.notesLabel} placeholder={f.notesPlaceholder} rows={3} />
        <Checkbox label={f.consentLabel} className="md:col-span-2" />
      </div>
    </StyleSection>
  );
}

export function ChoiceSection() {
  const { t } = useI18n();
  const f = t.styleGuide.fields;
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [segment, setSegment] = useState<"all" | "centre" | "mobile">("all");
  const [progress, setProgress] = useState(0.4);
  return (
    <>
      <StyleSection id="choices" title={t.styleGuide.sections.choices}>
        <div className="grid max-w-3xl gap-6">
          <ChoiceGroup
            type="radio"
            legend={f.choiceLegend}
            columns={2}
            value={channel}
            onChange={setChannel}
            options={[
              { value: "whatsapp", label: f.choiceA, description: f.choiceAHint },
              { value: "email", label: f.choiceB, description: f.choiceBHint },
            ]}
          />
          <SegmentedControl
            label={f.segmentLabel}
            value={segment}
            onChange={setSegment}
            options={[
              { value: "all", label: f.segmentAll },
              { value: "centre", label: f.segmentCentre },
              { value: "mobile", label: f.segmentMobile },
            ]}
          />
        </div>
      </StyleSection>
      <StyleSection id="progress" title={t.styleGuide.sections.progress}>
        <button type="button" className="w-full max-w-md text-start" onClick={() => setProgress((p) => (p >= 1 ? 0.2 : p + 0.2))}>
          <ProgressBar value={progress} label={f.progressLabel} />
        </button>
      </StyleSection>
    </>
  );
}
