import { describe, expect, it } from "vitest";
import { looksLikePhone, timelineTone, validateRequestForm } from "./logic";

const valid = { blood_group: "A+", component: "rbc", units: "2", urgency: "urgent", patient_ref: "KA-2291" };

describe("S-21 new request form", () => {
  it("accepts a complete form", () => {
    expect(validateRequestForm(valid)).toEqual({});
  });

  it("requires every field", () => {
    const errors = validateRequestForm({ blood_group: "", component: "", units: "", urgency: "", patient_ref: " " });
    expect(Object.values(errors)).toEqual(["required", "required", "required", "required", "required"]);
  });

  it("keeps units between 1 and 10 (Arabic digits too)", () => {
    expect(validateRequestForm({ ...valid, units: "11" }).units).toBe("range");
    expect(validateRequestForm({ ...valid, units: "0" }).units).toBe("range");
    expect(validateRequestForm({ ...valid, units: "١٠" }).units).toBeUndefined();
  });

  it("never accepts a phone number as the file number", () => {
    expect(validateRequestForm({ ...valid, patient_ref: "01012345678" }).patient_ref).toBe("fileNoPhone");
    expect(validateRequestForm({ ...valid, patient_ref: "+20 101 234 5678" }).patient_ref).toBe("fileNoPhone");
    expect(validateRequestForm({ ...valid, patient_ref: "٠١٠١٢٣٤٥٦٧٨" }).patient_ref).toBe("fileNoPhone");
    expect(validateRequestForm({ ...valid, patient_ref: "#$%" }).patient_ref).toBe("fileNo");
  });

  it("detects phone-like text only with 8+ digits", () => {
    expect(looksLikePhone("KA-2291")).toBe(false);
    expect(looksLikePhone("2026/118")).toBe(false);
    expect(looksLikePhone("0101-234-5678")).toBe(true);
  });
});

describe("S-22 timeline", () => {
  it("colours the closing events", () => {
    expect(timelineTone("issued")).toBe("success");
    expect(timelineTone("cancelled")).toBe("danger");
    expect(timelineTone("created")).toBe("neutral");
  });
});
