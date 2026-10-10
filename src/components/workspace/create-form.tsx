"use client";
import { useActionState, useState } from "react";
import { createWorkspace } from "@/app/(app)/app/actions";
import { initialFormState } from "@/lib/domain/errors";
import { businessTypes } from "@/lib/domain/workspace";
import { Button } from "@/components/ui/button";
export function CreateWorkspaceForm() {
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [state, action, pending] = useActionState(
    createWorkspace,
    initialFormState,
  );
  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      className="foundation-form ws-create-form"
      aria-busy={pending}
    >
      <label htmlFor="name">
        Business name
        <input
          id="name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          minLength={2}
          maxLength={120}
          autoComplete="organization"
          placeholder="The business you are building"
          disabled={pending}
        />
      </label>
      <label htmlFor="businessType">
        General business type
        <select
          id="businessType"
          name="businessType"
          required
          value={type}
          onChange={(event) => setType(event.target.value)}
          disabled={pending}
        >
          <option value="" disabled>
            Select a type
          </option>
          {Object.entries(businessTypes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="ws-checkbox">
        <input
          type="checkbox"
          name="ownerConfirmed"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          required
          disabled={pending}
        />
        <span>
          I own this business or am authorized to create its workspace.
        </span>
      </label>
      <p className="form-help">
        Use a test business for this prototype. You will become its workspace
        owner. No integrations or external actions are enabled.
      </p>
      {state.message && (
        <p role="alert" className="form-notice error">
          {state.message}
        </p>
      )}
      <Button disabled={pending}>
        {pending ? "Creating workspace..." : "Create business"}
      </Button>
    </form>
  );
}
