import "./secret-field.css";
import { Icon } from "@hyperscal/icons";
import { useState } from "react";
import { TextInput, type TextInputProps } from "./text-input";

export function SecretField({ label, id, ...props }: TextInputProps & { label: string; id: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="secret-field">
      <label className="form-field-label secret-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="secret-field-control">
        <TextInput
          {...props}
          className={["secret-field-input", props.className].filter(Boolean).join(" ")}
          id={id}
          type={visible ? "text" : "password"}
        />
        <button
          type="button"
          className="secret-field-toggle"
          aria-controls={id}
          aria-label={`${visible ? "Hide" : "Show"} ${label}`}
          disabled={props.disabled}
          onClick={() => setVisible((current) => !current)}
        >
          <Icon name={visible ? "eye-closed" : "eye"} aria-hidden="true" />
          <span>{visible ? "Hide" : "Show"}</span>
        </button>
      </div>
    </div>
  );
}
