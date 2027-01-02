"use client";

import { useState, useEffect } from "react";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { FreezerPanel } from "@/components/FreezerPanel";
import { groupMeals, todayIso } from "@/lib/frozen-meals";
import { useFrozenMeals } from "@/lib/use-frozen-meals";
import {
  type ScannedProduct,
  fromMemory,
  fromOpenFoodFacts,
  editName,
  applyImprovedName,
  nameSourceLabel,
  canSaveName,
} from "@/lib/scanned-product";
import { format, differenceInCalendarDays } from "date-fns";
import { fr } from "date-fns/locale";

// Icons
const Scan = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></svg>
);
const Trash2 = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
);
const Check = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><polyline points="20 6 9 17 4 12"/></svg>
);
const X = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
);
const ArrowLeft = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
);
const Plus = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M5 12h14"/><path d="M12 5v14"/></svg>
);

const Snowflake = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M12 2v20"/><path d="m3.3 7 17.4 10"/><path d="M20.7 7 3.3 17"/><path d="m9 4 3 3 3-3"/><path d="m9 20 3-3 3 3"/><path d="m3.5 11 4-1.5-1-4"/><path d="m20.5 13-4 1.5 1 4"/><path d="m3.5 13 4 1.5-1 4"/><path d="m20.5 11-4-1.5 1-4"/></svg>
);
const ChevronRight = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
);

type Tab = "fridge" | "freezer";

interface Product {
  id: string;
  barcode: string;
  productName: string;
  expirationDate: string;
  createdAt: string;
}

