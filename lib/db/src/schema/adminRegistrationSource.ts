import {pgSchema,text,timestamp} from "drizzle-orm/pg-core";
const schema=pgSchema("iattom_admin_attribution");
export const adminRegistrationSource=schema.table("registration_source",{
  clerkUserId:text("clerk_user_id").primaryKey(),
  source:text("source").notNull(),
  capturedAt:timestamp("captured_at",{withTimezone:true}).notNull(),
  recordedAt:timestamp("recorded_at",{withTimezone:true}).notNull().defaultNow(),
});
