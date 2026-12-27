import { useState } from 'react';
import type { GoodId, Inventory, Stock } from '../lib/types';
import { WAREHOUSE_CAPACITY } from '../lib/markets';

export function availableInventory(inv: Inventory, give: Inventory): Inventory {
  const available = { ...inv };
  for (const [key, count] of Object.entries(give)) {
    const good = key as GoodId;
    const remaining = (available[good] ?? 0) - count;
    if (remaining > 0) available[good] = remaining;
    else delete available[good];
  }
  return available;
}

export function useTradeDraft(inv: Inventory, stock: Stock | null, clickSound: () => void) {
  const [giveItems, setGiveItems] = useState<Inventory>({});
  const [takeItems, setTakeItems] = useState<Inventory>({});
  const hasDraft = Object.keys(giveItems).length > 0 || Object.keys(takeItems).length > 0;
  const getAvailableInventory = () => availableInventory(inv, giveItems);
  const clear = () => { setGiveItems({}); setTakeItems({}); };
  const canBuyItem = (good: GoodId, count: number) =>
    !!stock && !giveItems[good] && (takeItems[good] ?? 0) + count <= stock[good];
  const canSellItem = (good: GoodId, count: number) =>
    !!stock && !takeItems[good] && stock[good] + (giveItems[good] ?? 0) + count <= WAREHOUSE_CAPACITY;

  const handleMarketItemClick = (goodId: GoodId) => {
    if (canBuyItem(goodId, 1)) {
      clickSound();
      setTakeItems(prev => ({
        ...prev,
        [goodId]: (prev[goodId] || 0) + 1
      }));
    }
  };

  const handleTakeItemClick = (goodId: GoodId) => {
    clickSound();
    setTakeItems(prev => {
      const newItems = { ...prev };
      if (newItems[goodId] === 1) {
        delete newItems[goodId];
      } else {
        newItems[goodId] = (newItems[goodId] ?? 1) - 1;
      }
      return newItems;
    });
  };

  const handleInventoryItemClick = (goodId: GoodId) => {
    const available = getAvailableInventory();
    if (available[goodId] && available[goodId] > 0) {
      if (canSellItem(goodId, 1)) {
        clickSound();
        setGiveItems(prev => ({
          ...prev,
          [goodId]: (prev[goodId] || 0) + 1
        }));
      }
    }
  };

  const handleGiveItemClick = (goodId: GoodId) => {
    clickSound();
    setGiveItems(prev => {
      const newItems = { ...prev };
      if (newItems[goodId] === 1) {
        delete newItems[goodId];
      } else {
        newItems[goodId] = (newItems[goodId] ?? 1) - 1;
      }
      return newItems;
    });
  };

  return { giveItems, takeItems, hasDraft, clear, getAvailableInventory, canBuyItem, canSellItem,
    handleMarketItemClick, handleTakeItemClick, handleInventoryItemClick, handleGiveItemClick };
}
