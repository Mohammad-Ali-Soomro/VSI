"use client";

import { useActionState } from "react";
import {
  createBusinessAction,
  renameBusinessAction,
  archiveBusinessAction,
} from "@/app/(app)/businesses/actions";
import { initialFormState } from "@/lib/domain/errors";
import { Button } from "@/components/ui/button";

export function BusinessForm({
  tenant,
}: {
  tenant?: { id: string; name: string; version: number };
}) {
  const [state, action, pending] = useActionState(
    tenant ? renameBusinessAction : createBusinessAction,
    initialFormState,
  );
  return (
    <form action={action} className="foundation-form" aria-busy={pending}>
      {tenant && (
        <>
          <input name="tenant_id" type="hidden" value={tenant.id} />
          <input name="version" type="hidden" value={tenant.version} />
        </>
      )}
      <label htmlFor="business-name">
        Business name
        <input
          id="business-name"
          name="name"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={120}
          defaultValue={tenant?.name}
          disabled={pending}
        />
      </label>
      <p className="form-help">
        Use a test business name. Avoid confidential or personal information.
      </p>
      {state.message && (
        <p
          className={`form-notice ${state.status}`}
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      )}
      <Button disabled={pending}>
        {pending ? "Saving…" : tenant ? "Save name" : "Create business"}
      </Button>
    </form>
  );
}

export function ArchiveForm({
  tenant,
}: {
  tenant: { id: string; version: number };
}) {
  const [state, action, pending] = useActionState(
    archiveBusinessAction,
    initialFormState,
  );
  return (
    <details className="archive-section">
      <summary>Archive this business</summary>
      <p>
        Archiving makes this business read only. It does not delete data.
        Restoration requires database administration in this milestone.
      </p>
      <form action={action} className="foundation-form">
        <input name="tenant_id" type="hidden" value={tenant.id} />
        <input name="version" type="hidden" value={tenant.version} />
        <label htmlFor="confirmation">
          Type ARCHIVE to confirm
          <input
            id="confirmation"
            name="confirmation"
            required
            pattern="ARCHIVE"
            autoComplete="off"
            disabled={pending}
          />
        </label>
        {state.message && (
          <p
            className={`form-notice ${state.status}`}
            role={state.status === "error" ? "alert" : "status"}
          >
            {state.message}
          </p>
        )}
        <Button variant="secondary" disabled={pending}>
          {pending ? "Archiving…" : "Confirm archive"}
        </Button>
      </form>
    </details>
  );
}
