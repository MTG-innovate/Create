import "server-only";
import { cache } from "react";
import type { Plan } from "@/lib/billing";
import { createClient } from "@/lib/supabase/server";

/**
 * The Care Circle's plan, asked as the signed-in person. The database decides
 * who has Plus; the screens only follow it.
 */
export const getPlan = cache(async (familyId: string): Promise<Plan> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("family_plan", { family: familyId });
  if (error) throw error;
  return data as Plan;
});
