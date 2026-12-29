import { createElement as h, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PointsPanel } from "@/components/report/fill/points-panel";
import { ActionForm } from "@/components/ui/action-form";
import { NumberField, PasswordField, TextArea, TextField } from "@/components/ui/field";
import { MonthFields } from "@/components/ui/month-fields";
import { SelectField } from "@/components/ui/select-field";

const html = <P extends object>(component: ComponentType<P>, props: P) => renderToStaticMarkup(h(component, props));
const nothing = () => {};

describe("a field that must be filled in", () => {
  it("has the asterisk, tells a screen reader, and is not called wrong while it is empty", () => {
    const list = html(SelectField, { label: "Peran", required: true, placeholder: "Pilih dulu", options: [] });
    const typed = [
      html(TextField, { label: "Nama", required: true }),
      html(TextArea, { label: "Nama", required: true }),
      html(PasswordField, { label: "Nama", required: true }),
    ];
    for (const field of typed) expect(field).toMatch(/aria-hidden="true">\*</);
    expect(list).toMatch(/role="img" aria-label="wajib diisi">\*</);
    for (const field of [...typed, list]) {
      expect(field).toMatch(/ required=""/);
      expect(field).toContain('aria-invalid="false"');
    }
    expect(html(MonthFields, { year: 2027, month: 1, years: [2027] }).match(/>\*</g)).toHaveLength(2);
  });

  it("is only marked when it is required, and says so when it may stay empty", () => {
    const optional = html(TextField, { label: "Nomor HP", optional: true });
    expect(optional).toContain("(boleh dikosongkan)");
    expect(optional).not.toMatch(/\*|required/);
    expect(html(TextField, { label: "Cari akun" })).not.toMatch(/\*|dikosongkan/);
  });

  it("shows a figure as still to fill in until there is one, and zero is one", () => {
    const figure = (value: number | null) => html(NumberField, { kind: "count", value, onChange: nothing, required: true });
    expect(figure(null)).toMatch(/aria-required="true".*data-empty="true".*placeholder="isi"/);
    for (const value of [0, 12]) expect(figure(value)).not.toContain("data-empty");
  });

  it("asks a list for a point or the tick, and for neither in the optional one", () => {
    const list = (todo: boolean, noneLabel: string | null) => html(PointsPanel, { value: { none: false, points: [] }, onChange: nothing, noneLabel, todo });
    expect(list(true, "Belum ada kendala").match(/aria-describedby="wajib-poin"/g)).toHaveLength(2);
    expect(list(true, "Belum ada kendala")).toContain("data-todo");
    expect(list(false, null)).not.toMatch(/data-todo|wajib-poin/);
  });
});

it("a form explains the asterisk before its first field", () => {
  const form = html(ActionForm, { action: async (state) => state, submit: "Simpan", children: h(TextField, { label: "Nama", required: true }) });
  expect(form.indexOf("wajib diisi")).toBeGreaterThan(0);
  expect(form.indexOf("wajib diisi")).toBeLessThan(form.indexOf("Nama"));
});
