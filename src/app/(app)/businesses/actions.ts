"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/auth/authorization";
import {
  createBusiness,
  renameBusiness,
  archiveBusiness,
} from "@/lib/data/businesses";
import { publicError, type FormState } from "@/lib/domain/errors";

export async function createBusinessAction(
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  let tenant: string;
  try {
    tenant = await createBusiness(await requireIdentity(true), {
      name: form.get("name"),
    });
  } catch (error) {
    return { status: "error", message: publicError(error).message };
  }
  revalidatePath("/businesses");
  redirect(`/businesses/${tenant}`);
}

export async function renameBusinessAction(
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    await renameBusiness(await requireIdentity(true), form.get("tenant_id"), {
      name: form.get("name"),
      version: Number(form.get("version")),
    });
  } catch (error) {
    return { status: "error", message: publicError(error).message };
  }
  revalidatePath("/businesses", "layout");
  revalidatePath("/app", "layout");
  return {
    status: "success",
    message: "Business name saved. An audit event was recorded.",
  };
}

export async function archiveBusinessAction(
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    await archiveBusiness(await requireIdentity(true), form.get("tenant_id"), {
      version: Number(form.get("version")),
      confirmation: form.get("confirmation"),
    });
  } catch (error) {
    return { status: "error", message: publicError(error).message };
  }
  revalidatePath("/businesses", "layout");
  revalidatePath("/app", "layout");
  return {
    status: "success",
    message:
      "Business archived. Its data and audit history remain available for review.",
  };
}
