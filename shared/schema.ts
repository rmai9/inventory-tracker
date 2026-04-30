import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Storage locations (e.g., "Walk-in Cooler", "Dry Storage", "Freezer")
export const storageLocations = sqliteTable("storage_locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

export const insertStorageLocationSchema = createInsertSchema(storageLocations).omit({ id: true });
export type InsertStorageLocation = z.infer<typeof insertStorageLocationSchema>;
export type StorageLocation = typeof storageLocations.$inferSelect;

// Inventory items — each row is a unique item in a specific storage location
export const inventoryItems = sqliteTable("inventory_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  storageLocationId: integer("storage_location_id").notNull().references(() => storageLocations.id),
  vendor: text("vendor"),
  brand: text("brand"),
  itemName: text("item_name").notNull(),
  sku: text("sku"),
  category: text("category"),                       // NEW: category grouping
  packageCountPerCase: integer("package_count_per_case"),
  caseWeight: real("case_weight"),
  pricePerCase: real("price_per_case"),
  pricePerPackage: real("price_per_package"),
  pricePerPound: real("price_per_pound"),            // NEW: weight-based pricing
  // User input fields
  count: real("count").default(0),
  countType: text("count_type").default("case"),     // "case" or "package"
  countDate: text("count_date"),                     // NEW: ISO date string of when count was entered
});

export const insertInventoryItemSchema = createInsertSchema(inventoryItems).omit({ id: true });
export type InsertInventoryItem = z.infer<typeof insertInventoryItemSchema>;
export type InventoryItem = typeof inventoryItems.$inferSelect;