export default function Home() {
  const [scannedProduct, setScannedProduct] = useState<ScannedProduct | null>(null);
  const [expirationDate, setExpirationDate] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  
  // Edit State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState({ productName: "", expirationDate: "" });

  // Manual Add State
  const [isManualAdding, setIsManualAdding] = useState(false);
  const [manualForm, setManualForm] = useState({ productName: "", expirationDate: "", barcode: "" });

  // Freezer State
  const [tab, setTab] = useState<Tab>("fridge");
  const [isAddingMeal, setIsAddingMeal] = useState(false);
  const frozenMeals = useFrozenMeals();
  const mealsToTakeOut =
    frozenMeals.state.status === "ready"
      ? groupMeals(frozenMeals.state.meals, todayIso()).soon.length
      : 0;

  const loadProducts = async (): Promise<Product[]> => {
    try {
      const response = await fetch("/api/products");
      if (!response.ok) throw new Error("Failed to fetch");
      return await response.json();
    } catch (error) {
      console.error("Error fetching products:", error);
      return [];
    }
  };

  const fetchProducts = async () => {
    setProducts(await loadProducts());
  };

  useEffect(() => {
    loadProducts().then(setProducts);
  }, []);

  const fetchKnownName = async (barcode: string): Promise<string | null> => {
    try {
      const response = await fetch(`/api/known-products/${encodeURIComponent(barcode)}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      return typeof data.name === "string" ? data.name : null;
    } catch (err) {
      // La mémoire est un raccourci : en cas de panne on retombe sur OFF + LLM.
      console.error("Failed to read known product name", err);
      return null;
    }
  };

  const loadFromOpenFoodFacts = async (barcode: string, isRetry: boolean) => {
    try {
      const response = await fetch(`/api/products/openfoodfacts/${barcode}`);
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 404 && !isRetry) {
          setManualForm({ productName: "", expirationDate: "", barcode });
          setIsManualAdding(true);
          setError(null);
        } else {
          setError(data.error || "Produit non trouvé");
        }
        return;
      }

      setScannedProduct(fromOpenFoodFacts(barcode, data.name));
      improveProductName(data.name, barcode);
    } catch {
      setError("Erreur lors de la récupération du produit");
    }
  };

  const handleScan = async (barcode: string) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    setIsScanning(false); // Close scanner after scan

    try {
      const knownName = await fetchKnownName(barcode);
      if (knownName) {
        setScannedProduct(fromMemory(barcode, knownName));
        setExpirationDate("");
        return;
      }

      setExpirationDate("");
      await loadFromOpenFoodFacts(barcode, false);
    } finally {
      setLoading(false);
    }
  };

  const handleRetryLookup = async () => {
    if (!scannedProduct) return;

    setLoading(true);
    setError(null);
    try {
      await loadFromOpenFoodFacts(scannedProduct.barcode, true);
    } finally {
      setLoading(false);
    }
  };

  const improveProductName = async (originalName: string, barcode: string) => {
    let improvedName: string | null = null;
    try {
      const response = await fetch("/api/ai/improve-product-name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: originalName }),
      });

      if (response.ok) {
        const data = await response.json();
        if (typeof data.improvedName === "string") improvedName = data.improvedName;
      }
    } catch (err) {
      console.error("Failed to improve product name", err);
    }
    setScannedProduct((prev) => applyImprovedName(prev, barcode, improvedName));
  };

  const handleSaveProduct = async (returnToScan: boolean = false) => {
    if (!scannedProduct || !expirationDate || !canSaveName(scannedProduct)) {
      setError("Veuillez saisir un nom et sélectionner une date");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode: scannedProduct.barcode,
          productName: scannedProduct.name.trim(),
          expirationDate,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.error || "Erreur lors de l'enregistrement");
        return;
      }

      setSuccess("Produit enregistré !");
      setScannedProduct(null);
      setExpirationDate("");
      fetchProducts();
      
      if (returnToScan) {
        setIsScanning(true);
      }
    } catch {
      setError("Erreur lors de l'enregistrement");
    } finally {
      setLoading(false);
      setTimeout(() => setSuccess(null), 3000);
    }
  };

  const handleManualSubmit = async () => {
    if (!manualForm.productName || !manualForm.expirationDate) {
      setError("Veuillez remplir tous les champs");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode: manualForm.barcode || `MANUAL-${Date.now()}`,
          productName: manualForm.productName,
          expirationDate: manualForm.expirationDate,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data.error || "Erreur lors de l'enregistrement");
        return;
      }

      setSuccess("Produit ajouté !");
      setIsManualAdding(false);
      setManualForm({ productName: "", expirationDate: "", barcode: "" });
      fetchProducts();
    } catch {
      setError("Erreur lors de l'ajout");
    } finally {
      setLoading(false);
      setTimeout(() => setSuccess(null), 3000);
    }
  };

  const handleDeleteProduct = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent opening the edit modal
    if (!confirm("Voulez-vous vraiment supprimer ce produit ?")) return;

    try {
      const response = await fetch(`/api/products/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setSuccess("Produit supprimé");
        fetchProducts();
        setTimeout(() => setSuccess(null), 3000);
      }
    } catch {
      setError("Erreur lors de la suppression");
    }
  };

  const handleUpdateProduct = async () => {
    if (!editingProduct) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/products/${editingProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });

      if (!response.ok) throw new Error("Erreur de mise à jour");

      setSuccess("Produit mis à jour !");
      setEditingProduct(null);
      fetchProducts();
    } catch {
      setError("Erreur lors de la modification");
    } finally {
      setLoading(false);
      setTimeout(() => setSuccess(null), 3000);
    }
  };

  const handleFreezerSuccess = (message: string) => {
    setError(null);
    setSuccess(message);
    setTimeout(() => setSuccess(null), 3000);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setEditForm({
      productName: product.productName,
      expirationDate: format(new Date(product.expirationDate), "yyyy-MM-dd"),
    });
  };

  // Stats for the dashboard
  const expiringSoonCount = products.filter(p => {
    const diff = differenceInCalendarDays(new Date(p.expirationDate), new Date());
    return diff >= 0 && diff <= 3;
  }).length;
  


  const getExpirationStyles = (expirationDate: string) => {
    const date = new Date(expirationDate);
    const today = new Date();
    const diff = differenceInCalendarDays(date, today);

    if (diff < 0) return { bg: "bg-red-200", border: "border-black", text: "Périmé" };
    if (diff <= 3) return { bg: "bg-neo-yellow", border: "border-black", text: `J-${diff}` };
    if (diff <= 7) return { bg: "bg-neo-blue", border: "border-black", text: `J-${diff}` };
    return { bg: "bg-white", border: "border-black", text: `J-${diff}` };
  };

  return (
    <div className="min-h-screen bg-stone-50 text-black font-sans pb-20">
      <div className="max-w-md mx-auto min-h-screen bg-white border-x-2 border-black relative flex flex-col">
        
        {/* Header */}
        <header className="p-6 border-b-2 border-black flex justify-between items-center bg-white sticky top-0 z-10">
          <div>
             <p className="text-sm font-bold uppercase tracking-widest text-gray-500 mb-1">{tab === "fridge" ? "Mon Frigo" : "Mon Congélateur"}</p>
             <h1 className="text-3xl font-black uppercase italic tracking-tighter">ANTI-GASPI</h1>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => (tab === "fridge" ? setIsManualAdding(true) : setIsAddingMeal(true))}
              aria-label={tab === "fridge" ? "Ajouter un produit" : "Ajouter un plat"}
              className="w-12 h-12 bg-white border-2 border-black shadow-neo rounded-full flex items-center justify-center hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all"
            >
              <Plus className="w-6 h-6" />
            </button>
            {tab === "fridge" && (
              <button 
                onClick={() => setIsScanning(!isScanning)}
                aria-label="Scanner un produit"
                className="w-12 h-12 bg-neo-yellow border-2 border-black shadow-neo rounded-full flex items-center justify-center hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all"
              >
                <Scan className="w-6 h-6" />
              </button>
            )}
          </div>
        </header>

        {/* Status Messages */}
        <div className="px-6 pt-4">
          {error && (
            <div className="mb-4 p-4 bg-red-100 border-2 border-black rounded-xl shadow-neo font-bold flex items-center gap-2 animate-in slide-in-from-top-2">
              <X className="w-5 h-5"/> {error}
            </div>
          )}

          {success && (
            <div className="mb-4 p-4 bg-green-100 border-2 border-black rounded-xl shadow-neo font-bold flex items-center gap-2 animate-in slide-in-from-top-2">
              <Check className="w-5 h-5"/> {success}
            </div>
          )}
        </div>

        {/* Main Content */}
        {!isScanning && !scannedProduct && (
          <div className="flex-1 flex flex-col animate-in fade-in duration-500">
            
            {/* Stats Grid */}
            <div className="grid grid-cols-1 gap-4 p-6">

              <div className="bg-neo-yellow rounded-[1.5rem] border-2 border-black shadow-neo overflow-hidden">
               <div className="p-5 flex flex-col justify-between h-40">
                 <div className="w-10 h-10 rounded-full bg-white border-2 border-black flex items-center justify-center">
                  <span className="font-bold text-xl">⚠️</span>
                </div>
                <div>
                  <p className="font-medium text-lg">À manger rapidement</p>
                  <p className="text-4xl font-black">{expiringSoonCount}</p>
                </div>
               </div>
               {mealsToTakeOut > 0 && (
                 <button
                   type="button"
                   onClick={() => setTab("freezer")}
                   className="w-full min-h-11 px-5 py-2 border-t-2 border-black flex items-center gap-2 text-left text-sm font-semibold focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-black"
                 >
                   <Snowflake className="w-[18px] h-[18px] shrink-0" />
                   <span className="flex-1">
                     {mealsToTakeOut} {mealsToTakeOut > 1 ? "plats" : "plat"} à sortir du congélateur
                   </span>
                   <ChevronRight className="w-[18px] h-[18px] shrink-0" />
                 </button>
               )}
              </div>
            </div>

            {/* Tabs */}
            <div role="tablist" aria-label="Lieu de conservation" className="relative z-1 grid grid-cols-2 gap-2 px-6">
              {([["fridge", "Frigo"], ["freezer", "Congélateur"]] as const).map(([value, label]) => {
                const selected = tab === value;
                const selectedColor = value === "freezer" ? "bg-neo-blue" : "bg-white";
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    id={`tab-${value}`}
                    aria-selected={selected}
                    aria-controls="tab-panel"
                    onClick={() => setTab(value)}
                    className={`min-h-12 -mb-0.5 border-2 border-black rounded-t-xl focus-visible:outline-3 focus-visible:-outline-offset-5 focus-visible:outline-black ${
                      selected
                        ? `${selectedColor} border-b-transparent font-black`
                        : "bg-stone-100 text-stone-600 font-bold"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id="tab-panel"
              aria-labelledby={`tab-${tab}`}
              className={`flex-1 border-t-2 border-black ${tab === "freezer" ? "bg-neo-blue" : "bg-white"}`}
            >
            {tab === "freezer" && (
              <FreezerPanel
                state={frozenMeals.state}
                reload={frozenMeals.reload}
                forget={frozenMeals.forget}
                isAdding={isAddingMeal}
                onAddingChange={setIsAddingMeal}
                onSuccess={handleFreezerSuccess}
              />
            )}

            {/* Product List */}
            {tab === "fridge" && (
            <div className="p-6">
              <div className="flex justify-between items-end mb-4">
                <h2 className="text-2xl font-black uppercase italic">MES PRODUITS</h2>
              </div>
              
              <div className="space-y-3">
                {products.length === 0 ? (
                  <div className="text-center py-10 opacity-50 font-medium">
                    Aucun produit scanné.
                  </div>
                ) : (
                  products.map((product) => {
                    const style = getExpirationStyles(product.expirationDate);
                    return (
                      <div 
                        key={product.id} 
                        className="group relative cursor-pointer"
                        onClick={() => openEditModal(product)}
                      >
                        <div className="absolute inset-0 bg-black rounded-xl translate-x-1 translate-y-1 transition-transform group-hover:translate-x-2 group-hover:translate-y-2"></div>
                        <div className="relative bg-white border-2 border-black rounded-xl p-4 flex justify-between items-center transition-transform group-hover:-translate-x-1 group-hover:-translate-y-1">
                          
                          <div className="flex items-center gap-4">
                            <div className={`w-12 h-12 rounded-full border-2 border-black flex items-center justify-center ${style.bg}`}>
                              {product.productName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                               <h3 className="font-bold text-lg leading-tight truncate w-40">{product.productName}</h3>
                               <p className="text-xs text-gray-500 font-mono">{format(new Date(product.expirationDate), "dd MMM", { locale: fr })}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className={`px-2 py-1 text-xs font-black border-2 border-black rounded-md ${style.bg}`}>
                              {style.text}
                            </span>
                             <button
                              onClick={(e) => handleDeleteProduct(product.id, e)}
                              className="text-black hover:bg-red-100 p-1 rounded-md transition-colors z-10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            )}
            </div>
          </div>
        )}

        {/* Scanner Overlay */}
        {isScanning && (
          <div className="fixed inset-0 z-50 flex justify-center items-center bg-stone-50/95 backdrop-blur-sm">
             <div className="w-full max-w-md h-full flex flex-col relative bg-white border-x-2 border-black">
               <div className="flex justify-between items-center p-6 text-black">
                  <h2 className="text-2xl font-black uppercase italic tracking-tighter">Scanner</h2>
                  <button 
                    onClick={() => setIsScanning(false)}
                    className="p-2 bg-black text-white rounded-full hover:bg-gray-800 transition-colors shadow-neo hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px]"
                  >
                    <X />
                  </button>
               </div>
               <div className="p-6 pt-0 flex-1">
                  <div className="bg-neo-purple p-4 rounded-xl border-2 border-black shadow-neo mb-6">
                    <p className="font-bold text-sm">💡 Astuce : Placez le code-barres bien au centre du cadre.</p>
                  </div>
                  <BarcodeScanner
                    onScan={handleScan}
                    onError={(err) => setError(err)}
                  />
               </div>
             </div>
          </div>
        )}

        {/* Product Form (After Scan) */}
        {scannedProduct && (
          <div className="p-4 animate-in slide-in-from-bottom-10 space-y-6">
            <button 
              onClick={() => { setScannedProduct(null); setIsScanning(false); }}
              className="flex items-center gap-2 font-bold hover:underline mb-4"
            >
              <ArrowLeft className="w-4 h-4" /> Retour
            </button>
            
            <div className="bg-neo-pink border-2 border-black shadow-neo rounded-[1.5rem] p-4 text-center space-y-3">
              <label htmlFor="scanned-product-name" className="sr-only">Nom du produit</label>
              <input
                id="scanned-product-name"
                type="text"
                value={scannedProduct.name}
                onChange={(e) => setScannedProduct((prev) => editName(prev, e.target.value))}
                className="w-full block box-border bg-white border-2 border-black rounded-xl px-3 py-2 text-2xl font-black uppercase text-center focus:outline-none focus:ring-4 focus:ring-neo-yellow/50"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-widest">
                  {nameSourceLabel(scannedProduct)}
                </span>
                <button
                  type="button"
                  onClick={handleRetryLookup}
                  disabled={loading || scannedProduct.improving}
                  className="bg-white border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed font-bold px-3 py-1 rounded-xl text-sm transition-all"
                >
                  ↻ Relancer
                </button>
              </div>
              <p className="font-mono text-sm">{scannedProduct.barcode}</p>
            </div>

            <div className="bg-white border-2 border-black shadow-neo rounded-xl p-4 space-y-4">
              <label className="block font-bold">Date de péremption</label>
              
              <input
                autoFocus
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className="w-full block box-border appearance-none border-2 border-black rounded-xl px-3 py-3 font-mono focus:outline-none focus:ring-4 focus:ring-neo-yellow/50 bg-white"
                min={format(new Date(), "yyyy-MM-dd")}
              />

              <button
                onClick={() => handleSaveProduct(true)}
                disabled={loading || !expirationDate || !canSaveName(scannedProduct)}
                className="w-full bg-white border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed text-black font-black py-4 px-4 rounded-xl text-lg uppercase transition-all flex justify-center items-center gap-2 mb-3"
              >
                {loading ? "..." : (
                  <>
                  <Plus className="w-5 h-5" /> Valider et ajouter
                  </>
                )}
              </button>

              <button
                onClick={() => handleSaveProduct(false)}
                disabled={loading || !expirationDate || !canSaveName(scannedProduct)}
                className="w-full bg-neo-yellow border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] disabled:opacity-50 disabled:cursor-not-allowed text-black font-black py-4 px-4 rounded-xl text-lg uppercase transition-all flex justify-center items-center gap-2"
              >
                {loading ? "..." : (
                  <>
                  <Check className="w-5 h-5" /> Valider
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Edit Modal */}
        {/* Manual Add Modal */}
        {isManualAdding && (
          <div className="fixed inset-0 z-50 flex justify-center items-center bg-stone-50/90 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-sm bg-white border-2 border-black shadow-neo rounded-[1.5rem] p-5 space-y-5 animate-in zoom-in-95 duration-200">
              
              <div className="flex justify-between items-center mb-1">
                <h2 className="text-xl font-black uppercase italic">Ajouter un produit</h2>
                <button 
                  onClick={() => setIsManualAdding(false)}
                  className="p-2 hover:bg-red-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                {manualForm.barcode && (
                  <div className="bg-gray-100 p-2 rounded-lg text-center border-2 border-black/10">
                    <p className="text-xs text-gray-500 font-bold uppercase">Code-barres associé</p>
                    <p className="font-mono text-sm">{manualForm.barcode}</p>
                  </div>
                )}
                <div>
                  <label className="block font-bold text-sm mb-2">Nom du produit</label>
                  <input
                    type="text"
                    value={manualForm.productName}
                    onChange={(e) => setManualForm(prev => ({ ...prev, productName: e.target.value }))}
                    className="w-full border-2 border-black rounded-xl px-4 py-3 font-bold text-base focus:outline-none focus:ring-4 focus:ring-neo-yellow/50"
                    placeholder="Ex: Yaourt, Lait..."
                  />
                </div>

                <div>
                   <label className="block font-bold text-sm mb-2">Date de péremption</label>
                   <input
                    type="date"
                    value={manualForm.expirationDate}
                    onChange={(e) => setManualForm(prev => ({ ...prev, expirationDate: e.target.value }))}
                    className="w-full block border-2 border-black rounded-xl px-4 py-3 font-mono text-base focus:outline-none focus:ring-4 focus:ring-neo-yellow/50 appearance-none bg-white"
                    min={format(new Date(), "yyyy-MM-dd")}
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setIsManualAdding(false)}
                    className="flex-1 bg-white border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] text-black font-bold py-3.5 rounded-xl uppercase text-sm transition-all"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleManualSubmit}
                    disabled={loading || !manualForm.productName || !manualForm.expirationDate}
                    className="flex-1 bg-neo-yellow border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] text-black font-bold py-3.5 rounded-xl uppercase text-sm transition-all flex justify-center gap-2 items-center disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? "..." : (
                      <>
                        <Plus className="w-4 h-4" /> Ajouter
                      </>
                    )}
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Edit Modal */}
        {editingProduct && (
          <div className="fixed inset-0 z-50 flex justify-center items-center bg-stone-50/90 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-sm bg-white border-2 border-black shadow-neo rounded-[1.5rem] p-5 space-y-5 animate-in zoom-in-95 duration-200">
              
              <div className="flex justify-between items-center mb-1">
                <h2 className="text-xl font-black uppercase italic">Modifier</h2>
                <button 
                  onClick={() => setEditingProduct(null)}
                  className="p-2 hover:bg-red-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block font-bold text-sm mb-2">Nom du produit</label>
                  <input
                    type="text"
                    value={editForm.productName}
                    onChange={(e) => setEditForm(prev => ({ ...prev, productName: e.target.value }))}
                    className="w-full border-2 border-black rounded-xl px-4 py-3 font-bold text-base focus:outline-none focus:ring-4 focus:ring-neo-yellow/50"
                  />
                </div>

                <div>
                   <label className="block font-bold text-sm mb-2">Date de péremption</label>
                   <input
                    type="date"
                    value={editForm.expirationDate}
                    onChange={(e) => setEditForm(prev => ({ ...prev, expirationDate: e.target.value }))}
                    className="w-full block border-2 border-black rounded-xl px-4 py-3 font-mono text-base focus:outline-none focus:ring-4 focus:ring-neo-yellow/50 appearance-none bg-white"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setEditingProduct(null)}
                    className="flex-1 bg-white border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] text-black font-bold py-3.5 rounded-xl uppercase text-sm transition-all"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleUpdateProduct}
                    disabled={loading}
                    className="flex-1 bg-neo-yellow border-2 border-black shadow-neo hover:shadow-none hover:translate-x-[1px] hover:translate-y-[1px] text-black font-bold py-3.5 rounded-xl uppercase text-sm transition-all flex justify-center gap-2 items-center"
                  >
                    {loading ? "..." : (
                      <>
                        <Check className="w-4 h-4" /> Enregistrer
                      </>
                    )}
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>
    </div>
  );
}
