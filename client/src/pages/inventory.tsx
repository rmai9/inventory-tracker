import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Upload, Download, Plus, Package, Warehouse, Trash2, AlertTriangle,
  Sun, Moon, RotateCcw, FileDown, Combine,
} from "lucide-react";
import InventoryTable, { type InventoryItem } from "@/components/inventory-table";
import AddItemForm from "@/components/add-item-form";
import AddLocationDialog from "@/components/add-location-dialog";

interface StorageLocation {
  id: number;
  name: string;
}

export default function InventoryPage() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<string>("");
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addLocationOpen, setAddLocationOpen] = useState(false);
  const [importMode, setImportMode] = useState<"replace" | "merge">("replace");
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  };

  useState(() => {
    document.documentElement.classList.toggle("dark", isDark);
  });

  const { data: locations = [], isLoading: locationsLoading } = useQuery<StorageLocation[]>({
    queryKey: ["/api/locations"],
  });

  const { data: allItems = [], isLoading: itemsLoading } = useQuery<InventoryItem[]>({
    queryKey: ["/api/items"],
  });

  if (locations.length > 0 && !activeTab) {
    setActiveTab(String(locations[0].id));
  }

  const importMutation = useMutation({
    mutationFn: async ({ file, mode }: { file: File; mode: string }) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", mode);
      const res = await fetch("./api/import", { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Import failed");
      }
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/locations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
      if (data.mode === "replace") setActiveTab("");
      const desc = data.mode === "merge"
        ? `Merged ${data.mergedItems} items, added ${data.totalItems} new items across ${data.locations.length} locations.`
        : `Imported ${data.totalItems} items across ${data.locations.length} locations.`;
      toast({ title: "Import successful", description: desc });
    },
    onError: (err: Error) => {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteLocationMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `./api/locations/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/locations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
      setActiveTab("");
      toast({ title: "Location deleted" });
    },
  });

  const resetCountsMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "./api/items/reset-counts");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
      setResetConfirmOpen(false);
      toast({ title: "All counts reset to zero" });
    },
  });

  const handleImportClick = () => {
    setImportDialogOpen(true);
  };

  const handleImportConfirm = () => {
    setImportDialogOpen(false);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      importMutation.mutate({ file, mode: importMode });
      e.target.value = "";
    }
  };

  const handleExport = () => {
    window.open("./api/export", "_blank");
  };

  const getItemsForLocation = (locationId: number) => {
    return allItems.filter((item) => item.storageLocationId === locationId);
  };

  const getLocationStats = (locationId: number) => {
    const items = getItemsForLocation(locationId);
    const counted = items.filter((i) => (i.count || 0) > 0).length;
    const missing = items.filter(
      (i) => !i.vendor || !i.brand || !i.sku || !i.packageCountPerCase ||
        !i.caseWeight || !i.pricePerCase || !i.pricePerPackage
    ).length;
    return { total: items.length, counted, missing };
  };

  const isLoading = locationsLoading || itemsLoading;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-20">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center">
              <Package className="w-4 h-4 text-primary-foreground" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight" data-testid="app-title">
              Inventory Tracker
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggleTheme} data-testid="button-theme-toggle" className="h-8 w-8">
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleFileChange}
              data-testid="input-file-import"
            />

            {allItems.some((i) => (i.count || 0) > 0) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setResetConfirmOpen(true)}
                className="text-orange-600 border-orange-200 hover:bg-orange-50 dark:text-orange-400 dark:border-orange-800 dark:hover:bg-orange-950/30"
                data-testid="button-reset-counts"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                Reset Counts
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleImportClick}
              disabled={importMutation.isPending}
              data-testid="button-import"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              {importMutation.isPending ? "Importing..." : "Import"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={allItems.length === 0}
              data-testid="button-export"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Export
            </Button>
            <Button
              size="sm"
              onClick={() => setAddItemOpen(true)}
              disabled={locations.length === 0}
              data-testid="button-add-item"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add Item
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-4 py-4">
        {isLoading ? (
          <div className="flex items-center justify-center h-64 text-muted-foreground">Loading inventory data...</div>
        ) : locations.length === 0 ? (
          <EmptyState onImport={handleImportClick} onAddLocation={() => setAddLocationOpen(true)} />
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="flex items-center justify-between mb-3 gap-3">
              <TabsList className="h-auto flex-wrap gap-1 bg-muted/50 p-1">
                {locations.map((loc) => {
                  const stats = getLocationStats(loc.id);
                  return (
                    <TabsTrigger
                      key={loc.id}
                      value={String(loc.id)}
                      className="text-sm px-3 py-1.5 gap-2 data-[state=active]:bg-background"
                      data-testid={`tab-location-${loc.id}`}
                    >
                      <Warehouse className="w-3.5 h-3.5" />
                      {loc.name}
                      <Badge variant="secondary" className="text-xs px-1.5 py-0 ml-1">{stats.total}</Badge>
                      {stats.missing > 0 && <AlertTriangle className="w-3 h-3 text-orange-500" />}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              <Button variant="ghost" size="sm" onClick={() => setAddLocationOpen(true)} data-testid="button-add-location">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Location
              </Button>
            </div>

            {locations.map((loc) => (
              <TabsContent key={loc.id} value={String(loc.id)}>
                <LocationHeader
                  location={loc}
                  stats={getLocationStats(loc.id)}
                  onDelete={() => deleteLocationMutation.mutate(loc.id)}
                />
                <InventoryTable items={getItemsForLocation(loc.id)} locationId={loc.id} />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </main>

      {/* Add Item Dialog */}
      <Dialog open={addItemOpen} onOpenChange={setAddItemOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Inventory Item</DialogTitle>
          </DialogHeader>
          <AddItemForm
            locations={locations}
            defaultLocationId={activeTab ? Number(activeTab) : undefined}
            onSuccess={() => {
              setAddItemOpen(false);
              queryClient.invalidateQueries({ queryKey: ["/api/items"] });
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Add Location Dialog */}
      <AddLocationDialog open={addLocationOpen} onOpenChange={setAddLocationOpen} />

      {/* Import Mode Dialog */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Import Excel File</DialogTitle>
            <DialogDescription>Choose how to handle the imported data.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div
              className={`border rounded-lg p-3 cursor-pointer transition-colors ${importMode === "replace" ? "border-primary bg-primary/5" : "hover:border-muted-foreground/30"}`}
              onClick={() => setImportMode("replace")}
              data-testid="option-import-replace"
            >
              <div className="flex items-center gap-2 mb-1">
                <FileDown className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium">Replace All</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Clear existing data and import fresh. Use for loading a new inventory template.
              </p>
            </div>
            <div
              className={`border rounded-lg p-3 cursor-pointer transition-colors ${importMode === "merge" ? "border-primary bg-primary/5" : "hover:border-muted-foreground/30"}`}
              onClick={() => setImportMode("merge")}
              data-testid="option-import-merge"
            >
              <div className="flex items-center gap-2 mb-1">
                <Combine className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium">Merge Counts</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Import counts from another device. Same-day counts are added together.
                Item info is updated, new items are added.
              </p>
            </div>
          </div>
          <Button onClick={handleImportConfirm} className="w-full mt-2" data-testid="button-import-confirm">
            Choose File
          </Button>
        </DialogContent>
      </Dialog>

      {/* Reset Counts Confirmation */}
      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset All Counts?</DialogTitle>
            <DialogDescription>
              This will set all item counts to zero across every storage location.
              Export your current counts first if you need to save them.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" className="flex-1" onClick={() => setResetConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              onClick={() => resetCountsMutation.mutate()}
              disabled={resetCountsMutation.isPending}
              data-testid="button-confirm-reset"
            >
              {resetCountsMutation.isPending ? "Resetting..." : "Reset All Counts"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyState({ onImport, onAddLocation }: { onImport: () => void; onAddLocation: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-[60vh] text-center" data-testid="empty-state">
      <div className="w-16 h-16 rounded-xl bg-muted flex items-center justify-center mb-4">
        <Warehouse className="w-8 h-8 text-muted-foreground" />
      </div>
      <h2 className="text-lg font-semibold mb-1">No inventory data</h2>
      <p className="text-sm text-muted-foreground mb-6 max-w-md">
        Import an Excel file with your inventory items, or add a storage location to get started.
        Each sheet in the Excel file represents a storage location.
      </p>
      <div className="flex gap-3">
        <Button onClick={onImport} data-testid="button-import-empty">
          <Upload className="w-4 h-4 mr-2" />
          Import Excel File
        </Button>
        <Button variant="outline" onClick={onAddLocation} data-testid="button-add-location-empty">
          <Plus className="w-4 h-4 mr-2" />
          Add Location
        </Button>
      </div>
    </div>
  );
}

function LocationHeader({
  location, stats, onDelete,
}: {
  location: StorageLocation;
  stats: { total: number; counted: number; missing: number };
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-between mb-3 px-1">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>{stats.total} items</span>
        <span className="text-border">|</span>
        <span className="text-primary">{stats.counted} counted</span>
        {stats.missing > 0 && (
          <>
            <span className="text-border">|</span>
            <span className="text-orange-500 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />{stats.missing} missing info
            </span>
          </>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
        onClick={onDelete}
        data-testid={`button-delete-location-${location.id}`}
      >
        <Trash2 className="w-3 h-3 mr-1" />
        Delete Location
      </Button>
    </div>
  );
}
