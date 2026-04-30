import type { Express } from "express";
import type { Server } from "http";
import multer from "multer";
import * as XLSX from "xlsx";
import { storage } from "./storage";

const upload = multer({ storage: multer.memoryStorage() });

export function registerRoutes(server: Server, app: Express) {
  // ====== STORAGE LOCATIONS ======

  app.get("/api/locations", (_req, res) => {
    res.json(storage.getStorageLocations());
  });

  app.post("/api/locations", (req, res) => {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Location name is required" });
    }
    try {
      const location = storage.createStorageLocation({ name: name.trim() });
      res.json(location);
    } catch (e: any) {
      if (e.message?.includes("UNIQUE")) {
        return res.status(409).json({ error: "Location already exists" });
      }
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/locations/:id", (req, res) => {
    storage.deleteStorageLocation(Number(req.params.id));
    res.json({ success: true });
  });

  // ====== INVENTORY ITEMS ======

  app.get("/api/items", (_req, res) => {
    res.json(storage.getAllItems());
  });

  app.get("/api/items/location/:locationId", (req, res) => {
    res.json(storage.getItemsByLocation(Number(req.params.locationId)));
  });

  app.post("/api/items", (req, res) => {
    const data = req.body;
    if (!data.itemName || !data.storageLocationId) {
      return res.status(400).json({ error: "Item name and storage location are required" });
    }
    const item = storage.createItem(data);
    res.json(item);
  });

  app.patch("/api/items/:id", (req, res) => {
    const item = storage.updateItem(Number(req.params.id), req.body);
    if (!item) return res.status(404).json({ error: "Item not found" });
    res.json(item);
  });

  app.patch("/api/items/:id/count", (req, res) => {
    const { count, countType } = req.body;
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const item = storage.updateItemCount(
      Number(req.params.id),
      Number(count) || 0,
      countType || "case",
      today
    );
    if (!item) return res.status(404).json({ error: "Item not found" });
    res.json(item);
  });

  app.delete("/api/items/:id", (req, res) => {
    storage.deleteItem(Number(req.params.id));
    res.json({ success: true });
  });

  // ====== BULK RESET COUNTS ======

  app.post("/api/items/reset-counts", (_req, res) => {
    storage.resetAllCounts();
    res.json({ success: true });
  });

  // ====== IMPORT EXCEL ======
  // mode=replace (default): clears all data and imports fresh
  // mode=merge: matches items by name+SKU within each location sheet
  //   - If same countDate, adds incoming count to existing count
  //   - If different countDate, replaces count
  //   - New items are added, item info is updated from imported data

  app.post("/api/import", upload.single("file"), (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const mode = (req.body?.mode || req.query?.mode || "replace") as string;
      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });

      if (mode === "replace") {
        storage.clearAllData();
      }

      let totalItems = 0;
      let mergedItems = 0;
      const locationNames: string[] = [];

      for (const sheetName of workbook.SheetNames) {
        const worksheet = workbook.Sheets[sheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
        if (rows.length === 0) continue;

        const location = storage.getOrCreateStorageLocation(sheetName);
        locationNames.push(sheetName);

        for (const row of rows) {
          const mapped = mapRowToItem(row);
          if (!mapped.itemName) continue;

          const incomingCount = mapped.count ? Number(mapped.count) : 0;
          const incomingCountType = mapped.countType || "case";
          const incomingCountDate = mapped.countDate || null;

          if (mode === "merge") {
            // Try to find existing item
            const existing = storage.findMatchingItem(location.id, mapped.itemName, mapped.sku || null);
            if (existing) {
              // Same date? Add counts. Different date or no date? Replace.
              let newCount = incomingCount;
              if (incomingCountDate && existing.countDate === incomingCountDate && incomingCount > 0) {
                newCount = (existing.count || 0) + incomingCount;
              }

              // Update item info + count
              storage.updateItem(existing.id, {
                vendor: mapped.vendor || existing.vendor,
                brand: mapped.brand || existing.brand,
                sku: mapped.sku || existing.sku,
                category: mapped.category || existing.category,
                packageCountPerCase: mapped.packageCountPerCase ? Number(mapped.packageCountPerCase) : existing.packageCountPerCase,
                caseWeight: mapped.caseWeight ? Number(mapped.caseWeight) : existing.caseWeight,
                pricePerCase: mapped.pricePerCase ? Number(mapped.pricePerCase) : existing.pricePerCase,
                pricePerPackage: mapped.pricePerPackage ? Number(mapped.pricePerPackage) : existing.pricePerPackage,
                pricePerPound: mapped.pricePerPound ? Number(mapped.pricePerPound) : existing.pricePerPound,
                count: newCount,
                countType: incomingCount > 0 ? incomingCountType : existing.countType,
                countDate: incomingCountDate || existing.countDate,
              });
              mergedItems++;
              continue;
            }
          }

          // Create new item
          storage.createItem({
            storageLocationId: location.id,
            vendor: mapped.vendor || null,
            brand: mapped.brand || null,
            itemName: mapped.itemName,
            sku: mapped.sku || null,
            category: mapped.category || null,
            packageCountPerCase: mapped.packageCountPerCase ? Number(mapped.packageCountPerCase) : null,
            caseWeight: mapped.caseWeight ? Number(mapped.caseWeight) : null,
            pricePerCase: mapped.pricePerCase ? Number(mapped.pricePerCase) : null,
            pricePerPackage: mapped.pricePerPackage ? Number(mapped.pricePerPackage) : null,
            pricePerPound: mapped.pricePerPound ? Number(mapped.pricePerPound) : null,
            count: incomingCount,
            countType: incomingCountType,
            countDate: incomingCountDate,
          });
          totalItems++;
        }
      }

      res.json({
        success: true,
        mode,
        totalItems,
        mergedItems,
        locations: locationNames,
        sheetsProcessed: workbook.SheetNames.length,
      });
    } catch (e: any) {
      console.error("Import error:", e);
      res.status(500).json({ error: `Import failed: ${e.message}` });
    }
  });

  // ====== EXPORT EXCEL ======

  app.get("/api/export", (_req, res) => {
    try {
      const locations = storage.getStorageLocations();
      const workbook = XLSX.utils.book_new();
      const today = new Date().toISOString().split("T")[0];

      const headers = [
        "Vendor", "Brand", "Item Name", "SKU", "Category",
        "Packages Per Case", "Case Weight", "Price Per Case",
        "Price Per Package", "Price Per Pound",
        "Count", "Count Type", "Count Date", "Total Cost", "Notes"
      ];

      for (const location of locations) {
        const items = storage.getItemsByLocation(location.id);

        const rows = items.map((item) => {
          const hasMissingInfo = !item.vendor || !item.brand || !item.sku ||
            !item.packageCountPerCase || !item.caseWeight ||
            !item.pricePerCase || !item.pricePerPackage;

          const count = item.count || 0;
          const countType = item.countType || "case";

          let totalCost = 0;
          if (count > 0) {
            if (countType === "case" && item.pricePerCase) {
              totalCost = count * item.pricePerCase;
            } else if (countType === "package" && item.pricePerPackage) {
              totalCost = count * item.pricePerPackage;
            }
          }

          // Weight-based total: cases * caseWeight * pricePerPound
          let weightCost = 0;
          if (count > 0 && item.pricePerPound && item.caseWeight) {
            weightCost = count * item.caseWeight * item.pricePerPound;
          }
          // Use weight cost if it's available and there's no case price
          if (weightCost > 0 && totalCost === 0) {
            totalCost = weightCost;
          }

          const notes: string[] = [];
          if (hasMissingInfo && count === 0) notes.push("FIX - Missing Info");

          return {
            "Vendor": item.vendor || "",
            "Brand": item.brand || "",
            "Item Name": item.itemName,
            "SKU": item.sku || "",
            "Category": item.category || "",
            "Packages Per Case": item.packageCountPerCase || "",
            "Case Weight": item.caseWeight || "",
            "Price Per Case": item.pricePerCase ? Number(item.pricePerCase.toFixed(2)) : "",
            "Price Per Package": item.pricePerPackage ? Number(item.pricePerPackage.toFixed(2)) : "",
            "Price Per Pound": item.pricePerPound ? Number(item.pricePerPound.toFixed(2)) : "",
            "Count": count || 0,
            "Count Type": countType,
            "Count Date": item.countDate || "",
            "Total Cost": totalCost ? Number(totalCost.toFixed(2)) : 0,
            "Notes": notes.join("; "),
          };
        });

        if (rows.length === 0) {
          const ws = XLSX.utils.aoa_to_sheet([headers]);
          XLSX.utils.book_append_sheet(workbook, ws, location.name);
        } else {
          const ws = XLSX.utils.json_to_sheet(rows);
          ws["!cols"] = [
            { wch: 18 }, { wch: 16 }, { wch: 24 }, { wch: 16 }, { wch: 16 },
            { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 14 },
            { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 20 },
          ];
          XLSX.utils.book_append_sheet(workbook, ws, location.name);
        }
      }

      if (locations.length === 0) {
        const ws = XLSX.utils.aoa_to_sheet([headers]);
        XLSX.utils.book_append_sheet(workbook, ws, "Sheet1");
      }

      const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="inventory_${today}.xlsx"`);
      res.send(Buffer.from(buffer));
    } catch (e: any) {
      console.error("Export error:", e);
      res.status(500).json({ error: `Export failed: ${e.message}` });
    }
  });
}

// Flexible column name mapping for Excel import
function mapRowToItem(row: Record<string, any>) {
  const keys = Object.keys(row);

  function findCol(...patterns: string[]): any {
    for (const pattern of patterns) {
      const found = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "").includes(pattern));
      if (found) return row[found];
    }
    return undefined;
  }

  return {
    vendor: findCol("vendor", "supplier"),
    brand: findCol("brand"),
    itemName: findCol("itemname", "item", "product", "name"),
    sku: findCol("sku", "productcode", "itemcode"),
    category: findCol("category", "subcategory", "group"),
    packageCountPerCase: findCol("packagecount", "packagespercase", "pkgcount", "packageper", "percase"),
    caseWeight: findCol("caseweight", "weight"),
    pricePerCase: findCol("pricepercase", "caseprice", "costpercase"),
    pricePerPackage: findCol("priceperpackage", "packageprice", "costperpackage", "priceperpkg", "pkgprice"),
    pricePerPound: findCol("priceperpound", "perpound", "poundprice", "perlb", "lbprice"),
    count: findCol("count", "qty", "quantity"),
    countType: findCol("counttype", "type"),
    countDate: findCol("countdate", "date"),
  };
}
