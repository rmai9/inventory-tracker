import { useState, useCallback, useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Trash2, AlertTriangle, Search, Pencil, Check, X, ArrowUp, ArrowDown,
  ArrowUpDown, Weight,
} from "lucide-react";

export interface InventoryItem {
  id: number;
  storageLocationId: number;
  vendor: string | null;
  brand: string | null;
  itemName: string;
  sku: string | null;
  category: string | null;
  packageCountPerCase: number | null;
  caseWeight: number | null;
  pricePerCase: number | null;
  pricePerPackage: number | null;
  pricePerPound: number | null;
  count: number | null;
  countType: string | null;
  countDate: string | null;
}

interface Props {
  items: InventoryItem[];
  locationId: number;
}

type SortField = "vendor" | "brand" | "itemName" | "sku" | "category" |
  "packageCountPerCase" | "caseWeight" | "pricePerCase" | "pricePerPackage" |
  "pricePerPound" | "count" | "totalCost";
type SortDir = "asc" | "desc";

export default function InventoryTable({ items, locationId }: Props) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [weightPromptItem, setWeightPromptItem] = useState<InventoryItem | null>(null);
  const [promptedWeight, setPromptedWeight] = useState("");

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Record<string, any> }) => {
      await apiRequest("PATCH", `./api/items/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
    },
  });

  const updateCountMutation = useMutation({
    mutationFn: async ({ id, count, countType }: { id: number; count: number; countType: string }) => {
      await apiRequest("PATCH", `./api/items/${id}/count`, { count, countType });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `./api/items/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/items"] });
      toast({ title: "Item deleted" });
    },
  });

  const hasMissingInfo = (item: InventoryItem) =>
    !item.vendor || !item.brand || !item.sku ||
    !item.packageCountPerCase || !item.caseWeight ||
    !item.pricePerCase || !item.pricePerPackage;

  const calculateTotalCost = (item: InventoryItem) => {
    const count = item.count || 0;
    if (count === 0) return 0;
    const type = item.countType || "case";
    // Standard case/package pricing
    if (type === "case" && item.pricePerCase) return count * item.pricePerCase;
    if (type === "package" && item.pricePerPackage) return count * item.pricePerPackage;
    // Weight-based: cases * caseWeight * pricePerPound
    if (item.pricePerPound && item.caseWeight) return count * item.caseWeight * item.pricePerPound;
    return 0;
  };

  // Filter
  const filtered = items.filter((item) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.itemName.toLowerCase().includes(q) ||
      (item.vendor && item.vendor.toLowerCase().includes(q)) ||
      (item.brand && item.brand.toLowerCase().includes(q)) ||
      (item.sku && item.sku.toLowerCase().includes(q)) ||
      (item.category && item.category.toLowerCase().includes(q))
    );
  });

  // Sort
  const sorted = [...filtered].sort((a, b) => {
    if (!sortField) return 0;
    let av: any, bv: any;
    if (sortField === "totalCost") {
      av = calculateTotalCost(a);
      bv = calculateTotalCost(b);
    } else {
      av = a[sortField];
      bv = b[sortField];
    }
    if (av == null) av = "";
    if (bv == null) bv = "";
    if (typeof av === "string") av = av.toLowerCase();
    if (typeof bv === "string") bv = bv.toLowerCase();
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  // Group by category
  const categories = new Set(sorted.map((i) => i.category || ""));
  const hasCategories = Array.from(categories).some((c) => c !== "");

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 ml-1 opacity-30" />;
    return sortDir === "asc"
      ? <ArrowUp className="w-3 h-3 ml-1 text-primary" />
      : <ArrowDown className="w-3 h-3 ml-1 text-primary" />;
  };

  const handleCountWithWeightCheck = (item: InventoryItem, count: number, countType: string) => {
    // If item has price_per_pound but no case_weight, prompt for weight
    if (count > 0 && item.pricePerPound && !item.caseWeight && !item.pricePerCase && !item.pricePerPackage) {
      setWeightPromptItem(item);
      setPromptedWeight("");
      // Still save the count
      updateCountMutation.mutate({ id: item.id, count, countType });
      return;
    }
    updateCountMutation.mutate({ id: item.id, count, countType });
  };

  const handleWeightPromptSubmit = () => {
    if (weightPromptItem && promptedWeight) {
      updateMutation.mutate({
        id: weightPromptItem.id,
        data: { caseWeight: Number(promptedWeight) },
      });
    }
    setWeightPromptItem(null);
    setPromptedWeight("");
  };

  if (items.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm" data-testid="empty-location">
        No items in this location. Add items or import an Excel file.
      </div>
    );
  }

  return (
    <div>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search items by name, vendor, brand, SKU, or category..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 h-8 text-sm"
          data-testid="input-search"
        />
      </div>

      <div className="border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                {hasCategories && (
                  <TableHead
                    className="text-xs font-medium w-[110px] cursor-pointer select-none"
                    onClick={() => toggleSort("category")}
                  >
                    <span className="flex items-center">Category<SortIcon field="category" /></span>
                  </TableHead>
                )}
                <TableHead className="text-xs font-medium w-[130px] cursor-pointer select-none" onClick={() => toggleSort("vendor")}>
                  <span className="flex items-center">Vendor<SortIcon field="vendor" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[110px] cursor-pointer select-none" onClick={() => toggleSort("brand")}>
                  <span className="flex items-center">Brand<SortIcon field="brand" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[180px] cursor-pointer select-none" onClick={() => toggleSort("itemName")}>
                  <span className="flex items-center">Item Name<SortIcon field="itemName" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[90px]">SKU</TableHead>
                <TableHead className="text-xs font-medium w-[70px] text-right cursor-pointer select-none" onClick={() => toggleSort("packageCountPerCase")}>
                  <span className="flex items-center justify-end">Pkg/Case<SortIcon field="packageCountPerCase" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[80px] text-right cursor-pointer select-none" onClick={() => toggleSort("caseWeight")}>
                  <span className="flex items-center justify-end">Case Wt<SortIcon field="caseWeight" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[80px] text-right cursor-pointer select-none" onClick={() => toggleSort("pricePerCase")}>
                  <span className="flex items-center justify-end">$/Case<SortIcon field="pricePerCase" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[80px] text-right cursor-pointer select-none" onClick={() => toggleSort("pricePerPackage")}>
                  <span className="flex items-center justify-end">$/Pkg<SortIcon field="pricePerPackage" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[75px] text-right cursor-pointer select-none" onClick={() => toggleSort("pricePerPound")}>
                  <span className="flex items-center justify-end">$/lb<SortIcon field="pricePerPound" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[140px] text-center">Count</TableHead>
                <TableHead className="text-xs font-medium w-[85px] text-right cursor-pointer select-none" onClick={() => toggleSort("totalCost")}>
                  <span className="flex items-center justify-end">Total<SortIcon field="totalCost" /></span>
                </TableHead>
                <TableHead className="text-xs font-medium w-[70px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  editingId={editingId}
                  setEditingId={setEditingId}
                  hasMissing={hasMissingInfo(item)}
                  totalCost={calculateTotalCost(item)}
                  hasCategories={hasCategories}
                  onUpdateField={(id, data) => updateMutation.mutate({ id, data })}
                  onUpdateCount={(id, count, countType) => handleCountWithWeightCheck(
                    items.find((i) => i.id === id) || item, count, countType
                  )}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex items-center justify-between mt-3 px-1 text-sm text-muted-foreground">
        <span>Showing {sorted.length} of {items.length} items</span>
        <span className="font-medium text-foreground">
          Location Total: ${sorted.reduce((sum, item) => sum + calculateTotalCost(item), 0).toFixed(2)}
        </span>
      </div>

      {/* Weight prompt dialog */}
      <Dialog open={!!weightPromptItem} onOpenChange={(o) => !o && setWeightPromptItem(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Weight className="w-4 h-4" /> Enter Average Case Weight
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{weightPromptItem?.itemName}</span> has a per-pound
            price (${weightPromptItem?.pricePerPound?.toFixed(2)}/lb) but no case weight on file.
            Enter the average case weight to calculate cost.
          </p>
          <div className="flex items-center gap-2 mt-2">
            <Input
              type="number"
              min="0"
              step="0.1"
              value={promptedWeight}
              onChange={(e) => setPromptedWeight(e.target.value)}
              placeholder="e.g. 40"
              className="flex-1"
              autoFocus
              data-testid="input-weight-prompt"
              onKeyDown={(e) => e.key === "Enter" && handleWeightPromptSubmit()}
            />
            <span className="text-sm text-muted-foreground">lb</span>
          </div>
          <Button onClick={handleWeightPromptSubmit} className="w-full mt-2" data-testid="button-weight-submit">
            Save Weight
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ========== ITEM ROW (supports inline editing) ==========

function ItemRow({
  item, editingId, setEditingId, hasMissing, totalCost, hasCategories,
  onUpdateField, onUpdateCount, onDelete,
}: {
  item: InventoryItem;
  editingId: number | null;
  setEditingId: (id: number | null) => void;
  hasMissing: boolean;
  totalCost: number;
  hasCategories: boolean;
  onUpdateField: (id: number, data: Record<string, any>) => void;
  onUpdateCount: (id: number, count: number, countType: string) => void;
  onDelete: (id: number) => void;
}) {
  const isEditing = editingId === item.id;
  const [edits, setEdits] = useState<Record<string, any>>({});

  const startEdit = () => {
    setEdits({
      vendor: item.vendor || "",
      brand: item.brand || "",
      itemName: item.itemName,
      sku: item.sku || "",
      category: item.category || "",
      packageCountPerCase: item.packageCountPerCase ?? "",
      caseWeight: item.caseWeight ?? "",
      pricePerCase: item.pricePerCase ?? "",
      pricePerPackage: item.pricePerPackage ?? "",
      pricePerPound: item.pricePerPound ?? "",
    });
    setEditingId(item.id);
  };

  const saveEdit = () => {
    onUpdateField(item.id, {
      vendor: edits.vendor || null,
      brand: edits.brand || null,
      itemName: edits.itemName || item.itemName,
      sku: edits.sku || null,
      category: edits.category || null,
      packageCountPerCase: edits.packageCountPerCase ? Number(edits.packageCountPerCase) : null,
      caseWeight: edits.caseWeight ? Number(edits.caseWeight) : null,
      pricePerCase: edits.pricePerCase ? Number(edits.pricePerCase) : null,
      pricePerPackage: edits.pricePerPackage ? Number(edits.pricePerPackage) : null,
      pricePerPound: edits.pricePerPound ? Number(edits.pricePerPound) : null,
    });
    setEditingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const EditInput = ({ field, w = "w-full", type = "text" }: { field: string; w?: string; type?: string }) => (
    <Input
      type={type}
      value={edits[field] ?? ""}
      onChange={(e) => setEdits((prev) => ({ ...prev, [field]: e.target.value }))}
      className={`h-6 text-xs px-1.5 ${w}`}
      onKeyDown={(e) => {
        if (e.key === "Enter") saveEdit();
        if (e.key === "Escape") cancelEdit();
      }}
    />
  );

  const MissingCell = () => (
    <span className="text-orange-500 text-xs flex items-center gap-0.5">
      <AlertTriangle className="w-3 h-3" /> Missing
    </span>
  );

  return (
    <TableRow
      className={hasMissing ? "bg-orange-50/50 dark:bg-orange-950/10" : ""}
      data-testid={`row-item-${item.id}`}
    >
      {hasCategories && (
        <TableCell className="text-xs py-2 text-muted-foreground">
          {isEditing ? <EditInput field="category" /> : (
            item.category ? (
              <Badge variant="secondary" className="text-[10px] font-normal px-1.5 py-0">
                {item.category}
              </Badge>
            ) : "—"
          )}
        </TableCell>
      )}
      <TableCell className="text-sm py-2">
        {isEditing ? <EditInput field="vendor" /> : (item.vendor || <MissingCell />)}
      </TableCell>
      <TableCell className="text-sm py-2">
        {isEditing ? <EditInput field="brand" /> : (item.brand || <MissingCell />)}
      </TableCell>
      <TableCell className="text-sm py-2 font-medium" data-testid={`text-item-name-${item.id}`}>
        {isEditing ? <EditInput field="itemName" /> : item.itemName}
      </TableCell>
      <TableCell className="text-sm py-2 text-muted-foreground font-mono text-xs">
        {isEditing ? <EditInput field="sku" /> : (item.sku || "—")}
      </TableCell>
      <TableCell className="text-sm py-2 text-right tabular-nums">
        {isEditing ? <EditInput field="packageCountPerCase" type="number" w="w-14" /> : (item.packageCountPerCase ?? "—")}
      </TableCell>
      <TableCell className="text-sm py-2 text-right tabular-nums">
        {isEditing ? <EditInput field="caseWeight" type="number" w="w-16" /> : (item.caseWeight ? `${item.caseWeight} lb` : "—")}
      </TableCell>
      <TableCell className="text-sm py-2 text-right tabular-nums">
        {isEditing ? <EditInput field="pricePerCase" type="number" w="w-16" /> : (item.pricePerCase ? `$${item.pricePerCase.toFixed(2)}` : "—")}
      </TableCell>
      <TableCell className="text-sm py-2 text-right tabular-nums">
        {isEditing ? <EditInput field="pricePerPackage" type="number" w="w-16" /> : (item.pricePerPackage ? `$${item.pricePerPackage.toFixed(2)}` : "—")}
      </TableCell>
      <TableCell className="text-sm py-2 text-right tabular-nums">
        {isEditing ? <EditInput field="pricePerPound" type="number" w="w-14" /> : (
          item.pricePerPound ? (
            <span className="flex items-center justify-end gap-0.5">
              ${item.pricePerPound.toFixed(2)}
            </span>
          ) : "—"
        )}
      </TableCell>
      <TableCell className="py-1">
        <CountInput
          item={item}
          onUpdate={(count, countType) => onUpdateCount(item.id, count, countType)}
        />
      </TableCell>
      <TableCell className="text-sm py-2 text-right font-medium tabular-nums">
        {totalCost > 0 ? (
          <span className="text-primary">${totalCost.toFixed(2)}</span>
        ) : (
          <span className="text-muted-foreground">$0.00</span>
        )}
      </TableCell>
      <TableCell className="py-2">
        <div className="flex items-center gap-0.5">
          {isEditing ? (
            <>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-primary" onClick={saveEdit} data-testid={`button-save-${item.id}`}>
                <Check className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={cancelEdit} data-testid={`button-cancel-${item.id}`}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-primary" onClick={startEdit} data-testid={`button-edit-${item.id}`}>
                <Pencil className="w-3 h-3" />
              </Button>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive" onClick={() => onDelete(item.id)} data-testid={`button-delete-item-${item.id}`}>
                <Trash2 className="w-3 h-3" />
              </Button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

// ========== COUNT INPUT ==========

function CountInput({ item, onUpdate }: { item: InventoryItem; onUpdate: (count: number, countType: string) => void }) {
  const [localCount, setLocalCount] = useState(String(item.count || ""));
  const [localType, setLocalType] = useState(item.countType || "case");

  // Sync from props when item changes externally
  useEffect(() => {
    setLocalCount(String(item.count || ""));
    setLocalType(item.countType || "case");
  }, [item.count, item.countType]);

  const handleCountBlur = () => {
    const num = parseFloat(localCount) || 0;
    if (num !== (item.count || 0) || localType !== (item.countType || "case")) {
      onUpdate(num, localType);
    }
  };

  const handleTypeChange = (value: string) => {
    setLocalType(value);
    const num = parseFloat(localCount) || 0;
    onUpdate(num, value);
  };

  return (
    <div className="flex items-center gap-1.5">
      <Input
        type="number"
        min="0"
        step="0.5"
        value={localCount}
        onChange={(e) => setLocalCount(e.target.value)}
        onBlur={handleCountBlur}
        onKeyDown={(e) => e.key === "Enter" && handleCountBlur()}
        className="h-7 w-16 text-sm text-center tabular-nums px-1"
        placeholder="0"
        data-testid={`input-count-${item.id}`}
      />
      <Select value={localType} onValueChange={handleTypeChange}>
        <SelectTrigger className="h-7 w-[80px] text-xs px-2" data-testid={`select-count-type-${item.id}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="case">Case</SelectItem>
          <SelectItem value="package">Package</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
