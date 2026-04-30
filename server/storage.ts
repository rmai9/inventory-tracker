import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, and } from "drizzle-orm";
import {
  storageLocations,
  inventoryItems,
  type InsertStorageLocation,
  type InsertInventoryItem,
  type StorageLocation,
  type InventoryItem,
} from "@shared/schema";

const sqlite = new Database("inventory.db");
sqlite.pragma("journal_mode = WAL");
export const db = drizzle(sqlite);

// Run migrations inline — add new columns if they don't exist
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS storage_locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    storage_location_id INTEGER NOT NULL REFERENCES storage_locations(id),
    vendor TEXT,
    brand TEXT,
    item_name TEXT NOT NULL,
    sku TEXT,
    category TEXT,
    package_count_per_case INTEGER,
    case_weight REAL,
    price_per_case REAL,
    price_per_package REAL,
    price_per_pound REAL,
    count REAL DEFAULT 0,
    count_type TEXT DEFAULT 'case',
    count_date TEXT
  );
`);

// Safe ALTER TABLE — add columns if they don't exist
function safeAddColumn(table: string, col: string, type: string) {
  try {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  } catch (_) {
    // Column already exists
  }
}
safeAddColumn("inventory_items", "category", "TEXT");
safeAddColumn("inventory_items", "price_per_pound", "REAL");
safeAddColumn("inventory_items", "count_date", "TEXT");

export interface IStorage {
  getStorageLocations(): StorageLocation[];
  createStorageLocation(data: InsertStorageLocation): StorageLocation;
  getOrCreateStorageLocation(name: string): StorageLocation;
  deleteStorageLocation(id: number): void;
  getItemsByLocation(locationId: number): InventoryItem[];
  getAllItems(): InventoryItem[];
  getItem(id: number): InventoryItem | undefined;
  createItem(data: InsertInventoryItem): InventoryItem;
  updateItem(id: number, data: Partial<InsertInventoryItem>): InventoryItem | undefined;
  deleteItem(id: number): void;
  updateItemCount(id: number, count: number, countType: string, countDate: string): InventoryItem | undefined;
  clearAllData(): void;
  bulkCreateItems(items: InsertInventoryItem[]): InventoryItem[];
  resetAllCounts(): void;
  findMatchingItem(locationId: number, itemName: string, sku: string | null): InventoryItem | undefined;
}

export class SqliteStorage implements IStorage {
  getStorageLocations(): StorageLocation[] {
    return db.select().from(storageLocations).all();
  }

  createStorageLocation(data: InsertStorageLocation): StorageLocation {
    return db.insert(storageLocations).values(data).returning().get();
  }

  getOrCreateStorageLocation(name: string): StorageLocation {
    const trimmed = name.trim();
    const existing = db.select().from(storageLocations)
      .where(eq(storageLocations.name, trimmed)).get();
    if (existing) return existing;
    return db.insert(storageLocations).values({ name: trimmed }).returning().get();
  }

  deleteStorageLocation(id: number): void {
    db.delete(inventoryItems).where(eq(inventoryItems.storageLocationId, id)).run();
    db.delete(storageLocations).where(eq(storageLocations.id, id)).run();
  }

  getItemsByLocation(locationId: number): InventoryItem[] {
    return db.select().from(inventoryItems)
      .where(eq(inventoryItems.storageLocationId, locationId)).all();
  }

  getAllItems(): InventoryItem[] {
    return db.select().from(inventoryItems).all();
  }

  getItem(id: number): InventoryItem | undefined {
    return db.select().from(inventoryItems)
      .where(eq(inventoryItems.id, id)).get();
  }

  createItem(data: InsertInventoryItem): InventoryItem {
    return db.insert(inventoryItems).values(data).returning().get();
  }

  updateItem(id: number, data: Partial<InsertInventoryItem>): InventoryItem | undefined {
    return db.update(inventoryItems).set(data)
      .where(eq(inventoryItems.id, id)).returning().get();
  }

  deleteItem(id: number): void {
    db.delete(inventoryItems).where(eq(inventoryItems.id, id)).run();
  }

  updateItemCount(id: number, count: number, countType: string, countDate: string): InventoryItem | undefined {
    return db.update(inventoryItems)
      .set({ count, countType, countDate })
      .where(eq(inventoryItems.id, id))
      .returning().get();
  }

  clearAllData(): void {
    db.delete(inventoryItems).run();
    db.delete(storageLocations).run();
  }

  resetAllCounts(): void {
    db.update(inventoryItems).set({ count: 0, countType: "case", countDate: null }).run();
  }

  bulkCreateItems(items: InsertInventoryItem[]): InventoryItem[] {
    const results: InventoryItem[] = [];
    for (const item of items) {
      results.push(db.insert(inventoryItems).values(item).returning().get());
    }
    return results;
  }

  // Find an item by name + SKU match for merge imports
  findMatchingItem(locationId: number, itemName: string, sku: string | null): InventoryItem | undefined {
    const items = this.getItemsByLocation(locationId);
    const nameLower = itemName.toLowerCase().trim();
    return items.find((i) => {
      const nameMatch = i.itemName.toLowerCase().trim() === nameLower;
      if (sku && i.sku) {
        return nameMatch && i.sku.toLowerCase().trim() === sku.toLowerCase().trim();
      }
      return nameMatch;
    });
  }
}

export const storage = new SqliteStorage();
