"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/auth/authorization";
import { workspaceSchema } from "@/lib/domain/workspace";
import { publicError, type FormState } from "@/lib/domain/errors";
export async function createWorkspace(
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = workspaceSchema.safeParse({
    name: form.get("name"),
    businessType: form.get("businessType"),
    ownerConfirmed: form.get("ownerConfirmed") === "on",
  });
  if (!parsed.success)
    return {
      status: "error",
      message:
        "Enter a name of 2-120 characters, choose a business type and confirm your authority to create this workspace.",
    };
  let id: string;
  try {
    const { client } = await requireIdentity(true);
    const { data, error } = await client.rpc("create_workspace", {
      p_name: parsed.data.name,
      p_business_type: parsed.data.businessType,
      p_owner_confirmed: parsed.data.ownerConfirmed,
    });
    if (error || !data)
      return {
        status: "error",
        message:
          "Your business could not be saved. Check your connection and try again. If this continues, contact your workspace administrator.",
      };
    id = data;
  } catch (error) {
    return { status: "error", message: publicError(error).message };
  }
  revalidatePath("/app", "layout");
  redirect("/app/businesses/" + id);
}
