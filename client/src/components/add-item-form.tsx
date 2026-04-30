import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface StorageLocation {
  id: number;
  name: string;
}

interface FormData {
  storageLocationId: number;
  vendor: string;
  brand: string;
  itemName: string;
  sku: string;
  category: string;
  packageCountPerCase: string;
  caseWeight: string;
  pricePerCase: string;
  pricePerPackage: string;
  pricePerPound: string;
}

export default function AddItemForm({
  locations,
  defaultLocationId,
  onSuccess,
}: {
  locations: StorageLocation[];
  defaultLocationId?: number;
  onSuccess: () => void;
}) {
  const { toast } = useToast();
  const form = useForm<FormData>({
    defaultValues: {
      storageLocationId: defaultLocationId || (locations[0]?.id ?? 0),
      vendor: "",
      brand: "",
      itemName: "",
      sku: "",
      category: "",
      packageCountPerCase: "",
      caseWeight: "",
      pricePerCase: "",
      pricePerPackage: "",
      pricePerPound: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      await apiRequest("POST", "./api/items", {
        storageLocationId: Number(data.storageLocationId),
        vendor: data.vendor || null,
        brand: data.brand || null,
        itemName: data.itemName,
        sku: data.sku || null,
        category: data.category || null,
        packageCountPerCase: data.packageCountPerCase ? Number(data.packageCountPerCase) : null,
        caseWeight: data.caseWeight ? Number(data.caseWeight) : null,
        pricePerCase: data.pricePerCase ? Number(data.pricePerCase) : null,
        pricePerPackage: data.pricePerPackage ? Number(data.pricePerPackage) : null,
        pricePerPound: data.pricePerPound ? Number(data.pricePerPound) : null,
        count: 0,
        countType: "case",
      });
    },
    onSuccess: () => {
      toast({ title: "Item added" });
      onSuccess();
    },
    onError: (err: Error) => {
      toast({ title: "Failed to add item", description: err.message, variant: "destructive" });
    },
  });

  const onSubmit = (data: FormData) => {
    if (!data.itemName.trim()) {
      toast({ title: "Item name is required", variant: "destructive" });
      return;
    }
    createMutation.mutate(data);
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="add-location" className="text-sm">Storage Location</Label>
          <Select
            value={String(form.watch("storageLocationId"))}
            onValueChange={(v) => form.setValue("storageLocationId", Number(v))}
          >
            <SelectTrigger id="add-location" className="mt-1" data-testid="select-add-location">
              <SelectValue placeholder="Select location" />
            </SelectTrigger>
            <SelectContent>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={String(loc.id)}>{loc.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="add-category" className="text-sm">Category</Label>
          <Input
            id="add-category"
            {...form.register("category")}
            className="mt-1"
            placeholder="e.g. Proteins, Dairy"
            data-testid="input-add-category"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="add-vendor" className="text-sm">Vendor / Supplier</Label>
          <Input id="add-vendor" {...form.register("vendor")} className="mt-1" placeholder="e.g. Sysco" data-testid="input-add-vendor" />
        </div>
        <div>
          <Label htmlFor="add-brand" className="text-sm">Brand</Label>
          <Input id="add-brand" {...form.register("brand")} className="mt-1" placeholder="e.g. Tyson" data-testid="input-add-brand" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="add-name" className="text-sm">
            Item Name <span className="text-destructive">*</span>
          </Label>
          <Input id="add-name" {...form.register("itemName")} className="mt-1" placeholder="e.g. Pork Shoulder" data-testid="input-add-item-name" />
        </div>
        <div>
          <Label htmlFor="add-sku" className="text-sm">SKU</Label>
          <Input id="add-sku" {...form.register("sku")} className="mt-1" placeholder="Vendor SKU" data-testid="input-add-sku" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="add-pkg-count" className="text-sm">Packages Per Case</Label>
          <Input id="add-pkg-count" type="number" min="0" {...form.register("packageCountPerCase")} className="mt-1" placeholder="e.g. 4" data-testid="input-add-pkg-count" />
        </div>
        <div>
          <Label htmlFor="add-case-weight" className="text-sm">Case Weight (lb)</Label>
          <Input id="add-case-weight" type="number" min="0" step="0.01" {...form.register("caseWeight")} className="mt-1" placeholder="e.g. 40" data-testid="input-add-case-weight" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label htmlFor="add-price-case" className="text-sm">$/Case</Label>
          <Input id="add-price-case" type="number" min="0" step="0.01" {...form.register("pricePerCase")} className="mt-1" placeholder="89.99" data-testid="input-add-price-case" />
        </div>
        <div>
          <Label htmlFor="add-price-pkg" className="text-sm">$/Package</Label>
          <Input id="add-price-pkg" type="number" min="0" step="0.01" {...form.register("pricePerPackage")} className="mt-1" placeholder="22.50" data-testid="input-add-price-pkg" />
        </div>
        <div>
          <Label htmlFor="add-price-lb" className="text-sm">$/Pound</Label>
          <Input id="add-price-lb" type="number" min="0" step="0.01" {...form.register("pricePerPound")} className="mt-1" placeholder="2.15" data-testid="input-add-price-lb" />
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={createMutation.isPending} data-testid="button-submit-add-item">
        {createMutation.isPending ? "Adding..." : "Add Item"}
      </Button>
    </form>
  );
}
